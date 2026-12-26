/* Project VDRW. Change CHG-VDRW-20261226-MUH, 26 Dec 2026. Purpose: keep the saved muhurta reference data
   (docs/muhurta-nakshatra-classes.json) complete and credited. It is reference data only; the app does not read it. */
const test = require('node:test'), assert = require('node:assert');
const d = require('./docs/muhurta-nakshatra-classes.json');

test('muhurta data: 27 different nakshatras in 7 classes, source credited, marked unverified', () => {
  const all = d.classes.flatMap(c => c.nakshatras);
  assert.strictEqual(d.classes.length, 7);
  assert.strictEqual(all.length, 27);
  assert.strictEqual(new Set(all).size, 27);
  assert.ok(d.classes.every(c => c.favourable_for.length));
  assert.match(d.taken_from, /^https:\/\/x\.com\/astrobrajesh\//);
  assert.match(d.author, /@astrobrajesh/);
  assert.match(d.verification, /^unverified/);
});
