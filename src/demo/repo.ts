/** What the demo answers about a workspace's repository: all of it follows from code.ts. */

import type { ChangedFile, Checkpoint, Commit, RepoStatus, Workspace } from "../shared/types.ts";
import { BASE, WORK, type Work } from "./code.ts";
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

export const diff = (id: string, path?: string) => ({ text: unified(workOf(id).changes.filter((c) => !path || c.path === path)), truncated: false });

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

export function log(id: string): Commit[] {
  return workOf(id).commits.map((subject, i) => ({ id: sha(`${id} ${subject}`), subject, at: Date.now() - (i + 1) * 23 * 60_000 }));
}

export function status(w: Workspace): RepoStatus {
  const s = summaryOf(w.id, w.branch);
  const changed: ChangedFile[] = workOf(w.id).changes.map((c) => ({ path: c.path, status: c.before === undefined ? "added" : c.after === undefined ? "deleted" : "modified", binary: false, ...counts(c) }));
  return { branch: w.branch, head: s.head!, base: s.base!, ahead: s.ahead, dirty: s.dirty, files: changed, rev: s.rev };
}

/** One before and one after each commit, newest first. */
export function checkpoints(w: Workspace): Checkpoint[] {
  const made = log(w.id).toReversed().flatMap((c, i): Omit<Checkpoint, "n">[] => [
    { why: "before", at: c.at - 5 * 60_000, id: sha(`before ${c.id}`), head: sha("main"), branch: w.branch, prompt: i === 0 ? (w.prompt ?? c.subject) : "Go on" },
    { why: "after", at: c.at, id: sha(`after ${c.id}`), head: c.id, branch: w.branch },
  ]);
  return made.map((c, i) => ({ n: i + 1, ...c })).toReversed();
}
