// Project VDRW. Version 1.0.6 (test only). Change: flowchart V03, import test. Date 12 Dec 2026.
// Why: checks that a plan image can be imported in a real browser (flowchart V03 and checklist step for import).
// It sends a tiny PNG to the upload control on step 2 ("Trace walls") and checks that the page
// is shown for turning, with no "could not be opened" message.
const { test, expect } = require('@playwright/test');

// A 1 by 1 pixel PNG, written as base64 so the test needs no image file in the repo.
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('an image uploaded on step 2 opens for turning, with no error message', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => go(1));

  // Before the upload there must be no imported page, so the check below can only pass after an import.
  await expect(page.locator('canvas.page'), 'no page shown before the upload').toHaveCount(0);

  const upload = page.locator('input[data-upload]');
  await expect(upload, 'upload control is on step 2').toHaveCount(1);
  await upload.setInputFiles({
    name: 'plan.png',
    mimeType: 'image/png',
    buffer: Buffer.from(PNG_BASE64, 'base64'),
  });

  // The imported page is drawn on a canvas with class "page".
  await expect(page.locator('canvas.page').first(), 'imported page is shown').toBeVisible({ timeout: 10000 });
  await expect(page.getByText('could not be opened'), 'no error message').toHaveCount(0);
  expect(pageErrors, 'no page errors during import').toEqual([]);
});
