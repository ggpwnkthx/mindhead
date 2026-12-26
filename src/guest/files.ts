/**
 * Looking for files where the agent can write, and opening them. It can leave
 * anything there: huge or deep trees, links in circles or out of the folder,
 * a pipe that nobody writes to. So there is a limit to everything, no link is
 * followed, and long work lets the supervisor do something else in between.
 */

import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, realpathSync, type Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, sep } from "node:path";

export interface FoundFile { file: string; at: number }

/** Far more than a person's conversations need. What is beyond it isn't looked at. */
export const WALK = { depth: 5, entries: 20_000, files: 5000 };

/** Asks for one folder after the other, so that the same walk can wait for the disk or not. */
function* walk(base: string, folder: string, wanted: (name: string) => boolean, limits: typeof WALK): Generator<string, FoundFile[], Dirent[]> {
  const found: FoundFile[] = [];
  const root = join(base, folder);
  try {
    // Somebody may keep ~/.claude elsewhere in their home, but the folder itself is a folder.
    if (!lstatSync(root).isDirectory() || !realpathSync(root).startsWith(realpathSync(base) + sep)) return found;
  } catch { return found; }
  const open = [{ dir: root, depth: 0 }];
  let left = limits.entries;
  while (open.length && left > 0) {
    const { dir, depth } = open.pop()!;
    const entries = (yield dir).slice(0, left);
    left -= entries.length;
    const folders: string[] = [];
    for (const e of entries) {
      // Neither is true of a link.
      if (e.isDirectory() && depth < limits.depth) folders.push(e.name);
      else if (e.isFile() && wanted(e.name)) {
        if (found.length >= limits.files) return found;
        const file = join(dir, e.name);
        try { found.push({ file, at: lstatSync(file).mtimeMs }); } catch { /* gone again */ }
      }
    }
    // The last one is next: where folders are named by date, that is the newest.
    for (const name of folders.sort()) open.push({ dir: join(dir, name), depth: depth + 1 });
  }
  return found;
}

const newestFirst = (files: FoundFile[]) => files.sort((a, b) => b.at - a.at);

/** The files under a folder of `base` whose names are wanted, newest first. */
export async function findFiles(base: string, folder: string, wanted: (name: string) => boolean, limits = WALK): Promise<FoundFile[]> {
  const steps = walk(base, folder, wanted, limits);
  let step = steps.next();
  while (!step.done) step = steps.next(await readdir(step.value, { withFileTypes: true }).catch(() => []));
  return newestFirst(step.value);
}

/** The same for who can't wait. */
export function findFilesNow(base: string, folder: string, wanted: (name: string) => boolean, limits = WALK): FoundFile[] {
  const steps = walk(base, folder, wanted, limits);
  let step = steps.next();
  while (!step.done) {
    let entries: Dirent[] = [];
    try { entries = readdirSync(step.value, { withFileTypes: true }); } catch { /* gone again */ }
    step = steps.next(entries);
  }
  return newestFirst(step.value);
}

/** Opens a file to read, if it is one: no link, and nothing that would wait for somebody to write. */
export function openFile(file: string): { fd: number; size: number; ino: number } {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new Error("not a file");
    return { fd, size: stat.size, ino: stat.ino };
  } catch (err) {
    closeSync(fd);
    throw err;
  }
}

/** For long work: gives something to wait for whenever it has gone on for a while, so that terminals don't stand still. */
export function breaks(everyMs = 15): () => Promise<void> | undefined {
  let since = performance.now();
  return () => {
    if (performance.now() - since < everyMs) return undefined;
    return new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => { since = performance.now(); });
  };
}
