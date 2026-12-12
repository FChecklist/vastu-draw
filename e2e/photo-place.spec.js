// Project VDRW. Version 1.0.6 (test only). Change: checklist 045, test for the photo-per-place rule.
// Why: every wall, door, window and object has one photo. Adding a second photo to the same place
// must replace the first, not add a second one. The test checks the stored photos for one place.
const { test, expect } = require('@playwright/test');

// Two valid 1 by 1 PNG images of different colours (red and blue), so the stored photo changes when the second one is added.
const PNG_A = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';
const PNG_B = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC';

test('a second photo for the same place replaces the first', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');

  // Place one object (a fixture from the picture row) on step 4, so the photo step has a place.
  // An object outside any room is listed on the photo step.
  await page.evaluate(() => go(3));
  await page.locator('button[data-place]').first().click();
  const box = await page.locator('#board').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.evaluate(() => go(8));

  const first = page.locator('input[data-addphoto]').first();
  await expect(first, 'a place has a photo control').toHaveCount(1);
  const key = await first.getAttribute('data-addphoto');
  const photosAt = () => page.evaluate(k => stagePhotos().filter(p => p.at === k), key);

  await first.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG_A, 'base64') });
  await expect.poll(async () => (await photosAt()).length, { timeout: 10000 }).toBe(1);
  const firstId = (await photosAt())[0].id;

  // Add a second photo to the same place.
  // The page can hold this control more than once (one copy per layout). Only the copy inside a
  // visible label is the one the user can click, so use that one.
  const visibleControl = page.locator(`label:visible > input[data-addphoto="${key}"]`);
  await expect(visibleControl, 'one visible photo control for this place').toHaveCount(1);
  await visibleControl.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(PNG_B, 'base64') });
  // Wait until the photo list for this place has settled, then check it.
  let settled = [];
  await expect.poll(async () => {
    settled = await photosAt();
    return settled.length;
  }, { timeout: 10000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  settled = await photosAt();
  // Any error message from adding the photo fails the test with a clear reason.
  await expect(page.getByText('could not be added'), 'no error message when adding a photo').toHaveCount(0);
  expect({ count: settled.length, changed: settled.length === 1 && settled[0].id !== firstId }, 'after the second photo: one photo, and it is the new one').toEqual({ count: 1, changed: true });
  expect(pageErrors, 'no page errors').toEqual([]);
});
