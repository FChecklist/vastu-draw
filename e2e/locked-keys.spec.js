// Project VDRW. Version 1.0.7 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "the locked Before screen ignores the Delete and arrow keys" (laptop layout).
// How: make a Suggested copy so Before is locked, select an object on step 4, press Delete and an arrow key.
// Why: a locked Before must not change or delete an object by a slip of the keyboard. The app shows a message.
// Covers the locked Before part only. The Compare screen and the other 0.13.1 items are not covered here.
// Checklist 064 (second test below): on an unlocked plan the arrows move, R turns and Ctrl+Z undoes.
// 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');
// 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only): the keys belong to the laptop screen (laptop.js), which is no longer loaded.
// The tests are kept, skipped, for the day the laptop screen comes back.
test.skip(true, 'laptop keys: laptop.js is not loaded since 1.2.1 (owner rule V1, phones only)');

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

test('on an unlocked plan, arrows move the object, R turns it 45 degrees and Ctrl+Z undoes the turn', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    // No Suggested copy here, so nothing is locked: the keys must work.
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
    go(3);
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  // Order matters: Ctrl+Z clears the selection, so the undo is tested last.
  const x0 = await page.evaluate(() => D.items[0].x);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => D.items[0].x), 'ArrowRight moves the object to the right').toBeGreaterThan(x0);
  await page.keyboard.press('r');
  expect(await page.evaluate(() => D.items[0].rot), 'R turns the object 45 degrees').toBe(45);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => D.items[0].rot), 'Ctrl+Z undoes the turn').toBe(0);
  expect(pageErrors, 'no page errors').toEqual([]);
});
