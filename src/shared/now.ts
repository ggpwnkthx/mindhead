/**
 * What a running agent is doing right now, from what Mindhead has anyway, so that
 * nobody has to ask a model to read a terminal. No clock and nothing of the
 * controller in here, so that both command lines and the window say the same.
 */

import { roughly } from "./expect.ts";
import { withoutControls } from "./plain.ts";
import { cut, quoted } from "./quote.ts";
import type { Workspace } from "./types.ts";

export interface Now {
  /** The harness's own status line, or the agent's last message. */
  status?: string;
  /** The command it waits for, and for how long. */
  command?: { text: string; ms: number };
  /** Since the last output, counted like the signals do: see Vitals.output. */
  quietMs?: number;
  changes?: { files: number; additions: number; deletions: number };
}

/** Nothing for a workspace that doesn't run, or of which nothing is known. */
export function nowOf(workspace: Pick<Workspace, "state" | "agent" | "vitals" | "changes"> | undefined, now: number): Now | undefined {
  if (workspace?.state !== "running") return undefined;
  const { agent, vitals, changes } = workspace;
  /** For how long, for a time of the supervisor's. Its clock may differ from the one here. */
  const long = (at: number) => Math.max(0, now - (at + vitals!.got - vitals!.at));
  // The status line is from while it worked. Once it doesn't, what it said last is newer.
  const status = line((agent.state === "working" && vitals?.status?.text) || agent.message || "");
  // As with the signals: while a question of its own is open, the command is the one that asks.
  const runs = agent.state === "working" || agent.state === "idle" || (agent.state === "waiting" && !agent.asks);
  const out: Now = {
    ...(status ? { status } : {}),
    ...(runs && vitals?.command ? { command: { text: vitals.command.text, ms: long(vitals.command.since) } } : {}),
    ...(vitals?.output !== undefined ? { quietMs: long(vitals.output) } : {}),
    ...(changes ? { changes: { files: changes.files, additions: changes.additions, deletions: changes.deletions } } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** One fact per line, for people. The first two have words out of the workspace in them; `nowParts` tells them apart. */
export const nowLines = (now: Now | undefined): string[] => Object.values(nowParts(now)).flat();

/** What the workspace says, which has to be marked as such for an agent that reads it, and what Mindhead counted. */
export function nowParts(now: Now | undefined): { said: string[]; counted: string[] } {
  const { status, command, quietMs, changes } = now ?? {};
  return {
    said: [status && line(status), command && `on ${quoted(command.text, 120)} for ${roughly(command.ms)}`].filter((l) => !!l) as string[],
    counted: [
      quietMs !== undefined && `last output ${roughly(quietMs)} ago`,
      changes && (changes.files ? `${changes.files} file${changes.files === 1 ? "" : "s"}, +${changes.additions} -${changes.deletions}` : "no changes so far"),
    ].filter((l) => !!l) as string[],
  };
}

const line = (text: string) => cut(withoutControls(text.replace(/\s+/g, " ")).trim(), 200);
