// Browser test settings. Run in CI (.github/workflows/e2e.yml), not on the owner's laptop.
// Why: the function checks must run in a real browser, not only read the source text.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:8080' },
  // One worker: the tests share one small web server and one browser profile per test, and the suite is run this way everywhere.
  workers: 1,
  // Serve the static app from the repo root for the duration of the test run.
  webServer: { command: 'python3 -m http.server 8080', url: 'http://localhost:8080/index.html', reuseExistingServer: false },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
