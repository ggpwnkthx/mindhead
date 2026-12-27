/**
 * The search, walked with the screen reader of the machine this runs on: NVDA on Windows,
 * VoiceOver on a Mac, Orca on Linux. See docs/DEVELOPING.md, "Listening with a screen reader".
 *
 *   MINDHEAD_URL   a Mindhead that runs already. Otherwise a demo is started on port 4780.
 */

import { devices } from "@playwright/test";
import { withGuidepup } from "@guidepup/playwright";

const url = process.env.MINDHEAD_URL ?? "http://127.0.0.1:4780";

export default withGuidepup({
  testDir: ".",
  outputDir: "test-results",
  timeout: 15 * 60 * 1000,
  reportSlowTests: null,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: { baseURL: url, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: process.env.MINDHEAD_URL ? undefined : {
    command: "bun run src/cli/main.ts serve --demo --port 4780",
    cwd: "../..",
    url,
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
