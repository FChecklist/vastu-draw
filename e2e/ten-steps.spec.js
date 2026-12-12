// Project VDRW. Version 1.0.6 (test only). Change: checklist 054 (walk the ten drawing steps in a browser).
// Why: each of the ten steps must open with no page error, and show something in the side panel.
// This is a real browser run in CI, not a source read. It does not test each step's buttons (those are
// covered in part by the draw, import, photo and refusal tests).
const { test, expect } = require('@playwright/test');

test('all ten drawing steps open with no page error and show a panel', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await expect(page.locator('#steps')).toBeVisible();

  for (let n = 0; n < 10; n++) {
    await page.evaluate(step => go(step), n);
    // The side panel must show some text for every step (an empty panel would be a broken step).
    await expect.poll(async () => (await page.locator('#side').innerText()).trim().length, {
      message: `step ${n + 1} shows a panel`,
    }).toBeGreaterThan(0);
  }
  expect(pageErrors, 'no page errors while walking the ten steps').toEqual([]);
});
