/** What a task was expected to take: read, counted, said once, and shown. */

import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import type { ProjectConfig, Task, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import { duration, inFull, longerThan, parseDuration } from "../../src/shared/expect.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { board, details, expected } = await import("../../src/guest/cli.ts");
const { Controller } = await import("../../src/core/controller.ts");

const T0 = new Date(2026, 5, 1, 12).getTime();
const MINUTE = 60_000;
const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };

// Never started: nothing here touches an engine, and the clock only moves when a test moves it.
let app: ControllerType;
let views: Map<string, Partial<Workspace>>;
let made: number;
beforeEach(() => {
  setSystemTime(T0);
  app = new Controller();
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  made = 0;
  views = new Map([[lead.id, { state: "running" }]]);
  const { workspaces, hosts } = app as any;
  hosts.all = () => [{ id: "local", name: "This machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  hosts.config = () => ({ id: "local", name: "this machine" });
  workspaces.get = (id: string) => ({ ...app.store.workspaces.get(id), agent: { state: "working", since: T0 }, ...views.get(id) });
  workspaces.collect = async () => ({ head: "abc" });
  workspaces.remove = async (id: string) => { app.store.workspaces.delete(id); return {}; };
  workspaces.create = async (p: { name: string; prompt: string }) => {
    const id = `w1000${++made}`;
    views.set(id, { state: "creating" });
    return app.store.workspaces.put({ ...lead, id, name: p.name, role: undefined, parentId: lead.id, prompt: p.prompt, createdAt: Date.now(), launchedAt: undefined });
  };
});
afterEach(() => {
  for (const c of [app.store.tasks, app.store.removed, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.usage, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
  setSystemTime();
});

const tick = () => (app.orchestrators as any).tick(project.id) as Promise<void>;
/** Lets time pass, and Mindhead look once after it. */
const pass = async (minutes: number) => { setSystemTime(Date.now() + minutes * MINUTE); await tick(); };
const task = (name = "api"): Task => app.store.tasks.all().find((t) => t.name === name)!;
const see = (patch: Partial<Workspace>, name = "api") => { const id = task(name).workspaceId!; views.set(id, { ...views.get(id), ...patch }); };
const plan = (ms?: number, name = "api") => app.agents.handle(lead.id, "spawn", { prompt: "Build it", name, expect: ms });
/** Its workspace is ready, and its agent begins. */
const launch = async (name = "api") => {
  const w = app.store.workspaces.get(task(name).workspaceId!)!;
  app.store.workspaces.put({ ...w, launchedAt: Date.now() });
  see({ state: "running" }, name);
  await tick();
};
const told = () => app.store.messages.all().map((m) => m.text);
const late = () => told().filter((t) => t.includes("has been running for"));
const show = async () => details(await app.agents.handle(lead.id, "show", { name: "api" })).split("\n")[0]!;
const row = async () => board((await app.agents.handle(lead.id, "ls", {})) as Parameters<typeof board>[0]).split("\n")[0]!;

test("durations are read, and what can't be read or is nothing is refused", () => {
  expect(["90s", "20m", "2h", "1h30m", "1h0m5s", " 5M "].map(parseDuration)).toEqual([90_000, 20 * MINUTE, 120 * MINUTE, 90 * MINUTE, 3_605_000, 5 * MINUTE]);
  for (const bad of ["", "20", "m", "abc", "1.5h", "-5m", "30m1h", "20 minutes", "5m5m"]) expect(() => expected(bad)).toThrow("isn't a duration; write it like 90s, 20m, 2h or 1h30m");
  for (const none of ["0s", "0h0m"]) expect(() => expected(none)).toThrow("--expect: a duration has to be more than zero");
  expect(() => expected(`${"9".repeat(400)}h`)).toThrow("is too long");
  expect([90_000, 90 * MINUTE, 0].map(duration)).toEqual(["1m30s", "1h30m", "0s"]);
  expect([1000, 90_000, 34 * MINUTE, 125 * MINUTE, 180 * MINUTE].map(inFull)).toEqual(["1 second", "90 seconds", "34 minutes", "2 hours 5 minutes", "3 hours"]);
  expect([longerThan(34 * MINUTE, 20 * MINUTE), longerThan(130 * MINUTE, 20 * MINUTE), longerThan(185 * MINUTE, 120 * MINUTE)]).toEqual(["34 minutes; you expected 20", "2 hours 10 minutes; you expected 20 minutes", "3 hours 5 minutes; you expected 2 hours"]);
});

test("the controller doesn't take a duration that is none", async () => {
  for (const bad of [0, -1, 1.5, "soon"]) await expect(plan(bad as number)).rejects.toThrow("the expected duration has to be more than zero");
  expect(app.store.tasks.all()).toEqual([]);
});

test("only an orchestrator may say what it expects", async () => {
  const run = Bun.spawn([process.execPath, "-e", `const { runCli } = await import(${JSON.stringify(new URL("../../src/guest/cli.ts", import.meta.url).pathname)}); await runCli("spawn", ["--expect", "20m", "x"]);`], { env: { ...process.env, MINDHEAD_ROLE: "" }, stdout: "pipe", stderr: "pipe" });
  expect(await new Response(run.stderr).text()).toContain("mindhead: --expect is for a project's orchestrator");
  expect(await run.exited).toBe(1);
});

test("nothing is said before the time, and once after it", async () => {
  await plan(20 * MINUTE);
  await tick(); await launch();
  await pass(20);
  expect(told()).toEqual([]);
  see({ agent: { state: "working", since: T0 + 29 * MINUTE, message: "Running the tests" }, changes: { files: 3, additions: 120, deletions: 4, dirty: true, ahead: 0 } as Workspace["changes"] });
  await pass(14);
  const text = `api has been running for 34 minutes; you expected 20. It has been working for 5 minutes. Its last message:\n> Running the tests\nSo far it changed 3 files, +120 -4. Nothing was stopped: look with "mindhead read api" if you want to.`;
  expect(told()).toEqual([text]);
  // Other news about it overwrites `told`, and this stays said.
  see({ agent: { state: "idle", since: Date.now() } });
  await pass(5);
  see({ agent: { state: "working", since: Date.now() } });
  await app.orchestrators.send(task(), "Go on").catch(() => {});
  await pass(30); await pass(30);
  expect(told()).toHaveLength(2);
  expect(late()).toEqual([text]);
});

test("without an expected duration nothing is said, kept or shown", async () => {
  await plan();
  await tick(); await launch();
  await pass(600);
  expect(told()).toEqual([]);
  expect(task().ran).toEqual({ ms: 0, since: T0 });
  expect(await show()).toBe("api is being worked on. claude");
  expect(await row()).not.toContain(" of ");
});

test("only the time its agent runs counts: not waiting for room, for a service, or for its workspace", async () => {
  app.orchestrators.update(project.id, { atOnce: 1 });
  await plan(undefined, "first");
  await plan(20 * MINUTE);
  await tick(); await launch("first");
  await pass(60);
  expect([task().state, task().ran]).toEqual(["waiting", undefined]);
  expect(await show()).toBe("api waits for room. claude, expected 20m");
  // There is room, but its service turns requests away.
  app.store.tasks.put({ ...task("first"), state: "done", endedAt: Date.now() });
  const until = Date.now() + 30 * MINUTE;
  (app.orchestrators as any).held = () => (Date.now() < until ? { provider: "Anthropic", until } : undefined);
  await pass(1);
  expect(task()).toMatchObject({ state: "waiting", held: { until } });
  await pass(29);
  // Its workspace takes its time.
  expect(task().state).toBe("running");
  await pass(25);
  expect(await show()).toBe("api is being worked on. claude, expected 20m");
  await launch();
  await pass(20);
  expect(late()).toEqual([]);
  await pass(1);
  expect(late()).toHaveLength(1);
});

test("time while the agents are paused, or its workspace is stopped or under review, doesn't count", async () => {
  await plan(20 * MINUTE);
  await tick(); await launch();
  await pass(5);
  app.orchestrators.pause(project.id, "person"); await tick();
  await pass(60);
  app.orchestrators.pause(project.id, undefined); await tick();
  await pass(5);
  see({ state: "stopped" }); await tick();
  await pass(60);
  see({ state: "running" }); await tick();
  await pass(5);
  app.store.tasks.put({ ...task(), state: "review" }); await tick();
  await pass(60);
  expect(await show()).toBe("api is yours to review. claude, expected 20m, ran 15m");
  app.store.tasks.put({ ...task(), state: "running" }); await tick();
  await pass(5);
  expect(late()).toEqual([]);
  // A host that is away stops nothing, but what it is doing is only known once it is back.
  see({ state: "unreachable" });
  await pass(5);
  expect(late()).toEqual([]);
  see({ state: "running" }); await tick();
  expect(late()[0]).toStartWith("api has been running for 25 minutes; you expected 20.");
});

test("what was expected is kept over a retry and over Mindhead's own second try, and the time starts over", async () => {
  await plan(20 * MINUTE);
  await tick();
  // The first start fails, and Mindhead tries again without a word.
  see({ state: "error" });
  await tick(); await tick();
  expect([made, task().expect, task().ran]).toEqual([2, 20 * MINUTE, undefined]);
  await launch();
  await pass(21);
  expect(late()).toHaveLength(1);
  await app.agents.handle(lead.id, "retry", { name: "api" });
  expect([task().expect, task().ran]).toEqual([20 * MINUTE, undefined]);
  await tick(); await launch();
  expect(made).toBe(3);
  await pass(20);
  expect(late()).toHaveLength(1);
  await pass(1);
  expect(late()).toHaveLength(2);
});

test("show and ls say what was expected and how long it has been", async () => {
  await plan(20 * MINUTE);
  await tick(); await launch();
  await pass(12);
  expect(await show()).toBe("api is being worked on. claude, expected 20m, running 12m");
  expect(await row()).toContain("is being worked on (12m of 20m)");
  await pass(22);
  expect(await show()).toBe("api is being worked on. claude, running 34m, 20m expected");
  expect(await row()).toContain("is being worked on (34m of 20m)");
});

test("the time is looked at by itself, when nothing else happens", async () => {
  await plan(20 * MINUTE);
  await tick(); await launch();
  const real = globalThis.setInterval;
  const timers: { run: () => void; ms: number }[] = [];
  globalThis.setInterval = ((run: () => void, ms: number) => { timers.push({ run, ms }); return 0; }) as never;
  try { app.orchestrators.start(); } finally { globalThis.setInterval = real; }
  try {
    setSystemTime(Date.now() + 21 * MINUTE);
    expect(timers.map((t) => t.ms)).toEqual([3000]);
    timers[0]!.run();
    expect(late()).toHaveLength(1);
  } finally { app.orchestrators.stop(); }
});
