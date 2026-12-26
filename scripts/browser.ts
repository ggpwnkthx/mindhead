/**
 * A headless Chromium for screenshots, without root.
 *
 * One that is installed is used. Otherwise Playwright's is downloaded, and
 * on Debian and Ubuntu the system libraries and fonts it lacks are unpacked
 * into ~/.cache/mindhead-browser, which needs no more than apt's mirrors.
 */

import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Browser, chromium } from "playwright-core";

const CACHE = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "mindhead-browser");
const ROOT = join(CACHE, "root");
const LIBS = join(ROOT, "usr/lib", process.arch === "arm64" ? "aarch64-linux-gnu" : "x86_64-linux-gnu");

/** Each with the names it has had, newest first. */
const PACKAGES = [
  ["libglib2.0-0t64", "libglib2.0-0"], ["libnss3"], ["libnspr4"], ["libatk1.0-0t64", "libatk1.0-0"], ["libatk-bridge2.0-0t64", "libatk-bridge2.0-0"], ["libatspi2.0-0t64", "libatspi2.0-0"],
  ["libdbus-1-3"], ["libx11-6"], ["libxcomposite1"], ["libxdamage1"], ["libxext6"], ["libxfixes3"], ["libxrandr2"], ["libgbm1"], ["libxcb1"], ["libxkbcommon0"], ["libasound2t64", "libasound2"],
  ["libfontconfig1"], ["fonts-dejavu-core"], ["fonts-liberation"], ["fonts-noto-color-emoji"],
];

function run(argv: string[], what: string): string {
  const done = Bun.spawnSync(argv, { stdout: "pipe", stderr: "pipe" });
  if (!done.success) throw new Error(`${what} failed:\n${done.stderr.toString().trim().split("\n").slice(-8).join("\n")}`);
  return done.stdout.toString();
}

const libraryEnv = (): Record<string, string> => (existsSync(LIBS) ? { LD_LIBRARY_PATH: [LIBS, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") } : {});

function launchEnv(): Record<string, string> {
  const fonts = join(CACHE, "fonts.conf");
  return { ...(process.env as Record<string, string>), ...libraryEnv(), ...(existsSync(fonts) ? { FONTCONFIG_FILE: fonts } : {}) };
}

function unpack(): void {
  if (!Bun.which("apt-get")) throw new Error("Chromium's system libraries are missing, and there is no apt-get to fetch them with");
  console.error(`Fetching Chromium's system libraries and fonts into ${CACHE} (once) …`);
  const apt = join(CACHE, "apt");
  mkdirSync(join(apt, "lists/partial"), { recursive: true });
  mkdirSync(join(apt, "cache/archives/partial"), { recursive: true });
  // Apt's own lists and downloads, in a place that can be written to.
  const own = ["-o", `Dir::State::Lists=${apt}/lists`, "-o", `Dir::Cache=${apt}/cache`, "-o", "Debug::NoLocking=1"];
  run(["apt-get", ...own, "update"], "reading apt's package lists");
  const names = PACKAGES.map((choices) => choices.find((name) => Bun.spawnSync(["apt-cache", ...own, "show", name], { stdout: "ignore", stderr: "ignore" }).success)).filter((n) => n !== undefined);
  run(["apt-get", ...own, "install", "--download-only", "--no-install-recommends", "-y", ...names], "downloading the packages");
  const archives = join(apt, "cache/archives");
  for (const file of readdirSync(archives).filter((f) => f.endsWith(".deb"))) run(["dpkg-deb", "-x", join(archives, file), ROOT], `unpacking ${file}`);
  rmSync(apt, { recursive: true, force: true });
}

/** The image may have no fonts at all, which would leave text out of the picture. */
function fonts(): void {
  writeFileSync(join(CACHE, "fonts.conf"), `<?xml version="1.0"?>
<fontconfig>
  <dir>${ROOT}/usr/share/fonts</dir>
  <dir>/usr/share/fonts</dir>
  <cachedir>${CACHE}/fc-cache</cachedir>
  <alias><family>sans-serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
</fontconfig>
`);
}

async function downloaded(): Promise<Browser> {
  const cli = join(import.meta.dir, "../node_modules/playwright-core/cli.js");
  const launch = () => chromium.launch({ env: launchEnv() });
  try {
    return await launch();
  } catch {
    mkdirSync(CACHE, { recursive: true });
    run([process.execPath, cli, "install", "--only-shell", "chromium"], "downloading Chromium");
  }
  try {
    return await launch();
  } catch (err) {
    if (process.platform !== "linux") throw err;
    unpack();
    fonts();
    return launch();
  }
}

export async function openBrowser(): Promise<Browser> {
  const installed = process.env.MINDHEAD_CHROMIUM || ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"].map((name) => Bun.which(name)).find(Boolean);
  try {
    return installed ? await chromium.launch({ executablePath: installed }) : await downloaded();
  } catch (err) {
    throw new Error(`no headless browser could be had. Set MINDHEAD_CHROMIUM to a Chromium, or see docs/DEVELOPING.md.\n${err instanceof Error ? err.message : err}`);
  }
}
