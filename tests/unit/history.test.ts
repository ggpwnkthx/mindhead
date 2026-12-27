/** The history of a task: what happened to it, who caused it, and the lines that people read. */

import { afterEach, beforeEach, expect, setSystemTime, spyOn, test } from "bun:test";
import type { ProjectConfig, Task, TaskEvent, WorkspaceConfig } from "../../src/shared/types.ts";
import { historyLines, KEPT, withEvent } from "../../src/shared/history.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { Controller } = await import("../../src/core/controller.ts");

const T0 = new Date(2026, 5, 1, 14).getTime();
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "lead", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/lead", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };

let app: ControllerType;
/** What a step of a bring-up does; the clock only moves in here and in the tests. */
let image: () => Promise<void>;
let init: () => void;
let log: ReturnType<typeof spyOn>;

const live = (id: string) => (app.workspaces as any).live.get(id);
const inner = () => app.orchestrators as any;
const wait = (ms: number) => { setSystemTime(Date.now() + ms); };
const task = (name = "api") => app.store.tasks.all().find((t) => t.name === name)!;
const send = (text: string) => app.agents.handle(lead.id, "send", { name: "api", text });
const lines = (t: Task = task()) => historyLines(t, { hostName: (id) => (id === "local" ? "host-a" : undefined), now: Date.now() });
const events = (what: TaskEvent["what"], t = task()) => t.history!.filter((e) => e.what === what);
const settled = async (test: () => boolean) => { for (let i = 0; i < 500 && !test(); i++) await Bun.sleep(1); expect(test()).toBe(true); };
const isLive = (id = task().workspaceId) => !!id && live(id)?.state === "running" && !live(id).rising;

const link = (id: string) => ({
  hello: { ready: false, started: 1 }, close() {}, waitUp: async () => {},
  call: async (method: string, p: any) => {
    if (method === "repo.init") init();
    if (method === "agent.tell") return { taken: true };
    if (method !== "term.open") return undefined;
    const terminal = { id: p.id, title: p.title, kind: p.kind, running: true };
    live(id).terminals = [...live(id).terminals.filter((t: any) => t.running), terminal];
    if (p.kind === "agent") live(id).agent = { state: "working", since: Date.now() };
    return terminal;
  },
});

beforeEach(() => {
  setSystemTime(T0);
  log = spyOn(console, "log").mockImplementation(() => {});
  app = new Controller();
  app.changed = () => {};
  image = async () => { await Bun.sleep(1); wait(2 * SECOND); };
  init = () => wait(3 * SECOND);
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  (app.workspaces as any).live.set(lead.id, { state: "running", link: link(lead.id), agent: { state: "working", since: T0 }, terminals: [], ports: [] });
  // A host that says yes to everything, and workspaces that are only their links.
  const engine = new Proxy({ facts: { cpus: 8, nesting: { ok: true } } }, { get: (t: any, name) => (name === "then" ? undefined : t[name] ?? (async () => (name === "networkSubnet" ? "10.0.0.0" : name === "inspect" ? { State: { Status: "running", Running: true } } : { code: 0, stdout: "" }))) });
  (app.hosts as any).engine = () => engine;
  (app.hosts as any).all = () => [{ id: "local", name: "host-a", state: "online", facts: engine.facts }];
  app.versions.image = (async () => { await image(); return { tag: "image" }; }) as any;
  app.logins.give = async () => {};
  app.skills.give = (async () => {}) as any;
  (app as any).mirror = () => ({ resolve: async () => "0".repeat(40), isAncestor: async () => true });
  app.origins.update = (async () => ({ stale: false })) as any;
  app.origins.count = (async () => {}) as any;
  const ws = app.workspaces as any;
  ws.explainMs = 20;
  ws.syncRepo = async () => { wait(1 * SECOND); return "repo"; };
  ws.audit = async () => ({ ok: true });
  ws.connect = (w: WorkspaceConfig) => (live(w.id).link = link(w.id));
  ws.collect = async (id: string) => ({ ref: `refs/${app.store.workspaces.get(id)!.name}`, head: "0".repeat(40), dirty: false });
});
afterEach(() => {
  app.workspaces.closeAll();
  for (const c of [app.store.queued, app.store.said, app.store.tasks, app.store.removed, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
  log.mockRestore();
  setSystemTime();
});

const tick = () => inner().tick(project.id) as Promise<void>;
/** Planned and brought up. */
async function started(): Promise<string> {
  app.orchestrators.plan(lead, { brief: "Build it", name: "api", model: "opus" });
  await tick();
  await settled(isLive);
  return task().workspaceId!;
}

test("a run can be reconstructed from the history alone", async () => {
  app.orchestrators.plan(lead, { brief: "Build it", name: "api", model: "opus" });
  wait(10 * SECOND);
  init = () => { wait(30 * SECOND); throw new Error("fatal: bad object\nand more \x1b[31mof it"); };
  await tick();
  const first = task().workspaceId!;
  await settled(() => live(first).state === "error");
  init = () => wait(3 * SECOND);
  wait(MINUTE);
  await tick();
  await settled(() => !app.store.workspaces.get(first));
  await tick();
  await settled(isLive);
  const second = task().workspaceId!;
  wait(5 * MINUTE);
  expect(await send("Use cents,\nnot \x1b[31mfloats")).toEqual({ how: "sent" });
  wait(MINUTE);
  await app.agents.handle(lead.id, "retry", { name: "api", model: "sonnet" });
  await tick();
  await settled(isLive);
  const third = task().workspaceId!;
  expect(new Set([first, second, third]).size).toBe(3);
  wait(MINUTE);
  await app.agents.handle(lead.id, "rm", { name: "api", why: "Not needed\nany more" });
  wait(3 * MINUTE);

  expect(lines()).toEqual([
    "12m ago (14:00:00)  planned by the orchestrator: claude opus",
    `12m ago (14:00:10)  started by mindhead: workspace api (${first}) on host-a, claude opus`,
    `11m ago (14:00:43)  workspace api (${first}) failed to come up after 33s: images 14:00:10 (2s), repository 14:00:12 (1s), containers 14:00:13 (0s), isolation 14:00:13 (0s), checkout 14:00:13 (30s, failed)`,
    `10m ago (14:01:43)  start failed in workspace api (${first}) at 'checkout': the code couldn't be checked out: fatal: bad object`,
    "10m ago (14:01:43)  started again by mindhead, by itself",
    `10m ago (14:01:43)  workspace api (${first}) removed by mindhead to start it over, nothing of its work saved`,
    `10m ago (14:01:43)  started by mindhead: workspace api (${second}) on host-a, claude opus`,
    `10m ago (14:01:49)  workspace api (${second}) came up in 6s: images 14:01:43 (2s), repository 14:01:45 (1s), containers 14:01:46 (0s), isolation 14:01:46 (0s), checkout 14:01:46 (3s), agent 14:01:49 (0s)`,
    `5m ago (14:06:49)  message from the orchestrator, typed into the running agent: "Use cents, not [31mfloats"`,
    "4m ago (14:07:49)  retried by the orchestrator: claude sonnet",
    `4m ago (14:07:49)  workspace api (${second}) removed by the orchestrator to start it over, its work kept as refs/api`,
    `4m ago (14:07:49)  started by mindhead: workspace api (${third}) on host-a, claude sonnet`,
    `4m ago (14:07:55)  workspace api (${third}) came up in 6s: images 14:07:49 (2s), repository 14:07:51 (1s), containers 14:07:52 (0s), isolation 14:07:52 (0s), checkout 14:07:52 (3s), agent 14:07:55 (0s)`,
    "3m ago (14:08:55)  dropped by the orchestrator: Not needed",
    `3m ago (14:08:55)  workspace api (${third}) removed by the orchestrator when the task was dropped, its work kept as refs/api`,
  ]);
  // It is kept with the task.
  const later = new Controller();
  try { expect(later.store.tasks.get(task().id)!.history).toEqual(JSON.parse(JSON.stringify(task().history))); } finally { later.store.close(); }
});

test("a start that never gets a workspace, twice", async () => {
  app.orchestrators.plan(lead, { brief: "Build it", name: "api" });
  (app.workspaces as any).create = async () => { throw new Error("no such branch"); };
  await tick();
  await tick();
  expect(task().state).toBe("failed");
  const start = "just now (14:00:00)  started by mindhead on host-a, without getting as far as a workspace, claude";
  const failed = "just now (14:00:00)  start failed: no such branch";
  expect(lines().slice(1)).toEqual([start, failed, "just now (14:00:00)  started again by mindhead, by itself", start, failed]);
});

test("only the last 200 are kept, and the list that was there stays as it was", () => {
  let list: TaskEvent[] | undefined;
  for (let i = 0; i < KEPT + 5; i++) list = withEvent(list, { at: i, what: "asked", by: "agent", detail: { text: `${i}` } });
  expect([KEPT, list!.length, list![0]!.at, list!.at(-1)!.at]).toEqual([200, 200, 5, 204]);
  const before = [...list!];
  withEvent(list, { at: 999, what: "asked", by: "agent", detail: { text: "x" } });
  expect(list).toEqual(before);
});

test("how a message was delivered: typed, kept until the agent has started, or it started the agent", async () => {
  // It is still being brought up.
  const held = Promise.withResolvers<void>();
  image = () => held.promise;
  app.orchestrators.plan(lead, { brief: "Build it", name: "api" });
  await tick();
  expect(await send("one")).toEqual({ how: "later" });
  held.resolve();
  await settled(isLive);
  const id = task().workspaceId!;
  expect(await send("x".repeat(200))).toEqual({ how: "sent" });
  // Its harness has ended.
  live(id).terminals = live(id).terminals.map((t: object) => ({ ...t, running: false }));
  app.store.workspaces.put({ ...app.store.workspaces.get(id)!, agentStart: { at: 1, fresh: false } });
  expect(await send("three")).toEqual({ how: "started" });
  // A person says something themselves.
  expect(await app.queue.say(id, "four")).toBe("sent");
  expect(events("sent").map((e): unknown => [e.by, e.detail])).toEqual([
    ["orchestrator", { text: "one", how: "later" }],
    ["orchestrator", { text: `${"x".repeat(79)}…`, how: "sent" }],
    ["orchestrator", { text: "three", how: "started" }],
    ["person", { text: "four", how: "sent" }],
  ]);
  expect(lines().filter((l) => l.includes("message")).map((l) => l.split("  ")[1])).toEqual([
    'message from the orchestrator, kept until the agent has started and heard its task: "one"',
    `message from the orchestrator, typed into the running agent: "${"x".repeat(79)}…"`,
    'message from the orchestrator, which started the agent: "three"',
    'message from a person, typed into the running agent: "four"',
  ]);
});

test("what a person lined up is in there once it went in", async () => {
  const id = await started();
  app.queue.add(id, "And the docs");
  expect(events("sent")).toEqual([]);
  live(id).agent = { state: "idle", since: Date.now() - 10_000 };
  await (app.queue as any).deliver(id);
  expect(events("sent")).toMatchObject([{ by: "person", detail: { text: "And the docs", how: "sent" } }]);
});

test("asked, answered, reported and accepted, and its workspace goes after that", async () => {
  const id = await started();
  await app.agents.handle(id, "ask", { question: "Cents or a string?" });
  await tick();
  await app.agents.handle(lead.id, "answer", { id: "api", answer: "Cents" });
  const { id: second } = await app.agents.handle(id, "ask", { question: "Sure?" }) as { id: string };
  await tick();
  app.answerAsPerson(second, "Yes");
  (app.workspaces as any).countChanges = async () => {};
  await app.agents.handle(id, "report", { body: "Done.\nTests pass." });
  await tick();
  live(id).changes = { files: 2, additions: 5, deletions: 1 };
  expect(await app.agents.handle(lead.id, "accept", { name: "api" })).toMatchObject({ done: true });
  await settled(() => !app.store.workspaces.get(id));
  expect(lines().slice(3).map((l) => l.split("  ")[1])).toEqual([
    'question from its agent: "Cents or a string?"',
    'answered by the orchestrator: "Cents"',
    'question from its agent: "Sure?"',
    'answered by a person: "Yes"',
    'reported by its agent: "Done. Tests pass."',
    "accepted by the orchestrator: 2 files, +5 -1",
    `workspace api (${id}) removed by the orchestrator once it had accepted its work, its work kept as refs/api`,
  ]);
});

test("what is asked and reported between two ticks is in there, once each and with its own time", async () => {
  const id = await started();
  (app.workspaces as any).countChanges = async () => {};
  const from = task().history!.length;
  const t = Date.now();
  const { id: question } = await app.agents.handle(id, "ask", { question: "Cents?" }) as { id: string };
  wait(SECOND);
  await app.agents.handle(lead.id, "answer", { id: question, answer: "Yes" });
  wait(SECOND);
  await app.agents.handle(id, "report", { body: "First" });
  wait(SECOND);
  await app.agents.handle(id, "report", { body: "Second" });
  wait(SECOND);
  await app.agents.handle(id, "ask", { question: "And now?" });
  wait(SECOND);
  await tick(); await tick();
  expect(task()).toMatchObject({ state: "review", report: "Second" });
  expect(task().history!.slice(from).map((e) => [e.what, e.at - t, (e.detail as { text?: string }).text])).toEqual([
    ["asked", 0, "Cents?"], ["answered", SECOND, "Yes"], ["reported", 2 * SECOND, "First"], ["reported", 3 * SECOND, "Second"], ["asked", 4 * SECOND, "And now?"],
  ]);
});

/** Has `meanwhile` happen once, just before the next call of `name` gives its answer. */
function during(target: any, name: string, meanwhile: () => Promise<unknown>) {
  const real = target[name].bind(target);
  target[name] = async (...args: unknown[]) => { target[name] = real; const out = await real(...args); await meanwhile(); return out; };
}
const drop = () => app.agents.handle(lead.id, "rm", { name: "api" });
const retry = () => app.agents.handle(lead.id, "retry", { name: "api" });

test("a message that is still being typed when its task is dropped or started over changes nothing about that", async () => {
  await started();
  during(app.workspaces, "say", retry);
  expect(await send("one")).toEqual({ how: "sent" });
  expect(task()).toMatchObject({ state: "waiting", workspaceId: undefined });
  expect(events("sent")).toMatchObject([{ by: "orchestrator", detail: { text: "one", how: "sent" } }]);
  await tick();
  await settled(isLive);
  during(app.workspaces, "say", drop);
  expect(await send("two")).toEqual({ how: "sent" });
  expect(task().state).toBe("dropped");
  expect(events("sent")).toHaveLength(2);
});

test("a message goes on with a task that reported while it was typed", async () => {
  const id = await started();
  (app.workspaces as any).countChanges = async () => {};
  during(app.workspaces, "say", async () => { await app.agents.handle(id, "report", { body: "Done" }); await tick(); expect(task().state).toBe("review"); });
  await send("One more thing");
  expect(task().state).toBe("running");
});

test("a task that is dropped or started over while it is being accepted isn't accepted", async () => {
  const accept = () => app.agents.handle(lead.id, "accept", { name: "api" });
  await started();
  during(app.workspaces, "collect", retry);
  await expect(accept()).rejects.toThrow("api was started over in the meantime");
  expect(task()).toMatchObject({ state: "waiting", workspaceId: undefined });
  await tick();
  await settled(isLive);
  // Later on, too: when the branches are compared.
  const mirror = { isAncestor: async () => true };
  (app as any).mirror = () => mirror;
  during(mirror, "isAncestor", drop);
  await expect(accept()).rejects.toThrow("api was dropped in the meantime");
  expect(task().state).toBe("dropped");
  expect(events("accepted")).toEqual([]);
});

test("a workspace that was made for nothing goes, and it says whether its task was dropped or started over", async () => {
  for (const [meanwhile, why] of [[retry, "because its task was started over in the meantime"], [drop, "because its task was dropped in the meantime"]] as const) {
    if (!app.store.tasks.all().length) app.orchestrators.plan(lead, { brief: "Build it", name: "api" });
    during(app.workspaces, "create", meanwhile);
    await tick();
    await settled(() => events("workspace-removed").some((e) => (e.detail as { why?: string }).why === why));
  }
  expect(events("workspace-removed")).toHaveLength(2);
});

test("a workspace without a task is adopted, and one that a person removes says so", async () => {
  app.store.workspaces.put({ ...lead, id: "w11111", name: "api", role: undefined, parentId: lead.id, model: "opus", launchedAt: 1 });
  (app.workspaces as any).live.set("w11111", { state: "running", link: link("w11111"), agent: { state: "working", since: T0 }, terminals: [], ports: [] });
  await tick();
  await app.workspaces.remove("w11111", { by: "person", why: "by hand" });
  expect(events("workspace-removed")).toEqual([{ at: T0, what: "workspace-removed", by: "person", detail: { workspaceId: "w11111", workspaceName: "api", why: "by hand", saved: "refs/api" } }]);
  await tick();
  expect(lines().map((l) => l.split("  ")[1])).toEqual([
    "adopted by mindhead: workspace api (w11111) on host-a, claude opus, because no task pointed at it",
    "workspace api (w11111) removed by a person by hand, its work kept as refs/api",
    "dropped by a person: its workspace was removed",
  ]);
});

test("one that stops, gets stuck or ends, and what else the orchestrator was told, each once", async () => {
  const id = await started();
  app.store.tasks.put({ ...task(), expect: MINUTE });
  const at = (state: string, message?: string, failed?: boolean) => { live(id).agent = { state, since: Date.now(), message, failed }; wait(10 * SECOND); };
  for (const [state, message, failed] of [["idle", "I am\ndone"], ["waiting", "Allow this?"], ["waiting", "Rate limited", true], ["exited", undefined]] as const) { at(state, message, failed); await tick(); await tick(); }
  live(id).agent = { state: "working", since: Date.now() };
  live(id).vitals = { at: Date.now(), got: Date.now(), command: { text: "sleep 590", since: Date.now() - 20 * MINUTE } };
  wait(2 * MINUTE);
  await tick(); await tick();
  live(id).state = "stopped";
  await tick(); await tick();
  expect(task().history!.slice(3).map(({ what, by, detail }) => ({ what, by, detail }))).toEqual([
    { what: "stopped", by: "agent", detail: { how: "no-report", text: "I am done" } },
    { what: "stopped", by: "agent", detail: { how: "stuck", text: "Allow this?" } },
    { what: "stopped", by: "agent", detail: { how: "failed", text: "Rate limited" } },
    { what: "stopped", by: "agent", detail: { how: "exited", text: undefined } },
    { what: "told", by: "mindhead", detail: { about: "overdue", reason: undefined } },
    { what: "told", by: "mindhead", detail: { about: "signal", signals: ["long-command"] } },
    { what: "told", by: "mindhead", detail: { about: "workspace-stopped", reason: undefined } },
  ]);
  expect(lines().slice(3).map((l) => l.split("  ")[1])).toEqual([
    'stopped without a report: "I am done"', 'stuck in its terminal: "Allow this?"', 'its last turn failed: "Rate limited"', "its harness has ended",
    "told the orchestrator: it takes longer than expected", "told the orchestrator: it may be stuck (long-command)", "told the orchestrator: a person stopped its workspace",
  ]);
});

test("a person drops it while it starts: the start was called off, in the step it was at", async () => {
  const reached = Promise.withResolvers<void>();
  image = () => { wait(4 * SECOND); reached.resolve(); return new Promise(() => {}); };
  app.orchestrators.plan(lead, { brief: "Build it", name: "api" });
  await tick();
  await reached.promise;
  const id = task().workspaceId!;
  await app.orchestrators.dropAsPerson(task().id);
  expect(lines().slice(2)).toEqual([
    "just now (14:00:04)  dropped by a person",
    `just now (14:00:04)  workspace api (${id}) had its start called off after 4s: images 14:00:00 (4s)`,
    `just now (14:00:04)  workspace api (${id}) removed by a person when the task was dropped, nothing of its work saved`,
  ]);
});

test("a start that Mindhead ended in is taken back by the next one", () => {
  const t = app.orchestrators.plan(lead, { brief: "Build it", name: "api" });
  app.store.tasks.put({ ...t, state: "running", startedAt: T0 });
  inner().reclaim(lead);
  expect(task().history).toHaveLength(1);
  app.store.tasks.put({ ...task(), state: "running", startedAt: T0 });
  const prompt = `Build it\n\n(You are one of several agents working on this project at the same time, each in a workspace of its own. The project's orchestrator gave you this task, "api", and will review and merge your branch. Stay with your task, so that the branches fit together. Commit your work, then run: mindhead report "<what you did, how you checked it, what is left>". If you need a decision, run: mindhead ask "<question>".)`;
  app.store.workspaces.put({ ...lead, id: "w11111", name: "api", role: undefined, parentId: lead.id, prompt });
  inner().reclaim(lead);
  expect(lines().at(-1)).toBe("just now (14:00:00)  started by mindhead: workspace api (w11111) on host-a, claude (found after Mindhead was started again)");
  // It ended after it had written the start down, but before the task had its workspace.
  app.store.tasks.put({ ...task(), workspaceId: undefined });
  inner().reclaim(lead);
  expect(task().workspaceId).toBe("w11111");
  expect(events("started")).toHaveLength(1);
});

test("an older day has its name, a host that is gone its id, and what is said can't break a line", () => {
  const history: TaskEvent[] = [
    { at: T0 - 3 * 24 * 60 * MINUTE, what: "planned", by: "orchestrator", detail: { harness: "codex", hostId: "h9", after: ["a", "b"] } },
    { at: T0, what: "told", by: "mindhead", detail: { about: "workspace-error", reason: "no\x07 disk\nmore" } },
    { at: T0, what: "reported", by: "agent", detail: { text: "a\u202eb\nc" } },
  ];
  expect(lines({ history } as Task)).toEqual([
    "3d ago (Fri 14:00:00)  planned by the orchestrator: codex, for h9, after a and b",
    "just now (14:00:00)  told the orchestrator: its workspace has a problem: no disk",
    'just now (14:00:00)  reported by its agent: "ab c"',
  ]);
  expect(lines({} as Task)).toEqual([]);
});
