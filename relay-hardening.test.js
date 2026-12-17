// Project VDRW. Version 1.0.8 (relay hardening, test only). Change: audits G and H of 13 Dec 2026 on the relay.
// run: node --test (CI runs this with the other unit tests; no Cloudflare account or network needed)
// Covers: one request at a time per room (no lost update), the size refusal, the method check before any change,
// the "do not store" header, and the clean 503 when the Pages binding is missing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ReadableStream } = require('node:stream/web');

const ROOM = 'b'.repeat(32);       // a valid room name: 32 lower-case hex characters
const MAX_BLOB = 6_000_000;        // must match worker.js

async function loadWorker() {
  return import(pathToFileURL(path.join(__dirname, 'sync-relay', 'worker.js')).href);
}
async function loadPagesFunction() {
  return import(pathToFileURL(path.join(__dirname, 'sync-relay', 'pages', 'functions', 'r', '[[path]].js')).href);
}

// Fake Durable Object storage. put() yields once, so two requests can interleave like they do in the real runtime.
function fakeCtx() {
  const data = new Map();
  const state = { alarm: null };
  return {
    data,
    state,
    storage: {
      get: async key => { await Promise.resolve(); return data.get(key); },
      put: async (key, value) => { await Promise.resolve(); data.set(key, value); },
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

function makeEnv(worker) {
  const rooms = new Map();
  const env = {
    TICKET_KEY,
    ROOMS: {
      idFromName: name => name,
      get: id => {
        if (!rooms.has(id)) rooms.set(id, new worker.Room({ ...fakeCtx(), id: { name: id } }, env));   // rooms and the registry share one env; the object knows its own name
        return rooms.get(id);
      },
    },
    room: id => rooms.get(id),
  };
  return env;
}

async function send(worker, env, method, query = '', body, name = 'drawing') {
  const request = new Request(`https://relay.test/r/${ROOM}/${name}${query}`, { method, body, headers: method === 'PUT' ? await ticketHeader(ROOM) : {} });
  return worker.default.fetch(request, env);
}

let tk;
async function loadTickets() { if (!tk) tk = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, 'sync-relay', 'tickets.js')).href); return tk; }
const TICKET_KEY = 'test-ticket-key';
// one ticket per test room: the room id's last two hex digits give the ticket number (1 to 20)
const ticketNo = room => (parseInt(String(room).slice(-2), 16) % 20) + 1;
const roomName = i => String(i).padStart(32, '0');
const putBytes = async (worker, env, room, bytes, base = 0) => worker.default.fetch(new Request(`https://relay.test/r/${room}/drawing?base=${base}`, { method: 'PUT', headers: await ticketHeader(room), body: new Uint8Array(bytes) }), env);
// Makes the next storage write whose key contains `match` fail (once), like a storage error during a save.
function failStorageWrite(room, match) {
  const put = room.ctx.storage.put;
  let armed = true;
  room.ctx.storage.put = async (key, value) => { if (armed && key.includes(match)) { armed = false; throw new Error('storage write failed'); } return put(key, value); };
}
const getText = async (worker, env, room) => { const res = await worker.default.fetch(new Request(`https://relay.test/r/${room}/drawing`), env); return { status: res.status, text: res.status === 200 ? await res.text() : null }; };
const revOf = env => { const r = env.room && env.room(ROOM); const idx = r && r.ctx.data.get('index'); return idx ? idx.rev : 0; };
async function ticketHeader(room) { const t = await loadTickets(); return { 'x-ticket': await t.makeTicket(TICKET_KEY, ticketNo(room)) }; }

test('two saves of the same drawing at the same time: one is kept, the other is told to refresh (no lost update)', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const [a, b] = await Promise.all([
    send(worker, env, 'PUT', '?base=0', new Uint8Array([1])),
    send(worker, env, 'PUT', '?base=0', new Uint8Array([2])),
  ]);
  const codes = [a.status, b.status].sort();
  assert.deepEqual(codes, [200, 409], 'exactly one save wins; the other sees rev 1 and gets 409');
  assert.equal(env.room(ROOM).ctx.data.get('index').rev, 1, 'the drawing moved to rev 1 once');
});

test('a body larger than 6 MB is refused with 413 and nothing is stored', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const big = new Uint8Array(MAX_BLOB + 1);
  const res = await send(worker, env, 'PUT', '?base=0', big, 'p-photo1');
  assert.equal(res.status, 413, 'too large');
  assert.equal(env.room(ROOM).ctx.state.alarm, null, 'a refused save does not start the 7-day timer');
});

test('an unknown method is refused with 405 before the 7-day timer or any storage is touched', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const res = await send(worker, env, 'PATCH', '', undefined, 'drawing');
  assert.equal(res.status, 405);
  const room = env.room(ROOM);
  assert.ok(room === undefined || room.ctx.state.alarm === null, 'no alarm set by a refused method');
});

test('relay answers say do not store', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  const missing = await send(worker, env, 'GET');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
  const saved = await send(worker, env, 'PUT', '?base=0', new Uint8Array([9]));
  assert.equal(saved.headers.get('cache-control'), 'no-store');
});

test('the Pages function answers 503 with a clean message when the RELAY binding is missing', async () => {
  const pages = await loadPagesFunction();
  const res = await pages.onRequest({ request: new Request(`https://vastu-draw.pages.dev/r/${ROOM}`), env: {} });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'relay not bound');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('the Pages function forwards to the RELAY binding when it is present', async () => {
  const pages = await loadPagesFunction();
  let seen = null;
  const env = { RELAY: { fetch: async req => { seen = req.url; return new Response('ok', { status: 200 }); } } };
  const res = await pages.onRequest({ request: new Request(`https://vastu-draw.pages.dev/r/${ROOM}`), env });
  assert.equal(res.status, 200);
  assert.match(seen, /\/r\/b{32}$/);
});

// Helper: a request-like object whose declared length and real body can differ (to test the precheck and the stream cap).
function fakeRequest(method, query, declaredLength, chunks) {
  const headers = new Headers();
  if (declaredLength !== undefined) headers.set('content-length', String(declaredLength));
  const stream = new ReadableStream({ start(c) { for (const ch of chunks) c.enqueue(ch); c.close(); } });
  return { url: `https://relay.test/r/${ROOM}/drawing${query}`, method, headers, body: stream };
}

test('a declared length over 6 MB is refused with 413 before the body is read (precheck)', async () => {
  const worker = await loadWorker();
  // The real body is small. Without the precheck this save would be stored, so this test fails if the precheck is removed.
  const req = fakeRequest('PUT', '?base=0', MAX_BLOB + 1, [new Uint8Array([1, 2, 3])]);
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  const out = await room.fetch(req);
  assert.equal(out.status, 413, 'refused from the declared length');
  assert.equal(room.ctx.state.alarm, null, 'the refused save does not start the timer');
});

test('a chunked body over 6 MB with no declared length is refused with 413 once the count passes the cap', async () => {
  const worker = await loadWorker();
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  const piece = new Uint8Array(1_000_000);
  const req = fakeRequest('PUT', '?base=0', undefined, Array.from({ length: 7 }, () => piece));  // 7 MB in total
  const out = await room.fetch(req);
  assert.equal(out.status, 413, 'stopped by the byte counter');
});

test('a task that throws does not block the next request in the room', async () => {
  const worker = await loadWorker();
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  await assert.rejects(room.run(() => { throw new Error('boom'); }));
  assert.equal(await room.run(() => 1), 1, 'the next request still runs');
});

test('a room holds at most 8 waiting requests; the ninth gets 429', async () => {
  const worker = await loadWorker();
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  let release;
  const gate = new Promise(r => { release = r; });
  const held = Array.from({ length: 8 }, () => room.run(() => gate));
  const ninth = await room.run(() => 'never');
  assert.equal(ninth.status, 429, 'too many waiting');
  release();
  await Promise.all(held);
});

test('a worker without the ROOMS binding answers 503', async () => {
  const worker = await loadWorker();
  const res = await worker.default.fetch(new Request(`https://relay.test/r/${ROOM}/drawing`), {});
  assert.equal(res.status, 503);
});

test('DELETE removes a saved drawing and starts the 7-day timer again', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  assert.equal((await send(worker, env, 'PUT', '?base=0', new Uint8Array([5]))).status, 200);
  assert.equal((await send(worker, env, 'DELETE', '?base=' + revOf(env))).status, 200);
  assert.equal((await send(worker, env, 'GET')).status, 404, 'gone after delete');
  assert.ok(env.room(ROOM).ctx.state.alarm > 0, 'the timer is set by the delete');
});

test('the device tag is cut to 64 characters', async () => {
  const worker = await loadWorker();
  const long = new URL('https://relay.test/r/x?c=' + 'a'.repeat(200));
  assert.equal(worker.tagOf(long).length, 64);
  assert.equal(worker.tagOf(new URL('https://relay.test/r/x')), '');
});

test('a stalled upload is cut off: readCapped returns "timeout" instead of holding the room', async () => {
  const worker = await loadWorker();
  const stalled = new ReadableStream({ start() { /* never sends anything */ } });
  const out = await worker.readCapped({ body: stalled }, 1000, 50);
  assert.equal(out, 'timeout');
});

test('a PUT whose body stalls answers 408 and stores nothing', async () => {
  const worker = await loadWorker();
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  const stalled = new ReadableStream({ start() { /* never sends anything */ } });
  const req = { url: `https://relay.test/r/${ROOM}/drawing?base=0`, method: 'PUT', headers: new Headers(), body: stalled };
  const res = await room.fetch(req);
  assert.equal(res.status, 408);
  assert.equal(room.ctx.state.alarm, null);
});

test('the live channel refuses a method other than GET with 405', async () => {
  const worker = await loadWorker();
  const room = new worker.Room(fakeCtx(), makeEnv(worker));
  const req = { url: `https://relay.test/r/${ROOM}/live`, method: 'POST', headers: new Headers({ upgrade: 'websocket' }) };
  assert.equal((await room.fetch(req)).status, 405);
});

test('deleting an item that is not there does not restart the 7-day timer', async () => {
  const worker = await loadWorker();
  const env = makeEnv(worker);
  assert.equal((await send(worker, env, 'DELETE', '?base=' + revOf(env), undefined, 'p-missing1')).status, 200);
  const room = env.room(ROOM);
  assert.ok(room === undefined || room.ctx.state.alarm === null, 'no timer started by a delete of nothing');
});

test('R-1: a storage error while a new copy is written leaves the old copy as it was, and the failed save reports an error', async () => {
  const worker = await loadWorker(); const env = makeEnv(worker);
  const room = env.ROOMS.get(roomName(5));
  assert.equal((await putBytes(worker, env, roomName(5), [65, 66])).status, 200);     // "AB"
  failStorageWrite(room, '@');                                                         // the next copy's parts fail to store
  const res = await putBytes(worker, env, roomName(5), [67, 68], 1).catch(e => e);
  assert.ok(res instanceof Error || res.status >= 500, 'the failed save is reported');
  assert.deepEqual(await getText(worker, env, roomName(5)), { status: 200, text: 'AB' }, 'the old copy is still served, never "undefined"');
});

test('R-1: a stored copy with a missing part is answered 500 "damaged", never 200 with the text "undefined"', async () => {
  const worker = await loadWorker(); const env = makeEnv(worker);
  const room = env.ROOMS.get(roomName(6));
  assert.equal((await putBytes(worker, env, roomName(6), [65, 66])).status, 200);
  room.ctx.data.delete('drawing@1#0');                                                 // a part is lost from storage
  const got = await getText(worker, env, roomName(6));
  assert.equal(got.status, 500);
  assert.equal(got.text, null);
});

test('R-1: a delete whose index write fails keeps the saved drawing', async () => {
  const worker = await loadWorker(); const env = makeEnv(worker);
  const room = env.ROOMS.get(roomName(7));
  assert.equal((await putBytes(worker, env, roomName(7), [65, 66])).status, 200);
  const put = room.ctx.storage.put;
  room.ctx.storage.put = async (key, value) => { if (key === 'index') throw new Error('disk full'); return put(key, value); };
  const res = await worker.default.fetch(new Request(`https://relay.test/r/${roomName(7)}/drawing?base=${room.ctx.data.get('index').rev}`, { method: 'DELETE' }), env).catch(e => e);
  assert.ok(res instanceof Error || res.status >= 500, 'the failed delete is reported');
  room.ctx.storage.put = put;
  assert.deepEqual(await getText(worker, env, roomName(7)), { status: 200, text: 'AB' });
});

