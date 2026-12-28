/**
 * What comes out of a workspace was written by something the agent could
 * have replaced. It is only ever shown, and never decides anything, but it
 * still has to have the shape the rest of the program expects.
 */

import type { Vitals } from "../shared/signals.ts";
import { TEST_HISTORY, testRunFrom, type TestRun } from "../shared/tests.ts";
import { withoutControls } from "../shared/plain.ts";
import type { AgentState, Commit, EngineAnswer, ListeningPort, TerminalInfo, Workspace } from "../shared/types.ts";

const text = (value: unknown, max: number): string => (typeof value === "string" ? value.slice(0, max) : "");
const count = (value: unknown, max = 1e9): number => (typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(0, Math.floor(value)), max) : 0);
const list = (value: unknown, max: number): any[] => (Array.isArray(value) ? value.slice(0, max).filter((x) => x && typeof x === "object") : []);

const AGENT_STATES: AgentState[] = ["none", "starting", "working", "waiting", "idle", "exited"];

export function agentStatus(raw: any): Workspace["agent"] {
  const turn = raw?.turn && typeof raw.turn === "object" ? { at: Math.min(count(raw.turn.at, 8.64e15) || Date.now(), Date.now()), ...(raw.turn.ms === undefined ? {} : { ms: count(raw.turn.ms, 8.64e7) }) } : undefined;
  const said = raw?.cache && typeof raw.cache === "object" ? raw.cache : undefined;
  // A clock that runs ahead of this one would make a countdown too long.
  const at = said ? Math.min(count(said.at, 8.64e15), Date.now()) : 0;
  const cache = at ? { at, ...(said.ttlMs === undefined ? {} : { ttlMs: count(said.ttlMs, 8.64e7) }), ...(said.tokens === undefined ? {} : { tokens: count(said.tokens) }), ...(typeof said.model === "string" && /^[\w.\[\]-]{1,120}$/.test(said.model) ? { model: said.model } : {}) } : undefined;
  return {
    state: AGENT_STATES.includes(raw?.state) ? raw.state : "none",
    message: plain(raw?.message, 500) || undefined,
    failed: (raw?.state === "waiting" && raw.failed === true) || undefined,
    // Its clock may be off, or lie.
    since: Math.min(count(raw?.since, 8.64e15) || Date.now(), Date.now()),
    signedOut: raw?.signedOut === true || undefined,
    ownLogin: raw?.ownLogin === true || undefined,
    turn,
    cache,
  };
}

/**
 * What a supervisor saw of its agent. Its clock may differ from this one, so
 * `at` stays as it is and nothing else can be after it: with the time it got
 * here, that makes every other time one that isn't ahead of the clock here.
 */
export function vitals(raw: any): Vitals | undefined {
  const at = count(raw?.at, 8.64e15);
  if (!at) return undefined;
  const when = (value: unknown) => Math.min(count(value, 8.64e15), at) || undefined;
  const line = (value: unknown) => plain(value, 500).replace(/\s+/g, " ").trim();
  /** Something that came more than once. */
  const again = (said: any) => {
    const text = line(said?.text), times = count(said?.times, 1e6), last = when(said?.last);
    return text && times && last ? { text, times, first: Math.min(when(said.first) ?? last, last), last } : undefined;
  };
  const command = { text: line(raw.command?.text), since: when(raw.command?.since) };
  const status = { text: line(raw.status?.text).slice(0, 200), at: when(raw.status?.at) };
  const repeats = again(raw.repeats);
  const since = when(raw.stalled?.since);
  const counted = (value: unknown) => typeof value === "number" && Number.isFinite(value);
  return {
    at,
    output: when(raw.output),
    command: command.text && command.since ? { text: command.text, since: command.since } : undefined,
    status: status.text && status.at ? { text: status.text, at: status.at } : undefined,
    repeats: repeats && { ...repeats, ms: counted(raw.repeats.ms) ? count(raw.repeats.ms, 8.64e7) : undefined },
    errors: again(raw.errors),
    tokens: counted(raw.tokens) ? count(raw.tokens, 1e12) : undefined,
    stalled: since && counted(raw.stalled.tokens) ? { tokens: count(raw.stalled.tokens, 1e12), since } : undefined,
  };
}

export function terminals(raw: unknown): TerminalInfo[] {
  return list(raw, 64)
    .filter((t) => typeof t.id === "string" && /^[\w-]{1,64}$/.test(t.id))
    .map((t) => ({
      id: t.id,
      n: count(t.n),
      title: text(t.title, 80) || "Terminal",
      kind: t.kind === "agent" || t.kind === "setup" ? t.kind : "shell",
      cols: count(t.cols, 500),
      rows: count(t.rows, 300),
      running: t.running === true,
      exitCode: typeof t.exitCode === "number" ? t.exitCode : undefined,
    }));
}

export function ports(raw: unknown): ListeningPort[] {
  return list(raw, 200).map((p) => ({ port: count(p.port, 65535), loopback: p.loopback === true, by: text(p.by, 40).replace(/[^\w .@+()-]/g, "") || undefined })).filter((p) => p.port > 0);
}

export function changes(raw: any): Workspace["changes"] {
  if (!raw || typeof raw !== "object") return undefined;
  const commit = (value: unknown) => { try { return commitId(value); } catch { return undefined; } };
  return {
    files: count(raw.files), additions: count(raw.additions), deletions: count(raw.deletions), dirty: raw.dirty === true, ahead: count(raw.ahead),
    // An older supervisor says nothing of these.
    branch: typeof raw.branch === "string" ? plain(raw.branch, 250).replace(/\s/g, "") : undefined,
    head: commit(raw.head),
    base: commit(raw.base),
    rev: plain(raw.rev, 100) || undefined,
  };
}

export function testRuns(raw: unknown): TestRun[] | undefined {
  if (Array.isArray(raw)) return raw.slice(0, TEST_HISTORY).flatMap((run) => testRunFrom(run) ?? []);
}

export function kernel(raw: any): Record<string, string> {
  const facts = Object.fromEntries(["uid", "capEff", "capBnd", "noNewPrivs", "seccomp", "uidMap"].map((key) => [key, text(raw?.[key], 200)]));
  // Never truncate a scan: an unexpected node could be at the end.
  if (typeof raw?.devices === "string" && raw.devices.length <= 65536) facts.devices = raw.devices;
  return facts;
}

/** An older supervisor only says yes or no. */
export function engineAnswer(raw: any): EngineAnswer {
  if (!raw || typeof raw !== "object") return { up: raw === true };
  return { up: raw.up === true, open: typeof raw.open === "boolean" ? raw.open : undefined, error: plain(raw.error, 300).replace(/\s+/g, " ").trim() || undefined, ms: raw.ms === undefined ? undefined : count(raw.ms, 8.64e7) };
}

export function commits(raw: unknown): Commit[] {
  return list(raw, 200).map((c) => ({ id: plain(c.id, 64), subject: plain(c.subject, 300), at: count(c.at, 8.64e15) }));
}

export function commitId(raw: unknown): string {
  if (typeof raw !== "string" || !/^[0-9a-f]{40,64}$/.test(raw)) throw new Error("the workspace didn't name a commit");
  return raw;
}

/**
 * Words out of a workspace as plain text: nothing that a terminal or a
 * browser would act on, and not more than `max`.
 */
export function plain(raw: unknown, max: number): string {
  return typeof raw === "string" ? withoutControls(raw).slice(0, max) : "";
}

/**
 * A time out of a workspace: never after now, since its clock may run ahead,
 * and never so far off that a calendar can't show it.
 */
export function time(raw: unknown): number {
  return Math.min(count(raw, 8.64e15), Date.now());
}

/** A diff out of a workspace: plain text, whether it was cut, and the commit it used if known. */
export function diff(raw: unknown): { text: string; truncated: boolean; base?: string } {
  const said = raw as { text?: unknown; truncated?: unknown; base?: unknown } | null;
  let base: string | undefined;
  try { base = commitId(said?.base); } catch {}
  return { text: plain(said?.text, 4 * 1024 * 1024), truncated: said?.truncated === true, ...(base ? { base } : {}) };
}

/** What a workspace says it found in its agent's own words, checked and cut down. */
export function found(raw: unknown, max: number): { by: "person" | "agent"; text: string; at?: number; find?: { terminal: string; line: number; term: string } }[] {
  return list(raw, max).flatMap((h) => {
    const text = plain(h?.text, 1200);
    if (!text || (h.by !== "person" && h.by !== "agent")) return [];
    const at = time(h.at);
    const f = h.find;
    const term = plain(f?.term, 300);
    const find = f && typeof f.terminal === "string" && /^[\w-]{1,64}$/.test(f.terminal) && term
      ? { terminal: f.terminal, line: count(f.line, 100_000), term }
      : undefined;
    return [{ by: h.by as "person" | "agent", text, ...(at ? { at } : {}), ...(find ? { find } : {}) }];
  });
}
