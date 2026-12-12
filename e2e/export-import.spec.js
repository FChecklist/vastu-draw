// Project VDRW. Version 1.0.6 (test only). Change: checklist 089, export and re-import of a drawing on a new device.
// Why: a drawing saved to a file must open again in a fresh browser (a new device with no saved data)
// with the same walls and objects. Test: draw, download the drawing file, open it in a new browser context.
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const os = require('node:os');

test('a downloaded drawing opens on a new device with the same walls and objects', async ({ browser }) => {
  // Device A: draw four walls (one room) and one object, then download the drawing file.
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  const errorsA = [];
  a.on('pageerror', e => errorsA.push(String(e)));
  await a.goto('/index.html');
  await a.evaluate(() => {
    const s = D.perFt * 10;
    const c = [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }];
    for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: s / 2, y: s / 2, l, w, h: 3, rot: 0, face: null, colour, note: '' });
    save();
  });
  const wallsA = await a.evaluate(() => P().walls.length);
  const itemsA = await a.evaluate(() => D.items.length);
  await a.evaluate(() => go(9));
  const [download] = await Promise.all([
    a.waitForEvent('download'),
    a.locator('button[data-download]').click(),
  ]);
  // Save a copy before closing device A: Playwright deletes the downloaded file when the context closes.
  const filePath = path.join(os.tmpdir(), 'vastu-draw-export-089.draw');
  await download.saveAs(filePath);
  await ctxA.close();

  // Device B: a fresh browser context, so no saved data. Open the downloaded file.
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  const errorsB = [];
  b.on('pageerror', e => errorsB.push(String(e)));
  await b.goto('/index.html');
  await b.evaluate(() => go(9));
  const emptyB = await b.evaluate(() => P().walls.length);
  expect(emptyB, 'device B starts empty').toBe(0);
  await b.locator('input[data-open]').setInputFiles(filePath);
  await expect(b.locator('#toast'), 'drawing opened').toContainText('Drawing opened', { timeout: 10000 });
  expect(await b.evaluate(() => P().walls.length), 'same walls after opening').toBe(wallsA);
  expect(await b.evaluate(() => D.items.length), 'same objects after opening').toBe(itemsA);
  expect([...errorsA, ...errorsB], 'no page errors on either device').toEqual([]);
  await ctxB.close();
});
