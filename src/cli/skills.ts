/** Reading a skill from this machine, for `mindhead skill add`. Nothing in here talks to the server. */

import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

/** What a project keeps next to its skill, and what a Mac leaves in every folder. */
const SKIP = new Set([".git", "node_modules", ".DS_Store"]);
const ENTRY = "SKILL.md";

/**
 * The files of a skill, base64 by their path inside it, and the ones that can be run.
 * A single SKILL.md is a skill of that one file. Links below the folder are refused:
 * in a workspace they would point at something that isn't there.
 */
export function readSkill(from: string): { files: Record<string, string>; exec: string[] } {
  const top = statSync(from, { throwIfNoEntry: false });
  if (!top) throw new Error(`there is no ${from}`);
  const files: Record<string, string> = {}, exec: string[] = [];
  if (!top.isDirectory()) {
    if (basename(from) !== ENTRY) throw new Error(`name the ${ENTRY} itself, or the folder it is in; ${basename(from)} is another file`);
    files[ENTRY] = readFileSync(from).toString("base64");
    if (top.mode & 0o111) exec.push(ENTRY);
    return { files, exec };
  }
  const walk = (dir: string, prefix: string): void => {
    for (const name of readdirSync(dir).sort()) {
      if (SKIP.has(name)) continue;
      const full = join(dir, name), path = `${prefix}${name}`, st = lstatSync(full);
      if (st.isSymbolicLink()) throw new Error(`copy ${path} into the folder instead of linking to it; a link points at nothing in a workspace`);
      if (st.isDirectory()) walk(full, `${path}/`);
      // Sockets, pipes and devices are nothing an agent could read.
      else if (st.isFile()) {
        files[path] = readFileSync(full).toString("base64");
        if (st.mode & 0o111) exec.push(path);
      }
    }
  };
  walk(from, "");
  if (!files[ENTRY]) throw new Error(`put a ${ENTRY} at the top of ${from}, or name the ${ENTRY} itself`);
  return { files, exec };
}
