/**
 * What is typed into an agent goes in once, and isn't lost: over an answer that
 * comes too late, a link that breaks and a workspace that is restarted (#77).
 * The controller, the protocol, the supervisor and the terminal are the real
 * ones. Only the container is not, nor the checkpoint, which takes as long as a
 * test wants.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { Deliveries } from "../../src/guest/deliveries.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { standing, Terminal } from "../../src/guest/terminals.ts";
import { HalfTyped } from "../../src/shared/prompt.ts";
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
/** A harness that is told to go on with its conversation gives up. */
let forgets: boolean;
/** A supervisor from before this doesn't know of deliveries, nor tell of the task. */
let old: boolean;
let cut: () => void;
/** Nothing comes back from the workspace any more, though it gets everything. */
let deaf: boolean;

const ws = () => app.workspaces as any;
const live = () => ws().live.get(config.id);
const stored = () => app.store.workspaces.get(config.id)!;
const items = () => app.queue.view(config.id).items.map((m) => m.text);
const flush = () => (app.queue as any).deliver(config.id) as Promise<void>;
const news = () => (app.messenger as any).deliver(config.id) as Promise<void>;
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
  const here = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && there.feed(copy)); }, { onEvent: (event, data) => { if (event === "told") events?.told(data.task); if (event === "terminals") events?.terminals(data); if (event === "agent") live().agent = data; } });
  const there = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && !deaf && here.feed(copy)); }, { onRequest: (method, p) => s.request(from, method, p) });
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
  if (!old) guest.deliveries.open(join(home, "typed.json"));
  guest.checkpoint = () => checkpoint();
  const { open, request } = guest;
  if (old) guest.request = (from: unknown, method: string, p: any) => request.call(guest, from, method, { ...p, delivery: undefined });
  // The harness is a program that shows what it gets.
  guest.open = function (p: any) {
    const info = open.call(this, { ...p, cwd: "/", argv: ["bash", "-c", forgets && p.argv.includes("--continue") ? "exit 1" : "stty raw -echo; echo ready; cat"] });
    const t: Terminal = this.terminals.get(p.id);
    const write = t.write.bind(t);
    t.write = (data) => { writes.push(JSON.stringify(String(data))); write(data); };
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
/** The link broke, and is there again. */
function reconnect(): void {
  live().link = Object.assign(link(undefined), { hello: live().link.hello });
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
    mine.hello = { ready: true, started, terminals: [], ports: [], agent: { state: "none", since: 1 }, ...(old ? {} : { toldTask: guest.deliveries.task }) };
    live().link = mine;
    real.events.up(mine.hello);
    return mine;
  };
}

beforeEach(() => {
  [writes, starts, started, prompts, forgets, old, deaf, home, guest] = [[], [], 0, false, false, false, false, tempDir("home-"), undefined];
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

describe("a message goes in once, and isn't lost", () => {
  test("a checkpoint takes longer than the queue waits: it is typed once, and then it is out of the queue", async () => {
    await up();
    app.workspaces.tellMs = 40;
    app.queue.add(config.id, "add a test");
    const { reached, over } = slow();
    const first = flush();
    await reached;
    await first;
    // No answer in time: it is kept, and tried again while the first try is still under way.
    expect([items(), writes]).toEqual([["add a test"], []]);
    await flush();
    expect(items()).toEqual(["add a test"]);
    app.workspaces.tellMs = 5000;
    const again = flush();
    over();
    await again;
    expect(items()).toEqual([]);
    await Bun.sleep(300);
    expect(writes).toEqual(typedOnce("add a test"));
  });

  test("checkpoints that always take longer than is waited don't keep it out for good", async () => {
    await up();
    app.workspaces.tellMs = 30;
    checkpoint = () => Bun.sleep(150);
    app.queue.add(config.id, "add a test");
    await until("it is delivered", async () => { idle(); await flush(); return !items().length; });
    expect(writes).toEqual(typedOnce("add a test"));
  });

  test("the link breaks while it is on its way, or after it went in: the next link finds out", async () => {
    for (const when of ["before", "after"]) {
      if (when === "before") await up();
      writes.length = 0;
      (app.queue as any).turns.clear();
      idle();
      app.queue.add(config.id, `${when} it`);
      if (when === "before") {
        const { reached, over } = slow();
        const first = flush();
        await reached;
        cut();
        await first;
        over();
      } else {
        deaf = true;
        const first = flush();
        await until("it is typed", () => writes.length === 2);
        cut();
        await first;
        deaf = false;
      }
      expect(items()).toEqual([`${when} it`]);
      reconnect();
      idle();
      await flush();
      expect(items()).toEqual([]);
      await Bun.sleep(300);
      expect(writes).toEqual(typedOnce(`${when} it`));
    }
  });

  test("sent at once and no answer in time: it waits in the queue as itself, and is typed once", async () => {
    await up();
    for (const way of ["a new one", "one that was lined up"]) {
      writes.length = 0;
      (app.queue as any).turns.clear();
      idle();
      app.workspaces.typeMs = 40;
      const item = way === "a new one" ? undefined : app.queue.add(config.id, way);
      const { over } = slow();
      expect(await app.queue.send({ workspaceId: config.id, ...(item ? { id: item.id } : { text: way }) })).toBe("unsure");
      expect([items(), writes]).toEqual([[way], []]);
      if (item) expect(app.queue.view(config.id)).toMatchObject({ items: [{ id: item.id }] });
      expect(app.queue.view(config.id).gone).toBeUndefined();
      // Sent once more by hand, too.
      expect(await app.queue.send({ workspaceId: config.id, id: app.queue.view(config.id).items[0]!.id })).toBe("unsure");
      expect(items()).toEqual([way]);
      over();
      await until("it is typed", () => writes.length === 2);
      idle();
      await flush();
      expect(items()).toEqual([]);
      await Bun.sleep(300);
      expect(writes).toEqual(typedOnce(way));
    }
  });

  test("it is refused while it can't be reached at all, since nothing can have been typed then", async () => {
    await up();
    live().link = { close() {}, call: async () => { throw new Error("the workspace can't be reached right now"); } };
    await expect(app.queue.send({ workspaceId: config.id, text: "x" })).rejects.toThrow("can't be reached");
    expect(items()).toEqual([]);
  });

  test("Mindhead's news goes in once, and what came since goes in after it", async () => {
    await up();
    app.workspaces.tellMs = 40;
    app.messenger.tell(config.id, "cart has reported");
    const { over } = slow();
    await news();
    app.messenger.tell(config.id, "search has reported");
    over();
    await until("it is typed", () => writes.length === 2);
    app.workspaces.tellMs = 5000;
    idle();
    await news();
    expect(app.store.messages.all().map((m) => m.text)).toEqual(["search has reported"]);
    (app.messenger as any).resting.clear();
    (app.queue as any).turns.clear();
    idle();
    await news();
    expect(app.store.messages.all()).toEqual([]);
    expect(writes).toHaveLength(4);
    expect(writes.join().split("cart has reported")).toHaveLength(2);
    expect(writes.join().split("search has reported")).toHaveLength(2);
  });

  test("the turn it started counts from when it went in, not from when that became known", async () => {
    await up();
    app.queue.add(config.id, "one");
    app.queue.add(config.id, "two");
    deaf = true;
    const first = flush();
    await until("it is typed", () => writes.length === 2);
    cut();
    await first;
    deaf = false;
    reconnect();
    await Bun.sleep(60);
    // It has worked on it and is idle again since.
    idle();
    await flush();
    const { sentAt } = (app.queue as any).turns.get(config.id);
    expect(Date.now() - sentAt).toBeGreaterThan(50);
    expect(items()).toEqual(["two"]);
  });

  test("another text is another message, and so is the same text said twice", async () => {
    await up();
    deaf = true;
    app.workspaces.tellMs = 400;
    const item = app.queue.add(config.id, "use euros");
    await flush();
    deaf = false;
    app.queue.update(item.id, "use cents");
    app.workspaces.tellMs = 5000;
    app.queue.add(config.id, "use cents");
    for (let i = 0; i < 2; i++) {
      idle();
      (app.queue as any).turns.clear();
      await flush();
    }
    expect(items()).toEqual([]);
    expect(writes).toEqual([...typedOnce("use euros"), ...typedOnce("use cents"), ...typedOnce("use cents")]);
  });
});

/** The agent's harness ends by itself. */
const ends = async () => {
  const { id } = [...guest.terminals.values()].at(-1);
  await live().link.call("term.close", { id });
  await until("it is gone", () => !live().terminals.length);
};
/** Its conversation has begun, so that it is gone on with. */
const talked = () => app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, fresh: false } });
const lead = () => app.store.workspaces.put({ ...stored(), role: "orchestrator" });

test("force is for the prompt that was there: an agent that is started for the text isn't answered with it", async () => {
  for (const way of ["a text", "one that was lined up", "a goal"]) {
    if (way === "a text") { await up(); lead(); }
    else for (const m of app.store.queued.all()) app.store.queued.delete(m.id);
    if (live().terminals.length) await ends();
    writes.length = 0;
    talked();
    prompts = true;
    if (way === "a goal") expect(await app.orchestrators.begin(project.id, way, { force: true })).toMatchObject({ id: config.id, how: "later" });
    else {
      const item = way === "a text" ? undefined : app.queue.add(config.id, way);
      expect(await app.queue.send({ workspaceId: config.id, ...(item ? { id: item.id } : { text: way }), force: true })).toBe("later");
    }
    expect([items(), writes]).toEqual([[way], []]);
    prompts = false;
  }
  // Once the prompt is over it goes in.
  idle();
  await flush();
  expect([items(), writes]).toEqual([[], typedOnce("a goal")]);
});

describe("goals that are given at the same time", () => {
  test("each goes in, in order, with its own force, and one that is given twice goes in once", async () => {
    await up();
    lead();
    const { reached, over } = slow();
    const all = ["first", "second", "first"].map((goal) => app.orchestrators.begin(project.id, goal));
    await reached;
    over();
    expect((await Promise.all(all)).map((w) => w.how)).toEqual(["sent", "sent", "sent"]);
    expect(writes).toEqual([...typedOnce("first"), ...typedOnce("second")]);
    writes.length = 0;
    guest.status.program([...guest.terminals.values()][0], { state: "blocked", message: "Allow this?" });
    const [no, yes, same] = await Promise.allSettled([app.orchestrators.begin(project.id, "one"), app.orchestrators.begin(project.id, "two", { force: true }), app.orchestrators.begin(project.id, "one", { force: true })]);
    expect([no!.status, yes!.status, same!.status]).toEqual(["rejected", "fulfilled", "fulfilled"]);
    expect(writes).toEqual([...typedOnce("two"), ...typedOnce("one")]);
  });

  test("one that is stopped is started once, and gets both", async () => {
    await up();
    lead();
    talked();
    kill();
    live().state = "stopped";
    const all = await Promise.all(["first", "second"].map((goal) => app.orchestrators.begin(project.id, goal)));
    expect(all.map((w) => w.how)).toEqual(["later", "later"]);
    // Kept from the start, so that nothing is lost if it doesn't come up.
    expect(items()).toEqual(["first", "second"]);
    await until("the first", () => writes.length === 2);
    await until("the second", async () => { (app.queue as any).turns.clear(); idle(); await flush(); return !items().length; });
    expect(starts).toEqual(["new", "continue"]);
    expect(writes).toEqual([...typedOnce("first"), ...typedOnce("second")]);
  });

  test("a goal without an answer in time says so", async () => {
    await up();
    lead();
    app.workspaces.typeMs = 40;
    const { over } = slow();
    expect(await app.orchestrators.begin(project.id, "first")).toMatchObject({ id: config.id, how: "unsure" });
    expect(items()).toEqual(["first"]);
    over();
  });
});

describe("sent now, a message that was lined up", () => {
  test("is still there while it is on its way, and nobody else can take it", async () => {
    await up();
    app.queue.add(config.id, "one");
    const two = app.queue.add(config.id, "two");
    const { reached, over } = slow();
    const sent = app.queue.send({ workspaceId: config.id, id: two.id });
    await reached;
    expect([items(), writes]).toEqual([["one", "two"], []]);
    expect(app.queue.view(config.id).ready).toBe(false);
    expect(() => app.queue.update(two.id, "other")).toThrow("going out right now");
    await expect(app.queue.send({ workspaceId: config.id, id: two.id })).rejects.toThrow("going out right now");
    expect(app.queue.delete(two.id).items).toEqual([]);
    await flush();
    over();
    expect(await sent).toBe("sent");
    expect([items(), writes]).toEqual([["one"], typedOnce("two")]);
  });

  test("goes in once if Mindhead ends meanwhile, whether or not it was typed, also in a queue that is paused", async () => {
    await up();
    for (const typed of [false, true]) {
      writes.length = 0;
      app.queue.add(config.id, "one");
      const two = app.queue.add(config.id, "two");
      app.queue.pause(config.id, true);
      const { reached, over } = slow();
      if (typed) { over(); deaf = true; }
      void app.queue.send({ workspaceId: config.id, id: two.id }).catch(() => {});
      if (typed) await until("it is typed", () => writes.length === 2); else await reached;
      // What the next Mindhead finds in the store. The workspace starts over with it.
      const left = app.store.queued.all();
      const { live: was } = ws();
      cut();
      await Bun.sleep(5);
      for (const m of app.store.queued.all()) app.store.queued.delete(m.id);
      for (const m of left) app.store.queued.put(m);
      kill();
      over();
      deaf = false;
      app.store.close();
      begin();
      ws().live = was;
      live().state = "stopped";
      app.queue.start();
      app.queue.stop();
      expect(items()).toEqual(["two", "one"]);
      talked();
      await app.workspaces.start(config.id);
      await until("it is settled", async () => { idle(); await flush(); return items().length === 1; });
      await Bun.sleep(200);
      expect([items(), writes]).toEqual([["one"], typedOnce("two")]);
      app.queue.clear(config.id);
      app.queue.pause(config.id, false);
      (app.queue as any).turns.clear();
      app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
    }
  });
});

describe("a workspace that can't write down what was typed", () => {
  /** A file is in the way of the folder. */
  const full = () => { const file = join(home, "full"); writeFileSync(file, ""); guest.deliveries.open(join(file, "typed.json")); };
  const again = async () => { kill(); live().state = "stopped"; talked(); await app.workspaces.start(config.id); full(); idle(); };

  test("a prompt that refused the typing leaves no doubt", async () => {
    await up();
    const item = app.queue.add(config.id, "never typed");
    // Only the supervisor has seen the prompt so far.
    guest.status.program(guest.agent(), { state: "blocked", message: "Allow this?" });
    live().agent = { state: "idle", since: 1 };
    const save = guest.deliveries.save;
    guest.deliveries.save = () => false;
    expect(await app.queue.send({ workspaceId: config.id, id: item.id, force: "agent-gone" })).toBe("later");
    expect(writes).toEqual([]);
    guest.deliveries.save = save;
    idle();
    await flush();
    expect([writes, items()]).toEqual([typedOnce("never typed"), []]);
  });

  test("still gets what is said, and an answer in time settles it", async () => {
    await up();
    full();
    expect(await app.queue.send({ workspaceId: config.id, text: "one" })).toBe("sent");
    app.queue.add(config.id, "two");
    (app.queue as any).turns.clear();
    idle();
    await flush();
    app.messenger.tell(config.id, "three");
    (app.queue as any).turns.clear();
    idle();
    await news();
    expect([items(), app.store.messages.all()]).toEqual([[], []]);
    expect(writes).toHaveLength(6);
  });

  test("without an answer it isn't sent again by itself: it stays in the queue as what may not have arrived", async () => {
    await up();
    for (const way of ["at once", "lined up and at once", "from the queue", "news"]) {
      writes.length = 0;
      full();
      (app.queue as any).turns.clear();
      (app.messenger as any).resting.clear();
      idle();
      // The refusal to go on blindly comes back, and then the answer is lost.
      const { reached, over } = slow();
      const item = way === "lined up and at once" || way === "from the queue" ? app.queue.add(config.id, way) : undefined;
      if (way === "news") app.messenger.tell(config.id, way);
      const said = way === "news" ? news() : way === "from the queue" ? flush() : app.queue.send({ workspaceId: config.id, ...(item ? { id: item.id } : { text: way }) });
      await reached;
      deaf = true;
      over();
      await until("it is typed", () => writes.length === 2);
      cut();
      const how = await said;
      deaf = false;
      if (item?.id !== undefined || way === "at once") expect(how as unknown).toBe(way === "from the queue" ? undefined : "maybe");
      expect(app.store.messages.all()).toEqual([]);
      expect(app.queue.view(config.id).items.map((m) => [m.text.includes(way), m.maybe])).toEqual([[true, true]]);
      await again();
      for (let i = 0; i < 3; i++) { idle(); await flush(); await news(); }
      await Bun.sleep(100);
      expect(writes).toHaveLength(2);
      // It holds up nothing else, and goes in again if a person says so.
      app.queue.add(config.id, "next");
      idle();
      await flush();
      expect([items().length, writes.length]).toEqual([1, 4]);
      app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
      expect(await app.queue.send({ workspaceId: config.id, id: app.queue.view(config.id).items[0]!.id })).toBe("sent");
      expect([items().length, writes.length]).toEqual([0, 6]);
    }
  });

  test("it is only found out right before Enter: that isn't pressed until the controller knows", async () => {
    await up();
    const { save } = Deliveries.prototype as any;
    let n = 0;
    guest.deliveries.save = function () { return ++n > 1 ? false : save.call(this); };
    expect(await app.queue.send({ workspaceId: config.id, text: "add a test" })).toBe("sent");
    expect(writes).toEqual(typedOnce("add a test"));
  });
});

test("what Mindhead still asks about isn't forgotten, however much is typed after it", async () => {
  await up();
  deaf = true;
  app.workspaces.tellMs = 400;
  app.queue.add(config.id, "use euros");
  await flush();
  deaf = false;
  writes.length = 0;
  const [item] = app.queue.view(config.id).items;
  app.queue.hold(item!.id, true, "a");
  for (let i = 0; i < 600; i++) await guest.deliveries.once(`b${i}`, async (sending: () => void) => sending(), { asks: ws().asksAbout(config.id) });
  expect(guest.deliveries.typed.size).toBe(501);
  // Nor by a restart.
  guest.deliveries = new Deliveries();
  guest.deliveries.open(join(home, "typed.json"));
  app.queue.hold(item!.id, false, "a");
  app.workspaces.tellMs = 5000;
  (app.queue as any).turns.clear();
  idle();
  await flush();
  expect([items(), writes]).toEqual([[], []]);
  // Now that it knows, the next one takes its place.
  await guest.deliveries.once("c", async (sending: () => void) => sending(), { asks: ws().asksAbout(config.id) });
  expect(guest.deliveries.typed.size).toBe(500);
});

test("only what was typed is remembered, over a restart, and not without end", async () => {
  const file = join(tempDir("typed-"), ".mindhead/typed.json");
  const one = new Deliveries();
  one.open(file);
  let n = 0;
  const type = (went: boolean) => async (sending: () => void) => { n++; if (went) sending(); return "tried"; };
  // Refused or failed, it is still to be typed.
  expect(await one.once("a", type(false))).toBe("tried");
  await expect(one.once("a", async () => { throw new Error("ended"); })).rejects.toThrow("ended");
  expect(await Promise.all([one.once("a", type(true)), one.once("a", type(true)), one.once("a", type(true))])).toEqual(["tried", { ago: expect.any(Number) }, { ago: expect.any(Number) }]);
  expect(n).toBe(2);
  one.told("agent-1");
  const two = new Deliveries();
  two.open(file);
  expect(await two.once("a", type(true))).toEqual({ ago: expect.any(Number) });
  expect(two.task).toBe("agent-1");
  // Without an id there is nothing to know it by.
  for (const id of [undefined, "", 7]) expect(await two.once(id, type(true))).toBe("tried");
  for (let i = 0; i < 600; i++) await two.once(`b${i}`, type(true));
  expect(JSON.parse(readFileSync(file, "utf8")).typed).toHaveLength(500);
  expect(await two.once("b599", type(true))).toMatchObject({});
  for (const broken of ["{", "null", '{"typed":7}', '{"typed":[1,["x"]],"task":{}}']) {
    writeFileSync(file, broken);
    const three = new Deliveries();
    three.open(file);
    expect([await three.once("a", type(true)), three.task]).toEqual(["tried", ""]);
  }
});

// Crush goes on with a conversation when it is started again. A shell has none, and isn't started again by itself.
for (const harness of ["crush", "shell"]) describe(`the first task of a harness that has it typed: ${harness}`, () => {
  beforeEach(() => { app.store.workspaces.put({ ...config, harness }); });
  const restart = async () => { kill(); live().state = "stopped"; await app.workspaces.start(config.id); };

  test("restarted while the task waits for a prompt to be over, it is typed once after that", async () => {
    prompts = true;
    await app.workspaces.start(config.id);
    await Bun.sleep(500);
    expect([writes, stored().agentStart?.task?.typed]).toEqual([[], false]);
    prompts = false;
    await restart();
    await until("the task", () => writes.length === 2);
    await Bun.sleep(400);
    expect(writes).toEqual(typedOnce("Build the API"));
    // There was nothing to go on with, so it isn't told to.
    expect(starts).toEqual(["new", "new"]);
    expect(stored().agentStart?.task?.typed).toBe(true);
  });

  test("restarted right after the task was typed, it isn't typed again, whether or not Mindhead heard of it", async () => {
    for (const heard of [true, false]) {
      writes.length = starts.length = 0;
      app.store.workspaces.put({ ...config, harness });
      deaf = false;
      await restart();
      deaf = !heard;
      await until("the task", () => writes.length === 2);
      await Bun.sleep(20);
      expect(stored().agentStart?.task?.typed).toBe(heard);
      deaf = false;
      await restart();
      await Bun.sleep(600);
      expect(writes).toEqual(typedOnce("Build the API"));
      expect(starts).toEqual(harness === "crush" ? ["new", "continue"] : ["new"]);
      expect(stored().agentStart?.task?.typed).toBe(true);
    }
  });

  test("Mindhead ended before the first start was noted, and the workspace was restarted: the same two ways", async () => {
    for (const typed of [false, true]) {
      writes.length = starts.length = 0;
      prompts = !typed;
      app.store.workspaces.put({ ...config, harness });
      await restart();
      if (typed) await until("the task", () => writes.length === 2 && stored().agentStart?.task?.typed === true);
      app.store.workspaces.put({ ...stored(), launchedAt: undefined, bringingUp: true });
      prompts = false;
      await restart();
      await until("the task", () => writes.length === 2);
      await Bun.sleep(600);
      expect(writes).toEqual(typedOnce("Build the API"));
    }
  });

  test("its agent ends while the task waits: spoken to, it hears its task first", async () => {
    prompts = true;
    await app.workspaces.start(config.id);
    const { id } = [...guest.terminals.values()][0];
    await live().link.call("term.close", { id });
    await until("it is gone", () => !live().terminals.length);
    prompts = false;
    expect(await app.queue.say(config.id, "and use cents")).toBe("later");
    await until("the task", () => writes.length === 2);
    await until("its end", () => !guest.untold);
    idle();
    await flush();
    expect(writes).toEqual([...typedOnce("Build the API"), ...typedOnce("and use cents")]);
  });

  if (harness === "crush") test("it can't go on with its conversation: the task that was typed isn't typed again, also to an orchestrator", async () => {
    for (const role of [undefined, "orchestrator"] as const) {
      writes.length = starts.length = 0;
      app.store.workspaces.put({ ...config, harness, role });
      forgets = false;
      await restart();
      await until("the task", () => writes.length === 2 && stored().agentStart?.task?.typed === true);
      expect(writes[0]).toContain("Build the API");
      writes.length = 0;
      forgets = true;
      ws().resumeMs = 4000;
      // Nor the time after that.
      for (const n of [1, 2]) {
        starts.length = writes.length = 0;
        await restart();
        await until("a new start", () => starts.length === 2);
        await until("what it is told", () => writes.length === 2);
        await Bun.sleep(300);
        expect(starts).toEqual(["continue", "new"]);
        expect(writes.join()).not.toContain("Build the API");
        // An orchestrator still hears what it is, and both that they lost their conversation.
        if (role) expect(writes[0]).toMatch(/You are the orchestrator.*that conversation is lost/);
        else expect(writes[0]).toMatch(/that conversation is lost. Your task was typed to you then and isn't typed again/);
        expect(writes).toHaveLength(2);
        expect(stored().agentStart?.task?.typed).toBe(true);
      }
    }
  }, 20_000);

  test("a supervisor that doesn't say when the task was typed isn't taken for one that didn't", async () => {
    old = true;
    await app.workspaces.start(config.id);
    await until("the task", () => writes.length === 2);
    expect(stored().agentStart?.task).toBeUndefined();
    old = false;
    await restart();
    await Bun.sleep(600);
    expect(writes).toEqual(typedOnce("Build the API"));
  });
});

describe("one agent at a time", () => {
  test("two that speak to one that isn't running start it once, and both line up behind its prompt", async () => {
    await up();
    talked();
    await ends();
    prompts = true;
    const { open } = guest;
    guest.open = function (p: any) { const info = open.call(this, p); prompts = false; return info; };
    expect(await Promise.all(["a", "b"].map((text) => app.queue.send({ workspaceId: config.id, text })))).toEqual(["later", "later"]);
    expect([starts.slice(1), live().terminals.length, writes, items()]).toEqual([["continue"], 1, [], ["a", "b"]]);
  });

  test("two that speak to one that still owes its task: it is started once and hears the task once", async () => {
    prompts = true;
    await app.workspaces.start(config.id);
    await ends();
    prompts = false;
    expect(await Promise.all(["a", "b"].map((text) => app.queue.send({ workspaceId: config.id, text })))).toEqual(["later", "later"]);
    await until("the task", () => writes.length === 2 && !guest.untold);
    await Bun.sleep(300);
    expect([writes, guest.terminals.size, items()]).toEqual([typedOnce(config.prompt!), 1, ["a", "b"]]);
  });

  test("the workspace opens no second agent while one runs, and types into no agent's terminal but that one's", async () => {
    await up();
    const [first] = [...guest.terminals.values()];
    const call = (method: string, p: object) => live().link.call(method, p).then(() => undefined, (err: Error) => err.message);
    expect(await call("term.open", { id: "agent-two", kind: "agent", title: "x", argv: ["true"] })).toContain("the agent is running already");
    expect(guest.terminals.size).toBe(1);
    // One that was closed to start another is still known for a moment, and gets nothing.
    Object.defineProperty(first, "running", { value: false, configurable: true });
    expect(await call("term.type", { id: first.id, text: "old", notAtPrompt: true })).toContain("has ended");
    delete first.running;
    expect(first.running).toBe(true);
    idle();
    expect(await live().link.call("agent.tell", { text: "old", terminal: "agent-other" })).toMatchObject({ taken: false });
    expect(writes).toEqual([]);
  });

  test("a start that comes while another is under way finds the agent running", async () => {
    await up();
    talked();
    await ends();
    const [one, two] = await Promise.allSettled([app.workspaces.launch(config.id, { resume: true }), app.workspaces.launch(config.id, { resume: true })]);
    expect([one.status, two.status, String((two as PromiseRejectedResult).reason)]).toEqual(["fulfilled", "rejected", "Error: the agent is running already"]);
    expect(guest.terminals.size).toBe(1);
  });
});

describe("a yes is for the terminal that was at the prompt", () => {
  test("two forced goals for one whose harness has ended: the one that comes up isn't answered with either, and they keep their order", async () => {
    await up();
    lead();
    talked();
    await ends();
    prompts = true;
    expect((await Promise.all(["a", "b"].map((goal) => app.orchestrators.begin(project.id, goal, { force: true })))).map((w) => w.how)).toEqual(["later", "later"]);
    expect([writes, items()]).toEqual([[], ["a", "b"]]);
  });

  test("named, it holds for that terminal while it runs, and for no other", async () => {
    await up();
    const [terminal] = [...guest.terminals.values()];
    const block = () => guest.status.program([...guest.terminals.values()].at(-1), { state: "blocked", message: "Allow this?" });
    block();
    await until("its prompt", () => live().agent.state === "waiting");
    // The refusal names the terminal, and the yes comes back with that.
    const refused = await app.queue.send({ workspaceId: config.id, text: "one" }).then(() => undefined, (err) => err);
    expect([refused.line, refused.terminal]).toEqual(["Allow this?", terminal.id]);
    expect(await app.queue.send({ workspaceId: config.id, text: "one", force: refused.terminal })).toBe("sent");
    expect(writes).toEqual(typedOnce("one"));
    // Another one runs by now, at a prompt nobody said yes to: it waits.
    writes.length = 0;
    await ends();
    talked();
    await app.workspaces.launch(config.id, { resume: true });
    app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
    block();
    await until("its prompt", () => live().agent.state === "waiting");
    expect(await app.queue.send({ workspaceId: config.id, text: "two", force: terminal.id })).toBe("later");
    expect([writes, items()]).toEqual([[], ["two"]]);
    // Without a name it is for the one that runs when it is said.
    expect(await app.queue.send({ workspaceId: config.id, text: "three", force: true })).toBe("sent");
    expect(writes).toEqual(typedOnce("three"));
  });
});

describe("goals keep the order in which they were asked for", () => {
  test("issues that are still being read stay ahead of a goal that was given after them", async () => {
    await up();
    lead();
    const read = Promise.withResolvers<any>();
    app.issues = () => read.promise;
    const first = app.orchestrators.issues(project.id, [1]);
    const second = app.orchestrators.begin(project.id, "later");
    await Bun.sleep(30);
    expect(writes).toEqual([]);
    read.resolve([{ number: 1, title: "fix", body: "x", url: "x", labels: [] }]);
    expect([(await first).how, (await second).how]).toEqual(["sent", "sent"]);
    expect(writes).toHaveLength(4);
    expect(writes[0]).toContain("fix");
    expect(writes.slice(2)).toEqual(typedOnce("later"));
  });

  test("issues that can't be read don't hold up what comes after them", async () => {
    await up();
    lead();
    app.issues = async () => [];
    const first = app.orchestrators.issues(project.id, [7]).then(() => undefined, (err: Error) => err.message);
    const second = app.orchestrators.begin(project.id, "later");
    expect(await first).toContain("there is no open issue #7");
    expect((await second).how).toBe("sent");
  });

  test("a goal whose typing nobody has heard of yet keeps the next one behind it, in the queue", async () => {
    await up();
    lead();
    app.workspaces.typeMs = 120;
    const { reached, over } = slow();
    const first = app.orchestrators.begin(project.id, "first");
    await reached;
    expect((await first).how).toBe("unsure");
    expect((await app.orchestrators.begin(project.id, "second")).how).toBe("later");
    expect(items()).toEqual(["first", "second"]);
    over();
    await until("the first", () => writes.length === 2);
    await until("the second", async () => { (app.queue as any).turns.clear(); idle(); await flush(); return !items().length; });
    expect(writes).toEqual([...typedOnce("first"), ...typedOnce("second")]);
  });
});

describe("while the first task is still being typed", () => {
  test("what is said at once waits for it, forced or not", async () => {
    const { reached, over } = slow();
    await app.workspaces.start(config.id);
    await reached;
    checkpoint = async () => {};
    expect(await app.queue.send({ workspaceId: config.id, text: "later" })).toBe("later");
    expect(await app.queue.send({ workspaceId: config.id, text: "now", force: true })).toBe("later");
    over();
    await until("the task", () => writes.length === 2 && !guest.untold);
    expect([writes, items()]).toEqual([typedOnce("Build the API"), ["later", "now"]]);
  });

  test("the workspace types nothing ahead of it either, whatever the controller knows", async () => {
    const { reached, over } = slow();
    await app.workspaces.start(config.id);
    await reached;
    const [terminal] = [...guest.terminals.values()];
    expect(await live().link.call("term.type", { id: terminal.id, text: "later", delivery: "d1" })).toEqual({ deferred: true });
    // The controller forgot that the task is owed: what it sends is kept all the same.
    app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, task: undefined } });
    expect(await app.queue.send({ workspaceId: config.id, text: "later" })).toBe("later");
    over();
    await until("the task", () => writes.length === 2 && !guest.untold);
    expect([writes, items()]).toEqual([typedOnce("Build the API"), ["later"]]);
    // Not typed, so it is typed when it is sent again as the same delivery.
    expect(await live().link.call("term.type", { id: terminal.id, text: "later", delivery: "d1" })).toBeNull();
    expect(writes.slice(2)).toEqual(typedOnce("later"));
  });
});

describe("a task that is known to have been typed isn't given again by itself", () => {
  /** It showed a sign-in right after a start with its task, and ended. */
  const signedOut = async () => {
    await up();
    const at = Date.now();
    app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at, fresh: true } });
    live().agent = { state: "waiting", signedOut: true, since: at + 1 };
  };

  test("spoken to after a sign-in that failed, it goes on, and what was said waits", async () => {
    await signedOut();
    expect(app.workspaces.begun(config.id)).toBe(true);
    await ends();
    live().agent = { state: "exited", signedOut: true, since: Date.now() };
    expect(await app.queue.send({ workspaceId: config.id, text: "more" })).toBe("later");
    await Bun.sleep(450);
    expect([starts, writes, items()]).toEqual([["new", "continue"], [], ["more"]]);
  });

  test("started over after a sign-in, it goes on too", async () => {
    await signedOut();
    await app.workspaces.relaunch(config.id);
    await Bun.sleep(450);
    expect([starts, writes]).toEqual([["new", "continue"], []]);
  });

  test("one whose task was never typed still hears it", async () => {
    prompts = true;
    await app.workspaces.start(config.id);
    live().agent = { state: "waiting", signedOut: true, since: Date.now() };
    expect(app.workspaces.begun(config.id)).toBe(false);
  });
});

describe("Mindhead's news that is being typed where it can't be written down", () => {
  test("is nobody's to send or change until that is over, and goes in once", async () => {
    await up();
    const file = join(home, "full");
    writeFileSync(file, "");
    guest.deliveries.open(join(file, "typed.json"));
    app.messenger.tell(config.id, "news");
    const { reached, over } = slow();
    const automatic = news();
    await reached;
    const [row] = app.queue.view(config.id).items;
    expect(row).toMatchObject({ maybe: true, by: "mindhead" });
    const refused = (job: () => unknown) => { try { return job(); } catch (err) { return (err as Error).message; } };
    expect(await app.queue.send({ workspaceId: config.id, id: row!.id }).then(() => "sent", (err) => err.message)).toBe("that message is going out right now");
    expect(refused(() => app.queue.update(row!.id, "other news"))).toBe("that message is going out right now");
    expect(app.queue.delete(row!.id).items).toEqual([]);
    over();
    await automatic;
    expect([writes, items(), app.store.messages.all()]).toEqual([typedOnce("[Mindhead] news"), [], []]);
  });

  test("left in the queue without an answer, it is the same delivery when a person sends it", async () => {
    await up();
    const file = join(home, "full");
    writeFileSync(file, "");
    guest.deliveries.open(join(file, "typed.json"));
    app.messenger.tell(config.id, "news");
    app.workspaces.tellMs = 120;
    const { reached, over } = slow();
    const automatic = news();
    await reached;
    await automatic;
    const [row] = app.queue.view(config.id).items;
    expect(row).toMatchObject({ maybe: true, tried: true });
    over();
    await until("it is typed", () => writes.length === 2);
    // The workspace still knows it, though it couldn't write it down: sent by hand it is confirmed, not typed again.
    idle();
    expect(await app.queue.send({ workspaceId: config.id, id: row!.id })).toBe("sent");
    expect([writes, items()]).toEqual([typedOnce("[Mindhead] news"), []]);
  });
});

describe("a message of the queue", () => {
  test("is refused when it is asked for with another workspace than its own", async () => {
    await up();
    app.store.workspaces.put({ ...config, id: "other", name: "other" });
    const item = app.queue.add("other", "private");
    const said = (job: () => unknown) => { try { job(); return undefined; } catch (err) { return (err as Error).message; } };
    const no = "that message is in another agent's queue";
    expect(await app.queue.send({ workspaceId: config.id, id: item.id }).then(() => undefined, (err) => err.message)).toBe(no);
    expect(said(() => app.queue.update(item.id, "public", config.id))).toBe(no);
    expect(said(() => app.queue.move(item.id, 0, config.id))).toBe(no);
    expect(said(() => app.queue.delete(item.id, config.id))).toBe(no);
    expect(said(() => app.queue.putBack(config.id, { items: [item], line: [item.id] }))).toBe(no);
    expect([writes, app.store.queued.get(item.id), items()]).toEqual([[], item, []]);
    app.store.workspaces.delete("other");
  });

  test("put back after a try that got no answer, comes back as what may not have arrived", async () => {
    await up();
    deaf = true;
    app.workspaces.tellMs = 220;
    const item = app.queue.add(config.id, "old");
    await flush();
    deaf = false;
    expect(app.store.queued.get(item.id)).toMatchObject({ tried: true });
    const removed = app.queue.delete(item.id);
    // Its workspace is free to forget what nobody asks about any more.
    for (let i = 0; i < 501; i++) await guest.deliveries.once(`b${i}`, async (send: any) => send(), { asks: ws().asksAbout(config.id) });
    app.queue.putBack(config.id, removed);
    idle();
    await flush();
    expect(writes).toEqual(typedOnce("old"));
    expect(app.queue.view(config.id).items).toMatchObject([{ text: "old", maybe: true }]);
  });

  test("one that was tried and is known not to have been typed comes back as it was", async () => {
    await up();
    const item = app.queue.add(config.id, "new");
    guest.status.set("working");
    await flush();
    expect(app.store.queued.get(item.id)?.tried).toBeUndefined();
    app.queue.putBack(config.id, app.queue.delete(item.id));
    expect(app.queue.view(config.id).items[0]?.maybe).toBeUndefined();
  });
});

describe("a text whose Enter was refused", () => {
  const half = async (text: string) => {
    await up();
    const [t] = [...guest.terminals.values()];
    // On a line of its own, as in a box.
    t.write("\n");
    await Bun.sleep(50);
    writes.length = 0;
    expect(await t.type(text, true, (what: string) => what === "text")).toBe("half");
    return t as Terminal;
  };

  test("is a short one that still stands there: only Enter is pressed", async () => {
    const t = await half("yes");
    await until("it is shown", async () => (await t.visible()).includes("yes"));
    expect(await t.type("yes", true, () => true)).toBe("typed");
    expect(writes).toEqual(typedOnce("yes"));
  });

  test("can't be seen and may be folded: it isn't typed again, and the sender and the queue hear of it", async () => {
    const text = "first line\nsecond line";
    const t = await half(text);
    t.write("\x1bc");
    await until("a cleared screen", async () => !(await t.visible()).includes("second"));
    writes.length = 0;
    expect(await t.type(text, true, () => true)).toBe("stuck");
    const err = await app.queue.send({ workspaceId: config.id, text }).then(() => undefined, (e) => e);
    expect(err).toBeInstanceOf(HalfTyped);
    expect(err.message).toContain("can't tell whether it still stands in the box");
    const item = app.queue.add(config.id, text);
    idle();
    await flush();
    expect(app.queue.view(config.id).items).toMatchObject([{ id: item.id, maybe: true }]);
    expect(writes).toEqual([]);
    // Somebody says to type it whatever is there.
    expect(await app.queue.send({ workspaceId: config.id, id: item.id, force: true })).toBe("sent");
    expect(writes).toHaveLength(2);
  });

  test("what still stands is told from what is gone, and from what nobody can tell", () => {
    const box = (line: string) => `● done\n${"─".repeat(30)}\n❯ ${line}\n${"─".repeat(30)}\n  ? for shortcuts`;
    expect(standing(box("yes"), "yes")).toBe(true);
    expect(standing("│ > ok   │", "ok")).toBe(true);
    expect(standing(box(""), "yes")).toBe(false);
    // Part of a line: somebody may have written on behind it, or it is old output.
    expect(standing(box("yes and more"), "yes")).toBeUndefined();
    expect(standing(`❯ 1. Yes\n${box("")}`, "Yes")).toBeUndefined();
    // The end of a long one is enough, however the box breaks it.
    expect(standing(box("please use cents everywhere in the\n  whole shop from now on"), "Please note this:\nplease use cents everywhere in the whole shop from now on")).toBe(true);
    expect(standing(box(""), "please use cents")).toBe(false);
    expect(standing(box("[Pasted text #1 +2 lines]"), "please\nuse\ncents")).toBeUndefined();
    expect(standing(box(""), "x".repeat(300))).toBeUndefined();
  });
});

test("a deferred Send now remembers the unanswered try through undo", async () => {
  await up();
  const item = app.queue.add(config.id, "earlier");
  app.workspaces.tellMs = 220;
  deaf = true;
  await flush();
  deaf = false;
  expect(app.store.queued.get(item.id)?.tried).toBe(true);
  await ends();
  prompts = true;
  expect(await app.queue.send({ workspaceId: config.id, id: item.id })).toBe("later");
  const removed = app.queue.delete(item.id);
  for (let i = 0; i < 501; i++) await guest.deliveries.once(String(i), async (send: any) => send());
  app.queue.putBack(config.id, removed);
  idle();
  await flush();
  expect(writes).toEqual(typedOnce("earlier"));
  expect(app.store.queued.get(item.id)).toMatchObject({ tried: true, maybe: true });
});

test("a deferred Send now keeps a doubtful delivery under its own name", async () => {
  await up();
  app.queue.keep(config.id, "news", "mindhead", "row", true, true, "original");
  await ends();
  expect(await app.queue.send({ workspaceId: config.id, id: "row" })).toBe("later");
  expect(app.store.queued.get("row")).toMatchObject({ as: "original", tried: true });
  expect(app.store.queued.get("row")?.maybe).toBeFalsy();
});

test("Send now lets a doubtful message go once the new harness leaves its prompt", async () => {
  await up();
  talked();
  app.queue.keep(config.id, "again please", "person", "row", true, true);
  await ends();
  prompts = true;
  expect(await app.queue.send({ workspaceId: config.id, id: "row" })).toBe("later");
  expect(writes).toEqual([]);
  idle();
  await flush();
  expect([writes, items()]).toEqual([typedOnce("again please"), []]);
});

test("a stopped orchestrator hears an older waiting goal first", async () => {
  await up();
  lead();
  talked();
  app.queue.keep(config.id, "older", "person");
  kill();
  live().state = "stopped";
  await app.orchestrators.begin(project.id, "newer");
  await until("the restart", () => starts.length === 2 && live().state === "running");
  await until("the first goal", async () => { idle(); await flush(); return writes.length === 2; });
  expect([writes, items()]).toEqual([typedOnce("older"), ["newer"]]);
});

test("a stopped orchestrator that still owes its task keeps both goals in order", async () => {
  lead();
  prompts = true;
  await app.workspaces.start(config.id);
  kill();
  live().state = "stopped";
  await Promise.all(["one", "two"].map((goal) => app.orchestrators.begin(project.id, goal)));
  await until("the restart", () => starts.length === 2 && live().state === "running");
  expect([writes, items()]).toEqual([[], ["one", "two"]]);
});

test("a literal goal doesn't stand in for a request for issues", async () => {
  await up();
  lead();
  app.issues = async () => [];
  const literal = app.orchestrators.begin(project.id, "issues 1");
  await expect(app.orchestrators.issues(project.id, [1])).rejects.toThrow("no open issue #1");
  expect((await literal).how).toBe("sent");
  expect(writes).toEqual(typedOnce("issues 1"));
});

test("a command that saw no terminal waits at a prompt", async () => {
  const { createApi } = await import("../../src/server/api.ts");
  await up();
  guest.status.program(guest.agent(), { state: "blocked", message: "Allow this?" });
  const api = createApi(app);
  expect(await api["agent.say"]({ id: config.id, text: "later", force: "" })).toBe("later");
  expect([writes, items()]).toEqual([[], ["later"]]);
});

test("a goal given before the first launch doesn't replace one still owed", async () => {
  lead();
  prompts = true;
  await app.orchestrators.begin(project.id, "next");
  await until("the start", () => live().state === "running");
  expect([stored().prompt, items()]).toEqual([config.prompt, ["next"]]);
});
