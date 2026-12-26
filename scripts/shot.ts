/**
 * A picture of the demo's window.
 *
 *   bun run scripts/shot.ts '#/w/w_dark' dark-mode.png [--width 1440] [--height 900] [--theme dark|light] [--wait ms]
 *
 * It starts a demo server of its own on a free port, so none has to run.
 */

import { parseArgs } from "node:util";
import { createDemo } from "../src/demo/index.ts";
import { serve } from "../src/server/server.ts";
import { openBrowser } from "./browser.ts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { width: { type: "string", default: "1440" }, height: { type: "string", default: "900" }, theme: { type: "string", default: "dark" }, wait: { type: "string", default: "2500" } },
});
const [route, out] = positionals;
const { theme } = values;
if (route === undefined || !out || (theme !== "light" && theme !== "dark")) {
  console.error("usage: bun run scripts/shot.ts <hash-route> <out.png> [--width n] [--height n] [--theme light|dark] [--wait ms]");
  process.exit(1);
}

const server = await serve({ port: 0, demo: createDemo() });
let browser;
try {
  browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: Number(values.width), height: Number(values.height) }, colorScheme: theme });
  await page.addInitScript((theme) => localStorage.setItem("mindhead.prefs", JSON.stringify({ theme })), theme);
  // What goes wrong in the page is the first thing to know about a picture that looks wrong.
  page.on("pageerror", (err) => console.error(`page: ${err.message}`));
  page.on("console", (m) => { if (m.type() === "error") console.error(`page: ${m.text()}`); });
  await page.goto(`${server.info.url}/#${route.replace(/^#/, "")}`);
  await page.waitForSelector(".shell");
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  // For what comes after the first paint: reads, terminals and their replay.
  await page.waitForTimeout(Number(values.wait));
  await page.screenshot({ path: out });
  console.log(out);
} finally {
  await browser?.close();
  server.stop();
}
process.exit(0);
