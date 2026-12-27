/** Archiving an agent and bringing it back: what the controller, the demo, the window and the command line have in common. */

import type { Workspace } from "./types.ts";

/** What came of bringing one back. */
export interface Back {
  /** It ran when it was archived, so it is started again. */
  started?: boolean;
  /** It was in a turn then, which can't be brought back. */
  cut?: boolean;
}

/** At work, about to be, or waiting for a word in the middle of it. */
export const inTurn = (agent: Pick<Workspace["agent"], "state">): boolean => ["starting", "working", "waiting"].includes(agent.state);
export const midTurn = (w: Pick<Workspace, "state" | "agent">): boolean => w.state === "running" && inTurn(w.agent);

export const isBack = (name: string, { cut }: Back): string => `${name} is back${cut ? ". The turn it was in was cut short." : ""}`;
