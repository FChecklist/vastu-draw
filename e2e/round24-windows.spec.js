// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 24 of audit A (windows and photo restore).
// Purpose: two REAL pages on the same origin share one saved drawing, like two browser windows.
//   - M1: a second window that is hidden or closed must not make the first window read-only (its last save wrote the same drawing).
//   - M2: a drawing that cannot be saved (a full device) puts the previous photo set back and never says "opened" or "cleared".
const { test, expect } = require('@playwright/test');
const { loadGolden, fixture } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const photoIds = page => page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).sort().join());

// The first window edits and saves; it must still be writable and its saved copy must hold the edit.
async function firstWindowStillEdits(first) {
  await first.evaluate(() => { D.info.client = 'Edited by the first window'; });
  expect(await first.evaluate(() => save())).toBe(true);
  expect(await first.evaluate(() => readOnly)).toBe(false);
  expect(await first.evaluate(() => localStorage.getItem(KEY))).toContain('Edited by the first window');
}

// A second window that was opened, then the first window saved a change, then the second window is hidden: it must not write the stale copy back.
test('M1: a stale second window that is hidden does not write its old copy over the first window\'s newer save', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 } });
  const first = await ctx.newPage(); await loadGolden(first);
  const second = await ctx.newPage(); await second.goto('/index.html');
  await expect.poll(() => second.evaluate(() => D && D.info !== undefined)).toBe(true);
  await first.evaluate(() => { D.info.client = 'Newer from the first window'; save(); });
  await second.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  await first.waitForTimeout(300);
  expect(await first.evaluate(() => localStorage.getItem(KEY))).toContain('Newer from the first window');
  await firstWindowStillEdits(first);
  await ctx.close();
});

for (const how of ['hidden', 'closed']) {
  test(`M1: a second window that is ${how} does not make the first window read-only`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 } });
    const first = await ctx.newPage(); await loadGolden(first);   // loadGolden opens the page and saves the golden drawing once
    const second = await ctx.newPage(); await second.goto('/index.html');   // boots with the saved drawing
    await expect.poll(() => second.evaluate(() => D && D.info !== undefined)).toBe(true);
    if (how === 'hidden') {   // a real hidden window: the page reports visibility as hidden, then the browser fires visibilitychange (flush() runs on it)
      await second.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
        dispatchEvent(new Event('pagehide'));
      });
    } else await second.close();   // a closed window: the browser sends pagehide while it goes away
    await first.waitForTimeout(300);
    await firstWindowStillEdits(first);
    await ctx.close();
  });
}

test('M2: a drawing that cannot be saved puts the photos back, and the open is not shown as done', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { D.info.client = 'Stored one'; save(); });   // the saved copy now differs from the file that is opened next
  await page.evaluate(async PNG => { await photoStore.apply([{ op: 'put', row: { id: 'keep1', floor: 'f1', stage: 'before', at: 'w1', src: PNG } }]); }, PNG);
  expect(await photoIds(page)).toBe('keep1');
  await page.evaluate(() => { // a full device: the saved drawing cannot be written
    const o = Storage.prototype.setItem; window.__noSave = true;
    Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
  });
  page.on('dialog', d => d.accept());
  const text = fixture('golden-plan.draw');
  await page.evaluate(async txt => { await openFile({ text: async () => txt }); }, text);
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Drawing opened');
  expect(await photoIds(page)).toBe('keep1');                                  // the photos are back
  await page.evaluate(() => { window.__noSave = false; });
});

test('M2: a New drawing that cannot be saved keeps the photos', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { D.info.client = 'Stored two'; save(); });
  await page.evaluate(async PNG => { await photoStore.apply([{ op: 'put', row: { id: 'keep2', floor: 'f1', stage: 'before', at: 'w1', src: PNG } }]); }, PNG);
  await page.evaluate(() => {
    const o = Storage.prototype.setItem; window.__noSave = true;
    Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
  });
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await page.locator('#side button[data-new]').click();
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await photoIds(page)).toBe('keep2');
  await page.evaluate(() => { window.__noSave = false; });
});

// Floor removal: a drawing save that fails must put the floor back in memory, not only on disk.
test('removing a floor when its drawing cannot be saved keeps the floor in memory and its photo', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await page.evaluate(() => { addFloor(false); });
  await page.evaluate(() => save());
  const floorsBefore = await page.evaluate(() => D.floors.length);
  await page.evaluate(async PNG => { await photoStore.apply([{ op: 'put', row: { id: 'fl1', floor: D.fid, stage: 'before', at: 'w1', src: PNG } }]); }, PNG);
  await page.evaluate(() => { // a full device: the drawing cannot be written
    const o = Storage.prototype.setItem; window.__noSave = true;
    Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
  });
  await page.evaluate(() => removeFloor());
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.floors.length)).toBe(floorsBefore);      // the floor is still shown
  expect(await photoIds(page)).toContain('fl1');                               // its photo is back
  await page.evaluate(() => { window.__noSave = false; });
  await page.evaluate(() => save());                                           // a later save keeps the floor
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).floors.length)).toBe(floorsBefore);
});
