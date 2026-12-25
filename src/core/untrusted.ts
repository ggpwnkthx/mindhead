/**
 * What comes out of a workspace was written by something the agent could
 * have replaced. It is only ever shown, and never decides anything, but it
 * still has to have the shape the rest of the program expects.
 */

import type { AgentState, Commit, ListeningPort, TerminalInfo, Workspace } from "../shared/types.ts";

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
    message: text(raw?.message, 500) || undefined,
    // Its clock may be off, or lie.
    since: Math.min(count(raw?.since, 8.64e15) || Date.now(), Date.now()),
    signedOut: raw?.signedOut === true || undefined,
    ownLogin: raw?.ownLogin === true || undefined,
    turn,
    cache,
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
  return { files: count(raw.files), additions: count(raw.additions), deletions: count(raw.deletions), dirty: raw.dirty === true, ahead: count(raw.ahead) };
}

export function kernel(raw: any): Record<string, string> {
  return Object.fromEntries(["uid", "capEff", "capBnd", "noNewPrivs", "seccomp", "uidMap"].map((key) => [key, text(raw?.[key], 200)]));
}

export function commits(raw: unknown): Commit[] {
  return list(raw, 200).map((c) => ({ id: text(c.id, 64), subject: text(c.subject, 300), at: count(c.at, 8.64e15) }));
}

export function commitId(raw: unknown): string {
  if (typeof raw !== "string" || !/^[0-9a-f]{40,64}$/.test(raw)) throw new Error("the workspace didn't name a commit");
  return raw;
}
