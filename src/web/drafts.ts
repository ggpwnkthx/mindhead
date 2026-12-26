/**
 * What is being written and wasn't sent yet: messages to agents, and answers to
 * their questions. It is kept outside of the boxes it is written in, so that it
 * is still there after another tab or another agent was in front, and so that
 * other parts of the window can add to it. A reload forgets it.
 */

import { useSyncExternalStore } from "react";

const drafts = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

export const draftOf = (key: string): string => drafts.get(key) ?? "";

export function setDraft(key: string, text: string): void {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
  for (const listener of listeners) listener();
}

export function useDraft(key: string): [string, (text: string) => void] {
  const read = () => draftOf(key);
  return [useSyncExternalStore(subscribe, read, read), (text) => setDraft(key, text)];
}

/** Once `sent` went out. What somebody added to it while it was on its way stays. */
export function clearDraft(key: string, sent: string): void {
  const now = draftOf(key);
  if (now.startsWith(sent)) setDraft(key, now.slice(sent.length).trimStart());
}

/** What a box has after something was put into it: on a line of its own, below what was there. */
export function withInserted(before: string, text: string): string {
  return before.trim() ? `${before.replace(/\s+$/, "")}\n\n${text}` : text;
}
