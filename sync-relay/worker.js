/* Relay between a user's own phone and laptop. It stores only data already encrypted on the device,
   under a room name derived from the pairing code. A room is erased after 7 days without use. */
const PART = 1_000_000, MAX_BLOB = 6_000_000, MAX_ROOM = 150_000_000, MAX_NAMES = 1500, KEEP = 7 * 24 * 3600 * 1000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "content-type": "application/json" } });

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    const m = new URL(request.url).pathname.match(/^\/r\/([a-f0-9]{32})(?:\/(live|drawing|p-[a-z0-9-]{5,40}))?$/);
    if (!m) return json({ error: "not found" }, 404);
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
  }
};

export class Room {
  constructor(ctx) { this.ctx = ctx; }
  async index() { return (await this.ctx.storage.get("index")) || { rev: 0, names: {} }; }
  tell(from) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() !== from) { try { ws.send("changed"); } catch { /* gone */ } } }
  async drop(name, entry) { if (entry) await this.ctx.storage.delete(Array.from({ length: entry.parts }, (_, i) => `${name}#${i}`)); }

  async fetch(request) {
    const url = new URL(request.url), name = url.pathname.split("/")[3] || "", from = url.searchParams.get("c") || "";
    if (name === "live") {
      if (request.headers.get("upgrade") !== "websocket") return json({ error: "websocket only" }, 426);
      if (this.ctx.getWebSockets().length >= 8) return json({ error: "too many devices" }, 429);
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment(from);
      return new Response(null, { status: 101, webSocket: client });
    }
    const index = await this.index();
    if (request.method === "GET" && !name) return json({ rev: index.rev, photos: Object.keys(index.names).filter(n => n !== "drawing").map(n => n.slice(2)) });
    const entry = index.names[name];
    if (request.method === "GET") {
      if (!entry) return json({ error: "not found" }, 404);
      const parts = [];
      for (let i = 0; i < entry.parts; i++) parts.push(await this.ctx.storage.get(`${name}#${i}`));
      return new Response(new Blob(parts), { headers: { ...CORS, "content-type": "application/octet-stream" } });
    }
    if (!name) return json({ error: "not allowed" }, 405);
    await this.ctx.storage.setAlarm(Date.now() + KEEP);
    if (request.method === "DELETE") {
      await this.drop(name, entry); delete index.names[name];
      await this.ctx.storage.put("index", index); this.tell(from);
      return json({ ok: true });
    }
    if (request.method !== "PUT") return json({ error: "not allowed" }, 405);
    const body = new Uint8Array(await request.arrayBuffer());
    const used = Object.entries(index.names).reduce((s, [n, e]) => s + (n === name ? 0 : e.size), 0);
    if (!body.length || body.length > MAX_BLOB || used + body.length > MAX_ROOM || (!entry && Object.keys(index.names).length >= MAX_NAMES)) return json({ error: "too large" }, 413);
    /* the drawing is only replaced by someone who has seen the latest one */
    if (name === "drawing" && +url.searchParams.get("base") !== index.rev) return json({ rev: index.rev }, 409);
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
