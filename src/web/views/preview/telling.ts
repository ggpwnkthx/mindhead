/** Passing new errors on without being asked, for a person who wants that. */

import { useEffect, useRef } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PreviewError } from "../../preview-bridge.ts";
import { loadStored, saveStored, useApp } from "../../store.ts";
import { mayTell, remember, untold } from "./errors.ts";

/** One mistake often shows as several errors, a moment apart. */
const SETTLE_MS = 3000;
/** For how long a message that starts no turn keeps the next one back. The queue waits as long. */
const STALE_MS = 120_000;

/** Returns what marks errors as passed on, for those that a person sends. */
export function useTelling(w: Workspace, key: string, on: boolean, errors: readonly PreviewError[], tell: (errors: PreviewError[]) => Promise<unknown>): (errors: readonly PreviewError[]) => void {
  const queue = useApp().queued[w.id];
  const told = useRef<string[]>(undefined);
  told.current ??= loadStored<string[]>(key, []);
  const last = useRef<{ turn?: number; at: number }>(undefined);
  const latest = useRef(tell);
  latest.current = tell;
  const mark = (some: readonly PreviewError[]) => saveStored(key, (told.current = remember(told.current!, some)));

  const turn = w.agent.turn?.at;
  const may = on && mayTell(w.agent.state, queue);
  useEffect(() => {
    if (!may) return;
    const news = untold(errors, told.current!);
    if (!news.length) return;
    const since = Date.now() - Math.max(...news.map((e) => e.first));
    // What was said a moment ago hasn't shown as a turn yet.
    const rest = last.current && last.current.turn === turn ? last.current.at + STALE_MS - Date.now() : 0;
    const timer = setTimeout(() => {
      last.current = { turn, at: Date.now() };
      // Before it went out: one that can't be sent isn't tried again and again.
      mark(news);
      void latest.current(news);
    }, Math.max(rest, Math.min(SETTLE_MS, Math.max(0, SETTLE_MS - since))));
    return () => clearTimeout(timer);
  }, [may, errors, turn]);
  return mark;
}
