import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, LoginInfo, Workspace } from "../../src/shared/types.ts";
import { auditLook, checkLook, deviceLook, hostLook, loginLook, type Look, openTasks, pullLook, stepLook, taskLook, terminalLook, testLook, TONES, usageLook, workspaceLook, workspaceStatus } from "../../src/web/status.ts";

const app = { projects: [{ id: "p", name: "p", defaults: { harness: "claude", host: "local" } }], tasks: [], workspaces: [] } as unknown as AppState;
const ws = (over: object = {}, agent: object = {}) => ({ id: "w", projectId: "p", state: "running", agent: { state: "idle", since: 100, ...agent }, ...over }) as unknown as Workspace;
const tone = (w: Workspace, seen?: number, state: AppState = app) => workspaceLook(workspaceStatus(w, seen, state)).tone;

test("a workspace's own state goes before what its agent says", () => {
  expect(tone(ws({ state: "creating" }))).toBe("working");
  expect(tone(ws({ state: "error" }, { state: "working" }))).toBe("failed");
  expect(tone(ws({ state: "unreachable" }, { state: "waiting" }))).toBe("unknown");
  expect(tone(ws({ state: "stopped" }, { signedOut: true }))).toBe("stopped");
});

test("only what waits for a person needs you", () => {
  expect(tone(ws({}, { state: "waiting" }))).toBe("needs");
  expect(tone(ws({}, { state: "waiting", asks: "agent" }))).toBe("held");
  expect(tone(ws({}, { signedOut: true }))).toBe("needs");
  expect(tone(ws({ role: "orchestrator" }), 0, { ...app, projects: [{ ...app.projects[0], orchestrator: { paused: "limit" } }] } as unknown as AppState)).toBe("needs");
});

test("done is news, and ready once somebody has looked", () => {
  const w = ws({}, { message: "Done.", since: 100 });
  expect(tone(w)).toBe("done");
  expect(tone(w, 200)).toBe("ready");
  expect(tone(ws())).toBe("ready");
  // Its parent is the one to look at it.
  expect(tone({ ...w, parentId: "lead" }, 0, { ...app, workspaces: [ws({ id: "lead" })] })).toBe("ready");
});

test("an orchestrator is at work as long as its agents are", () => {
  const lead = ws({ role: "orchestrator" });
  const tasks = (...states: string[]) => ({ ...app, tasks: states.map((state, i) => ({ id: `${i}`, projectId: "p", state })) }) as unknown as AppState;
  expect(tone(lead, 0, tasks("running", "waiting"))).toBe("working");
  expect(tone(lead, 0, tasks("waiting"))).toBe("ready");
  expect(openTasks(tasks("running", "done", "dropped", "failed").tasks, "p")).toHaveLength(2);
});

test("a task looks like its agent while that is at it, and only then", () => {
  expect(taskLook({ state: "running" })).toEqual({ tone: "working", label: "At work" });
  expect(taskLook({ state: "running" }, "waiting")).toEqual(workspaceLook("waiting"));
  expect(taskLook({ state: "review" }, "ready")).toEqual({ tone: "held", label: "To check" });
  expect(["waiting", "failed", "done", "dropped"].map((state) => taskLook({ state } as Parameters<typeof taskLook>[0]).tone)).toEqual(["next", "failed", "done", "stopped"]);
});

test("a result that isn't known is said to be so, whatever its name is", () => {
  expect(["passed", "failed", "running", "skipped", "pending"].map((r) => testLook(r).tone)).toEqual(["done", "failed", "working", "stopped", "next"]);
  expect([testLook("errored"), testLook("cancelled")]).toEqual([{ tone: "failed", label: "Couldn't run" }, { tone: "stopped", label: "Cancelled" }]);
  for (const odd of ["", "PASSED", "constructor", "__proto__", "<b>passed</b>", undefined]) expect(testLook(odd)).toEqual({ tone: "unknown", label: "Unknown" });
});

test("machines, terminals, checks and steps", () => {
  expect((["online", "connecting", "offline"] as const).map((state) => hostLook({ state }).tone)).toEqual(["ready", "working", "failed"]);
  expect(terminalLook({ running: true })).toBeUndefined();
  expect(terminalLook({ running: false, exitCode: 0 })?.tone).toBe("stopped");
  expect(terminalLook({ running: false, exitCode: 2 })).toEqual({ tone: "failed", label: "Exit 2" });
  expect([auditLook(undefined), auditLook({ ok: true }), auditLook({ ok: false }), checkLook(false)].map((l) => l.tone)).toEqual(["unknown", "done", "failed", "failed"]);
  expect((["todo", "doing", "done", "failed"] as const).map((state) => stepLook({ state }).tone)).toEqual(["next", "working", "done", "failed"]);
  expect([deviceLook({ present: true }), deviceLook({ present: false }), deviceLook({ present: true, user: { workspaceId: "w", since: 1 } }), deviceLook({ present: true, problem: "Busy" })].map((l) => l.tone)).toEqual(["ready", "stopped", "working", "failed"]);
  expect(["OPEN", "MERGED", "closed", "draft"].map((state) => pullLook({ state }).tone)).toEqual(["ready", "done", "stopped", "unknown"]);
});

test("a login that has to be renewed by hand needs you, before it has run out", () => {
  const login = (over: Partial<LoginInfo>) => ({ signedIn: true, use: "login", ...over }) as LoginInfo;
  expect(loginLook(login({})).tone).toBe("ready");
  expect(loginLook(login({ problem: "Turned down" })).tone).toBe("needs");
  expect(loginLook(login({ expiresAt: Date.now() + 86_400_000 })).tone).toBe("needs");
  expect(loginLook(login({ expiresAt: Date.now() + 86_400_000, renews: true })).tone).toBe("ready");
  expect(loginLook(login({ signedIn: false })).tone).toBe("stopped");
  expect(loginLook(login({ signedIn: false, key: "KEY" })).tone).toBe("ready");
});

test("everything in the demo has a known tone and words for it", () => {
  const state = demoState();
  const looks: Look[] = [
    ...state.workspaces.map((w) => workspaceLook(workspaceStatus(w, 0, state))), ...state.tasks.map((t) => taskLook(t)), ...state.hosts.map(hostLook),
    ...state.logins.map(loginLook), ...state.usage.map(usageLook), ...state.devices.map(deviceLook),
  ];
  for (const l of looks) { expect(TONES).toContain(l.tone); expect(l.label).toBeTruthy(); }
});

import { previewLook } from "../../src/web/status.ts";
test("a page in the preview looks like the worst of its errors, and can't be told without the tools", () => {
  expect(previewLook("error")).toEqual({ tone: "failed", label: "Error" });
  expect(previewLook("warning")).toEqual({ tone: "needs", label: "Warning" });
  expect(previewLook("none")).toEqual({ tone: "ready", label: "No errors" });
  expect(previewLook(undefined).tone).toBe("unknown");
});

test("activity looks distinguish a running call from an unrecorded outcome", async () => {
  const { activityLook } = await import("../../src/web/status.ts");
  const tool = { id: "e", at: 1, kind: "tool", tool: "command", title: "bun test", name: "Bash", input: "" } as const;
  expect(activityLook(tool, true)).toEqual(workspaceLook("working"));
  expect(activityLook(tool)?.tone).toBe("unknown");
  expect(activityLook({ ...tool, ok: false }, false, true)).toEqual(testLook("failed"));
  expect(activityLook({ ...tool, ok: true })).toEqual(workspaceLook("done"));
  expect(activityLook({ id: "p", at: 1, kind: "person", text: "Go on" })).toBeUndefined();
});
