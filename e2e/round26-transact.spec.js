// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 26: every change goes through transact (one rule for memory, disk and photos).
// Purpose: one quota-failure test per path. Each asserts the memory state, the saved copy on disk, the stored photos and the one message.
const { test, expect } = require('@playwright/test');
const { loadGolden, fixture } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const photoIds = page => page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).sort().join());
const savedClient = page => page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client);
const memClient = page => page.evaluate(() => D.info.client);
const putPhoto = (page, id) => page.evaluate(async ({ id, PNG }) => { await photoStore.apply([{ op: 'put', row: { id, floor: D.fid, stage: 'before', at: 'w1', src: PNG } }]); }, { id, PNG });
// a full device: every save of the drawing fails until restored
const failSaves = page => page.evaluate(() => {
  const o = Storage.prototype.setItem; window.__o = o; window.__noSave = true;
  Storage.prototype.setItem = function (k, v) { if (window.__noSave && k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
});
const fixSaves = page => page.evaluate(() => { window.__noSave = false; Storage.prototype.setItem = window.__o; });
const saveClient = (page, name) => page.evaluate(n => change(() => { D.info.client = n; }), name);

test('edit: a change that cannot be saved is undone in memory and on disk', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  await page.evaluate(() => change(() => { D.info.client = 'Not saved edit'; }));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Test Client');
  expect(await savedClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('undo: a step back that cannot be saved leaves the drawing and the Redo list as they were', async ({ page }) => {
  await loadGolden(page);
  await saveClient(page, 'Edited once');
  await failSaves(page);
  const before = await page.evaluate(() => ({ past: past.length, future: future.length }));
  await page.evaluate(() => travel(past, future));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Edited once');
  expect(await savedClient(page)).toBe('Edited once');
  expect(await page.evaluate(() => ({ past: past.length, future: future.length }))).toEqual(before);
  await fixSaves(page);
});

test('undo with photos: a step back that cannot be saved keeps the photos and the drawing', async ({ page }) => {
  await loadGolden(page);                          // the drawing before the golden one has no photos kept for Undo
  await putPhoto(page, 'p1');
  await saveClient(page, 'Edited once');           // Undo 1 goes to the golden drawing (no photos swap)
  await page.evaluate(() => travel(past, future));
  expect(await memClient(page)).toBe('Test Client');
  page.on('dialog', d => d.accept());
  await failSaves(page);
  await page.evaluate(() => travel(past, future)); // Undo 2 goes to the drawing whose photos were kept (a photos swap)
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Test Client');
  expect(await photoIds(page)).toBe('p1');         // the photos are the ones this drawing had
  expect(await savedClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('New drawing: a new drawing that cannot be saved keeps the old drawing, its photos and the saved copy', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await putPhoto(page, 'keep1');
  await saveClient(page, 'Keep this');
  await failSaves(page);
  await page.evaluate(() => go(9));
  await page.locator('#side button[data-new]').click();
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Keep this');
  expect(await savedClient(page)).toBe('Keep this');
  expect(await photoIds(page)).toBe('keep1');
  await fixSaves(page);
});

test('Open a file: a file that cannot be saved is not opened, and nothing else changes', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await saveClient(page, 'Stored one');
  await putPhoto(page, 'keep2');
  await failSaves(page);
  await page.evaluate(async txt => { await openFile({ text: async () => txt }); }, fixture('golden-plan.draw'));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Drawing opened');
  expect(await memClient(page)).toBe('Stored one');
  expect(await savedClient(page)).toBe('Stored one');
  expect(await photoIds(page)).toBe('keep2');
  await fixSaves(page);
});

test('a plan read from a picture that cannot be saved is not shown', async ({ page }) => {
  await loadGolden(page);
  await failSaves(page);
  await page.evaluate(() => { const plan = JSON.parse(snapshot()); plan.info.client = 'From the picture'; loadDrawing(plan); });
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await memClient(page)).toBe('Test Client');
  expect(await savedClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('switching floor that cannot be saved keeps the floor shown', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await page.evaluate(() => addFloor(false));
  await expect(page.locator('#toast')).toContainText('floor added');
  const newFid = await page.evaluate(() => D.fid), firstFid = await page.evaluate(() => D.floors[0].fid);
  const floors = await page.evaluate(() => D.floors.length);   // the other floors (the open one is D itself)
  await failSaves(page);
  await page.evaluate(f => switchFloor(f), firstFid);
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.fid)).toBe(newFid);
  expect(await page.evaluate(() => D.floors.length)).toBe(floors);
  await fixSaves(page);
});

test('adding a floor that cannot be saved adds nothing', async ({ page }) => {
  await loadGolden(page);
  const floors = await page.evaluate(() => D.floors.length);
  await failSaves(page);
  await page.evaluate(() => addFloor(false));
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.floors.length)).toBe(floors);
  expect(await memClient(page)).toBe('Test Client');
  await fixSaves(page);
});

test('removing a floor that cannot be saved keeps the floor and its photo, in memory and on disk', async ({ page }) => {
  page.on('dialog', d => d.accept());
  await loadGolden(page);
  await page.evaluate(() => addFloor(false));
  await page.evaluate(() => save());
  const floors = await page.evaluate(() => D.floors.length);
  await putPhoto(page, 'fl1');
  await failSaves(page);
  await page.evaluate(() => removeFloor());
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await page.evaluate(() => D.floors.length)).toBe(floors);
  expect(await photoIds(page)).toContain('fl1');
  await fixSaves(page);
  await page.evaluate(() => save());
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).floors.length)).toBe(floors);
});
