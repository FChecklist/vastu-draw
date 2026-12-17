// Project VDRW. Version 1.1.1. Date 2026-12-17.
// Purpose: checks for the 1.1.1 minors that need no browser: the order of the sync "Connected" message, the sync join
// (nothing runs after the "not available" check), the version check's month names, and the privacy wording about sync.
// The About Save behaviour is tested in e2e/round-1-1-1.spec.js (a browser test).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('sync: "Connected" is said by run(), only after a round that ended "done"; round() itself never says it', () => {
  const src = read('sync.js');
  const r = src.indexOf('async function round()'), u = src.indexOf('async function run()');
  assert.ok(r > 0 && u > r, 'round() comes before run() in sync.js');
  assert.doesNotMatch(src.slice(r, u), /Connected\./, 'round() must not say Connected (it can end "held")');
  assert.match(src.slice(u, u + 1500), /status === "done" && on\.joined[\s\S]{0,200}Connected\. This is the same drawing now\./);
});

test('sync: join() does nothing after its "not available" check (no relay call, no confirm, no clearing) in this build', () => {
  const src = read('sync.js');
  const i = src.indexOf('async function join('), j = src.indexOf('function stop()', i);
  assert.ok(i > 0 && j > i, 'join() is in sync.js');
  const body = src.slice(i, j);
  const after = body.slice(body.indexOf('if (!SYNC_ENABLED) return'));
  assert.doesNotMatch(after, /fetch\(|confirm\(|connect\(|keys\(/, 'the join steps must not be left unreachable below the early return');
});

test('check_version.py names the months itself (no locale-dependent strftime)', () => {
  assert.doesNotMatch(read('check_version.py'), /strftime/);
});

test('privacy: sync is said to be not available in this version, not as a running relay', () => {
  const p = read('privacy.html');
  assert.match(p, /Sync is not available in this version; the sync relay is not yet running/);
  assert.doesNotMatch(p, /sync relay runs on Cloudflare Workers/);
});
