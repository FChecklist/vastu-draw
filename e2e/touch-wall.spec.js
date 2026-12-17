// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: on a phone, a finger drag with the Wall tool must NOT draw a wall (owner issue: accidental walls). It pans the
// view instead. Tap, tap still draws a wall. A mouse still draws by dragging, and only after it moved more than 8 pixels.
// Also: finger drag moves a wall and a door in Edit plan (phone size 360 by 800, touch on).
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');
test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

test('a finger drag with the Wall tool adds no wall and pans; tap, tap adds one', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(1)); // step 2, tool "wall"
  expect(await page.evaluate(() => tool)).toBe('wall');
  const box = await page.locator('#board').boundingBox();
  const a = { x: box.x + box.width * .3, y: box.y + box.height * .4 }, b = { x: box.x + box.width * .7, y: box.y + box.height * .4 };
  const view0 = await page.evaluate(() => ({ ...view }));
  await pointerDrag(page, 'touch', a, b);
  expect(await page.evaluate(() => P().walls.length), 'finger drag adds no wall').toBe(0);
  expect(await page.evaluate(() => start), 'and sets no start ring').toBeNull();
  const view1 = await page.evaluate(() => ({ ...view }));
  expect(view1.x, 'the view panned instead').not.toBe(view0.x);
  // real finger taps (touch events), two of them
  await page.touchscreen.tap(a.x, a.y);
  await page.touchscreen.tap(b.x, b.y);
  expect(await page.evaluate(() => P().walls.length), 'tap, tap adds one wall').toBe(1);
});

test('a mouse still draws a wall by dragging, but a 5 pixel wiggle is not a wall', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(1));
  const box = await page.locator('#board').boundingBox();
  const a = { x: box.x + box.width * .3, y: box.y + box.height * .4 }, b = { x: box.x + box.width * .7, y: box.y + box.height * .4 };
  await pointerDrag(page, 'mouse', a, { x: a.x + 5, y: a.y });
  expect(await page.evaluate(() => P().walls.length), 'under 8 px is a tap, not a wall').toBe(0);
  await page.evaluate(() => { start = null; });
  await pointerDrag(page, 'mouse', a, b);
  expect(await page.evaluate(() => P().walls.length), 'mouse drag draws a wall').toBe(1);
});

test('Edit plan Wall tool is tap, tap on a finger too', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(3));
  await page.locator('#tools button[data-edit]').tap();
  await page.locator('#tools button[data-etool="wall"]').tap();
  const box = await page.locator('#board').boundingBox();
  const a = { x: box.x + box.width * .3, y: box.y + box.height * .3 }, b = { x: box.x + box.width * .7, y: box.y + box.height * .3 };
  await pointerDrag(page, 'touch', a, b);
  expect(await page.evaluate(() => P().walls.length)).toBe(0);
  await page.touchscreen.tap(a.x, a.y); await page.touchscreen.tap(b.x, b.y);
  expect(await page.evaluate(() => P().walls.length)).toBe(1);
});

test('a finger drag moves a door along its wall and a wall sideways in Edit plan', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(2));
  await page.locator('#tools button[data-edit]').tap();
  const door = await page.evaluate(() => { const o = D.openings.find(x => x.type === 'door'); return { id: o.id, t: o.t, q: E.openingPoint(P(), o) }; });
  const from = await screenOf(page, door.q);
  await pointerDrag(page, 'touch', from, { x: from.x + 25, y: from.y });
  expect(await page.evaluate(id => D.openings.find(o => o.id === id).t, door.id)).not.toBe(door.t);
  const w = await page.evaluate(() => { const w = P().walls.find(x => !D.openings.some(o => o.wall === x.id) && E.node(P(), x.a).y === E.node(P(), x.b).y), a = E.node(P(), w.a), b = E.node(P(), w.b); return { id: w.id, ay: a.y, mid: { x: (a.x + b.x) / 2, y: a.y } }; });
  const f2 = await screenOf(page, w.mid);
  await pointerDrag(page, 'touch', f2, { x: f2.x, y: f2.y + 30 });
  expect(await page.evaluate(id => E.node(P(), P().walls.find(x => x.id === id).a).y, w.id)).toBeGreaterThan(w.ay + 3);
});
