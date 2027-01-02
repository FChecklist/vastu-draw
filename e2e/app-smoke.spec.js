// Why: a real browser opens the app and checks the things a user sees on load.
// No console errors on load, the header shows the right version, and the
// open-source notices link (CL-VDRW-026) opens the licence list.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test('app loads with no console errors and shows the version from version.json', async ({ page }) => {
  // CHG-VDRW-20270102-001: this test server has no sign-in endpoint; answer for it, as the live site would
  await page.route('**/api/auth/me', route => route.fulfill({ json: { ok: true, signedIn: true } }));
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  const icons = []; page.on('request', r => { if (/favicon/.test(r.url())) icons.push(r.url()); });
  await page.goto('/index.html');
  const version = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8')).app;
  await expect(page.locator('header')).toContainText('v' + version);
  expect(errors, 'no console or page errors on load').toEqual([]);
  expect(icons, 'the page asks for no favicon file, so no failed request can show up as an error').toEqual([]);
});

test('open-source notices link goes to the licence list', async ({ page, request }) => {
  await page.goto('/index.html');
  const link = page.locator('header a', { hasText: 'Open-source notices' });
  await expect(link).toHaveAttribute('href', 'vendor/LICENSES.txt');
  const res = await request.get('/vendor/LICENSES.txt');
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('ONNX Runtime');
});
