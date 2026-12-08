const test = require("node:test"), assert = require("node:assert");
const { merge } = require("./merge.js");
const base = { items: [{ id: 1, no: 1, x: 0, colour: "red" }], marks: {}, north: 0, walls: [{ id: 5 }] };
const copy = () => JSON.parse(JSON.stringify(base));

test("changes to different things are both kept", () => {
  const a = copy(), b = copy();
  a.items[0].x = 10; a.marks.w1 = { note: "damp" };
  b.items[0].colour = "blue"; b.north = 13; b.marks.w2 = { note: "crack" };
  const m = merge(base, a, b);
  assert.deepStrictEqual(m.items, [{ id: 1, no: 1, x: 10, colour: "blue" }]);
  assert.deepStrictEqual(Object.keys(m.marks).sort(), ["w1", "w2"]);
  assert.strictEqual(m.north, 13);
});
test("two objects added at the same moment both stay", () => {
  const a = copy(), b = copy();
  a.items.push({ id: 6, no: 2, name: "Bed" }); b.items.push({ id: 6, no: 2, name: "Sofa" });
  const m = merge(base, a, b);
  assert.deepStrictEqual(m.items.map(i => [i.name, i.id, i.no]).slice(1), [["Sofa", 6, 2], ["Bed", 7, 3]]);
});
test("a delete is kept, and the same value changed twice takes the other device", () => {
  const a = copy(), b = copy();
  a.items = []; a.north = 5; b.north = 9;
  const m = merge(base, a, b);
  assert.deepStrictEqual(m.items, []);
  assert.strictEqual(m.north, 9);
});
test("the next new number is free after a clash", () => {
  const start = { plan: { next: 6 }, items: [], openings: [], nextNo: { o: 1, d: 1, w: 1 } };
  const one = name => ({ ...start, plan: { next: 7 }, items: [{ id: 6, no: 1, name }], nextNo: { o: 2, d: 1, w: 1 } });
  const m = merge(start, one("Chair"), one("Sofa"));
  assert.deepStrictEqual(m.items.map(i => i.id), [6, 7]);
  assert.strictEqual(m.plan.next, 8);
  assert.strictEqual(m.nextNo.o, 3);
});
