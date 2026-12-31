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

test('readings typed before the main door are applied, and moving the door ends the confirmation', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.mapped = false; delete D.northFrom; D.openings.forEach((o) => { o.wasMain = o.main; o.main = false; }); D.info.readings = ['', '', '']; D.info.readingsOut = ['', '', '']; }); go(5); });
  await page.locator('#side input[data-northfrom="compass"]').check();
  const before = await page.evaluate(() => D.north);
  for (const [key, v] of [['in0', (Math.round(before) + 120) % 360], ['out0', (Math.round(before) + 300) % 360]]) {
    await page.locator(`#side input[data-read="${key}"]`).fill(String(v));
    await page.locator(`#side input[data-read="${key}"]`).blur();
  }
  expect(await page.evaluate(() => D.north)).toBe(before); // no main door yet
  // the door is marked afterwards, then step 6 is opened again
  await page.evaluate(() => { go(2); change(() => { D.openings.forEach((o) => { o.main = !!o.wasMain; }); }); go(5); });
  const applied = await page.evaluate(() => ({ north: D.north, top: compassState().top }));
  expect(applied.top).not.toBeNull();
  expect(applied.north).toBeCloseTo(applied.top, 0);
  await page.locator('#side button[data-mapped]').click();
  expect(await page.evaluate(() => D.mapped)).toBe(true);
  await page.evaluate(() => { change(() => { D.openings.forEach((o) => { o.main = false; }); }); });
  expect(await page.evaluate(() => D.mapped)).toBe(false);
});

test('"North is set from door" is shown only when the compass is chosen', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.mapped = false; delete D.northFrom; D.info.readings = ['90', '', '']; D.info.readingsOut = ['270', '', '']; }); go(5); });
  const result = page.locator('#compassResult');
  await expect(result).not.toContainText('North is set from door');
  await page.locator('#side input[data-northfrom="hand"]').check();
  await expect(result).not.toContainText('North is set from door');
  await page.locator('#side input[data-northfrom="compass"]').check();
  await expect(result).toContainText('North is set from door');
});
