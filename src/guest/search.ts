/**
 * What a workspace answers when it is asked what was said in it: what
 * the harness wrote down, if it keeps transcripts, and the agent's
 * terminal otherwise. Only the passages around the words come back.
 */

import { around, has, locate, parseQuery } from "../shared/search.ts";
import { breaks } from "./files.ts";
import type { Terminal } from "./terminals.ts";
import { claudeLine, codexLine, MAX_FILE, readTranscript, transcriptFiles, type Line } from "./transcripts.ts";

export interface Found {
  by: Line["by"];
  /** The passage around the first word. */
  text: string;
  at?: number;
  /** Where it is on the terminal, so that a browser can go there: the line it starts on, and a word on it. */
  find?: { terminal: string; line: number; term: string };
}

/** This much of all the files together. */
const MAX_TOTAL = 48 * 1024 * 1024;
/** How many lines around one with a word in it make a passage. */
const NEAR = 3;
const PASSAGE = 1000;

/** What the harness's transcripts say, newest first. Nothing here means that there are none. */
export async function inTranscripts(home: string, query: string, limit: number, maxFile = MAX_FILE, maxTotal = MAX_TOTAL): Promise<{ hits: Found[]; more: number; partial: boolean } | undefined> {
  const files = await transcriptFiles(home);
  if (!files.length) return undefined;
  const q = parseQuery(query);
  if (!q.all.length) return { hits: [], more: 0, partial: false };
  const all: Line[] = [];
  let left = maxTotal;
  let partial = false;
  const rest = breaks();
  for (const { file, kind } of files) {
    await rest();
    if (left <= 0) {
      partial = true;
      break;
    }
    const read = readTranscript(file, kind === "claude" ? claudeLine : codexLine, Math.min(maxFile, left));
    for (const s of read.said) all.push(s);
    partial ||= read.partial;
    left -= read.bytes;
  }
  const found = all.filter((s) => has(s.text, q)).toSorted((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return { hits: found.slice(0, limit).map((s) => ({ by: s.by, text: around(s.text, q, PASSAGE), ...(s.at ? { at: s.at } : {}) })), more: Math.max(0, found.length - limit), partial };
}

/** Where the words are in a terminal's scrollback, newest first. All of them have to be within a few lines of each other. */
export async function inTerminal(terminal: Terminal, query: string, limit: number): Promise<{ hits: Found[]; more: number }> {
  const q = parseQuery(query);
  const lines = q.all.length ? await terminal.lines() : [];
  const found: Found[] = [];
  let until = -1;
  /** Where a match starts on line n of these, if it starts there: a phrase may go on over the next lines. */
  const starts = (list: { text: string }[], n: number) => {
    const at = locate(list.slice(n, n + NEAR + 1).map((l) => l.text).join("\n"), q);
    return at && at.from < list[n]!.text.length ? at : undefined;
  };
  for (let i = 0; i < lines.length; i++) {
    if (i <= until || !starts(lines, i)) continue;
    const near = lines.slice(Math.max(0, i - NEAR), i + NEAR + 1);
    const passage = near.map((l) => l.text).join("\n");
    if (!has(passage, q)) continue;
    // One hit for a stretch of lines: the next ones are part of this passage.
    until = i + NEAR;
    // The browser is sent to the first line of the passage that has the word, or that a phrase starts on.
    const first = near.map((l, n) => ({ line: l.at, text: l.text, at: starts(near, n) })).find((l) => l.at)!;
    const { from, to } = first.at!;
    found.push({ by: "agent", text: passage, find: { terminal: terminal.id, line: first.line, term: first.text.slice(from, Math.min(to, first.text.length)) } });
  }
  const newest = found.toReversed();
  return { hits: newest.slice(0, limit), more: Math.max(0, newest.length - limit) };
}
