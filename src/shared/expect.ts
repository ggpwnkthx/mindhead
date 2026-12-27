/** How long a task was expected to take, and how long its agent has been running: the same words for an orchestrator, its command line and the window. */

import type { Task, Workspace } from "./types.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/** "90s", "20m", "2h", "1h30m", as milliseconds. */
export function parseDuration(text: string): number {
  const found = /^(?=\d)(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text.trim().toLowerCase());
  if (!found) throw new Error(`"${text}" isn't a duration; write it like 90s, 20m, 2h or 1h30m`);
  const [h, m, s] = found.slice(1).map((n) => Number(n ?? 0)) as [number, number, number];
  const ms = h * HOUR + m * MINUTE + s * SECOND;
  if (!ms) throw new Error("a duration has to be more than zero");
  if (!Number.isSafeInteger(ms)) throw new Error(`"${text}" is too long`);
  return ms;
}

/** The other way round: "1h30m". */
export function duration(ms: number): string {
  const s = Math.floor(ms / SECOND);
  const parts = [[Math.floor(s / 3600), "h"], [Math.floor(s / 60) % 60, "m"], [s % 60, "s"]] as const;
  return parts.filter(([n]) => n).map(([n, unit]) => `${n}${unit}`).join("") || "0s";
}

/** For a time that goes on, where seconds are only of interest in the first minute. */
export const roughly = (ms: number) => duration(ms < MINUTE ? ms : ms - (ms % MINUTE));

/** For a sentence: "34 minutes", "2 hours 5 minutes". */
export function inFull(ms: number): string {
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (ms < 2 * MINUTE) return count(Math.floor(ms / SECOND), "second");
  if (ms < 2 * HOUR) return count(Math.floor(ms / MINUTE), "minute");
  const minutes = Math.floor(ms / MINUTE) % 60;
  return `${count(Math.floor(ms / HOUR), "hour")}${minutes ? ` ${count(minutes, "minute")}` : ""}`;
}

/** How long a task's agent has been running, without the time that doesn't count. */
export const ranFor = (ran: NonNullable<Task["ran"]>, now = Date.now()): number => ran.ms + (ran.since === undefined ? 0 : Math.max(0, now - ran.since));

type Timed = Pick<Task, "state" | "expect" | "ran" | "endedAt">;

/** "expected 20m, running 12m", or "running 34m, 20m expected" once that is passed. Nothing for a task without an expected duration. */
export function expectLine(t: Timed, now = Date.now()): string | undefined {
  if (!t.expect) return undefined;
  const expected = duration(t.expect);
  if (!t.ran) return `expected ${expected}`;
  const ms = ranFor(t.ran, t.endedAt ?? now);
  if (t.state !== "running") return `expected ${expected}, ran ${roughly(ms)}`;
  return ms > t.expect ? `running ${roughly(ms)}, ${expected} expected` : `expected ${expected}, running ${roughly(ms)}`;
}

/** The same for a row in a list, while its agent runs: "12m of 20m". */
export const expectShort = (t: Timed, now = Date.now()): string | undefined => (t.expect && t.ran && t.state === "running" ? `${roughly(ranFor(t.ran, now))} of ${duration(t.expect)}` : undefined);

/** What an agent is at, and since when, in a sentence: "It has been working for 5 minutes." */
export function atWork({ state, since, asks, failed }: Workspace["agent"], now = Date.now()): string {
  const long = ` for ${inFull(Math.max(0, now - since))}`;
  switch (state) {
    case "working": return `It has been working${long}.`;
    case "waiting":
      if (failed && !asks) return `Its last turn failed, and it has been waiting${long}.`;
      return `It has been waiting${asks ? " for an answer" : " in its terminal"}${long}.`;
    case "idle": return `It has been idle${long}.`;
    case "exited": return "Its harness has ended.";
    default: return "Its harness is still starting.";
  }
}

/** "12 minutes; you expected 10", with the unit only once where it is the same. */
export function longerThan(ms: number, expect: number): string {
  const [ran, expected] = [inFull(ms), inFull(expect)];
  const [n, unit, more] = expected.split(" ");
  return `${ran}; you expected ${!more && ran.split(" ").length === 2 && ran.endsWith(` ${unit}`) ? n : expected}`;
}
