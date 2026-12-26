/**
 * The open issues of the projects, as they were last read, and what can be told
 * about them. Reading asks the git host, so it is kept here: the tab's count and
 * whoever else wants to know read nothing themselves.
 */

import { useEffect, useSyncExternalStore } from "react";
import type { AppState, Issue, Task, Workspace } from "../shared/types.ts";
import { message, rpc } from "./store.ts";

export interface IssuesRead {
  /** What was read last, also while the next one is under way and when it failed. */
  list?: Issue[];
  error?: string;
  reading: boolean;
  at: number;
}

/** Older than this, it is read again when somebody looks. */
const STALE = 60_000;
const NOTHING: IssuesRead = { reading: false, at: 0 };

const all = new Map<string, IssuesRead>();
const listeners = new Set<() => void>();
const put = (id: string, next: IssuesRead) => { all.set(id, next); for (const l of listeners) l(); };
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export const issuesOf = (projectId: string): IssuesRead => all.get(projectId) ?? NOTHING;

export async function readIssues(projectId: string): Promise<void> {
  const was = issuesOf(projectId);
  if (was.reading) return;
  put(projectId, { ...was, reading: true });
  try {
    put(projectId, { list: await rpc("project.issues", { id: projectId }), reading: false, at: Date.now() });
  } catch (err) {
    put(projectId, { list: was.list, error: message(err), reading: false, at: Date.now() });
  }
}

const useRead = (projectId: string): IssuesRead => useSyncExternalStore(subscribe, () => issuesOf(projectId), () => issuesOf(projectId));

/** How many are open, if they were read. It never asks. */
export function useKnownIssues(projectId: string): { count: number } | undefined {
  const { list } = useRead(projectId);
  return list && { count: list.length };
}

/** The same for who shows them: read on the first look, and again after a while. */
export function useIssues(projectId: string): IssuesRead & { reload(): void } {
  const got = useRead(projectId);
  useEffect(() => {
    if (Date.now() - issuesOf(projectId).at > STALE) void readIssues(projectId);
  }, [projectId]);
  return { ...got, reload: () => void readIssues(projectId) };
}

/** Whether words name it: "#31", but not "#310" nor a number of another repository, as in "acme/api#31". */
export const names = (text: string, number: number): boolean => new RegExp(`(?<![\\w/#&])#${number}(?!\\d)`).test(text);

export interface Workers {
  /** Agents that were started on it. */
  agents: Workspace[];
  /** Tasks of the orchestrator that name it and have no agent among those. */
  tasks: Task[];
}

export function workersOf(app: Pick<AppState, "workspaces" | "tasks">, projectId: string, number: number): Workers {
  const agents = app.workspaces.filter((w) => w.projectId === projectId && !w.archivedAt && w.issue?.number === number);
  const there = new Set(agents.map((w) => w.id));
  const tasks = app.tasks.filter((t) => t.projectId === projectId && t.state !== "dropped" && t.state !== "done" && !(t.workspaceId && there.has(t.workspaceId)) && (names(t.name, number) || names(t.brief, number)));
  return { agents, tasks };
}

/** Every word is in the number, the title, a label, the author or who it is assigned to. */
export function findIssues(issues: Issue[], query: string): Issue[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return issues.filter((i) => {
    const text = [`#${i.number}`, i.title, ...i.labels, i.author, ...(i.assignees ?? [])].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
