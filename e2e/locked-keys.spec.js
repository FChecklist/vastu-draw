// Project VDRW. Version 1.0.6 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "the locked Before screen ignores the Delete and arrow keys" (laptop layout).
// How: make a Suggested copy so Before is locked, select an object on step 4, press Delete and an arrow key.
// Why: a locked Before must not change or delete an object by a slip of the keyboard. The app shows a message.
// Covers the locked Before part only. The Compare screen and the other 0.13.1 items are not covered here.
// 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');

test('on a locked Before plan, Delete and arrow keys do not change the object', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    // A Suggested copy exists, so the Before stage is locked (locked() in app.js).
    D.stage = 'before';
    D.other = { suggested: { items: [], marks: {} } };
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
    go(3);
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  const before = await page.evaluate(() => JSON.stringify({ n: D.items.length, x: D.items[0].x, y: D.items[0].y }));
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Delete');
  await expect(page.locator('#toast'), 'locked message').toContainText('Before is protected', { timeout: 5000 });
  await page.keyboard.press('ArrowLeft');
  const after = await page.evaluate(() => JSON.stringify({ n: D.items.length, x: D.items[0].x, y: D.items[0].y }));
  expect(after, 'object not deleted or moved').toBe(before);
  expect(pageErrors, 'no page errors').toEqual([]);
});
