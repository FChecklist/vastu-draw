// Project VDRW. Plan item VD-04. Date 2027-01-02.
// Purpose: while a floor is traced step by step, the phone's Back button goes one tracing screen and a reload keeps the screen.
const { test, expect } = require('@playwright/test');
const { screenOf } = require('./helpers');

const HOUSE = [[0, 0], [300, 0], [300, 200], [0, 200]].map(([x, y]) => ({ x, y }));
const state = page => page.evaluate(() => ({ step: stepNo, at: D.flow && D.flow.at, corners: D.flow && D.flow.corners.length, walls: P().walls.length }));

test('tracing: reload keeps the screen, Back goes one screen at a time', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#side button[data-manual]').click();
  await page.evaluate(() => { view = { x: -90, y: -90, w: 480 }; draw(); });
  for (const c of HOUSE) { const s = await screenOf(page, c); await page.mouse.click(s.x, s.y); }

  await page.reload();
  await expect.poll(() => state(page)).toEqual({ step: 1, at: 'corners', corners: 4, walls: 0 });

  await page.locator('#side button[data-flow="next"]').click();
  await page.evaluate(() => { Flow.next(); change(() => { D.flow.at = 'open'; }); draw(); });
  await page.reload();
  await expect.poll(() => state(page)).toEqual({ step: 1, at: 'open', corners: 4, walls: 4 });

  await page.goBack();
  await expect.poll(() => state(page)).toMatchObject({ step: 1, at: 'outer' });
  await page.goBack();
  await expect.poll(() => state(page)).toMatchObject({ step: 1, at: 'corners' });
  await page.goBack();
  await expect.poll(() => state(page)).toMatchObject({ step: 0 });
  await expect(page).toHaveURL(/localhost:8080/);
});
