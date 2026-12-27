/**
 * What is typed when the agent's terminal is closed right then, and which agent
 * may start when (#110). The controller, the protocol, the supervisor and the
 * terminal are the real ones, as in delivery.test.ts, where the helpers are from.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { Deliveries } from "../../src/guest/deliveries.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { Terminal } from "../../src/guest/terminals.ts";
import { Peer } from "../../src/shared/protocol.ts";
import type { ProjectConfig, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "crush", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const config: WorkspaceConfig = { id: "w11111", name: "api", projectId: project.id, hostId: "local", harness: "crush", branch: "mindhead/api", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, prompt: "Build the API" };

// How long a terminal has to be quiet at a start isn't what this is about.
const { settled } = Terminal.prototype;
beforeAll(() => { Terminal.prototype.settled = function () { return settled.call(this, 80, 5000, 80); }; });
afterAll(() => { Terminal.prototype.settled = settled; });

let app: ControllerType;
/** The supervisor that runs in the workspace now. */
let guest: any;
/** What was written into the agents' terminals, over all restarts. */
let writes: string[];
/** How each agent was started: "continue", or "new". */
let starts: string[];
let started: number;
let home: string;
/** What each new supervisor's checkpoints wait for. */
let checkpoint: () => Promise<void>;
/** The agent shows a prompt as soon as it starts. */
let prompts: boolean;
let cut: () => void;
/** What the harness does. By default it shows what it gets. */
let script: string;
/** What the terminal does with a write of Mindhead's, before it is written. */
let onWrite: (data: string, t: Terminal) => void;
/** Agents whose process was still there when another one was started. */
let overlaps: number;
/** How often the supervisor told that the task was typed. */
let tolds: string[];

const ws = () => app.workspaces as any;
const live = () => ws().live.get(config.id);
const stored = () => app.store.workspaces.get(config.id)!;
const items = () => app.queue.view(config.id).items.map((m) => m.text);
const flush = () => (app.queue as any).deliver(config.id) as Promise<void>;
const until = async (what: string, ok: () => boolean | Promise<boolean>) => {
  for (const end = Date.now() + 4000; !(await ok()); await Bun.sleep(5)) if (Date.now() > end) throw new Error(`never: ${what}; written: ${writes.join(" ")}`);
};
const slow = () => { const gate = Promise.withResolvers<void>(); const reached = Promise.withResolvers<void>(); checkpoint = () => { reached.resolve(); return gate.promise; }; return { reached: reached.promise, over: () => { checkpoint = async () => {}; gate.resolve(); } }; };
/** Its harness has nothing to do, for long enough. */
const idle = () => {
  guest.status.blocked = false;
  guest.status.set("idle");
  guest.status.since = Date.now() - 10_000;
  live().agent = { state: "idle", since: Date.now() - 10_000 };
};
const typedOnce = (text: string) => [JSON.stringify(text), '"\\r"'];

/** A link to the supervisor that runs now. */
function link(events: any) {
  const s = guest;
  const from: any = { controller: true, attached: new Map(), tunnels: new Map(), socket: { destroyed: false } };
  let open = true;
  const here = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && there.feed(copy)); }, { onEvent: (event, data) => { if (event === "told") { tolds.push(data.task); events?.told(data.task); } if (event === "terminals") events?.terminals(data); if (event === "agent") live().agent = data; } });
  const there = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && here.feed(copy)); }, { onRequest: (method, p) => s.request(from, method, p) });
  from.peer = there;
  s.connections.add(from);
  cut = () => { open = false; from.socket.destroyed = true; s.connections.delete(from); there.close(); here.close(); };
  const mine = { hello: undefined as any, close: () => cut(), waitUp: async () => {}, retry() {}, call: (method: string, p: any, ms?: number) => {
    if (method === "term.open" && p.kind === "agent") starts.push(p.argv.includes("--continue") ? "continue" : "new");
    return here.call(method, p, ms);
  } };
  return mine;
}

/** The container starts, with the home it had. */
function boot(): void {
  started++;
  guest = new Supervisor({ id: config.id, name: config.name, seed: {} });
  guest.deliveries.open(join(home, "typed.json"));
  guest.checkpoint = () => checkpoint();
  const { open } = guest;
  const pids: number[] = [];
  guest.open = function (p: any) {
    const before = pids.filter((pid) => existsSync(`/proc/${pid}`)).length;
    const info = open.call(this, { ...p, cwd: "/", argv: ["bash", "-c", script] });
    overlaps += before;
    const t: Terminal = this.terminals.get(p.id);
    pids.push(t.pid);
    const write = t.write.bind(t);
    t.write = (data) => { onWrite(String(data), t); write(data); writes.push(JSON.stringify(String(data))); };
    if (prompts) this.status.program(t, { state: "blocked", message: "Trust this folder?" });
    return info;
  };
}
/** It ends as a container does: at once, and nothing is said any more. */
function kill(): void {
  if (!guest) return;
  cut?.();
  for (const t of guest.terminals.values()) { t.write = () => {}; t.close(); }
}

function begin(): void {
  app = new Controller();
  app.changed = () => {};
  const engine = new Proxy({ facts: { nesting: { ok: true } } }, { get: (t: any, name) => (name === "then" ? undefined : t[name] ?? (async () => (name === "networkSubnet" ? "10.0.0.0" : { code: 0, stdout: "" }))) });
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => ({ tag: "image" }) as any;
  app.logins.give = async () => {};
  app.logins.tidy = (async () => {}) as any;
  app.skills.give = (async () => {}) as any;
  ws().syncRepo = async () => "repo";
  ws().audit = async () => ({ ok: true });
  ws().resumeMs = 0;
  // The controller's own handlers, on a link to the supervisor above.
  const connect = ws().connect;
  ws().connect = function (this: any, w: WorkspaceConfig) {
    const real = connect.call(this, w, { execArgv: () => ["true"] });
    real.close();
    kill();
    boot();
    const mine = link(real.events);
    mine.hello = { ready: true, started, terminals: [], ports: [], agent: { state: "none", since: 1 }, toldTask: guest.deliveries.task };
    live().link = mine;
    real.events.up(mine.hello);
    return mine;
  };
}

beforeEach(() => {
  [writes, starts, tolds, started, overlaps, prompts, script, onWrite, home, guest] = [[], [], [], 0, 0, false, "stty raw -echo; echo ready; cat", () => {}, tempDir("home-"), undefined];
  checkpoint = async () => {};
  begin();
  app.store.projects.put(project);
  app.store.workspaces.put(config);
  ws().live.set(config.id, { state: "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
});
afterEach(() => {
  kill();
  for (const c of [app.store.queued, app.store.said, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

/** Up, with its task heard, idle, and nothing written yet that counts. */
async function up(): Promise<void> {
  await app.workspaces.start(config.id);
  await until("its task", () => stored().agentStart?.task?.typed === true && writes.length === 2 && !guest.untold);
  writes.length = 0;
  // Its launch is a while ago.
  app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
  idle();
}

/** Hung up on, it goes on, until it is killed two seconds later. */
const STUBBORN = "trap '' HUP; stty raw -echo; echo ready; exec sleep 15";
const agent = (): Terminal => guest.agent();
const close = () => live().link.call("term.close", { id: agent().id });
const written = () => JSON.parse(readFileSync(join(home, "typed.json"), "utf8"));
/** Its conversation has begun, so that it is gone on with. */
const talked = () => app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, fresh: false } });
const resume = async () => { talked(); await app.workspaces.launch(config.id, { resume: true }); };
/** The write of the next Enter fails, though nothing told of that before. */
const failsOnce = () => { onWrite = (data) => { if (data === "\r") { onWrite = () => {}; throw new Error("Terminal is closed"); } }; };

describe("an id stands for an Enter that was written", () => {
  test("the terminal is closed between a queued message and its Enter: it stays in the queue, and goes to the next agent once", async () => {
    script = STUBBORN;
    await up();
    app.queue.add(config.id, "close-me");
    const job = flush();
    await until("the text", () => writes.length === 1);
    await close();
    await job;
    expect([items(), writes, guest.deliveries.typed.size]).toEqual([["close-me"], ['"close-me"'], 0]);
    writes.length = 0;
    await resume();
    (app.queue as any).turns.clear();
    idle();
    await flush();
    expect([items(), writes]).toEqual([[], typedOnce("close-me")]);
  });

  test("the write of the Enter fails: the id is taken back, also in the file", async () => {
    await up();
    for (const method of ["agent.tell", "term.type"]) {
      idle();
      writes.length = 0;
      failsOnce();
      const send = () => live().link.call(method, { id: agent().id, terminal: agent().id, text: `by ${method}`, delivery: method, careful: true });
      if (method === "agent.tell") expect(await send()).toEqual({ taken: false });
      else await expect(send()).rejects.toThrow("has ended");
      expect(written().typed.map(([id]: [string]) => id)).not.toContain(method);
      idle();
      // The text stands there already, so only the Enter is missing.
      await until("it is on the screen", async () => (await agent().visible()).includes(`by ${method}`));
      const again = await send();
      expect(again?.ago).toBeUndefined();
      if (method === "agent.tell") expect(again).toEqual({ taken: true });
      expect(writes).toEqual(typedOnce(`by ${method}`));
      expect(written().typed.map(([id]: [string]) => id)).toContain(method);
    }
  });

  test("the ones that are remembered besides stay when one is taken back", async () => {
    const file = join(tempDir("typed-"), "typed.json");
    const one = new Deliveries();
    one.open(file);
    await one.once("a", async (sending) => { sending(); });
    await one.once("b", async (sending, failed) => { sending(); failed(); });
    const two = new Deliveries();
    two.open(file);
    expect(await two.once("a", async () => "typed")).toEqual({ ago: expect.any(Number) });
    expect(await two.once("b", async () => "typed")).toBe("typed");
  });

  test("a try that failed leaves what was kept as it was, also when there is no room for more", async () => {
    const file = join(tempDir("typed-"), "typed.json");
    const d = new Deliveries() as any;
    d.open(file);
    for (let i = 0; i < 500; i++) d.typed.set(String(i), i);
    const before = [...d.typed];
    await d.once("fail", async (sending: () => boolean, failed: () => void) => { sending(); failed(); });
    expect([...d.typed]).toEqual(before);
    expect(JSON.parse(readFileSync(file, "utf8")).typed).toEqual(before);
    expect(await d.once("0", async () => "typed again")).toEqual({ ago: expect.any(Number) });
    // Nor is anything forgotten for one that couldn't be written down.
    const { save } = d;
    expect(await d.once("full", async (sending: () => boolean) => { d.save = () => false; sending(); d.save = save; }, { careful: true })).toEqual({ unnoted: true });
    expect([...d.typed]).toEqual(before);
  });

  test("closed between the first task and its Enter: it isn't taken for typed, and the next agent hears it", async () => {
    script = STUBBORN;
    onWrite = (data, t) => { if (data !== "\r") setTimeout(() => void live().link.call("term.close", { id: t.id }), 0); };
    await app.workspaces.start(config.id);
    await until("it is closed", () => writes.length === 1 && !guest.untold);
    expect([writes, tolds, guest.deliveries.task, stored().agentStart?.task?.typed]).toEqual([['"Build the API"'], [], "", false]);
    onWrite = () => {};
    writes.length = 0;
    await app.workspaces.launch(config.id, { prompt: stored().prompt });
    await until("the task", () => stored().agentStart?.task?.typed === true);
    expect([writes, tolds]).toEqual([typedOnce("Build the API"), [agent().id]]);
  });

  test("the write of the first task's Enter fails: it isn't told as typed, and Enter is pressed again", async () => {
    let task: string | undefined;
    onWrite = (data) => { if (data === "\r") { onWrite = () => {}; setTimeout(() => { task = written().task; }, 0); throw new Error("Terminal is closed"); } };
    await app.workspaces.start(config.id);
    await until("the task", () => stored().agentStart?.task?.typed === true && !guest.untold);
    expect(task).toBe("");
    expect([writes, tolds, written().task]).toEqual([typedOnce("Build the API"), [agent().id], agent().id]);
  });
});

describe("one agent at a time", () => {
  test("another one starts only once the process before it is gone, and a send that was under way ends as not delivered", async () => {
    script = STUBBORN;
    await up();
    talked();
    const { reached, over } = slow();
    const job = app.queue.say(config.id, "gone").catch(String);
    await reached;
    const last = agent();
    await close();
    expect([last.running, guest.agent()]).toEqual([false, undefined]);
    // The new one is at a prompt: the send to the old one isn't refused because of that.
    prompts = true;
    checkpoint = async () => {};
    await app.workspaces.launch(config.id, { resume: true });
    expect([overlaps, starts.length, agent() !== last, existsSync(`/proc/${last.pid}`)]).toEqual([0, 2, true, false]);
    over();
    expect(await job).toBe("Error: the program in that terminal has ended");
    expect([writes, items(), guest.deliveries.typed.size]).toEqual([[], [], 0]);
    // What the old one's end says isn't taken for the new one's.
    await Bun.sleep(150);
    expect(guest.status.state).toBe("waiting");
  });

  test("two that are asked for while the last one ends are one", async () => {
    script = STUBBORN;
    await up();
    await close();
    const opened = await Promise.allSettled(["agent-1", "agent-2"].map((id) => live().link.call("term.open", { id, kind: "agent", title: "x", argv: [], status: "generic" })));
    expect(opened.map((o) => o.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect([overlaps, guest.alive.size]).toEqual([0, 1]);
  });
});

test("a first task with nothing in it to type counts as typed, once, and what comes after it goes in", async () => {
  app.store.workspaces.put({ ...config, prompt: "\u200b" });
  await app.workspaces.start(config.id);
  await until("its task", () => stored().agentStart?.task?.typed === true && !guest.untold);
  expect([writes, tolds, written().task]).toEqual([[], [agent().id], agent().id]);
  app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
  idle();
  expect(await app.queue.say(config.id, "next")).toBe("sent");
  expect(writes).toEqual(typedOnce("next"));
});

test("only the harness that runs here starts a turn with its hook", async () => {
  for (const status of ["codex", "generic", "claude"]) {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} }) as any;
    const kept: unknown[] = [];
    const ran: unknown[] = [];
    s.checkpoint = async (...args: unknown[]) => { kept.push(args); };
    s.tests.observe = (source: string) => { ran.push(source); };
    s.request({}, "term.open", { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: ["sleep", "15"], status });
    await until("it runs", () => !!s.agent());
    try {
      await s.request({}, "hook", { source: "claude", data: { hook_event_name: "UserPromptSubmit", prompt: "foreign" } });
      expect([kept, s.turn, s.prompt]).toEqual(status === "claude" ? [[["before", "foreign"]], true, "foreign"] : [[], false, undefined]);
      // Tests are about the code, whoever ran them.
      expect(ran).toEqual(["claude"]);
    } finally { await s.request({}, "term.close", { id: "agent-1" }); }
  }
});

test("a late hook of a harness that has ended, or whose terminal is closed, starts no turn", async () => {
  for (const how of ["ended", "closed"]) {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} }) as any;
    const kept: unknown[] = [];
    s.checkpoint = async (...args: unknown[]) => { kept.push(args); };
    await s.request({}, "term.open", { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: how === "ended" ? ["true"] : ["bash", "-c", "trap '' HUP; echo ready; exec sleep 15"], status: "claude" });
    const agent: Terminal = s.agent();
    if (how === "ended") await agent.gone;
    else {
      await until("it runs", () => agent.lastOutput > 0);
      await s.request({}, "term.close", { id: "agent-1" });
    }
    await s.request({}, "hook", { source: "claude", data: { hook_event_name: "UserPromptSubmit", prompt: "late" } });
    expect([how, kept, s.turn, s.prompt, s.status.state]).toEqual([how, [], false, undefined, how === "ended" ? "exited" : "starting"]);
    await agent.gone;
  }
});
