// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 29 (audit A6): About date and property type, typed-box controls, and the crossing-warning gate.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

const failSaves = page => page.evaluate(() => {
  const o = Storage.prototype.setItem; window.__o = o; window.__noSave = true;
  Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
});
const fixSaves = page => page.evaluate(() => { window.__noSave = false; Storage.prototype.setItem = window.__o; });

test('About Save with a refused date and a refused property type: neither is kept and "Details saved" is not said', async ({ page }) => {
  await loadGolden(page);
  const before = await page.evaluate(() => ({ date: D.info.date, type: D.info.type }));
  await page.evaluate(() => openAbout(false));
  await failSaves(page);
  await page.evaluate(() => {
    const date = document.querySelector('#aboutBox input[data-info="date"]'), type = document.querySelector('#aboutBox select[data-info="type"]');
    date.value = '2026-01-05'; date.dispatchEvent(new Event('input', { bubbles: true }));
    type.value = 'Flat'; type.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Details saved');
  expect(await page.evaluate(() => ({ date: D.info.date, type: D.info.type }))).toEqual(before);
  await fixSaves(page);
});

test('positive control: a typed box that is saved after a refused keystroke keeps the second value on disk', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  await page.evaluate(() => { const el = document.createElement('input'); el.value = 'refused'; el.dataset.info = 'house'; document.body.appendChild(el); el.dispatchEvent(new Event('input', { bubbles: true })); el.remove(); });
  await fixSaves(page);
  await page.evaluate(() => { const el = document.createElement('input'); el.value = 'Kept 42'; el.dataset.info = 'house'; document.body.appendChild(el); el.dispatchEvent(new Event('input', { bubbles: true })); el.remove(); });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.house)).toBe('Kept 42');
});

test('the crossing warning is not shown after a change that was not saved, and is shown after one that was', async ({ page }) => {
  await loadGolden(page);
  // two walls that cross, put into the plan directly (no change), against a "before" with no crossing
  const before = await page.evaluate(() => snapshot());
  await page.evaluate(() => {   // a new wall that crosses the first wall, added to the plan directly (not through a change)
    const w0 = JSON.stringify(P().walls[0]);
    P().nodes.push({ id: 9001, x: 125, y: 10000 }, { id: 9002, x: 125, y: -10000 });
    P().walls.push({ ...JSON.parse(w0), id: 9003, a: 9001, b: 9002 });
  });
  const toasts = [];
  await page.evaluate(() => { window.__toasts = []; window.__realToast = toast; window.toast = m => window.__toasts.push(m); });
  await page.evaluate(b => { lastChangeOk = false; editCheck({ edit: 'wall', before: b }); }, before);
  expect(await page.evaluate(() => window.__toasts.filter(m => m.includes('cross')))).toEqual([]);
  await page.evaluate(b => { lastChangeOk = true; editCheck({ edit: 'wall', before: b }); }, before);
  expect(await page.evaluate(() => window.__toasts.filter(m => m.includes('cross')).length)).toBe(1);
  await page.evaluate(() => { window.toast = window.__realToast; });
});
