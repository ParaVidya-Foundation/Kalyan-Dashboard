import { defineConfig, devices } from "@playwright/test"

/**
 * Browser tests of the blog, the settings and the Lo Shu report: `pnpm test:e2e`. They run against a production build and a database in memory with
 * made-up people (e2e/server.ts); nothing of .env.local is used. The installed Chrome is driven, so nothing is downloaded.
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: ".next-e2e-results",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "line",
  use: { baseURL: "http://localhost:3060", channel: "chrome", actionTimeout: 10_000, navigationTimeout: 20_000, trace: "off", ...devices["Desktop Chrome"], userAgent: devices["Desktop Chrome"].userAgent.replace("Headless", "") },
  webServer: { command: "npx tsx --conditions=react-server e2e/server.ts", url: "http://localhost:3060/robots.txt", timeout: 420_000, reuseExistingServer: Boolean(process.env.E2E_REUSE) },
})
