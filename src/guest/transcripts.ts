/**
 * What the harnesses wrote down about their conversations.
 *
 * Claude Code keeps a JSONL file per session under ~/.claude/projects and
 * Codex under ~/.codex/sessions: one line for each thing that happened.
 * Only what was said is of interest here, a person's messages and the
 * agent's answers, with the time each was written down.
 */

import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";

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
  const text = blocks(row.message?.content, /^text$/).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();
  if (/^<(local-command-|command-)/.test(text)) return;
  return said("person", text, at);
}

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
    const { size } = statSync(file);
    from = Math.max(0, size - maxBytes);
    bytes = size - from;
    if (from === 0) text = readFileSync(file, "utf8");
    else {
      const fd = openSync(file, "r");
      try {
        const buffer = Buffer.alloc(size - from);
        readSync(fd, buffer, 0, buffer.length, from);
        text = buffer.toString("utf8");
      } finally {
        closeSync(fd);
      }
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

/** The transcript files in a home folder, newest first. */
export function transcriptFiles(home: string): { file: string; kind: "claude" | "codex" }[] {
  const found: { file: string; kind: "claude" | "codex"; at: number }[] = [];
  const walk = (dir: string, kind: "claude" | "codex", depth: number) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const path = join(dir, e.name);
      if (e.isDirectory() && depth < 5) walk(path, kind, depth + 1);
      else if (e.isFile() && e.name.endsWith(".jsonl")) {
        try { found.push({ file: path, kind, at: statSync(path).mtimeMs }); } catch { /* gone again */ }
      }
    }
  };
  walk(join(home, ".claude", "projects"), "claude", 0);
  walk(join(process.env.CODEX_HOME ?? join(home, ".codex"), "sessions"), "codex", 0);
  return found.toSorted((a, b) => b.at - a.at).map(({ file, kind }) => ({ file, kind }));
}
