/** The timers of a workspace: how long its turn has been running or it has been waiting, and how long its prompt cache stays warm. */

import { useEffect, useSyncExternalStore } from "react";
import type { Workspace } from "../shared/types.ts";
import { awaitsPerson, BIG_CACHE, cacheState, cacheTip, countdown, entryOf, tokens, turnText, turnTip } from "../shared/timers.ts";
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
  const on = w.state === "running" && turnTimer;
  // Only a turn or a wait that is still going on needs the clock.
  const now = useNow(on && (awaitsPerson(w.agent) || (!!w.agent.turn && w.agent.turn.ms === undefined)));
  const text = on ? turnText(w.agent, now) : undefined;
  return text ? { text, tip: turnTip(w.agent, now)! } : undefined;
}

function useCache(w: Workspace, words: boolean): { phase: string; text: string; size?: string; tip: string } | undefined {
  const { cacheTimer } = usePrefs();
  // While the agent works it keeps its cache warm itself, so there is nothing to count.
  const entry = w.state === "running" && cacheTimer && ["idle", "waiting"].includes(w.agent.state) ? entryOf(w.agent) : undefined;
  const now = useNow(!!entry);
  const state = entry && cacheState(entry, now);
  if (!entry || !state) return undefined;
  const left = state.phase === "cold" ? "cold" : countdown(state.leftMs);
  return { phase: state.phase, text: words ? `Cache ${left}` : left, size: entry.tokens ? ` · ${tokens(entry.tokens)}` : undefined, tip: cacheTip(entry, now)! };
}

// ── Where they are shown ─────────────────────────────────────────────────

/** What a cache timer says: its countdown, and how much it holds, which a narrow row leaves out. */
function Cache({ cache }: { cache: NonNullable<ReturnType<typeof useCache>> }) {
  return <span>{cache.text}{cache.size && <span className="size">{cache.size}</span>}</span>;
}

/** For a card or a line of a view: how long the turn has taken or took, or the wait for a person, by the second. */
export function TurnTimer({ w }: { w: Workspace }) {
  const turn = useTurn(w);
  return <time data-tip={turn?.tip}>{turn?.text ?? (w.state === "running" ? ago(w.agent.since) : "")}</time>;
}

/** For a row of the table, under "Cache", so without the word, which would push the size out of the column: the countdown, once there is something to hurry for. Until then it is beside the agent's message box. */
export function CacheTimer({ w }: { w: Workspace }) {
  const cache = useCache(w, false);
  return cache && cache.phase !== "warm" ? <span className={`cache ${cache.phase}`} data-tip={cache.tip}><Cache cache={cache} /></span> : null;
}

/** For the facts about an agent: its turn, or its wait for a person, by the second. Nothing where there is neither. */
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
