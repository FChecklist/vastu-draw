// Project VDRW. Version 1.3.3. Change CHG-VDRW-20261225-002. Date 2026-12-25.
// Purpose: with phone bars or a notch over the edges of the screen, the bottom bar and the controls of the full-screen
// boxes must stay clear of them. The test browser here cannot pretend to have them, so app.css is served with the phone's
// values env(safe-area-inset-*) replaced by fixed sizes. The page must also ask for them (viewport-fit=cover). Not a real phone.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
const IN = { top: 32, right: 47, bottom: 48, left: 47 };

async function open(page) {
  await page.route('**/app.css', async route => {
    const res = await route.fetch();
    let css = await res.text();
    for (const [side, px] of Object.entries(IN)) css = css.split(`env(safe-area-inset-${side})`).join(px + 'px');
    await route.fulfill({ response: res, body: css });
  });
  await loadGolden(page);
  expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain('viewport-fit=cover');
}
async function clear(page, selector, w, h) {
  const b = await page.locator(selector).first().boundingBox();
  expect(b.x, selector + ' left').toBeGreaterThanOrEqual(IN.left);
  expect(b.x + b.width, selector + ' right').toBeLessThanOrEqual(w - IN.right);
  expect(b.y, selector + ' top').toBeGreaterThanOrEqual(IN.top);
  expect(b.y + b.height, selector + ' bottom').toBeLessThanOrEqual(h - IN.bottom);
}

for (const [w, h] of [[360, 700], [844, 390]]) {
  test.describe(`safe area ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });

    test('every bottom bar button is clear of the edges', async ({ page }) => {
      await open(page);
      for (const id of ['#back', '#undo', '#redo', '#zout', '#zin', '#fit', '#next']) await clear(page, id, w, h);
    });

    test('report, reader and compare controls are clear of the edges', async ({ page }) => {
      await open(page);
      await page.evaluate(() => report());
      await clear(page, '#sheet [data-close]', w, h);
      await page.evaluate(() => { document.querySelector('#sheet').hidden = true; });
      // the reader and compare boxes are filled with stand-in controls of the same classes: the spacing is what is tested
      await page.evaluate(() => {
        const r = document.querySelector('#reader'); r.hidden = false;
        r.innerHTML = '<div class="rhead"><span class="on">1 Open</span></div><div class="rbody"><p>Text</p></div><div class="rfoot"><button>Cancel</button></div>';
      });
      for (const s of ['#reader .rhead span', '#reader .rbody p', '#reader .rfoot button']) await clear(page, s, w, h);
      await page.evaluate(() => {
        document.querySelector('#reader').hidden = true;
        const c = document.querySelector('#compare'); c.hidden = false; c.innerHTML = '<div class="row"><button>Close</button></div>';
      });
      await clear(page, '#compare button', w, h);
    });
  });
}
