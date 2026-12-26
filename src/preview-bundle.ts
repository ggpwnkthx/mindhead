/**
 * The script that goes into previewed pages, as one JavaScript file. It is in
 * the compiled binary like the program for the workspaces, see guest-bundle.ts.
 */

import { embedded } from "./embedded.ts";

let bundle: Promise<string> | undefined;

export function previewScript(): Promise<string> {
  return (bundle ??= embedded.preview !== undefined ? Promise.resolve(embedded.preview) : buildPreview());
}

export async function buildPreview(): Promise<string> {
  const built = await Bun.build({
    entrypoints: [Bun.fileURLToPath(new URL("./preview/inject.ts", import.meta.url))],
    target: "browser",
    format: "iife",
    minify: true,
  });
  return await built.outputs[0]!.text();
}
