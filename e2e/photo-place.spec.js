// Project VDRW. Version 1.0.6 (test only). Change: checklist 045, test for the one-photo-per-place rule
// (one wall, door, window or object has one photo). Date 12 Dec 2026.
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

  // Place one object (a fixture from the picture row) on step 4 (go(3), "Place & edit"), so the photo step has a place.
  // An object outside any room is listed on the photo step.
  await page.evaluate(() => go(3));
  await page.locator('button[data-place]').first().click();
  const box = await page.locator('#board').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.evaluate(() => go(8));

  // The selector matches visible controls only. The page can also hold a hidden copy of the same control,
  // and that copy does not reliably take the file. Wait until the visible control is in the page, then use it.
  // The place key of the object placed above is 'i' plus its id (the photo controls use that key).
  const key = await page.evaluate(() => 'i' + D.items[0].id);
  // Both layouts can show this control, so there can be two visible copies; either one sends the file to this object.
  const control = () => page.locator(`label:visible > input[data-addphoto="${key}"]`).first();
  await expect(control(), 'the visible photo control for the placed object').toBeAttached();
  const photosAt = () => page.evaluate(k => stagePhotos().filter(p => p.at === k), key);

  // The key is the placed object's own key, which is new, so no photo can exist for it yet.
  // This is a sanity check, not a wait: it would fail if a photo were already stored for this place.
  expect((await photosAt()).length, 'no photo for this place before the first upload').toBe(0);
  // The page can redraw just after the file is sent, and then the first send is lost. So send again
  // until the stored list shows the photo (a condition, not a timer). A real defect would still fail here.
  await expect.poll(async () => {
    if ((await photosAt()).length === 0) await control().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG_A, 'base64') });
    return (await photosAt()).length;
  }, { timeout: 20000 }).toBe(1);
  const firstId = (await photosAt())[0].id;

  // Add a second photo to the same place.
  // The second upload also uses the visible control (the selector matches visible inputs only).
  await page.locator(`label:visible > input[data-addphoto="${key}"]`).first().setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(PNG_B, 'base64') });
  // Wait until the stored list shows the new photo (one photo, with a different id), then check it.
  await expect.poll(async () => {
    const list = await photosAt();
    return list.length === 1 && list[0].id !== firstId;
  }, { timeout: 10000, message: 'the second photo replaces the first' }).toBe(true);
  const settled = await photosAt();
  // Any error message from adding the photo fails the test with a clear reason.
  await expect(page.getByText('could not be added'), 'no error message when adding a photo').toHaveCount(0);
  expect({ count: settled.length, changed: settled.length === 1 && settled[0].id !== firstId }, 'after the second photo: one photo, and it is the new one').toEqual({ count: 1, changed: true });
  expect(pageErrors, 'no page errors').toEqual([]);
});
