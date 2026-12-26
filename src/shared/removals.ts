/** Who removed a workspace, why, and what became of its work: the same words for an orchestrator, its command line and the window. */

import type { RemovedWorkspace, Task } from "./types.ts";
import { clockAt } from "./usage.ts";

const WHO: Record<RemovedWorkspace["by"], string> = { person: "A person", orchestrator: "The orchestrator", agent: "An agent", mindhead: "Mindhead" };

export const whoRemoved = (r: Pick<RemovedWorkspace, "by">): string => WHO[r.by];

/** "Mindhead removed its workspace to start it over", for a task's note. */
export const removedNote = (r: Pick<RemovedWorkspace, "by" | "why">): string => `${whoRemoved(r)} removed its workspace${r.why ? ` ${r.why}` : ""}`;

/** The same with when that was, and where its work is. */
export const removalLine = (r: RemovedWorkspace, now = Date.now()): string => `${removedNote(r)} (${clockAt(r.at, now)}). ${r.saved ? `Its work, uncommitted files included, is kept as ${r.saved} in the project's mirror.` : "Nothing of its work was saved."}`;

/** The workspace a task has, or else the last one it had. */
export const lastWorkspace = (t: Pick<Task, "workspaceId" | "leaving">): string | undefined => t.workspaceId ?? t.leaving?.at(-1);

/** What a task's note says beyond the line about its removal, which may be all there is to it. */
export const noteBeside = (note: string | undefined, r: RemovedWorkspace | undefined): string | undefined => (r && note === removedNote(r) ? undefined : note);
