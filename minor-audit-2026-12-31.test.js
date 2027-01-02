// Project VDRW. Version: unreleased (after 1.6.0). Change CHG-VDRW-20261231-MINOR. Date 2026-12-31.
// Purpose: tests for audit findings VDR-12 (correction number), VDR-13 (room name as text), P2-VDR-01 (DXF work limit).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('./reader.js');
const read = n => fs.readFileSync(path.join(__dirname, n), 'utf8').replace(/\r\n/g, '\n');
const dxf = rows => rows.join('\n') + '\n';

test('VDR-12: any correction number gives a facing from 0 up to 360', () => {
  const source = read('compass.js').match(/function compassState\(\) \{[\s\S]*?\n\}/)[0];
  for (const typed of ['-500', '-3', '0', '7', '725', 'abc', '1e999']) {
    const state = new Function('E', 'D', 'doorInward', source + '\nreturn compassState();')(
      { compass: () => ({ facing: 10 }) }, { info: { readings: [], declination: typed } }, () => ({ angle: 350 }));
    for (const v of [state.facing, state.top]) assert.ok(v >= 0 && v < 360, typed + ' gave ' + v);
  }
});

test('VDR-13: the room name is escaped before it goes into the change table', () => {
  assert.match(read('compare.js'), /return f \? esc\(roomName\(f, r\.indexOf\(f\)\)\) : "outside"/);
});

test('P2-VDR-01: blocks nested inside blocks stop at the work limit instead of hanging', () => {
  const inserts = (name, n) => Array.from({ length: n }, () => [0, 'INSERT', 2, name, 10, 0, 20, 0]).flat();
  const block = (name, body) => [0, 'BLOCK', 2, name, 10, 0, 20, 0, ...body, 0, 'ENDBLK'];
  // 400 x 400 x 400 x 400 = 25 billion copies of an empty block if nothing stops it
  const file = dxf([0, 'SECTION', 2, 'BLOCKS',
    ...block('D', [0, 'LINE', 10, 0, 20, 0, 11, 1, 21, 0, 0, 'TEXT', 10, 0, 20, 0, 1, 'x']),
    ...block('C', inserts('D', 400)), ...block('B', inserts('C', 400)), ...block('A', inserts('B', 400)),
    0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES', ...inserts('A', 400), 0, 'ENDSEC', 0, 'EOF']);
  const started = Date.now();
  const out = R.readDxf(file);
  assert.ok(Date.now() - started < 20000, 'finished in good time');
  assert.ok(out.segs.length <= 80000 && out.texts.length <= 20000);
  assert.ok(out.segs.length > 0, 'what was read before the limit is kept');
});

test('VDR-11: the headers carry a policy without inline or eval script, and no camera or location', () => {
  const headers = read('_headers');
  const csp = headers.match(/Content-Security-Policy: (.*)/)[1];
  const script = csp.match(/script-src ([^;]*)/)[1];
  assert.equal(script, "'self' 'wasm-unsafe-eval'");
  assert.match(headers, /Permissions-Policy: camera=\(\), geolocation=\(\)/);
});
