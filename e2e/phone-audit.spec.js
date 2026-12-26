// Project VDRW. Version 1.3.1. Change CHG-VDRW-20261224-002. Date 2026-12-24.
// Purpose: the findings of the phone audit of 1.3.0 stay fixed, at the smallest phone size.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

const onScreen = async (page, selector) => {
  // The app can rebuild the tool bar just as it is measured, and a replaced button has no box (null).
  // Measure again until the button has a box; a button that never shows still fails here.
  let b = null;
  await expect.poll(async () => (b = await page.locator(selector).boundingBox()), { message: selector }).not.toBeNull();
  expect(b.x, selector).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, selector).toBeLessThanOrEqual(360.5);
};

test('the drawing has room, and Wall, Move and Delete are on the screen', async ({ page }) => {
  await loadGolden(page);
  for (const step of [1, 5]) {
    await page.evaluate(n => go(n), step);
    expect((await page.locator('#board').boundingBox()).height, `drawing height on step ${step + 1}`).toBeGreaterThanOrEqual(0.36 * 740);
  }
  await page.evaluate(() => go(1));
  for (const tool of ['wall', 'move', 'erase']) await onScreen(page, `#tools button[data-tool="${tool}"]`);
  await page.locator('#tools button[data-edit]').tap();
  for (const s of ['[data-etool="move"]', '[data-etool="wall"]', '[data-edel]']) await onScreen(page, '#tools button' + s);
});

test('the on-screen chakra leaves out gate codes, and keeps room names and door and object labels, upright', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(5));
  await expect(page.locator('#board text[data-gate]')).toHaveCount(32);
  await expect(page.locator('#board text[data-gate]').first()).toBeHidden();
  const words = page.locator('#board [data-layer="plan"] text');
  for (const w of [/^R1/, /^R2/, /^D1 main$/, /^O1$/, /^O2$/]) await expect(words.filter({ hasText: w })).toBeVisible();
  const boxes = await words.evaluateAll(list => list.map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, top: r.top, b: r.bottom }; }));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
    const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.top, b.top);
    expect(x > 3 && y > 3, `${a.t} lies on ${b.t}`).toBe(false);
  }
});

test('the room in the middle keeps its name on the Entrances and Report steps', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => {
    change(() => {
      [[0, 0, 400, 0], [400, 0, 400, 400], [400, 400, 0, 400], [0, 400, 0, 0]].forEach(([a, b, c, d]) => addWall({ x: a, y: b }, { x: c, y: d }));
      E.setName(P(), rooms()[0], 'Living room');
    });
  });
  for (const step of [6, 9]) {
    await page.evaluate(n => go(n), step);
    await expect(page.locator('#board text', { hasText: 'R1 Living room' }), `step ${step + 1}`).toBeVisible();
  }
});

test('the real length box opens the number keyboard', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { go(2); ask = { len: 303, wall: P().walls[0].id }; draw(); });
  await expect(page.locator('#real')).toHaveAttribute('inputmode', 'decimal');
  const before = await page.evaluate(() => D.perFt);
  await page.locator('#side button[data-real]').tap();
  expect(await page.evaluate(() => D.perFt), 'an untouched box changes no size').toBeCloseTo(before, 9);
});
