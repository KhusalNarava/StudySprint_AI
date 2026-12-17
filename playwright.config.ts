import { defineConfig } from "@playwright/test";

// End-to-end tests (npm run test:e2e). Kept apart from `npm test`: vitest only picks up
// tests/**/*.test.{ts,tsx}, and these files are named *.spec.ts.
//
// Against a server you already run (a production build is the honest target):
//   E2E_BASE_URL=http://127.0.0.1:3417 npm run test:e2e
// With no E2E_BASE_URL, the config builds the app and starts it on 127.0.0.1:3100.
// Uses the installed Google Chrome (channel "chrome"), so no browser download is needed.

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1, // memory-light and deterministic
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 7_000 },
  reporter: [["list"], ["json", { outputFile: process.env.E2E_JSON ?? "test-results/e2e.json" }]],
  outputDir: process.env.E2E_OUTPUT_DIR ?? "test-results/artifacts",
  use: {
    baseURL,
    channel: "chrome",
    headless: true,
    locale: "en-US",
    timezoneId: "Asia/Calcutta",
    trace: "off",
  },
  projects: [
    // A phone: 375x800, touch, so (pointer: coarse) rules apply.
    { name: "mobile", use: { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start -- -H 127.0.0.1 -p 3100",
        url: baseURL,
        timeout: 300_000,
        reuseExistingServer: true,
      },
});
