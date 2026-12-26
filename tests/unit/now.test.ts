/** What a running workspace is doing, for people, and on the orchestrator's command line. */

import { expect, test } from "bun:test";
import { board, details } from "../../src/guest/cli.ts";
import { nowLines, nowOf } from "../../src/shared/now.ts";
import type { Workspace } from "../../src/shared/types.ts";

const T0 = Date.UTC(2026, 5, 1, 12);
const SECOND = 1000, MINUTE = 60_000;
const w = (patch: Partial<Workspace> = {}): Workspace => ({ state: "running", agent: { state: "working", since: T0 }, ...patch }) as Workspace;
const vitals = (patch: Partial<NonNullable<Workspace["vitals"]>> = {}): NonNullable<Workspace["vitals"]> => ({ at: T0, got: T0, output: T0 - 20 * SECOND, status: { text: "Wrangling… (2m 10s)", at: T0 }, command: { text: "bun test", since: T0 - 4 * MINUTE }, ...patch });
const changes = (files: number, additions = 0, deletions = 0) => ({ files, additions, deletions, dirty: true, ahead: 0 }) as Workspace["changes"];

test("one fact per line: the status line, the command, the last output, the changes", () => {
  const now = nowOf(w({ vitals: vitals(), changes: changes(3, 120, 14) }), T0);
  expect(now).toEqual({ status: "Wrangling… (2m 10s)", command: { text: "bun test", ms: 4 * MINUTE }, quietMs: 20 * SECOND, changes: { files: 3, additions: 120, deletions: 14 } });
  expect(nowLines(now)).toEqual(["Wrangling… (2m 10s)", "on `bun test` for 4m", "last output 20s ago", "3 files, +120 -14"]);
});

test("time goes on without new facts, and a workspace's clock that is off changes nothing", () => {
  const off = -3 * 60 * MINUTE;
  const v = vitals({ at: T0 + off, output: T0 + off - 20 * SECOND, command: { text: "bun test", since: T0 + off - 4 * MINUTE } });
  expect(nowLines(nowOf(w({ vitals: v }), T0 + 2 * MINUTE))).toEqual(["Wrangling… (2m 10s)", "on `bun test` for 6m", "last output 2m ago"]);
  // Nothing is ahead of now.
  expect(nowOf(w({ vitals: v }), T0 - 60 * MINUTE)).toMatchObject({ quietMs: 0, command: { ms: 0 } });
});

test("without a status line it is the last message, and also once the agent doesn't work any more", () => {
  expect(nowLines(nowOf(w({ agent: { state: "working", since: T0, message: "Reading" }, vitals: vitals({ status: undefined, command: undefined }) }), T0))).toEqual(["Reading", "last output 20s ago"]);
  expect(nowOf(w({ agent: { state: "waiting", asks: "agent", since: T0, message: "Which one?" }, vitals: vitals() }), T0)).toEqual({ status: "Which one?", quietMs: 20 * SECOND });
  expect(nowOf(w({ agent: { state: "idle", since: T0, message: "Done." }, vitals: vitals() }), T0)?.status).toBe("Done.");
});

test("nothing for one that doesn't run, or of which nothing is known", () => {
  for (const state of ["creating", "stopped", "error", "unreachable"] as const) expect(nowOf(w({ state, vitals: vitals(), changes: changes(1) }), T0)).toBeUndefined();
  expect(nowOf(undefined, T0)).toBeUndefined();
  expect(nowOf(w(), T0)).toBeUndefined();
  expect(nowLines(undefined)).toEqual([]);
  expect(nowLines(nowOf(w({ changes: changes(0) }), T0))).toEqual(["no changes so far"]);
  expect(nowLines(nowOf(w({ changes: changes(1, 2, 0) }), T0))).toEqual(["1 file, +2 -0"]);
});

test("words out of the workspace stay on their line, bounded and without controls", () => {
  const nasty = `a\n\x1b[2J\u202eb \`${"x".repeat(900)}`;
  const lines = nowLines(nowOf(w({ vitals: vitals({ status: { text: nasty, at: T0 }, command: { text: nasty, since: T0 } }) }), T0));
  expect(lines).toHaveLength(3);
  for (const line of lines) {
    expect(line).not.toMatch(/[\n\x1b\u202e]/);
    expect(line.length).toBeLessThanOrEqual(200);
  }
  expect(lines[1]).toStartWith("on ``a [2Jb `xxx");
});

test("the orchestrator's command line has it under each row, and in its own part of show", () => {
  const row = { name: "api", stands: "is being worked on", harness: "claude", brief: "Build it" };
  const out = board({ tasks: [{ ...row, now: "> Wrangling… · last output 20s ago" }, { ...row, name: "web" }], others: [{ name: "loose", branch: "b", state: "working", brief: "x", now: "last output 1s ago" }] }).split("\n");
  expect(out[1]).toBe("    > Wrangling… · last output 20s ago");
  expect(out[2]).toStartWith("web ");
  expect(out.at(-1)).toBe("    last output 1s ago");
  const task = { name: "api", stands: "is being worked on", harness: "claude", after: [], brief: "Build it", questions: [] };
  expect(details({ ...task, now: ["> Wrangling…", "last output 20s ago"] })).toContain("\nRight now:\n> Wrangling…\nlast output 20s ago\n");
  // An older controller doesn't say.
  expect(details(task)).not.toContain("Right now");
});
