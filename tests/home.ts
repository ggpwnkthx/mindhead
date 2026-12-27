/** Before anything else in every test: nothing of the person who runs them is read or written. */

import { afterAll } from "bun:test";
import { accessSync, constants, mkdirSync, mkdtempSync, readdirSync, rmSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** What a memory-backed filesystem says it is, as statfs does. */
const IN_MEMORY = 0x01021994;
/** With less room than this left, what a test writes goes to the disk instead: a full memory would fail in the middle of a test. */
const ROOM = 16 * 1024 * 1024;
const SHM = "/dev/shm";

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as { code?: string }).code === "EPERM";
  }
};

/**
 * A directory in memory for what this run writes, when the machine has one that can be
 * written to (/dev/shm). Every write of the store is made to last, which takes tens of
 * milliseconds on a disk and next to none in memory.
 */
function inMemory(): string | undefined {
  if (process.platform !== "linux") return undefined;
  try {
    accessSync(SHM, constants.W_OK | constants.X_OK);
    const { type, bsize, bavail } = statfsSync(SHM);
    if (type !== IN_MEMORY || bsize * bavail < ROOM) return undefined;
    // What a run that was killed left behind: its process is gone, and has been for a while.
    for (const name of readdirSync(SHM)) {
      const pid = Number(/^mindhead-tests-(\d+)(?:-|$)/.exec(name)?.[1]);
      if (!pid || pid === process.pid || alive(pid)) continue;
      try {
        if (Date.now() - statSync(join(SHM, name)).mtimeMs > 60_000) rmSync(join(SHM, name), { recursive: true, force: true });
      } catch {
        // Gone already, or somebody else's now.
      }
    }
    return mkdtempSync(join(SHM, `mindhead-tests-${process.pid}-`));
  } catch {
    return undefined;
  }
}

const memory = inMemory();
// What a run wrote in memory goes with it; memory is not swept the way a temporary directory is.
if (memory) afterAll(() => rmSync(memory, { recursive: true, force: true }));

/**
 * A directory of its own for a test to write in: in memory when the machine has room for
 * it, in the system's temporary directory otherwise.
 */
export function tempDir(prefix: string): string {
  return mkdtempSync(join(memory ?? tmpdir(), prefix));
}

process.env.MINDHEAD_HOME = tempDir("mindhead-test-");

/** Nor does any of them ask a public server for something. */
export const OFFLINE = JSON.stringify({ modelCatalog: "", defaultSkillRepos: false, build: { registry: "http://127.0.0.1:9" } });
mkdirSync(join(process.env.MINDHEAD_HOME, "config"));
writeFileSync(join(process.env.MINDHEAD_HOME, "config/config.json"), OFFLINE);
