// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14. Run: node --test edit.test.js
// Purpose: the new drawing helpers behind "Edit plan" (engine.js: moveWall, slideOpening, centreMoved, cross), and proof that a
// plan saved by 1.0.8 still gives the same centre and zone shares (numbers recorded from the unchanged 1.0.8 app).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('./engine.js');
const P = (x, y) => ({ x, y });
const square = () => { const p = E.empty(); [P(0, 0), P(400, 0), P(400, 300), P(0, 300), P(0, 0)].forEach((q, i, a) => i && E.addWall(p, a[i - 1], q)); return p; };

test('moveWall: a level wall slides only up or down; both corners go together', () => {
  const p = square(), w = p.walls[0], a = E.node(p, w.a), b = E.node(p, w.b);
  const start = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
  E.moveWall(p, w.id, start, 50, 20);
  assert.equal(a.x, start.a.x); assert.equal(b.x, start.b.x); /* no sideways drift along itself */
  assert.equal(a.y, start.a.y + 20); assert.equal(b.y, start.b.y + 20);
  E.moveWall(p, w.id, start, 0, 0); /* absolute from the start: a long drag never drifts */
  assert.equal(a.y, start.a.y);
});
test('moveWall: a slanted wall moves freely', () => {
  const p = E.empty(); E.addWall(p, P(0, 0), P(100, 100), 1);
  const w = p.walls[0], a = E.node(p, w.a), b = E.node(p, w.b), start = { a: { ...a }, b: { ...b } };
  E.moveWall(p, w.id, start, 10, -5);
  assert.deepEqual([a.x, a.y, b.x, b.y], [10, -5, 110, 95]);
});
test('slideOpening: stays on its wall, clamps to 2%..98%, settles on the middle, jumps only to a clearly nearer wall', () => {
  const p = square(), w = p.walls[0], o = { wall: w.id, t: 0.3 };
  assert.ok(E.slideOpening(p, o, P(100, 5), 10)); assert.equal(o.wall, w.id); assert.ok(Math.abs(o.t - 0.25) < 1e-9);
  E.slideOpening(p, o, P(900, 0), 10); assert.equal(o.t, 0.98);
  E.slideOpening(p, o, P(-500, 0), 10); assert.equal(o.t, 0.02);
  E.slideOpening(p, o, P(205, 3), 10); assert.equal(o.t, 0.5);
  /* near the right wall (x = 400) but far from the top wall's middle: it moves to the right wall */
  const wall0 = o.wall; E.slideOpening(p, o, P(395, 150), 10); assert.notEqual(o.wall, wall0);
  /* a point far from every other wall keeps the current wall */
  const o2 = { wall: w.id, t: 0.5 }; E.slideOpening(p, o2, P(200, 150), 10); assert.equal(o2.wall, w.id);
});
test('slideOpening: no walls, nothing to slide on', () => { assert.equal(E.slideOpening(E.empty(), { wall: 1, t: .5 }, P(0, 0)), false); });
test('centreMoved: same centre or no rooms is not a move; a real shift or a lost centre is', () => {
  assert.equal(E.centreMoved(null, null), false);
  assert.equal(E.centreMoved({ x: 1, y: 1 }, { x: 1, y: 1 }), false);
  assert.equal(E.centreMoved({ x: 1, y: 1 }, { x: 1.01, y: 1 }), false);
  assert.equal(E.centreMoved({ x: 1, y: 1 }, { x: 5, y: 1 }), true);
  assert.equal(E.centreMoved({ x: 1, y: 1 }, null), true);
  assert.equal(E.centreMoved(null, { x: 1, y: 1 }), true);
});
test('centreMoved with real rooms: renaming leaves the centre; moving a wall moves it', () => {
  const p = square(), before = E.gravity(E.rooms(p));
  E.setName(p, E.rooms(p)[0], 'Study');
  assert.equal(E.centreMoved(before, E.gravity(E.rooms(p))), false);
  const w = p.walls[0], a = E.node(p, w.a), b = E.node(p, w.b);
  E.moveWall(p, w.id, { a: { ...a }, b: { ...b } }, 0, 100);
  assert.equal(E.centreMoved(before, E.gravity(E.rooms(p))), true);
});
test('cross is exported: two walls that cross, and two that only meet', () => {
  assert.ok(E.cross(P(0, 0), P(10, 10), P(0, 10), P(10, 0)));
  assert.equal(E.cross(P(0, 0), P(10, 0), P(10, 0), P(10, 10)), null);
});
test('a plan saved by 1.0.8: same centre and zone shares as recorded from 1.0.8', () => {
  const dir = path.join(__dirname, 'e2e', 'fixtures');
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'golden-plan.draw'), 'utf8')).drawing, g = JSON.parse(fs.readFileSync(path.join(dir, 'golden-1.0.8.json'), 'utf8'));
  const skip = f => !!d.leaveOut[f.name], r = E.rooms(d.plan), c = E.gravity(r, skip);
  assert.deepEqual(c, g.c);
  assert.deepEqual(E.shares(r, c, d.north, skip), g.a);
});

test('moveWall: an upright wall moves only left or right', () => {
  const p = square(), w = p.walls[1], a = E.node(p, w.a), b = E.node(p, w.b), start = { a: { ...a }, b: { ...b } };
  assert.equal(a.x, b.x);
  E.moveWall(p, w.id, start, 30, 40);
  assert.equal(a.y, start.a.y); assert.equal(b.y, start.b.y); assert.equal(a.x, start.a.x + 30);
});
test('slideOpening: jumps to another wall only when clearly nearer than the wall it is on', () => {
  const p = square(), top = p.walls[0], o = { wall: top.id, t: 0.9 };
  /* the point (395, 6) is 6 from the top wall and 5 from the right wall: nearer, but not clearly (margin is tol/2 = 5) */
  E.slideOpening(p, o, P(395, 6), 10); assert.equal(o.wall, top.id);
  /* (399, 40) is 40 from the top wall and 1 from the right wall, within 2 x tol: it moves */
  E.slideOpening(p, o, P(399, 15), 10); assert.equal(o.wall, p.walls[1].id); /* exactly the right wall */
});

test('slideOpening: the 2 x tol reach is pinned (15 away jumps, 25 away does not; a 0.5 x tol cap or no cap would fail)', () => {
  const p = square(), top = p.walls[0], right = p.walls[1];
  const a = { wall: top.id, t: 0.9 }; E.slideOpening(p, a, P(385, 150), 10); assert.equal(a.wall, right.id);
  const b = { wall: top.id, t: 0.9 }; E.slideOpening(p, b, P(375, 150), 10); assert.equal(b.wall, top.id);
});
test('mergeNode with apart: a short wall is not deleted by joining its own two ends', () => {
  const p = E.empty(); const a = { id: 1, x: 0, y: 0 }, b = { id: 2, x: 4, y: 0 }; p.nodes.push(a, b); p.walls.push({ id: 3, a: 1, b: 2 }); p.next = 4;
  E.mergeNode(p, 1, 16, [2]); assert.equal(p.walls.length, 1);
  const q = E.empty(); q.nodes.push({ id: 1, x: 0, y: 0 }, { id: 2, x: 4, y: 0 }); q.walls.push({ id: 3, a: 1, b: 2 });
  E.mergeNode(q, 1, 16); assert.equal(q.walls.length, 0); /* the old behaviour, kept for a corner dragged on its neighbour */
});

test('parity with 1.0.8: L-shape, doors on several walls, two floors, 20 rooms give the same rooms, centre, shares and door gates', () => {
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'parity-1.0.8.json'), 'utf8'));
  for (const [k, v] of Object.entries(fx.plans)) {
    const g = fx.golden[k], r = E.rooms(v.plan), c = E.gravity(r, () => false);
    assert.equal(r.length, g.rooms, k); assert.deepEqual(c, g.c, k); assert.deepEqual(E.shares(r, c, v.north, () => false), g.shares, k);
    (v.doors || []).forEach((d, i) => {
      const w = v.plan.walls.find(x => x.id === d.wall), a = E.node(v.plan, w.a), b = E.node(v.plan, w.b), q = { x: a.x + (b.x - a.x) * d.t, y: a.y + (b.y - a.y) * d.t }, br = E.bearing(c, q, v.north);
      assert.deepEqual({ gate: E.gate(br), zone: E.zone(br) }, g.doors[i], k + ' door ' + i);
    });
  }
});
