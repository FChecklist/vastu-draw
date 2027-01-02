/* Project VDRW. Change CHG-VDRW-20270102-003. Date 2027-01-02.
   Purpose: a small internal Worker, "vastu-draw-mail". Only the Vastu Draw Pages Functions can call it (service binding):
   it has no web address. It does two things:
   1. sends the sign-in code e-mail through Cloudflare's own e-mail binding, so no e-mail key or token is needed.
      It takes only an address and a 6-digit code and writes the message itself, so it cannot be used to send any other mail;
   2. every hour deletes old sign-in values from the database, also when nobody is signing in (the privacy page promises this).
   It logs nothing. */
const EMAIL = /^[^\s@<>,;:"']{1,64}@[^\s@<>,;:"']{1,190}\.[^\s@<>,;:"']{2,}$/;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/* the e-mail: plain words, with the mark at the very top (owner rule of 2 Dec 2026: every e-mail shows it) */
export function codeMail(code) {
  const body = "Your Vastu Draw sign-in code is " + code + "\n\nType this code on the sign-in screen. It works once, for 15 minutes.\nIf you did not ask for it, ignore this e-mail.";
  return {
    subject: "Your Vastu Draw sign-in code: " + code,
    text: "\u0967\u0969\u096f\n\n" + body,
    html: '<!doctype html><html><body><div class="mark139 notranslate" lang="hi" translate="no" style="text-align:center;font-size:6px;font-weight:700;line-height:1">\u0967\u0969\u096f</div><div style="white-space:pre-wrap;font-family:sans-serif">' + body + "</div></body></html>"
  };
}

/* old values go: a code as soon as it has expired, a try counter after two days */
export async function cleanup(db, now = Date.now()) {
  const jobs = [["DELETE FROM signin_code WHERE expires_ms < ?1", now], ["DELETE FROM rate_hits WHERE window_start < ?1", Math.floor(now / 1000) - 2 * 86400]];
  for (const [sql, before] of jobs) {
    try { await db.prepare(sql).bind(before).run(); }
    catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }   // before the first sign-in there is no table yet
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname, ready = !!(env.EMAIL && env.MAIL_FROM && env.DB);
    if (path === "/health" && request.method === "GET") return json(ready ? 200 : 503, { ok: ready });
    if (path !== "/send" || request.method !== "POST") return json(404, { ok: false });
    const b = await request.json().catch(() => null);
    if (!b || typeof b.to !== "string" || b.to.length > 254 || !EMAIL.test(b.to) || typeof b.code !== "string" || !/^\d{6}$/.test(b.code)) return json(400, { ok: false });
    if (!ready) return json(503, { ok: false });
    try {
      await env.EMAIL.send({ from: { email: env.MAIL_FROM, name: "Vastu Draw" }, to: b.to, ...codeMail(b.code) });
      return json(200, { ok: true });
    } catch { return json(502, { ok: false }); }   // the reason is not passed on or logged: it can hold the address
  },
  async scheduled(event, env) { await cleanup(env.DB); }
};
