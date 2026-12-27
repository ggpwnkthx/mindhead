/**
 * What the harnesses wrote down about their conversations.
 *
 * Claude Code keeps a JSONL file per session under ~/.claude/projects and
 * Codex under ~/.codex/sessions: one line for each thing that happened.
 * Only what was said is of interest here, a person's messages and the
 * agent's answers, with the time each was written down.
 */

import { closeSync, readSync } from "node:fs";
import { join } from "node:path";
import { findFiles, openFile } from "./files.ts";

/** One thing that was said in a conversation. */
export interface Line { by: "person" | "agent"; text: string; at?: number }

/** This much of one file at most, the newest end: a long session's file can be very large. */
export const MAX_FILE = 16 * 1024 * 1024;

const parse = (line: string): any => {
  try {
    return JSON.parse(line);
  } catch {
    // A line that is cut off, or one that isn't JSON at all.
    return undefined;
  }
};

const when = (value: unknown): number | undefined => {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(at) ? at : undefined;
};

const said = (by: Line["by"], text: unknown, at: number | undefined): Line | undefined => {
  const clean = typeof text === "string" ? text.trim() : "";
  return clean ? { by, text: clean, ...(at ? { at } : {}) } : undefined;
};

const blocks = (content: unknown, kinds: RegExp): string =>
  Array.isArray(content) ? content.filter((b: any) => b && typeof b.text === "string" && kinds.test(b.type)).map((b: any) => b.text).join("\n") : typeof content === "string" ? content : "";

/** What a line of Claude Code's transcript says, if it is something somebody said. */
export function claudeLine(line: string): Line | undefined {
  const row = parse(line);
  if (row?.type !== "user" && row?.type !== "assistant") return;
  const at = when(row.timestamp);
  if (row.type === "assistant") return said("agent", blocks(row.message?.content, /^text$/), at);
  // A helper agent's own task isn't a person's, and neither is what comes back from a tool.
  if (row.isMeta === true || row.isSidechain === true) return;
  // What the harness adds to a person's turn, or writes in its place.
  const text = blocks(row.message?.content, /^text$/)
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "")
    .trim();
  // Asked before a paste is unwrapped: what was pasted may begin like one of these.
  if (/^<(local-command-|command-)/.test(text)) return;
  return said("person", text.replace(PASTED, "$2"), at);
}

/**
 * The two lines Claude Code puts around a paste. Each stands alone, the closing
 * one repeats the id and may be missing at the very end. What is between them is
 * the person's and isn't looked through again, so a tag they pasted stays.
 */
const PASTED = /^<pasted_content id="(\w+)">$([\s\S]*?)(?:^<\/pasted_content id="\1">$|(?![\s\S]))/gm;

/** What a line of Codex's rollout says, if it is something somebody said. */
export function codexLine(line: string): Line | undefined {
  const row = parse(line);
  const p = row?.payload;
  if (!p || typeof p !== "object") return;
  const at = when(row.timestamp);
  if (row.type === "response_item" && p.type === "message") {
    const text = blocks(p.content, /^(input_text|output_text|text)$/);
    if (p.role === "assistant") return said("agent", text, at);
    if (p.role === "user") return person(text, at);
  } else if (row.type === "event_msg") {
    if (p.type === "agent_message") return said("agent", p.message, at);
    if (p.type === "user_message") return person(p.message, at);
  }
}

/** What Codex puts in front of a person's own words isn't theirs. */
function person(text: string, at: number | undefined): Line | undefined {
  return said("person", text.replace(/<(environment_context|user_instructions|developer_instructions)>[\s\S]*?<\/\1>/g, ""), at);
}

/** Everything that was said in one transcript file, oldest first. */
export function readTranscript(file: string, parseLine: (line: string) => Line | undefined, maxBytes = MAX_FILE): { said: Line[]; bytes: number; partial: boolean } {
  let text: string;
  let from = 0;
  let bytes = 0;
  try {
    const { fd, size } = openFile(file);
    try {
      from = Math.max(0, size - maxBytes);
      bytes = size - from;
      const buffer = Buffer.alloc(bytes);
      text = buffer.toString("utf8", 0, readSync(fd, buffer, 0, bytes, from));
    } finally {
      closeSync(fd);
    }
  } catch {
    // Gone again, or unreadable: nothing to say about it.
    return { said: [], bytes: 0, partial: false };
  }
  const lines = text.split("\n");
  // Only the newest end was read, so the first line is a piece of one.
  if (from > 0) lines.shift();
  const said: Line[] = [];
  for (const line of lines) {
    const one = parseLine(line);
    // Codex writes what was said twice: as an event, and as what goes to the model.
    const last = said.at(-1);
    const twice = last && one && last.by === one.by && last.text === one.text && (last.at === undefined || one.at === undefined || Math.abs(last.at - one.at) < 60_000);
    if (one && !twice) said.push(one);
  }
  return { said, bytes, partial: from > 0 };
}

const jsonl = (name: string) => name.endsWith(".jsonl");

/** The transcript files in a home folder, newest first. */
export async function transcriptFiles(home: string): Promise<{ file: string; kind: "claude" | "codex" }[]> {
  const claude = await findFiles(home, join(".claude", "projects"), jsonl);
  const codex = await findFiles(process.env.CODEX_HOME ?? join(home, ".codex"), "sessions", jsonl);
  return [...claude.map((f) => ({ ...f, kind: "claude" as const })), ...codex.map((f) => ({ ...f, kind: "codex" as const }))]
    .toSorted((a, b) => b.at - a.at).map(({ file, kind }) => ({ file, kind }));
}
