// Project VDRW. Plan items VD-02, VD-03, VD-04. Date 2026-12-31.
// Purpose: saved clients survive a reload and delete asks first; an item is resized and turned by finger and Undo works;
// Back goes one step and a reload keeps the step.
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');

test('three jobs are kept, survive a reload, and delete asks first', async ({ page }) => {
  await loadGolden(page);
  for (const name of ['Asha', 'Bimal', 'Chitra']) {
    await page.evaluate(n => { delete D.info.jobId; change(() => { D.info.client = n; }); }, name);
    await page.evaluate(() => Clients.keep());
  }
  await page.reload();
  await page.evaluate(() => go(0));
  await page.locator('#clientsBtn').click();
  await expect(page.locator('#clientsBox .job')).toHaveCount(3);
  const asked = page.waitForEvent('dialog').then(d => d.dismiss());
  await page.locator('#clientsBox .job', { hasText: 'Bimal' }).locator('[data-job="delete"]').click();
  await asked;
  await expect(page.locator('#clientsBox .job')).toHaveCount(3);
  page.once('dialog', d => d.accept());
  await page.locator('#clientsBox .job', { hasText: 'Bimal' }).locator('[data-job="delete"]').click();
  await expect(page.locator('#clientsBox .job')).toHaveCount(2);
  page.on('dialog', d => d.accept());
  await page.locator('#clientsBox .job', { hasText: 'Asha' }).locator('[data-job="open"]').click();
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Asha');
});

test('"Start again" keeps the job in My clients', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.info.client = 'Devi'; }); draw(); });
  page.once('dialog', d => d.accept());
  await page.locator('#startAgain').click();
  await expect.poll(() => page.evaluate(() => P().walls.length)).toBe(0);
  await page.locator('#clientsBtn').click();
  await expect(page.locator('#clientsBox .job')).toContainText('Devi');
});

test('an item is resized and turned by finger, and Undo puts it back', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { go(3); editing = true; const it = D.items[0]; change(() => { it.rot = 0; it.l = 6; it.w = 4; }); sel = { t: 'item', id: it.id }; draw(); fit(); });
  const item = () => page.evaluate(() => { const i = D.items[0]; return { l: i.l, w: i.w, rot: i.rot }; });
  const corner = await page.evaluate(() => ({ x: D.items[0].x + 3 * D.perFt, y: D.items[0].y + 2 * D.perFt, perFt: D.perFt }));
  await pointerDrag(page, 'touch', await screenOf(page, corner), await screenOf(page, { x: corner.x + corner.perFt, y: corner.y + corner.perFt }));
  expect(await item()).toEqual({ l: 8, w: 6, rot: 0 });
  const dot = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y - D.items[0].w * D.perFt / 2 - 34 / scale(), cx: D.items[0].x, cy: D.items[0].y }));
  await pointerDrag(page, 'touch', await screenOf(page, dot), await screenOf(page, { x: dot.cx + (dot.cy - dot.y), y: dot.cy }));
  expect((await item()).rot).toBe(90);
  await page.evaluate(() => travel(past, future));
  await page.evaluate(() => travel(past, future));
  expect(await item()).toEqual({ l: 6, w: 4, rot: 0 });
});

test('Back goes one step, closes an open sheet, and a reload keeps the step', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { go(1); go(2); go(3); });
  await page.goBack();
  await expect.poll(() => page.evaluate(() => stepNo)).toBe(2);
  await page.evaluate(() => Clients.show());
  await expect(page.locator('#clientsBox')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#clientsBox')).toBeHidden();
  expect(await page.evaluate(() => stepNo)).toBe(2);
  await page.reload();
  await expect.poll(() => page.evaluate(() => stepNo)).toBe(2);
});

test('the file being read comes back after a reload, and is forgotten after Cancel', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => PlanReader.open(new File(['0\nSECTION\n'], 'plan.dwg')));
  await expect(page.locator('#reader')).toBeVisible();
  await page.reload();
  await expect(page.locator('#reader')).toContainText('DWG cannot be read');
  await page.locator('#reader [data-r="cancel"]').click();
  await page.reload();
  await expect(page.locator('#reader')).toBeHidden();
});

// Audit of PR 84 (31 Dec): the question says the job is kept, "Cancel" keeps nothing, and an older file does not overwrite a newer saved job.
test('"Start again" says the job is kept, and cancelling keeps nothing', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.info.client = 'Esha'; }); draw(); });
  let asked = '';
  page.once('dialog', d => { asked = d.message(); d.dismiss(); });
  await page.locator('#startAgain').click();
  expect(asked).toContain('stays in My clients');
  expect(asked).toContain('removed from the screen');
  expect(await page.evaluate(async () => (await Clients.list()).length)).toBe(0);
});

test('an older drawing of a saved client is kept beside the newer job, not over it', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { change(() => { D.info.client = 'Farah'; D.info.house = '7'; }); });
  await page.evaluate(() => Clients.keep());
  const older = await page.evaluate(() => Clients.take().file);
  await page.evaluate(() => { change(() => { D.info.house = '12'; }); });
  await page.evaluate(() => Clients.keep());
  page.on('dialog', d => d.accept());
  await page.evaluate(async txt => { const data = JSON.parse(txt); delete data.drawing.info.jobSaved; await openFile({ text: async () => JSON.stringify(data) }); }, older);
  await page.evaluate(() => Clients.keep());
  expect(await page.evaluate(async () => (await Clients.list()).map(j => JSON.parse(j.file).drawing.info.house || '').sort())).toEqual(['12', '7']);
});

test('resizing does not cut a side that was already longer than 60 feet', async ({ page }) => {
  await loadGolden(page);
  const l = await page.evaluate(() => {
    go(3); editing = true; const it = D.items[0]; change(() => { it.rot = 0; it.l = 80; it.w = 4; }); sel = { t: 'item', id: it.id }; draw();
    const corner = { x: it.x + 40 * D.perFt, y: it.y + 2 * D.perFt }, d = editGrab(corner);
    editDrag(d, { x: corner.x, y: corner.y + D.perFt }); return D.items[0].l;
  });
  expect(l).toBe(80);
});

