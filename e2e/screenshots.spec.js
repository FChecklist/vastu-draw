// Project VDRW. Version 1.3.0. Change CHG-VDRW-20261224-001. Date 2026-12-24.
// Purpose: pictures of the main screens at two phone sizes (CI keeps the folder screenshots/ as an artifact), and a check that
// no button or list is cut off: its words fit inside it and it does not leave the side of the screen.
const { test, expect } = require('@playwright/test');
const { fixture } = require('./helpers');

const cutOff = page => page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, .btn, select, #reader label')) {
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const name = (el.textContent || el.id).trim().slice(0, 40);
    if (el.tagName !== 'SELECT' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) out.push(name + ': words do not fit');
    /* a bar that scrolls sideways by design may hold buttons off the screen: they are reached by sliding it */
    let slides = false;
    for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) slides = true;
    if (!slides && (r.left < -0.5 || r.right > innerWidth + 0.5)) out.push(name + ': off the side');
  }
  return out;
});

for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
  test.describe(`screens at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('main screens are pictured and no button is cut off', async ({ page }) => {
      const bad = [];
      const shot = async name => {
        await page.evaluate(() => { document.querySelector('#toast').hidden = true; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
        await page.screenshot({ path: `screenshots/${viewport.width}-${name}.png` });
        for (const b of await cutOff(page)) bad.push(`${name}: ${b}`);
      };
      await page.goto('/index.html');
      await shot('01-start');
      const png = await page.evaluate(() => {
        const c = document.createElement('canvas'); c.width = 1000; c.height = 800;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800); g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeRect(190, 150, 620, 500);
        return c.toDataURL('image/png').split(',')[1];
      });
      await page.locator('#side input[data-upload]').nth(2).setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await page.locator('#reader [data-r="upright"]').tap();
      await shot('02-straighten');
      await page.locator('#reader [data-r="cancel"]').tap();

      /* the made-up plan is opened on the same page: a second visit to the page could read its own last save as another window's */
      await page.evaluate(async txt => { await openFile({ text: async () => txt }); }, fixture('golden-plan.draw'));
      await page.evaluate(() => { change(() => { D.wallsSuggested = true; }); go(1); });
      await shot('03-suggested-walls');
      await page.evaluate(() => go(3));
      await shot('04-confirm-first');
      await page.evaluate(() => { change(() => { delete D.wallsSuggested; D.confirmed = true; D.mapped = true; }); go(2); });
      for (const [step, name] of [[2, '05-rooms'], [3, '06-place'], [4, '07-centre'], [5, '08-chakras'], [7, '09-area-chart'], [9, '10-report-step']]) {
        await page.evaluate(n => go(n), step);
        await shot(name);
      }
      await page.evaluate(() => report());
      await shot('11-report');
      expect(bad, 'buttons cut off').toEqual([]);
    });
  });
}
