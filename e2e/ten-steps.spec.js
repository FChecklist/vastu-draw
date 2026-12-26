// Project VDRW. Version 1.0.7 (test only). Change: checklists 054 and 063 (walk the ten drawing steps in a browser,
// at the default size and at the laptop size 1366 by 700).
// Why: each of the ten steps must open with no page error, and show something in the side panel.
// This is a real browser run in CI, not a source read. It does not test each step's buttons (those are
// covered in part by the draw, import, photo and refusal tests).
const { test, expect } = require('@playwright/test');
// Checklist 063 asked for the laptop size 1366 by 700 pixels. Since 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only) the app
// is hidden at 1000 px and more, so the ten steps are walked at the phone size 390 by 844, where the step list is shown as buttons.
test.use({ viewport: { width: 390, height: 844 } });

test('all ten drawing steps open with no page error and show a panel', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await expect(page.locator('#steps button')).toHaveCount(10);

  for (let n = 0; n < 10; n++) {
    await page.evaluate(step => go(step), n);
    // The side panel must show some text for every step (an empty panel would be a broken step).
    await expect.poll(async () => (await page.locator('#side').innerText()).trim().length, {
      message: `step ${n + 1} shows a panel`,
    }).toBeGreaterThan(0);
  }
  expect(pageErrors, 'no page errors while walking the ten steps').toEqual([]);
});
