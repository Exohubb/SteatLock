/**
 * Playwright configuration for SeatLock's end-to-end tests. Starts both
 * the API and the web dev server automatically (reusing them if they're
 * already running locally), and uses the system-installed Chrome rather
 * than a separately downloaded browser binary.
 */
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 900 } },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"], channel: "chrome" },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  // These tests share one real dev server and one real database rather
  // than a per-test sandbox, so running them in parallel would let one
  // test's state bleed into another's. Serial execution trades speed for
  // determinism here.
  workers: 1,
  webServer: [
    {
      command: "npm run dev",
      cwd: "../api",
      url: "http://localhost:4000/api/health",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      // Builds and serves the production bundle rather than running the
      // dev server. The dev server runs with React StrictMode, which
      // double-invokes renders/effects; this was found to occasionally
      // produce a stale render after a client-side route change (the
      // location and nav both update, but the previous page's content
      // stays on screen) - reproducible but intermittent, and absent
      // from the production build entirely. Testing against a real
      // production build is also simply closer to what a user runs.
      command: "npm run build && npm run preview",
      cwd: ".",
      url: "http://localhost:4173",
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
