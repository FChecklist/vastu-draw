/* Relay between a user's own phone and laptop. It stores only data already encrypted on the device,
   under a room name derived from the pairing code. A room is erased 7 days after its last save or delete.
   Version 2.1.0 (17 Dec 2026, audit R10; storage and registry fault fixes from audit R11, same version, not released).
   A room is admitted only with an owner-issued TICKET (sync-relay/tickets.js); the relay stores no IP address.
   Not deployed: the owner holds the deploy; sync is off in this build.

   The model:
   - Admission: the first save of a room carries a ticket (header X-Ticket). The registry binds that ticket number to the
     room id. One ticket admits one room. The binding is freed once the room holds nothing (its erase, or a reconcile that
     finds it empty). There are 20 tickets, so the 20-room cap holds by construction; nothing is counted.
   - The index is the single truth for a room: it names the saved items and their generation, the erase deadline, and the
     id of the last commit (txn). A save writes new parts under a new generation first and commits with ONE put of the index.
   - Every save first records an intent (the list of keys it may write) BEFORE its first write. The intent survives a crash.
   - Every error after the first write is ambiguous: the index is read back. If it names this save's txn, the commit
     happened and the save succeeds. Otherwise everything the save attempted is removed, except keys the stored index names.
   - Anything the index does not name is an orphan. The room's own timer removes orphans, and the registry's reconcile
     re-arms a room that has orphans or a deadline without a timer.
   - The room's timer always re-arms itself with backoff (the re-arm itself is retried). A run that fails keeps a count
     in "meta"; a successful run clears it. It never relies on the platform's own retries.
   - Before the commit, a new room re-checks that its ticket is still bound to THIS room (a late commit is refused).
   - Every call into the registry and every status call into a room has a 5 second timeout. A silent room is skipped.
   - DELETE is compare-and-swap on the room revision (?base=rev) and bumps the revision. Every answer says no-store and nosniff. */
import { checkTicket, keyOk } from "./tickets.js";

const PART = 1_000_000;            // one stored part is at most 1 MB
const MAX_BLOB = 6_000_000;        // one saved item is at most 6 MB
const MAX_ROOM = 50_000_000;       // a room holds at most 50 MB in total
const MAX_NAMES = 1500;            // a room holds at most 1500 saved items
const MAX_FROM = 64;               // the device tag (query value c) is cut to 64 characters
const MAX_SOCKETS = 8;             // a room accepts at most 8 live connections
const MAX_QUEUE = 8;               // a room holds at most 8 requests waiting their turn; more get 429
const BODY_MS = 15000;             // a save body must finish arriving within 15 seconds; a stalled upload is cut off (408)
const KEEP = 7 * 24 * 3600 * 1000; // a room is erased 7 days after its last save or delete
const RECONCILE = 10 * 60 * 1000;  // the registry re-checks its rooms this often
const CHUNK = 100;                 // at most this many keys are deleted in one storage call (the platform limit is 128)
const TICKETS = 20;                // one ticket per room: the 20-room cap is the number of tickets
const TASK_MS = 20000;             // a request or timer run that does not finish in this long (a stalled storage call) is answered busy and the queue moves on
const CALL_MS = 5000;              // a call to the registry or to a room that takes longer than this is treated as "no answer"
const STUCK_AFTER = 24;            // after this many failed timer runs a "stuck" note is stored (the timer keeps trying)
const REGISTRY = "__registry__";   // the one object that holds the ticket bindings; its name can never match a room path (rooms are 32 hex characters)
const APP_ORIGIN = "https://vastu-draw.pages.dev";   // the only origin the app runs on: the only origin that may read an answer (audit R12 F-2)
// how long to wait before the next try after n failures: 1 minute, doubling, at most one hour
const backoff = n => Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.min(n, 6));
// the key of one stored part (generations keep an old copy untouched until the index points at the new one)
const partKey = (name, gen, i) => `${name}@${gen}#${i}`;
// one id per save: the commit names it, so a later read-back can tell whether this save's commit happened
const newTxn = () => crypto.randomUUID();
// Every answer says "do not store" and nosniff. CORS headers are added by the Worker entry (withCors), never here.
const SECURE = { "x-content-type-options": "nosniff", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SECURE, "content-type": "application/json" } });
// Compares two texts in constant time (the admin key).
function sameText(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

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
  /* The backstop that does not depend on the platform's per-object timers (audit RELAY-A14 F-3). A cron trigger (wrangler.toml)
     asks the registry to reconcile: the registry asks each bound room's status, which erases a room past its deadline through the
     room's queue; a room that holds nothing is then freed. If the sweep fails it is logged, and the next run tries again. */
  async scheduled(event, env) {
    if (!env.ROOMS) return;
    try {
      const res = await env.ROOMS.get(env.ROOMS.idFromName(REGISTRY)).fetch(new Request("https://registry.internal/registry/reconcile", { method: "POST" }));
      if (!res.ok) console.error(`relay sweep failed (${res.status}); the next scheduled run tries again`);
    } catch (e) { console.error(`relay sweep failed (${e && e.message}); the next scheduled run tries again`); }
  },
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    try {
      if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), origin);   // preflight: answered here, for any path
      const url = new URL(request.url);
      const admin = url.pathname.match(/^\/admin\/ticket\/([1-9][0-9]?)$/);
      if (admin) return withCors(await adminFree(request, env, Number(admin[1])), origin);
      const m = url.pathname.match(/^\/r\/([a-f0-9]{32})(?:\/(live|drawing|p-[a-z0-9-]{5,40}))?$/);
      if (!m) return withCors(json({ error: "not found" }, 404), origin);
      if (!env.ROOMS) return withCors(json({ error: "relay not bound" }, 503), origin);   // the binding is missing: a clean answer, not a 500
      return withCors(await env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request), origin);
    } catch (e) {
      // an unexpected error is still answered (no-store, nosniff, CORS for the app origin only), and nothing is stored by this path
      return withCors(json({ error: "internal" }, 500), origin);
    }
  }
};
// The app origin (and only it) may read an answer. Every answer says Vary: Origin, no-store and nosniff.
// A WebSocket upgrade (status 101) is passed through unchanged: browsers do not apply CORS to it.
function withCors(res, origin) {
  if (res.webSocket) return res;
  const h = new Headers(res.headers);
  for (const k of [...h.keys()]) if (k.startsWith("access-control-")) h.delete(k);
  h.set("vary", "Origin");
  h.set("cache-control", "no-store");
  h.set("x-content-type-options", "nosniff");
  if (origin === APP_ORIGIN) {
    h.set("access-control-allow-origin", APP_ORIGIN);
    h.set("access-control-allow-methods", "GET, PUT, DELETE, OPTIONS");
    h.set("access-control-allow-headers", "content-type, x-ticket");
  }
  return new Response(res.body, { status: res.status, headers: h });
}
// The owner's revoke: frees ticket n, after its room is erased. Needs the ADMIN_KEY secret in the X-Admin-Key header (audit R12 m-2).
async function adminFree(request, env, n) {
  if (request.method !== "POST") return json({ error: "not allowed" }, 405);
  if (!keyOk(env.ADMIN_KEY)) return json({ error: "admin not configured" }, 503);
  if (!sameText(request.headers.get("x-admin-key") || "", env.ADMIN_KEY)) return json({ error: "not allowed" }, 401);
  if (!env.ROOMS) return json({ error: "relay not bound" }, 503);
  const res = await env.ROOMS.get(env.ROOMS.idFromName(REGISTRY)).fetch(new Request(`https://registry.internal/registry/admin-free?ticket=${n}`, { method: "POST" }));
  return new Response(res.body, { status: res.status, headers: { ...SECURE, "content-type": "application/json" } });
}

// A call that does not answer in time is treated as "no answer", never waited for forever.
function withTimeout(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("call timeout")), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
// Keys are deleted in chunks, so no single storage call exceeds the platform limit.
async function deleteChunked(storage, keys) {
  for (let i = 0; i < keys.length; i += CHUNK) await storage.delete(keys.slice(i, i + CHUNK));
}
// The keys a room holds, without its index record and its bookkeeping ("meta"). The save intent counts as a key.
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
    this.current = null;             // the operation that holds the room now: its fence (see fence)
    // Every write of the room goes through here. A write is refused once its operation has been answered busy (audit B14 M-1):
    // an abandoned operation can then never write afterwards.
    this.w = {
      put: (k, v) => { this.fence(); return this.ctx.storage.put(k, v); },
      delete: keys => { this.fence(); return this.ctx.storage.delete(keys); },
      setAlarm: t => { this.fence(); return this.ctx.storage.setAlarm(t); },
    };
  }
  // A write of an operation that was answered busy is refused: nothing it does after its answer can change the room.
  fence() { if (this.current && !this.current.open) throw new Error("abandoned: the request was answered busy"); }
  // One request at a time per room. Without this, two saves could both read the same index before either writes.
  run(task) {
    if (this.waiting >= MAX_QUEUE) return Promise.resolve(json({ error: "busy" }, 429));
    return new Promise(resolve => {
      const op = { open: true };
      // The client is answered busy after the budget, and the operation is fenced: it can write nothing after that answer.
      // The queue still waits for the operation itself, so a later request never overlaps it (audit B14 M-1).
      const budget = setTimeout(() => { op.open = false; resolve(json({ error: "relay busy, try later" }, 503)); }, this.taskMs());
      this.serial(async () => {
        if (!op.open) return;                       // answered busy while it waited in the queue: it does not start
        this.current = op;
        try { const res = await task(); if (op.open) resolve(res); }
        catch { if (op.open) resolve(json({ error: "relay busy, try later" }, 503)); }
        finally { clearTimeout(budget); }
      });
    });
  }
  taskMs() { return (this.env && Number(this.env.TASK_MS)) || TASK_MS; }
  // Runs a task after the ones already queued, one at a time. The timer also goes through here, so it never runs in the middle of a save.
  serial(task) {
    this.waiting++;
    const done = this.queue.then(task, task);
    this.queue = done.then(() => {}, () => {}).then(() => { this.waiting--; });   // a task that throws does not block the next one
    return done;
  }
  tell(from) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== from) { try { ws.send("changed"); } catch { /* gone */ } } }

  // What the registry asks of a room: is it counted (has an index), and how many keys does it hold. Not queued, so it answers during a save.
  // It also re-arms the room's timer when the room needs one: a deadline with no timer, or orphans with no timer (R9 F-3).
  async status() {
    let index = await this.ctx.storage.get("index");
    if (index && index.deadline <= Date.now()) { await this.eraseDue(index); index = undefined; }   // past its 7 days: erased on this contact, even with no timer (audit A13 M-1)
    const all = await roomKeys(this.ctx.storage), named = namedKeys(index);
    const orphans = all.filter(k => !named.has(k)).length;
    const now = Date.now(), cur = await this.ctx.storage.getAlarm();
    // leftovers get the room's timer soon, even when a live room's deadline is days away (an earlier alarm is kept)
    if (orphans > 0 && (cur == null || cur > now + backoff(1))) await this.armAt(now + backoff(1));
    else if (index && cur == null) await this.armAt(Math.max(index.deadline, now));
    return { index: !!index, keys: all.length, orphans };
  }
  // Queued like a save: a status that would erase or re-arm a room never overlaps a save in flight (audit B14 N-2).
  statusAnswer() {
    return this.run(async () => { try { return json(await this.status()); } catch { return json({ error: "unavailable" }, 503); } });
  }

  // Timer and clean-up helpers. Every storage call that can run after a failure sits inside a try (see the callers).
  async sweepOrphans(index) {
    const keep = namedKeys(index);
    const orphans = (await roomKeys(this.ctx.storage)).filter(k => !keep.has(k));
    await deleteChunked(this.w, orphans);
  }
  // Sets the room's timer. Tries three times; if the platform refuses every time, the registry's reconcile re-arms the room (status()).
  async armAt(at) {
    for (let i = 0; i < 3; i++) { try { await this.w.setAlarm(at); return true; } catch { /* try again */ } }
    return false;
  }
  armCleanup() { return this.armAt(Date.now() + backoff(1)); }

  // The registry: which ticket is bound to which room. Only the Worker calls it. Nothing is counted.
  async registry(request, url) {
    const op = url.pathname.split("/")[2];
    const room = url.searchParams.get("room") || "";
    if (request.method !== "POST") return json({ error: "not allowed" }, 405);
    if ((await this.ctx.storage.get("kind")) !== "registry") await this.w.put("kind", "registry");   // this object is the registry (see alarm)
    await this.ensureRegistryTimer();
    if (op === "reconcile") {
      try { await this.reconcile(); return json({ ok: true }); } catch { return json({ error: "reconcile failed" }, 503); }
    }
    if (op === "admin-free") return this.adminFree(Number(url.searchParams.get("ticket")));
    if (!/^[a-f0-9]{32}$/.test(room)) return json({ error: "not found" }, 404);
    const n = Number(url.searchParams.get("ticket"));
    const tickets = (await this.ctx.storage.get("tickets")) || {};
    if (op === "bind") {
      if (!Number.isInteger(n) || n < 1 || n > TICKETS) return json({ error: "not found" }, 404);
      const held = Object.entries(tickets).find(([, b]) => b.room === room);
      if (held && Number(held[0]) !== n) return json({ ok: false, error: "this room already has a ticket" }, 409);
      if (tickets[n] && tickets[n].room !== room) return json({ ok: false, error: "ticket already used by another room" }, 409);
      if (tickets[n] && tickets[n].room === room) return json({ ok: true });   // idempotent: a retry, or the same room asks again
      tickets[n] = { room, at: Date.now() };
      await this.w.put("tickets", tickets);
      await this.armReconcile();
      return json({ ok: true });
    }
    if (op === "verify") {                                                      // the late-commit check: is ticket n still bound to THIS room?
      const ok = !!(tickets[n] && tickets[n].room === room);
      return json({ ok }, ok ? 200 : 409);
    }
    if (op === "release") {                                                     // a room that holds nothing gives its ticket back
      let changed = false;
      for (const k of Object.keys(tickets)) if (tickets[k].room === room) { delete tickets[k]; changed = true; }
      if (changed) await this.w.put("tickets", tickets);
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  }
  // The owner's revoke of ticket n. The room is erased FIRST; the binding is freed only once the room answers that it holds nothing.
  async adminFree(n) {
    if (!Number.isInteger(n) || n < 1 || n > TICKETS) return json({ error: "not found" }, 404);
    const tickets = (await this.ctx.storage.get("tickets")) || {};
    const b = tickets[n];
    if (!b) return json({ ok: true, freed: false });
    if ((await this.callRoom(b.room, "/internal/erase")) !== 200) return json({ error: "room not erased, try again" }, 503);
    const fresh = (await this.ctx.storage.get("tickets")) || {};
    if (fresh[n] && fresh[n].room === b.room) { delete fresh[n]; await this.w.put("tickets", fresh); }
    return json({ ok: true, freed: true });
  }
  // A call to a room, bounded by CALL_MS. Returns the HTTP status, or 0 when there was no answer.
  async callRoom(room, path) {
    try {
      const res = await withTimeout(this.env.ROOMS.get(this.env.ROOMS.idFromName(room)).fetch(new Request(`https://room.internal${path}`, { method: "POST" })), this.callMs());
      return res.status;
    } catch { return 0; }
  }
  // Every registry request sets the registry's timer while a ticket is bound, if the timer is missing (audit A13 M-1, m-C).
  async ensureRegistryTimer() {
    try {
      if ((await this.ctx.storage.getAlarm()) != null) return;
      const tickets = (await this.ctx.storage.get("tickets")) || {};
      if (Object.keys(tickets).length) await this.armAt(Date.now() + RECONCILE);
    } catch { /* the next registry request tries again */ }
  }
  async armReconcile() { try { if ((await this.ctx.storage.getAlarm()) == null) await this.w.setAlarm(Date.now() + RECONCILE); } catch { /* the next bind tries again */ } }
  // Every call into the registry: at most CALL_MS. Returns the HTTP status, or 0 when there was no answer.
  async registryCall(op, room, ticket) {
    try {
      const reg = this.env.ROOMS.get(this.env.ROOMS.idFromName(REGISTRY));
      const q = `room=${room}` + (ticket ? `&ticket=${ticket}` : "");
      const res = await withTimeout(reg.fetch(new Request(`https://registry.internal/registry/${op}?${q}`, { method: "POST" })), this.callMs());
      return res.status;
    } catch { return 0; }
  }
  // Binds ticket n to the room: "ok", "used" (another room holds it, or this room holds another ticket), or "unavailable".
  async bind(room, n) {
    const s = await this.registryCall("bind", room, n);
    return s === 200 ? "ok" : s === 409 ? "used" : "unavailable";
  }
  // The late-commit check: true only when the registry confirms the binding for this room.
  async verify(room, n) { return (await this.registryCall("verify", room, n)) === 200; }
  callMs() { return (this.env && Number(this.env.CALL_MS)) || CALL_MS; }
  // Frees the tickets of rooms that hold nothing: no index and no keys. Every room is asked in parallel, each with a timeout,
  // so one silent room costs at most CALL_MS and is skipped. A room with an index or any key is left to its own timer.
  async reconcile() {
    const tickets = (await this.ctx.storage.get("tickets")) || {};
    const entries = Object.entries(tickets);
    const statuses = await Promise.all(entries.map(([, b]) => this.roomStatus(b.room)));
    let changed = false;
    entries.forEach(([n], i) => {
      const st = statuses[i];
      if (!st) return;                                   // no answer in time: skip, the next reconcile asks again
      if (st.index || st.keys > 0) return;               // counted, or holding anything: the room's own timer decides
      delete tickets[n]; changed = true;
    });
    if (changed) await this.w.put("tickets", tickets);
  }
  async roomStatus(room) {
    try {
      const res = await withTimeout(this.env.ROOMS.get(this.env.ROOMS.idFromName(room)).fetch(new Request("https://room.internal/internal/status")), this.callMs());
      return res.ok ? await res.json() : null;
    } catch { return null; }
  }

  async fetch(request) {
    const url = new URL(request.url), name = url.pathname.split("/")[3] || "";
    if (url.pathname.startsWith("/registry/")) return this.run(() => this.registry(request, url));
    if (url.pathname === "/internal/status") return this.statusAnswer();          // not queued: see status()
    if (url.pathname === "/internal/erase" && request.method === "POST") return this.run(() => this.eraseNow());   // the owner's revoke (adminFree)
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
    const room = url.pathname.split("/")[2];
    try {
      let stored = await this.ctx.storage.get("index");
      if (stored && stored.deadline <= Date.now()) { await this.eraseDue(stored); stored = undefined; }   // past its 7 days: erased on this contact (audit A13 M-1)
      else if (stored) { try { if ((await this.ctx.storage.getAlarm()) == null) await this.armAt(stored.deadline); } catch { /* the save's own timer step tries again */ } }
      const index = stored ? JSON.parse(JSON.stringify(stored)) : { rev: 0, names: {}, gen: 0 };   // a copy: nothing changes until the commit
      if (request.method === "GET" && !name) {
        if (!stored) return json({ error: "not found" }, 404);             // an unknown room is not reported as an empty one (audit R12 m-4)
        return json({ rev: index.rev, photos: Object.keys(index.names).filter(n => n !== "drawing").map(n => n.slice(2)) });
      }
      const entry = index.names[name];
      if (request.method === "GET") return await this.readCopy(name, entry);
      if (request.method === "DELETE") {
        // audit R10: compare-and-swap on the revision. A delete made from an old copy is refused, and a delete moves the revision on.
        const base = url.searchParams.get("base");
        if (base === null) return json({ error: "base required" }, 400);
        if (+base !== index.rev) return json({ rev: index.rev }, 409);
        if (!entry) return json({ ok: true, rev: index.rev });   // deleting what is not there changes nothing and does not restart the 7 days
        delete index.names[name]; index.deadline = Date.now() + KEEP; index.rev++; index.room = room;
        return await this.publish(index, { room, from, kind: "delete", keys: [], writes: [], bound: 0, prev: stored });
      }
      // PUT: refuse a too-big body from its declared length before reading any of it
      if ((+request.headers.get("content-length") || 0) > MAX_BLOB) return json({ error: "too large" }, 413);
      /* a room without an index is new: its first save must carry a ticket. The ticket is checked BEFORE the body is read (audit R12 m-3);
         the binding itself is made after the body is accepted. */
      let n = 0;
      if (!stored) {
        if (!keyOk(this.env && this.env.TICKET_KEY)) return json({ error: "relay not configured" }, 503);   // no key: no ticket can be checked, so no room is admitted
        n = await checkTicket(this.env.TICKET_KEY, request.headers.get("x-ticket") || "");
        if (!n) return json({ error: "ask the owner for a sync ticket" }, 401);
      }
      const body = await readCapped(request, MAX_BLOB);     // reads at most MAX_BLOB + 1 bytes, then stops
      if (body === "timeout") return json({ error: "upload too slow" }, 408);
      if (body === null) return json({ error: "too large" }, 413);
      if (!body.length) return json({ error: "empty body" }, 400);
      const used = Object.entries(index.names).reduce((s, [n, e]) => s + (n === name ? 0 : e.size), 0);
      if (body.length > MAX_BLOB || used + body.length > MAX_ROOM || (!entry && Object.keys(index.names).length >= MAX_NAMES)) return json({ error: "too large" }, 413);
      if (name === "drawing" && +url.searchParams.get("base") !== index.rev) return json({ rev: index.rev }, 409);
      /* a room without an index is new: its first save must carry a ticket, and the ticket is bound to this room (audit R10) */
      let ticket = 0;
      if (!stored) {
        const got = await this.bind(room, n);
        if (got === "used") return json({ error: "this ticket is already used by another room" }, 409);
        if (got === "unavailable") return json({ error: "relay busy, try later" }, 503);
        ticket = n;
      }
      const gen = (index.gen || 0) + 1, parts = Math.ceil(body.length / PART), keys = [], writes = [];
      for (let i = 0; i < parts; i++) {
        const key = partKey(name, gen, i);
        keys.push(key); writes.push([key, body.slice(i * PART, (i + 1) * PART)]);
      }
      index.gen = gen; index.names[name] = { parts, size: body.length, gen };
      if (name === "drawing") index.rev++;
      index.deadline = Date.now() + KEEP; index.room = room;
      if (ticket) index.ticket = ticket;
      return await this.publish(index, { room, from, kind: "put", keys, writes, bound: ticket, prev: stored });
    } catch {
      // an unexpected storage failure before the commit: nothing is answered as saved (the timer clears any leftovers)
      return json({ error: "relay busy, try later" }, 503);
    }
  }
  async readCopy(name, entry) {
    if (!entry) return json({ error: "not found" }, 404);
    try {
      const parts = [];
      for (let i = 0; i < entry.parts; i++) parts.push(await this.ctx.storage.get(partKey(name, entry.gen, i)));
      if (parts.some(p => p === undefined)) return json({ error: "stored copy is damaged" }, 500);   // never joined as the text "undefined"
      return new Response(new Blob(parts), { headers: { ...SECURE, "content-type": "application/octet-stream" } });
    } catch { return json({ error: "relay busy, try later" }, 503); }
  }

  /* The one place a room changes its index. Order: (1) the intent (the keys this save may write) is stored BEFORE the first
     write, and every key goes into the attempted list before its call, even if the call throws; (2) the parts; (3) for a new
     room, the late-commit check (the ticket is still bound to this room); (4) the index put, which is the commit. Any error in
     (1) to (4) goes to unsave(), which reads the index back to learn whether the commit happened. Never throws. */
  async publish(next, plan) {
    const txn = newTxn();
    next.txn = txn;
    const attempted = [];
    try {
      if (plan.keys.length) {
        attempted.push(...plan.keys);
        await this.w.put("intent", { txn, room: plan.room, keys: plan.keys });
      }
      for (const [key, value] of plan.writes) await this.w.put(key, value);
      if (plan.bound && !(await this.verify(plan.room, plan.bound))) throw new Error("ticket no longer bound to this room");   // R7 M-4, R9 F-1
      await this.w.put("index", next);                                                          // the commit point
    } catch {
      const outcome = await this.unsave(txn, attempted, plan);
      if (outcome !== "committed") return json({ error: outcome === "unknown" ? "relay busy, try later" : "not saved, try again" }, 503);
    }
    // committed. The erase timer must be set for the new deadline before the save is acknowledged (audit A13 M-1):
    // if the platform refuses it, the commit is rolled back and the save answered 503.
    if (!(await this.armAt(next.deadline))) return await this.rollBack(next, plan);
    try { await this.sweepOrphans(next); } catch { await this.armCleanup(); }   // the old copy and the intent are orphans now
    this.tell(plan.from);
    return json(plan.kind === "delete" ? { ok: true, rev: next.rev } : { rev: next.rev });
  }
  /* The timer could not be set for the new deadline. The previous index is written back, so the previous copy and its erase day
     stand; the new parts are then orphans and are removed. If even the write-back fails, the new copy stays with its own deadline
     and the room's state records it, so the next contact with the room or the registry sets the timer; the answer is "busy". */
  async rollBack(next, plan) {
    try {
      if (plan.prev) await this.w.put("index", plan.prev);
      else await this.w.delete("index");
    } catch {
      try {
        const meta = (await this.ctx.storage.get("meta")) || {};
        meta.room = next.room; meta.due = next.deadline;
        await this.w.put("meta", meta);
      } catch { /* the next contact still finds the deadline in the index */ }
      return json({ error: "relay busy, try later" }, 503);
    }
    try { await this.sweepOrphans(plan.prev); } catch { await this.armCleanup(); }   // the new parts are unnamed now
    return json({ error: "not saved, try again" }, 503);
  }
  /* After an error in publish(): read the index back. "committed" if it names this save's txn (the save succeeds). "unknown" if
     the index cannot be read (the intent stays; the timer decides from the index later). Otherwise "failed": remove what this save
     attempted, never a key the stored index names, and release the ticket when the room holds nothing. */
  async unsave(txn, attempted, plan) {
    let stored;
    try { stored = await this.ctx.storage.get("index"); }
    catch { await this.armCleanup(); return "unknown"; }
    if (stored && stored.txn === txn) return "committed";
    const keep = namedKeys(stored || null);
    const doomed = attempted.filter(k => !keep.has(k));
    if (attempted.length) doomed.push("intent");
    try { await deleteChunked(this.w, doomed); }
    catch { await this.armCleanup(); return "failed"; }                     // what is left is an orphan; the timer removes it
    if (plan.bound && !stored) {
      try { if ((await roomKeys(this.ctx.storage)).length === 0) await this.registryCall("release", plan.room); }
      catch { /* the registry's reconcile frees a room that holds nothing */ }
    }
    return "failed";
  }

  // Erases the room now (the owner's revoke). Its binding is freed by the registry once this answers 200.
  async eraseNow() {
    try {
      if (await this.ctx.storage.get("index")) await this.w.delete("index");
      await this.sweepOrphans(null);
      if ((await roomKeys(this.ctx.storage)).length > 0) return json({ error: "not erased" }, 503);
      return json({ ok: true });
    } catch { return json({ error: "not erased" }, 503); }
  }

  // Which object this is is written in its own storage (audit R11): the registry writes kind "registry" on its first operation.
  // ctx.id.name is NOT used: in production it can be undefined inside the object, and then the registry would run the room timer.
  async alarm() {
    let kind;
    try { kind = await this.ctx.storage.get("kind"); }
    catch { await this.armAt(Date.now() + backoff(1)); return; }   // unknown role: never guess; try again later
    const bounded = task => this.serial(() => { this.current = { open: true }; return task().catch(() => this.armAt(Date.now() + backoff(1))); });
    if (kind === "registry") return bounded(() => this.reconcileTimer());   // the registry's own timer: it re-checks its rooms, and never erases itself
    return bounded(() => this.onTimer());
  }
  // The registry's timer: reconcile, then re-arm. A failed reconcile is kept for the next run, with backoff.
  async reconcileTimer() {
    try { await this.reconcile(); } catch { await this.armAt(Date.now() + backoff(1)); return; }
    let left = 0;
    try { left = Object.keys((await this.ctx.storage.get("tickets")) || {}).length; } catch { await this.armAt(Date.now() + RECONCILE); return; }
    if (left > 0) await this.armAt(Date.now() + RECONCILE);   // with no ticket bound there is nothing to check: no timer (audit A13 m-C)
  }
  /* The room's timer. Every run ends by re-arming: with the next deadline when the room is live or the work is unfinished,
     with backoff after a failure. The bookkeeping of a failed run is guarded, so the re-arm always happens (R7 M-3, R9 F-3). */
  async onTimer() {
    let next = null;
    try {
      next = await this.expireOrKeep();
      if (next != null && !(await this.armAt(next))) throw new Error("erase timer refused");   // a refused re-arm is a failed run: counted, and retried with backoff
    } catch (e) {
      let n = 1;
      try {
        const meta = (await this.ctx.storage.get("meta")) || {};
        n = (meta.attempts || 0) + 1; meta.attempts = n;
        if (n >= STUCK_AFTER) meta.stuck = { attempts: n, at: Date.now(), message: String((e && e.message) || e) };
        await this.w.put("meta", meta);
      } catch { /* the count is lost for this run; the next failed run counts again */ }
      await this.armAt(Date.now() + backoff(n));
      return;
    }
    try { await this.w.delete("meta"); } catch { /* the count is reset by the next successful run */ }   // success: attempts and the stuck note reset (R7 m-2)
    if (next != null) await this.armAt(next);
  }
  // One timer run. Returns the next deadline while the room is live, or null once the room is gone. Throws on failure (re-armed by onTimer).
  async expireOrKeep() {
    const index = await this.ctx.storage.get("index");
    if (index && index.deadline > Date.now()) { await this.sweepOrphans(index); return index.deadline; }   // a live room: orphans of a failed save go now
    const room = await this.eraseDue(index);
    // a room with no id left in its state holds nothing: the registry's reconcile frees its ticket
    if (room && (await this.registryCall("release", room)) !== 200) throw new Error("registry release failed");
    return null;
  }
  /* Erases a room whose deadline has passed (or whose timer is run for that): its index, then every key, the intent too.
     The room id is written to "meta" first, so the ticket release can still be made after a failure, on a later run (audit R11, A13 M-1).
     The ticket itself is freed by the release, or by the registry's reconcile once the room holds nothing. */
  async eraseDue(index) {
    const meta = (await this.ctx.storage.get("meta")) || {};
    let room = (index && index.room) || meta.room || "";
    if (!room) { const i = await this.ctx.storage.get("intent"); room = (i && i.room) || ""; }
    if (room && meta.room !== room) { meta.room = room; await this.w.put("meta", meta); }
    if (index) await this.w.delete("index");
    await this.sweepOrphans(null);
    if ((await roomKeys(this.ctx.storage)).length > 0) throw new Error("keys remain after cleanup");
    return room;
  }
  webSocketMessage() { /* devices only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
}
