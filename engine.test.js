// run: node --test engine.test.js
const test = require('node:test'), assert = require('node:assert');
const E = require('./engine.js');
const P = (x, y) => ({ x, y });
const draw = (...pts) => { const p = E.empty(); for (let i = 1; i < pts.length; i++) E.addWall(p, pts[i - 1], pts[i]); return p; };
const square = (x = 0, y = 0, w = 400, h = 300) => draw(P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y));
const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test('a closed rectangle is one room with its centre in the middle', () => {
  const r = E.rooms(square());
  assert.equal(r.length, 1); near(r[0].area, 120000);
  const c = E.gravity(r); near(c.x, 200); near(c.y, 150);
});
test('rough hand lines are straightened and the ends joined', () => {
  const p = draw(P(0, 0), P(401, 8), P(396, 305), P(-4, 297), P(3, 4));
  assert.equal(p.nodes.length, 4); assert.equal(p.walls.length, 4);
  assert.equal(p.nodes[0].y, p.nodes[1].y); assert.equal(E.rooms(p).length, 1);
});
test('an inner wall makes two rooms and splits the walls it touches', () => {
  const p = square(); E.addWall(p, P(250, 2), P(250, 298));
  assert.equal(p.walls.length, 7);
  const r = E.rooms(p); assert.equal(r.length, 2); near(r[0].area + r[1].area, 120000);
  const c = E.gravity(r); near(c.x, 200); near(c.y, 150);
});
test('crossing walls are cut into four rooms', () => {
  const p = square(); E.addWall(p, P(200, 0), P(200, 300)); E.addWall(p, P(0, 150), P(400, 150));
  assert.equal(E.rooms(p).length, 4);
});
test('an L-shaped home has the right area and centre of gravity', () => {
  const p = draw(P(0, 0), P(200, 0), P(200, 200), P(400, 200), P(400, 400), P(0, 400), P(0, 0));
  const r = E.rooms(p); assert.equal(r.length, 1); near(r[0].area, 120000);
  const c = E.gravity(r); near(c.x, 166.67); near(c.y, 233.33);
});
test('an open shape gives no room and no centre', () => {
  const p = draw(P(0, 0), P(400, 0), P(400, 300));
  assert.equal(E.rooms(p).length, 0); assert.equal(E.gravity(E.rooms(p)), null);
});
test('a wall with a free end does not disturb the room', () => {
  const p = square(); E.addWall(p, P(200, 0), P(200, 100));
  const r = E.rooms(p); assert.equal(r.length, 1); near(r[0].area, 120000);
});
test('deleting the wall between two rooms makes them one', () => {
  const p = square(); E.addWall(p, P(250, 0), P(250, 300));
  const mid = p.walls.find(w => E.node(p, w.a).x === 250 && E.node(p, w.b).x === 250);
  E.deleteWall(p, mid.id);
  const r = E.rooms(p); assert.equal(r.length, 1); near(r[0].area, 120000);
});
test('a separate room drawn inside a room is not counted twice', () => {
  const p = square(); for (const [a, b] of [[P(100, 100), P(200, 100)], [P(200, 100), P(200, 200)], [P(200, 200), P(100, 200)], [P(100, 200), P(100, 100)]]) E.addWall(p, a, b);
  const r = E.rooms(p); assert.equal(r.length, 2);
  near(r.reduce((s, f) => s + f.net, 0), 120000); near(E.gravity(r).area, 120000);
});
test('names stay with their room', () => {
  const p = square(); E.addWall(p, P(250, 0), P(250, 300));
  E.setName(p, E.rooms(p)[0], 'Kitchen');
  assert.deepEqual(E.rooms(p).map(f => f.name).sort(), ['', 'Kitchen']);
});
test('a corner dropped on another corner joins them', () => {
  const p = square(); const n = E.addWall(p, P(400, 300), P(520, 300));
  E.moveNode(p, n.id, P(402, 2)); E.mergeNode(p, n.id);
  assert.equal(p.nodes.length, 4);
});
test('a counted-out balcony moves the centre', () => {
  const p = square(); E.addWall(p, P(300, 0), P(300, 300));
  E.setName(p, E.rooms(p).find(f => f.centre.x > 300), 'Balcony');
  const c = E.gravity(E.rooms(p), f => f.name === 'Balcony'); near(c.x, 150);
});
test('the closing wall of a rough rectangle is straight too', () => {
  const p = draw(P(0, 0), P(400, 5), P(396, 305), P(14, 298), P(0, 0));
  for (const w of p.walls) { const a = E.node(p, w.a), b = E.node(p, w.b); assert.ok(a.x === b.x || a.y === b.y, 'slanted wall'); }
});
test('a door stays in place when its wall is cut by a new wall', () => {
  const p = square(); const top = E.nearestWall(p, P(300, 0));
  const door = { wall: top.wall.id, t: top.t };
  E.keepOpenings(p, [door], () => E.addWall(p, P(200, 0), P(200, 300)));
  const q = E.openingPoint(p, door); near(q.x, 300); near(q.y, 0);
});
test('zones and gates follow north', () => {
  const c = P(0, 0);
  assert.equal(E.zone(E.bearing(c, P(0, -10), 0)), 'N');
  assert.equal(E.zone(E.bearing(c, P(0, -10), 90)), 'E');
  assert.equal(E.gate(0), 'N5'); assert.equal(E.gate(315), 'N1'); assert.equal(E.gate(90), 'E5');
});
test('area shares add up to the floor and are even for a square', () => {
  const r = E.rooms(square(0, 0, 400, 400)), c = E.gravity(r), s = E.shares(r, c, 0);
  near(s.reduce((a, b) => a + b), 160000, 1); near(s[0], s[8], 1); near(s[4], s[12], 1);
  const turned = E.shares(r, c, 90); near(turned[4], s[0], 1);
});

test('a courtyard standing inside the house can be left out', () => {
  const E = require('./engine.js'), p = E.empty();
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].forEach((q, i, all) => { const r = all[(i + 1) % 4]; E.addWall(p, { x: q[0], y: q[1] }, { x: r[0], y: r[1] }, 1); });
  box(0, 0, 400, 400); box(200, 100, 100, 100);
  p.names.push({ x: 250, y: 150, name: 'Courtyard' });
  const faces = E.rooms(p), skip = f => f.name === 'Courtyard', assert = require('node:assert');
  assert.strictEqual(Math.round(E.gravity(faces, skip).area), 150000);
  assert.ok(Math.abs(E.gravity(faces, skip).x - (200 * 160000 - 250 * 10000) / 150000) < 1e-6);
  const shares = E.shares(faces, E.gravity(faces, skip), 0, skip);
  assert.strictEqual(Math.round(shares.reduce((a, b) => a + b)), 150000);
  assert.strictEqual(Math.round(E.gravity(faces).area), 160000);
});

test('compass: averages go round the circle', () => {
  const E = require('./engine.js'), assert = require('node:assert');
  assert.ok(Math.abs(((E.meanAngle([359, 1]) + 180) % 360) - 180) < 1e-6);
  const c = E.compass([11, 12, 13], [193, 194, 195]);
  assert.ok(Math.abs(c.a - 12) < 1e-6 && Math.abs(c.b - 194) < 1e-6 && Math.abs(c.facing - 13) < 1e-6 && Math.abs(c.gap - 2) < 1e-6);
  const n = E.compass([358, 0, 2], [178, 180, 182]);
  assert.ok(Math.min(n.facing, 360 - n.facing) < 1e-6 && n.gap < 1e-6);
  assert.strictEqual(E.compass(['', '', ''], [90]).facing, null);
});

/* VDRW 1.3.1 */
test('two places in one space show both names; a place that can be left out keeps the old rule', () => {
  const E2 = require('./engine.js'), p = E2.empty();
  [[0, 0, 300, 0], [300, 0, 300, 200], [300, 200, 0, 200], [0, 200, 0, 0]].forEach(([a, b, c, d]) => E2.addWall(p, { x: a, y: b }, { x: c, y: d }));
  p.names = [{ x: 50, y: 50, name: 'Toilet' }, { x: 200, y: 100, name: 'Living room' }];
  require('node:assert').equal(E2.rooms(p)[0].name, 'Toilet + Living room');
  p.names[1].name = 'Balcony';
  require('node:assert').equal(E2.rooms(p)[0].name, 'Toilet');
});
