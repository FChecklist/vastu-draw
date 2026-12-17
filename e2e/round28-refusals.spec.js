// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 28 (audit A5): a refused save never reads as success, and the typed boxes and the photo message are tested.
const { test, expect } = require('@playwright/test');
const { loadGolden, fixture } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

const failSaves = page => page.evaluate(() => {
  const o = Storage.prototype.setItem; window.__o = o; window.__noSave = true;
  Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
});
const fixSaves = page => page.evaluate(() => { window.__noSave = false; Storage.prototype.setItem = window.__o; });
const savedInfo = page => page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info);
// types a value into a box the app reads by a data attribute: attr is e.g. ['info','house'] or ['declination', ''] or ['comment','w1']
const typeInto = (page, [attr, val]) => page.evaluate(([attr, val]) => {
  const el = document.createElement('input'); el.value = 'refused value'; el.dataset[attr] = val;
  document.body.appendChild(el); el.dispatchEvent(new Event('input', { bubbles: true })); el.remove();
}, [attr, val]);

test('About Save with a refused save: the typed client is taken back and "Details saved" is not said', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => openAbout(false));
  await failSaves(page);
  await page.locator('#aboutBox input[data-info="client"]').fill('Refused client');
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Details saved');
  expect(await page.evaluate(() => D.info.client)).toBe('Test Client');
  expect((await savedInfo(page)).client).toBe('Test Client');
  await fixSaves(page);
});

test('house, notes, declination and a comment: a refused typed value is taken back in memory and on disk', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  const before = await page.evaluate(() => ({ house: D.info.house, notes: D.info.notes, decl: D.info.declination ?? '', note: (D.marks.w1 || {}).note ?? '' }));
  await typeInto(page, ['info', 'house']);
  expect(await page.evaluate(() => D.info.house)).toBe(before.house);
  await typeInto(page, ['info', 'notes']);
  expect(await page.evaluate(() => D.info.notes)).toBe(before.notes);
  await typeInto(page, ['declination', '']);
  expect(await page.evaluate(() => D.info.declination ?? '')).toBe(before.decl);
  await typeInto(page, ['comment', 'w1']);
  expect(await page.evaluate(() => (D.marks.w1 || {}).note ?? '')).toBe(before.note);
  expect(JSON.stringify(await savedInfo(page))).not.toContain('refused value');
  await fixSaves(page);
});

test('deleting a wall that cannot be saved: the wall is back and the refusal is not replaced by "Wall deleted"', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(2));
  const wall = await page.evaluate(() => P().walls[0].id), walls = await page.evaluate(() => P().walls.length);
  await failSaves(page);
  await page.evaluate(wall => { sel = { t: 'wall', id: wall }; editDelete(); }, wall);
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Wall deleted');
  expect(await page.evaluate(() => P().walls.length)).toBe(walls);
  await fixSaves(page);
});

test('a photo that cannot be put back after a refused save says the photos may be out of step', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await page.evaluate(() => { D.info.client = 'Stored one'; save(); });   // the saved copy differs from the file opened next
  await page.evaluate(async PNG => { await photoStore.apply([{ op: 'put', row: { id: 'keepX', floor: 'f1', stage: 'before', at: 'w1', src: PNG } }]); }, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
  await failSaves(page);
  await page.evaluate(() => { photoStore.rawReplace = async () => { throw new Error('database down'); }; });
  await page.evaluate(async txt => { await openFile({ text: async () => txt }); }, fixture('golden-plan.draw'));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).toContainText('out of step');
  await page.evaluate(() => { delete photoStore.rawReplace; });
  await fixSaves(page);
});
