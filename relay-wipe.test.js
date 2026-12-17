// Project VDRW. Version 1.0.8 (test only). Change: checklist 083, the relay erases a room 7 days after its last save or delete.
// run: node --test (CI runs this with the other unit tests; no Cloudflare account or network needed)
// How: load sync-relay/worker.js and run its Room class with a fake storage and a fake clock.
// Why: the privacy page says a room is erased 7 days after its last save or delete, and reading it does not reset that time.
// The real platform fires the alarm itself; here the test fires it by calling room.alarm() at the time the alarm was set.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DAY = 24 * 3600 * 1000;      // one day in milliseconds
const WEEK = 7 * DAY;              // the relay keeps a room for 7 days (KEEP in worker.js)
const ROOM = 'a'.repeat(32);       // a valid room name: 32 lower-case hex characters
const T0 = 1800000000000;          // a fixed start time for the fake clock

// Load the real Worker code. It is an ES module file, so it is loaded with import().
async function loadWorker() {
  return import(pathToFileURL(path.join(__dirname, 'sync-relay', 'worker.js')).href);
}

// A fake clock: Date.now() returns the time the test sets. restore() puts the real clock back.
function fakeClock(start) {
  let now = start;
  const realNow = Date.now;
  Date.now = () => now;
  return { set(t) { now = t; }, restore() { Date.now = realNow; } };
}

// Fake Durable Object storage: a Map for the data, and a record of the alarm time.
function fakeCtx() {
  const data = new Map();
  const state = { alarm: null };
  return {
    data,
    state,
    storage: {
      get: async key => data.get(key),
      put: async (key, value) => { data.set(key, value); },
      delete: async keys => { for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k); },
      deleteAll: async () => { data.clear(); },
      list: async () => new Map(data),
      setAlarm: async time => { state.alarm = time; },
      getAlarm: async () => state.alarm,
      deleteAlarm: async () => { state.alarm = null; },
    },
    getWebSockets: () => [],
    acceptWebSocket() {},
  };
}

// The environment the Worker expects: one Room object per room name, kept for the whole test.
function makeEnv(worker) {
  const rooms = new Map();
  const env = {
    TICKET_KEY,
    ROOMS: {
      idFromName: name => name,
      get: id => {
        if (!rooms.has(id)) rooms.set(id, new worker.Room(fakeCtx(), env));   // rooms and the registry share one env
        return rooms.get(id);
      },
    },
    room: id => rooms.get(id),
  };
  return env;
}

// Send one request to the drawing of the test room through the Worker's fetch().
async function send(worker, env, method, query = '', body) {
  const request = new Request(`https://relay.test/r/${ROOM}/drawing${query}`, { method, body, headers: method === 'PUT' ? await ticketHeader(ROOM) : {} });
  return worker.default.fetch(request, env);
}

let tk;
async function loadTickets() { if (!tk) tk = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, 'sync-relay', 'tickets.js')).href); return tk; }
const TICKET_KEY = 'test-ticket-key-0123456789abcdef';
// one ticket per test room: the room id's last two hex digits give the ticket number (1 to 20)
const ticketNo = room => (parseInt(String(room).slice(-2), 16) % 20) + 1;
async function ticketHeader(room) { const t = await loadTickets(); return { 'x-ticket': await t.makeTicket(TICKET_KEY, ticketNo(room)) }; }

test('a room is erased 7 days after its last save, and reading it does not move that time', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const clock = fakeClock(T0);
  try {
    assert.equal((await send(worker, env, 'PUT', '?base=0', new Uint8Array([1, 2, 3]))).status, 200, 'first save is stored');
    const room = env.room(ROOM);
    assert.equal(room.ctx.state.alarm, T0 + WEEK, 'the alarm is set 7 days after the save');

    clock.set(T0 + 6 * DAY);
    assert.equal((await send(worker, env, 'GET')).status, 200, 'still there on day 6');
    assert.equal(room.ctx.state.alarm, T0 + WEEK, 'a read does not move the alarm');

    clock.set(T0 + WEEK);
    await room.alarm();                                   // the platform fires the alarm on day 7
    assert.equal((await send(worker, env, 'GET')).status, 404, 'gone after 7 days');
  } finally {
    clock.restore();
  }
});

test('a second save on day 6 moves the 7-day limit to day 13', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const clock = fakeClock(T0);
  try {
    assert.equal((await send(worker, env, 'PUT', '?base=0', new Uint8Array([1]))).status, 200, 'first save');
    clock.set(T0 + 6 * DAY);
    assert.equal((await send(worker, env, 'PUT', '?base=1', new Uint8Array([2]))).status, 200, 'second save on day 6');
    const room = env.room(ROOM);
    assert.equal(room.ctx.state.alarm, T0 + 6 * DAY + WEEK, 'the limit moves to 7 days after the second save');

    clock.set(T0 + WEEK);                                 // day 7: the first save would have expired
    assert.equal((await send(worker, env, 'GET')).status, 200, 'still there on day 7 after the second save');

    clock.set(T0 + 6 * DAY + WEEK);                       // day 13
    await room.alarm();
    assert.equal((await send(worker, env, 'GET')).status, 404, 'gone 7 days after the second save');
  } finally {
    clock.restore();
  }
});
