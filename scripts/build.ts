/**
 * Compiles Mindhead into one file per platform, with the UI and the program
 * for the workspaces inside.
 *
 *   bun run build                 for this machine
 *   bun run build linux-arm64 …   for others; "all" for every one
 */

import { rmSync } from "node:fs";
import { buildGuest } from "../src/guest-bundle.ts";
import { buildPreview } from "../src/preview-bundle.ts";
import { buildWeb } from "../src/server/web.ts";
import { VERSION } from "../src/version.ts";

const TARGETS = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64"];
const asked = process.argv.slice(2);
const here = `${process.platform}-${process.arch}`;
const targets = asked.includes("all") ? TARGETS : asked.length ? asked : [here];

const web = Object.fromEntries(Object.entries(await buildWeb()).map(([path, f]) => [path, { type: f.type, base64: Buffer.from(f.body).toString("base64") }]));
const embedded = { guest: await buildGuest(), preview: await buildPreview(), web };

for (const target of targets) {
  if (!TARGETS.includes(target)) throw new Error(`unknown target ${target}; there is: ${TARGETS.join(", ")}`);
  const outfile = `dist/mindhead-${target}`;
  rmSync(outfile, { force: true });
  const built = await Bun.build({
    entrypoints: ["src/cli/main.ts"],
    minify: true,
    compile: { target: `bun-${target}` as Bun.Build.CompileTarget, outfile, autoloadDotenv: false, autoloadBunfig: false },
    plugins: [{
      name: "embed",
      setup(build) {
        build.onLoad({ filter: /src\/embedded\.ts$/ }, () => ({ loader: "js", contents: `export const embedded = ${JSON.stringify(embedded)};` }));
      },
    }],
  });
  if (!built.success) throw new AggregateError(built.logs, `building ${target} failed`);
  console.log(`${outfile}  ${VERSION}  ${(Bun.file(outfile).size / 1024 / 1024).toFixed(0)} MB`);
}
