// Project VDRW. Relay (audit RELAY-A14 on cff110c): tests for F-1 (a timed-out write must not overwrite an acknowledged save),
// F-2 (a status erase must not delete an acknowledged save), F-3 (a room past its 7 days with its timers refused is still erased).
// Each test fails on cff110c; the scenarios follow the auditor's probes P8c, P9b and P10c.
// run: node --test relay-a14.test.js     (RELAY_WORKER=<worker.js> runs them against another worker)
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
    mod = await import(url(process.env.RELAY_WORKER || T('sync-relay/worker.js')));
    tk = await import(url(T('sync-relay/tickets.js')));
    rs = await import(url(T('sync-relay/tools/relay-sim.mjs')));
  }
}
async function withSim(fn, env = {}) { await load(); const s = new rs.Sim(mod, KEY, env); try { return await fn(s); } finally { s.restore(); } }
const entry = s => ({ TICKET_KEY: KEY, ROOMS: { idFromName: n => n, get: id => s.object(id) } });
const req = (p, init = {}) => new Request(`https://vastu-draw-sync.example.workers.dev${p}`, init);
const save = async (s, room, ticket, bytes, base) => {
  const rev = (s.store(room).data.get('index') || {}).rev || 0;
  const code = await tk.makeTicket(KEY, ticket);
  return mod.default.fetch(req(`/r/${room}/drawing?base=${base === undefined ? rev : base}`, { method: 'PUT', headers: { 'x-ticket': code }, body: bytes }), entry(s));
};
const index = (s, room) => s.store(room).data.get('index');
const copyOf = async (s, room) => { const r = await s.object(room).fetch(req(`/r/${room}/drawing`)); return r.status === 200 ? Buffer.from(await r.arrayBuffer()) : r.status; };
function stallOnce(s, pred) {
  let mark, go;
  const reached = new Promise(r => { mark = r; });
  const blocked = new Promise(r => { go = r; });
  let hit = false;
  const prev = s.gate;
  s.gate = async (w, k, id) => { if (prev) await prev(w, k, id); if (!hit && pred(w, k, id)) { hit = true; mark(); await blocked; } };
  return { reached, unblock: () => go() };
}
const X = new Uint8Array([88]), Y = new Uint8Array([89]), Z = new Uint8Array([90]);

// ---- F-1 (P8c): a save answered 503 by the budget resumes after a later save was acknowledged; it must write nothing ----
test('A14 F-1: a stalled save answered 503 resumes after a later save was acknowledged 200; the acknowledged save is the final state', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1, X, 0)).status, 200, 'rev 1 = X');
    const stall = stallOnce(s, (w, k, id) => w === 'put' && k === 'intent' && id === A);
    const stalled = save(s, A, 1, Y, 1);                       // would be rev 2 = Y
    await stall.reached;
    assert.equal((await stalled).status, 503, 'the stalled save is answered busy');
    stall.unblock();
    await new Promise(r => setTimeout(r, 100));
    const acked = await save(s, A, 1, Z, 1);                   // the later save, acknowledged 200
    assert.equal(acked.status, 200);
    assert.deepEqual(await copyOf(s, A), Buffer.from(Z), 'the acknowledged save is what the room holds');
    await new Promise(r => setTimeout(r, 100));
    assert.deepEqual(await copyOf(s, A), Buffer.from(Z), 'and it stays so after the stalled save has finished');
  }, { TASK_MS: 50 });
});

// ---- F-2 (P9b): a status erase in progress must not delete a save acknowledged on the same room ----
test('A14 F-2: a status (registry) erase of a due room cannot delete a save acknowledged 200 on that room', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1, X, 0)).status, 200);
    s.now += 8 * DAY;                                          // the room is due; its timer has not run
    const stall = stallOnce(s, (w, k, id) => w === 'delete' && id === A);   // the erase stalls at its first delete
    const statusCall = s.client(A, req('/internal/status'));   // a registry status call (queued like a save)
    await stall.reached;
    const during = await save(s, A, 1, Z, 0);                  // a save on the due room while the erase is in progress
    stall.unblock();
    await statusCall;
    if (during.status === 200) {
      assert.deepEqual(await copyOf(s, A), Buffer.from(Z), 'an acknowledged save is never deleted by a status erase');
    } else {
      assert.equal(during.status, 503, 'or the save is refused, not acknowledged');
    }
  }, { TASK_MS: 2000 });
});

// ---- F-3 (P10c): both timer chains dead (refused re-arms), an erase that failed once: the cron sweep still erases the room ----
test('A14 F-3: with the registry and room timers refused and one erase failed, the scheduled sweep erases the room past its 7 days', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 1, X, 0)).status, 200);                 // room alarm at day 7; registry alarm at +10 min
    s.refusals.set(rs.REGISTRY, 3);                                        // the registry's re-arm is refused 3 times
    s.now += 11 * MIN;
    await s.runDueAlarms();                                                // the registry reconcile runs, its re-arm is refused: its chain is dead
    assert.equal(s.store(rs.REGISTRY).alarm, null, 'the registry timer chain is dead');
    let failedOnce = false;
    const prev = s.gate;
    s.gate = async (w, k, id) => {                                         // the room's first erase delete fails
      if (prev) await prev(w, k, id);
      if (!failedOnce && w === 'delete' && id === A) { failedOnce = true; throw new Error('erase refused once'); }
    };
    s.refusals.set(A, 6);                                                  // and the room's re-arms are refused
    s.now += 8 * DAY;
    await s.runDueAlarms();                                                // the erase fails, the retry re-arm is refused: the room's chain is dead
    assert.equal(s.store(A).alarm, null, 'the room timer chain is dead');
    assert.ok(index(s, A), 'the data is still there before the sweep');
    s.gate = prev; s.refusals.clear();
    s.now += 30 * MIN;
    const res = await mod.default.scheduled({ cron: '17 * * * *' }, entry(s), {});   // the hourly sweep
    assert.equal(index(s, A), undefined, 'erased by the sweep, with no timer and no contact');
    assert.deepEqual(Object.keys(s.store(rs.REGISTRY).data.get('tickets') || {}), [], 'and its ticket is freed');
  });
});
