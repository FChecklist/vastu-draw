const ipOf = room => { const n = parseInt(String(room).slice(-4), 16) || 0; return `10.1.${n >> 8}.${n & 255}`; };   // a distinct client address per room, as Cloudflare would give
// Project VDRW. Version 2.0.0 (relay redesign, audit R6, 17 Dec 2026). The relay's fault-injection sweep and invariants.
// run: node --test (CI runs this with the other unit tests; no Cloudflare account or network needed)
// The harness simulates the storage of each Durable Object (keys, a timer, a call counter), a platform-like storage limit of 128 keys per
// call, injected faults at any call position, double faults, crashes (the in-memory state of the objects is lost, the storage is kept),
// persistent outages, and a clock. Invariants are checked after faults are cleared and the system is allowed to settle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const T0 = 1_800_000_000_000;      // a fixed start time (ms)
const DAY = 24 * 3600 * 1000, MIN = 60 * 1000;
const ROOM_A = 'a'.repeat(32), ROOM_B = 'b'.repeat(32);
const ROOM_LIMIT = 20;

let worker;
async function loadWorker() {
  if (!worker) worker = await import(pathToFileURL(path.join(__dirname, 'sync-relay', 'worker.js')).href);
  return worker;
}

// The world: every object's storage, the call counter, the faults, and the clock.
function makeWorld() {
  const world = { now: T0, calls: 0, faultAt: new Set(), outage: false, crashAt: new Set(), crashed: false, objects: new Map(), stores: new Map(), deleteSizes: [] };
  const realNow = Date.now;
  world.restore = () => { Date.now = realNow; };
  Date.now = () => world.now;
  const call = async (fn, arg) => {
    world.calls++;
    if (world.outage || world.faultAt.has(world.calls)) throw new Error(`storage fault at call ${world.calls}`);
    if (world.crashAt.has(world.calls)) { world.crashed = true; throw new Error(`crash at call ${world.calls}`); }
    return fn(arg);
  };
  world.storeFor = id => {
    if (!world.stores.has(id)) {
      const data = new Map(), state = { alarm: null };
      const storage = {
        get: k => call(() => data.get(k)),
        put: (k, v) => call(() => { data.set(k, structuredClone(v)); }),
        delete: keys => call(() => {
          const list = Array.isArray(keys) ? keys : [keys];
          world.deleteSizes.push(list.length);
          if (list.length > 128) throw new Error('too many keys in one call');   // the platform limit
          for (const k of list) data.delete(k);
        }),
        list: () => call(() => new Map([...data.entries()].map(([k, v]) => [k, structuredClone(v)]))),
        setAlarm: t => call(() => { state.alarm = t; }),
        getAlarm: () => call(() => state.alarm),
        deleteAlarm: () => call(() => { state.alarm = null; }),
      };
      world.stores.set(id, { data, state, storage });
    }
    return world.stores.get(id);
  };
  world.makeRoom = id => {
    const st = world.storeFor(id);
    const ctx = { storage: st.storage, getWebSockets: () => [], acceptWebSocket() {}, state: st.state, id: { name: id } };
    return new worker.Room(ctx, world.env);
  };
  world.env = {
    IP_SALT: 'test-salt',
    ROOMS: {
      idFromName: n => n,
      get: id => {
        if (!world.objects.has(id)) world.objects.set(id, world.makeRoom(id));
        return world.objects.get(id);
      },
    },
  };
  // a crash: every object loses its in-memory state (queues, counters); storage is kept
  world.crash = () => { world.objects.clear(); };
  // the timers: each object whose timer is due runs its alarm (the timer is cleared before the run, as the platform does)
  world.runDueAlarms = async () => {
    let ran = 0;
    for (const id of [...world.stores.keys()]) {
      const st = world.stores.get(id);
      if (st.state.alarm == null || st.state.alarm > world.now) continue;
      st.state.alarm = null;
      try { await world.env.ROOMS.get(id).alarm(); } catch { /* the object re-arms itself; a crash here is just a failed run */ }
      ran++;
    }
    return ran;
  };
  return world;
}
const putTo = (w, room, name, bytes, base = 0) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}?base=${base}`, { method: 'PUT', headers: { 'cf-connecting-ip': ipOf(room) }, body: new Uint8Array(bytes) }));
const getFrom = (w, room, name) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}`));
const delFrom = (w, room, name) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}`, { method: 'DELETE' }));
const indexOf = w => { const st = w.stores.get; return null; };
const roomIndex = (w, room) => { const s = w.stores.get(room); return s ? s.data.get('index') : undefined; };
const keysOf = (w, room) => { const s = w.stores.get(room); return s ? [...s.data.keys()] : []; };
const registryRooms = w => { const s = w.stores.get('__registry__'); return s ? Object.keys(s.data.get('rooms') || {}) : []; };
const roomsWithIndex = w => [...w.stores.keys()].filter(id => id !== '__registry__' && roomIndex(w, id) !== undefined);

// Runs the scenario's steps in order; a failing step does not stop the next one (a user keeps using the app).
async function runSteps(w, steps) {
  for (const step of steps) {
    try { await step(w); } catch { if (w.crashed) { w.crashed = false; w.crash(); } }
  }
}

// What must always be true once the faults are gone and the relay has settled.
function checkLive(w, label) {
  const counted = registryRooms(w);
  assert.ok(counted.length <= ROOM_LIMIT, `${label}: at most ${ROOM_LIMIT} rooms are counted (got ${counted.length})`);
  for (const id of roomsWithIndex(w)) {
    const idx = roomIndex(w, id);
    const named = new Set();
    for (const [name, e] of Object.entries(idx.names || {})) for (let i = 0; i < e.parts; i++) named.add(`${name}@${e.gen}#${i}`);
    const orphans = keysOf(w, id).filter(k => k !== 'index' && !named.has(k));
    assert.deepEqual(orphans, [], `${label}: room ${id.slice(0, 2)} has no orphan keys`);
    assert.ok(counted.includes(id), `${label}: a room with data is counted`);
  }
}
// After one reconcile (a short wait, then the due timers), the live invariants must hold.
async function settle(w) {
  await w.env.ROOMS.get('__registry__').fetch(new Request('https://registry.internal/registry/reconcile', { method: 'POST' })).catch(() => {});
  w.now += 2 * MIN; await w.runDueAlarms();
}
// Let time pass past every deadline, the grace time and the retries; then every room must be empty and every slot free.
async function quiesce(w, label) {
  w.faultAt.clear(); w.crashAt.clear(); w.outage = false;
  w.now += 9 * DAY;
  for (let round = 0; round < 400; round++) {
    const ran = await w.runDueAlarms();
    w.now += 2 * MIN;
    if (round % 20 === 19) w.now += 70 * MIN;                 // long gaps let the reconcile and the backoff run
    try { await w.env.ROOMS.get('__registry__').fetch(new Request('https://registry.internal/registry/reconcile', { method: 'POST' })); } catch { /* next round */ }
    const pending = [...w.stores.values()].some(s => s.state.alarm != null) || registryRooms(w).length > 0;
    if (!pending && ran === 0) break;
  }
  assert.deepEqual(roomsWithIndex(w), [], `${label}: every room has expired and is erased`);
  for (const id of w.stores.keys()) if (id !== '__registry__') assert.deepEqual(keysOf(w, id), [], `${label}: room ${id.slice(0, 2)} holds no keys`);
  assert.deepEqual(registryRooms(w), [], `${label}: every slot is free again (no permanent loss)`);
}

// The scenario whose every storage call is swept.
const SCENARIO = [
  w => putTo(w, ROOM_A, 'drawing', [65, 66], 0),                                  // AB
  w => putTo(w, ROOM_A, 'drawing', [67, 68], 1),                                  // CD (a new generation)
  w => putTo(w, ROOM_B, 'p-photo1', [1, 2, 3]),                                   // a second room, one photo
  w => delFrom(w, ROOM_A, 'drawing'),                                             // A's drawing deleted
  w => { w.now += 8 * DAY; return w.runDueAlarms(); },                            // A and B expire (their timers run)
];
async function countCalls() {
  await loadWorker();
  const w = makeWorld();
  try { await runSteps(w, SCENARIO); return w.calls; } finally { w.restore(); }
}

test('a fault at every storage call of the scenario: no orphan, no lost slot, nothing stored wrongly once the relay settles', async () => {
  await loadWorker();
  const n = await countCalls();
  assert.ok(n > 40, 'the scenario makes many storage calls');
  for (let k = 1; k <= n; k++) {
    const w = makeWorld();
    try {
      w.faultAt.add(k);
      await runSteps(w, SCENARIO.slice(0, 4));
      w.faultAt.clear();
      await settle(w);
      checkLive(w, `fault at ${k}`);
      await quiesce(w, `fault at ${k}`);
    } finally { w.restore(); }
  }
});

test('two faults in a row, at every call position: the same invariants hold', async () => {
  await loadWorker();
  const n = await countCalls();
  for (let k = 1; k < n; k++) {
    const w = makeWorld();
    try {
      w.faultAt.add(k); w.faultAt.add(k + 1);
      await runSteps(w, SCENARIO.slice(0, 4));
      w.faultAt.clear();
      await settle(w);
      checkLive(w, `double fault at ${k}`);
      await quiesce(w, `double fault at ${k}`);
    } finally { w.restore(); }
  }
});

test('a crash (in-memory state lost) at every call position: storage alone is enough to recover', async () => {
  await loadWorker();
  const n = await countCalls();
  for (let k = 1; k <= n; k++) {
    const w = makeWorld();
    try {
      w.crashAt.add(k);
      await runSteps(w, SCENARIO.slice(0, 4));
      w.crashAt.clear();
      w.crash();
      await settle(w);
      checkLive(w, `crash at ${k}`);
      await quiesce(w, `crash at ${k}`);
    } finally { w.restore(); }
  }
});

test('a persistent outage at the index write, then recovery: the slot is freed, nothing is left behind', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    w.outage = true;
    await putTo(w, ROOM_A, 'drawing', [65]).catch(() => {});
    assert.equal(roomIndex(w, ROOM_A), undefined, 'nothing is stored during the outage');
    await w.runDueAlarms(); w.now += 30 * MIN;                 // the timers keep trying during the outage
    await runSteps(w, [() => w.env.ROOMS.get('__registry__').fetch(new Request('https://registry.internal/registry/reconcile', { method: 'POST' }))]);
    w.outage = false;
    w.now += 30 * MIN;
    await quiesce(w, 'outage then recovery');
  } finally { w.restore(); }
});

test('a room of 130 items erases in chunks of at most 100 keys, frees its slot, and is never refused for its size', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    for (let i = 0; i < 130; i++) {
      const res = await putTo(w, ROOM_A, `p-photo${String(i).padStart(3, '0')}`, [i]);
      assert.equal(res.status, 200, `item ${i} stored`);
    }
    assert.equal(keysOf(w, ROOM_A).length, 131, '130 items and the index');
    w.deleteSizes.length = 0;
    w.now += 9 * DAY;
    await w.runDueAlarms();
    assert.ok(w.deleteSizes.every(n => n <= 100), 'no delete call names more than 100 keys');
    assert.deepEqual(keysOf(w, ROOM_A), [], 'the room is erased');
    assert.deepEqual(registryRooms(w), [], 'its slot is free');
  } finally { w.restore(); }
});

test('the 20-room cap holds at every step: the 21st room is refused, and an expired room frees its slot', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    const rooms = Array.from({ length: 21 }, (_, i) => String(i).padStart(32, '0'));
    for (let i = 0; i < 20; i++) assert.equal((await putTo(w, rooms[i], 'drawing', [1])).status, 200);
    assert.equal((await putTo(w, rooms[20], 'drawing', [1])).status, 403);
    assert.equal(roomIndex(w, rooms[20]), undefined, 'the refused room stores nothing');
    w.now += 9 * DAY; await w.runDueAlarms();
    assert.equal((await putTo(w, rooms[20], 'drawing', [1])).status, 200, 'the freed slot takes the new room');
  } finally { w.restore(); }
});

test('a registry that cannot answer is unavailable (503), not full (403) and not a client limit (429), and stores nothing', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    const reg = w.env.ROOMS.get('__registry__'); const real = reg.fetch.bind(reg);
    reg.fetch = async req => req.url.includes('/registry/reserve') ? new Response('no', { status: 500 }) : real(req);
    const res = await putTo(w, ROOM_A, 'drawing', [1]);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'relay busy, try later');
    assert.equal(roomIndex(w, ROOM_A), undefined);
  } finally { w.restore(); }
});

test('an uncaught error is still answered with the CORS and no-store headers, as 500', async () => {
  await loadWorker();
  const res = await worker.default.fetch(new Request(`https://relay.test/r/${ROOM_A}/drawing`), { ROOMS: { idFromName: n => n, get: () => { throw new Error('boom'); } } });
  assert.equal(res.status, 500);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('a room whose slot cannot be given back keeps retrying, and the stuck note can be read', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    await putTo(w, ROOM_A, 'drawing', [1]);
    const reg = w.env.ROOMS.get('__registry__'); const real = reg.fetch.bind(reg);
    reg.fetch = async req => req.url.includes('/registry/release') ? new Response('no', { status: 500 }) : real(req);
    w.now += 9 * DAY;
    for (let i = 0; i < 26; i++) { await w.runDueAlarms(); w.now += 70 * MIN; }
    const stuck = (w.stores.get(ROOM_A).data.get('meta') || {}).stuck;
    assert.ok(stuck && stuck.attempts >= 24, 'the stuck note is stored and readable');
    assert.ok(roomIndex(w, ROOM_A) === undefined, 'the data is erased; only the slot is held');
    reg.fetch = real;
    await quiesce(w, 'slot released after the stuck note');
  } finally { w.restore(); }
});

// Audit R8 (PR 55 head 0eee106): an unauthenticated flood of first PUTs to random room names must not keep the 20 slots full for others.
const putFrom = (w, room, ip, name = 'drawing') => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}?base=0`, { method: 'PUT', headers: { 'cf-connecting-ip': ip }, body: new Uint8Array([1]) }));
const roomN = i => String(i).padStart(32, '0');

test('R8: one client may start at most 3 new rooms a day; the 4th is refused with 429 and stores nothing; updates to its rooms are not counted', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    const ip = '203.0.113.7';
    for (let i = 0; i < 3; i++) assert.equal((await putFrom(w, roomN(100 + i), ip)).status, 200, `new room ${i} allowed`);
    const refused = await putFrom(w, roomN(103), ip);
    assert.equal(refused.status, 429);
    assert.equal((await refused.json()).error, 'too many new rooms, try later');
    assert.equal(roomIndex(w, roomN(103)), undefined, 'the refused room stores nothing');
    for (let k = 0; k < 10; k++) assert.equal((await putFrom(w, roomN(100), ip, 'p-photo' + k)).status, 200, 'updates to a room it has are not counted');
    assert.equal((await putFrom(w, roomN(200), '198.51.100.9')).status, 200, 'another client is not affected');
  } finally { w.restore(); }
});

test('R8: one client may start at most 5 new rooms in 7 days, even spread over days', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    const ip = '203.0.113.8';
    for (let i = 0; i < 3; i++) assert.equal((await putFrom(w, roomN(300 + i), ip)).status, 200);
    w.now += 2 * DAY;                                                    // a new day: the daily count is clear, the weekly one is not
    assert.equal((await putFrom(w, roomN(303), ip)).status, 200);
    assert.equal((await putFrom(w, roomN(304), ip)).status, 200);
    w.now += 2 * DAY;
    assert.equal((await putFrom(w, roomN(305), ip)).status, 429, 'the 6th new room in a week is refused');
    w.now += 4 * DAY;                                                    // the first rooms are now older than a week
    assert.equal((await putFrom(w, roomN(306), ip)).status, 200, 'the window has moved on');
  } finally { w.restore(); }
});

test('R8: the registry stores a salted hash of the client, never the address itself', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    await putFrom(w, roomN(400), '203.0.113.99');
    const stored = JSON.stringify([...w.stores.get('__registry__').data.entries()]);
    assert.ok(!stored.includes('203.0.113.99'), 'no raw address in the registry storage');
    assert.ok(Object.keys(w.stores.get('__registry__').data.get('clients')).every(k => /^[a-f0-9]{32}$/.test(k)), 'client keys are hashes');
  } finally { w.restore(); }
});

test('R8: without the salt secret no new room is admitted (503), so no client can be counted wrongly', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    delete w.env.IP_SALT;
    const res = await putFrom(w, roomN(500), '203.0.113.1');
    assert.equal(res.status, 503);
    assert.equal(roomIndex(w, roomN(500)), undefined);
  } finally { w.restore(); }
});

test('R8: a registry that does not answer in time is treated as unavailable (503), not waited for forever', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    w.env.CALL_MS = 20;
    const reg = w.env.ROOMS.get('__registry__');
    reg.fetch = () => new Promise(() => {});                              // never answers
    const res = await putFrom(w, roomN(600), '203.0.113.2');
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'relay busy, try later');
    assert.equal(roomIndex(w, roomN(600)), undefined);
  } finally { w.restore(); }
});

test('R8 (mutation m1): when the relay is full, a stale slot is freed on admission (the reserve path reconciles)', async () => {
  await loadWorker();
  const w = makeWorld();
  try {
    const rooms = Array.from({ length: 20 }, (_, i) => roomN(700 + i));
    for (let i = 0; i < 20; i++) assert.equal((await putFrom(w, rooms[i], `198.51.100.${i + 10}`)).status, 200);
    // one counted room loses its data without the registry hearing about it: it holds nothing and its reservation is old
    const reg = w.stores.get('__registry__');
    const stale = rooms[0];
    w.stores.get(stale).data.clear();                                  // no index and no keys: it holds nothing
    reg.data.get('rooms')[stale] = T0 - 2 * GRACE_MS;
    assert.equal((await putFrom(w, roomN(799), '198.51.100.99')).status, 200, 'the stale slot is reclaimed when a new room asks');
  } finally { w.restore(); }
});
const GRACE_MS = 15 * 60 * 1000;
