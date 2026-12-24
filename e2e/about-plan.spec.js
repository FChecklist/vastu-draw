// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: "About this plan" form (client, house/flat number, property type, date, astrologer) feeding the report header.
//   - "Draw it myself" goes straight to step 2 (1.3.0: client details are asked at the Report step, with the About button on every step)
//   - values show in the report header, stay after a reload, and survive saving to a .draw file and opening it again
//   - the date can be changed; if none was typed, today is used (an old saved drawing has no date and still opens)
//   - skipping leaves "-" in the header; the Report step warns when the names are empty
//   - the privacy notice names these fields
// Names below are made up.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

const header = page => page.evaluate(() => { report(); return document.querySelector('#sheet p').innerText; });

test('Draw it myself goes to the drawing; the About form saved values reach the report header and survive reload', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(0));
  await page.locator('button[data-manual]').tap();
  await expect(page.locator('#aboutBox')).toBeHidden();
  expect(await page.evaluate(() => stepNo), 'the drawing step is open').toBe(1);
  await page.locator('#aboutBtn').tap();
  const box = page.locator('#aboutBox');
  await box.locator('input[data-info="client"]').fill('Asha Test');
  await box.locator('input[data-info="house"]').fill('14C');
  await box.locator('select[data-info="type"]').selectOption('Flat');
  await box.locator('input[data-info="date"]').fill('2026-03-15');
  await box.locator('input[data-info="expert"]').fill('Dr Example');
  await box.locator('button[data-about="save"]').tap();
  await expect(page.locator('#aboutBox')).toBeHidden();
  // report() needs a closed room; draw a square on the plan data directly
  await page.evaluate(() => { [[0, 0, 300, 0], [300, 0, 300, 300], [300, 300, 0, 300], [0, 300, 0, 0]].forEach(([a, b, c, d]) => addWall({ x: a, y: b }, { x: c, y: d })); });
  const h = await header(page);
  expect(h).toContain('Asha Test'); expect(h).toContain('14C'); expect(h).toContain('Flat'); expect(h).toContain('Dr Example');
  expect(h).toContain('15/3/2026');
  await page.reload();
  expect(await page.evaluate(() => D.info.client + '|' + D.info.date + '|' + D.info.expert)).toBe('Asha Test|2026-03-15|Dr Example');
});

test('the About button is in the top bar on every step and opens the same form', async ({ page }) => {
  await page.goto('/index.html');
  for (const n of [0, 4, 9]) {
    await page.evaluate(s => go(s), n);
    await expect(page.locator('#aboutBtn')).toBeVisible();
  }
  await page.locator('#aboutBtn').tap();
  await expect(page.locator('#aboutBox input[data-info="client"]')).toBeVisible();
  await page.locator('#aboutBox button[data-about="skip"]').tap();
  await expect(page.locator('#aboutBox')).toBeHidden();
  expect(await page.evaluate(() => D.info.date || ''), 'Skip does not store a date').toBe('');
});

test('no date typed: the report shows today; a saved drawing from 1.0.8 (no date) opens and reports', async ({ page }) => {
  await loadGolden(page);
  expect(await page.evaluate(() => 'date' in D.info)).toBe(false);
  const h = await header(page);
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-IN'));
  expect(h).toContain('Test Client'); expect(h).toContain('Test Expert'); expect(h).toContain(today);
  // a bad date is ignored, not printed
  await page.evaluate(() => { D.info.date = '2026-02-31'; });
  expect(await header(page)).toContain(today);
});

test('skipped form leaves "-" in the header, and the Report step warns', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { [[0, 0, 300, 0], [300, 0, 300, 300], [300, 300, 0, 300], [0, 300, 0, 0]].forEach(([a, b, c, d]) => addWall({ x: a, y: b }, { x: c, y: d })); go(9); });
  await expect(page.locator('#side .warn')).toContainText('no client name and no astrologer name');
  const h = await header(page);
  expect(h).toContain('Client: -'); expect(h).toContain('expert: -');
  await page.evaluate(() => { D.info.client = 'X'; D.info.expert = 'Y'; go(9); });
  await expect(page.locator('#side .warn')).toHaveCount(0);
});

test('the date and names are kept in the .draw file and come back when it is opened', async ({ page }) => {
  await page.goto('/index.html');
  const back = await page.evaluate(async () => {
    D.info.client = 'Asha Test'; D.info.date = '2026-03-15'; D.info.expert = 'Dr Example';
    const text = JSON.stringify({ drawing: D, photos: [] });
    D = fresh(); await openFile({ text: async () => text });
    return D.info;
  });
  expect(back.client).toBe('Asha Test'); expect(back.date).toBe('2026-03-15'); expect(back.expert).toBe('Dr Example');
});

test('the privacy notice names the client and astrologer fields and stays on this device', async ({ page }) => {
  await page.goto('/privacy.html');
  const text = await page.locator('body').innerText();
  expect(text).toMatch(/About this plan/);
  expect(text).toMatch(/client name/); expect(text).toMatch(/astrologer name/);
  expect(text).toMatch(/on your own device/);
});
