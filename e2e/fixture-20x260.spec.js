// Project VDRW. Version 1.0.6 (test only). Change: checklist 057, the 20-room, 260-object test.
// Why: a plan with 20 rooms and 260 objects must still work: it draws, saves, and reopens with the same
// walls and objects, with no page errors. The numbers are printed in the CI log so the run can be recorded.
const { test, expect } = require('@playwright/test');

test('20 rooms and 260 objects: draw, save, reload, same counts, no page errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  await page.evaluate(() => go(1));

  // Build 20 rooms (5 by 4, each 10 by 10 feet at the app's scale): 4 walls per room.
  const built = await page.evaluate(() => {
    const s = D.perFt * 10;
    let rooms = 0;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
      const x0 = col * (s + 40), y0 = row * (s + 40);
      const c = [{ x: x0, y: y0 }, { x: x0 + s, y: y0 }, { x: x0 + s, y: y0 + s }, { x: x0, y: y0 + s }];
      for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
      rooms++;
    }
    return { rooms, walls: P().walls.length };
  });
  expect(built.rooms, 'rooms drawn').toBe(20);
  expect(built.walls, 'walls for 20 rooms (4 each)').toBeGreaterThanOrEqual(80);

  // Add 260 objects, cycling through the object sizes the app knows.
  const objects = await page.evaluate(() => {
    const names = Object.keys(SPEC);
    for (let i = 0; i < 260; i++) {
      const name = names[i % names.length], [l, w, colour] = SPEC[name];
      D.items.push({ id: newId(), no: D.nextNo.o++, name, x: (i % 26) * D.perFt * 2, y: Math.floor(i / 26) * D.perFt * 2, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    }
    save();
    return D.items.length;
  });
  expect(objects, 'objects added').toBe(260);

  // Reload: the saved copy must give the same counts.
  const before = await page.evaluate(() => ({ walls: P().walls.length, items: D.items.length }));
  await page.reload();
  const after = await page.evaluate(() => ({ walls: P().walls.length, items: D.items.length }));
  console.log(`VDRW-057 counts before reload: walls=${before.walls} objects=${before.items}; after reload: walls=${after.walls} objects=${after.items}`);
  expect(after, 'same walls and objects after reload').toEqual(before);
  expect(pageErrors, 'no page errors').toEqual([]);
});
