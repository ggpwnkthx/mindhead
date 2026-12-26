/** What the list shows first, and what it keeps out of the way. Nothing of React here, so that it can be tried without a browser. */

import type { AppState, Workspace } from "../shared/types.ts";

/** The pinned ones, in the order they were pinned. */
export function pinnedFirst(list: Workspace[]): Workspace[] {
  return list.filter((w) => w.pinnedAt && !w.archivedAt).toSorted((a, b) => a.pinnedAt! - b.pinnedAt!);
}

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
