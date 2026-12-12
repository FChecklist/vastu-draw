// Project VDRW. Version 1.0.6 (test only). Change: checklist 044 (regression tests for the 0.13.1 fixes).
// What this covers: the fix "an altered drawing file cannot run code", in one part only. A file that is
// not a Vastu Draw drawing is refused with a message and the plan is not changed. It does NOT test that
// code inside a file cannot run; that part is not covered.
// NOT covered: the other 0.13.1 fixes listed in CHANGELOG.md (sync keeps photos; large length or size
// refused in the browser; Delete and arrow keys on the locked Before and Compare screens; whole-building
// view; compass 0 to 360 message). CL-VDRW-044 stays NO until these have tests.
// Known weak point: the plan is empty before and after, so the walls check adds little; the toast check carries the test.
// Why: opening a file that is not a Vastu Draw drawing must show a message and must not change the plan.
const { test, expect } = require('@playwright/test');

test('a file that is not a drawing is refused and the plan is not changed', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => go(9));

  const open = page.locator('input[data-open]');
  await expect(open, 'open-a-drawing control is on the report step').toHaveCount(1);
  const before = await page.evaluate(() => JSON.stringify(P().walls));

  // A JSON file with the wrong shape: it has no drawing in format 2.
  await open.setInputFiles({
    name: 'not-a-drawing.draw',
    mimeType: 'application/json',
    buffer: Buffer.from('{"drawing":{"v":1}}'),
  });

  await expect(page.locator('#toast'), 'refusal message shown').toContainText('not a Vastu Draw drawing', { timeout: 5000 });
  const after = await page.evaluate(() => JSON.stringify(P().walls));
  expect(after, 'plan walls unchanged').toBe(before);
  expect(pageErrors, 'no page errors').toEqual([]);
});
