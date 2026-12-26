/** Finding words in what was said: the same in the controller, in a workspace and in the window. */

export interface Part { text: string; hit?: boolean }

/** Why a workspace's agent's side wasn't searched in full, in plain words. */
export const SKIPPED = {
  stopped: "Stopped, so only what was said to the agent and what it said at the end of its turns was searched.",
  offline: "Can't be reached right now, so the agent's side wasn't searched.",
  timeout: "Didn't answer in time, so the agent's side wasn't searched.",
  old: "Runs an older Mindhead, so the agent's side wasn't searched. Restart the workspace to update it.",
  partial: "The transcripts are large, so only the newest part of them was searched.",
} as const;

export interface Query {
  /** The words and phrases that were typed, lowercased and without their quotes. */
  words: string[];
  /** One expression for each, longer ones first, so that the longest match is marked. */
  all: RegExp[];
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The words and "quoted phrases" of a query, in any case. A phrase has to
 * be there as it was typed, though its words may be on different lines; a
 * phrase that isn't closed yet goes to the end of what was typed.
 */
export function parseQuery(query: string): Query {
  const words: string[] = [];
  for (const m of query.slice(0, 300).matchAll(/"([^"]*)"?|([^\s"]+)/g)) {
    const word = (m[1] ?? m[2] ?? "").replace(/\s+/g, " ").toLowerCase();
    if (word && !words.includes(word)) words.push(word);
  }
  const ordered = words.toSorted((a, b) => b.length - a.length);
  return { words, all: ordered.map((w) => new RegExp(w.split(" ").map(escape).join("\\s+"), "i")) };
}

/** Does the text have every word and phrase? */
export function has(text: string, q: Query): boolean {
  return q.all.every((r) => r.test(text));
}

/** Where the first of them is. */
export function locate(text: string, q: Query): { from: number; to: number } | undefined {
  let best: { from: number; to: number } | undefined;
  for (const r of q.all) {
    const m = r.exec(text);
    if (m && (!best || m.index < best.from)) best = { from: m.index, to: m.index + m[0].length };
  }
  return best;
}

/** The text as it is, with every match marked. */
export function mark(text: string, q: Query): Part[] {
  if (!q.all.length) return [{ text }];
  const parts: Part[] = [];
  let at = 0;
  for (const m of text.matchAll(new RegExp(q.all.map((r) => r.source).join("|"), "gi"))) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: m[0], hit: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** As much of the text around the first word as fits, cut at the ends of lines where one is near. */
export function around(text: string, q: Query, max: number): string {
  if (text.length <= max) return text;
  const at = locate(text, q);
  if (!at) return `${text.slice(0, max)}…`;
  let from = Math.max(0, at.from - Math.floor(max / 3));
  const start = text.indexOf("\n", from);
  if (from > 0 && start >= 0 && start < at.from) from = start + 1;
  let to = Math.min(text.length, from + max);
  const end = text.lastIndexOf("\n", to);
  if (to < text.length && end > at.to) to = end;
  // A phrase that is longer than the window is still shown whole.
  if (to < at.to) to = Math.min(text.length, at.to);
  return `${from > 0 ? "…\n" : ""}${text.slice(from, to)}${to < text.length ? "\n…" : ""}`;
}

/** A line of it for a list of hits: one line, with the words marked. */
export function snippet(text: string, q: Query, max = 200): Part[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return mark(flat, q);
  const at = locate(flat, q);
  if (!at) return [{ text: `${flat.slice(0, max)}…` }];
  // A little before the word, at a word if one is close.
  let from = Math.max(0, at.from - Math.floor(Math.max(0, max - (at.to - at.from)) / 3));
  const space = flat.indexOf(" ", from);
  if (from > 0 && space >= 0 && space < at.from) from = space + 1;
  let to = Math.min(flat.length, from + max);
  const end = flat.lastIndexOf(" ", to);
  if (to < flat.length && end > at.to) to = end;
  if (to < at.to) to = Math.min(flat.length, at.to);
  return mark(`${from > 0 ? "…" : ""}${flat.slice(from, to)}${to < flat.length ? "…" : ""}`, q);
}

/** More of it, as it was written, for when a hit is opened on its own. */
export function passage(text: string, q: Query, max = 800): Part[] {
  return mark(around(text.replace(/\r\n?/g, "\n").trim(), q, max), q);
}
