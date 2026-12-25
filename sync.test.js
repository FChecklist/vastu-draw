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

function load(enabled) {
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
