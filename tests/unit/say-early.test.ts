/** What is said to an agent while its workspace is still being brought up: it hears its task first. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import type { ProjectConfig, Task, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", setup: "make", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "lead", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/lead", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const config: WorkspaceConfig = { ...lead, id: "w11111", name: "api", role: undefined, parentId: lead.id, prompt: "Build the API", launchedAt: undefined };
const task: Task = { id: "t1", projectId: project.id, name: "api", brief: "Build the API", after: [], harness: "claude", state: "running", workspaceId: config.id, at: 1 };

let app: ControllerType;
/** What went over the link, in order. */
let calls: { method: string; p: any }[];
/** Holds the bring-up at a step until it is let go. */
let gates: Record<"containers" | "setup", { reached: Promise<void>; go(): void; pass(): Promise<void> }>;

const live = (id = config.id) => (app.workspaces as any).live.get(id);
const opened = () => calls.filter((c) => c.method === "term.open" && c.p.kind === "agent");
const said = () => calls.filter((c) => c.method === "term.type" || c.method === "agent.tell").map((c) => c.p.text);
const flush = () => (app.queue as any).deliver(config.id);
const items = () => app.queue.view(config.id).items.map((m) => m.text);
const idle = () => { live().agent = { state: "idle", since: Date.now() - 10_000 }; };

function gate() {
  const reached = Promise.withResolvers<void>();
  const open = Promise.withResolvers<void>();
  return { reached: reached.promise, go: open.resolve, pass: () => { reached.resolve(); return open.promise; } };
}

const link = {
  hello: { ready: true, started: 1 }, close() {}, waitUp: async () => {},
  call: async (method: string, p: any) => {
    calls.push({ method, p });
    if (method === "agent.tell") return { taken: true };
    if (method !== "term.open") return undefined;
    const terminal = { id: p.id, n: 1, title: p.title, kind: p.kind, cols: 80, rows: 24, running: true };
    live().terminals = [...live().terminals, terminal];
    if (p.kind === "agent") live().agent = { state: "working", since: Date.now() };
    return terminal;
  },
};

beforeEach(() => {
  app = new Controller();
  calls = [];
  gates = { containers: gate(), setup: gate() };
  app.changed = () => {};
  // Other test files say things to a workspace of the same id, in the same store.
  app.store.said.delete(config.id);
  app.store.projects.put(project);
  for (const w of [lead, config]) {
    app.store.workspaces.put(w);
    (app.workspaces as any).live.set(w.id, { state: "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  }
  app.store.tasks.put(task);
  // A host that says yes to everything, and a workspace that is only its link.
  const engine = new Proxy({ facts: { nesting: { ok: true } } }, { get: (t: any, name) => (name === "then" ? undefined : t[name] ?? (async () => (name === "networkSubnet" ? "10.0.0.0" : { code: 0, stdout: "" }))) });
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => ({ tag: "image" });
  app.logins.give = async () => {};
  app.skills.give = (async () => {}) as any;
  const ws = app.workspaces as any;
  ws.syncRepo = () => gates.containers.pass().then(() => "repo");
  ws.connect = (w: WorkspaceConfig) => { live(w.id).terminals = []; return (live(w.id).link = link); };
  ws.audit = async () => ({ ok: true });
  ws.runSetup = () => gates.setup.pass();
});
afterEach(() => {
  for (const c of [app.store.queued, app.store.said, app.store.tasks, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

const send = (text: string) => app.agents.handle(lead.id, "send", { name: "api", text });

test("said before the first launch, it opens nothing; the agent starts with its task and gets it afterwards", async () => {
  const up = app.workspaces.start(config.id);
  await gates.containers.reached;
  expect(app.workspaces.get(config.id).state).toBe("creating");
  expect(await send("and use cents")).toEqual({ how: "later" });
  gates.containers.go();
  // During the project's setup its state is "running" already, and its link is up.
  await gates.setup.reached;
  expect(app.workspaces.get(config.id).state).toBe("running");
  expect(await app.queue.say(config.id, "and a test")).toBe("later");
  expect(app.queue.view(config.id)).toMatchObject({ ready: false, held: "Its workspace is still being set up." });
  await flush();
  expect([opened(), said()]).toEqual([[], []]);
  // Nothing was typed, so there is no turn to wait for.
  expect((app.queue as any).turns.size).toBe(0);
  gates.setup.go();
  await up;

  expect(opened()).toHaveLength(1);
  expect(opened()[0]!.p.prompt).toContain("Build the API");
  expect(opened()[0]!.p.argv.join(" ")).toContain("Build the API");
  // Not while it is at its task.
  await flush();
  expect(said()).toEqual([]);
  idle();
  await flush();
  expect(said()).toEqual(["and use cents"]);
  expect(items()).toEqual(["and a test"]);
  // Who said it is still known.
  expect(app.store.said.get(config.id)?.said.map((s) => [s.by, s.text])).toEqual([["agent", "and use cents"]]);
  // From now on it is typed at once.
  expect(await send("quick")).toEqual({ how: "sent" });
  expect(said()).toEqual(["and use cents", "quick"]);
});

test("one that is started again goes on with its conversation first", async () => {
  app.store.workspaces.put({ ...config, launchedAt: 1, agentStart: { at: 1, fresh: false } });
  const up = app.workspaces.start(config.id);
  await gates.containers.reached;
  expect(await app.queue.say(config.id, "go on")).toBe("later");
  expect(opened()).toEqual([]);
  gates.containers.go();
  await up;
  expect(opened()).toHaveLength(1);
  expect(opened()[0]!.p.argv).toContain("--continue");
  expect(said()).toEqual([]);
  idle();
  await flush();
  expect(said()).toEqual(["go on"]);
});

test("sent at once while it starts, a message goes ahead of what is lined up, in the order it was sent, even if that is paused", async () => {
  const { queue } = app;
  queue.add(config.id, "one");
  const two = queue.add(config.id, "two");
  queue.pause(config.id, true);
  const up = app.workspaces.start(config.id);
  await gates.containers.reached;
  expect(await queue.send({ workspaceId: config.id, text: "now" })).toBe("later");
  expect(await queue.send({ workspaceId: config.id, id: two.id })).toBe("later");
  expect(items()).toEqual(["now", "two", "one"]);
  gates.containers.go();
  gates.setup.go();
  await up;
  for (let i = 0; i < 4; i++) {
    (queue as any).turns.clear();
    idle();
    await flush();
  }
  expect(said()).toEqual(["now", "two"]);
  expect(items()).toEqual(["one"]);
});

test("a turn that is under way is still waited out when something is kept for later", async () => {
  const turn = { began: true, sentAt: 5 };
  (app.queue as any).turns.set(config.id, turn);
  live().state = "creating";
  expect(await app.queue.say(config.id, "later")).toBe("later");
  expect((app.queue as any).turns.get(config.id)).toBe(turn);
});

test("one whose harness ended before it got to its task starts with the task, not with a conversation", async () => {
  const at = Date.now();
  app.store.workspaces.put({ ...config, launchedAt: at, agentStart: { at, fresh: true } });
  Object.assign(live(), { state: "running", link, agent: { state: "exited", since: at, signedOut: true } });
  expect(await app.queue.say(config.id, "and use cents")).toBe("later");
  expect(opened()).toHaveLength(1);
  expect(opened()[0]!.p.prompt).toContain("Build the API");
  expect(said()).toEqual([]);
  expect(items()).toEqual(["and use cents"]);
});

test("one that couldn't be brought up, or is stopped, still says so", async () => {
  live().state = "error";
  await expect(app.queue.say(config.id, "x")).rejects.toThrow("isn't running");
  live().state = "stopped";
  await expect(app.queue.say(config.id, "x")).rejects.toThrow("isn't running");
  expect(items()).toEqual([]);
});
