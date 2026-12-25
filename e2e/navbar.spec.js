// Project VDRW. Version 1.3.3. Change CHG-VDRW-20261225-002. Date 2026-12-25.
// Purpose: a phone navigation bar over the bottom of the screen must not cover the bottom bar of the app.
// The test browser here cannot pretend to have such a bar, so app.css is served with the phone's bottom value
// env(safe-area-inset-bottom) replaced by 48 px. The page must also ask for that value (viewport-fit=cover). Not a real phone.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
const BAR = 48;

for (const [w, h] of [[360, 700], [412, 800]]) {
  test.describe(`navigation bar ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    test('every bottom bar button stays above the bar', async ({ page }) => {
      await page.route('**/app.css', async route => {
        const res = await route.fetch();
        const css = (await res.text()).split('env(safe-area-inset-bottom)').join(BAR + 'px');
        await route.fulfill({ response: res, body: css });
      });
      await loadGolden(page);
      expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain('viewport-fit=cover');
      for (const id of ['#back', '#undo', '#redo', '#zout', '#zin', '#fit', '#next']) {
        const b = await page.locator(id).boundingBox();
        expect(b.y + b.height, id).toBeLessThanOrEqual(h - BAR);
      }
    });
  });
}
