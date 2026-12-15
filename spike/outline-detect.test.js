/* SPIKE test (runs in CI with `node --test`). Project VDRW, spike/outline-from-image-2026-12-15.
   Uses a picture drawn in code (no sample plans are stored in the repository): a square flat with thick grey walls,
   one inner wall with a door gap, a furniture block, a thin diagonal "compass" line and a coloured rug. */
const test = require("node:test"), assert = require("node:assert");
const { detect } = require("./outline-detect.js"), { score } = require("./score.js");

function paint(w, h, draw) {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = 4 * (y * w + x); px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; } };
  draw(rect, px); return px;
}
const W = 500, H = 400, WALL = [96, 96, 96];
const img = paint(W, H, rect => {
  rect(60, 60, 440, 340, [240, 232, 210]);                 // floor
  rect(150, 150, 260, 230, [200, 90, 60]);                 // coloured rug: must be ignored
  rect(60, 60, 440, 72, WALL); rect(60, 328, 440, 340, WALL); rect(60, 60, 72, 340, WALL); rect(428, 60, 440, 340, WALL); // outer walls
  rect(250, 72, 262, 150, WALL); rect(250, 195, 262, 328, WALL); // inner wall with a 45 px door gap
  rect(300, 200, 340, 214, [40, 40, 40]);                  // small dark furniture block, loose
});
// a thin diagonal line (2 px) drawn after, so the test also covers "thin overlay lines are ignored"
for (let i = 0; i < 300; i++) for (let d = 0; d < 2; d++) { const x = 70 + i, y = 80 + Math.round(i * 0.6) + d, k = 4 * (y * W + x); img[k] = img[k + 1] = img[k + 2] = 0; }

test("finds the outer walls and the inner wall, squared, in picture pixels", () => {
  const r = detect(img, W, H);
  const truth = { walls: [
    { x1: 66, y1: 66, x2: 434, y2: 66 }, { x1: 66, y1: 334, x2: 434, y2: 334 }, { x1: 66, y1: 66, x2: 66, y2: 334 }, { x1: 434, y1: 66, x2: 434, y2: 334 }, { x1: 256, y1: 66, x2: 256, y2: 334 }
  ], openings: [{ x1: 256, y1: 150, x2: 256, y2: 195, kind: "door" }] };
  const s = score(truth, r, 8);
  assert.ok(s.recall > 0.9, "recall " + s.recall);
  assert.ok(s.precision > 0.9, "precision " + s.precision);
  assert.ok(r.walls.every(w => w.x1 === w.x2 || w.y1 === w.y2), "every wall is horizontal or vertical");
});
test("the door gap in the inner wall is reported as an opening", () => {
  const r = detect(img, W, H);
  assert.ok(r.openings.some(o => o.o === "v" && Math.abs(o.x1 - 256) < 8 && o.y1 < 160 && o.y2 > 185), JSON.stringify(r.openings));
});
test("a loose furniture block and a thin line add no wall", () => {
  const r = detect(img, W, H);
  assert.ok(!r.walls.some(w => w.y1 > 180 && w.y1 < 230 && w.x1 > 280 && w.x2 < 360), "furniture block taken as wall");
  assert.ok(r.walls.length <= 8, "too many walls: " + r.walls.length);
});
test("runs on plain pixel arrays: no network, no browser object", () => {
  const src = require("node:fs").readFileSync(require.resolve("./outline-detect.js"), "utf8");
  assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|import\(/.test(src), "the detector must not call out");
  assert.ok(detect(img, W, H).ms >= 0);
});
