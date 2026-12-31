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

test('readings typed while North is set by hand do not move North', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.mapped = false; delete D.northFrom; D.info.readings = ['', '', '']; D.info.readingsOut = ['', '', '']; }); go(5); });
  await page.locator('#side input[data-northfrom="hand"]').check();
  const before = await page.evaluate(() => D.north);
  const value = String((Math.round(before) + 120) % 360);
  for (const [key, v] of [['in0', value], ['out0', String((Number(value) + 180) % 360)]]) {
    await page.locator(`#side input[data-read="${key}"]`).fill(v);
    await page.locator(`#side input[data-read="${key}"]`).blur();
  }
  expect(await page.evaluate(() => D.north)).toBe(before);
  expect(await page.evaluate(() => D.northFrom)).toBe('hand');
  // choosing the compass applies the readings, and the source then says so
  await page.locator('#side input[data-northfrom="compass"]').check();
  expect(await page.evaluate(() => D.north)).not.toBe(before);
});
