/**
 * What the timers of a workspace say, from what its supervisor knows and the
 * clock. No React and nothing of the supervisor in here, so that the window
 * and `mindhead ls` say the same thing and it can be tried with a fixed time.
 */

import type { Workspace } from "./types.ts";

/** A prompt cache entry, as the window and the CLI get it. */
export interface CacheEntry {
  /** When the last request that used the cache went out. */
  at: number;
  /** How long the entry stays after that. */
  ttlMs: number;
  /** The context it holds: what a cold start sends again. */
  tokens?: number;
}

/** How long "cold" stays on screen once an entry went cold. */
export const COLD_MS = 20_000;

/** An entry this big is worth a word before it goes cold. */
export const BIG_CACHE = 100_000;

export type CachePhase = "warm" | "soon" | "cold";

/** The entry of an agent as the window and the CLI get it: there, how long it stays is always known. */
export function entryOf(agent: Pick<Workspace["agent"], "cache">): CacheEntry | undefined {
  const said = agent.cache;
  return said?.ttlMs ? { at: said.at, ttlMs: said.ttlMs, tokens: said.tokens } : undefined;
}

/** What to show of a cache entry at `now`, or nothing once it is cold and gone. */
export function cacheState(entry: CacheEntry, now: number): { phase: CachePhase; leftMs: number } | undefined {
  const leftMs = entry.at + entry.ttlMs - now;
  if (leftMs <= 0) return now - (entry.at + entry.ttlMs) < COLD_MS ? { phase: "cold", leftMs: 0 } : undefined;
  // The last minute, or the last fifth of a long one.
  return { phase: leftMs <= Math.max(60_000, entry.ttlMs / 5) ? "soon" : "warm", leftMs };
}

/** "4:05", "29:59". */
export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "12s", "4m 12s", "1h 04m". */
export function span(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
}

/** "128k". */
export function tokens(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
}

type Agent = Pick<Workspace["agent"], "state" | "turn">;

/** How long the agent's turn has been running, or how long the last one took. A turn goes on while it waits for an answer in the middle of it. */
export function turnState(agent: Agent, now: number): { running: boolean; ms: number } | undefined {
  const { turn } = agent;
  if (!turn || !["working", "waiting", "idle", "exited"].includes(agent.state)) return undefined;
  if (turn.ms !== undefined) return { running: false, ms: turn.ms };
  if (agent.state === "idle" || agent.state === "exited") return undefined;
  return { running: true, ms: now - turn.at };
}

type Timed = Agent & Pick<Workspace["agent"], "since" | "asks">;

/** Waiting for another agent is part of the work; waiting for a person isn't, and is counted by itself. */
export const awaitsPerson = (agent: Pick<Timed, "state" | "asks">): boolean => agent.state === "waiting" && agent.asks !== "agent";

/** "Working 4m 12s", "Worked 4m 12s", or "Waiting 4m 12s" while it is up to a person. */
export function turnText(agent: Timed, now: number): string | undefined {
  if (awaitsPerson(agent)) return `Waiting ${span(now - agent.since)}`;
  const turn = turnState(agent, now);
  return turn && `${turn.running ? "Working" : "Worked"} ${span(turn.ms)}`;
}

/** What the turn's timer says in a tooltip. While it waits for a person, that is where the turn's own time is. */
export function turnTip(agent: Timed, now: number): string | undefined {
  const turn = turnState(agent, now);
  if (awaitsPerson(agent)) {
    const so = turn && (turn.running ? `This turn has taken ${span(turn.ms)} so far.` : `The last turn took ${span(turn.ms)}.`);
    return ["How long it has been waiting for you.", so].filter(Boolean).join("\n");
  }
  return turn && (turn.running ? "How long this turn has been running." : "How long the last turn took.");
}

/** "Cache 4:05" or "Cache cold". */
export function cacheText(entry: CacheEntry, now: number): string | undefined {
  const state = cacheState(entry, now);
  return state && (state.phase === "cold" ? "Cache cold" : `Cache ${countdown(state.leftMs)}`);
}

/** What the cache timer says in a tooltip: when the cache goes cold, what that costs, and that it is an estimate. */
export function cacheTip(entry: CacheEntry, now: number): string | undefined {
  const state = cacheState(entry, now);
  if (!state) return undefined;
  const size = entry.tokens ? `about ${tokens(entry.tokens)} tokens of context` : "the whole context";
  if (state.phase === "cold") return `The prompt cache went cold. The next message sends ${size} again, and pays for all of it.`;
  return [
    `The prompt cache goes cold in ${countdown(state.leftMs)}.`,
    `After that the next message sends ${size} again, and pays for all of it.`,
    "An estimate, counted from the agent's last request.",
  ].join("\n");
}
