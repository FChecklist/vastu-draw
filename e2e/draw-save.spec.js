// Why: a real browser checks the drawing path a user takes.
//   1. on step 1 ("Trace walls"), two taps on the board add one wall to the plan (checklist V03)
//   2. the saved copy holds the wall, and the wall is still there after a reload (checklist V05)
// The checks read the live app state through P(), the current plan, and the saved copy in localStorage.
const { test, expect } = require('@playwright/test');

test('two taps on step 1 draw a wall, and the wall survives a reload', async ({ page }) => {
  await page.goto('/index.html');
  // Move to step 1, where taps draw walls (the app's go() sets the step and tool).
  await page.evaluate(() => go(1));
  const board = page.locator('#board');
  const box = await board.boundingBox();
  expect(box, 'drawing board is on screen').not.toBeNull();

  const before = await page.evaluate(() => P().walls.length);
  // First tap sets the start of the wall, second tap ends it.
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.4);
  const after = await page.evaluate(() => P().walls.length);
  expect(after, 'one more wall after two taps').toBe(before + 1);

  // The app saves after each change: the saved copy is format 2 and holds the wall.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)));
  expect(saved.v, 'saved drawing is format 2').toBe(2);
  const savedWalls = saved.floors && saved.floors.length ? null : saved.plan.walls.length;
  expect(savedWalls, 'saved copy has the wall').toBe(after);

  // Reload: the app opens the saved copy again.
  await page.reload();
  const reloaded = await page.evaluate(() => P().walls.length);
  expect(reloaded, 'wall count after reload').toBe(after);
});
