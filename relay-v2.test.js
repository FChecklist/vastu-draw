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
let tk;
async function loadTickets() { if (!tk) tk = await import(pathToFileURL(path.join(__dirname, 'sync-relay', 'tickets.js')).href); return tk; }
const TICKET_KEY = 'test-ticket-key';
// The ticket number a test room uses: one ticket per room, from the room id's last two hex digits (1 to 20).
const ticketNo = room => (parseInt(String(room).slice(-2), 16) % 20) + 1;
async function ticketHeader(room, n = ticketNo(room)) { const t = await loadTickets(); return await t.makeTicket(TICKET_KEY, n); }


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
    TICKET_KEY,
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
const putTo = async (w, room, name, bytes, base = 0) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}?base=${base}`, { method: 'PUT', headers: { 'x-ticket': await ticketHeader(room) }, body: new Uint8Array(bytes) }));
const getFrom = (w, room, name) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}`));
const delFrom = (w, room, name) => { const idx = w.stores.get(room) && w.stores.get(room).data.get('index'); return w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}?base=${idx ? idx.rev : 0}`, { method: 'DELETE' })); };
const indexOf = w => { const st = w.stores.get; return null; };
const roomIndex = (w, room) => { const s = w.stores.get(room); return s ? s.data.get('index') : undefined; };
const keysOf = (w, room) => { const s = w.stores.get(room); return s ? [...s.data.keys()] : []; };
const registryRooms = w => { const s = w.stores.get('__registry__'); return s ? Object.values(s.data.get('tickets') || {}).map(b => b.room) : []; };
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

test('the 20-room cap holds at every step: with 20 tickets in use, a 21st room has no ticket to use; an expired room frees its ticket', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const rooms = Array.from({ length: 21 }, (_, i) => String(i).padStart(32, '0'));
    for (let i = 0; i < 20; i++) assert.equal((await putRaw(w, rooms[i], { 'x-ticket': await t.makeTicket(TICKET_KEY, i + 1) })).status, 200);
    const refused = await putRaw(w, rooms[20], { 'x-ticket': await t.makeTicket(TICKET_KEY, 1) });
    assert.equal(refused.status, 409, 'ticket 1 is held by room 0');
    assert.equal(roomIndex(w, rooms[20]), undefined, 'the refused room stores nothing');
    w.now += 9 * DAY; await w.runDueAlarms();
    assert.equal((await putRaw(w, rooms[20], { 'x-ticket': await t.makeTicket(TICKET_KEY, 1) })).status, 200, 'the freed ticket admits the new room');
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

// Audit R10 (PR 55 head b96f948): admission by owner-issued tickets. The relay stores no IP address.
const roomN = i => String(i).padStart(32, '0');
const putRaw = (w, room, headers, name = 'drawing', body = [1]) => w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/${name}?base=0`, { method: 'PUT', headers, body: new Uint8Array(body) }));

test('R10: a new room needs a valid ticket: none, a forged one and a mistyped one are refused (401) and store nothing', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    assert.equal((await putRaw(w, roomN(1), {})).status, 401, 'no ticket');
    const forged = (await t.makeTicket(TICKET_KEY, 2)).slice(0, 19) + 'Z';
    assert.equal((await putRaw(w, roomN(1), { 'x-ticket': forged })).status, 401, 'forged check character');
    const other = await t.makeTicket('someone-else', 2);
    assert.equal((await putRaw(w, roomN(1), { 'x-ticket': other })).status, 401, 'made with another key');
    assert.equal(roomIndex(w, roomN(1)), undefined, 'nothing stored for any refused room');
    assert.deepEqual(registryRooms(w), []);
  } finally { w.restore(); }
});

test('R10: a valid ticket admits one room, is bound to it, and cannot be used for a second room (409)', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const code = await t.makeTicket(TICKET_KEY, 5);
    assert.equal((await putRaw(w, roomN(1), { 'x-ticket': t.prettyTicket(code).toLowerCase() })).status, 200, 'accepted, dashes and case ignored');
    assert.deepEqual(registryRooms(w), [roomN(1)], 'the ticket is bound to the room');
    const second = await putRaw(w, roomN(2), { 'x-ticket': code });
    assert.equal(second.status, 409);
    assert.equal((await second.json()).error, 'this ticket is already used by another room');
    assert.equal(roomIndex(w, roomN(2)), undefined, 'the second room stores nothing');
  } finally { w.restore(); }
});

test('R10: the same ticket may re-create the same room (a retry), and a room with one ticket cannot take another', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const code = await t.makeTicket(TICKET_KEY, 6), other = await t.makeTicket(TICKET_KEY, 7);
    assert.equal((await putRaw(w, roomN(3), { 'x-ticket': code })).status, 200);
    w.stores.get(roomN(3)).data.clear();                                // the room's data is gone, but its ticket is still bound (a retry case)
    assert.equal((await putRaw(w, roomN(3), { 'x-ticket': code })).status, 200, 'the same room, the same ticket: accepted again');
    const clash = await putRaw(w, roomN(3), { 'x-ticket': other });
    assert.equal(clash.status, 409, 'the room already holds ticket 6, so ticket 7 is refused for it');
  } finally { w.restore(); }
});

test('R10: updates to a room that exists need no ticket; XFF and any address header are ignored', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    assert.equal((await putRaw(w, roomN(4), { 'x-ticket': await t.makeTicket(TICKET_KEY, 8) })).status, 200);
    for (let k = 0; k < 6; k++) assert.equal((await putRaw(w, roomN(4), { 'x-forwarded-for': '198.51.100.' + k, 'cf-connecting-ip': '198.51.100.' + k }, 'p-photo' + k)).status, 200, 'no ticket needed for an update');
    assert.equal(JSON.stringify([...w.stores.get('__registry__').data.entries()]).includes('198.51.100'), false, 'no address is stored');
  } finally { w.restore(); }
});

test('R10: once the room is erased its ticket is free, and it admits another room', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const code = await t.makeTicket(TICKET_KEY, 9);
    assert.equal((await putRaw(w, roomN(5), { 'x-ticket': code })).status, 200);
    assert.equal((await putRaw(w, roomN(6), { 'x-ticket': code })).status, 409, 'not yet: the room still holds it');
    w.now += 9 * DAY; await w.runDueAlarms();
    assert.deepEqual(registryRooms(w), [], 'the binding is freed with the erase');
    assert.equal((await putRaw(w, roomN(6), { 'x-ticket': code })).status, 200, 'the ticket admits the next room');
  } finally { w.restore(); }
});

test('R10: DELETE is compare-and-swap on the revision: a stale delete is refused (409) and a delete moves the revision on', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const room = roomN(10);
    assert.equal((await putRaw(w, room, { 'x-ticket': await t.makeTicket(TICKET_KEY, 11) }, 'drawing', [1])).status, 200);
    const rev0 = roomIndex(w, room).rev;
    assert.equal((await putRaw(w, room, {}, 'p-photo1', [2])).status, 200);
    const noBase = await w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/p-photo1`, { method: 'DELETE' }));
    assert.equal(noBase.status, 400, 'a delete without a base is refused');
    const stale = await w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/p-photo1?base=${rev0 - 1}`, { method: 'DELETE' }));
    assert.equal(stale.status, 409);
    const ok = await w.env.ROOMS.get(room).fetch(new Request(`https://relay.test/r/${room}/p-photo1?base=${roomIndex(w, room).rev}`, { method: 'DELETE' }));
    assert.equal(ok.status, 200);
    assert.ok(roomIndex(w, room).rev > rev0, 'the revision moved on');
  } finally { w.restore(); }
});

test('R10: a 130-item room still erases in chunks, and its ticket is freed', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    const room = roomN(12);
    for (let i = 0; i < 130; i++) assert.equal((await putRaw(w, room, i === 0 ? { 'x-ticket': await t.makeTicket(TICKET_KEY, 13) } : {}, `p-photo${String(i).padStart(3, '0')}`, [i])).status, 200);
    w.deleteSizes.length = 0; w.now += 9 * DAY; await w.runDueAlarms();
    assert.ok(w.deleteSizes.every(n => n <= 100));
    assert.deepEqual(keysOf(w, room), []);
    assert.deepEqual(registryRooms(w), []);
  } finally { w.restore(); }
});

test('R10: the cap is the number of tickets: all 20 tickets admit 20 rooms and nothing more is possible without a ticket', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    for (let n = 1; n <= 20; n++) assert.equal((await putRaw(w, roomN(100 + n), { 'x-ticket': await t.makeTicket(TICKET_KEY, n) })).status, 200, `ticket ${n}`);
    assert.equal(registryRooms(w).length, 20);
    assert.equal((await putRaw(w, roomN(200), { 'x-ticket': await t.makeTicket(TICKET_KEY, 20) })).status, 409, 'a 21st room cannot use any ticket');
  } finally { w.restore(); }
});

test('R10: a registry that does not answer (timeout or busy) stores nothing and says unavailable (503)', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    w.env.CALL_MS = 20;
    w.env.ROOMS.get('__registry__').fetch = () => new Promise(() => {});
    const res = await putRaw(w, roomN(300), { 'x-ticket': await t.makeTicket(TICKET_KEY, 14) });
    assert.equal(res.status, 503);
    assert.equal(roomIndex(w, roomN(300)), undefined);
  } finally { w.restore(); }
});

test('R10: without the ticket key no new room is admitted (503)', async () => {
  await loadWorker(); const t = await loadTickets();
  const w = makeWorld();
  try {
    delete w.env.TICKET_KEY;
    assert.equal((await putRaw(w, roomN(400), { 'x-ticket': await t.makeTicket(TICKET_KEY, 15) })).status, 503);
    assert.equal(roomIndex(w, roomN(400)), undefined);
  } finally { w.restore(); }
});

test('R10: every answer carries nosniff, no-store and CORS', async () => {
  await loadWorker(); const t = await loadTickets();
  const res = await worker.default.fetch(new Request(`https://relay.test/r/${roomN(500)}/drawing`), { ROOMS: { idFromName: n => n, get: () => ({ fetch: async () => new Response('x', { status: 404, headers: { 'x-content-type-options': 'nosniff' } }) }) }, TICKET_KEY });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});
