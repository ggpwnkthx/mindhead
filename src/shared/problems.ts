/**
 * What doesn't add up between a project's tasks and its orchestrator's
 * workspaces: the same list for an orchestrator and for a person. Nothing is
 * done about any of it here. No clock and nothing of the controller in here.
 */

import { roughly } from "./expect.ts";
import type { Task, Workspace } from "./types.ts";

/** Making or removing a workspace takes minutes at most. After this long it hangs. */
export const BOUND_MS = 10 * 60_000;

export interface Problem {
  /**
   * no-workspace: a running task that nobody is at. no-task: a workspace of
   * the orchestrator that no task points at. slow: one that has been in the
   * making, or on its way out, for too long. other-name: a task's workspace is
   * called something else. leaving: what a task left behind is still there, or
   * went without being removed.
   */
  kind: "no-workspace" | "no-task" | "slow" | "other-name" | "leaving";
  /** The task's name. */
  task?: string;
  /** The workspace's id. */
  workspace?: string;
  text: string;
}

export const NO_PROBLEMS = "Nothing stands out.";

type Place = Pick<Workspace, "id" | "name" | "parentId" | "state" | "stateAt" | "createdAt" | "archivedAt">;
const called = (w: Pick<Place, "id" | "name">) => `workspace ${w.name} (${w.id})`;

/** `tasks`: those of one project. `workspaces`: all there are. `leadId`: the project's orchestrator, if it has one. */
export function problemsOf(tasks: Task[], workspaces: Place[], leadId: string | undefined, now: number): Problem[] {
  const out: Problem[] = [];
  const there = new Map(workspaces.map((w) => [w.id, w]));
  const tooLong = (since: number) => now - since > BOUND_MS;
  /** Those that are said to be left behind for too long. That they are being removed for too long is the same thing. */
  const said = new Set<string>();

  for (const t of tasks) {
    const w = t.workspaceId ? there.get(t.workspaceId) : undefined;
    if (t.state === "running" && !w) {
      const start = t.attempts?.at(-1);
      const underWay = !t.workspaceId && start && start.ended === undefined ? start : undefined;
      if (t.workspaceId) out.push({ kind: "no-workspace", task: t.name, workspace: t.workspaceId, text: `${t.name} is listed as running, but its workspace (${t.workspaceId}) is gone.` });
      else if (!underWay) out.push({ kind: "no-workspace", task: t.name, text: `${t.name} is listed as running, but it has no workspace and no start is under way.` });
      else if (tooLong(underWay.at)) out.push({ kind: "no-workspace", task: t.name, text: `${t.name} has been starting for ${roughly(now - underWay.at)} without getting a workspace.` });
    }
    if (w && w.name !== t.name) out.push({ kind: "other-name", task: t.name, workspace: w.id, text: `${t.name} is in a workspace with another name: ${w.name} (${w.id}).` });
    for (const id of t.leaving ?? []) {
      const left = there.get(id);
      if (!left) {
        // The ids stay listed, so that one is gone is how it should be, as long as somebody removed it.
        const had = t.history?.find((e) => e.what === "started" && e.detail.workspaceId === id);
        const removed = t.history?.some((e) => e.what === "workspace-removed" && e.detail.workspaceId === id);
        if (had && !removed) out.push({ kind: "leaving", task: t.name, workspace: id, text: `A workspace that ${t.name} left behind (${id}) is gone, but nothing says that it was removed.` });
        continue;
      }
      // Put away, it is a person's to keep.
      if (left.archivedAt) continue;
      const since = leftAt(t, left);
      if (!tooLong(since)) continue;
      said.add(id);
      out.push({ kind: "leaving", task: t.name, workspace: id, text: `${t.name} left ${called(left)} behind ${roughly(now - since)} ago, and it is still there (${left.state}).` });
    }
  }

  const claimed = new Set(tasks.flatMap((t) => [t.workspaceId, ...(t.leaving ?? [])]));
  for (const w of workspaces) {
    if (!leadId || w.parentId !== leadId) continue;
    // Put away it is a person's, and one on its way out needs no task any more.
    if (!claimed.has(w.id) && !w.archivedAt && w.state !== "removing") out.push({ kind: "no-task", workspace: w.id, text: `No task points at ${called(w)}, which is the orchestrator's (${w.state}).` });
    const since = w.stateAt ?? w.createdAt;
    if ((w.state === "creating" || w.state === "removing") && tooLong(since) && !said.has(w.id)) out.push({ kind: "slow", workspace: w.id, text: `The ${called(w)} has been ${w.state === "creating" ? "starting" : "on its way out"} for ${roughly(now - since)}.` });
  }
  return out;
}

/** When a task gave up a workspace: with the start that made it, or else when it was last started over. */
function leftAt(t: Task, w: Place): number {
  return t.attempts?.findLast((a) => a.workspaceId === w.id)?.ended
    ?? t.history?.findLast((e) => e.what === "retried" || e.what === "started-again")?.at
    ?? w.stateAt ?? w.createdAt;
}
