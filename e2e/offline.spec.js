// Project VDRW. Version 1.5.0. Change CHG-VDRW-20261228-001. Offline use, the update notice and keeping saved work. Made-up data only.
const { test, expect } = require('@playwright/test');
test.use({ serviceWorkers: 'allow' });

test('opens without internet after the first visit; a new version is announced, never forced', async ({ page, context }) => {
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // the large reading files arrive quietly after the first visit
  await expect.poll(() => page.evaluate(async () => !!(await caches.match('models/rec.onnx'))), { timeout: 60000 }).toBe(true);
  await context.setOffline(true);
  const reply = await page.reload();
  expect(reply.fromServiceWorker()).toBeTruthy();
  await expect(page.locator('header span').first()).toHaveText(/^v\d+\.\d+\.\d+$/);
  await expect(page.getByText('Try with a sample drawing')).toBeVisible();
  await expect(page.locator('#new-version')).toHaveCount(0);
  await page.evaluate(() => {
    window.stillHere = true;
    document.querySelector('meta[name="app-version"]').content = '0.0.0';
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  });
  await expect(page.locator('#new-version')).toContainText('New version - Reload');
  expect(await page.evaluate(() => window.stillHere)).toBe(true);
  await page.locator('#new-version-later').click();
  await expect(page.locator('#new-version')).toHaveCount(0);
});

test('the browser is asked to keep the work after it is first saved', async ({ page }) => {
  await page.addInitScript(() => {
    window.asked = 0;
    Object.defineProperty(navigator.storage, 'persist', { configurable: true, value: async () => { window.asked += 1; return true; } });
  });
  await page.goto('/index.html');
  await expect(page.getByText('Try with a sample drawing')).toBeVisible();
  expect(await page.evaluate(() => window.asked)).toBe(0);
  /* global transactNow, E, D */
  await page.evaluate(() => transactNow('This change', () => { E.addWall(D.plan, { x: 0, y: 0 }, { x: 200, y: 0 }); }));
  await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
});
