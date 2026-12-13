/* Relay between a user's own phone and laptop. It stores only data already encrypted on the device,
   under a room name derived from the pairing code. A room is erased after 7 days without use.
   Version 1.0.7 (relay hardening, 13 Dec 2026, from the audits G and H). Not deployed: the owner holds the deploy. */
const PART = 1_000_000;            // one stored part is at most 1 MB
const MAX_BLOB = 6_000_000;        // one saved item is at most 6 MB
const MAX_ROOM = 50_000_000;       // a room holds at most 50 MB in total (was 150 MB): limits how much one room can take
const MAX_NAMES = 1500;            // a room holds at most 1500 saved items
const MAX_FROM = 64;               // the device tag (query value c) is cut to 64 characters
const MAX_SOCKETS = 8;             // a room accepts at most 8 live connections
const KEEP = 7 * 24 * 3600 * 1000; // a room is erased 7 days after its last save or delete
// Every answer says "do not store": a relay answer must never sit in a browser or proxy cache.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "content-type": "application/json" } });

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
  constructor(ctx) {
    this.ctx = ctx;
    this.queue = Promise.resolve();   // every request to this room waits its turn here
  }
  // One request at a time per room. Without this, two saves could both read the same index before either writes
  // (a lost update), and a read could see half-written parts.
  run(task) {
    const done = this.queue.then(task, task);
    this.queue = done.catch(() => {});
    return done;
  }
  async index() { return (await this.ctx.storage.get("index")) || { rev: 0, names: {} }; }
  tell(from) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== from) { try { ws.send("changed"); } catch { /* gone */ } } }
  async drop(name, entry) { if (entry) await this.ctx.storage.delete(Array.from({ length: entry.parts }, (_, i) => `${name}#${i}`)); }

  async fetch(request) {
    const url = new URL(request.url), name = url.pathname.split("/")[3] || "";
    const from = (url.searchParams.get("c") || "").slice(0, MAX_FROM);
    if (name === "live") {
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
    const index = await this.index();
    if (request.method === "GET" && !name) return json({ rev: index.rev, photos: Object.keys(index.names).filter(n => n !== "drawing").map(n => n.slice(2)) });
    const entry = index.names[name];
    if (request.method === "GET") {
      if (!entry) return json({ error: "not found" }, 404);
      const parts = [];
      for (let i = 0; i < entry.parts; i++) parts.push(await this.ctx.storage.get(`${name}#${i}`));
      return new Response(new Blob(parts), { headers: { ...CORS, "content-type": "application/octet-stream" } });
    }
    if (request.method === "DELETE") {
      await this.ctx.storage.setAlarm(Date.now() + KEEP);    // the room's 7 days start again only for a real change
      await this.drop(name, entry); delete index.names[name];
      await this.ctx.storage.put("index", index); this.tell(from);
      return json({ ok: true });
    }
    // PUT: refuse a too-big body from its declared length before reading any of it
    if ((+request.headers.get("content-length") || 0) > MAX_BLOB) return json({ error: "too large" }, 413);
    const body = new Uint8Array(await request.arrayBuffer());
    const used = Object.entries(index.names).reduce((s, [n, e]) => s + (n === name ? 0 : e.size), 0);
    if (!body.length || body.length > MAX_BLOB || used + body.length > MAX_ROOM || (!entry && Object.keys(index.names).length >= MAX_NAMES)) return json({ error: "too large" }, 413);
    /* the drawing is only replaced by someone who has seen the latest one (checked inside the room's queue) */
    if (name === "drawing" && +url.searchParams.get("base") !== index.rev) return json({ rev: index.rev }, 409);
    await this.ctx.storage.setAlarm(Date.now() + KEEP);      // accepted saves only
    await this.drop(name, entry);
    const parts = Math.ceil(body.length / PART);
    for (let i = 0; i < parts; i++) await this.ctx.storage.put(`${name}#${i}`, body.slice(i * PART, (i + 1) * PART));
    index.names[name] = { parts, size: body.length };
    if (name === "drawing") index.rev++;
    await this.ctx.storage.put("index", index); this.tell(from);
    return json({ rev: index.rev });
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
  webSocketMessage() { /* devices only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
}
