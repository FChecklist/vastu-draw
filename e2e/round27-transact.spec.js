// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 27: the writers that were not routed (scope, north, readings, stage, typed boxes).
// Each refused save (a full device) must leave the memory and the saved copy as they were, and show one message that is true.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

const memClient = page => page.evaluate(() => D.info.client);
const savedClient = page => page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client);
const failSaves = page => page.evaluate(() => {
  const o = Storage.prototype.setItem; window.__o = o; window.__noSave = true;
  Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
});
const fixSaves = page => page.evaluate(() => { window.__noSave = false; Storage.prototype.setItem = window.__o; });

test('a typed client name that cannot be saved is taken back, in memory and on disk', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  await page.evaluate(() => {
    const el = document.createElement('input'); el.dataset.info = 'client'; el.value = 'Typed but refused';
    document.body.appendChild(el); el.dispatchEvent(new Event('input', { bubbles: true })); el.remove();
  });
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Test Client');
  expect(await savedClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('a north setting that cannot be saved is not kept', async ({ page }) => {
  await loadGolden(page);
  const north = await page.evaluate(() => D.north);
  await failSaves(page);
  await page.evaluate(() => setNorth(77));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.north)).toBe(north);
  await fixSaves(page);
});

test('a scope choice that cannot be saved is not kept', async ({ page }) => {
  await loadGolden(page);
  const scope = await page.evaluate(() => D.scope);
  await failSaves(page);
  await page.evaluate(() => {
    const el = document.createElement('button'); el.dataset.scope = 'building'; document.body.appendChild(el);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true })); el.remove();
  });
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.scope)).toBe(scope);
  await fixSaves(page);
});

test('a compass reading that cannot be saved is not kept', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  await page.evaluate(() => takeReading('in0', '123'));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => (D.info.readings || [])[0] || '')).not.toBe('123');
  await fixSaves(page);
});

test('a stage change that cannot be saved keeps the stage, its objects and the Undo list, and shows no success', async ({ page }) => {
  await loadGolden(page);
  const stage = await page.evaluate(() => D.stage || 'before');
  const undo = await page.evaluate(() => past.length);
  await failSaves(page);
  await page.evaluate(() => switchStage('after'));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('starts as a copy');
  expect(await page.evaluate(() => D.stage || 'before')).toBe(stage);
  expect(await page.evaluate(() => past.length)).toBe(undo);
  expect(await savedClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('an edit whose change throws is taken back and said so', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => change(() => { D.info.client = 'half done'; throw new Error('boom'); }));
  await expect(page.locator('#toast')).toContainText('could not be made');
  expect(await memClient(page)).toBe('Test Client');
});
