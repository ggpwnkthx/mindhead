/**
 * Which rows of a long conversation are in the page, and where one is in it.
 * Only what is near the visible part is drawn; the rest is empty room of about
 * the right height. Plain functions: the component measures, these decide.
 */

import type { Row } from "./turns.ts";

/** Rows are drawn this far above and below what can be seen. */
export const MARGIN = 700;
/** This close to the end counts as being there. */
export const AT_END = 48;
/** Older ones are asked for this far before the top is reached. */
const BEFORE_TOP = 900;

/** How high a row probably is, until it was there once. */
export function guess(row: Row): number {
  switch (row.type) {
    case "said": return 60 + lines(row.event.text) * 20;
    case "text": return 24 + lines(row.event.text) * 21;
    case "steps": return row.steps.length > 3 ? 40 : 12 + row.steps.length * 28;
    case "asked": return 90;
    default: return 32;
  }
}
const lines = (text: string) => Math.min(400, Math.ceil(text.length / 90) + (text.match(/\n/g)?.length ?? 0));

/** Where each row begins, and as the last one where they all end. */
export function offsets(rows: Row[], heights: ReadonlyMap<string, number>): number[] {
  const out = [0];
  for (const [i, row] of rows.entries()) out.push(out[i]! + (heights.get(row.key) ?? guess(row)));
  return out;
}

/** The row at a height. The last one below the end. */
export function rowAt(tops: number[], y: number): number {
  let low = 0;
  let high = Math.max(0, tops.length - 2);
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (tops[middle]! <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The rows to draw, from the first up to but without the last. */
export function visible(tops: number[], top: number, height: number): [number, number] {
  const n = tops.length - 1;
  if (n <= 0) return [0, 0];
  // Further down than there is anything: that is the end, also before anything was measured.
  const from = Math.min(Math.max(0, top), Math.max(0, tops[n]! - height));
  return [rowAt(tops, from - MARGIN), Math.min(n, rowAt(tops, from + height + MARGIN) + 1)];
}

export const isAtEnd = (top: number, height: number, full: number) => full - top - height <= AT_END;

/** What stays where it is while things change around it: a row, and how far its top is from that of the view. */
export interface Anchor { id: string; by: number }

export function anchorAt(rows: Row[], tops: number[], top: number): Anchor | undefined {
  const i = rowAt(tops, top);
  // The last of its events: when older steps come in above, they join the row at its front.
  return rows[i] && { id: rows[i].ids.at(-1)!, by: tops[i]! - top };
}

/** Where to scroll to so that the anchor is where it was, or nothing if it is gone. Below zero is above the first row, where it says that older ones are being read. */
export function topFor(anchor: Anchor, rows: Row[], tops: number[]): number | undefined {
  const i = rows.findIndex((r) => r.ids.includes(anchor.id));
  return i < 0 ? undefined : tops[i]! - anchor.by;
}

export const wantsOlder = (top: number, more: boolean, busy: boolean) => more && !busy && top < BEFORE_TOP;
