// Project VDRW. Version 1.2.0. Date 2026-12-17. Change CHG-VDRW-20261217-001.
// Purpose: browser tests for the Astro layer (layer 2) at 360 x 740 and 390 x 844 (phone) and 999 x 700 (the widest phone screen;
// 1.2.1, owner rule V1: the app is hidden at 1000 px and more, so the earlier 1366 x 768 laptop run became this one). 1.3.0: on by default (a tick box); shows the 12
// arcs; a tap on a sign shows its line; the ring does not turn with North; the setting survives a reload; an old drawing loads
// unchanged; layer 1 is identical on and off; labels are at least 12 px; a refused save rolls the switch back with no success message.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');

const CAPTION = "Astro layer: owner's Astro Vastu table (source not published)";
const STEP_CHAKRA = 5;          // "Step 6: North" is the chakra step (stepNo 5)

// Layer 1 only: every top-level element of the chakra that is not part of the Astro ring (its arcs, ticks, edges and labels).
const layer1Html = page => page.evaluate(() => [...svg.children]
  .filter(e => !e.hasAttribute('data-astro') && !e.hasAttribute('data-astro-label') && e.getAttribute('stroke') !== '#6b4f9e')
  .map(e => e.outerHTML).join(''));

async function openChakra(page) {
  await loadGolden(page);
  await page.evaluate(n => go(n), STEP_CHAKRA);
  await expect(page.locator('#board circle').first()).toBeAttached();
}

for (const [name, viewport] of [['360 x 740 phone', { width: 360, height: 740 }], ['390 x 844 phone', { width: 390, height: 844 }], ['999 x 700 widest phone screen', { width: 999, height: 700 }]]) {
  test.describe(`Astro layer at ${name}`, () => {
    test.use({ viewport });

    test('the golden drawing is ready for the chakra (centre and North confirmed)', async ({ page }) => {
      await loadGolden(page);
      expect(await page.evaluate(() => ready())).toBe(true);
    });

    test('the layer is on by default: 12 arcs, 12 slice lines, the box ticked and the owner caption', async ({ page }) => {
      await openChakra(page);
      await expect(page.locator('#board path[data-astro]')).toHaveCount(12);
      await expect(page.locator('#board line[data-astro-spoke]')).toHaveCount(12);
      await expect(page.locator('#side input[data-astro-on]')).toBeChecked();
      await expect(page.locator('#side input[data-zones16]')).toBeChecked();
      await expect(page.locator('#side')).toContainText(CAPTION);
    });

    test('unticking a box hides that chakra only, and the choice survives a reload', async ({ page }) => {
      await openChakra(page);
      await page.locator('#side input[data-zones16]').click();
      await expect(page.locator('#board [data-layer="z16"]')).toHaveCount(0);
      await expect(page.locator('#board path[data-astro]')).toHaveCount(12);
      await page.reload();
      await page.evaluate(n => go(n), STEP_CHAKRA);
      expect(await page.evaluate(() => D.zones16)).toBe(false);
      await expect(page.locator('#board [data-layer="z16"]')).toHaveCount(0);
    });

    test('layer 1 (the 16 zones, the 32 gates and the centre) is identical with the layer on and off', async ({ page }) => {
      await openChakra(page);
      const on = await layer1Html(page);
      await page.locator('#side input[data-astro-on]').click();
      await expect(page.locator('#board path[data-astro]')).toHaveCount(0);
      const off = await layer1Html(page);
      expect(on).toBe(off);
      expect(off.length).toBeGreaterThan(1000);
    });

    test('a tap on a sign shows its zone, padas and degrees on one line, and saves nothing', async ({ page }) => {
      await openChakra(page);
      const before = await page.evaluate(() => localStorage.getItem(KEY));
      // a real tap at a point inside the Aries arc (its middle, 95.625 degrees, at 1.14 R from the centre)
      const p = await page.evaluate(() => {
        const base = svg.querySelector('circle'), cx = +base.getAttribute('cx'), cy = +base.getAttribute('cy'), R = +base.getAttribute('r');
        const a = 95.625 * Math.PI / 180, r = 1.14 * R, m = svg.getScreenCTM();
        return { x: m.a * (cx + r * Math.sin(a)) + m.e, y: m.d * (cy - r * Math.cos(a)) + m.f };
      });
      await page.mouse.click(p.x, p.y);
      await expect(page.locator('#astroLine')).toHaveText('Aries: zone East/ESE. Padas E4, E5, E6. 78.75 to 112.5 degrees (compass).');
      expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(before);
    });

    test('a keyboard user can choose a sign from the list and read the same line (saves nothing)', async ({ page }) => {
      await openChakra(page);
      const before = await page.evaluate(() => localStorage.getItem(KEY));
      await page.locator('#astroSign').selectOption('7');
      await expect(page.locator('#astroLine')).toHaveText('Scorpio: zone South/SSW. Padas S5, S6, S7. 180 to 213.75 degrees (compass).');
      expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(before);
    });

    test('the ring stays in compass directions when North changes (as the 16 labels do)', async ({ page }) => {
      await openChakra(page);
      const arcs = () => page.evaluate(() => [...document.querySelectorAll('#board path[data-astro]')].map(p => p.getAttribute('d')).join('#'));
      const labels = () => page.evaluate(() => [...document.querySelectorAll('#board text[data-astro-label]')].map(t => t.textContent).join('|'));
      // wait until the ring is drawn before the baseline is read (the page redraws after the switch)
      await expect(page.locator('#board path[data-astro]')).toHaveCount(12);
      const a0 = await arcs(), l0 = await labels();
      await page.evaluate(() => setNorth(45));
      expect(await arcs()).toBe(a0);
      expect(await labels()).toBe(l0);
      expect(await page.evaluate(() => D.north)).toBe(45);
    });

    test('every sign label is at least 12 px on screen (or is its symbol, with the name on tap)', async ({ page }) => {
      await openChakra(page);
      const sizes = await page.evaluate(() => {
        const scale = svg.getScreenCTM().a;
        return [...document.querySelectorAll('#board text[data-astro-label]')].map(t => ({ px: +t.getAttribute('font-size') * scale, text: t.textContent }));
      });
      expect(sizes.length).toBe(12);
      for (const s of sizes) expect(s.px, s.text).toBeGreaterThanOrEqual(11.9);
    });

    test('an old drawing (saved before 1.2.0) opens, and opening the chakra writes no new setting', async ({ page }) => {
      await openChakra(page);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)));
      expect('astro' in saved).toBe(false);
      expect('zones16' in saved).toBe(false);
    });

    test('a refused save rolls the tick box back and says nothing was changed (no success message)', async ({ page }) => {
      await openChakra(page);
      await page.evaluate(() => {
        window.__orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { if (k === KEY) throw new Error('quota'); return window.__orig.call(this, k, v); };
      });
      await page.locator('#side input[data-astro-on]').click();
      await expect(page.locator('#toast')).toContainText('could not be saved');
      await expect(page.locator('#toast')).not.toContainText(/saved\.|Saved/);
      expect(await page.evaluate(() => D.astro !== false)).toBe(true);
      await expect(page.locator('#side input[data-astro-on]')).toBeChecked();
      await expect(page.locator('#board path[data-astro]')).toHaveCount(12);
      await page.evaluate(() => { Storage.prototype.setItem = window.__orig; });
    });

    test('switching the layer off removes the ring and the tap line, and saves the switch as off', async ({ page }) => {
      await openChakra(page);
      await page.locator('#board path[data-astro="3"]').first().dispatchEvent('click');
      await expect(page.locator('#astroLine')).toBeAttached();
      await page.locator('#side input[data-astro-on]').click();
      expect(await page.locator('#board [data-astro]').count()).toBe(0);
      await expect(page.locator('#astroLine')).toHaveCount(0);
      expect(await page.evaluate(() => D.astro)).toBe(false);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).astro)).toBe(false);
    });

    test('the report (print) carries the caption, the ring and a legible sign legend (no small labels)', async ({ page }) => {
      await openChakra(page);
      await page.evaluate(() => report());
      await expect(page.locator('#sheet')).toContainText(CAPTION);
      expect(await page.locator('#sheet svg path[data-astro]').count()).toBe(12);
      // the ring carries no text in the report: its labels would be scaled down with the sheet
      expect(await page.locator('#sheet svg text[data-astro-label]').count()).toBe(0);
      // the legend lists the 12 signs, each cell at 12 px or more as laid out on this screen
      const legend = await page.evaluate(() => ({
        rows: document.querySelectorAll('#sheet table.astro-legend tr').length - 1,
        px: Math.min(...[...document.querySelectorAll('#sheet table.astro-legend td')].map(td => parseFloat(getComputedStyle(td).fontSize))),
      }));
      expect(legend.rows).toBe(12);
      expect(legend.px).toBeGreaterThanOrEqual(12);
    });
  });
}
