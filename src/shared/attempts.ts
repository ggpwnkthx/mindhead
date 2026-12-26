/** The starts of a task and why they failed: the same words for an orchestrator, its command line and the window. */

import { inFull } from "./expect.ts";
import { withoutControls } from "./plain.ts";
import { cut } from "./quote.ts";
import type { Task } from "./types.ts";

export type Attempt = NonNullable<Task["attempts"]>[number];

/** More than these are of no use to anybody. */
const KEPT = 20;
const WHY = 2000;

export const withAttempt = (list: Attempt[] | undefined, attempt: Attempt): Attempt[] => [...(list ?? []), attempt].slice(-KEPT);

/** The one that is under way, if there is one, gets its end. */
export function ended(list: Attempt[] | undefined, how: NonNullable<Attempt["how"]>, more: Pick<Attempt, "why" | "step" | "again"> = {}, now = Date.now()): Attempt[] | undefined {
  const last = list?.at(-1);
  if (!last || last.ended !== undefined) return list;
  return [...list!.slice(0, -1), { ...last, ...more, ...(more.why ? { why: cut(more.why.trim(), WHY) } : {}), ended: now, how }];
}

/** A reason's first line, and what else it says. */
export function reasonLines(why: string): [string, string] {
  const [first = "", ...rest] = why.trim().split("\n");
  return [withoutControls(first).trim(), withoutControls(rest.join("\n")).trim()];
}

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const VERBS = { failed: "failed", retried: "was started over", dropped: "was dropped", done: "finished the task" };

/**
 * A line for each start, and below it what else the reason says. Nothing for a
 * task whose only start had no trouble.
 */
export function attemptLines(t: Pick<Task, "attempts" | "state">, hostName: (id: string) => string | undefined): { line: string; more?: string }[] {
  const all = t.attempts ?? [];
  if (all.length < 2 && !all.some((a) => a.how === "failed" || a.why)) return [];
  return all.map((a, i) => {
    const host = a.hostId && hostName(a.hostId);
    const after = a.ended === undefined ? "" : ` after ${inFull(Math.max(0, a.ended - a.at))}`;
    const [first, more] = reasonLines(a.why ?? "");
    let line = `${ordinal(i + 1)} start ${a.how ? VERBS[a.how] : "is under way"}${host ? ` on ${host}` : ""}${after}${a.step ? ` at '${a.step}'` : ""}`;
    line += first ? `: ${cut(first, 300)}` : "";
    if (!/[.!?…]$/.test(line)) line += ".";
    if (a.again) line += i < all.length - 1 ? " Started again by Mindhead." : t.state === "waiting" ? " Mindhead starts it again." : "";
    return { line, ...(more ? { more } : {}) };
  });
}
