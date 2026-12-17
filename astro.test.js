// Project VDRW. Version 1.2.0. Date 2026-12-17. Change CHG-VDRW-20261217-001.
// Purpose: unit tests for the Astro layer (layer 2) data module astro.js: the owner's table of 12 signs over 32 padas, the
// boundaries, the lookup for boundaries and 400 seeded random angles, the north rotation (the same bearing as the 16-zone layer)
// and the ring's SVG text. Run: node --test astro.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const A = require('./astro.js');
const E = require('./engine.js');

// The owner's table written out independently of astro.js: each sign with its compass range (degrees, clockwise from north).
// Taken from the owner's brief of 17 Dec 2026 (source: Agarwal_Family_Final_Plan_Metals_Colours_Remedies_v1.7).
const OWNER = [
  ['Aries', 78.75, 112.5], ['Taurus', 292.5, 326.25], ['Gemini', 326.25, 348.75], ['Cancer', 11.25, 33.75],
  ['Leo', 56.25, 78.75], ['Virgo', 348.75, 11.25], ['Libra', 213.75, 247.5], ['Scorpio', 180, 213.75],
  ['Sagittarius', 33.75, 56.25], ['Capricorn', 146.25, 180], ['Aquarius', 247.5, 292.5], ['Pisces', 112.5, 146.25],
];
// Which padas the owner gave each sign (the same table, by pada name).
const OWNER_PADAS = {
  Aries: ['E4', 'E5', 'E6'], Taurus: ['W7', 'W8', 'N1'], Gemini: ['N2', 'N3'], Cancer: ['N6', 'N7'], Leo: ['E2', 'E3'],
  Virgo: ['N4', 'N5'], Libra: ['S8', 'W1', 'W2'], Scorpio: ['S5', 'S6', 'S7'], Sagittarius: ['N8', 'E1'],
  Capricorn: ['S2', 'S3', 'S4'], Aquarius: ['W3', 'W4', 'W5', 'W6'], Pisces: ['E7', 'E8', 'S1'],
};
const OWNER_ZONE = {
  Aries: 'East/ESE', Taurus: 'WNW/NW', Gemini: 'NNW', Cancer: 'NNE', Leo: 'ENE', Virgo: 'North', Libra: 'SW/WSW',
  Scorpio: 'South/SSW', Sagittarius: 'NE', Capricorn: 'SSE/South', Aquarius: 'West', Pisces: 'ESE/SE',
};

// Is angle d inside the arc [a, b) going clockwise (b may wrap past 360)?
function inArc(d, a, b) {
  const x = ((d % 360) + 360) % 360, end = b <= a ? b + 360 : b;
  return (x >= a && x < end) || (x + 360 >= a && x + 360 < end);
}
// Brute force: the sign whose owner range holds d, from the literal table above (no use of astro.js's own arrays).
function bruteSign(d) {
  const hits = OWNER.filter(([, a, b]) => inArc(d, a, b)).map(([n]) => n);
  assert.equal(hits.length, 1, `angle ${d} must belong to exactly one sign, got ${hits.join(',')}`);
  return hits[0];
}
// Seeded random numbers (a fixed sequence), so the 400 angles are the same on every run.
let seed = 20261217;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

test('the source label is the owner’s wording, not a claim', () => {
  assert.equal(A.SOURCE, "Astro layer: owner's Astro Vastu table (source not published)");
});

test('12 signs cover all 32 padas exactly once', () => {
  assert.equal(A.SIGNS.length, 12);
  const all = A.SIGNS.flatMap(s => s.padas);
  assert.equal(all.length, 32);
  assert.equal(new Set(all).size, 32, 'no pada in two signs');
  assert.deepEqual([...all].sort(), [...A.ORDER].sort(), 'every pada of the 32 is in a sign');
  for (const s of A.SIGNS) assert.deepEqual(s.padas, OWNER_PADAS[s.name], `${s.name} padas`);
});

test('each sign has the owner’s zone label', () => {
  for (const s of A.SIGNS) assert.equal(s.zone, OWNER_ZONE[s.name], s.name);
});

test('the sign arcs match the owner’s degree ranges exactly', () => {
  for (const [name, start, end] of OWNER) {
    const s = A.SIGNS.find(x => x.name === name);
    assert.equal(s.start, start, `${name} starts at ${start}`);
    assert.equal(s.end, end, `${name} ends at ${end}`);
  }
});

test('the arcs are contiguous with no gap or overlap and sum to 360', () => {
  const sorted = [...A.SIGNS].sort((a, b) => a.start - b.start);
  assert.equal(sorted.reduce((t, s) => t + s.span, 0), 360, 'the spans add to 360');
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i], next = sorted[(i + 1) % sorted.length];
    assert.equal(s.end, next.start, `${s.name} meets ${next.name} with no gap or overlap`);
  }
});

test('the 32 pada boundaries are exact multiples of 11.25 degrees, 8 padas to a side', () => {
  assert.equal(A.PADA_DEG, 11.25);
  A.PADAS.forEach((p, k) => {
    assert.equal(p.start, k * 11.25, `${p.id} starts at ${k * 11.25}`);
    assert.equal(p.end, (k + 1) * 11.25, `${p.id} ends at ${(k + 1) * 11.25}`);
  });
  // N1 starts at 315 (the NW corner), E1 at 45, S1 at 135, W1 at 225
  const at = id => A.PADAS.find(p => p.id === id).start;
  assert.equal(at('N1'), 315); assert.equal(at('E1'), 45); assert.equal(at('S1'), 135); assert.equal(at('W1'), 225);
  for (let i = 1; i <= 8; i++) assert.equal(A.PADAS.filter(p => p.id.startsWith('N')).length, 8);
});

test('lookup gives the owner’s sign and pada at every boundary (a boundary belongs to the clockwise-next arc)', () => {
  const cases = [
    [0, 'Virgo', 'N5'], [11.25, 'Cancer', 'N6'], [33.75, 'Sagittarius', 'N8'], [45, 'Sagittarius', 'E1'],
    [56.25, 'Leo', 'E2'], [78.75, 'Aries', 'E4'], [112.5, 'Pisces', 'E7'], [146.25, 'Capricorn', 'S2'],
    [180, 'Scorpio', 'S5'], [213.75, 'Libra', 'S8'], [225, 'Libra', 'W1'], [247.5, 'Aquarius', 'W3'],
    [292.5, 'Taurus', 'W7'], [315, 'Taurus', 'N1'], [326.25, 'Gemini', 'N2'], [348.75, 'Virgo', 'N4'],
    [360, 'Virgo', 'N5'], [-0.0001, 'Virgo', 'N4'], [719.99, 'Virgo', 'N4'],
  ];
  for (const [deg, sign, pada] of cases) {
    const r = A.lookup(deg);
    assert.equal(r.sign.name, sign, `sign at ${deg}`);
    assert.equal(r.pada.id, pada, `pada at ${deg}`);
  }
});

test('lookup agrees with the owner table for 400 seeded random angles', () => {
  for (let i = 0; i < 400; i++) {
    const d = rnd() * 360;
    const want = bruteSign(d), got = A.signAt(d).name;
    assert.equal(got, want, `angle ${d}`);
    // the pada must sit inside the sign's own padas
    const pada = A.padaAt(d).id;
    assert.ok(OWNER_PADAS[want].includes(pada), `angle ${d} pada ${pada} is in ${want}`);
  }
});

test('describe() gives one plain line with the zone, the padas and the degrees, and no prediction', () => {
  const line = A.describe(A.SIGNS.find(s => s.name === 'Aries'));
  assert.equal(line, 'Aries: zone East/ESE. Padas E4, E5, E6. 78.75 to 112.5 degrees (compass).');
  assert.ok(!/\n/.test(line), 'one line');
  assert.ok(!/predict|health|legal|lucky|cure|fortune/i.test(line), 'no prediction or claim');
});

test('the rotation with the plan’s north offset gives the same direction as the 16-zone layer', () => {
  // E.bearing is the function the 16-zone layer uses; the sign is read from the same bearing.
  for (let i = 0; i < 400; i++) {
    const c = { x: rnd() * 800, y: rnd() * 800 }, q = { x: rnd() * 800, y: rnd() * 800 };
    if (E.dist(c, q) < 1) continue;
    const north = rnd() * 360;
    const raw = (Math.atan2(q.x - c.x, c.y - q.y) * 180 / Math.PI + 360) % 360;   // angle on the drawing, north at the top
    const b = E.bearing(c, q, north);
    assert.equal(A.signAt(b).name, bruteSign((raw + north) % 360), `point ${i}`);
    assert.equal(E.zone(b), E.DIRS[Math.round(b / 22.5) % 16], 'the 16-zone label uses the same bearing');
  }
});

test('the ring draws 12 sign arcs, 32 pada ticks and 12 labels, all at least 12 px at the phone scale', () => {
  // a 360 px phone: the ring is about 330 px across the 2.6 R box. Use R = 100 so the scale is realistic.
  const R = 100, box = A.HALF * 2 * R, pxPerUser = 330 / box;
  const svg = A.ring({ x: 0, y: 0 }, R, pxPerUser);
  assert.equal((svg.match(/data-astro="\d+"/g) || []).length, 12, '12 tap arcs');
  assert.equal((svg.match(/<line /g) || []).length, 32, '32 pada ticks');
  const labels = [...svg.matchAll(/data-astro-label="(\d+)" data-px="(\d+)"/g)];
  assert.equal(labels.length, 12, '12 labels');
  for (const m of labels) assert.ok(+m[2] >= A.LABEL_PX, `label ${m[1]} is ${m[2]} px, below ${A.LABEL_PX}`);
});

test('a crowded sign is shown as its symbol only, and a wide scale shows every name', () => {
  const R = 100;
  const small = A.ring({ x: 0, y: 0 }, R, 330 / (A.HALF * 2 * R));
  const big = A.ring({ x: 0, y: 0 }, R, 800 / (A.HALF * 2 * R));
  const symbolsOnly = s => [...s.matchAll(/data-astro-label="(\d+)" data-px="(\d+)"[^>]*>([^<]*)</g)].filter(m => +m[2] === A.SYMBOL_PX).length;
  assert.ok(symbolsOnly(small) > 0, 'at 360 px some signs are symbols');
  assert.equal(symbolsOnly(big), 0, 'at 800 px every sign has its name');
});
