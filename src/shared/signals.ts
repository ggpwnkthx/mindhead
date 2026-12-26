/**
 * Whether a running agent gets anywhere, as far as that can be told without a
 * model: how long it has been silent, how long it is on one command, what it
 * repeats, what it spends without a change, and how long others took. No clock
 * and nothing of the controller in here, so that `mindhead show`, `mindhead ls`
 * and the window say the same thing. The orchestrator is told of a signal once;
 * nothing is stopped.
 */

import { duration, ranFor, roughly } from "./expect.ts";
import { withoutControls } from "./plain.ts";
import { cut, quoted } from "./quote.ts";
import { span, tokens } from "./timers.ts";
import type { Task, Workspace } from "./types.ts";

const MINUTE = 60_000;

/**
 * What a supervisor saw of its agent: facts, no verdicts. Every time in it is
 * Unix ms on the supervisor's own clock, which may differ from the controller's;
 * `at` is what they are counted from. What it doesn't know is absent. Time goes
 * on by itself, so it only has to be sent again when something in it is different.
 */
export interface Vitals {
  /** When it looked. */
  at: number;
  /**
   * Since when silence counts: when the agent's terminal last put something out
   * by itself, not because somebody typed or resized it. Or, if that was later,
   * when the agent last began to work, stopped waiting for somebody or was given
   * a prompt: it had no reason to say anything before.
   */
  output?: number;
  /** A command of the agent that hasn't finished yet, the oldest if several. Not one that it put into the background, like a dev server: it doesn't wait for that. */
  command?: { text: string; since: number };
  /** The harness's own status line while it works, like "Grooving… (1m 8s · ↓ 488 tokens)", and when it was on the screen: a time in it stands still from then on. No signal goes by it. Absent for a harness that has none. */
  status?: { text: string; at: number };
  /** The finished command it repeated most, of the runs that ended in the last hour. A run counts for the time one typically takes, and for a minute at least: by number alone, a few "git status" would hide three runs of a long test suite. `ms`: how long one run took, typically: the one in the middle, so that a single run that hung or had to build everything first doesn't count for much. `first` and `last`: when the first and the last of them ended. */
  repeats?: { text: string; times: number; ms?: number; first: number; last: number };
  /** The failing output it saw most often in the last hour: a short excerpt, without what differs each time (times, paths of temporary files). */
  errors?: { text: string; times: number; first: number; last: number };
  /**
   * What its conversation has cost so far. What was read from the prompt cache
   * is left out: every request reads the whole context again, so with it the
   * number would say how many requests there were, not how much was done.
   */
  tokens?: number;
  /** What was spent since the diff last changed, counted like `tokens`, and when that was. If it never changed: since the conversation began. */
  stalled?: { tokens: number; since: number };
}

export type SignalKind = "quiet" | "long-command" | "repeated-command" | "repeated-error" | "no-progress" | "overtime";

/** What a signal goes by. Which of it is there depends on the kind. */
export interface Evidence {
  /** The command it is on, or that it repeats. */
  command?: string;
  /** The output that it saw again and again. */
  error?: string;
  /** How often. */
  times?: number;
  /** How long: the silence, the command so far, one run of a repeated command, the time since the diff changed, or what comparable tasks took. */
  ms?: number;
  tokens?: number;
  /** How many comparable tasks there were, and what they have in common with this one. */
  tasks?: number;
  alike?: Comparable["alike"];
}

export interface Signal {
  kind: SignalKind;
  /** The value has reached the threshold. */
  tripped: boolean;
  /** Milliseconds for quiet, long-command and overtime; a count for the repeated ones; tokens for no-progress. */
  value: number;
  /** In the same unit: the one that holds here, which can depend on the evidence. */
  threshold: number;
  /** Since when, on the clock of `now`. */
  since?: number;
  evidence: Evidence;
  /** For a person, on one line. The commands and errors in it come out of the workspace. */
  text: string;
}

/** When a signal trips. */
export const THRESHOLDS = {
  /** Harnesses that show a spinner are never silent, and the others say something after each step. A model that thinks hard can take a few minutes, but hardly five. */
  quietMs: 5 * MINUTE,
  /** A full test suite or an image build takes ten minutes now and then, and that is fine once. */
  commandMs: 15 * MINUTE,
  /** The same for a command that begins with a long sleep: it does nothing, and says so. Shorter waits, for a server or a CI run, are normal. */
  sleepMs: 5 * MINUTE,
  /** Twice is a check after a fix. The third run is the first that says something, if the runs are long enough. */
  repeats: 3,
  /** How often one run's typical time has to come to this: a quarter of the hour that is looked at. Not the sum of what the runs took, which a single slow one could fill alone. */
  repeatsMs: 15 * MINUTE,
  /** However short a command is, or if nobody knows how long it takes. Type checks and "git status" come up ten times in an hour of good work. */
  repeatsAnyway: 15,
  /** Somebody who fixes a test sees it fail two or three times on the way. */
  errors: 4,
  /** What was repeated is of interest for this long after the last time. The supervisor may have nothing new to say, so it has to end here. */
  latelyMs: 60 * MINUTE,
  /** More than writing a big change costs. A context that has to be sent again because its cache went cold, usually below 200k, doesn't get there alone. */
  stalledTokens: 200_000,
  /** The same before the first change: a big codebase is read first, and that can fill a whole context. */
  unstartedTokens: 400_000,
  /** So many times what comparable tasks took. Tasks differ, and twice as long is nothing special. */
  overtime: 3,
  /** But not before this: three times next to nothing is still next to nothing. */
  overtimeMs: 30 * MINUTE,
};
export type Thresholds = typeof THRESHOLDS;

/** Fewer tasks than this say nothing: with three, the one in the middle has company on both sides. */
const ENOUGH = 3;

export interface Comparable {
  /** What they took: the one in the middle, so that a single task that hung doesn't count for much. */
  ms: number;
  /** How many. */
  tasks: number;
  /** What they have in common with it, besides the project. */
  alike: "model" | "harness" | "project";
}

/**
 * How long comparable tasks ran: those of the same project that were accepted.
 * With the same harness and model if there are enough of them, else with the
 * same harness, else all. Nothing if those are too few as well. A dropped task
 * says nothing about how long the work takes, one in review may go on, and of
 * one that is older than `Task.ran` nobody knows.
 */
export function comparable(task: Task, tasks: Task[]): Comparable | undefined {
  const done = tasks.flatMap((t) => {
    if (t.id === task.id || t.projectId !== task.projectId || t.state !== "done" || !t.ran) return [];
    // One that was accepted while it still ran has nobody who stopped its clock.
    if (t.ran.since !== undefined && t.endedAt === undefined) return [];
    const ms = ranFor(t.ran, t.endedAt);
    return ms > 0 ? [{ t, ms }] : [];
  });
  const harness = done.filter(({ t }) => t.harness === task.harness);
  const model = harness.filter(({ t }) => t.model === task.model);
  for (const [alike, group] of [["model", model], ["harness", harness], ["project", done]] as const) {
    if (group.length >= ENOUGH) return { ms: median(group.map(({ ms }) => ms)), tasks: group.length, alike };
  }
  return undefined;
}

function median(list: number[]): number {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/**
 * Every signal that can be told of a task, tripped or not. None unless the task
 * and its workspace are running, and none whose facts are missing.
 *
 * "idle" doesn't mean that nothing runs: a harness without a spinner is idle
 * after a few silent seconds, also in the middle of a command. So what the
 * agent's state means depends on the signal:
 * - quiet: while it works or is idle. One that waits for somebody is silent
 *   with good reason, and one that starts or has ended has nothing to say.
 * - long-command: a command that is open in the harness's record is evidence by
 *   itself, so whenever there is a harness that can wait for it. Except while a
 *   question of the agent's is open: then the command is the one that asks.
 * - overtime: goes by the task's own clock, which knows when to stand still.
 * - the others: what it did before still counts, whatever it does now.
 */
export function signalsOf(task: Task, workspace: Workspace | undefined, tasks: Task[], now = Date.now(), thresholds: Thresholds = THRESHOLDS): Signal[] {
  if (task.state !== "running" || workspace?.state !== "running") return [];
  const { vitals, agent } = workspace;
  const speaks = agent.state === "working" || agent.state === "idle";
  const runs = speaks || (agent.state === "waiting" && !agent.asks);
  const out: Signal[] = [];
  const add = (kind: SignalKind, value: number, threshold: number, text: string, evidence: Evidence, since?: number) => out.push({ kind, tripped: value >= threshold, value, threshold, since, evidence, text });

  if (vitals) {
    /** A time of the supervisor's, on the clock here. Never later than now. */
    const here = (at: number) => Math.min(now, at + vitals.got - vitals.at);
    const { command, repeats, errors, stalled } = vitals;
    const commandMs = command && (sleeps(command.text) >= thresholds.sleepMs ? thresholds.sleepMs : thresholds.commandMs);

    if (speaks && vitals.output !== undefined) {
      // Not agent.since: that was cut to the clock here, and can't be converted.
      const since = here(vitals.output);
      const ms = now - since;
      // Many commands print nothing until they are done, so while one runs the silence is no news before the command is.
      add("quiet", ms, Math.max(thresholds.quietMs, commandMs ?? 0), `no output for ${span(ms)}${command ? `, on one command: ${line(command.text)}` : ""}`, { ms, command: command?.text }, since);
    }
    if (runs && command) {
      const since = here(command.since);
      const ms = now - since;
      add("long-command", ms, commandMs!, `on one command for ${span(ms)}: ${line(command.text)}`, { command: command.text, ms }, since);
    }
    if (repeats && now - here(repeats.last) <= thresholds.latelyMs) {
      const { text, times, ms } = repeats;
      const enough = ms ? Math.min(thresholds.repeatsAnyway, Math.max(thresholds.repeats, Math.ceil(thresholds.repeatsMs / ms))) : thresholds.repeatsAnyway;
      add("repeated-command", times, enough, `ran the same command ${count(times)}${ms ? `, about ${about(ms)} each` : ""}: ${line(text)}`, { command: text, times, ms }, here(repeats.first));
    }
    if (errors && now - here(errors.last) <= thresholds.latelyMs) {
      const { text, times } = errors;
      add("repeated-error", times, thresholds.errors, `got the same error ${count(times)}: ${line(text)}`, { error: text, times }, here(errors.first));
    }
    if (stalled) {
      const since = here(stalled.since);
      const ms = now - since;
      const c = workspace.changes;
      const untouched = c && !c.files && !c.ahead;
      // Without the counts nobody knows whether it has begun, so it gets the benefit of the doubt.
      const threshold = !c || untouched ? thresholds.unstartedTokens : thresholds.stalledTokens;
      const text = `${tokens(stalled.tokens)} tokens ${untouched ? `in ${roughly(ms)} without a change to the code` : `since the diff last changed ${roughly(ms)} ago`}`;
      add("no-progress", stalled.tokens, threshold, text, { tokens: stalled.tokens, ms }, since);
    }
  }

  const others = task.ran ? comparable(task, tasks) : undefined;
  if (others) {
    const ms = ranFor(task.ran!, now);
    // An orchestrator that expects more has its reasons.
    const threshold = Math.max(thresholds.overtimeMs, others.ms * thresholds.overtime, task.expect ?? 0);
    add("overtime", ms, threshold, `running ${roughly(ms)}, comparable tasks took about ${about(others.ms)} (${others.tasks} tasks)`, others);
  }
  return out;
}

export const tripped = (signals: Signal[]): Signal[] => signals.filter((s) => s.tripped);

/** What to show of them: a line for each that has tripped. */
export const signalLines = (signals: Signal[]): string[] => tripped(signals).map((s) => s.text);

/**
 * What a signal is about, for telling each thing once: its kind, with the
 * command or the error. Of a silence only the kind: its `since` moves with the
 * clocks, so it can't tell a new one from the same. A silence during a command
 * is that of the command as well, or both would be told, one after the other.
 */
export function causesOf({ kind, evidence: { command, error } }: Signal): string[] {
  if (kind === "quiet") return command ? [kind, `long-command:${command}`] : [kind];
  const about = command ?? error;
  return [about === undefined ? kind : `${kind}:${about}`];
}

/** The same as `text`, as a sentence for an agent: the command or the error at its end is quoted as code. */
export function signalSentence({ text, evidence }: Signal): string {
  const from = line(evidence.command ?? evidence.error ?? "");
  const said = from && text.endsWith(from) ? `${text.slice(0, -from.length)}${quoted(from)}` : text;
  return `${said[0]!.toUpperCase()}${said.slice(1)}.`;
}

const UNITS: Record<string, number> = { "": 1000, s: 1000, m: MINUTE, h: 60 * MINUTE, d: 24 * 60 * MINUTE };

/** How long a command sleeps before it does anything else: "sleep 590", or "cd app && sleep 10m; cat log". */
function sleeps(command: string): number {
  const found = /^\s*(?:cd\s+[^\s;&|]+\s*(?:&&|;)\s*)?sleep\s+(\d+(?:\.\d+)?)([smhd]?)(?=$|[\s;&|)])/.exec(command);
  return found ? Number(found[1]) * UNITS[found[2]!]! : 0;
}

const count = (times: number) => `${times} time${times === 1 ? "" : "s"}`;

/** Rounded, for what is typical and not measured: "10m" for 9m50s. */
const about = (ms: number) => (ms < MINUTE ? duration(Math.max(1000, ms)) : roughly(Math.round(ms / MINUTE) * MINUTE));

/** What came out of a workspace, on one line. */
const line = (text: string) => cut(withoutControls(text.replace(/\s+/g, " ")).trim(), 120);
