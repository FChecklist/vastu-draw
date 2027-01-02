// Project VDRW. Version 1.3.2 (test only). Checklist CL-VDRW-044 (a mistyped sync code keeps the photos)
// and CL-VDRW-051 (what leaves the device for the relay is encrypted). Date 2026-12-25.
// sync.js is run here with stand-ins for the page, so no browser and no relay are needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SOURCE = fs.readFileSync(path.join(__dirname, 'sync.js'), 'utf8');
const OFF = 'const SYNC_ENABLED = false;';
const MARK = 'PRIVATE-MARKER-TEXT';

function load(enabled, over = {}) {
  const seen = { requests: [], photoChanges: [], stored: [], toasts: [] };
  const el = () => ({ dataset: {}, append() {} });
  const world = {
    location: { protocol: 'https:', origin: 'https://app.test' },
    document: { createElement: el, querySelector: el, body: el(), addEventListener() {} },
    addEventListener() {}, setInterval() {}, setTimeout() { return 0; }, clearTimeout() {},
    WebSocket: class { close() {} },
    localStorage: { setItem: (k, v) => seen.stored.push(v), removeItem() {} },
    fetch: async (url, options = {}) => {
      const method = options.method || 'GET';
      seen.requests.push({ url, method, body: options.body });
      /* the stand-in reports the revision a new device starts with (-1), so the round goes straight to the upload */
      const reply = method === 'PUT' ? { rev: 1 } : { rev: -1, photos: [] };
      return { ok: true, status: 200, json: async () => reply };
    },
    D: { info: { client: MARK }, fid: 'f1', floors: [] },
    FLOORKEYS: ['fid', 'floor', 'items', 'marks', 'stage'],
    floorData: () => ({ fid: 'f1', floor: 'Ground', items: [], marks: {}, stage: 'before' }),
    Merge: { same: () => false },
    photos: [{ id: 'p1', note: MARK }],
    photoStore: { apply: async changes => seen.photoChanges.push(...changes) },
    loadPhotos: async () => {}, save: () => true, draw() {},
    toast: text => seen.toasts.push(text),
    readOnly: false, pendingForeign: false, photoBusy: false, photosTrusted: true, photosBlocked: false,
    held: false, press: null, drag: null, pinch: null,
    ...over,
  };
  const source = enabled ? SOURCE.replace(OFF, 'const SYNC_ENABLED = true;') : SOURCE;
  const sync = new Function(...Object.keys(world), source + '\nreturn Sync;')(...Object.values(world));
  return { sync, seen };
}

test('044: a mistyped sync code changes no photo, stores nothing and contacts no relay', async () => {
  const { sync, seen } = load(false);
  for (const code of ['ABC', 'WRNG-CODE-2345']) await sync.join(code);
  assert.equal(seen.toasts.length, 2);
  assert.deepEqual(seen.photoChanges, []);
  assert.deepEqual(seen.requests, []);
  assert.deepEqual(seen.stored, []);
});

test('051: the relay gets only encrypted bytes, and the pairing code is not sent', async () => {
  assert.ok(SOURCE.includes(OFF), 'the switch line this test turns on is present');
  const { sync, seen } = load(true);
  await sync.start();
  const sent = seen.requests.filter(r => r.method === 'PUT');
  assert.equal(sent.length, 2, 'the drawing and the one photo');
  for (const r of sent) {
    assert.ok(r.body instanceof Uint8Array && r.body.length > 28);
    const text = Buffer.from(r.body).toString('latin1');
    assert.ok(!text.includes(MARK) && !text.includes('Ground'), 'no readable drawing text');
  }
  assert.ok(sync.code && seen.requests.every(r => !r.url.includes(sync.code)));
  assert.deepEqual(seen.photoChanges, []);
});

// VDR-02: the sync code against the real relay code (sync-relay/worker.js), with memory in place of the relay's storage.
test('VDR-02: a new room takes the first save with a ticket, and a photo delete is accepted', async () => {
  const { pathToFileURL } = require('node:url');
  const relay = await import(pathToFileURL(path.join(__dirname, 'sync-relay', 'worker.js')).href);
  const { makeTicket } = await import(pathToFileURL(path.join(__dirname, 'sync-relay', 'tickets.js')).href);
  const KEY = 'test-ticket-key-0123456789abcdef', objects = new Map(), answers = [];
  const env = { TICKET_KEY: KEY, ROOMS: { idFromName: n => n, get: id => {
    if (!objects.has(id)) {
      const data = new Map(); let alarm = null;
      const storage = {
        get: async k => data.get(k), put: async (k, v) => { data.set(k, structuredClone(v)); },
        delete: async keys => { for (const k of [].concat(keys)) data.delete(k); }, list: async () => new Map(data),
        setAlarm: async t => { alarm = t; }, getAlarm: async () => alarm, deleteAlarm: async () => { alarm = null; },
      };
      objects.set(id, new relay.Room({ storage, getWebSockets: () => [], acceptWebSocket() {}, id: { name: id } }, env));
    }
    return objects.get(id);
  } } };
  const photos = [{ id: 'photo1', note: MARK }];
  const { sync } = load(true, { photos, Merge: { same: (a, b) => JSON.stringify(a) === JSON.stringify(b), merge: (base, mine) => mine }, fetch: async (url, options = {}) => {
    const res = await relay.default.fetch(new Request(url, options), env);
    answers.push(`${options.method || 'GET'} ${new URL(url).pathname.replace(/^\/r\/[a-f0-9]{32}/, '') || '/'} ${res.status}`);
    return res;
  } });
  await sync.start(await makeTicket(KEY, 1));
  assert.deepEqual(answers, ['GET / 404', 'PUT /drawing 200', 'PUT /p-photo1 200']);
  photos.splice(0);
  answers.length = 0;
  await sync.run();
  assert.deepEqual(answers, ['GET / 200', 'DELETE /p-photo1 200']);
  answers.length = 0;
  await sync.run();
  assert.deepEqual(answers, ['GET / 200'], 'the revision the delete moved to is remembered');
});
