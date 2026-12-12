// Why: a real browser checks the drawing path a user takes.
//   1. drawing a wall with two clicks adds it to the plan (checklist V03)
//   2. the saved plan is still there after a reload (checklist V05)
// The checks read the live app state (the global D) and the saved copy in localStorage.
const { test, expect } = require('@playwright/test');

test('two clicks on the board draw a wall, and the wall survives a reload', async ({ page }) => {
  await page.goto('/index.html');
  const board = page.locator('#board');
  const box = await board.boundingBox();
  expect(box, 'drawing board is on screen').not.toBeNull();

  // Start and end of one wall, well inside the board.
  const x1 = box.x + box.width * 0.3, y1 = box.y + box.height * 0.4;
  const x2 = box.x + box.width * 0.6, y2 = box.y + box.height * 0.4;
  const before = await page.evaluate(() => D.walls.length);
  await page.mouse.click(x1, y1);
  await page.mouse.click(x2, y2);
  // Let the app finish the wall and save it.
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => D.walls.length);
  expect(after, 'one more wall after two clicks').toBe(before + 1);

  // The saved copy must hold the same wall count (format 2).
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)));
  expect(saved.v, 'saved drawing is format 2').toBe(2);
  expect(saved.walls.length, 'saved copy has the wall').toBe(after);

  // Reload and check the plan comes back.
  await page.reload();
  const reloaded = await page.evaluate(() => D.walls.length);
  expect(reloaded, 'wall count after reload').toBe(after);
});
