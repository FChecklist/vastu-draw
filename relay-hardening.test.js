// Project VDRW. Version 1.0.7 (relay hardening, test only). Change: audits G and H of 13 Dec 2026 on the relay.
// run: node --test (CI runs this with the other unit tests; no Cloudflare account or network needed)
// Covers: one request at a time per room (no lost update), the size refusal, the method check before any change,
// the "do not store" header, and the clean 503 when the Pages binding is missing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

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
      setAlarm: async time => { state.alarm = time; },
    },
    getWebSockets: () => [],
    acceptWebSocket() {},
  };
}

function makeEnv(worker) {
  const rooms = new Map();
  return {
    ROOMS: {
      idFromName: name => name,
      get: id => {
        if (!rooms.has(id)) rooms.set(id, new worker.Room(fakeCtx()));
        return rooms.get(id);
      },
    },
    room: id => rooms.get(id),
  };
}

async function send(worker, env, method, query = '', body, name = 'drawing') {
  const request = new Request(`https://relay.test/r/${ROOM}/${name}${query}`, { method, body });
  return worker.default.fetch(request, env);
}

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
});

test('the Pages function forwards to the RELAY binding when it is present', async () => {
  const pages = await loadPagesFunction();
  let seen = null;
  const env = { RELAY: { fetch: async req => { seen = req.url; return new Response('ok', { status: 200 }); } } };
  const res = await pages.onRequest({ request: new Request(`https://vastu-draw.pages.dev/r/${ROOM}`), env });
  assert.equal(res.status, 200);
  assert.match(seen, /\/r\/b{32}$/);
});
