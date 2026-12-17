/* Relay between a user's own phone and laptop. It stores only data already encrypted on the device,
   under a room name derived from the pairing code. A room is erased 7 days after its last save or delete.
   Version 2.0.0 (relay redesign, audit R6, 17 Dec 2026; per-client admission limit and call timeouts, audit R8). Not deployed: the owner holds the deploy; sync is off in this build.

   The model (no incremental counter):
   - A room is counted for the 20-room cap while it has an INDEX record, or while it is a fresh reservation (younger than GRACE).
   - The index is the single truth for a room: it names the saved items and their generation, and it holds the erase deadline.
     A save writes new parts under a new generation first and commits with ONE put of the index (the commit point).
   - Anything not named by the index is an orphan and is removed by the room's own timer (or by the registry's reconcile).
   - Erase removes the index first, then deletes the keys in chunks of at most 100 per call. It is resumable: any run finishes it.
   - Every timer run catches its errors, records them, and always re-arms itself with backoff. It never relies on platform retries.
   - The registry (one object) keeps the list of counted rooms with the time each was last reserved, and reconciles it from the rooms. */
const PART = 1_000_000;            // one stored part is at most 1 MB
const MAX_BLOB = 6_000_000;        // one saved item is at most 6 MB
const MAX_ROOM = 50_000_000;       // a room holds at most 50 MB in total
const MAX_NAMES = 1500;            // a room holds at most 1500 saved items
const MAX_FROM = 64;               // the device tag (query value c) is cut to 64 characters
const MAX_SOCKETS = 8;             // a room accepts at most 8 live connections
const MAX_QUEUE = 8;               // a room holds at most 8 requests waiting their turn; more get 429
const BODY_MS = 15000;             // a save body must finish arriving within 15 seconds; a stalled upload is cut off (408)
const KEEP = 7 * 24 * 3600 * 1000; // a room is erased 7 days after its last save or delete
const ROOM_CAP = 20;               // owner decision (Dec 2026): the relay holds at most 20 rooms in total, across all users
const GRACE = 15 * 60 * 1000;      // a reservation younger than this is never freed by the reconcile (a first save may still be running)
const RECONCILE = 10 * 60 * 1000;  // the registry re-checks its rooms this often
const CHUNK = 100;                 // at most this many keys are deleted in one storage call (the platform limit is 128)
const DAY = 24 * 3600 * 1000;
const WEEK = 7 * DAY;
const PER_DAY = 3;                 // audit R8: a client (salted hash of its IP) may start at most this many NEW rooms in 24 hours...
const PER_WEEK = 5;                // ...and this many in 7 days. Updates to rooms it already has are not counted.
const CALL_MS = 5000;              // a call to the registry that takes longer than this is treated as unavailable (503)
const STUCK_AFTER = 24;            // after this many failed timer runs a "stuck" note is stored (the timer keeps trying)
const REGISTRY = "__registry__";   // the one object that counts the rooms; its name can never match a room path (rooms are 32 hex characters)
// how long to wait before the next try after n failures: 1 minute, doubling, at most one hour
const backoff = n => Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.min(n, 6));
// the key of one stored part (generations keep an old copy untouched until the index points at the new one)
const partKey = (name, gen, i) => `${name}@${gen}#${i}`;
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
    try {
      if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
      const m = new URL(request.url).pathname.match(/^\/r\/([a-f0-9]{32})(?:\/(live|drawing|p-[a-z0-9-]{5,40}))?$/);
      if (!m) return json({ error: "not found" }, 404);
      if (!env.ROOMS) return json({ error: "relay not bound" }, 503);   // the Pages binding is missing: a clean answer, not a 500
      return await env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
    } catch (e) {
      // F-7: an unexpected error is still answered with the CORS and no-store headers, and nothing is stored by this path
      return json({ error: "internal" }, 500);
    }
  }
};

// A call that does not answer in time is treated as unavailable, never waited for forever.
function withTimeout(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("registry timeout")), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
// Forgets the per-client records older than a week, and clients with none left.
function pruneClients(clients, now) {
  const out = {};
  for (const [k, times] of Object.entries(clients)) { const keep = times.filter(t => now - t < WEEK); if (keep.length) out[k] = keep; }
  return out;
}
// Keys are deleted in chunks, so no single storage call exceeds the platform limit.
async function deleteChunked(storage, keys) {
  for (let i = 0; i < keys.length; i += CHUNK) await storage.delete(keys.slice(i, i + CHUNK));
}
// The keys a room holds, without its index record.
async function roomKeys(storage) { return [...(await storage.list()).keys()].filter(k => k !== "index" && k !== "meta"); }
// The part keys the index names.
function namedKeys(index) {
  const keep = new Set();
  if (index) for (const [name, e] of Object.entries(index.names || {})) for (let i = 0; i < e.parts; i++) keep.add(partKey(name, e.gen, i));
  return keep;
}

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;                   // the Worker's bindings: used to reach the registry
    this.queue = Promise.resolve();   // every request to this room waits its turn here
    this.waiting = 0;                 // how many requests are queued or running now
  }
  // One request at a time per room. Without this, two saves could both read the same index before either writes.
  run(task) {
    if (this.waiting >= MAX_QUEUE) return Promise.resolve(json({ error: "busy" }, 429));
    return this.serial(task);
  }
  // Runs a task after the ones already queued, one at a time. The timer also goes through here, so it never runs in the middle of a save.
  serial(task) {
    this.waiting++;
    const done = this.queue.then(task, task);
    this.queue = done.then(() => {}, () => {}).then(() => { this.waiting--; });   // a task that throws does not block the next one
    return done;
  }
  async index() { return (await this.ctx.storage.get("index")) || { rev: 0, names: {}, gen: 0 }; }
  tell(from) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== from) { try { ws.send("changed"); } catch { /* gone */ } } }

  // What the registry asks of a room: is it counted (has an index), and how many keys does it still hold. Not queued, so it never waits for a save.
  async status() {
    const index = await this.ctx.storage.get("index");
    const all = await roomKeys(this.ctx.storage), named = namedKeys(index);
    const orphans = all.filter(k => !named.has(k)).length;
    // leftovers (no index, or keys the index does not name): this room's own timer removes them. It is armed here, never from inside the registry's queue.
    if (orphans > 0) await this.armCleanup();
    return { index: !!index, keys: all.length, orphans };
  }
  // Orphans: keys that the index does not name (a failed save, or an old generation). Removed in chunks.
  async sweepOrphans(index) {
    const keep = namedKeys(index);
    const orphans = (await roomKeys(this.ctx.storage)).filter(k => !keep.has(k));
    await deleteChunked(this.ctx.storage, orphans);
  }
  // R-3 / F-2 / F-6: the timer and the index change together. The timer is set first and put back if the index write fails.
  async commitIndex(index) {
    const prev = await this.ctx.storage.getAlarm();
    try {
      await this.ctx.storage.setAlarm(index.deadline);
      await this.ctx.storage.put("index", index);
    } catch (e) {
      try { if (prev) await this.ctx.storage.setAlarm(prev); else await this.ctx.storage.deleteAlarm(); } catch { /* the timer stays as set: the next run re-arms it */ }
      throw e;
    }
  }
  // A failed save leaves only orphans: a timer finishes their cleanup, whatever happens to the registry in the meantime.
  async armCleanup() { try { await this.ctx.storage.setAlarm(Date.now() + backoff(1)); } catch { /* the registry's reconcile still finds the orphans */ } }

  // The registry: the list of counted rooms, with the time each was last reserved. Only the Worker calls it.
  async registry(request, url) {
    const op = url.pathname.split("/")[2];
    const room = url.searchParams.get("room") || "";
    if (request.method !== "POST") return json({ error: "not allowed" }, 405);
    if (op === "reconcile") { await this.reconcile(); return json({ ok: true }); }
    if (!/^[a-f0-9]{32}$/.test(room)) return json({ error: "not found" }, 404);
    const map = (await this.ctx.storage.get("rooms")) || {};
    if (op === "reserve") {
      if (map[room] !== undefined) { map[room] = Date.now(); await this.ctx.storage.put("rooms", map); return json({ ok: true }); }   // counted: refresh the time, nothing new
      const client = url.searchParams.get("client") || "";
      if (!/^[a-f0-9]{32}$/.test(client)) return json({ error: "not found" }, 404);
      const now = Date.now();
      const clients = pruneClients((await this.ctx.storage.get("clients")) || {}, now);
      const mine = clients[client] || [];
      // audit R8: one client's new rooms are limited, so a flood of random room names cannot keep the 20 slots full
      if (mine.length >= PER_WEEK || mine.filter(t => now - t < DAY).length >= PER_DAY) return json({ ok: false, error: "too many new rooms, try later" }, 429);
      if (Object.keys(map).length >= ROOM_CAP) {
        await this.reconcile();                                          // a slot held by a room with nothing in it is freed first
        if (Object.keys((await this.ctx.storage.get("rooms")) || {}).length >= ROOM_CAP) return json({ ok: false, error: "room limit" }, 403);
      }
      const now2 = Date.now(), map2 = (await this.ctx.storage.get("rooms")) || {};
      map2[room] = now2; clients[client] = [...mine, now2];
      await this.ctx.storage.put("rooms", map2); await this.ctx.storage.put("clients", clients);
      await this.armReconcile();
      return json({ ok: true });
    }
    if (op === "release") {                                             // a room whose data is gone gives its slot back
      delete map[room]; await this.ctx.storage.put("rooms", map);
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  }
  async armReconcile() { try { if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + RECONCILE); } catch { /* the next reserve tries again */ } }
  // Asks a room for its status (not queued: a room in the middle of a save answers at once, and a counted room is never freed then).
  async roomStatus(room) {
    try {
      const res = await this.env.ROOMS.get(this.env.ROOMS.idFromName(room)).fetch(new Request("https://room.internal/internal/status"));
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }
  // Frees the slots of rooms that hold nothing: a room with no index and no keys, reserved longer ago than GRACE.
  // A room with keys but no index is cleaned first. Errors are kept for the next run; nothing here throws.
  async reconcile() {
    const map = (await this.ctx.storage.get("rooms")) || {};
    let changed = false;
    for (const [room, at] of Object.entries(map)) {
      const st = await this.roomStatus(room);                       // every room is asked: a leftover arms that room's own timer
      if (!st) continue;
      if (st.index) continue;                                       // counted: it has data (or a deadline)
      if (Date.now() - at < GRACE) continue;                        // a fresh reservation: its first save may still be running
      if (st.keys > 0) continue;                                    // leftovers: the room's own timer clears them, then frees the slot
      delete map[room]; changed = true;
    }
    if (changed) await this.ctx.storage.put("rooms", map);
  }

  async fetch(request) {
    const url = new URL(request.url), name = url.pathname.split("/")[3] || "";
    if (url.pathname.startsWith("/registry/")) return this.run(() => this.registry(request, url));
    if (url.pathname === "/internal/status") return json(await this.status());          // not queued: see status()
    if (url.pathname === "/internal/clean" && request.method === "POST") return this.run(() => this.cleanNow());   // called by the timer's own tests only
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
    // Only three methods exist. Anything else is refused before any storage or timer is touched.
    if (!["GET", "PUT", "DELETE"].includes(request.method)) return json({ error: "not allowed" }, 405);
    if (!name && request.method !== "GET") return json({ error: "not allowed" }, 405);
    return this.run(() => this.handle(request, url, name, from));
  }

  async handle(request, url, name, from) {
    const index = JSON.parse(JSON.stringify(await this.index()));   // a copy: nothing is changed in storage until the commit
    if (request.method === "GET" && !name) return json({ rev: index.rev, photos: Object.keys(index.names).filter(n => n !== "drawing").map(n => n.slice(2)) });
    const entry = index.names[name];
    if (request.method === "GET") {
      if (!entry) return json({ error: "not found" }, 404);
      const parts = [];
      for (let i = 0; i < entry.parts; i++) parts.push(await this.ctx.storage.get(partKey(name, entry.gen, i)));
      if (parts.some(p => p === undefined)) return json({ error: "stored copy is damaged" }, 500);   // never joined as the text "undefined"
      return new Response(new Blob(parts), { headers: { ...CORS, "content-type": "application/octet-stream" } });
    }
    if (request.method === "DELETE") {
      if (!entry) return json({ ok: true });                 // deleting what is not there changes nothing and does not restart the 7 days
      delete index.names[name]; index.deadline = Date.now() + KEEP;
      await this.commitIndex(index);                         // the commit: the item is gone and the 7 days start again
      try { await this.sweepOrphans(index); } catch { await this.armCleanup(); }   // the old parts are orphans now; a timer finishes them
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
    if (name === "drawing" && +url.searchParams.get("base") !== index.rev) return json({ rev: index.rev }, 409);
    /* a room without an index is not counted: it takes a slot first (the registry answers full, busy or ok) */
    const counted = !!(await this.ctx.storage.get("index"));
    let reserved = false;
    if (!counted) {
      const client = await this.clientKey(request);
      if (!client) return json({ error: "relay not configured" }, 503);   // no salt: no client can be counted, so no room is admitted
      const got = await this.reserve(url.pathname.split("/")[2], client);
      if (got === "full") return json({ error: "room limit" }, 403);
      if (got === "client") return json({ error: "too many new rooms, try later" }, 429);
      if (got === "unavailable") return json({ error: "relay busy, try later" }, 503);   // the registry did not answer in time or is overloaded
      reserved = true;
    }
    const gen = (index.gen || 0) + 1, parts = Math.ceil(body.length / PART), wrote = [];
    const old = index.names[name];
    try {
      for (let i = 0; i < parts; i++) {
        const key = partKey(name, gen, i);
        await this.ctx.storage.put(key, body.slice(i * PART, (i + 1) * PART));
        wrote.push(key);
      }
      index.gen = gen; index.names[name] = { parts, size: body.length, gen };
      if (name === "drawing") index.rev++;
      index.deadline = Date.now() + KEEP;
      await this.commitIndex(index);                       // the single commit point
    } catch (e) {
      /* the new parts are orphans now: they are removed here if possible, and the timer finishes the job if not */
      try { await deleteChunked(this.ctx.storage, wrote); } catch { await this.armCleanup(); }
      if (reserved) await this.release();
      throw e;
    }
    try { if (old) await this.sweepOrphans(index); } catch { await this.armCleanup(); }   // the old generation goes; a timer finishes it if this fails
    this.tell(from);
    return json({ rev: index.rev });
  }
  // "ok", "full" (20 rooms), "client" (this client's limit), or "unavailable" (no answer in time, or not this kind of answer)
  async reserve(room, client) {
    try {
      const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
      const res = await withTimeout(reg.fetch(new Request(`https://registry.internal/registry/reserve?room=${room}&client=${client}`, { method: "POST" })), this.callMs());
      if (res.ok) return "ok";
      if (res.status === 403) return "full";
      if (res.status === 429) {
        const body = await res.json().catch(() => ({}));
        return body.error === "too many new rooms, try later" ? "client" : "unavailable";   // a busy queue is not a client limit
      }
      return "unavailable";
    } catch { return "unavailable"; }
  }
  callMs() { return (this.env && Number(this.env.CALL_MS)) || CALL_MS; }
  // The client's key: a salted hash of its IP, so no raw address is ever stored. The salt is a Worker secret (IP_SALT), never in the repo.
  async clientKey(request) {
    const salt = this.env && this.env.IP_SALT;
    if (!salt) return null;
    const ip = request.headers.get("cf-connecting-ip") || "no-address";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
    return [...new Uint8Array(digest)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // The room's own name (the platform gives each room object its name; a room never has to store it).
  roomName() { return this.ctx.id && this.ctx.id.name; }
  async release() {
    try {
      const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
      await reg.fetch(new Request(`https://registry.internal/registry/release?room=${this.roomName()}`, { method: "POST" }));
    } catch { /* the registry's reconcile frees the slot once the room holds nothing */ }
  }

  // The timer: erase the room when its deadline has come. Every run ends by re-arming the timer if anything is left.
  alarm() {
    if (this.roomName() === REGISTRY) return this.serial(() => this.reconcileTimer());   // the registry's own timer: it re-checks its rooms, and never erases itself
    return this.serial(() => this.onTimer());
  }
  // The registry's timer: reconcile, then re-arm. A failed reconcile is kept for the next run, with backoff.
  async reconcileTimer() {
    try { await this.reconcile(); await this.ctx.storage.setAlarm(Date.now() + RECONCILE); }
    catch { try { await this.ctx.storage.setAlarm(Date.now() + backoff(1)); } catch { /* nothing more now */ } }
  }
  async onTimer() {
    try {
      const index = await this.ctx.storage.get("index");
      if (index && index.deadline > Date.now()) {                  // a live room: orphans of a failed save go now, then the timer follows the real deadline
        await this.sweepOrphans(index);
        await this.ctx.storage.setAlarm(index.deadline);
        return;
      }
      if (index) await this.ctx.storage.delete("index");     // the room expires: its data is no longer named by anything
      await this.cleanNow();
    } catch (e) {
      // the bookkeeping of failed runs lives under "meta", which is not room data
      const meta = (await this.ctx.storage.get("meta")) || {};
      const n = (meta.attempts || 0) + 1;
      meta.attempts = n;
      if (n >= STUCK_AFTER) meta.stuck = { attempts: n, at: Date.now(), message: String(e && e.message || e) };
      await this.ctx.storage.put("meta", meta);
      await this.ctx.storage.setAlarm(Date.now() + backoff(n));   // unlimited: never relies on the platform's own retries
    }
  }
  // Removes every key the index does not name (in chunks), then, when nothing is left, gives the slot back. Re-arms itself while work remains.
  async cleanNow() {
    const index = await this.ctx.storage.get("index");
    await this.sweepOrphans(index || null);
    if (index) return json({ ok: true, live: true });           // a live room: its slot is kept
    if ((await roomKeys(this.ctx.storage)).length > 0) throw new Error("keys remain after cleanup");
    const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
    const res = await reg.fetch(new Request(`https://registry.internal/registry/release?room=${this.roomName()}`, { method: "POST" }));
    if (!res.ok) throw new Error(`registry release failed (${res.status})`);
    await this.ctx.storage.delete("meta");
    return json({ ok: true, live: false });
  }
  webSocketMessage() { /* devices only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
}
