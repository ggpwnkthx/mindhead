/** What a task came from: the one answer for the board, the graph, the outline, the Tasks tab and `mindhead tasks`. */

import { withoutControls } from "./plain.ts";
import type { Task } from "./types.ts";
import { nameList } from "./waiting.ts";

/** The longest reason a task keeps. */
export const WHY_MAX = 200;

type Origin = Pick<Task, "because" | "why">;

/** The earlier tasks that led to it, by name. Empty for a task of the first set. */
export const becauseOf = (t: Origin): string[] => t.because ?? [];

/** "Came from cart-service and payments: totals were rounded twice", without a full stop. Empty when it came from nothing. */
export function cameFrom(t: Origin, most = 8): string {
  const names = becauseOf(t).map((name) => withoutControls(name));
  if (!names.length) return "";
  const why = t.why ? withoutControls(t.why).trim() : "";
  return `Came from ${nameList(names, most)}${why ? `: ${why}` : ""}`;
}

/** The tasks that came from this one, by name, in the order they were planned. */
export const ledTo = (name: string, tasks: readonly Task[]): string[] => tasks.filter((t) => becauseOf(t).includes(name)).map((t) => t.name);
