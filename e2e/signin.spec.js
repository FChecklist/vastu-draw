// Project VDRW. Change CHG-VDRW-20270102-001. The sign-in screen, with the server answers made up here (no e-mail is sent).
const { test, expect } = require('@playwright/test');
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });

const answers = (page, state) => page.route('**/api/auth/*', route => {
  const name = route.request().url().split('/').pop();
  if (name === 'me') return route.fulfill({ json: { ok: true, signedIn: state.signedIn } });
  if (name === 'start') return route.fulfill({ json: { ok: true } });
  const ok = route.request().postDataJSON().code === '123456';
  if (ok) state.signedIn = true;
  return route.fulfill({ status: ok ? 200 : 401, json: ok ? { ok: true } : { ok: false, error: 'wrong_code' } });
});

test('e-mail, then code; a wrong code is refused; the phone stays signed in', async ({ page }) => {
  await answers(page, { signedIn: false });
  await page.goto('/index.html');
  const box = page.locator('#signin');
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(box).toBeVisible();
  await page.screenshot({ path: 'screenshots/signin-email.png' });
  await page.fill('#signinEmail', 'asha.test@gmail.com');
  await page.click('text=Send code');
  await expect(page.locator('#signinSent')).toContainText('asha.test@gmail.com');
  await page.fill('#signinCode', '000000');
  await page.click('#signinCodeForm button[type=submit]');
  await expect(page.locator('#signinMsg')).toContainText('did not work');
  await page.screenshot({ path: 'screenshots/signin-code.png' });
  await page.fill('#signinCode', '123456');
  await page.click('#signinCodeForm button[type=submit]');
  await expect(box).toBeHidden();
  await page.reload();
  await expect(box).toBeHidden();
});
test('a clear "not signed in" from the server brings the screen back; a server fault does not', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vdrw-signed-in', '1'));
  let status = 500;
  await page.route('**/api/auth/me', route => route.fulfill({ status, json: status === 200 ? { ok: true, signedIn: false } : { ok: false } }));
  await page.goto('/index.html');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#signin')).toBeHidden();
  status = 200;
  await page.reload();
  await expect(page.locator('#signin')).toBeVisible();
});

test.describe('without internet', () => {
  test.use({ serviceWorkers: 'allow' });
  const ready = page => page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r)); });
  test('after signing in, the app opens without internet', async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('vdrw-signed-in', '1'));
    await page.goto('/index.html');
    await ready(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#steps')).toBeVisible();
    await expect(page.locator('#signin')).toBeHidden();
  });
  test('a phone that never signed in is asked to connect', async ({ page, context }) => {
    await page.goto('/index.html');
    await ready(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#signin')).toBeVisible();
    await expect(page.locator('#signinMsg')).toContainText('Connect to the internet');
  });
});
