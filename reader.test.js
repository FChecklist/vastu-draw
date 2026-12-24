const test = require("node:test"), assert = require("node:assert");
const R = require("./reader.js");
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} != ${b}`);

test("sizes survive misread inch marks", () => {
  for (const t of [`15'-2"X22'-5"`, `15'-2^x22'-5"`, `15°'-2*X22'-5*`, `15'-2x×22'-5°`]) {
    const s = R.parseSize(t);
    assert.ok(s, t); near(s.a, 15 + 2 / 12); near(s.b, 22 + 5 / 12);
  }
  near(R.parseSize("4.60 X 3.00").a, 15.09);
});
test("half-read or impossible sizes are left out", () => {
  for (const t of [`8'-8X5'-`, `15'-14"X22'-5"`, "UNIT - 21", "LOT NO. 3", "2839 sq.ft"]) assert.strictEqual(R.parseSize(t), null, t);
});
test("typed lengths", () => {
  near(R.parseLength("15'2"), 15 + 2 / 12); near(R.parseLength(`22' 5"`), 22 + 5 / 12); near(R.parseLength("12.5"), 12.5);
  assert.strictEqual(R.parseLength("abc"), null);
});
test("room names with the spellings found on plans", () => {
  assert.strictEqual(R.roomName("DINNING RM."), "Dining room");
  assert.strictEqual(R.roomName("BED ROOM"), "Bedroom");
  assert.strictEqual(R.roomName("DRAWING RM."), "Drawing room");
  assert.strictEqual(R.roomName("TERRACE"), "Terrace");
  assert.strictEqual(R.roomName("OPTIONAL BUT DISABLE FROM THE"), null);
});
test("a double line is a wall and the size is found from a drawn room", () => {
  const w = 600, h = 500, ink = new Uint8Array(w * h);
  const rect = (x0, y0, x1, y1) => { for (let x = x0; x <= x1; x++) { ink[y0 * w + x] = 1; ink[y1 * w + x] = 1; } for (let y = y0; y <= y1; y++) { ink[y * w + x0] = 1; ink[y * w + x1] = 1; } };
  rect(100, 100, 300, 250); rect(92, 92, 308, 258); rect(350, 100, 470, 220);
  const lines = R.findLines(ink, w, h, 30);
  assert.ok(R.findWalls(lines, 20).length >= 4);
  const s = R.findScale([{ x: 200, y: 170, a: 10, b: 7.5 }, { x: 410, y: 160, a: 6, b: 6 }], lines);
  assert.ok(Math.abs(s.perFt - 20) < 1, String(s.perFt));
});
test("CAD file: lines, closed polyline, text and units", () => {
  const dxf = [0,"SECTION",2,"HEADER",9,"$INSUNITS",70,2,0,"ENDSEC",0,"SECTION",2,"ENTITIES",
    0,"LINE",10,0,20,0,11,10,21,0, 0,"LWPOLYLINE",70,1,10,0,20,0,10,10,20,0,10,10,20,8, 0,"TEXT",10,5,20,4,40,1,1,"KITCHEN",0,"ENDSEC",0,"EOF"].join("\n");
  const d = R.readDxf(dxf);
  assert.strictEqual(d.segs.length, 4); assert.strictEqual(d.texts[0].text, "KITCHEN"); assert.strictEqual(d.feetPerUnit, 1);
});

test("sizes without inches and in millimetres", () => {
  assert.strictEqual(R.parseSize("12' x 14'").b, 14);
  assert.strictEqual(R.parseSize("12'x14'-6\"").b, 14.5);
  assert.ok(Math.abs(R.parseSize("3048 x 4572").a - 10) < 0.01);
  assert.strictEqual(R.parseSize("1906 x 12"), null);
});

test("room names found in houses and factories", () => {
  const want = { "WALK-IN CLOSET": "Store room", FOYER: "Entrance", "COVERED BACK PATIO": "Verandah", "GREAT ROOM": "Living room", LAUNDRY: "Utility", "Entrance Lobby": "Entrance", "OFFICE": "Office", "WORKSHOP": "Work area", "Dinette": "Dining room" };
  for (const [text, name] of Object.entries(want)) assert.strictEqual(R.roomName(text), name, text);
});

test("CAD blocks, arcs, special characters and print layout", () => {
  const dxf = rows => rows.join("\n");
  const d = R.readDxf(dxf([0, "SECTION", 2, "BLOCKS", 0, "BLOCK", 2, "DOOR", 10, 0, 20, 0, 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 0, 0, "ENDBLK", 0, "ENDSEC",
    0, "SECTION", 2, "ENTITIES", 0, "INSERT", 2, "DOOR", 10, 5, 20, 5, 41, 2, 42, 2, 50, 90,
    0, "ARC", 10, 0, 20, 0, 40, 1, 50, 0, 51, 90, 0, "LINE", 67, 1, 10, 0, 20, 0, 11, 99, 21, 99,
    0, "TEXT", 10, 0, 20, 0, 40, 1, 1, "10'-0\" " + String.fromCharCode(92) + "U+00D7 12'-0\"", 0, "ENDSEC", 0, "EOF"]));
  const block = d.segs[0];
  assert.ok(Math.abs(block.x1 - 5) < 1e-9 && Math.abs(block.x2 - 5) < 1e-9 && Math.abs(block.y2 - 7) < 1e-9, "block moved, scaled, turned");
  assert.strictEqual(d.segs.length, 7, "1 block line and 6 arc pieces, nothing from the print layout");
  assert.strictEqual(d.texts[0].text, "10'-0\" × 12'-0\"");
});

test("slanted CAD lines become walls, after turning and cropping", () => {
  const segs = [[-100, -50, 100, 50], [-100, 0, 100, 0], [0, 0, 3, 3]];
  const box = { x: 0, y: 0, w: 400, h: 200 };
  assert.deepStrictEqual(R.slantWalls(segs, 0, 400, 200, box, 2, 20), [{ x1: 200, y1: 100, x2: 600, y2: 300 }]);
  const turned = R.slantWalls(segs, 1, 200, 400, { x: 0, y: 0, w: 200, h: 400 }, 1, 20);
  assert.deepStrictEqual(turned, [{ x1: 150, y1: 100, x2: 50, y2: 300 }]);
  assert.strictEqual(R.slantWalls(segs, 0, 400, 200, { x: 150, y: 80, w: 100, h: 40 }, 1, 20).length, 0);
});

/* VDRW 1.3.0: four-corner straighten */
test("straighten: the four corners map to the four corners of the flat page", () => {
  const q = [{ x: 10, y: 20 }, { x: 110, y: 5 }, { x: 130, y: 90 }, { x: 2, y: 80 }], map = R.quadMap(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
    assert.ok(Math.abs(map(u, v).x - q[i].x) < 1e-6 && Math.abs(map(u, v).y - q[i].y) < 1e-6, "corner " + i);
  });
});
test("straighten: crossed dots are refused, size is the longer sides, an upright box copies its pixels", () => {
  const box = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];
  assert.equal(R.goodQuad(box), true);
  assert.equal(R.goodQuad([box[0], box[2], box[1], box[3]]), false);
  assert.deepEqual(R.flatSize([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 120, y: 50 }, { x: 0, y: 50 }], 60), { w: 60, h: 27 });
  const src = Uint8Array.from({ length: 16 }, (_, i) => i), out = new Uint8Array(16);
  R.warp(src, 2, 2, box, out, 2, 2);
  assert.deepEqual([...out], [...src]);
});

/* VDRW 1.3.1: five made-up plans from the audits of PR 63. The expected counts are what 1.3.0 (main) finds; wall finding is unchanged. */
const found = (boxes, paper = 255, inkShade = 0) => {
  const w = 1600, h = 1100, px = new Uint8Array(w * h * 4).fill(paper);
  for (let i = 3; i < px.length; i += 4) px[i] = 255;
  for (const [x, y, bw, bh] of boxes) for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) px.fill(inkShade, 4 * (j * w + i), 4 * (j * w + i) + 3);
  const lines = R.findLines(R.clean(px, w, h).ink, w, h, Math.round(w / 90));
  return R.findWalls(R.dropFrame(lines, w, h), w / 70).length;
};
const PLANS = {
  "a wall with a door gap": [[[300, 250, 900, 8], [300, 842, 350, 8], [730, 842, 470, 8], [300, 250, 8, 600], [1192, 250, 8, 600], [750, 250, 8, 600]]],
  "an L shape": [[[300, 250, 8, 600], [300, 842, 900, 8]]],
  "a room open at the front": [[[300, 250, 900, 8], [300, 250, 8, 600], [1192, 250, 8, 600]]],
  "small equal rooms": [[[300, 300, 608, 8], [300, 500, 608, 8], ...[0, 1, 2, 3, 4, 5].map(i => [300 + i * 120, 300, 8, 208])]],
  "faint lines on off-white paper": [[[300, 250, 900, 8], [300, 842, 900, 8], [300, 250, 8, 600], [1192, 250, 8, 600]], 220, 160],
};
const COUNTS = { "a wall with a door gap": 5, "an L shape": 2, "a room open at the front": 3, "small equal rooms": 8, "faint lines on off-white paper": 4 };
for (const [name, plan] of Object.entries(PLANS)) test("walls as in 1.3.0: " + name, () => assert.equal(found(...plan), COUNTS[name]));
test("a size read from a plan is written so a number keypad can edit it, and reads back", () => {
  for (const v of [15 + 2 / 12, 22 + 5 / 12, 9.84]) {
    assert.match(R.decimalFeet(v), /^\d+(\.\d{1,2})?$/);
    assert.ok(Math.abs(R.parseLength(R.decimalFeet(v)) - v) <= 0.005);
  }
});
