// Project VDRW. Version 1.8.2. Change CHG-VDRW-20270102-004. Date 2027-01-02.
// Purpose: the client report has no empty headings or unchosen ceiling height (VD-08), and no button is shown for sync, which is off (VD-17).
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');

const sheet = page => page.evaluate(() => { report(); return document.querySelector('#sheet').innerHTML; });

test('the report leaves out an empty Items section and a ceiling height nobody chose', async ({ page }) => {
  await loadGolden(page);
  const full = await sheet(page);
  expect(full).toContain('<h3>Items</h3>');
  await page.evaluate(() => { D.items = []; D.info.ceiling = 10; delete D.info.ceilingSet; });
  const bare = await sheet(page);
  expect(bare).not.toContain('<h3>Items</h3>');
  expect(bare).not.toContain('No items here.');
  expect(bare).not.toContain('Ceiling:');
  await page.evaluate(() => { D.info.ceilingSet = true; });
  expect(await sheet(page)).toContain('Ceiling: 10 ft');
});

test('the Sync button is not shown while sync is not available', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#syncButton')).toBeHidden();
});
