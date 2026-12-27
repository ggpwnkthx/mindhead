/** Mindhead's own shortcuts, how they are written, and how arrows go along a row. */

import type { KeyboardEvent as Pressed } from "react";

export const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** Ctrl belongs to the terminal, so elsewhere than on a Mac Mindhead's own shortcuts are with Ctrl and Shift. */
export const isMod = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => !e.altKey && (mac ? e.metaKey && !e.ctrlKey && !e.shiftKey : e.ctrlKey && e.shiftKey);
export const keyName = (key: string) => (mac ? `⌘${key}` : `Ctrl+Shift+${key}`);
/** For the few that are with Ctrl alone, on a Mac too. */
export const ctrlName = (key: string) => (mac ? `⌃${key}` : `Ctrl+${key}`);

/** Whether a dialog, the search or a menu lies over the page. */
export const covered = () => document.querySelector("dialog[open], .menu") !== null;

/**
 * Does what a shortcut of the page is for, unless something lies over the page:
 * then nobody sees what it would do. Neither the browser nor the terminal gets
 * the key in either case; the terminal looks for `mindhead`. `over` is for what
 * belongs to the layer itself.
 */
export function shortcut(e: Pick<KeyboardEvent, "preventDefault">, run: () => void, { over = false } = {}): void {
  e.preventDefault();
  (e as { mindhead?: boolean }).mindhead = true;
  if (over || !covered()) run();
}

/**
 * Arrows go along a row of links or choices, Home and End to its ends. Enter opens the one that has the keyboard.
 * Up and Down scroll the page, except with `upDown`, for a radio group, which takes all four.
 */
export function alongRow(e: Pressed<HTMLElement>, { upDown = false } = {}): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const all = [...e.currentTarget.children] as HTMLElement[];
  const at = all.indexOf(e.target as HTMLElement);
  const next = (at + 1) % all.length;
  const last = (at - 1 + all.length) % all.length;
  const to = { ArrowRight: next, ArrowLeft: last, Home: 0, End: all.length - 1, ...(upDown ? { ArrowDown: next, ArrowUp: last } : {}) }[e.key];
  if (at < 0 || to === undefined) return;
  e.preventDefault();
  all[to]!.focus();
}
