import { test } from "bun:test";
import { hasBrowser } from "../e2e/browser.ts";

export { startBrowser } from "../e2e/browser.ts";

if (!hasBrowser) {
  const reason = "Set MINDHEAD_E2E_BROWSER or install Chrome or Chromium on PATH.";
  if (process.env.MINDHEAD_E2E_REQUIRE_BROWSER === "1") throw new Error(reason);
  console.warn(`Skipping window tests that need a browser. ${reason}`);
}

export const browserTest = test.skipIf(!hasBrowser);
