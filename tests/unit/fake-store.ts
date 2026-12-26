import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ago, plural } from "../../src/web/format.ts";

/**
 * A stand-in for the UI's store, which wants a browser. Every function it
 * exports is there and does nothing, so that a component may import what it
 * likes; a test says which ones have to do something.
 */
export function fakeStore(real: Record<string, unknown>): Record<string, unknown> {
  const source = readFileSync(join(import.meta.dir, "../../src/web/store.ts"), "utf8");
  const names = [...source.matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map((m) => m[1]!);
  return { ...Object.fromEntries(names.map((n) => [n, () => {}])), ago, plural, loadStored: () => undefined, saveStored: () => {}, ...real };
}
