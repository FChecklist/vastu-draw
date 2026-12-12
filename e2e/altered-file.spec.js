// Project VDRW. Version 1.0.6 (test only). Change: checklist 090, an altered file is refused or shown safely.
// Why: a drawing file that someone changed to hold code must not run it. The test saves a drawing whose
// object note holds an HTML tag with a script-like handler, downloads it, and opens it on a fresh device.
// It checks: no code ran (a flag is not set), no image from the tag exists on the page, no dialog, and no page errors.
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const os = require('node:os');

test('a drawing with code hidden in a note does not run when opened', async ({ browser }) => {
  const payload = '<img src="x" onerror="window.__pwned=1"><script>window.__pwned=2</script>';
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await a.goto('/index.html');
  await a.evaluate(payload => {
    const s = D.perFt * 10;
    const c = [{ x: 0, y: 0 }, { x: s, y: 0 }, { x: s, y: s }, { x: 0, y: s }];
    for (let i = 0; i < 4; i++) addWall(c[i], c[(i + 1) % 4]);
    const name = Object.keys(SPEC)[0], [l, w, colour] = SPEC[name];
    D.items.push({ id: newId(), no: D.nextNo.o++, name, x: s / 2, y: s / 2, l, w, h: 3, rot: 0, face: null, colour, note: payload });
    save();
  }, payload);
  await a.evaluate(() => go(9));
  const [download] = await Promise.all([a.waitForEvent('download'), a.locator('button[data-download]').click()]);
  const filePath = path.join(os.tmpdir(), 'vastu-draw-altered-090.draw');
  await download.saveAs(filePath);
  await ctxA.close();

  // Device B: a fresh browser context opens the file.
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  const pageErrors = [];
  let dialogs = 0;
  b.on('pageerror', e => pageErrors.push(String(e)));
  b.on('dialog', d => { dialogs++; d.dismiss(); });
  await b.goto('/index.html');
  await b.evaluate(() => go(9));
  await b.locator('input[data-open]').setInputFiles(filePath);
  await expect(b.locator('#toast'), 'the file opened').toContainText('Drawing opened', { timeout: 10000 });
  // Round trip: device B reads back the same note text that device A saved.
  // The app turns every '<' in a loaded file into a single guillemet (safe() in app.js), so no tag survives.
  expect(await b.evaluate(() => D.items[0].note), 'note read back with < neutralised').toBe(payload.replace(/</g, '\u2039'));
  expect(await b.evaluate(() => D.items[0].note.includes('<')), 'no < left in the note').toBe(false);
  // Show the object on step 4, where its note is drawn, so the payload is actually rendered.
  // go() clears the selection, so select the object after moving to step 4 (index 3), then redraw.
  await b.evaluate(() => { go(3); sel = { t: 'item', id: D.items[0].id }; draw(); });
  await expect.poll(async () => (await b.content()).includes('\u2039img'), { message: 'note shown as text' }).toBe(true);
  expect(await b.evaluate(() => window.__pwned), 'no code ran from the file').toBeUndefined();
  expect(await b.content(), 'the raw tag is not in the page').not.toContain('<img src="x"');
  expect(await b.locator('img[src="x"]').count(), 'no image from the tag on the page').toBe(0);
  expect(dialogs, 'no dialog from the file').toBe(0);
  expect(pageErrors, 'no page errors').toEqual([]);
  await ctxB.close();
});
