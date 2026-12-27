/** What the demo answers about a workspace's repository: all of it follows from code.ts. */

import type { Tree } from "../guest/hunks.ts";
import type { ChangedFile, Checkpoint, Commit, RepoStatus, Workspace } from "../shared/types.ts";
import { parseDiff } from "../web/diff.ts";
import { BASE, placeOf, WORK, type Work } from "./code.ts";
import { counts, unified } from "./diff.ts";
import { sha, summaryOf } from "./state.ts";

export const workOf = (id: string): Work => WORK[id] ?? { changes: [], commits: [] };

/** The files as the workspace has them now. */
export function files(w: Pick<Workspace, "id" | "projectId">): Map<string, string> {
  const all = new Map(Object.entries(BASE[w.projectId] ?? {}));
  for (const c of workOf(w.id).changes) c.after === undefined ? all.delete(c.path) : all.set(c.path, c.after);
  return all;
}

export function list(w: Pick<Workspace, "id" | "projectId">, path: string): { name: string; dir: boolean; size: number }[] {
  const prefix = path === "." || !path ? "" : `${path}/`;
  const found = new Map<string, { name: string; dir: boolean; size: number }>();
  for (const [file, text] of files(w)) {
    if (!file.startsWith(prefix)) continue;
    const [name, ...rest] = file.slice(prefix.length).split("/") as [string, ...string[]];
    found.set(name, { name, dir: rest.length > 0, size: rest.length ? 0 : Buffer.byteLength(text) });
  }
  return [...found.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}

export const diff = (id: string, path?: string) => ({ text: unified(workOf(id).changes.filter((c) => !path || c.path === path)), truncated: false, base: sha("main") });

/** One workspace's version of a file against another's. */
export function against(a: Workspace, b: Workspace, path: string): { text: string; truncated: boolean } {
  const [before, after] = [a, b].map((w) => {
    if (w.state !== "running") throw new Error(`${w.name} isn't running`);
    const text = files(w).get(path);
    if (text === undefined) throw new Error(`${path} isn't there`);
    return text;
  });
  return { text: before === after ? "" : unified([{ path, before, after }]), truncated: false };
}

/** The made-up commits count back from here, so that each listing has the same times. */
const STARTED = Date.now();

export function log(id: string): Commit[] {
  return workOf(id).commits.map((subject, i) => ({ id: sha(`${id} ${subject}`), subject, at: STARTED - (i + 1) * 23 * 60_000 }));
}

export function status(w: Workspace): RepoStatus {
  const s = summaryOf(w.id, w.branch);
  const changed: ChangedFile[] = workOf(w.id).changes.map((c) => ({ path: c.path, status: c.before === undefined ? "added" : c.after === undefined ? "deleted" : "modified", binary: false, ...counts(c) }));
  return { branch: w.branch, head: s.head!, base: s.base!, ahead: s.ahead, dirty: s.dirty, files: changed, rev: s.rev };
}

const trees = new WeakMap<Workspace, Tree>();
const asLines = (text: string | undefined) => (text ? text.replace(/\n$/, "").split("\n") : []);

/**
 * The workspace's files as restoring a hunk sees them, so that the demo goes by the same rules as a real one.
 * The same one each time, since what can be undone is remembered by it.
 */
export function tree(w: Workspace): Tree {
  const found = trees.get(w) ?? {
    diff: async () => {
      const { text, base } = diff(w.id);
      return { bytes: new TextEncoder().encode(text), base };
    },
    apply: async (patch: Uint8Array, reverse: boolean) => apply(w, patch, reverse),
  };
  trees.set(w, found);
  return found;
}

/** Puts a patch of one hunk into the workspace's changes, or takes it out. */
function apply(w: Workspace, patch: Uint8Array, reverse: boolean): void {
  const file = parseDiff(new TextDecoder().decode(patch))[0]!;
  const hunk = file.hunks[0]!;
  const from = hunk.lines.filter((l) => (reverse ? l.new : l.old) !== undefined);
  const to = hunk.lines.filter((l) => (reverse ? l.old : l.new) !== undefined);
  const now = files(w).get(file.path);
  const lines = asLines(now);
  // Where the lines are now: the place that is nearest to where they were.
  const seen = ((reverse ? from[0]?.new : from[0]?.old) ?? 1) - 1;
  const at = [...lines.keys(), lines.length].filter((i) => from.every((l, n) => lines[i + n] === l.text)).sort((a, b) => Math.abs(a - seen) - Math.abs(b - seen))[0];
  const wasThere = file.status !== (reverse ? "deleted" : "added");
  if (at === undefined || (now !== undefined) !== wasThere) throw new Error("the patch doesn't fit");
  const result = lines.toSpliced(at, from.length, ...to.map((l) => l.text));
  const gone = file.status === (reverse ? "added" : "deleted");
  const after = gone ? undefined : result.map((line) => `${line}\n`).join("");
  const before = BASE[w.projectId]?.[file.path];
  const work = workOf(w.id);
  const others = work.changes.filter((c) => c.path !== file.path);
  const changes = after === before ? others : [...others, { path: file.path, before, after }].sort((a, b) => placeOf(w.id, a.path) - placeOf(w.id, b.path));
  WORK[w.id] = { ...work, changes };
}

/** What was taken or made while the demo runs. */
const taken = new WeakMap<Workspace, Checkpoint[]>();

export function take(w: Workspace, label?: string): Checkpoint {
  const n = Math.max(0, ...checkpoints(w).map((c) => c.n)) + 1;
  const checkpoint: Checkpoint = { n, why: "hand", at: Date.now(), id: sha(`${w.id} ${n}`), head: w.changes?.head ?? sha("main"), branch: w.branch, label };
  taken.set(w, [checkpoint, ...(taken.get(w) ?? [])]);
  return checkpoint;
}

/** Made up, and no more than it takes to tell which two moments are compared. */
export function checkpointDiff(w: Workspace, n: number, to?: number): { text: string; truncated: boolean } {
  for (const k of [n, to]) if (k !== undefined && !checkpoints(w).some((c) => c.n === k)) throw new Error(`there is no checkpoint ${k}`);
  const held = (k?: number) => `// Made up for the demo: the code ${k === undefined ? "as it is now" : `at checkpoint ${k}`}.\nexport const step = ${k ?? "\"now\""};\n`;
  return { text: unified([{ path: "src/step.ts", before: held(n), after: held(to) }]), truncated: false };
}

/** What was taken since, then one before and one after each commit, newest first. */
export function checkpoints(w: Workspace): Checkpoint[] {
  const made = log(w.id).toReversed().flatMap((c, i): Omit<Checkpoint, "n">[] => [
    { why: "before", at: c.at - 5 * 60_000, id: sha(`before ${c.id}`), head: sha("main"), branch: w.branch, prompt: i === 0 ? (w.prompt ?? c.subject) : "Go on" },
    { why: "after", at: c.at, id: sha(`after ${c.id}`), head: c.id, branch: w.branch },
  ]);
  return [...(taken.get(w) ?? []), ...made.map((c, i) => ({ n: i + 1, ...c })).toReversed()];
}
