// run: node --test palette.test.js
// Why: every colour a user can pick must have a name and a valid hex value.
// The table is read from photos.js so this test follows the real code.
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs');

const src = fs.readFileSync(__dirname + '/photos.js', 'utf8');
const m = src.match(/const COLOURS = (\{[^;]*\});/);

test('colour palette table is found in photos.js', () => {
  assert.ok(m, 'COLOURS table found');
});

test('every palette name maps to a 6-digit hex colour', () => {
  const colours = Function('"use strict"; return ' + m[1])();
  const names = Object.keys(colours);
  assert.equal(names.length, 20, 'palette has 20 colours');
  for (const n of names) {
    assert.ok(n.trim().length > 0, 'name not empty');
    assert.match(colours[n], /^#[0-9a-f]{6}$/i, `${n} is a 6-digit hex colour`);
  }
});

test('palette names and hex values are unique', () => {
  const colours = Function('"use strict"; return ' + m[1])();
  const names = Object.keys(colours);
  assert.equal(new Set(names.map(n => n.toLowerCase())).size, names.length, 'no duplicate names');
  const hexes = Object.values(colours).map(h => h.toLowerCase());
  assert.equal(new Set(hexes).size, hexes.length, 'no duplicate hex values');
});
