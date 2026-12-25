/* Wall and outline finding on small pictures made here (no drawing files). */
const test = require("node:test"), assert = require("node:assert");
const W = require("./walls.js");

function picture(w, h, paint) {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(230);
  const box = (x0, y0, x1, y1, c = [20, 20, 20]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set([...c, 255], 4 * (y * w + x));
  };
  paint(box);
  return rgba;
}
/* two rooms side by side, walls 6 px thick */
const rooms = box => {
  box(100, 100, 700, 106); box(100, 494, 700, 500); box(100, 100, 106, 500); box(694, 100, 700, 500); box(397, 100, 403, 500);
};
const level = l => Math.abs(l.y2 - l.y1) < Math.abs(l.x2 - l.x1);

test("finds the five walls of two rooms and closes the outline round them", () => {
  const got = W.detect(picture(800, 600, rooms), 800, 600);
  assert.equal(got.walls.filter(level).length, 2);
  assert.equal(got.walls.filter(l => !level(l)).length, 3);
  const xs = got.outline.map(p => p.x), ys = got.outline.map(p => p.y);
  assert.ok(Math.abs(Math.min(...xs) - 100) < 20 && Math.abs(Math.max(...xs) - 700) < 20);
  assert.ok(Math.abs(Math.min(...ys) - 100) < 20 && Math.abs(Math.max(...ys) - 500) < 20);
});

test("faint graph paper lines and a coloured wheel are not walls", () => {
  const got = W.detect(picture(800, 600, box => {
    for (let x = 0; x < 800; x += 16) box(x, 0, x + 1, 600, [205, 215, 212]);
    for (let y = 0; y < 600; y += 16) box(0, y, 800, y + 1, [205, 215, 212]);
    box(0, 300, 800, 304, [30, 170, 60]);
    rooms(box);
  }), 800, 600);
  assert.equal(got.walls.length, 5);
});

test("an empty page gives no walls and no outline", () => {
  const got = W.detect(picture(400, 300, () => {}), 400, 300);
  assert.deepEqual([got.walls, got.outline], [[], []]);
});
