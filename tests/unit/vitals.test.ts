/** What the supervisor sees of its agent, from recorded lines and with a clock that is passed in, and how it gets to the controller. */

import { afterAll, afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { appendFileSync, mkdirSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Controller } from "../../src/core/controller.ts";
import { Link } from "../../src/core/link.ts";
import * as untrusted from "../../src/core/untrusted.ts";
import type { Engine } from "../../src/engine/engine.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { AgentVitals, Conversation } from "../../src/guest/vitals.ts";
import { Session } from "../../src/guest/activity.ts";
import { signalsOf, tripped, type Vitals } from "../../src/shared/signals.ts";
import type { RepoSummary, Task, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import { tempDir } from "../home.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const T0 = Date.UTC(2026, 5, 1, 12);
const at = (ms: number) => T0 + ms;

const row = (ms: number, data: object) => JSON.stringify({ timestamp: new Date(at(ms)).toISOString(), ...data }) + "\n";
const says = (ms: number, role: "user" | "assistant", content: unknown, more: object = {}) => row(ms, { type: role, message: { role, content, ...more } });
let calls = 0;
/** Claude Code runs a command. */
const starts = (ms: number, id: string, command: string, input: object = {}) => says(ms, "assistant", [{ type: "tool_use", id, name: "Bash", input: { command, description: `Run it ${++calls}`, ...input } }]);
const ends = (ms: number, id: string, content = "done", is_error = false) => says(ms, "user", [{ type: "tool_result", tool_use_id: id, content, is_error }]);
const run = (from: number, to: number, command: string, output?: string, failed?: boolean) => { const id = `toolu_${++calls}`; return starts(from, id, command) + ends(to, id, output, failed); };
/** An answer of Claude Code's: so much of it is new. */
const answers = (ms: number, id: string, tokens: number, more: object = {}) => row(ms, { type: "assistant", message: { id, role: "assistant", content: [{ type: "text", text: id }], usage: { input_tokens: 2, cache_creation_input_tokens: tokens - 102, cache_read_input_tokens: 150_000, output_tokens: 100 } }, ...more });
const codex = (ms: number, payload: object, type = "response_item") => row(ms, { type, payload });
const counts = (ms: number, input: number, cached: number, output: number) => codex(ms, { type: "token_count", info: { total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output } } }, "event_msg");

function read(lines: string, format: "claude" | "codex" | "pi" | "copilot" = "claude", ...rest: [whole?: boolean, changedAt?: number]) {
  const c = new Conversation("abc", format, ...rest);
  feed(c, lines);
  return c;
}
const feed = (c: Conversation, lines: string) => lines.trimEnd().split("\n").forEach((l, i) => c.line(l, i));

test("the command it waits for: the oldest that has no result yet", () => {
  const c = read(says(0, "user", "test it") + starts(SECOND, "a", "bun run\n  test:e2e") + starts(2 * SECOND, "b", "ls"));
  expect(c.command()).toEqual({ text: "bun run test:e2e", since: at(SECOND) });
  feed(c, ends(3 * SECOND, "a"));
  expect(c.command()).toEqual({ text: "ls", since: at(2 * SECOND) });
  // The harness that waited for it is gone.
  expect(c.command(at(MINUTE))).toBeUndefined();
  feed(c, ends(4 * SECOND, "b"));
  expect(c.command()).toBeUndefined();
});

test("a command that was broken off, or put into the background, isn't waited for", () => {
  const c = read(says(0, "user", "go") + starts(SECOND, "a", "sleep 590"));
  expect(c.command()?.text).toBe("sleep 590");
  feed(c, says(MINUTE, "user", "Never mind"));
  expect(c.command()).toBeUndefined();
  feed(c, starts(2 * MINUTE, "b", "bun run dev", { run_in_background: true }));
  expect(c.command()).toBeUndefined();
  // What is no command isn't one, however long it takes.
  feed(c, says(3 * MINUTE, "assistant", [{ type: "tool_use", id: "c", name: "Read", input: { file_path: "a" } }]));
  expect(c.command()).toBeUndefined();
});

test("the same long command three times counts more than short ones that came more often", () => {
  let lines = "";
  for (let i = 0; i < 3; i++) lines += run(i * 12 * MINUTE, i * 12 * MINUTE + 590 * SECOND, "bun run test:e2e");
  for (let i = 0; i < 6; i++) lines += run(36 * MINUTE + i * SECOND, 36 * MINUTE + i * SECOND + 50, "git status");
  const c = read(lines);
  expect(c.repeats(at(37 * MINUTE))).toEqual({ text: "bun run test:e2e", times: 3, ms: 590 * SECOND, first: at(590 * SECOND), last: at(24 * MINUTE + 590 * SECOND) });
  // Two long runs hide nothing that came often.
  const often = Array.from({ length: 15 }, (_, i) => run(i * SECOND, i * SECOND + 50, "git status")).join("");
  expect(read(run(0, 10 * MINUTE, "make") + run(10 * MINUTE, 20 * MINUTE, "make") + often).repeats(at(21 * MINUTE))).toMatchObject({ text: "git status", times: 15, ms: 50 });
  // An hour after they ended they don't count any more, and once is no repeat.
  expect(c.repeats(at(24 * MINUTE + 590 * SECOND + 60 * MINUTE))).toMatchObject({ text: "git status", times: 6 });
  expect(read(run(0, 1, "a") + run(2, 3, "b")).repeats(at(4))).toBeUndefined();
});

test("commands that only begin alike are two", () => {
  const long = "x".repeat(600);
  expect(read(run(0, 1, `echo ${long} 1`) + run(2, 3, `echo ${long} 2`)).repeats(at(4))).toBeUndefined();
  expect(read(run(0, 1, `echo ${long}`) + run(2, 3, `echo ${long}`)).repeats(at(4))!.text).toHaveLength(500);
});

test("the same error, though times, places and temporary files differ", () => {
  const fails = (i: number) => run(i * MINUTE, i * MINUTE + 900, `bun test ${i}`, `Exit code 1\n\x1b[31mbun test v1.4\x1b[0m\n${12 + i}:03:0${i} src/db.ts:${10 + i}:5 SQLiteError: no such table: users (/tmp/db-${i}.sqlite)\n(fail) saves a user [${i}.31ms]\n 0 errors`, true);
  const c = read(fails(1) + fails(2) + fails(3) + run(4 * MINUTE, 5 * MINUTE, "tsc", "Exit code 2\nsrc/a.ts(1,2): error TS1: x", true));
  expect(c.errors(at(6 * MINUTE))).toEqual({ text: "… src/db.ts SQLiteError: no such table: users (/tmp/…) · (fail) saves a user […]", times: 3, first: at(MINUTE + 900), last: at(3 * MINUTE + 900) });
  expect(c.errors(at(70 * MINUTE))).toBeUndefined();
});

test("other errors, a search without a result and a person's no are not the same error", () => {
  const twice = (output: string, other = output) => read(run(0, 1, "a", output, true) + run(2, 3, "b", other, true)).errors(at(4));
  expect(twice("Exit code 1\n(fail) a > b [1ms]", "Exit code 1\n(fail) a > c [1ms]")).toBeUndefined();
  expect(twice("Exit code 1")).toBeUndefined();
  expect(twice("The user doesn't want to proceed with this tool use.")).toBeUndefined();
  expect(twice("Exit code 1\nsomething odd")).toMatchObject({ text: "something odd", times: 2 });
  expect(read(run(0, 1, "a", "Error: x") + run(2, 3, "a", "Error: x")).errors(at(4))).toBeUndefined();
});

test("Claude's tokens: each answer once, without what came from the cache or belongs to a helper", () => {
  const c = read(says(0, "user", "go") + answers(1, "m1", 10_000) + answers(2, "m1", 10_000) + answers(3, "m2", 5000) + answers(4, "h", 99_000, { isSidechain: true }));
  expect(c.tokens).toBe(15_000);
  expect(c.stalled).toEqual({ tokens: 15_000, since: at(0) });
});

test("tokens while the diff stands still, and after it changed", () => {
  const c = read(says(0, "user", "go") + answers(1000, "m1", 10_000));
  c.changed(at(2000));
  expect(c.stalled).toEqual({ tokens: 0, since: at(2000) });
  // The first was written before the change, but only read now.
  feed(c, answers(1500, "m2", 7000) + answers(3000, "m3", 20_000) + answers(60_000, "m4", 30_000));
  expect(c.stalled).toEqual({ tokens: 50_000, since: at(2000) });
  expect(c.tokens).toBe(67_000);
  c.changed(at(61_000));
  expect(c.stalled).toEqual({ tokens: 0, since: at(61_000) });
});

test("a record whose beginning wasn't read doesn't say what the whole cost", () => {
  const c = read(answers(1000, "m1", 10_000), "claude", false);
  expect(c.tokens).toBeUndefined();
  expect(c.stalled).toEqual({ tokens: 10_000, since: at(1000) });
  // Codex writes down the sum.
  const x = read(counts(1000, 900_000, 800_000, 50_000) + counts(2000, 950_000, 840_000, 51_000), "codex", false);
  expect(x.tokens).toBe(161_000);
  expect(x.stalled?.tokens).toBe(11_000);
});

test("Codex: a command that goes on after its call has answered, and its own sum of tokens", () => {
  const poll = (from: number, id: string) => codex(from, { type: "function_call", name: "write_stdin", call_id: id, arguments: '{"session_id":7,"chars":""}' });
  const answer = (ms: number, id: string, output: string) => codex(ms, { type: "function_call_output", call_id: id, output });
  const c = read(codex(0, { type: "task_started" }, "event_msg") +
    codex(1000, { type: "function_call", name: "exec_command", call_id: "a", arguments: '{"cmd":"bun run test:e2e"}' }), "codex");
  expect(c.command()).toEqual({ text: "bun run test:e2e", since: at(1000) });
  feed(c, answer(11_000, "a", "Chunk ID: 1\nWall time: 10.0 seconds\nProcess running with session ID 7\nOutput:\n") + poll(12_000, "b"));
  expect(c.command()).toEqual({ text: "bun run test:e2e", since: at(1000) });
  feed(c, answer(601_000, "b", "Wall time: 589.0 seconds\nProcess exited with code 1\nOutput:\nError: boom"));
  expect(c.command()).toBeUndefined();
  feed(c, codex(700_000, { type: "function_call", name: "shell", call_id: "c", arguments: '{"command":["bash","-lc","bun run test:e2e"]}' }) + answer(701_000, "c", JSON.stringify({ output: "Error: boom", metadata: { exit_code: 1, duration_seconds: 1 } })) +
    codex(702_000, { type: "function_call", name: "exec_command", call_id: "d", arguments: '{"cmd":"bun run test:e2e"}' }) + answer(703_000, "d", "Process exited with code 0\nOutput:\n"));
  expect(c.repeats(at(704_000))).toEqual({ text: "bun run test:e2e", times: 2, ms: 600_000, first: at(601_000), last: at(703_000) });
  expect(c.errors(at(704_000))).toMatchObject({ text: "Error: boom", times: 2 });
  expect(c.stalled).toBeUndefined();
  feed(c, counts(705_000, 10_000, 4000, 500) + counts(705_001, 10_000, 4000, 500) + counts(706_000, 21_000, 14_000, 700));
  expect([c.tokens, c.stalled]).toEqual([7700, { tokens: 7700, since: at(0) }]);
});

test("pi and Copilot: commands, but no tokens", () => {
  const pi = read(row(0, { message: { role: "assistant", content: [{ type: "toolCall", id: "a", name: "bash", arguments: { command: "make" } }] } }), "pi");
  expect(pi.command()).toEqual({ text: "make", since: at(0) });
  const copilot = read(row(0, { type: "tool.execution_start", data: { toolCallId: "a", toolName: "bash", arguments: { command: "make" } } }), "copilot");
  expect(copilot.command()).toEqual({ text: "make", since: at(0) });
  expect([pi.tokens, pi.stalled, copilot.tokens]).toEqual([undefined, undefined, undefined]);
});

test("a repeated command goes by what one run typically takes, not by the sum", () => {
  const c = read(run(0, 20 * MINUTE, "make") + run(21 * MINUTE, 22 * MINUTE, "make") + run(23 * MINUTE, 24 * MINUTE, "make"));
  const v = { at: at(24 * MINUTE), got: at(24 * MINUTE), repeats: c.repeats(at(24 * MINUTE)) };
  expect(v.repeats).toMatchObject({ times: 3, ms: MINUTE });
  // The runs took 22 minutes together, but only the first was slow.
  expect(signalsOf({ state: "running" } as Task, { state: "running", agent: { state: "working", since: 1 }, vitals: v } as Workspace, [], at(24 * MINUTE))).toMatchObject([{ kind: "repeated-command", threshold: 15, tripped: false }]);
});

test("calls that never get a result don't pile up, and what a reader of a part sees stays as it is", () => {
  const calls = (n: number) => Array.from({ length: n }, (_, i) => starts(i, `c${i}`, `cmd ${i}`)).join("");
  const c = read(calls(1000));
  expect((c as any).session.calls.size).toBe(200);
  expect((c as any).open).toHaveLength(200);
  // The oldest that is still known, and it still gets its result.
  expect(c.command()?.text).toBe("cmd 800");
  feed(c, ends(2000, "c800"));
  expect(c.command()?.text).toBe("cmd 801");
  // One line can hold many.
  const many = read(says(0, "assistant", Array.from({ length: 500 }, (_, i) => ({ type: "tool_use", id: `m${i}`, name: "Bash", input: { command: `cmd ${i}` } }))));
  expect((many as any).open).toHaveLength(200);

  const view = new Session("abc", "claude");
  (calls(1000) + ends(2000, "c0")).trimEnd().split("\n").forEach((l, i) => view.line(l, i));
  expect(view.events[0]).toMatchObject({ title: "cmd 0", ok: true });
});

// ── The supervisor's side ────────────────────────────────────────────────

const home = tempDir("vitals-");
afterAll(() => rmSync(home, { recursive: true, force: true }));
const summary = (patch: Partial<RepoSummary> = {}): RepoSummary => ({ files: 0, additions: 0, deletions: 0, dirty: false, ahead: 0, rev: "r0", ...patch });
let now = 0;
let told: Vitals[] = [];
const watch = (harness = "claude") => {
  const v = new AgentVitals(home, (x) => told.push(x), () => at(now));
  v.launched(harness);
  return v;
};
/** Adds to a record, as if it had been written just now. */
function write(file: string, lines: string, fresh = false) {
  const path = join(home, file);
  mkdirSync(dirname(path), { recursive: true });
  (fresh ? writeFileSync : appendFileSync)(path, lines);
  utimesSync(path, at(now) / 1000, at(now) / 1000);
}
const SESSION = ".claude/projects/-workspace/a.jsonl";
beforeEach(() => { now = 0; told = []; rmSync(join(home, ".claude"), { recursive: true, force: true }); rmSync(join(home, ".codex"), { recursive: true, force: true }); });

test("a new step is told at once, what moves all the time twice a minute, and nothing new not at all", async () => {
  const v = watch();
  v.changed(summary());
  now = 1000;
  v.activity(false);
  write(SESSION, says(500, "user", "go") + starts(1000, "a", "make"));
  await v.look();
  expect(told).toEqual([{ at: at(1000), output: at(1000), command: { text: "make", since: at(1000) }, repeats: undefined, errors: undefined, tokens: 0, stalled: { tokens: 0, since: at(500) } }]);
  now = 6000;
  v.activity(false);
  await v.look();
  expect(told).toHaveLength(1);
  // The echo of something typed is no sign of life.
  now = 31_000;
  v.activity(true);
  await v.look();
  expect(told[1]).toMatchObject({ at: at(31_000), output: at(6000) });
  now = 10 * MINUTE;
  await v.look();
  expect(told).toHaveLength(2);
  write(SESSION, ends(now, "a").slice(0, 40));
  v.activity(false);
  await v.look();
  expect(told.at(-1)!.command?.text).toBe("make");
  now += 1000;
  write(SESSION, ends(now - 1000, "a").slice(40));
  v.activity(false);
  await v.look();
  expect(told.at(-1)).toMatchObject({ at: at(now), command: undefined });
  expect(v.now()).toEqual(told.at(-1)!);
});

test("the diff: catching up with the origin is no change, an edit is, and one from before counts from when it was seen", async () => {
  const v = watch();
  now = 5000;
  write(SESSION, says(1000, "user", "go") + answers(2000, "m1", 10_000));
  await v.look();
  expect(v.now()!.stalled).toBeUndefined();
  v.changed(summary());
  v.changed(summary({ rev: "r1" }));
  expect(v.now()!.stalled).toEqual({ tokens: 10_000, since: at(1000) });
  now = 6000;
  v.changed(summary({ files: 1, rev: "r2" }));
  expect(v.now()!.stalled).toEqual({ tokens: 0, since: at(6000) });
  now = 9000;
  write(SESSION, answers(8000, "m2", 4000));
  v.activity(false);
  await v.look();
  expect(v.now()).toMatchObject({ tokens: 14_000, stalled: { tokens: 4000, since: at(6000) } });

  const again = watch();
  again.changed(summary({ files: 1, rev: "r2" }));
  now = 10_000;
  write(SESSION, answers(10_000, "m3", 500));
  await again.look();
  expect(again.now()).toMatchObject({ tokens: 14_500, stalled: { tokens: 500, since: at(9000) } });
});

test("the status line goes along, and only other words in it are told by themselves, every ten seconds at most", async () => {
  const v = new AgentVitals(home, (x) => told.push(x), () => at(now));
  let line = "✽ Orbiting… (1s · ↓ 5 tokens)";
  v.launched("claude", async () => `● Hi\n\n${line}\n\n${"─".repeat(60)}\n❯\n${"─".repeat(60)}`);
  const look = async (ms: number, next = line) => { now = ms; line = next; await v.look(); return told.length; };
  // It doesn't work yet, so whatever is on the screen is old.
  await look(1000);
  expect(v.now()!.status).toBeUndefined();
  v.status("working");
  const first = told.length;
  // The words are new.
  expect(await look(12_000, "✽ Orbiting… (12s · ↓ 50 tokens)")).toBe(first + 1);
  expect(told.at(-1)!.status).toEqual({ text: "Orbiting… (12s · ↓ 50 tokens)", at: at(12_000) });
  // Only the time and the tokens are.
  expect(await look(27_000, "✻ Orbiting… (27s · ↑ 90 tokens)")).toBe(first + 1);
  expect(await look(50_000, "✻ Orbiting… (50s · ↑ 90 tokens)")).toBe(first + 1);
  // They go with whatever else is told.
  v.changed(summary({ files: 1, rev: "r1" }));
  expect(told).toHaveLength(first + 2);
  expect(told.at(-1)!.status).toEqual({ text: "Orbiting… (50s · ↑ 90 tokens)", at: at(50_000) });
  expect(await look(55_000, "✻ Fixing it… (55s · ↑ 90 tokens)")).toBe(first + 2);
  expect(await look(60_000)).toBe(first + 3);
  v.status("idle");
  expect(v.now()!.status).toBeUndefined();
});

test("a diff that changed is told at once, so that no signal goes by the tokens from before", async () => {
  const v = watch();
  v.changed(summary());
  now = 1000;
  write(SESSION, says(500, "user", "go") + answers(900, "m1", 300_000));
  await v.look();
  expect(told).toHaveLength(1);
  // What the controller has when it hears of the change: the vitals came first.
  const signals = (changes: RepoSummary) => tripped(signalsOf({ state: "running" } as Task, { state: "running", agent: { state: "working", since: 1 }, changes, vitals: { ...told.at(-1)!, got: at(now) } } as unknown as Workspace, [], at(now)));
  expect(signals(summary())).toEqual([]);
  now = 3000;
  const first = summary({ files: 1, rev: "r1" });
  v.changed(first);
  expect(told).toHaveLength(2);
  expect(told[1]!.stalled).toEqual({ tokens: 0, since: at(3000) });
  expect(signals(first)).toEqual([]);
  // The same again is nothing new.
  v.changed(first);
  await v.look();
  expect(told).toHaveLength(2);
});

test("silence counts from when it began to work, stopped waiting or was given a prompt, and that is told at once", () => {
  const v = watch("gemini");
  now = 1000;
  v.activity(false);
  now = 6000;
  v.status("idle");
  // Going idle is no sign of life.
  expect(v.now()!.output).toBe(at(1000));
  expect(told).toEqual([]);
  now = 20 * MINUTE;
  v.status("working");
  expect(told).toEqual([{ at: at(now), output: at(now) }]);
  now = 21 * MINUTE;
  v.status("working");
  expect(told).toHaveLength(1);
  v.status("waiting");
  expect(told).toHaveLength(1);
  now = 50 * MINUTE;
  v.status("idle");
  expect(told.at(-1)!.output).toBe(at(50 * MINUTE));
  now = 70 * MINUTE;
  v.prompted();
  expect(told.at(-1)!.output).toBe(at(70 * MINUTE));
  now = 71 * MINUTE;
  v.exited();
  v.prompted();
  expect(told.at(-1)!.output).toBe(at(70 * MINUTE));
});

test("a command is forgotten with the record that named it: removed, truncated, written anew, or a newer conversation", async () => {
  const OTHER = ".claude/projects/-workspace/b.jsonl";
  const path = join(home, SESSION);
  const old = says(500, "user", "go") + starts(600, "a", "sleep 590");
  const ways: Record<string, [() => void, string | undefined]> = {
    removed: [() => rmSync(path), undefined],
    truncated: [() => { truncateSync(path, 0); utimesSync(path, at(now) / 1000, at(now) / 1000); }, undefined],
    "written anew, longer": [() => write(SESSION, says(1500, "user", "go on") + starts(1600, "b", "make") + says(1700, "assistant", "x".repeat(1000)), true), "make"],
    "written anew, as long": [() => write(SESSION, old.replace("sleep 590", "sleep 591"), true), "sleep 591"],
    "another file in its place": [() => { rmSync(path); write(SESSION, says(1500, "user", "x".repeat(1000))); }, undefined],
    "a newer conversation": [() => write(OTHER, says(1500, "user", "hello")), undefined],
  };
  for (const [way, [change, command]] of Object.entries(ways)) {
    rmSync(join(home, ".claude"), { recursive: true, force: true });
    now = 0;
    const v = watch();
    now = 1000;
    write(SESSION, old);
    const { size } = statSync(path);
    await v.look();
    expect(v.now()!.command?.text).toBe("sleep 590");
    now = 2000;
    change();
    if (way.endsWith("as long")) expect(statSync(path).size).toBe(size);
    v.activity(false);
    await v.look();
    expect([way, v.now()!.command?.text]).toEqual([way, command]);
    expect([way, told.at(-1)!.command?.text]).toEqual([way, command]);
  }
});

test("a harness that started over doesn't inherit the command of the one before", async () => {
  const v = watch();
  now = 1000;
  write(SESSION, says(500, "user", "go") + starts(600, "a", "sleep 590"));
  await v.look();
  expect(v.now()!.command?.text).toBe("sleep 590");
  now = 2000;
  v.launched("claude");
  expect(v.now()!.command).toBeUndefined();
  // It goes on with the same record.
  now = 3000;
  write(SESSION, says(2500, "assistant", "Hello"));
  await v.look();
  expect(v.now()!.command).toBeUndefined();
});

test("a line that is too long is passed over, and nothing that it may have ended is taken to run on", async () => {
  const v = watch();
  now = 1000;
  write(SESSION, says(400, "user", "go") + starts(500, "a", "make"));
  await v.look();
  expect(v.now()!.command?.text).toBe("make");
  const line = spyOn(Session.prototype, "line");
  try {
    const long = ends(600, "a", "x".repeat(5 * 1024 * 1024));
    now = 2000;
    // It gets there in two parts.
    write(SESSION, long.slice(0, 3 * 1024 * 1024));
    v.activity(false);
    await v.look();
    expect(v.now()!.command).toBeUndefined();
    now = 3000;
    write(SESSION, long.slice(3 * 1024 * 1024) + answers(2500, "m1", 5000) + starts(2600, "b", "bun test"));
    v.activity(false);
    await v.look();
    expect(v.now()).toMatchObject({ tokens: 5000, command: { text: "bun test", since: at(2600) } });
    expect(line.mock.calls.every(([text]) => text.length < 1024 * 1024)).toBe(true);
    // One that is just short enough is read.
    now = 4000;
    write(SESSION, ends(3500, "b", "x".repeat(1024 * 1024 - 1000)));
    v.activity(false);
    await v.look();
    expect(v.now()!.command).toBeUndefined();
    expect(line).toHaveBeenCalledTimes(3);
  } finally {
    line.mockRestore();
  }
});

test("only a conversation since the start counts, and after the end no command runs", async () => {
  write(SESSION, says(0, "user", "old") + starts(0, "a", "old"));
  now = 1000;
  const v = watch();
  await v.look();
  expect(v.now()).toEqual({ at: at(1000) });
  now = 2000;
  write(SESSION, starts(2000, "b", "new"));
  v.activity(false);
  await v.look();
  expect(v.now()!.command?.text).toBe("new");
  v.exited();
  expect(v.now()!.command).toBeUndefined();
  expect(new AgentVitals(home, () => {}).now()).toBeUndefined();
});

test("a record that is written anew or is very long, and Codex's helpers", async () => {
  const v = watch();
  now = 1000;
  write(SESSION, "x".repeat(17 * 1024 * 1024) + "\n" + says(500, "user", "go") + answers(600, "m1", 1000));
  await v.look();
  expect(v.now()).toMatchObject({ tokens: undefined });
  now = 2000;
  write(SESSION, says(1500, "user", "go") + answers(1600, "m2", 3000), true);
  v.activity(false);
  await v.look();
  expect(v.now()!.tokens).toBe(3000);

  const c = watch("codex");
  now = 3000;
  write(".codex/sessions/a.jsonl", codex(2500, { id: "a", source: "cli" }, "session_meta") + counts(2600, 1000, 0, 0));
  now = 4000;
  write(".codex/sessions/b.jsonl", codex(3500, { id: "b", source: { subagent: "review" } }, "session_meta") + counts(3600, 77_000, 0, 0));
  await c.look();
  expect(c.now()!.tokens).toBe(1000);
});

test("a harness whose record can't be read: what its terminal does", async () => {
  const v = watch("gemini");
  now = 1000;
  v.activity(false);
  v.changed(summary());
  await v.look();
  expect(told).toEqual([{ at: at(1000), output: at(1000) }]);
});

test("the supervisor tells the vitals before the diff and the state they belong to", async () => {
  const s = new Supervisor({ id: "w1", name: "api", seed: {} } as any) as any;
  const events: string[] = [];
  s.broadcast = (event: string) => events.push(event);
  const told = () => events.splice(0);
  s.vitals.launched("claude");
  s.status.launched("claude");
  told();
  s.changes.tell(summary({ files: 1, rev: "r1" }));
  expect(told()).toEqual(["vitals", "changes"]);
  s.status.hook("claude", { hook_event_name: "PostToolUse" });
  expect(told()).toEqual(["vitals", "agent"]);
  await s.startTurn("Go on");
  expect(told()).toEqual(["vitals"]);
});

// ── The controller's side ────────────────────────────────────────────────

test("vitals out of a workspace: nonsense, much of it, and times that can't be", () => {
  for (const raw of [undefined, null, "x", 3, [], {}, { at: "now" }, { at: Number.NaN }, { at: -5 }]) expect(untrusted.vitals(raw)).toBeUndefined();
  expect(untrusted.vitals({ at: T0, output: "x", command: "x", repeats: [], errors: { text: 1, times: 2, last: T0 }, tokens: "many", stalled: null })).toEqual({ at: T0 });
  const evil = `\x1b]0;evil\x07 rm\n\u202e -rf ${"x".repeat(100_000)}`;
  const v = untrusted.vitals({
    at: T0, output: 9e20, extra: "x", command: { text: evil, since: T0 + MINUTE, html: "x" },
    repeats: { text: evil, times: 1e300, ms: -4, first: T0 + 5, last: T0 - 5 }, errors: { text: "e", times: 2.7, last: T0, first: "x" },
    tokens: 1e300, stalled: { tokens: -1, since: T0 + 1 },
  })!;
  expect(v).toEqual({
    at: T0, output: T0, command: { text: expect.stringMatching(/^\]0;evil rm -rf x+$/), since: T0 },
    repeats: { text: expect.any(String), times: 1e6, ms: 0, first: T0 - 5, last: T0 - 5 }, errors: { text: "e", times: 2, first: T0, last: T0 },
    tokens: 1e12, stalled: { tokens: 0, since: T0 },
  });
  expect(v.command!.text.length).toBeLessThanOrEqual(500);
  // Nothing to show is nothing.
  expect(untrusted.vitals({ at: T0, status: { text: `Fix\x1b[31m\n\u202eit ${"x".repeat(900)}`, at: T0 + 5 } })!.status).toEqual({ text: `Fix[31m it ${"x".repeat(900)}`.slice(0, 200), at: T0 });
  for (const status of ["x", null, [], {}, { text: 5, at: T0 }, { text: "x" }, { text: "\x07 ", at: T0 }]) expect(untrusted.vitals({ at: T0, status })!.status).toBeUndefined();
  expect(untrusted.vitals({ at: T0, command: { text: "\x07 \n", since: T0 }, repeats: { text: "a", times: 0, last: T0 } })).toEqual({ at: T0 });
});

const open: { close(): void }[] = [];
afterEach(() => { for (const x of open.splice(0)) x.close(); });

test("the link hands them on checked, and does without them", async () => {
  const program = (hello: string, then: string) => `
    import { Peer, PROTOCOL_VERSION } from "${new URL("../../src/shared/protocol.ts", import.meta.url).pathname}";
    const peer = new Peer((d) => process.stdout.write(d), { onRequest() { setTimeout(() => { ${then} }, 5); return { protocol: PROTOCOL_VERSION, ${hello} }; } });
    process.stdin.on("data", (d) => peer.feed(d));`;
  const got: unknown[] = [];
  const links = [program(`vitals: { at: 5, output: 9, x: 1 }`, `peer.event("vitals", "x"); peer.event("vitals", { at: 7, tokens: 3 }); peer.event("vitals", { at: 8 })`), program("", "")].map((code, i) => {
    const link = new Link({ execArgv: () => [process.execPath, "-e", code] } as unknown as Engine, "none", { up: (h: any) => got.push([i, h.vitals]), down() {}, vitals: (v: Vitals) => got.push([i, v]) } as any);
    open.push(link);
    return link;
  });
  await Promise.all(links.map((l) => l.waitUp()));
  for (const end = Date.now() + 5000; got.length < 4 && Date.now() < end;) await Bun.sleep(5);
  const of = (i: number) => got.filter((g: any) => g[0] === i).map((g: any) => g[1]);
  // The hello's go to `up` and those told later to `vitals`, in the order they were sent. Whether `up` or the first
  // of those comes first is not promised: one that shares a chunk with the answer to hello is handed on before it.
  const hello = { at: 5, output: 5 };
  expect(of(0)).toHaveLength(3);
  expect(of(0)).toContainEqual(hello);
  expect(of(0).filter((v: any) => v.at !== hello.at)).toEqual([{ at: 7, tokens: 3 }, { at: 8 }]);
  expect(of(1)).toEqual([undefined]);
});

test("the controller stamps and keeps them, tells the windows now and then, and forgets them when it stops", async () => {
  const app = new Controller();
  const id = "wvitals";
  app.store.workspaces.put({ id, name: "api", projectId: "p", hostId: "local", harness: "claude", branch: "b", base: "0".repeat(40), egress: { mode: "open", allow: [] }, limits: { pids: 1 }, nested: false, image: "", createdAt: 1, launchedAt: 1 } as WorkspaceConfig);
  let states = 0;
  try {
    const ws = app.workspaces as any;
    ws.vitalsMs = 200;
    ws.live.set(id, { state: "running", agent: { state: "working", since: 1 }, terminals: [], ports: [] });
    const link = ws.connect(app.workspaces.config(id), { execArgv: () => ["true"] });
    link.close();
    app.on("state", () => states++);
    const before = Date.now();
    for (let i = 1; i <= 20; i++) { link.events.vitals({ at: i }); await Bun.sleep(5); }
    const kept = app.workspaces.get(id).vitals!;
    expect(kept.at).toBe(20);
    expect(kept.got).toBeGreaterThanOrEqual(before);
    expect(states).toBe(1);
    await Bun.sleep(300);
    expect(states).toBe(2);
    ws.halt = async () => {};
    await app.workspaces.stop(id);
    expect(app.workspaces.get(id).vitals).toBeUndefined();
    link.events.vitals({ at: 21 });
    expect(app.workspaces.get(id).vitals).toBeUndefined();
  } finally {
    app.workspaces.closeAll();
    await Bun.sleep(60);
    app.store.workspaces.delete(id);
    app.store.close();
  }
});
