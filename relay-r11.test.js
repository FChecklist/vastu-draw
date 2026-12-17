// Project VDRW. Relay 2.1.0 (audit R11): deterministic tests, one group per finding of the R7, R9 and R10 audits.
// The generic sweep is in relay-fault-harness.test.js; these tests state the exact case of each finding, so a
// regression names the finding it breaks. Faults are placed by call number: the call is found in a clean run first.
// run: node --test relay-r11.test.js     (RELAY_WORKER=<worker.js path> runs them against another worker, e.g. PR 54)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const T = p => path.join(__dirname, p);
const url = p => pathToFileURL(p).href;
const KEY = 'test-ticket-key-0123456789abcdef';
const MIN = 60 * 1000, DAY = 24 * 3600 * 1000;
const hex = n => n.toString(16).padStart(32, '0');
const A = hex(0xa1), B = hex(0xb2), C = hex(0xc3), D = hex(0xd4), E = hex(0xe5);
const SMALL = new Uint8Array([65, 66]);
const TWO = new Uint8Array(1_200_000).fill(7);          // two stored parts
// a test that does not finish in a minute fails (an old worker can wait forever: a hang is a failure, not a stall)
const TEST_OPTS = { timeout: 60_000 };

let mod, tk, rs, REG;
async function load() {
  if (!mod) {
    mod = await import(url(process.env.RELAY_WORKER || T('sync-relay/worker.js')));
    tk = await import(url(T('sync-relay/tickets.js')));
    rs = await import(url(T('sync-relay/tools/relay-sim.mjs')));
    REG = rs.REGISTRY;
  }
}
const newSim = async () => { await load(); return new rs.Sim(mod, KEY); };
// Runs fn on a fresh simulated relay and restores the clock afterwards.
async function withSim(fn) { const s = await newSim(); try { return await fn(s); } finally { s.restore(); } }
// The call number of the nth call (in a clean run of scenario) that matches pred.
function nthMatch(nth, pred) { let seen = 0; return e => { if (pred(e)) { seen++; return seen === nth; } return false; }; }
// (a test whose fault is not placed fails here, instead of passing without a fault)
const firstCall = (scenario, pred) => withSim(async s => {
  await scenario(s);
  const n = s.findCall(pred);
  assert.ok(n > 0, 'the call the test needs exists in the clean run');
  return n;
});
const code = n => tk.makeTicket(KEY, n);

// A save as a client sends it. base defaults to the revision the room holds now (the client's last known one).
async function save(s, room, name, bytes, ticket, base) {
  const rev = (s.store(room).data.get('index') || {}).rev || 0;
  const headers = ticket ? { 'x-ticket': await code(ticket) } : {};
  return s.client(room, new Request(`https://relay.test/r/${room}/${name}?base=${base === undefined ? rev : base}`, { method: 'PUT', headers, body: bytes }));
}
async function get(s, room, name) {
  const r = await s.client(room, new Request(`https://relay.test/r/${room}/${name}`));
  return { status: r.status, body: r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null };
}
const index = (s, room) => s.store(room).data.get('index');
const dataKeys = (s, room) => [...s.store(room).data.keys()].filter(k => k !== 'meta');
const bound = (s, room) => Object.values(s.store(REG).data.get('tickets') || {}).some(b => b.room === room);
const reconcile = s => s.client(REG, new Request('https://registry.internal/registry/reconcile', { method: 'POST' }));
const releaseRoom = (s, room) => s.client(REG, new Request(`https://registry.internal/registry/release?room=${room}`, { method: 'POST' }));
const same = (a, b) => !!a && !!b && Buffer.from(a).equals(Buffer.from(b));
const quiet = s => rs.quiesce(s);
// The next call that matches pred gets the fault mode (once). The gate runs before the call is counted, so calls + 1 is it.
function faultNext(s, pred, mode) {
  let done = false;
  const prev = s.gate;
  s.gate = async (w, k, id) => {
    if (prev) await prev(w, k, id);
    if (!done && pred(w, k, id)) { done = true; s.plans.set(s.calls + 1, mode); }
  };
}
// Stops the next call that matches pred until unblock() is called; reached resolves when it has stopped.
function stallOnce(s, pred) {
  let mark, go;
  const reached = new Promise(r => { mark = r; });
  const blocked = new Promise(r => { go = r; });
  let hit = false;
  const prev = s.gate;
  s.gate = async (w, k, id) => {
    if (prev) await prev(w, k, id);
    if (!hit && pred(w, k, id)) { hit = true; mark(); await blocked; }
  };
  return { reached, unblock: () => go() };
}

// ---- R7 M-1 and R9 F-2: a lost reply on the commit is read back ----
test("R7 M-1: a lost reply on a first save's index commit is read back as success (one part and two parts)", TEST_OPTS, async () => {
  for (const bytes of [SMALL, TWO]) {
    const n = await firstCall(s => save(s, A, 'drawing', bytes, 1), e => e.where === 'put' && e.key === 'index' && e.id === A);
    await withSim(async s => {
      s.plans.set(n, 'applyThrow');
      const res = await save(s, A, 'drawing', bytes, 1);
      assert.equal(res.status, 200, 'the commit happened, so the save is acknowledged');
      const got = await get(s, A, 'drawing');
      assert.equal(got.status, 200);
      assert.ok(same(got.body, bytes), 'the acknowledged copy is readable');
      assert.ok(bound(s, A), 'the ticket stays bound to the room');
      await rs.settle(s);
      assert.deepEqual(await rs.checkLive(s, rs.newModel()), [], 'no orphan keys, the room counted');
    });
  }
});
test('R9 F-2: an update whose commit was applied but reported failed is acknowledged; one whose commit did not apply keeps the old copy', TEST_OPTS, async () => {
  const updateCommit = await firstCall(async s => { await save(s, A, 'drawing', SMALL, 1); await save(s, A, 'drawing', TWO); },
    nthMatch(2, e => e.where === 'put' && e.key === 'index' && e.id === A));
  await withSim(async s => {
    await save(s, A, 'drawing', SMALL, 1);
    s.plans.set(updateCommit, 'applyThrow');
    const res = await save(s, A, 'drawing', TWO);
    assert.equal(res.status, 200, 'applied: acknowledged');
    assert.ok(same((await get(s, A, 'drawing')).body, TWO), 'the new copy is readable');
  });
  await withSim(async s => {
    await save(s, A, 'drawing', SMALL, 1);
    s.plans.set(updateCommit, 'throw');
    const res = await save(s, A, 'drawing', TWO);
    assert.notEqual(res.status, 200, 'not applied: not acknowledged');
    assert.ok(same((await get(s, A, 'drawing')).body, SMALL), 'the previous acknowledged copy is kept');
    await rs.settle(s);
    assert.deepEqual(await rs.checkLive(s, rs.newModel()), []);
  });
});

// ---- R7 M-2 and R9 F-6: an applied-but-failed write leaves no orphan ----
test('R7 M-2 / R9 F-6: a lost reply on a part write, or three faults in a row, leave no orphan; the ticket is freed', TEST_OPTS, async () => {
  const part0 = await firstCall(s => save(s, A, 'drawing', TWO, 1), e => e.where === 'put' && e.key.endsWith('#0') && e.id === A);
  await withSim(async s => {
    s.plans.set(part0, 'applyThrow');
    const res = await save(s, A, 'drawing', TWO, 1);
    assert.equal(res.status, 503, 'the save is not acknowledged');
    assert.deepEqual(dataKeys(s, A), [], 'the applied part is removed at once');
    assert.equal(bound(s, A), false, 'the ticket is given back');
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), [], 'every room empty and every binding free after expiry');
  });
  await withSim(async s => {
    s.plans.set(part0, 'throw');              // the part write
    s.plans.set(part0 + 2, 'throw');          // the clean-up delete
    const res = await save(s, A, 'drawing', TWO, 1);
    assert.equal(res.status, 503);
    await rs.settle(s);
    assert.deepEqual(await rs.checkLive(s, rs.newModel()), [], 'the timer removes what is left (I3)');
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), []);
  });
});

// ---- R7 M-3 and R9 F-3: the expiry timer re-arms itself; the registry re-arms a room that lost its timer ----
test('R7 M-3: faults in the expiry run (its read of the index, then of its bookkeeping) still re-arm the timer; the room is erased later', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, B, 'drawing', SMALL, 2)).status, 200);
    s.now += 8 * DAY;
    faultNext(s, (w, k, id) => w === 'get' && k === 'index' && id === B, 'throw');
    faultNext(s, (w, k, id) => w === 'get' && k === 'meta' && id === B, 'throw');
    await s.object(B).alarm();
    assert.ok(s.store(B).alarm != null, 'the timer is re-armed although its bookkeeping failed');
    s.gate = null;
    s.now += 3 * MIN;
    await s.runDueAlarms();
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), [], 'erased, and its ticket freed');
  });
});
test('R9 F-3: a room whose timer was lost is re-armed by the registry reconcile and erased on time', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, B, 'drawing', SMALL, 2)).status, 200);
    s.store(B).alarm = null;                                    // the timer is lost
    await reconcile(s);
    assert.ok(s.store(B).alarm != null, 'the reconcile re-armed the room');
    s.now += 8 * DAY;
    await s.runDueAlarms();
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), []);
  });
});
test('R7 m-2: a failed timer run is counted; the next successful run clears the count', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, B, 'drawing', SMALL, 2)).status, 200);
    s.now += 8 * DAY;
    faultNext(s, (w, k, id) => w === 'get' && k === 'index' && id === B, 'throw');
    await s.object(B).alarm();
    s.gate = null;
    assert.equal(s.store(B).data.get('meta').attempts, 1, 'one failed run is counted');
    s.now += 3 * MIN;
    await s.object(B).alarm();
    assert.equal(s.store(B).data.get('meta'), undefined, 'the successful run clears the count');
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), []);
  });
});

// ---- R7 M-4 and R9 F-1: a late commit re-checks the binding for this room; a slow first save keeps its ticket ----
test('R7 M-4: a first save stalled before its first write, whose ticket is released meanwhile, is refused at its commit; nothing is stored', TEST_OPTS, async () => {
  await withSim(async s => {
    const stall = stallOnce(s, (w, k, id) => w === 'put' && id === C && k.endsWith('#0'));
    const pending = save(s, C, 'drawing', TWO, 3);
    await stall.reached;                                         // the save is stalled at its first part write
    assert.equal((await releaseRoom(s, C)).status, 200, 'the ticket is released by someone else');
    stall.unblock();
    const res = await pending;
    s.gate = null;
    assert.equal(res.status, 503, 'the late commit is refused');
    assert.equal(index(s, C), undefined, 'nothing is committed');
    assert.deepEqual(dataKeys(s, C), [], 'the stalled part is removed');
    assert.equal(bound(s, C), false);
  });
});
test('R9 F-1: a first save that stalls for longer than any grace keeps its ticket until it commits; a second room cannot take it', TEST_OPTS, async () => {
  await withSim(async s => {
    const stall = stallOnce(s, (w, k, id) => w === 'put' && id === D && k.endsWith('#0'));
    const pending = save(s, D, 'drawing', TWO, 6);
    await stall.reached;
    s.now += 16 * MIN;                                           // far longer than the old grace period
    await reconcile(s);
    assert.equal(bound(s, D), true, 'the reconcile keeps the ticket of a room that is saving');
    assert.equal((await save(s, E, 'drawing', SMALL, 6)).status, 409, 'the ticket is still held: a second room is refused');
    stall.unblock();
    const res = await pending;
    s.gate = null;
    assert.equal(res.status, 200, 'the stalled save completes');
    assert.ok(index(s, D), 'committed');
    await quiet(s);
    assert.deepEqual(rs.checkExpired(s), []);
  });
});

// ---- R9 F-4: one silent room does not block the registry ----
test('R9 F-4: a room whose status never answers does not block the registry: the reconcile returns and a new room is admitted', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 'drawing', SMALL, 1)).status, 200);
    s.gate = async (w, k) => { if (w === 'fetch' && k === A) return new Promise(() => {}); };   // A's status hangs
    const t0 = performance.now();
    await reconcile(s);
    assert.ok(performance.now() - t0 < 2000, 'the reconcile returns within the call timeout');
    const res = await save(s, B, 'drawing', SMALL, 2);
    s.gate = null;
    assert.equal(res.status, 200, 'the registry still binds a new room');
    assert.ok(bound(s, A), 'the silent room keeps its ticket (it holds data)');
  });
});

// ---- R9 F-5: a bind applied with a lost reply: the room answers busy; the empty room is freed; the ticket admits it again ----
test('R9 F-5: a bind applied with a lost reply answers 503, is freed by the reconcile, and the same ticket then admits the room', TEST_OPTS, async () => {
  const bindCall = await firstCall(s => save(s, E, 'drawing', SMALL, 7), e => e.where === 'fetch' && e.key === REG && e.id === E);
  await withSim(async s => {
    s.plans.set(bindCall, 'applyThrow');
    const res = await save(s, E, 'drawing', SMALL, 7);
    assert.equal(res.status, 503, 'the room answers busy');
    assert.equal(bound(s, E), true, 'the bind was applied');
    assert.equal(index(s, E), undefined, 'the room holds nothing');
    await reconcile(s);
    assert.equal(bound(s, E), false, 'the reconcile frees the empty room');
    assert.equal((await save(s, E, 'drawing', SMALL, 7)).status, 200, 'the ticket admits the room again');
  });
});

// ---- R9 F-7: release and status have a timeout; a hung release does not block the room ----
test('R9 F-7: a release that never answers does not block the room: the failed save answers at once and the room still reads', TEST_OPTS, async () => {
  const put0 = await firstCall(s => save(s, A, 'drawing', TWO, 1), e => e.where === 'put' && e.key.endsWith('#0') && e.id === A);
  await withSim(async s => {
    const reg = s.object(REG), real = reg.fetch.bind(reg);
    reg.fetch = req => (req.url.includes('/registry/release') ? new Promise(() => {}) : real(req));
    s.plans.set(put0, 'throw');
    const t0 = performance.now();
    const res = await save(s, A, 'drawing', TWO, 1);
    assert.equal(res.status, 503);
    assert.ok(performance.now() - t0 < 2000, 'answered within the call timeout');
    assert.equal((await get(s, A, 'drawing')).status, 404, 'the room still answers reads');
  });
});

// ---- R9 F-9..F-12 and R10 M-2: this build reads and stores no address; an update needs no ticket ----
test('R9 F-9..F-12 / R10 M-2: no address is read or stored; updates need no ticket', TEST_OPTS, async () => {
  await withSim(async s => {
    assert.equal((await save(s, A, 'drawing', SMALL, 1)).status, 200);
    for (let i = 0; i < 6; i++) {
      const req = new Request(`https://relay.test/r/${A}/p-photo${i}?base=0`, { method: 'PUT', headers: { 'x-forwarded-for': `2001:db8:1:1::${i}`, 'cf-connecting-ip': `203.0.113.${i}` }, body: SMALL });
      assert.equal((await s.client(A, req)).status, 200);
    }
    assert.equal(JSON.stringify([...s.store(REG).data.entries()]).includes('203.0.113'), false);
    assert.equal(JSON.stringify([...s.store(A).data.entries()]).includes('203.0.113'), false);
  });
});
