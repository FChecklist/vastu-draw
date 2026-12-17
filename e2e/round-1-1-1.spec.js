// Project VDRW. Version 1.1.1. Date 2026-12-17. Round 1.1.1: About this plan Save messages (audit A7 P1 and P2).
// Why: Save must never say "Details saved" when nothing was written, and must not say the details were not kept when they were.
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

// A saved drawing that cannot be read, found at start-up (the app keeps its copy and writes nothing over it until a real change).
test('About Save with an unreadable saved drawing and nothing typed says nothing was written, and leaves the saved text alone', async ({ page }) => {
  // The damaged text is written from a page that does not run the app: a reload of the app would let the old page's
  // hide-time save write its own drawing over it first.
  const damaged = '{"v":2,"plan":';
  await page.goto('/robots.txt');
  await page.evaluate(d => localStorage.setItem('vastudraw.app', d), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => openAbout(false));
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText('Nothing was written');
  await expect(page.locator('#toast')).not.toContainText('Details saved');
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(damaged);
});

// A date box cleared on purpose is stored as an empty date; Save must not then call the details "not kept".
test('About Save after the date box is cleared does not say the details were not kept', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => openAbout(false));
  await page.evaluate(() => { const d = document.querySelector('#aboutBox input[data-info="date"]'); d.value = ''; d.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText(/already kept|Details saved/);
  await expect(page.locator('#toast')).not.toContainText('not kept');
  expect(await page.evaluate(() => D.info.date)).toBe('');
});

// A property type the list does not show (kept from an older or edited file) must be shown and kept, not refused.
test('About Save keeps a property type that is not in the list, and does not say it was not kept', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { D.info.type = 'Bungalow'; save(); });
  await page.evaluate(() => openAbout(false));
  expect(await page.locator('#aboutBox select[data-info="type"]').inputValue()).toBe('Bungalow');
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText(/already kept|Details saved/);
  await expect(page.locator('#toast')).not.toContainText('not kept');
  expect(await page.evaluate(() => D.info.type)).toBe('Bungalow');
});
