/**
 * The agent's own record of its conversation, read for what it says about the
 * prompt cache.
 *
 * Claude Code and Codex write a file per conversation and keep adding to it.
 * The supervisor reads the end of it when a turn ends or the agent waits for
 * somebody, so a workspace row can count down to the moment the cache goes
 * cold. Whatever a harness doesn't write down is left unknown.
 */

import { closeSync, readSync } from "node:fs";
import { join } from "node:path";
import { claudeCache, codexCache, codexThread } from "../shared/cache.ts";
import { findFilesNow, openFile } from "./files.ts";

const HOME = "/home/agent";
/** How much of the end of a record is read. A write that is further back than this is remembered instead, or stays unknown. */
const TAIL = 1024 * 1024;
/** How much of the start is read for what a conversation is, and for the model when its latest turn began before the part that is read. */
const HEAD = 256 * 1024;

export interface Entry {
  /** When the last request that used the cache went out. */
  at: number;
  ttlMs?: number;
  tokens?: number;
  model?: string;
}

export class Transcripts {
  /** How long the newest write in a conversation asked for, by file. */
  private readonly written = new Map<string, number>();

  /** Claude Code names its record in every hook it sends. */
  claude(named?: string): Entry | undefined {
    try {
      const path = named || findFilesNow(HOME, ".claude/projects/-workspace", jsonl)[0]?.file;
      if (!path) return undefined;
      const { at, tokens, ttlMs } = claudeCache(parsed(path), this.written.get(path));
      if (ttlMs) this.written.set(path, ttlMs);
      return at !== undefined && ttlMs !== undefined ? { at, ttlMs, tokens } : undefined;
    } catch {
      return undefined;
    }
  }

  /** Codex keeps one file per conversation, named by the day it began. */
  codex(thread?: string): Entry | undefined {
    try {
      const path = codexFile(thread);
      if (!path) return undefined;
      const { at, tokens, model } = codexCache(parsed(path), codexCache(parsed(path, HEAD, false)).model);
      return at !== undefined ? { at, tokens, model } : undefined;
    } catch {
      return undefined;
    }
  }
}

function codexFile(thread?: string): string | undefined {
  // A helper the agent started has a record of its own, which is newer than the conversation's.
  for (const { file } of findFilesNow(process.env.CODEX_HOME || join(HOME, ".codex"), "sessions", jsonl).slice(0, 8)) {
    const id = codexThread(parsed(file, HEAD, false)[0]);
    if (id && (!thread || id === thread)) return file;
  }
  return undefined;
}

const jsonl = (name: string) => name.endsWith(".jsonl");

/** The last `bytes` of a file, or with `tail` off the first, as lines. A file that is still being written may end in half a line; that one is left out. */
function parsed(path: string, bytes = TAIL, tail = true): unknown[] {
  const { fd, size } = openFile(path);
  try {
    const from = tail ? Math.max(0, size - bytes) : 0;
    const buffer = Buffer.alloc(Math.min(size, bytes));
    readSync(fd, buffer, 0, buffer.length, from);
    // What comes first is a whole line only if the read began at the start of the file.
    const lines = buffer.toString("utf8").split("\n").slice(from ? 1 : 0);
    const out: unknown[] = [];
    for (const line of lines) {
      try { out.push(JSON.parse(line)); } catch { /* not a line of a record */ }
    }
    return out;
  } finally {
    closeSync(fd);
  }
}
