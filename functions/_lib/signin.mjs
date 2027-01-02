/* Project VDRW. Change CHG-VDRW-20270102-003. Date 2027-01-02.
   Purpose: sign-in by a one-time code sent to an e-mail address (same rules as the rajatsir.com sign-in).
   The e-mail itself is written and sent by mail-worker/ (no key or token).
   What is kept on the server: only keyed hashes (never a readable e-mail address, code or network address), and only for a short time.
   - A code works once, for 15 minutes, and stops working after 5 wrong tries.
   - Sending and checking are counted, so nobody can flood an inbox or guess codes.
   - The answers are the same whether or not an address has signed in before. */
export const CODE_TTL_MS = 15 * 60 * 1000;
export const MAX_TRIES = 5;
export const LIMITS = { emailHour: 3, emailDay: 10, ipHour: 10, allHour: 300, verifyIpHour: 30 };
export const SESSION_DAYS = 400;                       // the longest life a browser accepts for a cookie
export const COOKIE = "vd_session";
const DAY = 86400000;
const EMAIL = /^[^\s@<>,;:"']{1,64}@[^\s@<>,;:"']{1,190}\.[^\s@<>,;:"']{2,}$/;
const enc = new TextEncoder();

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS signin_code (eh TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_ms INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS rate_hits (bucket TEXT NOT NULL, window_start INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY (bucket, window_start))"
];

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });

async function hmac(secret, data) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)))].map(b => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
/* exactly 6 digits, every value equally likely */
function newCode() {
  const buf = new Uint32Array(1), limit = Math.floor(0xffffffff / 1e6) * 1e6;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return String(buf[0] % 1e6).padStart(6, "0");
}
/* counts one use of a limit; answers how many there are in this window, this one included */
async function hit(db, bucket, seconds, now) {
  const start = Math.floor(now / 1000 / seconds) * seconds;
  const row = await db.prepare("INSERT INTO rate_hits (bucket, window_start, hits) VALUES (?1, ?2, 1) ON CONFLICT(bucket, window_start) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(bucket, start).first();
  return row ? row.hits : 1;
}
/* a small request body only: reading stops past 2000 bytes */
async function readBody(request) {
  /* the type must be exactly JSON: a "simple" type that only mentions it could be sent by another website without permission */
  if ((request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) return null;
  const reader = request.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 2000) { await reader.cancel(); return null; }
    parts.push(value);
  }
  try {
    const j = JSON.parse(await new Blob(parts).text());
    return j && typeof j === "object" ? j : null;
  } catch { return null; }
}
const normEmail = v => typeof v === "string" ? v.trim().toLowerCase() : "";
/* the network that is counted: an IPv4 address, or the first half (/64) of an IPv6 address, because one user holds a whole /64 */
export function netOf(ip) {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);          // an IPv4 address written the IPv6 way
  const [head, tail] = ip.split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const all = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return all.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}
const ipKey = (env, request, now) => hmac(env.AUTH_SECRET, "ip|" + new Date(now).toISOString().slice(0, 10) + "|" + netOf(request.headers.get("CF-Connecting-IP") || "0.0.0.0"));

/* hands the address and the code to the internal mail Worker (service binding MAIL, see mail-worker/). true only when it sent the message. */
export async function sendViaMailWorker(env, to, code) {
  if (!env.MAIL) return false;
  try {
    const r = await env.MAIL.fetch("https://mail.internal/send", {
      method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, code })
    });
    const j = r.ok ? await r.json().catch(() => null) : null;
    return !!j && j.ok === true;
  } catch { return false; }
}

/* for the release check: are the mail settings in place? Nothing is sent. */
async function health(env) {
  let mail = false;
  try { mail = !!env.MAIL && (await env.MAIL.fetch("https://mail.internal/health", { signal: AbortSignal.timeout(8000) })).ok; } catch {}
  return json(mail ? 200 : 503, { ok: mail, mail });
}

async function start(request, env, now, send) {
  const b = await readBody(request);
  if (!b) return json(400, { ok: false, error: "bad_request" });
  const email = normEmail(b.email);
  if (email.length > 254 || !EMAIL.test(email)) return json(422, { ok: false, error: "bad_email" });
  const db = env.DB, eh = await hmac(env.AUTH_SECRET, "email|" + email), ip = await ipKey(env, request, now);
  await db.prepare("DELETE FROM signin_code WHERE expires_ms < ?1").bind(now).run();
  await db.prepare("DELETE FROM rate_hits WHERE window_start < ?1").bind(Math.floor(now / 1000) - 2 * 86400).run();
  /* in this order: one address or one network that is over its own limit does not use up the limit shared by everyone */
  const over = (await hit(db, "ip:" + ip, 3600, now)) > LIMITS.ipHour ||
    (await hit(db, "eh:" + eh, 3600, now)) > LIMITS.emailHour ||
    (await hit(db, "ed:" + eh, 86400, now)) > LIMITS.emailDay ||
    (await hit(db, "all", 3600, now)) > LIMITS.allHour;
  if (over) return json(429, { ok: false, error: "rate_limited" }, { "Retry-After": "3600" });
  const code = newCode();
  await db.prepare("INSERT INTO signin_code (eh, code_hash, expires_ms, tries) VALUES (?1, ?2, ?3, 0) ON CONFLICT(eh) DO UPDATE SET code_hash = ?2, expires_ms = ?3, tries = 0")
    .bind(eh, await hmac(env.AUTH_SECRET, "code|" + eh + "|" + code), now + CODE_TTL_MS).run();
  if (!(await send(env, email, code))) return json(502, { ok: false, error: "mail_failed" });
  return json(200, { ok: true });
}

async function mintCookie(env, now) {
  const until = String(now + SESSION_DAYS * DAY);
  return COOKIE + "=" + until + "." + (await hmac(env.AUTH_SECRET, "session|" + until)) + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + SESSION_DAYS * 86400;
}

async function verify(request, env, now) {
  const b = await readBody(request);
  if (!b) return json(400, { ok: false, error: "bad_request" });
  const db = env.DB;
  if ((await hit(db, "v:" + (await ipKey(env, request, now)), 3600, now)) > LIMITS.verifyIpHour) return json(429, { ok: false, error: "rate_limited" }, { "Retry-After": "3600" });
  /* one answer for every failure: wrong, expired, used, too many tries, or no code asked for */
  const wrong = () => json(401, { ok: false, error: "wrong_code" });
  const email = normEmail(b.email), code = typeof b.code === "string" ? b.code.trim() : "";
  if (!EMAIL.test(email) || !/^\d{6}$/.test(code)) return wrong();
  const eh = await hmac(env.AUTH_SECRET, "email|" + email);
  /* the try is counted first, in one statement, so guesses sent at the same moment cannot slip past the limit */
  const row = await db.prepare("UPDATE signin_code SET tries = tries + 1 WHERE eh = ?1 AND tries < ?2 AND expires_ms >= ?3 RETURNING code_hash").bind(eh, MAX_TRIES, now).first();
  if (!row || !safeEqual(await hmac(env.AUTH_SECRET, "code|" + eh + "|" + code), row.code_hash)) return wrong();
  /* single use: only the request that removes the code gets signed in */
  const claimed = await db.prepare("DELETE FROM signin_code WHERE eh = ?1 AND code_hash = ?2 RETURNING eh").bind(eh, row.code_hash).first();
  if (!claimed) return wrong();
  return json(200, { ok: true }, { "Set-Cookie": await mintCookie(env, now) });
}

/* is this browser signed in? The cookie is renewed at most once a day, so a phone in use stays signed in. */
async function me(request, env, now) {
  const m = (request.headers.get("cookie") || "").split(/;\s*/).find(c => c.startsWith(COOKIE + "="));
  const [until, sig] = m ? m.slice(COOKIE.length + 1).split(".") : [];
  if (!until || !sig || !safeEqual(sig, await hmac(env.AUTH_SECRET, "session|" + until)) || !(Number(until) > now)) return json(200, { ok: true, signedIn: false });
  const renew = Number(until) - now < (SESSION_DAYS - 1) * DAY;
  return json(200, { ok: true, signedIn: true }, renew ? { "Set-Cookie": await mintCookie(env, now) } : {});
}

const ready = new WeakMap();
/* the one entry point for /api/auth/*; `send` is replaced by a fake in the tests */
export async function handle(request, env, now = Date.now(), send = sendViaMailWorker) {
  const name = new URL(request.url).pathname.replace(/^\/api\/auth\//, "");
  const method = { start: "POST", verify: "POST", me: "GET", health: "GET" }[name];
  if (!method) return json(404, { ok: false, error: "not_found" });
  if (request.method !== method) return json(405, { ok: false, error: "method" }, { Allow: method });
  /* a page of another website must not be able to ask for codes through a visitor's browser */
  const origin = request.headers.get("origin");
  if (method === "POST" && origin && origin !== new URL(request.url).origin) return json(403, { ok: false, error: "bad_origin" });
  /* not set up: a server error, never "signed out", so a phone that is already signed in stays so */
  if (!env.AUTH_SECRET || !env.DB) return json(500, { ok: false, error: "misconfigured" });
  if (name === "me") return me(request, env, now);
  if (!ready.has(env.DB)) {
    await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
    ready.set(env.DB, true);
  }
  if (name === "health") return health(env);
  return name === "start" ? start(request, env, now, send) : verify(request, env, now);
}
