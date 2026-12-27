import { expect, test } from "bun:test";
import type { AppState, Host, LoginInfo, ProviderUsage, Task, Workspace } from "../../src/shared/types.ts";
import { activityLook, auditLook, checkLook, deviceLook, hostLook, loginLook, openTasks, previewLook, pullLook, stepLook, taskLook, terminalLook, testLook, TONES, usageLook, type Status, workspaceLook, workspaceStatus } from "../../src/web/status.ts";
import { waitOf, whyWaiting } from "../../src/shared/waiting.ts";
import { CAUSES, kept } from "./waits.ts";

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

test("a planned task is next only when nothing but room keeps it from starting", () => {
  for (const cause of CAUSES) {
    const { app, task } = kept(cause);
    const wait = waitOf(task, app);
    expect(wait.on).toBe(cause.on);
    expect(taskLook(task, undefined, wait)).toEqual({ tone: cause.tone, label: cause.label } as ReturnType<typeof taskLook>);
    expect(whyWaiting(task, app)).toMatch(cause.why);
    // Once it was started, what it waited for doesn't matter.
    expect(taskLook({ state: "done" }, undefined, wait)).toEqual(taskLook({ state: "done" }));
  }
});

test("an agent's words in a reason are bounded, and only so many are listed", () => {
  const { app, task } = kept(CAUSES.at(-1)!);
  task.after = [`\x1b[2J${"x".repeat(500)}`, ...Array.from({ length: 20 }, (_, i) => `t${i}`)];
  const why = whyWaiting(task, app);
  expect(why).not.toContain("\x1b");
  expect(why).not.toContain("x".repeat(161));
  expect(why).toEndWith(", t6 (missing), and 13 more");
});

test("every state of a task, a workspace and a host has a tone and words for it", () => {
  // Typed by the states, so that a new one has to be listed here.
  const tasks: Record<Task["state"], true> = { waiting: true, running: true, review: true, failed: true, done: true, dropped: true };
  const workspaces: Record<Status, true> = { building: true, working: true, waiting: true, held: true, done: true, ready: true, stopped: true, failed: true, lost: true };
  const hosts: Record<Host["state"], true> = { online: true, connecting: true, offline: true };
  const looks = [
    ...(Object.keys(tasks) as Task["state"][]).map((state) => taskLook({ state })),
    ...(Object.keys(workspaces) as Status[]).map(workspaceLook),
    ...(Object.keys(hosts) as Host["state"][]).map((state) => hostLook({ state })),
  ];
  for (const l of looks) { expect(TONES).toContain(l.tone); expect(l.label).toBeTruthy(); }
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

test("a service that is nearly used up needs you, and one that turns requests away has failed", () => {
  const usage = (over: Partial<ProviderUsage>) => usageLook({ provider: "openai", windows: [], source: "service", ...over } as ProviderUsage).tone;
  expect([usage({ limited: true }), usage({ windows: [{ label: "5 hours", usedPercent: 99 }] }), usage({ windows: [{ label: "5 hours", usedPercent: 5 }] }), usage({})]).toEqual(["failed", "needs", "ready", "unknown"]);
});

test("a page in the preview looks like the worst of its errors, and can't be told without the tools", () => {
  expect(previewLook("error")).toEqual({ tone: "failed", label: "Error" });
  expect(previewLook("warning")).toEqual({ tone: "needs", label: "Warning" });
  expect(previewLook("none")).toEqual({ tone: "ready", label: "No errors" });
  expect(previewLook(undefined).tone).toBe("unknown");
});

test("activity looks distinguish a running call from an unrecorded outcome", () => {
  const tool = { id: "e", at: 1, kind: "tool", tool: "command", title: "bun test", name: "Bash", input: "" } as const;
  expect(activityLook(tool, true)).toEqual(workspaceLook("working"));
  expect(activityLook(tool)?.tone).toBe("unknown");
  expect(activityLook({ ...tool, ok: false }, false, true)).toEqual(testLook("failed"));
  expect(activityLook({ ...tool, ok: true })).toEqual(workspaceLook("done"));
  expect(activityLook({ id: "p", at: 1, kind: "person", text: "Go on" })).toBeUndefined();
});
