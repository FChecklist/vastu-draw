// Project VDRW. Version 1.2.1. Date 2026-12-23. Change CHG-VDRW-20261223-001.
// Purpose: browser tests for the owner rules V1 and R5 (UX standard of 23 Dec 2026, owner decision A of 23 Dec 2026).
//  V1: Vastu Draw is for phones only. At 1000 px wide and more (the same width as the Sumeet Vastu app) the app is hidden
//      and a short note says it is for phones. Below that the phone screen is used. The laptop layout (laptop.css, laptop.js)
//      is no longer loaded; the files stay in the repo.
//  V2 (R5): every tap target on the phone screen is at least 44 px high, on all ten steps and in the About this plan box,
//      at 360 px wide (the narrowest phone in the standard) and at 390 px.
// Not covered: how it looks and feels on a real phone (a device check).
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');

// The page must have loaded every script before it is checked (same wait as helpers.loadGolden).
const ready = page => page.waitForFunction(() => document.readyState === 'complete' && typeof pageLoaded === 'function' && pageLoaded());

test.describe('V1: phones only', () => {
  for (const viewport of [{ width: 1000, height: 700 }, { width: 1366, height: 768 }]) {
    test.describe(`${viewport.width} x ${viewport.height} (laptop)`, () => {
      test.use({ viewport });
      test('the app is hidden and a short note says it is for phones; the laptop files are not loaded', async ({ page }) => {
        const pageErrors = [], asked = [];
        page.on('pageerror', e => pageErrors.push(String(e)));
        page.on('request', r => asked.push(new URL(r.url()).pathname));
        await page.goto('/index.html');
        await ready(page);
        const note = page.locator('#desktopNote');
        await expect(note).toBeVisible();
        await expect(note).toContainText('Vastu Draw is made for phones');
        // the 139 mark is on every page, so it is in the note too (the header is hidden at this width)
        await expect(note.locator('.m139')).toBeVisible();
        for (const part of ['header', 'main', '#board', 'footer', '#tools']) await expect(page.locator(part), `${part} is hidden`).toBeHidden();
        expect(asked.filter(p => /laptop\.(css|js)$/.test(p)), 'laptop.css and laptop.js are not asked for').toEqual([]);
        expect(await page.evaluate(() => document.body.classList.contains('laptop')), 'no laptop layout').toBe(false);
        expect(pageErrors, 'no page errors').toEqual([]);
      });
    });
  }

  for (const viewport of [{ width: 360, height: 740 }, { width: 999, height: 700 }]) {
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
      test.use({ viewport });
      test('the app shows on the phone screen and the note is hidden', async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', e => pageErrors.push(String(e)));
        await page.goto('/index.html');
        await ready(page);
        await expect(page.locator('#desktopNote')).toBeHidden();
        for (const part of ['header', '#board', 'footer', '#stepPick']) await expect(page.locator(part), `${part} is visible`).toBeVisible();
        expect(await page.evaluate(() => [document.body.classList.contains('phone'), Screen.mode]), 'the phone screen is used').toEqual([true, 'phone']);
        expect(pageErrors, 'no page errors').toEqual([]);
      });
    });
  }

  test.describe('a laptop window made narrow', () => {
    test.use({ viewport: { width: 1280, height: 720 } });
    test('shows the app again with the drawing fitted (not left without a size)', async ({ page }) => {
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(String(e)));
      await loadGolden(page);
      await expect(page.locator('#desktopNote')).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('#desktopNote')).toBeHidden();
      await expect(page.locator('#board')).toBeVisible();
      await expect.poll(() => page.evaluate(() => [view.x, view.y, view.w].every(Number.isFinite) && view.w > 0), { message: 'the view has a real size' }).toBe(true);
      // the plan's walls are drawn inside the board
      await expect.poll(() => page.evaluate(() => svg.querySelectorAll('line,path,polygon,polyline').length)).toBeGreaterThan(0);
      expect(pageErrors, 'no page errors').toEqual([]);
    });
  });
});

// Every control a finger can tap that is on the screen now, with its width and height. A tick box or a choice dot is measured by
// its label (the label is what the finger taps). An object row of the step 4 list ([data-obj]) is tapped to pick the object, so it
// is measured too. SVG parts of the drawing are not counted: they are the drawing itself, not controls.
// 1.2.1 audit round (M2): width as well as height, and the object rows.
const smallTargets = page => page.evaluate(() => {
  const out = [];
  const seen = new Set();
  const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ' "' + (el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 30) + '"';
  for (let el of document.querySelectorAll('button, select, input, textarea, a[href], [role=button], [data-obj]')) {
    if (el.closest('svg')) continue;
    if (el.matches('input[type=checkbox], input[type=radio]')) el = el.closest('label') || el;
    if (seen.has(el)) continue;
    seen.add(el);
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.height < 43.5 || r.width < 43.5) out.push(`${name(el)} is ${Math.round(r.width * 10) / 10} x ${Math.round(r.height * 10) / 10} px`);
  }
  return out;
});
const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
  test.describe(`V2 (R5): tap targets at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('every tap target is at least 44 x 44 px on all ten steps, with Edit plan on and a wall, door and object selected, in About this plan, Compare, the report and the Sync box; nothing is wider than the screen', async ({ page }) => {
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(String(e)));
      await loadGolden(page);
      const small = [];
      const look = async where => { await settle(page); for (const s of await smallTargets(page)) small.push(`${where}: ${s}`); };
      const fits = async where => expect(await page.evaluate(() => document.documentElement.scrollWidth), `${where} fits ${viewport.width} px`).toBeLessThanOrEqual(viewport.width);
      for (let n = 0; n < 10; n++) {
        await page.evaluate(step => go(step), n);
        await look(`step ${n + 1}`);
        // works at this width: the page itself never scrolls sideways (bars that scroll inside themselves are fine)
        await fits(`step ${n + 1}`);
      }
      // the step 4 object list has rows to tap: make sure the test really saw some
      await page.evaluate(() => go(3));
      expect(await page.locator('#side tr[data-obj]').count(), 'the golden plan lists objects on step 4').toBeGreaterThan(0);
      // the panel can be made bigger and hidden: its handle is a tap target in every size
      for (let i = 0; i < 3; i++) { await page.locator('#handle').click(); await look(`panel size ${i + 1}`); }
      // Edit plan on, then a wall, a door and an object selected (each shows its own buttons in the panel)
      for (const n of [1, 2, 3]) {
        await page.evaluate(step => go(step), n);
        await page.locator('#tools button[data-edit]').click();
        await look(`step ${n + 1}, Edit plan on`);
        await fits(`step ${n + 1}, Edit plan on`);
      }
      for (const [what, pick] of [['wall', () => ({ t: 'wall', id: P().walls[0].id })], ['door', () => ({ t: 'op', id: D.openings.find(o => o.type === 'door').id })], ['object', () => ({ t: 'item', id: D.items[0].id })]]) {
        await page.evaluate(`sel = (${pick})(); draw();`);
        await look(`Edit plan, ${what} selected`);
        await fits(`Edit plan, ${what} selected`);
      }
      await page.evaluate(() => go(3));
      await page.locator('#aboutBtn').click();
      await expect(page.locator('#aboutBox')).toBeVisible();
      await look('About this plan');
      await page.evaluate(() => { document.querySelector('#aboutBox').hidden = true; });
      // Compare: make a Suggested stage (the stage bar on step 5), then open Compare
      await page.evaluate(() => go(4));
      await page.locator('#side button[data-stage="suggested"]').click();
      await page.evaluate(() => openCompare());
      await expect(page.locator('#compare')).toBeVisible();
      await look('Compare');
      await fits('Compare');
      await page.locator('#compare button[data-endcompare]').click();
      // the report sheet
      await page.evaluate(() => report());
      await expect(page.locator('#sheet')).toBeVisible();
      await look('report');
      await page.locator('#sheet button[data-close]').click();
      // the Sync box
      await page.locator('#syncButton').click();
      await expect(page.locator('#syncBox')).toBeVisible();
      await look('Sync box');
      expect([...new Set(small)], 'tap targets under 44 x 44 px').toEqual([]);
      expect(pageErrors, 'no page errors').toEqual([]);
    });
  });
}

// M1 of the 1.2.1 audit: laptop.css held two rules that were not for the laptop only: the step 4 search box (full width, 6 px above
// and below) and the pointer on an object row. They are in app.css now. (In the panel the box was already full width through
// "aside input{width:100%}"; what was lost on the phone screen was its 6 px margin and the row pointer.)
test.describe('the step 4 search box and object rows at 360 x 740', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  test('the search box is the full width of the panel with 6 px above and below; an object row shows a pointer', async ({ page }) => {
    await loadGolden(page);
    await page.evaluate(() => go(3));
    const w = await page.locator('#find').evaluate(el => {
      const side = document.querySelector('#side'), cs = getComputedStyle(side), me = getComputedStyle(el);
      return { box: el.getBoundingClientRect().width, room: side.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), top: me.marginTop, bottom: me.marginBottom };
    });
    expect(w.box, 'the search box fills the panel').toBeGreaterThanOrEqual(w.room - 1);
    expect([w.top, w.bottom], '6 px above and below the search box').toEqual(['6px', '6px']);
    expect(await page.locator('#side tr[data-obj]').first().evaluate(el => getComputedStyle(el).cursor)).toBe('pointer');
  });
  test('the bottom bar (Back, undo, redo, zoom, Fit, Next) stays on one line', async ({ page }) => {
    await page.goto('/index.html');
    await ready(page);
    const m = await page.locator('footer').evaluate(el => ({ h: el.getBoundingClientRect().height, parts: ['#back', '#zoomers', '#next'].map(s => s + ' ' + Math.round(document.querySelector(s).getBoundingClientRect().width)).join(', ') }));
    expect(m.h, 'one line of 44 px buttons plus the bar padding (widths: ' + m.parts + ')').toBeLessThan(60);
  });
});

// Round-2 audit MJ1: the V1 hide rule is for the app page only. The other pages load app.css too (privacy, terms, 404, sample);
// at every width they must show their header (with the 139 mark) and their text, exactly as before 1.2.1.
for (const viewport of [{ width: 1366, height: 768 }, { width: 1000, height: 700 }, { width: 360, height: 740 }]) {
  test.describe(`the other pages at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport });
    for (const [file, words] of [['privacy.html', 'Last updated'], ['terms.html', 'Last updated'], ['404.html', 'This address does not exist'], ['sample.html', 'A sample plan is not part of this release']]) {
      test(`${file} shows its header and its text`, async ({ page }) => {
        await page.goto('/' + file);
        await expect(page.locator('header.pagehead'), 'the header').toBeVisible();
        await expect(page.locator('header.pagehead .m139'), 'the 139 mark').toBeVisible();
        await expect(page.locator('body > div').first(), 'the page text').toBeVisible();
        await expect(page.getByText(words).first(), `"${words}" is shown`).toBeVisible();
      });
    }
  });
}
