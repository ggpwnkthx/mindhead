/**
 * The program that runs inside the workspaces, as one JavaScript file.
 *
 * It is written in this repository like everything else and put into the
 * images when they are built.
 */

import { bundle, once } from "./bundle.ts";
import { embedded } from "./embedded.ts";

export const guestBundle: () => Promise<string> = once(() => (embedded.guest !== undefined ? Promise.resolve(embedded.guest) : buildGuest()));

/** `entry` is for tests. */
export async function buildGuest(entry = Bun.fileURLToPath(new URL("./guest/main.ts", import.meta.url))): Promise<string> {
  const built = await bundle("The program for the workspaces", {
    entrypoints: [entry],
    target: "bun",
    minify: { whitespace: true, syntax: true, identifiers: false },
  });
  return await built.outputs[0]!.text();
}
