/** What doesn't add up between tasks and workspaces: each kind, and what only looks like it. */

import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { BOUND_MS, problemsOf } from "../../src/shared/problems.ts";
import type { Task, TaskEvent, Workspace } from "../../src/shared/types.ts";

const NOW = Date.UTC(2026, 5, 1, 12);
const MINUTE = 60_000;
const LEAD = "w_lead";
const task = (patch: Partial<Task> = {}): Task => ({ id: "t_api", projectId: "p", name: "api", brief: "Build it", after: [], harness: "claude", state: "running", workspaceId: "w_api", at: 1, ...patch });
const space = (patch: Partial<Workspace> = {}): Workspace => ({ id: "w_api", name: "api", parentId: LEAD, state: "running", stateAt: NOW - 60 * MINUTE, createdAt: NOW - 60 * MINUTE, ...patch }) as Workspace;
const lead = space({ id: LEAD, name: "lead", parentId: undefined, role: "orchestrator" });
const find = (tasks: Task[], workspaces: Workspace[]) => problemsOf(tasks, [lead, ...workspaces], LEAD, NOW);
const attempt = (patch: Partial<NonNullable<Task["attempts"]>[number]> = {}) => ({ at: NOW - MINUTE, harness: "claude", ...patch });
const event = (what: "started" | "workspace-removed", workspaceId: string) => ({ at: 1, what, by: "mindhead", detail: { workspaceId, workspaceName: "api", hostId: "local", harness: "claude" } }) as TaskEvent;

test("nothing where all of it fits", () => {
  expect(find([], [])).toEqual([]);
  expect(find([task(), task({ name: "ui", state: "waiting", workspaceId: undefined }), task({ name: "old", state: "done", workspaceId: "w_old" })], [space()])).toEqual([]);
});

test("a running task without a workspace", () => {
  expect(find([task({ workspaceId: undefined })], [])).toEqual([{ kind: "no-workspace", task: "api", text: "api is listed as running, but it has no workspace and no start is under way." }]);
  expect(find([task()], [])).toEqual([{ kind: "no-workspace", task: "api", workspace: "w_api", text: "api is listed as running, but its workspace (w_api) is gone." }]);
  // The last start has ended, so none is under way.
  expect(find([task({ workspaceId: undefined, attempts: [attempt({ ended: NOW })] })], [])).toMatchObject([{ kind: "no-workspace" }]);
  expect(find([task({ workspaceId: undefined, attempts: [attempt()] })], [])).toEqual([]);
  expect(find([task({ workspaceId: undefined, attempts: [attempt({ at: NOW - 12 * MINUTE })] })], [])).toMatchObject([{ kind: "no-workspace", text: "api has been starting for 12m without getting a workspace." }]);
  for (const state of ["waiting", "review", "failed", "done", "dropped"] as const) expect(find([task({ state })], [])).toEqual([]);
});

test("a workspace of the orchestrator that no task points at", () => {
  expect(find([], [space()])).toEqual([{ kind: "no-task", workspace: "w_api", text: "No task points at workspace api (w_api), which is the orchestrator's (running)." }]);
  // One that a task leaves behind is pointed at. What is put away, on its way out or somebody else's needs no task.
  expect(find([task({ state: "waiting", workspaceId: undefined, leaving: ["w_api"], attempts: [attempt({ workspaceId: "w_api", ended: NOW })] })], [space()])).toEqual([]);
  for (const patch of [{ archivedAt: 1 }, { state: "removing", stateAt: NOW }, { parentId: undefined }, { parentId: "w_other" }] as Partial<Workspace>[]) expect(find([], [space(patch)])).toEqual([]);
  // Without an orchestrator, one that a person made isn't anybody's without a task.
  expect(problemsOf([], [space({ parentId: undefined })], undefined, NOW)).toEqual([]);
});

test("a workspace that has been coming or going for too long", () => {
  for (const [state, words] of [["creating", "starting"], ["removing", "on its way out"]] as const) {
    expect(find([task()], [space({ state, stateAt: NOW - 12 * MINUTE })])).toEqual([{ kind: "slow", workspace: "w_api", text: `The workspace api (w_api) has been ${words} for 12m.` }]);
    // It counts from when that began, not from when the workspace was made.
    expect(find([task()], [space({ state, stateAt: NOW - BOUND_MS })])).toEqual([]);
    expect(find([task()], [space({ state, stateAt: undefined })])).toMatchObject([{ kind: "slow" }]);
  }
});

test("a workspace with another name than its task", () => {
  expect(find([task()], [space({ name: "api-2" })])).toEqual([{ kind: "other-name", task: "api", workspace: "w_api", text: "api is in a workspace with another name: api-2 (w_api)." }]);
});

test("what a task left behind and is still there", () => {
  const left = (minutes: number) => task({ state: "waiting", workspaceId: undefined, leaving: ["w_api"], attempts: [attempt({ workspaceId: "w_api", ended: NOW - minutes * MINUTE })] });
  expect(find([left(9)], [space()])).toEqual([]);
  expect(find([left(12)], [space()])).toEqual([{ kind: "leaving", task: "api", workspace: "w_api", text: "api left workspace api (w_api) behind 12m ago, and it is still there (running)." }]);
  // That its removal takes too long is the same thing, said once.
  expect(find([left(12)], [space({ state: "removing", stateAt: NOW - 11 * MINUTE })])).toMatchObject([{ kind: "leaving" }]);
  // An archived one is the person's to keep.
  expect(find([left(12)], [space({ archivedAt: 1 })])).toEqual([]);
  // One that was adopted has no starts, but it was started over.
  const adopted = (at: number) => ({ ...left(0), attempts: undefined, history: [{ at, what: "retried", by: "orchestrator", detail: { harness: "claude" } }] as TaskEvent[] });
  expect(find([adopted(NOW - MINUTE)], [space()])).toEqual([]);
  expect(find([adopted(NOW - 12 * MINUTE)], [space()])).toMatchObject([{ kind: "leaving" }]);
});

test("what a task left behind and is gone is only odd if nobody removed it", () => {
  const over = (history?: TaskEvent[]) => task({ workspaceId: "w_2", leaving: ["w_api"], history });
  const next = space({ id: "w_2" });
  expect(find([over([event("started", "w_api")])], [next])).toEqual([{ kind: "leaving", task: "api", workspace: "w_api", text: "A workspace that api left behind (w_api) is gone, but nothing says that it was removed." }]);
  // The ids of removed ones stay listed for good.
  expect(find([over([event("started", "w_api"), event("workspace-removed", "w_api")])], [next])).toEqual([]);
  // From before there was a history, nobody can tell.
  expect(find([over()], [next])).toEqual([]);
});

test("the demo adds up", () => {
  const s = demoState({ now: NOW });
  for (const p of s.projects) expect(problemsOf(s.tasks.filter((t) => t.projectId === p.id), s.workspaces, s.workspaces.find((w) => w.projectId === p.id && w.role)?.id, NOW)).toEqual([]);
});
