// Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
// Purpose: the photo check (quality.js) passes a clear picture and names what is wrong with a blurred, dark or tilted one.
// The pictures are made here: a simple made-up plan of black lines on white paper.
const test = require('node:test'), assert = require('node:assert');
const Quality = require('./quality.js');

const W = 600, H = 480;
function picture({ blur = 0, level = 1, turn = 0 } = {}) {
  let g = new Float32Array(W * H);
  const cos = Math.cos(turn * Math.PI / 180), sin = Math.sin(turn * Math.PI / 180);
  const walls = [[100, 100, 400, 5], [100, 380, 400, 5], [100, 100, 5, 285], [495, 100, 5, 285], [300, 100, 5, 285], [100, 240, 200, 5]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x - W / 2) * cos + (y - H / 2) * sin + W / 2, v = -(x - W / 2) * sin + (y - H / 2) * cos + H / 2;
    g[y * W + x] = walls.some(([a, b, c, d]) => u >= a && u < a + c && v >= b && v < b + d) ? 20 : 240;
  }
  /* blur: the average of a square around each dot, done three times */
  for (let pass = 0; pass < (blur ? 3 : 0); pass++) for (const step of [1, W]) {
    const out = new Float32Array(g.length);
    for (let i = 0; i < g.length; i++) { let s = 0; for (let k = -blur; k <= blur; k++) { const j = i + k * step; s += j >= 0 && j < g.length ? g[j] : 240; } out[i] = s / (2 * blur + 1); }
    g = out;
  }
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < g.length; i++) rgba.fill(g[i] * level, 4 * i, 4 * i + 3);
  return rgba;
}
const problems = o => Quality.check(picture(o), W, H).problems;

test('a clear, level drawing raises nothing', () => assert.deepEqual(problems(), []));
test('a slightly turned drawing raises nothing', () => assert.deepEqual(problems({ turn: 5 }), []));
test('a blurred drawing is called blurry', () => assert.deepEqual(problems({ blur: 5 }), ['blurry']));
test('a very dark drawing is called dark', () => assert.deepEqual(problems({ level: 0.3 }), ['dark']));
test('a strongly tilted drawing is called tilted', () => assert.deepEqual(problems({ turn: 25 }), ['tilted']));
/* thin single-dot lines in black or light grey on white are a clean drawing */
for (const ink of [0, 119, 170]) test(`a clean thin-line drawing (ink ${ink}) raises nothing`, () => {
  const rgba = new Uint8ClampedArray(W * H * 4).fill(255);
  for (const [a, b, c, d] of [[100, 100, 400, 1], [100, 380, 400, 1], [100, 100, 1, 280], [499, 100, 1, 281]])
    for (let y = b; y < b + d; y++) for (let x = a; x < a + c; x++) rgba.fill(ink, 4 * (y * W + x), 4 * (y * W + x) + 3);
  assert.deepEqual(Quality.check(rgba, W, H).problems, []);
});
test('a picture too small to judge raises nothing', () => assert.deepEqual(Quality.check(new Uint8ClampedArray(4), 1, 1).problems, []));
