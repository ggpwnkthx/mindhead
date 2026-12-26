/** The timers of a workspace: how long its turn has been running, and how long its prompt cache stays warm. */

import { useEffect, useSyncExternalStore } from "react";
import type { Workspace } from "../shared/types.ts";
import { BIG_CACHE, cacheState, cacheTip, countdown, entryOf, span, tokens, turnState } from "../shared/timers.ts";
import { type Status, workspaceLook } from "./status.ts";
import { ago, go, statusOf, titleOf, useApp, usePrefs, useSeen } from "./store.ts";
import "./timers.css";

// ── One clock for every timer ────────────────────────────────────────────

const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;

function tick(): void {
  now = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(tick, 1000);
    // A tab in the background is given little time, so it catches up when it is looked at.
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
      document.removeEventListener("visibilitychange", tick);
    }
  };
}

const asleep = () => () => {};

/** The time, a second at a time, for as long as something that shows it is there. */
function useNow(active: boolean): number {
  return useSyncExternalStore(active ? subscribe : asleep, () => now, () => now);
}

// ── What to show ─────────────────────────────────────────────────────────

function useTurn(w: Workspace): { text: string; tip: string } | undefined {
  const { turnTimer } = usePrefs();
  const on = w.state === "running" && turnTimer && !!w.agent.turn;
  // Only a turn that is still running needs the clock.
  const now = useNow(on && w.agent.turn?.ms === undefined);
  const turn = on ? turnState(w.agent, now) : undefined;
  if (!turn) return undefined;
  return { text: `${turn.running ? "Working" : "Worked"} ${span(turn.ms)}`, tip: turn.running ? "How long this turn has been running." : "How long the last turn took." };
}

function useCache(w: Workspace, words: boolean): { phase: string; text: string; size?: string; tip: string } | undefined {
  const { cacheTimer } = usePrefs();
  // While the agent works it keeps its cache warm itself, so there is nothing to count.
  const entry = w.state === "running" && cacheTimer && ["idle", "waiting"].includes(w.agent.state) ? entryOf(w.agent) : undefined;
  const now = useNow(!!entry);
  const state = entry && cacheState(entry, now);
  if (!entry || !state) return undefined;
  const left = state.phase === "cold" ? "cold" : countdown(state.leftMs);
  return { phase: state.phase, text: `${words ? "Cache" : "cache"} ${left}`, size: entry.tokens ? ` · ${tokens(entry.tokens)}` : undefined, tip: cacheTip(entry, now)! };
}

// ── Where they are shown ─────────────────────────────────────────────────

/** What a cache timer says: its countdown, and how much it holds, which a narrow row leaves out. */
function Cache({ cache }: { cache: NonNullable<ReturnType<typeof useCache>> }) {
  return <span>{cache.text}{cache.size && <span className="size">{cache.size}</span>}</span>;
}

/** Shorter than the usual words, for where a name has to fit beside it. The sign next to it says the rest. */
const SHORT: Partial<Record<Status, string>> = { held: "Waiting", waiting: "", failed: "", lost: "" };

/** For a row of the list: its state in a word, and for how long. By the minute, because twenty clocks that count seconds are no rest for the eyes. */
export function StateTime({ w, status }: { w: Workspace; status: Status }) {
  const { turnTimer } = usePrefs();
  const word = SHORT[status] ?? workspaceLook(status).label;
  const at = w.state !== "running" ? undefined : status === "working" ? (turnTimer ? (w.agent.turn && w.agent.turn.ms === undefined ? w.agent.turn.at : w.agent.since) : undefined) : w.agent.since;
  return <time>{[word, at && ago(at)].filter(Boolean).join(" ")}</time>;
}

/** For a card or a line of a view: how long the turn has taken or took, by the second. */
export function TurnTimer({ w }: { w: Workspace }) {
  const turn = useTurn(w);
  return <time data-tip={turn?.tip}>{turn?.text ?? (w.state === "running" ? ago(w.agent.since) : "")}</time>;
}

/** What the tooltip of a row adds: how long the turn took, and what the cache holds. */
export function useTimerTip(): (w: Workspace) => string[] {
  const { turnTimer, cacheTimer } = usePrefs();
  return (w) => {
    if (w.state !== "running") return [];
    const turn = turnTimer ? turnState(w.agent, Date.now()) : undefined;
    const entry = cacheTimer && ["idle", "waiting"].includes(w.agent.state) ? entryOf(w.agent) : undefined;
    return [turn && `${turn.running ? "Working" : "Worked"} ${span(turn.ms)}`, entry && cacheTip(entry, Date.now())].filter((t): t is string => !!t);
  };
}

/** For a row of the list: the cache countdown, once there is something to hurry for. Until then it is in the tooltip and beside the agent's message box. */
export function CacheTimer({ w }: { w: Workspace }) {
  const cache = useCache(w, false);
  return cache && cache.phase !== "warm" ? <span className={`cache ${cache.phase}`} data-tip={cache.tip}><Cache cache={cache} /></span> : null;
}

/** For the facts about an agent: its turn, by the second. Nothing where there is none. */
export function TurnFact({ w }: { w: Workspace }) {
  const turn = useTurn(w);
  return turn ? <span className="timer" data-tip={turn.tip}>{turn.text}</span> : null;
}

/** Beside the box to write in: how long one has until the next message costs more. */
export function CacheLeft({ w }: { w: Workspace }) {
  const cache = useCache(w, true);
  return cache ? <span className={`cache ${cache.phase}`} data-tip={cache.tip}><Cache cache={cache} /></span> : null;
}

// ── Before a large cache goes cold ───────────────────────────────────────

/** What was already said, by workspace: the request its countdown was for. */
const told = new Map<string, number>();

/** A word when a large cache is about to go cold while its agent waits for a person. */
export function CacheAlerts() {
  const app = useApp();
  const seen = useSeen();
  const { cacheTimer } = usePrefs();
  const waiting = app.workspaces.filter((w) => w.state === "running" && (entryOf(w.agent)?.tokens ?? 0) >= BIG_CACHE && statusOf(w, seen[w.id]) === "waiting");
  const now = useNow(cacheTimer && waiting.length > 0);
  useEffect(() => {
    for (const w of waiting) {
      const entry = entryOf(w.agent)!;
      const state = cacheState(entry, now);
      if (state?.phase !== "soon" || told.get(w.id) === entry.at) continue;
      told.set(w.id, entry.at);
      if (document.hidden && "Notification" in window && Notification.permission === "granted") {
        const note = new Notification(`${titleOf(w)}: its prompt cache goes cold in ${countdown(state.leftMs)}`, { body: `It is waiting for you. After that the next message sends about ${tokens(entry.tokens!)} tokens again, and pays for all of them.`, tag: `${w.id}-cache` });
        note.onclick = () => { window.focus(); go(`/w/${w.id}`); note.close(); };
      }
    }
  }, [now]);
  return null;
}
