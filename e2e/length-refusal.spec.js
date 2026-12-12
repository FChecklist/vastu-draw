// Project VDRW. Version 1.0.6 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "a very large length or size is refused" (the browser part: a real length over 2000 feet).
// How: draw a closed square, open the real-length prompt for one wall (the app's own "ask" state, set the
// same way a tap with the length tool sets it), type 3000 feet, press "Set length".
// Why: the app must refuse it with a message and must not change the scale.
// Test covers the length refusal only. The size part and the other 0.13.1 items are not covered here.
// 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');

test('a real length over 2000 feet is refused and the scale is not changed', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    const s = D.perFt * 10;
    const c = [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }];
    for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
    go(2);
    const w = P().walls[0];
    ask = { len: E.dist(E.node(P(), w.a), E.node(P(), w.b)), wall: w.id };
    draw();
  });
  const before = await page.evaluate(() => D.perFt);
  await expect(page.locator('input#real'), 'real length box is open').toHaveCount(1);
  await page.locator('input#real').fill('3000');
  await page.locator('[data-real]').click();
  await expect(page.locator('#toast'), 'refusal message').toContainText('Type a length from 0.5 to 2000 feet', { timeout: 5000 });
  expect(await page.evaluate(() => D.perFt), 'scale unchanged').toBe(before);
  expect(pageErrors, 'no page errors').toEqual([]);
});
