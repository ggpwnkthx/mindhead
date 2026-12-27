/** Who is at hand, what is pinned and what is put away. Nothing of React here, so that it can be tried without a browser. */

import { pinned } from "../shared/organizing.ts";
import type { AppState, Workspace } from "../shared/types.ts";
import { statusIn } from "./attention.ts";
import { filterOf } from "./inbox.ts";

/** What a project shows: what is neither pinned nor put away. */
export const inProject = (list: Workspace[], projectId: string) => list.filter((w) => w.projectId === projectId && !w.pinnedAt && !w.archivedAt);

/** The archived ones, newest first, that match every word of the search. */
export function archived(list: Workspace[], projects: AppState["projects"], query = ""): Workspace[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const project = (w: Workspace) => projects.find((p) => p.id === w.projectId)?.name ?? "";
  return list
    .filter((w) => w.archivedAt)
    .toSorted((a, b) => b.archivedAt! - a.archivedAt!)
    .filter((w) => words.every((word) => `${w.name} ${project(w)} ${w.branch}`.toLowerCase().includes(word)));
}

/** Those an agent started come right after it, a step further in. */
export function tree(list: Workspace[]): { w: Workspace; depth: number }[] {
  const out: { w: Workspace; depth: number }[] = [];
  const add = (parent: string | undefined, depth: number) => {
    // The one that leads the others is on top.
    for (const w of list.toSorted((a, b) => Number(!!b.role) - Number(!!a.role))) if (parent ? w.parentId === parent : !w.parentId || !list.some((x) => x.id === w.parentId)) { out.push({ w, depth }); add(w.id, depth + 1); }
  };
  add(undefined, 0);
  return out;
}

/** As many as one goes back and forth between. */
export const AT_HAND = 8;

/**
 * Who is a step away on every page: the one that is open, those that need
 * somebody, the pinned ones and those at work, as many as there is room for. In
 * the order of the server's list, so that a row doesn't jump when a state changes.
 */
export function atHand(app: AppState, seen: Record<string, number>, here?: string): Workspace[] {
  const rank = (w: Workspace): number => {
    if (w.id === here) return 0;
    if (w.archivedAt) return -1;
    const group = filterOf(w, statusIn(app, w, seen[w.id]));
    return group === "needs" ? 1 : w.pinnedAt ? 2 : group === "working" ? 3 : -1;
  };
  const first = app.workspaces.map((w) => ({ w, n: rank(w) })).filter(({ n }) => n >= 0).toSorted((a, b) => a.n - b.n || (a.n === 2 ? a.w.pinnedAt! - b.w.pinnedAt! : 0)).slice(0, AT_HAND).map(({ w }) => w);
  return app.workspaces.filter((w) => first.includes(w));
}

/** How many pinned ones there was no room for. */
export const morePinned = (app: AppState, shown: Workspace[]): number => pinned(app.workspaces).filter((w) => !shown.includes(w)).length;
