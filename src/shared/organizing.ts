/** Pinning an agent, archiving it and bringing it back: what the controller, the demo, the window and the command line have in common. */

import type { Workspace } from "./types.ts";

/** The pinned ones, in the order they were pinned. */
export function pinned(list: Workspace[]): Workspace[] {
  return list.filter((w) => w.pinnedAt && !w.archivedAt).toSorted((a, b) => a.pinnedAt! - b.pinnedAt!);
}

/** What came of bringing one back. */
export interface Back {
  /** It ran when it was archived, so it is started again. */
  started?: boolean;
  /** It was in a turn then, which can't be brought back. */
  cut?: boolean;
}

/** At work, about to be, or waiting for a word in the middle of it. A turn that failed is over, though the agent waits then. */
export const inTurn = ({ state, asks, failed }: Pick<Workspace["agent"], "state" | "asks" | "failed">): boolean => state === "starting" || state === "working" || (state === "waiting" && (!failed || !!asks));
export const midTurn = (w: Pick<Workspace, "state" | "agent">): boolean => w.state === "running" && inTurn(w.agent);

export const isBack = (name: string, { cut }: Back): string => `${name} is back${cut ? ". The turn it was in was cut short." : ""}`;

/** Whether archiving is offered. One that is being made or removed has to get to the end of that first. */
export const canArchive = (w: Pick<Workspace, "state" | "archivedAt">): boolean => !w.archivedAt && w.state !== "creating" && w.state !== "removing";

/** Why this one can't be archived right now, if it can't: who is at work under it would be left without it. */
export function whyNotArchived(w: Pick<Workspace, "id" | "name" | "role" | "state">, all: Workspace[]): string | undefined {
  if (!canArchive({ state: w.state })) return `${w.name} is busy; try again in a moment`;
  const under = all.filter((x) => x.parentId === w.id && !x.archivedAt && ["running", "creating", "unreachable"].includes(x.state)).map((x) => x.name);
  return under.length ? `${w.role ? "its agents are" : "what it started is"} still running: ${under.join(", ")}. Stop or remove them first` : undefined;
}
