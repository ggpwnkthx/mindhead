/**
 * Two agents' versions of a file against each other. They are in two
 * workspaces that can't see one another, so both are read to here, and the git
 * that makes every other diff compares them.
 *
 * What is read is the file as the agent has it now, like in the Files tab:
 * that is also what its changes are counted from, committed or not.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../engine/transport.ts";
import { DIFF, MAX_DIFF } from "../guest/repo.ts";
import * as untrusted from "./untrusted.ts";

/** `tooLarge`: a supervisor doesn't hand out a file of that size, so there is no diff. */
export interface Against { text: string; truncated: boolean; tooLarge?: true }

/** The diff that makes the first text the second. Nothing of the repository's own applies to it, and neither does a setting of this machine. */
export async function between(a: Uint8Array, b: Uint8Array): Promise<Against> {
  if (Buffer.compare(a, b) === 0) return { text: "", truncated: false };
  const dir = await mkdtemp(join(tmpdir(), "mindhead-against-"));
  try {
    await Promise.all([writeFile(join(dir, "a"), a), writeFile(join(dir, "b"), b)]);
    const { code, stdout, stderr } = await run(["git", "-C", dir, ...DIFF, "-U4", "--no-index", "--", "a", "b"],
      { allowFailure: true, timeoutMs: 60_000, env: { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
    // 1 is git's way to say that they differ.
    if (code !== 1) throw new Error(`the two versions couldn't be compared: ${stderr.trim() || `git ended with ${code}`}`);
    return untrusted.diff({ text: stdout, truncated: stdout.length > MAX_DIFF });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** `read` gives a file of a workspace as its supervisor does. */
export async function against(read: (id: string) => Promise<{ data: string }>, a: string, b: string): Promise<Against> {
  try {
    const [x, y] = (await Promise.all([read(a), read(b)])).map(({ data }) => Buffer.from(String(data), "base64")) as [Buffer, Buffer];
    return await between(x, y);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("the file is too large")) return { text: "", truncated: false, tooLarge: true };
    throw err;
  }
}
