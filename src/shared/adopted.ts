/** An agent without a task that Mindhead made one for: the same words for an orchestrator, its command line and the window. */

import type { Task, Workspace } from "./types.ts";
import { inWords } from "./usage.ts";

/** What a workspace is doing: its agent's state while it runs, and its own otherwise. */
export const doing = (w: Pick<Workspace, "state" | "agent">): string => (w.state === "running" ? w.agent.state : w.state);

/** "3h ago", "just now". */
export const since = (at: number, now = Date.now()): string => { const ago = inWords(now - at); return ago === "now" ? "just now" : `${ago} ago`; };

/** What was found, and what it is listed as. A workspace that is gone has no state any more. An adopted task is as old as its workspace. */
export const adoptedLine = (t: Pick<Task, "name" | "at">, w: { name: string; state?: string }, now = Date.now()): string =>
  `Mindhead found an agent of yours without a task, ${w.name} (${w.state ? `${w.state}, ` : ""}made ${since(t.at, now)}), and lists it as the task ${t.name}.`;
