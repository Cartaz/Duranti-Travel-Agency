const { defineConfig } = require('@playwright/test')

// Autonomous iPhone 16 (393x852, 3x DPR, touch mobile Safari profile) E2E + UI
// audit suite. Starts and tears down its own Vite server automatically so
// `npm run test:iphone` works standalone with a single command.
module.exports = defineConfig({
  testDir: './tests/iphone16',
  testMatch: '**/*.spec.cjs',
  timeout: 180_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5174/Duranti-Travel-Agency/',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174/Duranti-Travel-Agency/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
