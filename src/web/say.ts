/** Saying something to an agent: now if it is idle, and after the turn it is in otherwise. */

import type { AppState, Workspace } from "../shared/types.ts";
import { typeInto } from "./at-prompt.tsx";
import { blanksLeft } from "./snippets.tsx";
import { attempt, rpc, sentWords, useApp } from "./store.ts";

export interface Say {
  /** It would go in at once. */
  now: boolean;
  /** What the button says: which of the two it will be. */
  label: "Send" | "Queue";
  /** What an empty box says, with the reason when a message would wait. */
  placeholder: string;
  /** Why the messages that are lined up don't go out. */
  why?: string;
  /** True if it went out or was lined up. Where the conversation may not be in view, `to` is whom to name in the notice about it. */
  send(text: string, to?: string): Promise<boolean>;
}

/** The way to talk to an agent, for every box there is. Each message waits its turn in the same queue. */
export const useSay = (w: Workspace): Say => sayTo(useApp(), w);

/** The same without a hook, for a list that has an entry for it. */
export function sayTo(app: AppState, w: Workspace): Say {
  const q = app.queued[w.id];
  const now = q?.ready ?? false;
  return {
    now,
    label: now ? "Send" : "Queue",
    placeholder: now ? "Message the agent" : q?.paused ? "Message the agent. The queue is paused." : q?.held ? `Message the agent. ${q.held}` : "Message the agent when it has finished this turn",
    why: q?.paused ? "Paused. Nothing goes out until you resume." : q?.held ? `Holding: ${q.held}` : q?.items.length && !now ? "Waiting for it to finish this turn." : undefined,
    async send(text, to) {
      const said = text.trim();
      // A blank left in a template would reach the agent as it is.
      if (!said || blanksLeft(said)) return false;
      // Idle: it goes in at once. At work: it waits for the turn to end. The button says which of the two it is.
      return (now ? await typeInto(w.id, (force) => rpc("queue.send", { workspaceId: w.id, text: said, force }), to && sentWords(`Sent to ${to}`)) : await attempt(() => rpc("queue.add", { workspaceId: w.id, text: said }), to ? `Queued for ${to}` : "Queued")).ok;
    },
  };
}
