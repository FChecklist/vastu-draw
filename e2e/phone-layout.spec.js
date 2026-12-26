// Project VDRW. Version 1.0.8 (test only). Change: phone layout fixes from the OnePlus run of 13 Dec 2026 (rows 054 and 059).
// Covers three fixes at phone width (360 by 800 pixels, the OnePlus width in CSS pixels):
//  PHONE-2: the Privacy and Terms links are visible in the top bar on a phone (they were hidden).
//  PHONE-3: the step names are short and are not cut off (1.4.0: a list of ten buttons).
//  PHONE-8: step 8 (Area chart), while it waits for the centre and North, does not show the Directions text.
// Not covered here: how the text looks on a real screen. That is checked on the device (rows 054, 059).
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 360, height: 800 } });

test('the Privacy and Terms links are visible in the top bar at phone width', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await expect(page.locator('header a[href="privacy.html"]')).toBeVisible();
  await expect(page.locator('header a[href="terms.html"]')).toBeVisible();
  expect(pageErrors, 'no page errors').toEqual([]);
});

test('all ten steps are listed, numbered, with names that fit their buttons', async ({ page }) => {
  await page.goto('/index.html');
  const steps = page.locator('#steps button');
  await expect(steps).toHaveCount(10);
  for (let i = 0; i < 10; i++) await expect(steps.nth(i)).toBeVisible();
  const cut = await page.locator('#steps button').evaluateAll(all => all.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent));
  expect(cut, 'no step name is cut off at 360 px').toEqual([]);
});

test('step 8 (Area chart) does not show the Directions text while it waits', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  // Draw a closed room so there is a centre to wait for, but do not set the centre or North.
  await page.evaluate(() => {
    const s = D.perFt * 10;
    const c = [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }];
    for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
    go(7);
  });
  const side = await page.locator('#side').innerText();
  expect(side, 'step 8 does not show the Directions text').not.toContain('Directions come after');
  expect(side, 'step 8 names the area chart').toContain('The area chart comes after the centre and North are confirmed');
  expect(pageErrors, 'no page errors').toEqual([]);
});
