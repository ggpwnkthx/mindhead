/**
 * The program that runs inside the workspaces, as one JavaScript file.
 *
 * It is written in this repository like everything else and put into the
 * images when they are built.
 */

import { embedded } from "./embedded.ts";

let bundle: Promise<string> | undefined;

export function guestBundle(): Promise<string> {
  return (bundle ??= embedded.guest !== undefined ? Promise.resolve(embedded.guest) : buildGuest());
}

export async function buildGuest(): Promise<string> {
  const built = await Bun.build({
    entrypoints: [Bun.fileURLToPath(new URL("./guest/main.ts", import.meta.url))],
    target: "bun",
    minify: { whitespace: true, syntax: true, identifiers: false },
  });
  return await built.outputs[0]!.text();
}
