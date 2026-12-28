/**
 * The script that goes into previewed pages, as one JavaScript file. It is in
 * the compiled binary like the program for the workspaces, see guest-bundle.ts.
 */

import { bundle, once } from "./bundle.ts";
import { embedded } from "./embedded.ts";

export const previewScript: () => Promise<string> = once(() => (embedded.preview !== undefined ? Promise.resolve(embedded.preview) : buildPreview()));

export async function buildPreview(): Promise<string> {
  const built = await bundle("The script for previewed pages", {
    entrypoints: [Bun.fileURLToPath(new URL("./preview/inject.ts", import.meta.url))],
    target: "browser",
    format: "iife",
    minify: true,
  });
  return await built.outputs[0]!.text();
}
