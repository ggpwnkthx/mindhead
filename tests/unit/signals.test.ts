/** Whether a running agent gets anywhere: each signal on both sides of its threshold, with a clock that is passed in. */

import { expect, test } from "bun:test";
import { comparable, signalLines, signalsOf, THRESHOLDS, tripped, type SignalKind, type Vitals } from "../../src/shared/signals.ts";
import * as untrusted from "../../src/core/untrusted.ts";
import type { Task, Workspace } from "../../src/shared/types.ts";

const NOW = new Date(2026, 5, 1, 12).getTime();
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const ago = (ms: number) => NOW - ms;

const task = (patch: Partial<Task> = {}): Task => ({ id: "t0", projectId: "p0", name: "api", brief: "Build it", after: [], harness: "claude", model: "opus", state: "running", at: 1, ...patch });
let made = 0;
/** One that was accepted after its agent had run for so many minutes. */
const done = (minutes: number, patch: Partial<Task> = {}) => task({ id: `d${++made}`, state: "done", endedAt: ago(0), ran: { ms: minutes * MINUTE }, ...patch });

/** Its agent has been at work for a day, and the supervisor looked just now. */
const workspace = (vitals?: Partial<Vitals>, patch: Partial<Workspace> = {}): Workspace => ({
  id: "w0", state: "running", agent: { state: "working", since: ago(24 * 60 * MINUTE) },
  changes: { files: 2, additions: 10, deletions: 1, dirty: true, ahead: 0 },
  vitals: vitals && { at: NOW, got: NOW, ...vitals }, ...patch,
} as Workspace);

const signal = (kind: SignalKind, w: Workspace, t = task(), tasks: Task[] = [], now = NOW) => signalsOf(t, w, tasks, now).find((s) => s.kind === kind);
const agent = (state: Workspace["agent"]["state"], since = ago(24 * 60 * MINUTE)) => ({ agent: { state, since } });

const everything: Partial<Vitals> = {
  output: ago(20 * MINUTE),
  command: { text: "bun run build", since: ago(20 * MINUTE) },
  repeats: { text: "bun run test:e2e", times: 3, ms: 590 * SECOND, first: ago(50 * MINUTE), last: ago(20 * MINUTE) },
  errors: { text: "Error: no such table", times: 4, first: ago(50 * MINUTE), last: ago(20 * MINUTE) },
  stalled: { tokens: 240_000, since: ago(35 * MINUTE) },
};

test("quiet: silent for five minutes while it works", () => {
  const at = (ms: number) => signal("quiet", workspace({ output: ago(ms) }))!;
  expect(at(5 * MINUTE - 1)).toMatchObject({ tripped: false, value: 5 * MINUTE - 1, threshold: 5 * MINUTE });
  expect(at(5 * MINUTE)).toEqual({ kind: "quiet", tripped: true, value: 5 * MINUTE, threshold: 5 * MINUTE, since: ago(5 * MINUTE), evidence: { ms: 5 * MINUTE, command: undefined }, text: "no output for 5m 00s" });
});

test("quiet: goes by what the supervisor says, not by when the state began, which is on another clock", () => {
  for (const since of [ago(MINUTE), ago(60 * MINUTE), NOW]) expect(signal("quiet", workspace({ output: ago(6 * MINUTE) }, agent("working", since)))).toMatchObject({ tripped: true, value: 6 * MINUTE });
});

test("quiet: a command that prints nothing explains the silence for as long as it may take", () => {
  const at = (ms: number, text = "bun run test:e2e") => signal("quiet", workspace({ output: ago(ms), command: { text, since: ago(ms) } }))!;
  expect(at(10 * MINUTE)).toMatchObject({ tripped: false, threshold: 15 * MINUTE });
  expect(at(15 * MINUTE)).toMatchObject({ tripped: true, text: "no output for 15m 00s, on one command: bun run test:e2e" });
  expect(at(5 * MINUTE, "sleep 590")).toMatchObject({ tripped: true, threshold: 5 * MINUTE });
});

test("long-command: ten minutes of a test suite are fine, fifteen are not", () => {
  const at = (ms: number) => signal("long-command", workspace({ command: { text: "bun run test:e2e", since: ago(ms) } }))!;
  expect(at(10 * MINUTE).tripped).toBe(false);
  expect(at(15 * MINUTE - 1).tripped).toBe(false);
  expect(at(15 * MINUTE)).toEqual({ kind: "long-command", tripped: true, value: 15 * MINUTE, threshold: 15 * MINUTE, since: ago(15 * MINUTE), evidence: { command: "bun run test:e2e", ms: 15 * MINUTE }, text: "on one command for 15m 00s: bun run test:e2e" });
});

test("long-command: a long sleep trips sooner, a short one is like any command", () => {
  const at = (text: string, ms: number) => signal("long-command", workspace({ command: { text, since: ago(ms) } }))!;
  expect(at("sleep 590", 5 * MINUTE - 1).tripped).toBe(false);
  expect(at("sleep 590", 590 * SECOND)).toMatchObject({ tripped: true, threshold: 5 * MINUTE, text: "on one command for 9m 50s: sleep 590" });
  for (const text of ["sleep 10m; cat log", "cd app && sleep 600 && cat log", "sleep 0.5h"]) expect(at(text, 6 * MINUTE).tripped).toBe(true);
  for (const text of ["sleep 5 && bun run test:e2e", "echo sleep 590", "sleepy 590", "sleep 299"]) expect(at(text, 6 * MINUTE)).toMatchObject({ tripped: false, threshold: 15 * MINUTE });
});

test("repeated-command: three runs of ten minutes, but not two, nor three quick ones", () => {
  const at = (times: number, ms?: number) => signal("repeated-command", workspace({ repeats: { text: "bun run test:e2e", times, ms, first: ago(50 * MINUTE), last: ago(MINUTE) } }))!;
  expect(at(1, 600 * SECOND).tripped).toBe(false);
  expect(at(2, 600 * SECOND).tripped).toBe(false);
  expect(at(3, 590 * SECOND)).toEqual({ kind: "repeated-command", tripped: true, value: 3, threshold: 3, since: ago(50 * MINUTE), evidence: { command: "bun run test:e2e", times: 3, ms: 590 * SECOND }, text: "ran the same command 3 times, about 10m each: bun run test:e2e" });
  // In between it takes as many as make a quarter of an hour.
  expect([at(4, 3 * MINUTE), at(5, 3 * MINUTE)].map((s) => s.tripped)).toEqual([false, true]);
  // However short, and when nobody knows how long.
  expect([at(14, SECOND), at(15, SECOND), at(14), at(15)].map((s) => s.tripped)).toEqual([false, true, false, true]);
  expect([at(15, 200).text, at(15).text]).toEqual(["ran the same command 15 times, about 1s each: bun run test:e2e", "ran the same command 15 times: bun run test:e2e"]);
});

test("repeated-error: the fourth time", () => {
  const at = (times: number) => signal("repeated-error", workspace({ errors: { text: "Error: no such table", times, first: ago(30 * MINUTE), last: ago(MINUTE) } }))!;
  expect(at(3).tripped).toBe(false);
  expect(at(4)).toEqual({ kind: "repeated-error", tripped: true, value: 4, threshold: 4, since: ago(30 * MINUTE), evidence: { error: "Error: no such table", times: 4 }, text: "got the same error 4 times: Error: no such table" });
});

test("what was repeated is over an hour after the last time, also if the supervisor has nothing new to say", () => {
  const w = workspace({ repeats: { ...everything.repeats!, last: NOW }, errors: { ...everything.errors!, last: NOW } });
  const kinds = (later: number) => signalsOf(task(), w, [], NOW + later).map((s) => s.kind);
  expect(kinds(60 * MINUTE)).toEqual(["repeated-command", "repeated-error"]);
  expect(kinds(60 * MINUTE + 1)).toEqual([]);
});

test("no-progress: tokens since the last change", () => {
  const at = (n: number) => signal("no-progress", workspace({ stalled: { tokens: n, since: ago(35 * MINUTE) } }))!;
  expect(at(199_999).tripped).toBe(false);
  expect(at(200_000).tripped).toBe(true);
  expect(at(240_000)).toEqual({ kind: "no-progress", tripped: true, value: 240_000, threshold: 200_000, since: ago(35 * MINUTE), evidence: { tokens: 240_000, ms: 35 * MINUTE }, text: "240k tokens since the diff last changed 35m ago" });
});

test("no-progress: reading before the first change may cost more", () => {
  const at = (n: number, changes?: Partial<Workspace["changes"]>) => signal("no-progress", workspace({ stalled: { tokens: n, since: ago(35 * MINUTE) } }, { changes: changes && { files: 0, additions: 0, deletions: 0, dirty: false, ahead: 0, ...changes } }))!;
  expect(at(399_999, {}).tripped).toBe(false);
  expect(at(400_000, {})).toMatchObject({ tripped: true, threshold: 400_000, text: "400k tokens in 35m without a change to the code" });
  // It has committed something.
  expect(at(240_000, { ahead: 1 }).tripped).toBe(true);
  // Nobody has counted yet.
  expect(at(240_000)).toMatchObject({ tripped: false, threshold: 400_000 });
});

test("overtime: three times what comparable tasks took", () => {
  const others = [18, 19, 20, 21, 90].map((m) => done(m));
  const at = (ms: number, patch: Partial<Task> = {}) => signal("overtime", workspace(), task({ ran: { ms: 0, since: ago(ms) }, ...patch }), others)!;
  expect(at(60 * MINUTE - 1).tripped).toBe(false);
  expect(at(60 * MINUTE).tripped).toBe(true);
  expect(at(70 * MINUTE)).toEqual({ kind: "overtime", tripped: true, value: 70 * MINUTE, threshold: 60 * MINUTE, since: undefined, evidence: { ms: 20 * MINUTE, tasks: 5, alike: "model" }, text: "running 1h10m, comparable tasks took about 20m (5 tasks)" });
  // The orchestrator said that it takes longer.
  expect(at(70 * MINUTE, { expect: 120 * MINUTE })).toMatchObject({ tripped: false, threshold: 120 * MINUTE });
  // Time from before it was stopped counts, and the pause doesn't.
  expect(at(0, { ran: { ms: 50 * MINUTE, since: ago(10 * MINUTE) } }).value).toBe(60 * MINUTE);
});

test("overtime: not before half an hour, however quick the others were", () => {
  const others = [1, 2, 3].map((m) => done(m));
  const at = (ms: number) => signal("overtime", workspace(), task({ ran: { ms } }), others)!.tripped;
  expect([at(30 * MINUTE - 1), at(30 * MINUTE)]).toEqual([false, true]);
});

test("what each state of the agent means for each signal", () => {
  const t = task({ ran: { ms: 600 * MINUTE } });
  const others = [20, 20, 20].map((m) => done(m));
  const kinds = (a: Partial<Workspace["agent"]>) => signalsOf(t, workspace(everything, { agent: { since: NOW, state: "working", ...a } }), others, NOW).map((s) => s.kind);
  // What it did before counts always, and the task's clock goes on whatever the agent does.
  const always: SignalKind[] = ["repeated-command", "repeated-error", "no-progress", "overtime"];
  for (const state of ["working", "idle"] as const) expect(kinds({ state })).toEqual(["quiet", "long-command", ...always]);
  // It is silent because it waits, but a command that is open runs all the same.
  expect(kinds({ state: "waiting" })).toEqual(["long-command", ...always]);
  // Here the open command is "mindhead ask" itself.
  for (const asks of ["agent", "person"] as const) expect(kinds({ state: "waiting", asks })).toEqual(always);
  for (const state of ["exited", "starting", "none"] as const) expect(kinds({ state })).toEqual(always);
});

test("a silent sleep 590 under a harness that went idle after five seconds", () => {
  const at = (ms: number) => signalLines(signalsOf(task(), workspace({ output: ago(ms), command: { text: "sleep 590", since: ago(ms) } }, agent("idle", ago(ms - 5 * SECOND))), [], NOW));
  expect(at(5 * MINUTE - 1)).toEqual([]);
  expect(at(6 * MINUTE)).toEqual(["no output for 6m 00s, on one command: sleep 590", "on one command for 6m 00s: sleep 590"]);
});

test("an idle agent whose record can't be read is quiet after five minutes", () => {
  const at = (ms: number) => signalLines(signalsOf(task(), workspace({ output: ago(ms) }, agent("idle", ago(ms - 5 * SECOND))), [], NOW));
  expect([at(5 * MINUTE - 1), at(5 * MINUTE)]).toEqual([[], ["no output for 5m 00s"]]);
});

test("nothing is said of a task or a workspace that isn't running", () => {
  const w = workspace(everything);
  for (const state of ["waiting", "review", "failed", "done", "dropped"] as const) expect(signalsOf(task({ state }), w, [], NOW)).toEqual([]);
  for (const state of ["creating", "stopped", "unreachable", "removing", "error"] as const) expect(signalsOf(task(), { ...w, state }, [], NOW)).toEqual([]);
  expect(signalsOf(task(), undefined, [], NOW)).toEqual([]);
});

test("a signal whose facts are missing is left out", () => {
  const others = [20, 20, 20].map((m) => done(m));
  expect(signalsOf(task(), workspace(), others, NOW)).toEqual([]);
  expect(signalsOf(task(), workspace({ tokens: 900_000 }), others, NOW)).toEqual([]);
  // Its time is kept, but there is nothing to compare it with.
  expect(signalsOf(task({ ran: { ms: 600 * MINUTE } }), workspace(), others.slice(1), NOW)).toEqual([]);
  // Without vitals the time can still be compared.
  expect(signalsOf(task({ ran: { ms: 600 * MINUTE } }), workspace(), others, NOW).map((s) => s.kind)).toEqual(["overtime"]);
  for (const [fact, kind] of [["output", "quiet"], ["command", "long-command"], ["repeats", "repeated-command"], ["errors", "repeated-error"], ["stalled", "no-progress"]] as const) {
    expect(signalsOf(task(), workspace({ [fact]: everything[fact] }), [], NOW).map((s) => s.kind)).toEqual([kind]);
  }
});

test("the clocks of the supervisor and the controller may differ, and time goes on without a word", () => {
  for (const off of [-3 * 60 * MINUTE, 3 * 60 * MINUTE]) {
    // It looked when its own clock said `at`, and that arrived six minutes ago.
    const at = NOW + off, got = ago(6 * MINUTE);
    const w = workspace({
      at, got, output: at - 2 * MINUTE, command: { text: "make", since: at - 10 * MINUTE },
      repeats: { text: "make", times: 3, ms: 10 * MINUTE, first: at - 40 * MINUTE, last: at - 10 * MINUTE },
      errors: { text: "no", times: 4, first: at - 40 * MINUTE, last: at - 10 * MINUTE },
      stalled: { tokens: 240_000, since: at - 29 * MINUTE },
    } as Partial<Vitals>, agent("working", at - 60 * MINUTE));
    const by = Object.fromEntries(signalsOf(task(), w, [], NOW).map((s) => [s.kind, s]));
    expect([by.quiet!.value, by.quiet!.since]).toEqual([8 * MINUTE, ago(8 * MINUTE)]);
    expect([by["long-command"]!.value, by["long-command"]!.tripped]).toEqual([16 * MINUTE, true]);
    expect([by["repeated-command"]!.since, by["repeated-error"]!.since]).toEqual([ago(46 * MINUTE), ago(46 * MINUTE)]);
    expect(by["no-progress"]!.text).toBe("240k tokens since the diff last changed 35m ago");
  }
});

test("clocks ten minutes apart: one second into work is one second, through the checks of the controller", () => {
  const real = Date.now();
  for (const off of [-10 * MINUTE, 10 * MINUTE]) {
    const at = real + off;
    const w = (silent: number) => workspace(undefined, {
      agent: untrusted.agentStatus({ state: "working", since: at - SECOND }),
      vitals: { ...untrusted.vitals({ at, output: at - silent })!, got: real },
    });
    expect(signal("quiet", w(SECOND), task(), [], real)).toMatchObject({ tripped: false, value: SECOND });
    expect(signal("quiet", w(6 * MINUTE), task(), [], real)).toMatchObject({ tripped: true, value: 6 * MINUTE });
  }
});

test("a time in the future is now", () => {
  expect(signal("quiet", workspace({ output: NOW + MINUTE }))).toMatchObject({ value: 0, since: NOW });
});

test("other thresholds can be given", () => {
  const w = workspace({ output: ago(MINUTE) });
  expect(signalsOf(task(), w, [], NOW, { ...THRESHOLDS, quietMs: MINUTE })[0]).toMatchObject({ tripped: true, threshold: MINUTE });
});

test("only what has tripped gets a line, on one line and without control characters", () => {
  const signals = signalsOf(task(), workspace({
    output: ago(MINUTE), command: { text: `sleep 590 &&\n  echo \x1b[31m${"x".repeat(500)}`, since: ago(590 * SECOND) },
  }), [], NOW);
  expect(signals.map((s) => [s.kind, s.tripped])).toEqual([["quiet", false], ["long-command", true]]);
  expect(tripped(signals)).toEqual([signals[1]!]);
  const [text, ...more] = signalLines(signals);
  expect(more).toEqual([]);
  expect(text).toStartWith("on one command for 9m 50s: sleep 590 && echo [31mxxx");
  expect(text).toEndWith("x…");
  expect(text!.length).toBeLessThan(150);
});

test("comparable: the same harness and model if there are enough, else the harness, else the project", () => {
  const same = [10, 20, 60].map((m) => done(m));
  const harness = [30, 40].map((m) => done(m, { model: "haiku" }));
  const others = [100, 110].map((m) => done(m, { harness: "codex", model: undefined }));
  expect(comparable(task(), [...same, ...harness, ...others])).toEqual({ ms: 20 * MINUTE, tasks: 3, alike: "model" });
  expect(comparable(task(), [...same.slice(1), ...harness, ...others])).toEqual({ ms: 35 * MINUTE, tasks: 4, alike: "harness" });
  expect(comparable(task(), [...same.slice(2), ...harness.slice(1), ...others])).toEqual({ ms: 80 * MINUTE, tasks: 4, alike: "project" });
  expect(comparable(task(), [...same.slice(2), ...others.slice(1)])).toBeUndefined();
  // No model asked for is a choice of its own.
  expect(comparable(task({ model: undefined }), same)?.alike).toBe("harness");
});

test("comparable: only accepted tasks of the project whose time is known", () => {
  const two = [20, 20].map((m) => done(m));
  const none: Partial<Task>[] = [{ projectId: "p1" }, { state: "dropped" }, { state: "review" }, { state: "running" }, { state: "failed" }, { id: "t0" }, { ran: undefined, startedAt: ago(20 * MINUTE) }, { ran: { ms: 0 } }, { ran: { ms: 5, since: 1 }, endedAt: undefined }];
  for (const patch of none) expect(comparable(task(), [...two, done(20, patch)])).toBeUndefined();
  // Accepted while its clock still ran: it ended with the task.
  expect(comparable(task(), [...two, done(0, { ran: { ms: 10 * MINUTE, since: ago(70 * MINUTE) }, endedAt: ago(50 * MINUTE) }), done(40)])).toEqual({ ms: 25 * MINUTE, tasks: 4, alike: "model" });
});
