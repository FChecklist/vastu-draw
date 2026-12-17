// Project VDRW. Relay 2.1.0 (audit RELAY-A13 on 2c784f5): tests for M-1 (the 7-day erase lost after refused timers),
// m-A (a stalled storage call), m-B (declared body length) and m-C (registry timer). Each test states the case it proves.
// run: node --test relay-a13.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const T = p => path.join(__dirname, p);
const url = p => pathToFileURL(p).href;
const KEY = 'test-ticket-key-0123456789abcdef';
const DAY = 24 * 3600 * 1000, MIN = 60 * 1000;
const hex = n => n.toString(16).padStart(32, '0');
const A = hex(0xa1), B = hex(0xb2);
const SMALL = new Uint8Array([65, 66]);
const TEST_OPTS = { timeout: 60_000 };   // a worker that never answers fails the test instead of stalling the run

let mod, tk, rs;
async function load() {
  if (!mod) {
    mod = await import(url(process.env.RELAY_WORKER || T('sync-relay/worker.js')));   // RELAY_WORKER: run the same tests against another worker (A13 check of 2c784f5)
    tk = await import(url(T('sync-relay/tickets.js')));
    rs = await import(url(T('sync-relay/tools/relay-sim.mjs')));
  }
}
async function withSim(fn, env = {}) {
  await load();
  const s = new rs.Sim(mod, KEY, env);
  try { return await fn(s); } finally { s.restore(); }
}
const entry = s => ({ TICKET_KEY: KEY, ROOMS: { idFromName: n => n, get: id => s.object(id) } });
const req = (p, init = {}) => new Request(`https://vastu-draw-sync.example.workers.dev${p}`, init);
const save = (s, room, ticket, bytes = SMALL, base) => {
  const rev = (s.store(room).data.get('index') || {}).rev || 0;
  return tk.makeTicket(KEY, ticket).then(code => mod.default.fetch(req(`/r/${room}/drawing?base=${base === undefined ? rev : base}`, { method: 'PUT', headers: { 'x-ticket': code }, body: bytes }), entry(s)));
};
const index = (s, room) => s.store(room).data.get('index');
const registryAlarm = s => s.store(rs.REGISTRY).alarm;

// ---- M-1: a save whose erase timer cannot be set is not acknowledged; the previous copy and its erase day stand ----
test('A13 M-1: a save whose timer the platform refuses 3 times is answered busy and rolled back; the previous copy is erased on its own day', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1)).status, 200);                  // day 0: deadline day 7, timer set
    const day0 = index(s, A).deadline;
    s.now += 3 * DAY;
    s.refusals.set(A, 3);                                             // the platform refuses every try of the next re-arm
    const res = await save(s, A, 1, SMALL);
    assert.notEqual(res.status, 200, 'the save is not acknowledged while its erase timer is not set');
    assert.equal(index(s, A).deadline, day0, 'the previous index (day 7) stands');
    assert.equal(s.store(A).alarm, day0, 'the timer is still the day-7 erase');
    s.now = day0 + 1;
    await s.runDueAlarms();
    assert.equal(index(s, A), undefined, 'erased on day 7, as promised');
  });
});

// ---- M-1: a room whose timer was lost is erased on its next contact after the deadline (no timer needed) ----
test('A13 M-1: a room past its deadline with no timer is erased by the next request to it', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1)).status, 200);
    s.store(A).alarm = null;                                           // the timer is lost
    s.now += 8 * DAY;
    const got = await s.object(A).fetch(req(`/r/${A}/drawing`));
    assert.equal(got.status, 404, 'the expired copy is not served');
    assert.equal(index(s, A), undefined, 'and it is erased');
  });
});

// ---- M-1: the registry's reconcile erases a due room whose timer is lost, even with no request to the room ----
test('A13 M-1: the registry reconcile erases a due room with no timer', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1)).status, 200);
    s.store(A).alarm = null;
    s.now += 8 * DAY;
    await s.client(rs.REGISTRY, req('/registry/reconcile', { method: 'POST' }));
    assert.equal(index(s, A), undefined, 'the reconcile erased the room');
  });
});

// ---- m-C / M-1: the registry's timer is set again by its next request when the re-arm was refused ----
test('A13 m-C: a registry whose timer was lost gets it back on its next request while a ticket is bound', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1)).status, 200);                  // binds ticket 1, sets the registry timer
    s.store(rs.REGISTRY).alarm = null;                                // the re-arm was refused
    await s.client(rs.REGISTRY, req('/registry/verify?room=' + A + '&ticket=1', { method: 'POST' }));
    assert.ok(registryAlarm(s) != null, 'the registry request set the timer again');
  });
});

// ---- m-C: once no ticket is bound, the registry timer stops ----
test('A13 m-C: the registry timer stops when no ticket is bound (no wake-up every 10 minutes forever)', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1)).status, 200);
    s.now += 8 * DAY;
    await s.runDueAlarms();                                           // the room erases and releases its ticket
    s.now += 30 * MIN;
    await s.runDueAlarms();                                           // the registry runs once more with nothing bound
    assert.deepEqual(Object.keys(s.store(rs.REGISTRY).data.get('tickets') || {}), []);
    assert.equal(registryAlarm(s), null, 'no timer is left armed');
  });
});

// ---- m-A: a storage call that never answers does not block the room: the request is answered busy, and the next request runs ----
test('A13 m-A: a stalled storage call is answered busy in time, and the room still answers the next request', TEST_OPTS, async () => {
  const stalledPut = await withSim(async s => { await save(s, A, 1); return s.findCall(e => e.where === 'put' && e.key === 'intent' && e.id === A); });
  assert.ok(stalledPut > 0);
  await withSim(async s => {
    s.plans.set(stalledPut, 'hang');
    const t0 = performance.now();
    const res = await save(s, A, 1);
    assert.equal(res.status, 503, 'answered busy');
    assert.ok(performance.now() - t0 < 5000, 'answered within the task timeout');
    const got = await s.object(A).fetch(req(`/r/${A}/drawing`));
    assert.equal(got.status, 404, 'the room answers the next request');
  }, { TASK_MS: 50 });
});

// ---- m-B: a declared body over 6 MB is refused with 413 before the ticket is looked at (what the README now says) ----
test('A13 m-B: a PUT that declares more than 6 MB is answered 413 even without a ticket', TEST_OPTS, async () => {
  await withSim(async s => {
    const r = req(`/r/${A}/drawing?base=0`, { method: 'PUT', headers: { 'content-length': '7000000' }, body: SMALL });
    const res = await mod.default.fetch(r, entry(s));
    assert.equal(res.status, 413);
  });
});
