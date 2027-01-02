// Project VDRW. Change CHG-VDRW-20270102-002. Sign-in server rules, with made-up users, a fake mail sender and a database in memory.
// Run: node --test signin.test.js
const test = require("node:test"), assert = require("node:assert/strict");

async function setup(sendOk = true) {
  const auth = await import("./functions/_lib/signin.mjs");
  const { memoryD1 } = await import("./tools/memory-d1.mjs");
  const DB = memoryD1(), env = { AUTH_SECRET: "test-only-secret-0000000000000000", DB }, mails = [];
  const send = async (_e, to, mail) => { mails.push({ to, ...mail }); return sendOk; };
  let now = Date.UTC(2027, 0, 2, 10, 0, 0);
  const call = async (name, body, o = {}) => {
    const headers = { "CF-Connecting-IP": o.ip || "203.0.113.5", ...(body ? { "content-type": "application/json" } : {}), ...(o.cookie ? { cookie: o.cookie } : {}) };
    const r = await auth.handle(new Request("https://vd.test/api/auth/" + name, { method: o.method || (body ? "POST" : "GET"), headers, body: body ? JSON.stringify(body) : undefined }), o.env || env, now, send);
    return { status: r.status, body: await r.json(), cookie: r.headers.get("set-cookie") };
  };
  const code = () => mails.at(-1).subject.match(/\d{6}$/)[0];
  const other = c => c === "000000" ? "000001" : "000000";
  return { auth, call, code, other, mails, DB, env, later: ms => { now += ms; } };
}
const WRONG = { ok: false, error: "wrong_code" };

test("a code signs in once, with a locked-down cookie that stays good", async () => {
  const s = await setup();
  assert.deepEqual((await s.call("start", { email: " Asha.Test@Gmail.com " })).body, { ok: true });
  assert.equal(s.mails[0].to, "asha.test@gmail.com");
  assert.ok(s.mails[0].text.startsWith("\u0967\u0969\u096f"));
  assert.doesNotMatch(s.mails[0].text, /\b(we|our|us)\b/i);
  const ok = await s.call("verify", { email: "asha.test@gmail.com", code: s.code() });
  assert.equal(ok.status, 200);
  for (const p of [/^vd_session=/, /HttpOnly/, /Secure/, /SameSite=Lax/, /Max-Age=34560000/]) assert.match(ok.cookie, p);
  assert.deepEqual((await s.call("verify", { email: "asha.test@gmail.com", code: s.code() })).body, WRONG);   // single use
  const cookie = ok.cookie.split(";")[0];
  assert.equal((await s.call("me", null, { cookie })).body.signedIn, true);
  assert.equal((await s.call("me", null, { cookie })).cookie, null);
  s.later(30 * 86400000);
  assert.match((await s.call("me", null, { cookie })).cookie, /^vd_session=/);                                // renewed
  assert.equal((await s.call("me", null, { cookie: cookie.replace(/.$/, c => c === "0" ? "1" : "0") })).body.signedIn, false);
  assert.equal((await s.call("me")).body.signedIn, false);
  s.later(400 * 86400000);
  assert.equal((await s.call("me", null, { cookie })).body.signedIn, false);
});
test("nothing readable is stored: no e-mail, code or network address", async () => {
  const s = await setup();
  await s.call("start", { email: "ravi.test@yahoo.com" });
  const rows = JSON.stringify([(await s.DB.prepare("SELECT * FROM signin_code").all()).results, (await s.DB.prepare("SELECT * FROM rate_hits").all()).results]);
  for (const secret of ["ravi", "yahoo", '"' + s.code() + '"', "203.0.113.5"]) assert.ok(!rows.includes(secret), secret);
});
test("an expired code, five wrong tries, and a replaced code stop working", async () => {
  const s = await setup(), email = "meena.test@example.com";
  await s.call("start", { email });
  const first = s.code();
  s.later(15 * 60000 + 1);
  assert.deepEqual((await s.call("verify", { email, code: first })).body, WRONG);
  await s.call("start", { email });
  for (let i = 0; i < 5; i++) assert.deepEqual((await s.call("verify", { email, code: s.other(s.code()) })).body, WRONG);
  assert.deepEqual((await s.call("verify", { email, code: s.code() })).body, WRONG);   // the right code, too late
  await s.call("start", { email });
  assert.equal((await s.call("verify", { email, code: s.code() })).status, 200);
});
test("guesses sent at the same moment do not get more than five tries, and a code signs in only one of them", async () => {
  const s = await setup(), email = "p.test@example.com";
  await s.call("start", { email });
  await Promise.all(Array.from({ length: 20 }, () => s.call("verify", { email, code: s.other(s.code()) })));
  assert.equal((await s.call("verify", { email, code: s.code() })).status, 401);
  await s.call("start", { email });
  const all = await Promise.all([1, 2, 3].map(() => s.call("verify", { email, code: s.code() })));
  assert.equal(all.filter(a => a.status === 200).length, 1);
});
test("an address that never asked gets the same answer as a wrong code", async () => {
  const s = await setup();
  await s.call("start", { email: "known.test@example.com" });
  const a = await s.call("verify", { email: "known.test@example.com", code: s.other(s.code()) });
  const b = await s.call("verify", { email: "nobody.test@example.com", code: "123456" });
  assert.deepEqual([a.status, a.body], [b.status, b.body]);
});
test("sending is limited per address (hour and day), per network and in total; checking per network", async () => {
  let s = await setup();
  const start = (email, ip) => s.call("start", { email }, { ip }).then(a => a.status);
  for (let i = 0; i < 3; i++) assert.equal(await start("a.test@example.com"), 200);
  assert.equal(await start("a.test@example.com"), 429);
  for (let i = 0; i < 7; i++) { s.later(3600000); await start("a.test@example.com"); await start("a.test@example.com"); await start("a.test@example.com"); }
  s.later(3600000);
  assert.equal(await start("a.test@example.com"), 429, "day limit");
  assert.equal(s.mails.length, 10);
  s = await setup();
  for (let i = 0; i < 10; i++) assert.equal(await start("u" + i + ".test@example.com"), 200);
  assert.equal(await start("u10.test@example.com"), 429);
  for (let i = 0; i < 290; i++) assert.equal(await start("t" + i + ".test@example.com", "10.0." + (i >> 3) + ".1"), 200);
  assert.equal(await start("last.test@example.com", "192.0.2.9"), 429, "total limit");
  for (let i = 0; i < 30; i++) await s.call("verify", { email: "x.test@example.com", code: "111111" }, { ip: "192.0.2.50" });
  assert.equal((await s.call("verify", { email: "x.test@example.com", code: "111111" }, { ip: "192.0.2.50" })).status, 429);
});
test("bad input, failed mail and missing settings", async () => {
  const s = await setup(false);
  assert.equal((await s.call("start", { email: "no-at-sign" })).status, 422);
  assert.equal((await s.call("start", { email: "a@b.com,c@d.com" })).status, 422);
  assert.equal((await s.call("start", { email: "x".repeat(3000) })).status, 400);
  assert.equal((await s.call("start", null)).status, 405);
  assert.equal((await s.call("nothing")).status, 404);
  assert.equal((await s.call("start", { email: "z.test@example.com" })).body.error, "mail_failed");
  assert.equal((await s.call("me", null, { env: {} })).status, 500);
});
test("the real sender refuses to send when not set up, and reports what Cloudflare answers", async t => {
  const s = await setup(), mail = s.auth.codeMail("123456"), calls = [];
  const env = { CLOUDFLARE_EMAIL_TOKEN: "test-token", CLOUDFLARE_ACCOUNT_ID: "0".repeat(32), MAIL_FROM: "signin@example.com" };
  let answer = { success: true, result: { delivered: ["a.test@example.com"], queued: [] } };
  t.mock.method(globalThis, "fetch", async (url, o) => { calls.push({ url, body: JSON.parse(o.body) }); return Response.json(answer); });
  assert.equal(await s.auth.sendCloudflareMail({}, "a.test@example.com", mail), false);
  assert.equal(calls.length, 0);
  assert.equal(await s.auth.sendCloudflareMail(env, "a.test@example.com", mail), true);
  assert.equal(calls[0].body.from.address, "signin@example.com");
  answer = { success: true, result: { delivered: [], queued: [] } };
  assert.equal(await s.auth.sendCloudflareMail(env, "a.test@example.com", mail), false);
});
