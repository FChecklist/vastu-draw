// Project VDRW. Version 1.0.6 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "compass readings outside 0 to 360 are not counted" (the browser message part; the engine rule is
// tested in commercial.test.js).
// Why: a compass reading typed as 400 must show the "0 to 360" message to the user, and the app must still run.
const { test, expect } = require('@playwright/test');

test('a compass reading outside 0 to 360 shows the message', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => go(5));
  const reading = page.locator('input[data-read="in0"]');
  await expect(reading, 'first reading box (side A, facing in) is on the compass step').toHaveCount(1);
  await reading.fill('400');
  await expect(page.locator('body'), 'message about the 0 to 360 range').toContainText('A reading must be from 0 to 360', { timeout: 5000 });
  expect(pageErrors, 'no page errors').toEqual([]);
});
