/** Mindhead ends in the middle of a workspace's first bring-up, or an agent before its first turn: the next one sees to it that the agent hears its task. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProjectConfig, Task, TerminalInfo, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { Engine, LABEL } from "../../src/engine/engine.ts";
import { type ExecOptions, LocalTransport, run } from "../../src/engine/transport.ts";
import { init } from "../../src/guest/repo.ts";
import { tempDir } from "../home.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "lead", projectId: project.id, hostId: "far", harness: "claude", branch: "mindhead/lead", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const config: WorkspaceConfig = { ...lead, id: "w11111", name: "api", role: undefined, hostId: "local", parentId: lead.id, prompt: "Build the API", launchedAt: undefined };
const task: Task = { id: "t1", projectId: project.id, name: "api", brief: "Build the API", after: [], harness: "claude", state: "running", workspaceId: config.id, at: 1 };
const main = `mindhead-${config.id}`;

let app: ControllerType;
let calls: { method: string; p: any }[];
/** Every command the engine was told, with its limits. */
let commands: { args: string[]; opts: ExecOptions }[];
/** Containers that are there, and whether they run. */
let there: Map<string, boolean>;
/** What the supervisor says it has open when it is asked first. */
let open: TerminalInfo[];
/** When the supervisor in the container came up. */
let started: number;
/** Is there a conversation to go on with? If not, the harness gives up at once. */
let conversation: boolean;
let hangs: (() => Promise<void>) | undefined;
let engine: Engine;

const ws = () => app.workspaces as any;
const live = () => ws().live.get(config.id);
const stored = () => app.store.workspaces.get(config.id)!;
const opened = () => calls.filter((c) => c.method === "term.open" && c.p.kind === "agent").map((c) => (c.p.prompt ? "task" : c.p.argv.includes("--continue") ? "continue" : "empty"));
const said = () => calls.filter((c) => c.method === "term.type" || c.method === "agent.tell").map((c) => c.p.text);
const told = () => app.store.messages.all().filter((m) => m.to === lead.id).map((m) => m.text);
const idle = () => { live().agent = { state: "idle", since: Date.now() - 10_000 }; };
const deliver = () => (app.queue as any).deliver(config.id);
const reconcile = () => app.workspaces.reconcile("local", engine);
const until = async (what: () => boolean) => {
  for (const end = Date.now() + 3000; !what(); await Bun.sleep(5)) if (Date.now() > end) throw new Error("it took too long");
};
const terminal = (kind: TerminalInfo["kind"], rest: Partial<TerminalInfo> = {}): TerminalInfo => ({ id: `${kind}-1`, n: 1, title: kind, kind, cols: 80, rows: 24, running: true, ...rest });

/** A Mindhead that has just been started, on what the last one stored. */
function boot(): void {
  app = new Controller();
  const emit = app.changed.bind(app);
  app.changed = () => { try { emit(); } catch { /* closed */ } };
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => { await hangs?.(); return { tag: "image" }; };
  app.logins.give = async () => {};
  app.logins.tidy = (async () => {}) as any;
  app.skills.give = (async () => {}) as any;
  ws().syncRepo = async () => "repo";
  ws().audit = async () => ({ ok: true });
  // The real link, but for the process behind it.
  const connect = ws().connect;
  ws().connect = function (this: any, w: WorkspaceConfig) {
    const real = connect.call(this, w, { execArgv: () => ["true"] } as any);
    real.close();
    const events = real.events;
    const link = {
      hello: { ready: true, started, terminals: open, ports: [], agent: { state: open.length ? "working" : "none", since: 1 } }, close() {}, retry() {},
      waitUp: async () => {},
      call: async (method: string, p: any) => {
        calls.push({ method, p });
        if (method === "agent.tell") return { taken: true };
        if (method === "term.close") events.terminals(live().terminals.filter((x: any) => x.id !== p.id));
        if (method !== "term.open") return undefined;
        const t = terminal(p.kind, { id: p.id });
        const list = (next: TerminalInfo) => events.terminals([...live().terminals.filter((x: any) => x.id !== p.id), next]);
        list(t);
        events.agent({ state: "working", since: Date.now() });
        if (p.argv.includes("--continue") && !conversation) setTimeout(() => { list({ ...t, running: false, exitCode: 1 }); events.agent({ state: "exited", since: Date.now() }); }, 20);
        return t;
      },
    };
    live().link = link;
    queueMicrotask(() => events.up(link.hello));
    return link;
  };
}

/** The last Mindhead is gone, and this is what it left. */
function left(w: Partial<WorkspaceConfig>, container?: "running" | "down"): void {
  app.store.workspaces.put({ ...config, ...w });
  if (container) there.set(main, container === "running");
  app.store.close();
  boot();
}

beforeEach(() => {
  calls = [];
  commands = [];
  there = new Map();
  open = [];
  started = 1;
  conversation = false;
  hangs = undefined;
  const transport = new LocalTransport();
  transport.exec = async (command, opts = {}) => {
    const args = command.slice(1);
    commands.push({ args, opts });
    const [verb, name = ""] = [args[0], args.at(-1)];
    if (verb === "create") there.set(args[args.indexOf("--name") + 1]!, false);
    if (verb === "start") there.set(name, true);
    if (verb === "stop") there.set(name, false);
    if (verb === "rm") there.delete(name);
    if (verb === "network" && args[1] === "inspect") return { code: 0, stdout: JSON.stringify([{ Labels: { [LABEL.subnet]: "10.0.0.0" } }]), stderr: "" };
    return { code: 0, stdout: "", stderr: "" };
  };
  engine = new Engine(transport, "docker", { nesting: { ok: true }, userns: false, engineVersion: "28.0.0" } as any);
  engine.list = async () => [...there].filter(([name]) => name === main).map(([name, running]) => ({ name, running, labels: { [LABEL.role]: "workspace", [LABEL.workspace]: config.id } }));
  engine.hasImage = async () => true;
  boot();
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  app.store.tasks.put(task);
});
afterEach(() => {
  for (const c of [app.store.queued, app.store.said, app.store.tasks, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

// ── A bring-up that Mindhead's end interrupted ───────────────────────────

for (const container of [undefined, "down", "running"] as const) {
  test(`it is brought up again, with its container ${container ?? "not made yet"}: the task first, then what was said`, async () => {
    left({ bringingUp: true }, container);
    // Its host isn't there yet.
    expect(app.workspaces.get(config.id).state).toBe("unreachable");
    expect(await app.queue.say(config.id, "and use cents")).toBe("later");
    await reconcile();
    await until(() => !!stored().launchedAt);
    await until(() => app.workspaces.get(config.id).state === "running");
    expect(opened()).toEqual(["task"]);
    expect(stored().bringingUp).toBeUndefined();
    idle();
    await deliver();
    expect(said()).toEqual(["and use cents"]);
  });
}

test("one of an older Mindhead that runs without ever having had an agent is brought up as well", async () => {
  left({}, "running");
  await reconcile();
  await until(() => !!stored().launchedAt);
  expect(opened()).toEqual(["task"]);
});

test("a bring-up is known to be under way from its first step on, and Mindhead's end doesn't make it a failure", async () => {
  const reached = Promise.withResolvers<void>();
  hangs = () => { reached.resolve(); return Promise.withResolvers<void>().promise; };
  left({ bringingUp: false });
  const up = app.workspaces.start(config.id).catch(() => "ended");
  await reached.promise;
  app.workspaces.closeAll();
  expect(await up).toBe("ended");
  expect(stored().bringingUp).toBe(true);
  hangs = undefined;
  left(stored());
  await reconcile();
  await until(() => !!stored().launchedAt);
  expect(opened()).toEqual(["task"]);
});

test("one that was stopped, failed, or is archived or being removed is left alone", async () => {
  const quiet = async (state: string) => {
    await reconcile();
    await Bun.sleep(20);
    expect([app.workspaces.get(config.id).state, opened(), there.get(main) ?? false]).toEqual([state as any, [], false]);
  };
  left({ bringingUp: true, archivedAt: 5 }, "running");
  await quiet("stopped");

  left({ bringingUp: true, archivedAt: undefined }, "down");
  await app.workspaces.stop(config.id);
  expect(stored().bringingUp).toBe(false);
  left(stored(), "down");
  await quiet("stopped");
  // It says so, instead of keeping what is said for good.
  await expect(app.queue.say(config.id, "x")).rejects.toThrow("isn't running");

  // The removal had begun, and its container still runs.
  left({ bringingUp: true }, "down");
  engine.remove = async () => { throw new Error("no answer"); };
  await expect(app.workspaces.remove(config.id, { by: "person" })).rejects.toThrow();
  expect(stored().bringingUp).toBe(false);
  left(stored(), "running");
  await quiet("stopped");
});

test("when it fails again that is an error like any other, and the orchestrator hears of it", async () => {
  app.store.tasks.put({ ...task, failures: 1 });
  left({ bringingUp: true }, "running");
  hangs = async () => { throw new Error("no network"); };
  await reconcile();
  await until(() => app.workspaces.get(config.id).state === "error");
  expect(stored().bringingUp).toBe(false);
  (app.orchestrators as any).watch(lead, app.store.tasks.get(task.id));
  expect(app.store.tasks.get(task.id)!.state).toBe("failed");
  expect(told()[0]).toContain("no network");
  // Its container came back with the host: it doesn't run on without an agent, and the reason stays.
  there.set(main, true);
  await reconcile();
  expect([app.workspaces.get(config.id).state, app.workspaces.get(config.id).detail, there.get(main)]).toEqual(["error", "no network", false]);
});

test("one whose agent was just started keeps it, and isn't brought up again", async () => {
  open = [terminal("agent")];
  left({ bringingUp: true, bootedAt: 1, agentStart: { at: 7, fresh: true } }, "running");
  await reconcile();
  await until(() => stored().launchedAt === 7);
  await Bun.sleep(20);
  expect([opened(), stored().bringingUp, app.workspaces.get(config.id).state]).toEqual([[], undefined, "running"]);
});

test("one whose agent was about to be started gets its task; one that may have worked since goes on with that", async () => {
  left({ bringingUp: true, bootedAt: 1, agentStart: { at: 7, fresh: true } }, "running");
  await reconcile();
  await until(() => !!stored().launchedAt);
  expect(opened()).toEqual(["task"]);

  // Mindhead was away, the agent worked, and then the machine was restarted.
  calls = [];
  conversation = true;
  left({ bringingUp: true, bootedAt: 1, launchedAt: undefined, agentStart: { at: 7, fresh: true } }, "down");
  await reconcile();
  await until(() => !!stored().launchedAt);
  expect(opened()).toEqual(["continue"]);
});

test("a start that waited in line behind a removal doesn't look like one that was interrupted", async () => {
  const reached = Promise.withResolvers<void>();
  hangs = () => { reached.resolve(); return Promise.withResolvers<void>().promise; };
  left({ bringingUp: false });
  const ups = [app.workspaces.start(config.id), app.workspaces.start(config.id)].map((up) => up.catch(() => {}));
  await reached.promise;
  engine.remove = async () => { throw new Error("no answer"); };
  await expect(app.workspaces.remove(config.id, { by: "person" })).rejects.toThrow("no answer");
  await Promise.all(ups);
  expect(stored().bringingUp).toBe(false);
});

test("a checkout that was cut off is done again from the start, and one that is whole is left as it is", async () => {
  const [mirror, dir] = [tempDir("mirror-"), tempDir("workspace-")];
  const git = async (cwd: string, ...args: string[]) => (await run(["git", "-c", "user.name=a", "-c", "user.email=a@b", "-C", cwd, ...args])).stdout.trim();
  await git(mirror, "init", "-q", "-b", "main");
  writeFileSync(join(mirror, "a.txt"), "whole\n");
  await git(mirror, "add", ".");
  await git(mirror, "commit", "-qm", "one");
  // The helper borrows a bare mirror's objects.
  await git(mirror, "clone", "-q", "--bare", ".", "bare");
  const p = { branch: "mindhead/api", base: await git(mirror, "rev-parse", "HEAD"), origin: "https://example.com/shop.git" };
  const bare = join(mirror, "bare");
  await expect(init({ ...p, base: "0".repeat(40) }, dir, bare)).rejects.toThrow();
  // What a git that was killed leaves behind.
  writeFileSync(join(dir, ".git/index.lock"), "");
  writeFileSync(join(dir, "a.txt"), "ha");
  await init(p, dir, bare);
  expect([readFileSync(join(dir, "a.txt"), "utf8"), await git(dir, "status", "--porcelain"), await git(dir, "rev-parse", "HEAD")]).toEqual(["whole\n", "", p.base]);
  writeFileSync(join(dir, "a.txt"), "work\n");
  await init(p, dir, bare);
  expect(readFileSync(join(dir, "a.txt"), "utf8")).toBe("work\n");
});

// ── An agent that ended before its first turn ────────────────────────────

/** Launched, and its harness has ended. */
async function ended(agentStart: WorkspaceConfig["agentStart"]): Promise<void> {
  open = [terminal("agent", { running: false, exitCode: 1 })];
  left({ launchedAt: 7, bootedAt: 1, agentStart }, "running");
  await reconcile();
  await until(() => app.workspaces.get(config.id).state === "running");
  live().agent = { state: "exited", since: 8 };
  open = [];
}

test("spoken to, it gets its task when it has no conversation, and then the message", async () => {
  await ended({ at: 7, fresh: true });
  expect(await app.queue.say(config.id, "and use cents")).toBe("later");
  // Nor is the next one typed into a process that is about to end.
  expect(await app.queue.say(config.id, "and a test")).toBe("later");
  idle();
  expect(app.workspaces.listens(config.id)).toBe(false);
  await deliver();
  expect(said()).toEqual([]);
  await until(() => opened().length === 2);
  expect(opened()).toEqual(["continue", "task"]);
  await until(() => !app.workspaces.comingUp(config.id));
  idle();
  await deliver();
  expect(said()).toEqual(["and use cents"]);
  expect(app.queue.view(config.id).items.map((m) => m.text)).toEqual(["and a test"]);
});

test("with a conversation it goes on with that, and gets the message without the task", async () => {
  conversation = true;
  await ended({ at: 7, fresh: true });
  app.workspaces.resumeMs = 50;
  expect(await app.queue.say(config.id, "go on")).toBe("later");
  // Still running after that time, it has something to go on with. It is looked at whenever something changes.
  await until(() => { app.changed(); return !app.workspaces.comingUp(config.id); });
  idle();
  await deliver();
  expect([opened(), said()]).toEqual([["continue"], ["go on"]]);
});

test("after a restart it gets its task too, but not one that has had a turn", async () => {
  await ended({ at: 7, fresh: true });
  await app.workspaces.start(config.id);
  await until(() => opened().length === 2);
  expect(opened()).toEqual(["continue", "task"]);

  calls = [];
  await ended({ at: 7, fresh: false });
  await app.workspaces.start(config.id);
  await until(() => opened().length === 2);
  expect(opened()).toEqual(["continue", "empty"]);
});

test("one that turns out to be signed out when it is started again still gets its task after the sign-in", async () => {
  await ended({ at: 7, fresh: true });
  conversation = true;
  await app.workspaces.start(config.id);
  live().agent = { state: "idle", since: Date.now(), signedOut: true };
  conversation = false;
  await app.workspaces.relaunch(config.id);
  await until(() => opened().length === 3);
  // It may have a conversation, so that is tried first.
  expect(opened()).toEqual(["continue", "continue", "task"]);
});

// ── Commands that hang ───────────────────────────────────────────────────

test("every engine command of a bring-up and a removal has a limit", async () => {
  left({ nested: true, egress: { mode: "allowlist", allow: [] }, image: "own" });
  const link = ws().connect;
  ws().connect = (w: WorkspaceConfig, e: Engine) => { const l = link.call(ws(), w, e); const call = l.call; l.call = async (m: string, p: any) => (m === "engine.wait" ? true : call(m, p)); return l; };
  delete (app.versions as any).image;
  engine.build = async () => {};
  await app.workspaces.start(config.id);
  expect(commands.map((c) => c.args.slice(0, 2).join(" "))).toContain("network connect");
  // The one that asks whether there is code to lose.
  live().state = "error";
  ws().collect = async () => { throw new Error("no answer"); };
  await expect(app.workspaces.remove(config.id, { by: "person" })).rejects.toThrow("so it stays");
  expect(commands.map((c) => c.args.slice(0, 2).join(" "))).toContain("volume inspect");
  await app.workspaces.remove(config.id, { by: "person", force: true });
  expect(commands.filter((c) => !c.opts.timeoutMs).map((c) => c.args.join(" "))).toEqual([]);
});

test("an engine that doesn't answer isn't taken for one without code to lose", async () => {
  left({ launchedAt: 7 }, "running");
  live().state = "error";
  const exec = engine.transport.exec;
  engine.transport.exec = async (command, opts) => (command.includes("volume") ? { code: 124, stdout: "", stderr: "timed out after 30s" } : exec(command, opts));
  await expect(app.workspaces.remove(config.id, { by: "person" })).rejects.toThrow("so it stays");
  expect(stored()).toBeDefined();
});
