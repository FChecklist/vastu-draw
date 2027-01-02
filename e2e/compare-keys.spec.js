// Project VDRW. Version 1.0.7 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "the Compare screen ignores the Delete and arrow keys" (laptop layout).
// How: a control first (Delete removes a selected object when Compare is closed), then the same key with the
// Compare screen open must not delete anything.
// Covers the Compare part only. The whole-building view and the other 0.13.1 items are not covered here.
// Checklist 065 (second test below): Delete is also ignored while the Sync box is open.
// 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');
// 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only): the keys belong to the laptop screen (laptop.js), which is no longer loaded.
// The tests are kept, skipped, for the day the laptop screen comes back.
test.skip(true, 'laptop keys: laptop.js is not loaded since 1.2.1 (owner rule V1, phones only)');

test('with the Compare screen open, Delete does not remove the selected object (control: it works when closed)', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    const s = D.perFt * 10;
    const c = [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }];
    for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
    go(3);
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  // Control: with Compare closed, Delete removes the selected object.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => D.items.length), 'control: Delete removes the object when Compare is closed').toBe(0);

  // Test: add one object, open Compare, press Delete. Nothing must be removed.
  await page.evaluate(() => {
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    sel = { t: 'item', id: D.items[0].id };
    openCompare();
  });
  await expect(page.locator('#compare')).toBeVisible();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => D.items.length), 'Delete ignored while Compare is open').toBe(1);
  expect(pageErrors, 'no page errors').toEqual([]);
});

test('with the Sync box open, Delete does not remove the selected object (control: it works when the box is closed)', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => {
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
    go(3);
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  // Control: with the Sync box closed, Delete removes the selected object.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => D.items.length), 'control: Delete removes the object when the Sync box is closed').toBe(0);

  // Test: add one object, open the Sync box with its button, press Delete. Nothing must be removed.
  await page.evaluate(() => {
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: 10, y: 10, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    sel = { t: 'item', id: D.items[0].id };
    draw();
  });
  await page.evaluate(() => document.querySelector('#syncButton').click()); // the button is hidden while sync is off
  await expect(page.locator('#syncBox')).toBeVisible();
  // No click on the page here: the Sync box covers the whole screen and a click outside it closes it.
  await page.keyboard.press('Delete');
  await expect(page.locator('#syncBox')).toBeVisible();
  expect(await page.evaluate(() => D.items.length), 'Delete ignored while the Sync box is open').toBe(1);
  expect(pageErrors, 'no page errors').toEqual([]);
});
