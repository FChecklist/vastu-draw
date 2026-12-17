/* Relay between a user's own phone and laptop. It stores only data already encrypted on the device,
   under a room name derived from the pairing code. A room is erased after 7 days without use.
   Version 1.1.0 (relay hardening from the audits G, H, M and N, 13 Dec 2026; room cap and slot fixes from audit B2, 17 Dec 2026; storage-error, double-failure and erase-retry fixes from audit B5, 17 Dec 2026). Not deployed: the owner holds the deploy. */
const PART = 1_000_000;            // one stored part is at most 1 MB
const MAX_BLOB = 6_000_000;        // one saved item is at most 6 MB
const MAX_ROOM = 50_000_000;       // a room holds at most 50 MB in total (was 150 MB): limits how much one room can take
const MAX_NAMES = 1500;            // a room holds at most 1500 saved items
const MAX_FROM = 64;               // the device tag (query value c) is cut to 64 characters
const MAX_SOCKETS = 8;             // a room accepts at most 8 live connections
const MAX_QUEUE = 8;               // a room holds at most 8 requests waiting their turn; more get 429
const BODY_MS = 15000;             // a save body must finish arriving within 15 seconds; a stalled upload is cut off (408)
const KEEP = 7 * 24 * 3600 * 1000; // a room is erased 7 days after its last save or delete
const STUCK_AFTER = 24;            // after this many failed erases a "stuck" note is stored (the timer keeps trying)
// R-1: the key of one stored part. A save writes its parts under a new generation, so the old copy is never touched until the index points at the new one.
const partKey = (name, entry, i) => (entry.gen ? `${name}@${entry.gen}#${i}` : `${name}#${i}`);
// R-4: how long to wait before the next erase try: 1 minute, doubling, at most one hour.
const backoff = n => Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.min(n, 6));
const ROOM_CAP = 20;               // owner decision (Dec 2026): the relay holds at most 20 rooms in total, across all users
const REGISTRY = "__registry__";   // the one Durable Object that counts the rooms; its name can never match a room path (rooms are 32 hex characters)
// Every answer says "do not store": a relay answer must never sit in a browser or proxy cache.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "content-type": "application/json" } });

// The device tag (query value c) is cut to MAX_FROM characters before it is stored or sent to other devices.
export function tagOf(url) { return (url.searchParams.get("c") || "").slice(0, MAX_FROM); }

// Read a body as a stream and count the bytes as they arrive. Stops at the cap, so a chunked or lying
// Content-Length cannot make the Worker read a huge body. Returns null when the body is over the cap.
export async function readCapped(request, cap, ms = BODY_MS) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  let timer;
  const stalled = new Promise(r => { timer = setTimeout(() => r("timeout"), ms); });
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), stalled]);
      if (next === "timeout") { try { await reader.cancel(); } catch { /* already closed */ } return "timeout"; }
      const { done, value } = next;
      if (done) break;
      total += value.byteLength;
      if (total > cap) { try { await reader.cancel(); } catch { /* already closed */ } return null; }
      chunks.push(value);
    }
  } finally { clearTimeout(timer); }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    const m = new URL(request.url).pathname.match(/^\/r\/([a-f0-9]{32})(?:\/(live|drawing|p-[a-z0-9-]{5,40}))?$/);
    if (!m) return json({ error: "not found" }, 404);
    if (!env.ROOMS) return json({ error: "relay not bound" }, 503);   // the Pages binding is missing: a clean answer, not a 500
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
  }
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;                   // the Worker's bindings: used to reach the room registry
    this.queue = Promise.resolve();   // every request to this room waits its turn here
    this.waiting = 0;                 // how many requests are queued or running now
  }
  // One request at a time per room. Without this, two saves could both read the same index before either writes
  // (a lost update), and a read could see half-written parts.
  run(task) {
    if (this.waiting >= MAX_QUEUE) return Promise.resolve(json({ error: "busy" }, 429));
    return this.serial(task);
  }
  // Runs a task after the ones already queued, one at a time. The alarm also goes through here, so it never runs in the middle of a save.
  serial(task) {
    this.waiting++;
    const done = this.queue.then(task, task);
    this.queue = done.then(() => {}, () => {}).then(() => { this.waiting--; });   // a task that throws does not block the next one
    return done;
  }
  async index() { return (await this.ctx.storage.get("index")) || { rev: 0, names: {} }; }
  tell(from) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== from) { try { ws.send("changed"); } catch { /* gone */ } } }
  async drop(name, entry) { if (entry) await this.ctx.storage.delete(Array.from({ length: entry.parts }, (_, i) => partKey(name, entry, i))); }

  // The room registry: a list of room names kept by the REGISTRY object. Only the Worker calls it (the public
  // route never lets a path starting /registry reach a Durable Object). A room must be reserved before its first save.
  async registry(request, url) {
    const op = url.pathname.split("/")[2];
    const room = url.searchParams.get("room") || "";
    if (request.method !== "POST") return json({ error: "not allowed" }, 405);
    if (!/^[a-f0-9]{32}$/.test(room)) return json({ error: "not found" }, 404);
    const list = (await this.ctx.storage.get("rooms")) || [];
    if (op === "reserve") {
      if (list.includes(room)) return json({ ok: true });              // already counted: a save to it is fine
      if (list.length >= ROOM_CAP) return json({ ok: false, error: "room limit" }, 403);
      list.push(room); await this.ctx.storage.put("rooms", list);
      return json({ ok: true });
    }
    if (op === "release") {                                             // called when a room is erased, so its slot frees up
      await this.ctx.storage.put("rooms", list.filter(r => r !== room));
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  }
  // Ask the registry for a slot: "ok" (counted, new or already there), "full" (20 rooms in use) or "busy" (the registry could not answer now).
  async reserveRoom(room) {
    const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
    const res = await reg.fetch(new Request(`https://registry.internal/registry/reserve?room=${room}`, { method: "POST" }));
    if (res.ok) return "ok";
    return res.status === 403 ? "full" : "busy";
  }
  // Give a slot back. It must succeed: a throw here leaves the room (and its slot) in place, so the caller can retry.
  async releaseRoom(room) {
    if (!this.env || !this.env.ROOMS) throw new Error("no room registry bound");
    const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
    const res = await reg.fetch(new Request(`https://registry.internal/registry/release?room=${room}`, { method: "POST" }));
    if (!res.ok) throw new Error(`registry release failed (${res.status})`);
  }

  async fetch(request) {
    const url = new URL(request.url), name = url.pathname.split("/")[3] || "";
    if (url.pathname.startsWith("/registry/")) return this.run(() => this.registry(request, url));
    const from = tagOf(url);
    if (name === "live") {
      if (request.method !== "GET") return json({ error: "not allowed" }, 405);    // the live channel is opened with GET only
      if (request.headers.get("upgrade") !== "websocket") return json({ error: "websocket only" }, 426);
      if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return json({ error: "too many devices" }, 429);
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment(from);
      return new Response(null, { status: 101, webSocket: client });
    }
    // Only three methods exist. Anything else is refused before any storage or alarm is touched.
    if (!["GET", "PUT", "DELETE"].includes(request.method)) return json({ error: "not allowed" }, 405);
    if (!name && request.method !== "GET") return json({ error: "not allowed" }, 405);
    return this.run(() => this.handle(request, url, name, from));
  }

  async handle(request, url, name, from) {
    const index = JSON.parse(JSON.stringify(await this.index()));   // a copy: nothing is changed in storage until the change is committed
    if (request.method === "GET" && !name) return json({ rev: index.rev, photos: Object.keys(index.names).filter(n => n !== "drawing").map(n => n.slice(2)) });
    const entry = index.names[name];
    if (request.method === "GET") {
      if (!entry) return json({ error: "not found" }, 404);
      const parts = [];
      for (let i = 0; i < entry.parts; i++) parts.push(await this.ctx.storage.get(partKey(name, entry, i)));
      // R-1: a missing part is never joined as the text "undefined"; the answer says the stored copy is damaged
      if (parts.some(p => p === undefined)) return json({ error: "stored copy is damaged" }, 500);
      return new Response(new Blob(parts), { headers: { ...CORS, "content-type": "application/octet-stream" } });
    }
    if (request.method === "DELETE") {
      if (!entry) return json({ ok: true });               // deleting what is not there changes nothing and does not restart the 7 days
      delete index.names[name];
      await this.commitIndex(index);                       // the change is stored first (and starts the 7 days), then the old parts go
      await this.dropQuietly(name, entry);
      this.tell(from);
      return json({ ok: true });
    }
    // PUT: refuse a too-big body from its declared length before reading any of it
    if ((+request.headers.get("content-length") || 0) > MAX_BLOB) return json({ error: "too large" }, 413);
    const body = await readCapped(request, MAX_BLOB);     // reads at most MAX_BLOB + 1 bytes, then stops
    if (body === "timeout") return json({ error: "upload too slow" }, 408);
    if (body === null) return json({ error: "too large" }, 413);
    const used = Object.entries(index.names).reduce((s, [n, e]) => s + (n === name ? 0 : e.size), 0);
    if (!body.length || body.length > MAX_BLOB || used + body.length > MAX_ROOM || (!entry && Object.keys(index.names).length >= MAX_NAMES)) return json({ error: "too large" }, 413);
    /* the drawing is only replaced by someone who has seen the latest one (checked inside the room's queue) */
    if (name === "drawing" && +url.searchParams.get("base") !== index.rev) return json({ rev: index.rev }, 409);
    /* the first accepted save takes one of the 20 room slots; a full relay refuses it before anything is stored */
    let reserved = null;
    if (!index.room) {
      const room = url.pathname.split("/")[2];
      const got = await this.reserveRoom(room);
      if (got === "full") return json({ error: "room limit" }, 403);
      if (got === "busy") return json({ error: "busy" }, 429);   // the registry could not answer: not the same as a full relay
      reserved = room; index.room = room;
    }
    /* R-1: the new parts go under a new generation. The old copy stays readable until the index points at the new one, so a
       failed save leaves the old copy as it was. */
    const gen = (index.gen || 0) + 1, parts = Math.ceil(body.length / PART), wrote = [];
    try {
      for (let i = 0; i < parts; i++) {
        const key = partKey(name, { gen }, i);
        await this.ctx.storage.put(key, body.slice(i * PART, (i + 1) * PART));
        wrote.push(key);
      }
      const old = index.names[name];
      index.gen = gen; index.names[name] = { parts, size: body.length, gen };
      if (name === "drawing") index.rev++;
      await this.commitIndex(index);                       // the commit point: alarm (7 days) and index, or neither
      if (old) await this.dropQuietly(name, old);          // the old parts are no longer used
    } catch (e) {
      /* all or nothing: the new parts are removed, the slot goes back, and the old copy is what it was */
      await this.deleteQuietly(wrote);
      if (reserved) await this.giveBack(reserved);
      throw e;
    }
    this.tell(from);
    return json({ rev: index.rev });
  }
  // R-3: the index and the 7-day timer change together. If either write fails, the other is put back, so the stored copy and its timer always agree.
  async commitIndex(index) {
    const prev = await this.ctx.storage.getAlarm();
    try {
      await this.ctx.storage.setAlarm(Date.now() + KEEP);
      await this.ctx.storage.put("index", index);
    } catch (e) {
      try { if (prev) await this.ctx.storage.setAlarm(prev); else await this.ctx.storage.deleteAlarm(); } catch { /* the timer stays as set: the next save or delete sets it again */ }
      throw e;
    }
  }
  async dropQuietly(name, entry) { try { await this.drop(name, entry); } catch { /* the parts are no longer used: a leftover is only storage */ } }
  async deleteQuietly(keys) { try { if (keys.length) await this.ctx.storage.delete(keys); } catch { /* best effort: nothing refers to these keys */ } }
  // R-2: the slot could not be given back after a failed first save. The room is remembered, and the timer tries again soon.
  async giveBack(room) {
    try { await this.releaseRoom(room); return; } catch { /* kept for the timer below */ }
    try { await this.ctx.storage.put("pendingRelease", room); await this.ctx.storage.setAlarm(Date.now() + backoff(1)); } catch { /* nothing more can be done now */ }
  }
  // The 7-day erase, queued with the saves. A room's slot is given back first. If that fails nothing is erased, and the timer comes back
  // with a longer wait each time (at most once an hour). After STUCK_AFTER failures a "stuck" note is stored for the owner to see.
  alarm() { return this.serial(() => this.eraseRoom()); }
  // Idempotent and recoverable (audit A5, M-3): the slot is remembered before the data goes, the data goes, and only then is the slot given back.
  // If any step fails, what is left still says which slot to give back, so the next timer run finishes the job. Nothing is released while data is still stored.
  async eraseRoom() {
    const index = await this.ctx.storage.get("index");
    const pending = await this.ctx.storage.get("pendingRelease");
    const room = index && index.room ? index.room : pending;
    if (!room) return this.ctx.storage.deleteAll();
    if (index && index.room) {
      await this.ctx.storage.put("pendingRelease", room);                   // remembered first: a failure from here on still leaves the slot named
      const keys = [...(await this.ctx.storage.list()).keys()].filter(k => k !== "pendingRelease");
      if (keys.length) await this.ctx.storage.delete(keys);                 // the data goes (if this fails, the slot is still held, and the timer tries again)
    }
    try {
      await this.releaseRoom(room);
    } catch (e) {
      const n = ((await this.ctx.storage.get("eraseAttempts")) || 0) + 1;
      await this.ctx.storage.put("eraseAttempts", n);
      if (n >= STUCK_AFTER) await this.ctx.storage.put("stuck", { room, attempts: n, at: Date.now() });
      await this.ctx.storage.setAlarm(Date.now() + backoff(n));   // unlimited: the timer keeps coming back, never giving up
      return;
    }
    await this.ctx.storage.delete(["pendingRelease", "eraseAttempts", "stuck"]);
  }
  webSocketMessage() { /* devices only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
}
