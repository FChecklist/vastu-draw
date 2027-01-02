// Browser test settings. Run in CI (.github/workflows/e2e.yml), not on the owner's laptop.
// Why: the function checks must run in a real browser, not only read the source text.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'e2e',
  // 1.2.1 (CHG-VDRW-20261223-001, owner rule V1): the app is for phones only and is hidden at 1000 px and more, so a test that sets
  // no size runs at a phone size (390 x 844) instead of the Playwright default 1280 x 720.
  use: { baseURL: 'http://localhost:8080', viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
    // CHG-VDRW-20270102-001: the other tests run as a phone that has already signed in; e2e/signin.spec.js starts signed out
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:8080', localStorage: [{ name: 'vdrw-signed-in', value: '1' }] }] } },
  // 1.5.0: the offline worker is off for the other tests (they stub requests); e2e/offline.spec.js turns it on for itself.
  // One worker: the tests share one small web server, and one worker is the setting the suite has been run with here and in CI.
  workers: 1,
  // Serve the static app from the repo root for the duration of the test run.
  webServer: { command: 'python3 -m http.server 8080', url: 'http://localhost:8080/index.html', reuseExistingServer: false },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
