// Project VDRW. Relay 2.1.0 (audit R12): tests for the findings of the R12 audit on 8f5b09b.
// run: node --test relay-r12.test.js     (no network, no Cloudflare: the platform is simulated by sync-relay/tools/relay-sim.mjs)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const T = p => path.join(__dirname, p);
const url = p => pathToFileURL(p).href;
const KEY = 'test-ticket-key-0123456789abcdef';     // 32 bytes: the shortest key the relay accepts
const APP = 'https://vastu-draw.pages.dev';
const hex = n => n.toString(16).padStart(32, '0');
const A = hex(0xa1), B = hex(0xb2), C = hex(0xc3);
const SMALL = new Uint8Array([65, 66]);
const ADMIN = 'admin-key-0123456789abcdef0123456789';   // 36 bytes

let mod, tk, rs;
async function load() {
  if (!mod) {
    mod = await import(url(T('sync-relay/worker.js')));
    tk = await import(url(T('sync-relay/tickets.js')));
    rs = await import(url(T('sync-relay/tools/relay-sim.mjs')));
  }
}
async function withSim(key, fn, env = {}) {
  await load();
  const s = new rs.Sim(mod, key, env);
  try { return await fn(s); } finally { s.restore(); }
}
// The Worker entry, as Cloudflare calls it: the Durable Objects come from the simulated relay.
const entry = (s, extra = {}) => ({
  TICKET_KEY: s.envBase.TICKET_KEY, ADMIN_KEY: undefined,
  ROOMS: { idFromName: n => n, get: id => s.object(id) },
  ...extra,
});
const req = (path, init = {}) => new Request(`https://vastu-draw-sync.example.workers.dev${path}`, init);
const code = (n, key = KEY) => tk.makeTicket(key, n);

// ---- F-1: a short TICKET_KEY is refused (the HMAC input is public, so a short key can be guessed from one ticket) ----
test('R12 F-1: a TICKET_KEY shorter than 32 bytes admits no new room (503 relay not configured) and the tools refuse it', async () => {
  for (const short of ['1', 'x'.repeat(31), 'é'.repeat(15)]) {   // 31 bytes in UTF-8 is still too short
    await withSim(short, async s => {
      const r = await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await tk.makeTicket(KEY, 3) }, body: SMALL }), entry(s));
      assert.equal(r.status, 503, `key of ${new TextEncoder().encode(short).length} bytes`);
      assert.equal((await r.json()).error, 'relay not configured');
      assert.equal(s.store(A).data.has('index'), false, 'nothing stored');
    });
  }
  // the library refuses to make or check tickets with a short key
  await load();
  await assert.rejects(tk.makeTicket('short', 1), /at least 32 bytes/);
  assert.equal(await tk.checkTicket('short', await tk.makeTicket(KEY, 1)), null);
  assert.equal(tk.keyOk('a'.repeat(32)), true);
  assert.equal(tk.keyOk('a'.repeat(31)), false);
});
test('R12 F-1: the owner tool refuses a short key with a message and exit 1, and prints 20 tickets for a 32-byte key', async () => {
  const toolPath = T('sync-relay/tools/make-tickets.mjs');
  const short = spawnSync(process.execPath, [toolPath], { env: { ...process.env, TICKET_KEY: 'short' }, encoding: 'utf8' });
  assert.equal(short.status, 1);
  assert.match(short.stderr, /at least 32 bytes/);
  assert.equal(short.stdout.trim(), '', 'no ticket is printed for a short key');
  const ok = spawnSync(process.execPath, [toolPath], { env: { ...process.env, TICKET_KEY: KEY }, encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout.trim().split('\n').length, 20, '20 tickets');
});
function worker() { return mod; }

// ---- F-2: CORS for the app origin only; no wildcard; Vary: Origin; preflight answered ----
test('R12 F-2: the app origin may read answers; another origin and no origin get no CORS headers; no wildcard anywhere', async () => {
  await withSim(KEY, async s => {
    const put = await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { origin: APP, 'x-ticket': await code(1) }, body: SMALL }), entry(s));
    assert.equal(put.status, 200);
    assert.equal(put.headers.get('access-control-allow-origin'), APP, 'exactly the app origin');
    assert.equal(put.headers.get('vary'), 'Origin');
    assert.equal(put.headers.get('cache-control'), 'no-store');
    assert.equal(put.headers.get('x-content-type-options'), 'nosniff');
    const other = await worker().default.fetch(req(`/r/${A}/drawing`, { headers: { origin: 'https://evil.example' } }), entry(s));
    assert.equal(other.status, 200);
    assert.equal(other.headers.get('access-control-allow-origin'), null, 'another origin gets no CORS header');
    assert.equal(other.headers.get('vary'), 'Origin');
    const none = await worker().default.fetch(req(`/r/${A}/drawing`), entry(s));
    assert.equal(none.headers.get('access-control-allow-origin'), null, 'no origin, no CORS header');
    const err = await worker().default.fetch(req(`/r/zz`, { headers: { origin: APP } }), entry(s));
    assert.equal(err.status, 404);
    assert.equal(err.headers.get('access-control-allow-origin'), APP, 'an error answer for the app origin says so too');
    for (const r of [put, other, none, err]) assert.notEqual(r.headers.get('access-control-allow-origin'), '*');
  });
});
test('R12 F-2: a preflight is answered for the app origin with the allowed methods and x-ticket; a wrong origin gets no allow headers', async () => {
  await withSim(KEY, async s => {
    const ok = await worker().default.fetch(req(`/r/${A}/drawing`, { method: 'OPTIONS', headers: { origin: APP, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'x-ticket,content-type' } }), entry(s));
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get('access-control-allow-origin'), APP);
    assert.match(ok.headers.get('access-control-allow-methods'), /PUT/);
    assert.match(ok.headers.get('access-control-allow-headers'), /x-ticket/);
    assert.match(ok.headers.get('access-control-allow-headers'), /content-type/);
    const bad = await worker().default.fetch(req(`/r/${A}/drawing`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'PUT' } }), entry(s));
    assert.equal(bad.status, 204);
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
    assert.equal(bad.headers.get('access-control-allow-methods'), null);
    assert.equal(bad.headers.get('access-control-allow-headers'), null);
  });
});

// ---- F-3, m-3, m-4, m-5: exactly what the code answers ----
test('R12 F-3 / m-4: GET of an unknown room answers 404 (not an empty 200), with no-store and nosniff; GET of an unknown drawing answers 404', async () => {
  await withSim(KEY, async s => {
    const root = await worker().default.fetch(req(`/r/${A}`), entry(s));
    assert.equal(root.status, 404);
    assert.equal((await root.json()).error, 'not found');
    assert.equal(root.headers.get('cache-control'), 'no-store');
    assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
    const drawing = await worker().default.fetch(req(`/r/${A}/drawing`), entry(s));
    assert.equal(drawing.status, 404);
    assert.equal(s.store(A).data.has('index'), false, 'a GET stores nothing');
  });
});
test('R12 m-3 / m-5: a new room without a valid ticket is 401 before its body is read; an empty PUT to an existing room is 400', async () => {
  await withSim(KEY, async s => {
    const noTicket = await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', body: SMALL }), entry(s));
    assert.equal(noTicket.status, 401, 'the ticket is checked first');
    assert.equal((await noTicket.json()).error, 'ask the owner for a sync ticket');
    assert.equal((await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(1) }, body: SMALL }), entry(s))).status, 200);
    const empty = await worker().default.fetch(req(`/r/${A}/drawing?base=1`, { method: 'PUT', body: new Uint8Array(0) }), entry(s));
    assert.equal(empty.status, 400, 'an empty body is 400, not 413');
    assert.equal((await empty.json()).error, 'empty body');
  });
});
test('R12 m-5: a new room with a valid ticket and an empty body is 400 and binds nothing', async () => {
  await withSim(KEY, async s => {
    const r = await worker().default.fetch(req(`/r/${B}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(2) }, body: new Uint8Array(0) }), entry(s));
    assert.equal(r.status, 400);
    assert.equal(Object.keys(s.store(rs.REGISTRY).data.get('tickets') || {}).length, 0, 'no ticket is bound');
  });
});

// ---- binding: only a PUT of a new room binds a ticket; the ticket is bound to the room in the URL ----
test('R12 front-running: a GET or DELETE of a new room, even with a ticket header, binds nothing; the ticket is bound only to the room of the first PUT', async () => {
  await withSim(KEY, async s => {
    const getWithTicket = await worker().default.fetch(req(`/r/${A}/drawing`, { headers: { 'x-ticket': await code(3) } }), entry(s));
    assert.equal(getWithTicket.status, 404);
    const delWithTicket = await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'DELETE', headers: { 'x-ticket': await code(3) } }), entry(s));
    assert.equal(delWithTicket.status, 200, 'a delete of nothing changes nothing');
    assert.deepEqual(Object.keys(s.store(rs.REGISTRY).data.get('tickets') || {}), [], 'no binding from a GET or a DELETE');
    assert.equal((await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(3) }, body: SMALL }), entry(s))).status, 200);
    const second = await worker().default.fetch(req(`/r/${B}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(3) }, body: SMALL }), entry(s));
    assert.equal(second.status, 409, 'an observer who sees the ticket cannot bind it to another room');
    assert.equal(s.store(B).data.has('index'), false);
  });
});

// ---- m-2: the owner's revoke (ADMIN_KEY) frees one slot: the room is erased first, then the ticket ----
test('R12 m-2: the owner revoke needs ADMIN_KEY; with it, the room is erased and its ticket is free for another room', async () => {
  await withSim(KEY, async s => {
    assert.equal((await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(4) }, body: SMALL }), entry(s))).status, 200);
    const noKey = await worker().default.fetch(req('/admin/ticket/4', { method: 'POST' }), entry(s, { ADMIN_KEY: ADMIN }));
    assert.equal(noKey.status, 401, 'no key, no revoke');
    const wrong = await worker().default.fetch(req('/admin/ticket/4', { method: 'POST', headers: { 'x-admin-key': 'x'.repeat(36) } }), entry(s, { ADMIN_KEY: ADMIN }));
    assert.equal(wrong.status, 401);
    const notSet = await worker().default.fetch(req('/admin/ticket/4', { method: 'POST', headers: { 'x-admin-key': ADMIN } }), entry(s, { ADMIN_KEY: 'short' }));
    assert.equal(notSet.status, 503, 'a short admin key is refused, like the ticket key');
    const get = await worker().default.fetch(req('/admin/ticket/4', { headers: { 'x-admin-key': ADMIN } }), entry(s, { ADMIN_KEY: ADMIN }));
    assert.equal(get.status, 405, 'the revoke is a POST');
    const ok = await worker().default.fetch(req('/admin/ticket/4', { method: 'POST', headers: { 'x-admin-key': ADMIN } }), entry(s, { ADMIN_KEY: ADMIN }));
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).freed, true);
    assert.equal(s.store(A).data.has('index'), false, 'the room is erased');
    assert.deepEqual(Object.keys(s.store(rs.REGISTRY).data.get('tickets') || {}), [], 'the ticket is free');
    assert.equal((await worker().default.fetch(req(`/r/${B}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(4) }, body: SMALL }), entry(s))).status, 200, 'the ticket admits another room');
  });
});

// ---- m-7: every delete moves the drawing revision (documented; a photo delete makes a stale drawing save 409) ----
test('R12 m-7: a photo delete moves the revision, so a drawing save made from the older revision is 409 (as the README says)', async () => {
  await withSim(KEY, async s => {
    const e = entry(s);
    assert.equal((await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(5) }, body: SMALL }), e)).status, 200);
    assert.equal((await worker().default.fetch(req(`/r/${A}/p-photo1?base=0`, { method: 'PUT', body: SMALL }), e)).status, 200);
    const rev = s.store(A).data.get('index').rev;
    const del = await worker().default.fetch(req(`/r/${A}/p-photo1?base=${rev}`, { method: 'DELETE' }), e);
    assert.equal(del.status, 200);
    assert.equal(s.store(A).data.get('index').rev, rev + 1, 'the photo delete moved the revision');
    const stale = await worker().default.fetch(req(`/r/${A}/drawing?base=${rev}`, { method: 'PUT', body: SMALL }), e);
    assert.equal(stale.status, 409);
  });
});

// ---- m-1 / front-running note: the room id is the credential, so an observer of the ticket alone cannot bind it ----
test('R12 m-1: the binding is made with the room id of the URL; a ticket alone (no room id) never reaches the registry', async () => {
  await withSim(KEY, async s => {
    const e = entry(s);
    const r = await worker().default.fetch(req(`/r/${C}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(6) }, body: SMALL }), e);
    assert.equal(r.status, 200);
    const bindings = Object.values(s.store(rs.REGISTRY).data.get('tickets') || {});
    assert.deepEqual(bindings.map(b => b.room), [C], 'the binding holds the room id of the URL, nothing else');
  });
});

// ---- R11 (conditional major): ctx.id.name can be undefined inside the object; the registry must still never run as a room ----
test('R11: with ctx.id.name undefined, the registry alarm frees nothing it should keep, and a room timer never touches the ticket table', async () => {
  await withSim(KEY, async s => {
    const invisible = new rs.Sim(mod, KEY, { nameVisible: false });
    s.restore();
    try {
      const e = entry(invisible);
      assert.equal((await worker().default.fetch(req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await code(7) }, body: SMALL }), e)).status, 200);
      assert.equal(invisible.object(A).ctx.id.name, undefined, 'the name is not visible');
      invisible.store(rs.REGISTRY).alarm = invisible.now;            // the registry's reconcile timer is due
      await invisible.runDueAlarms();
      assert.deepEqual(Object.keys(invisible.store(rs.REGISTRY).data.get('tickets') || {}), ['7'], 'the binding survives the registry timer');
      assert.ok(invisible.store(A).data.has('index'), 'the room keeps its data');
    } finally { invisible.restore(); }
  });
});
