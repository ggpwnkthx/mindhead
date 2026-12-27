/** Passing new errors on without being asked, for a person who wants that. */

import { useEffect, useMemo, useRef, useState } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PreviewError } from "../../preview-bridge.ts";
import { loadStored, saveStored, useApp } from "../../store.ts";
import { mayTell, remember, type Sent, sentSign, untold, withSent } from "./errors.ts";

/** One mistake often shows as several errors, a moment apart. */
const SETTLE_MS = 3000;
/** For how long a message that starts no turn keeps the next one back. The queue waits as long. */
const STALE_MS = 120_000;

/**
 * Sends a message about them. Writing it takes a moment, so right before it goes out it calls
 * `begin` with the errors that are in it, and sends nothing if that says no.
 */
export type Tell = (errors: PreviewError[], begin: (listed: readonly PreviewError[]) => boolean) => Promise<unknown>;

/** When something goes out by itself. No React, so that it can be tested. */
export class Teller {
  private timer?: ReturnType<typeof setTimeout>;
  private last?: { turn?: number; at: number };
  /** The message that is being written. Another one, or none, when it isn't wanted any more. */
  private writing?: object;
  private may = false;

  constructor(private told: string[], private readonly save: (told: string[]) => void, private readonly tell: Tell) {}

  /** The agent knows these, or needn't. */
  mark = (errors: readonly PreviewError[]): void => this.save((this.told = remember(this.told, errors)));

  /** How things are now. `on` is what the person switched on, `may` whether the agent could be told right away. */
  look({ on, may, errors, turn }: { on: boolean; may: boolean; errors: readonly PreviewError[]; turn?: number }): void {
    if (!on) return this.stop();
    clearTimeout(this.timer);
    this.may = may;
    const news = may ? untold(errors, this.told) : [];
    if (!news.length) return;
    const since = Date.now() - Math.max(...news.map((e) => e.first));
    // What was said a moment ago hasn't shown as a turn yet.
    const rest = this.last && this.last.turn === turn ? this.last.at + STALE_MS - Date.now() : 0;
    this.timer = setTimeout(() => void this.write(news, turn), Math.max(rest, Math.min(SETTLE_MS, Math.max(0, SETTLE_MS - since))));
  }

  /** Switched off, or the preview was closed. Also for a message that is being written. */
  stop(): void {
    clearTimeout(this.timer);
    this.writing = undefined;
    this.may = false;
  }

  private async write(news: PreviewError[], turn: number | undefined): Promise<void> {
    const mine = (this.writing = {});
    const last = (this.last = { turn, at: Date.now() });
    let begun = false;
    try {
      await this.tell(news, (listed) => {
        if (this.writing !== mine || !this.may) return false;
        begun = true;
        // Before it goes out: one that can't be sent isn't tried again and again. What there was no room for comes after the next turn.
        this.mark(listed);
        return true;
      });
    } finally {
      // Nothing was said, so nothing has to be waited for.
      if (!begun && this.last === last) this.last = undefined;
    }
  }
}

/** Returns what marks errors as passed on, for those that a person sends. */
export function useTelling(w: Workspace, key: string, on: boolean, errors: readonly PreviewError[], tell: Tell): (errors: readonly PreviewError[]) => void {
  const queue = useApp().queued[w.id];
  const latest = useRef(tell);
  latest.current = tell;
  const [teller] = useState(() => new Teller(loadStored<string[]>(key, []), (told) => saveStored(key, told), (news, begin) => latest.current(news, begin)));
  const turn = w.agent.turn?.at;
  const may = mayTell(w.agent.state, queue);
  useEffect(() => teller.look({ on, may, errors, turn }), [teller, on, may, errors, turn]);
  useEffect(() => () => teller.stop(), [teller]);
  return teller.mark;
}

/** When an error was sent to the agent, whoever sent it, and what notes that. It goes by what the error says, so it holds after a reload. */
export function useSent(key: string): [at: (e: PreviewError) => number | undefined, note: (errors: readonly PreviewError[]) => void] {
  const [sent, setSent] = useState(() => loadStored<Sent>(key, []));
  const at = useMemo(() => { const all = new Map(sent); return (e: PreviewError) => all.get(sentSign(e)); }, [sent]);
  return [at, (errors) => setSent((now) => { const next = withSent(now, errors); saveStored(key, next); return next; })];
}
