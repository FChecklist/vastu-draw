// Project VDRW. Version 1.0.6 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "a very large length or size is refused" (the object size part, in the browser).
// How: place one object, select it on step 4 ("Place & edit", go(3)), type 300 into its Length box, leave the box.
// Why: an object size over 200 feet must show the message and must not be saved.
// Covers the object size refusal only. 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');

test('an object length over 200 feet is refused and the size is not saved', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 0, y: 0, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
    go(3);
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  const before = await page.evaluate(() => D.items[0].l);
  const length = page.locator('input[data-item="l"]');
  await expect(length, 'length box of the selected object').toHaveCount(1);
  await length.fill('300');
  await length.press('Tab');
  await expect(page.locator('#toast'), 'size message').toContainText('Sizes must be more than 0 and up to 200 feet', { timeout: 5000 });
  expect(await page.evaluate(() => D.items[0].l), 'length not saved').toBe(before);
  expect(pageErrors, 'no page errors').toEqual([]);
});
