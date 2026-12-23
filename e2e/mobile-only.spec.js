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

// Every control a finger can tap that is on the screen now, with its height. A tick box or a choice dot is measured by its label
// (the label is what the finger taps). SVG parts of the drawing are not counted: they are the drawing itself, not controls.
const smallTargets = page => page.evaluate(() => {
  const out = [];
  const seen = new Set();
  const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ' "' + (el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 30) + '"';
  for (let el of document.querySelectorAll('button, select, input, textarea, a[href], [role=button]')) {
    if (el.closest('svg')) continue;
    if (el.matches('input[type=checkbox], input[type=radio]')) el = el.closest('label') || el;
    if (seen.has(el)) continue;
    seen.add(el);
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.height < 43.5) out.push(`${name(el)} is ${Math.round(r.height * 10) / 10} px high`);
  }
  return out;
});

for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
  test.describe(`V2 (R5): tap targets at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('every tap target is at least 44 px high on all ten steps and in About this plan, and nothing is wider than the screen', async ({ page }) => {
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(String(e)));
      await loadGolden(page);
      const small = [];
      for (let n = 0; n < 10; n++) {
        await page.evaluate(step => go(step), n);
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const s of await smallTargets(page)) small.push(`step ${n + 1}: ${s}`);
        // works at this width: the page itself never scrolls sideways (bars that scroll inside themselves are fine)
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `step ${n + 1} fits ${viewport.width} px`).toBeLessThanOrEqual(viewport.width);
      }
      // the panel can be made bigger and hidden: its handle is a tap target in every size
      for (let i = 0; i < 3; i++) { await page.locator('#handle').click(); for (const s of await smallTargets(page)) small.push(`panel size ${i + 1}: ${s}`); }
      await page.locator('#aboutBtn').click();
      await expect(page.locator('#aboutBox')).toBeVisible();
      for (const s of await smallTargets(page)) small.push(`About this plan: ${s}`);
      expect([...new Set(small)], 'tap targets under 44 px').toEqual([]);
      expect(pageErrors, 'no page errors').toEqual([]);
    });
  });
}
