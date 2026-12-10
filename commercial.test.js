// run: node --test commercial.test.js
// Why: two rules the owner and customers rely on, checked on every push (CI):
//   1. compass readings outside 0 to 360 are not counted (engine level)
//   2. the sync pairing code never uses 0, O, 1 or I, so it cannot be misread
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs');
const E = require('./engine.js');

test('compass: readings outside 0 to 360 are not counted', () => {
  // 400 and -5 are wrong readings; only 10 (side A) and 190 (side B) count
  const c = E.compass(['10', '400'], ['190']);
  assert.equal(c.count, 2);
  assert.equal(c.a, 10);
  assert.equal(c.b, 190);
  const d = E.compass(['10', '-5'], ['190']);
  assert.equal(d.count, 2);
});

test('sync code alphabet excludes 0, O, 1 and I', () => {
  // Read the alphabet straight from sync.js so the test follows the real code
  const src = fs.readFileSync(__dirname + '/sync.js', 'utf8');
  const m = src.match(/LETTERS\s*=\s*"([A-Z0-9]+)"/);
  assert.ok(m, 'LETTERS constant found in sync.js');
  const letters = m[1];
  for (const bad of ['0', 'O', '1', 'I']) assert.ok(!letters.includes(bad), `alphabet must not include ${bad}`);
  assert.equal(new Set(letters).size, letters.length, 'no repeated letters');
});
