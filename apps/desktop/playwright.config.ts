import { defineConfig } from "@playwright/test";

/** Prefer system Chromium when Playwright's download is incomplete (local). */
const systemChrome = process.env.PLAYWRIGHT_CHROME || "/usr/bin/chromium";

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
    launchOptions: process.env.CI
      ? undefined
      : { executablePath: systemChrome },
  },
  webServer: {
    command: "pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort",
    port: 4173,
    reuseExistingServer: !process.env.CI,
  },
});
