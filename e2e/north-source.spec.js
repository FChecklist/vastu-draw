// Project VDRW. Plan item VD-01. Date 2026-12-31.
// Purpose: North cannot be confirmed until the person says how they know it.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');

test('Confirm North stays off until the source is chosen, and the report names it', async ({ page }) => {
  await loadGolden(page);
  // a drawing as it is before anyone has confirmed North
  await page.evaluate(() => { change(() => { D.mapped = false; delete D.northFrom; D.info.readings = ['', '', '']; D.info.readingsOut = ['', '', '']; }); go(5); });
  const confirm = page.locator('#side button[data-mapped]');
  await expect(confirm).toBeDisabled();
  await expect(page.locator('#northGap')).toHaveText('First choose how you know North.');
  await expect(page.locator('#side input[data-northfrom]:checked')).toHaveCount(0);

  // compass chosen but no reading typed: still off, and the screen says what is missing
  await page.locator('#side input[data-northfrom="compass"]').check();
  await expect(confirm).toBeDisabled();

  await page.locator('#side input[data-northfrom="hand"]').check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  expect(await page.evaluate(() => D.mapped)).toBe(true);

  await page.evaluate(() => { go(9); report(); });
  await expect(page.locator('#sheet')).toContainText('North taken from: a direction set by hand.');
});
