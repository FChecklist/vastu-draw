// Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
// Purpose: the guided screen at phone width: wording of step 1, Next switched off with a reason until a step is complete,
// the practice drawing, and the "Photo not clear, retake" warning with a clear and a blurred picture.
const { test, expect } = require('@playwright/test');

/* a simple made-up plan as a picture, sharp or blurred */
const planPng = (page, blur) => page.evaluate(px => {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 800;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800);
  g.filter = px ? `blur(${px}px)` : 'none';
  g.strokeStyle = '#000'; g.lineWidth = 8; g.strokeRect(190, 150, 620, 500); g.strokeRect(190, 150, 310, 250);
  return c.toDataURL('image/png').split(',')[1];
}, blur);
const give = async (page, blur) => page.locator('#side input[data-upload]').nth(2)
  .setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(await planPng(page, blur), 'base64') });

for (const viewport of [{ width: 360, height: 740 }, { width: 480, height: 900 }]) {
  test.describe(`guided screen at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('step 1: wording, three options and the sample are on screen; Next says why it is off', async ({ page }) => {
      await page.goto('/index.html');
      await expect(page.locator('#hint h1')).toHaveText('Step 1: Upload the drawing');
      await expect(page.locator('#hint')).toContainText('What to do now:');
      const big = page.locator('#side button.bigpick');
      await expect(big.locator('b')).toHaveText(['Option 1 - Take a photo of the drawing', 'Option 2 - Upload a PDF of the drawing', 'Option 3 - Upload an image of the drawing']);
      for (const b of [...await big.all(), page.locator('#side button[data-sample]')]) {
        const box = await b.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(56);
        expect(box.y + box.height, 'no scrolling needed').toBeLessThan((await page.locator('#why').boundingBox()).y);
      }
      await expect(page.locator('#steps button')).toHaveCount(10);
      await expect(page.locator('#next')).toBeDisabled();
      await expect(page.locator('#why')).toHaveText('Next opens after you add a drawing.');
      await page.locator('#steps button').nth(4).click();
      await expect(page.locator('#toast')).toHaveText('First finish step 1: Upload the drawing.');
      await expect(page.locator('#hint h1')).toHaveText('Step 1: Upload the drawing');
    });

    test('the sample is labelled, steps open one by one, and the user can switch to their own', async ({ page }) => {
      await page.goto('/index.html');
      await page.locator('#side button[data-sample]').click();
      await expect(page.locator('#hint')).toContainText('SAMPLE, not yours');
      await expect(page.locator('#next')).toBeDisabled();
      await expect(page.locator('#why')).toContainText('These walls are right');
      await page.locator('#side button[data-wallsok]').click();
      await page.locator('#next').click();
      await expect(page.locator('#hint h1')).toContainText('Step 3: Rooms and doors');
      await expect(page.locator('#steps button').nth(1)).toHaveClass('done');
      await page.locator('#next').click();
      await page.locator('#next').click();
      await expect(page.locator('#why')).toContainText('Confirm centre');
      await page.locator('#side button[data-confirm]').click();
      await expect(page.locator('#next')).toBeEnabled();
      await page.locator('#steps button').nth(0).click();
      await expect(page.locator('#hint h1')).toContainText('Step 1: Upload the drawing');
      page.once('dialog', d => d.accept());
      await page.getByRole('button', { name: 'Use my drawing' }).click();
      await expect(page.locator('#hint')).not.toContainText('SAMPLE');
      await expect(page.locator('#side button[data-sample]')).toBeVisible();
    });

    test('a clear picture gets "Use this"; a blurred one gets the retake warning and can still be used', async ({ page }) => {
      await page.goto('/index.html');
      await give(page, 0);
      await expect(page.locator('#reader [data-r="upright"]')).toHaveText('Use this');
      await expect(page.locator('#reader [data-r="another"]')).toBeVisible();
      await expect(page.locator('#reader')).not.toContainText('Photo not clear');
      await page.locator('#reader [data-r="cancel"]').click();
      await give(page, 9);
      await expect(page.locator('#reader')).toContainText('Photo not clear, retake');
      await expect(page.locator('#reader')).toContainText('It is blurred.');
      await expect(page.locator('#reader [data-r="retake"]')).toBeVisible();
      await page.locator('#reader [data-r="anyway"]').click();
      await expect(page.locator('#reader [data-r="upright"]')).toBeVisible();
    });

    test('every button named in the guidance is fully in sight, and walls you draw are kept by the sample button', async ({ page }) => {
      await page.goto('/index.html');
      const named = () => page.evaluate(() => [...(document.querySelector('#hint p').textContent + document.querySelector('#why').textContent).matchAll(/“([^”]+)”/g)]
        .map(m => m[1]).filter(name => {
          const el = [...document.querySelectorAll('button,.btn')].find(e => e.textContent.includes(name) && e.checkVisibility());
          if (!el) return true;
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2;
          return !(el.contains(document.elementFromPoint(x, r.top + 4)) && el.contains(document.elementFromPoint(x, r.bottom - 4)));
        }));
      const check = async where => expect(await named(), where).toEqual([]);
      for (const n of [0, 1, 4, 9]) { await page.evaluate(k => go(k), n); await check(`empty, step ${n + 1}`); }
      await page.evaluate(() => go(0));
      await page.locator('#side button[data-sample]').click();
      for (const n of [1, 2]) { await page.evaluate(k => go(k), n); await check(`suggested walls, step ${n + 1}`); }
      await page.evaluate(() => go(1));
      await page.locator('#side button[data-wallsok]').click();
      for (let n = 2; n < 10; n++) { await page.evaluate(k => go(k), n); await check(`step ${n + 1}`); }
      await expect(page.locator('#startAgain')).toHaveText('Use my drawing');
      await page.evaluate(() => change(() => addWall({ x: 800, y: 0 }, { x: 800, y: 200 })));
      await expect(page.locator('#startAgain')).toHaveText('Start again');
      let asked = '';
      page.once('dialog', d => { asked = d.message(); d.dismiss(); });
      const walls = await page.evaluate(() => P().walls.length);
      await page.locator('#startAgain').click();
      expect(asked).toContain('will be removed');
      expect(await page.evaluate(() => P().walls.length)).toBe(walls);
    });

    test('a wrong kind of file is refused in plain words', async ({ page }) => {
      await page.goto('/index.html');
      await page.locator('#side input[data-upload]').nth(2).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
      await expect(page.locator('#reader')).toContainText('This kind of file cannot be used.');
    });
  });
}
