/** The made-up skills as the controller keeps one: files in base64, and which can run. */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import expected from "./expected.json";

export const EXPECTED: Record<string, string[]> = expected;

export function fixture(name: string): { files: Record<string, string>; exec: string[] } {
  const dir = join(import.meta.dir, name);
  const paths = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((p) => statSync(join(dir, p)).isFile()).sort();
  return { files: Object.fromEntries(paths.map((p) => [p, readFileSync(join(dir, p)).toString("base64")])), exec: paths.filter((p) => statSync(join(dir, p)).mode & 0o100) };
}
