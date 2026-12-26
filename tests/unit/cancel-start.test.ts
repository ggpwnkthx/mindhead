/** Removing a workspace that is still starting: its start is called off, no agent is started, and no work is lost. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import type { ProjectConfig, Task, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { run } from "../../src/engine/transport.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", setup: "make", defaults: { host: "local", harness: "claude", nested: true, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "lead", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/lead", base: "0".repeat(40), role: "orchestrator", nested: true, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const config: WorkspaceConfig = { ...lead, id: "w11111", name: "api", role: undefined, parentId: lead.id, prompt: "Build the API", launchedAt: undefined };
const main = `mindhead-${config.id}`;
const task: Task = { id: "t1", projectId: project.id, name: "api", brief: "Build the API", after: [], harness: "claude", state: "running", workspaceId: config.id, at: 1 };

type Step = "image" | "repository" | "create" | "link" | "init" | "engine" | "setup" | "logins";
let app: ControllerType;
/** What the engine was told and what went over the link, in order. */
let log: string[];
/** The step that doesn't end by itself. */
let stuck: Step | undefined;
let reached: PromiseWithResolvers<void>;
let release: PromiseWithResolvers<void>;
/** Containers that are there. */
let there: Set<string>;
let saves: () => Promise<{ ref: string; dirty: boolean; head: string }>;

const ws = () => app.workspaces as any;
const live = (id = config.id) => ws().live.get(id);
const told = () => app.store.messages.all().filter((m) => m.to === lead.id).map((m) => m.text);
const agents = () => log.filter((l) => l === "term.open agent");
const at = async (step: Step) => { if (stuck === step) { reached.resolve(); await release.promise; } };
const gone = () => !app.store.workspaces.get(config.id);
/** Fails instead of hanging. */
const soon = <T>(job: Promise<T>): Promise<T> => Promise.race([job, Bun.sleep(1000).then(() => { throw new Error("it took too long"); })]);
const until = async (what: () => boolean) => {
  for (const end = Date.now() + 3000; !what(); await Bun.sleep(1)) if (Date.now() > end) throw new Error("it took too long");
};
const watch = () => (app.orchestrators as any).watch(lead, app.store.tasks.get(task.id));

beforeEach(() => {
  app = new Controller();
  log = [];
  stuck = undefined;
  reached = Promise.withResolvers();
  release = Promise.withResolvers();
  there = new Set();
  app.changed = () => {};
  app.store.projects.put(project);
  for (const w of [lead, config]) {
    app.store.workspaces.put(w);
    ws().live.set(w.id, { state: w.role ? "running" : "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  }
  app.store.tasks.put(task);
  const own: Record<string, (...args: any[]) => Promise<unknown>> = {
    networkSubnet: async () => "10.0.0.0",
    create: async (spec: { name: string }) => { await at("create"); there.add(spec.name); },
    start: async (name: string) => { if (!there.has(name)) throw new Error(`no such container ${name}`); },
    remove: async (name: string) => { there.delete(name); },
    exec: async () => ({ code: 0, stdout: "" }),
  };
  const engine = new Proxy({} as any, { get: (_t, name: string) => {
    if (name === "then") return undefined;
    if (name === "facts") return { nesting: { ok: true }, userns: false };
    return async (...args: any[]) => { log.push(`${name} ${args[0]?.name ?? args[0]}`); return own[name]?.(...args); };
  } });
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => { await at("image"); return { tag: "image" }; };
  app.logins.give = async () => { if (live().terminals.some((t: any) => t.kind === "setup")) await at("logins"); };
  app.skills.give = (async () => {}) as any;
  ws().syncRepo = () => at("repository").then(() => "repo");
  ws().audit = async () => ({ ok: true });
  ws().connect = (w: WorkspaceConfig) => {
    log.push("connect");
    const link = {
      hello: { ready: stuck !== "init", started: 1 }, close() {}, waitUp: () => at("link"),
      call: async (method: string, p: any) => {
        log.push(method === "term.open" ? `term.open ${p.kind}` : method);
        if (method === "repo.init") await at("init");
        if (method === "engine.wait") { await at("engine"); return true; }
        if (method !== "term.open") return undefined;
        const terminal = { id: p.id, kind: p.kind, running: p.kind === "agent" || stuck === "setup" };
        live(w.id).terminals = [...live(w.id).terminals, terminal];
        if (p.kind === "setup" && stuck === "setup") reached.resolve();
        return terminal;
      },
    };
    live(w.id).terminals = [];
    return (live(w.id).link = link);
  };
  saves = async () => ({ ref: `refs/mindhead/${config.id}/snapshot`, dirty: false, head: "abc" });
  ws().collect = async () => { log.push("collect"); return saves(); };
});
afterEach(() => {
  release.resolve();
  for (const c of [app.store.skillRepos, app.store.keptSkills, app.store.queued, app.store.said, app.store.tasks, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

/** Starts it and waits until it hangs. `up` is what becomes of the start. */
async function hang(step: Step): Promise<{ up: Promise<string> }> {
  stuck = step;
  const up = app.workspaces.start(config.id).then(() => "up", (err) => err.message as string);
  await soon(reached.promise);
  return { up };
}

for (const step of ["image", "repository", "link", "init", "engine", "setup", "logins"] as Step[]) {
  test(`a removal calls off a start that hangs at: ${step}`, async () => {
    const hung = await hang(step);
    const removal = app.workspaces.remove(config.id, { by: "person" });
    expect(app.workspaces.get(config.id).state).toBe("removing");
    expect(await soon(removal)).toEqual({});
    expect(await hung.up).toBe("api's start was called off: it is being removed");
    expect([gone(), there.size]).toEqual([true, 0]);
    // The step ends after all, long after anybody was interested.
    const before = log.length;
    release.resolve();
    await Bun.sleep(5);
    expect(log.slice(before)).toEqual([]);
    expect(agents()).toEqual([]);
    // Its agent never ran, so there was nothing to save.
    expect(log).not.toContain("collect");
  });
}

test("a container that is just being made is waited for, so that it doesn't outlive the removal", async () => {
  await hang("create");
  const removal = app.workspaces.remove(config.id, { by: "person" });
  await Bun.sleep(5);
  expect(gone()).toBe(false);
  release.resolve();
  await soon(removal);
  expect([gone(), there.size, agents()]).toEqual([true, 0, []]);
  expect(log).not.toContain(`start ${main}`);
});

test("starts that wait in line are called off too, and nothing is started in it from then on", async () => {
  const first = await hang("repository");
  const second = app.workspaces.start(config.id).catch((err) => err.message);
  const removal = app.workspaces.remove(config.id, { by: "person" });
  await expect(app.workspaces.start(config.id)).rejects.toThrow("api is being removed");
  await expect(app.queue.say(config.id, "hello")).rejects.toThrow("api is being removed");
  await soon(removal);
  expect(await first.up).toContain("called off");
  expect(await second).toContain("called off");
  expect(agents()).toEqual([]);
});

test("it isn't reported as a failed start, and Mindhead doesn't try again", async () => {
  const states = new Set<string>();
  const update = ws().update.bind(ws());
  ws().update = (id: string, patch: object) => { update(id, patch); if (id === config.id && live()) { states.add(live().state); watch(); } };
  await hang("setup");
  states.clear();
  await soon(app.workspaces.remove(config.id, { by: "person" }));
  expect([...states]).toEqual(["removing"]);
  expect(told()).toEqual([]);
  expect(app.store.tasks.get(task.id)).toMatchObject({ state: "running", workspaceId: config.id });
  expect(app.store.tasks.get(task.id)!.failures).toBeUndefined();
  watch();
  expect(told()).toEqual(["A person removed api, with its workspace. Nothing it did is in your branch."]);
});

// ── A public skill that was taken away meanwhile ─────────────────────────

const skill = { id: "acme/skills/browser", name: "browser", repository: "acme/skills", commit: "c", path: "browser", rev: "r1" };
const crew = (patch: object) => app.orchestrators.update(project.id, patch);

/** The workspace is written down with the skill, and what is delivered to it is in the log. */
function withSkill(): void {
  delete (app.skills as any).give;
  (app.assessments as any).next = () => {};
  crew({ publicSkills: "allow" });
  app.store.skillRepos.put({ id: skill.repository, projects: [project.id], skills: [] } as any);
  app.store.keptSkills.put({ id: skill.rev, files: { "SKILL.md": "" }, exec: [] });
  app.store.workspaces.put({ ...config, publicSkills: [skill] });
  app.store.tasks.put({ ...task, publicSkills: [skill], startedAt: 1, attempts: [{ at: 1, workspaceId: config.id, harness: "claude" }] });
  const connect = ws().connect;
  ws().connect = (w: WorkspaceConfig) => {
    const link = connect(w), { call } = link;
    link.call = async (method: string, p: any) => {
      if (method === "skill.plan") { log.push(`plan ${p.skills.map((s: any) => s.id).join()}`); return { need: p.skills.map((s: any) => s.id), skipped: [] }; }
      if (method === "skill.put") { log.push(`put ${p.skill.id}`); return { skipped: [] }; }
      return call(method, p);
    };
    return link;
  };
}
const tick = () => (app.orchestrators as any).tick(project.id) as Promise<void>;

for (const step of ["image", "setup", "logins"] as Step[]) for (const [how, patch] of [["switched off", { publicSkills: "off" }], ["to be assessed first", { assessSkills: true }]] as const) {
  test(`a skill that is ${how} before its first delivery isn't delivered, and the start is taken back at: ${step}`, async () => {
    withSkill();
    const { up } = await hang(step);
    crew(patch);
    // Also not by a delivery that comes in between.
    if (step === "setup") await app.skills.give(config.id);
    release.resolve();
    stuck = undefined;
    // The supervisor says when the setup is over.
    for (const t of live()?.terminals ?? []) t.running = false;
    app.changed();
    if (step !== "setup") expect(await soon(up)).toContain(skill.id);
    await tick();
    await until(gone);
    await tick();
    expect([log.filter((l) => l.startsWith("put")), agents(), there.size]).toEqual([[], [], 0]);
    const now = app.store.tasks.get(task.id)!;
    expect([now.workspaceId, now.startedAt, now.attempts, now.failures]).toEqual([undefined, undefined, [], undefined]);
    expect(now.state).toBe(how === "switched off" ? "failed" : "waiting");
    expect(told()).toEqual(how === "switched off" ? [expect.stringContaining(`api can't start: ${skill.id} is a public skill, and this project has those switched off`)] : []);
  });
}

test("a skill that is taken away while it is delivered starts no agent", async () => {
  withSkill();
  const connect = ws().connect;
  ws().connect = (w: WorkspaceConfig) => {
    const link = connect(w), { call } = link;
    link.call = async (method: string, p: any) => { const answer = await call(method, p); if (method === "skill.put") crew({ publicSkills: "off" }); return answer; };
    return link;
  };
  await expect(soon(app.workspaces.start(config.id))).rejects.toThrow("switched off");
  await tick();
  await until(gone);
  expect(agents()).toEqual([]);
});

test("an agent that runs with a skill keeps it, also over a restart", async () => {
  withSkill();
  await soon(app.workspaces.start(config.id));
  expect(agents()).toHaveLength(1);
  crew({ publicSkills: "off" });
  await tick();
  await app.skills.give(config.id);
  await soon(app.workspaces.start(config.id));
  expect(log.filter((l) => l.startsWith("plan"))).toEqual(["plan browser", "plan browser", "plan browser"]);
  expect([gone(), agents().length, app.store.tasks.get(task.id)!.state]).toEqual([false, 2, "running"]);
});

// ── Work that is in there ────────────────────────────────────────────────

/** One that has worked before, and is stopped. */
function worked(): void {
  app.store.workspaces.put({ ...config, launchedAt: 1, agentStart: { at: 1, fresh: false } });
  there.add(main);
}

for (const step of ["image", "create", "engine", "logins"] as Step[]) {
  test(`one that worked before has its work saved when its restart is called off at: ${step}`, async () => {
    worked();
    // Without a first start there is no setup that would come before the logins.
    if (step === "logins") app.logins.give = () => at("logins");
    await hang(step);
    const removal = app.workspaces.remove(config.id, { by: "person" });
    release.resolve();
    expect(await soon(removal)).toEqual({ saved: `refs/mindhead/${config.id}/snapshot` });
    expect(log.indexOf("collect")).toBeLessThan(log.lastIndexOf(`remove ${main}`));
    expect([gone(), agents()]).toEqual([true, []]);
  });
}

test("if its work can't be saved it stays, stopped, and can be started or removed again", async () => {
  worked();
  await hang("repository");
  saves = async () => { throw new Error("no space left"); };
  await expect(soon(app.workspaces.remove(config.id, { by: "person" }))).rejects.toThrow("couldn't save its work, so it stays: no space left");
  expect(app.workspaces.get(config.id).state).toBe("stopped");
  expect(there.has(main)).toBe(true);
  expect(log).toContain(`stop ${main}`);
  stuck = undefined;
  await soon(app.workspaces.start(config.id));
  expect(agents()).toHaveLength(1);
  saves = async () => ({ ref: "r", dirty: false, head: "abc" });
  expect(await soon(app.workspaces.remove(config.id, { by: "person" }))).toEqual({ saved: "r" });
});

test("one whose terminal was just being opened may have begun, so its work is saved", async () => {
  await hang("setup");
  // Its agent was started, and the answer to that is still on its way.
  app.store.workspaces.put({ ...app.store.workspaces.get(config.id)!, agentStart: { at: 1, fresh: true } });
  expect((await soon(app.workspaces.remove(config.id, { by: "person" }))).saved).toBeDefined();
});

test("one that failed before its agent was started can be removed, although it has a volume for code", async () => {
  app.versions.image = async () => { throw new Error("no network"); };
  await expect(app.workspaces.start(config.id)).rejects.toThrow("no network");
  expect(app.workspaces.get(config.id).state).toBe("error");
  await soon(app.workspaces.remove(config.id, { by: "person" }));
  expect(gone()).toBe(true);
});

test("stopping calls it off as well, and it can be started again with its task", async () => {
  const hung = await hang("setup");
  await soon(app.workspaces.stop(config.id));
  expect(await hung.up).toBe("api's start was called off: it is to be stopped");
  expect(app.workspaces.get(config.id).state).toBe("stopped");
  expect(agents()).toEqual([]);
  stuck = undefined;
  await soon(app.workspaces.start(config.id));
  expect(agents()).toHaveLength(1);
});

// ── What the commands answer ─────────────────────────────────────────────

test("rm and retry answer at once while a start is called off, and the rest goes on by itself", async () => {
  for (const command of ["rm", "retry"]) {
    app.store.workspaces.put(config);
    app.store.tasks.put(task);
    if (!live()) ws().live.set(config.id, { state: "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
    reached = Promise.withResolvers();
    release = Promise.withResolvers();
    // The one step that is waited for.
    await hang("create");
    const answer = await soon(app.agents.handle(lead.id, command, { name: "api" })) as { later?: boolean; stands?: string };
    expect(answer.later).toBe(true);
    if (command === "retry") expect(answer.stands).toBe("waits for its last workspace to be removed");
    expect(gone()).toBe(false);
    release.resolve();
    await until(gone);
    expect(app.store.tasks.get(task.id)!.state).toBe(command === "rm" ? "dropped" : "waiting");
    expect(told()).toEqual([]);
  }
});

test("one that isn't starting is removed before the answer, as ever", async () => {
  worked();
  expect(await app.agents.handle(lead.id, "rm", { name: "api" })).toEqual({ left: "There are no other tasks." });
  expect(gone()).toBe(true);
});

test("a removal that fails after the answer is told: to the orchestrator, and to an agent that asked", async () => {
  worked();
  await hang("image");
  saves = async () => { throw new Error("no space left"); };
  expect(await app.agents.handle(lead.id, "rm", { name: "api" })).toMatchObject({ later: true });
  await until(() => told().length > 0);
  expect(told()).toEqual([`api was dropped, but its workspace couldn't be removed:\n> couldn't save its work, so it stays: no space left. Remove it with "force" to lose the work.\nIt's the person who can remove it now.`]);
  expect(gone()).toBe(false);

  // The same for one agent that started another.
  for (const m of app.store.messages.all()) app.store.messages.delete(m.id);
  app.store.workspaces.put({ ...lead, role: undefined });
  reached = Promise.withResolvers();
  release = Promise.withResolvers();
  await hang("image");
  expect(await app.agents.handle(lead.id, "rm", { name: "api" })).toEqual({ later: true });
  await until(() => told().length > 0);
  expect(told()).toHaveLength(1);
  expect(told()[0]).toStartWith("api couldn't be removed:\n> couldn't save its work, so it stays: no space left.");
});

test("a retry whose old workspace can't be removed says so once, and keeps trying", async () => {
  worked();
  await hang("image");
  ws().remove = async () => { throw new Error("the host is on fire"); };
  await app.agents.handle(lead.id, "retry", { name: "api" });
  await until(() => told().length > 0);
  for (let i = 0; i < 3; i++) { (app.orchestrators as any).clearLeft(project.id); await Bun.sleep(1); }
  expect(told()).toEqual(["The last workspace of api couldn't be removed:\n> the host is on fire\nMindhead keeps trying. api starts once it is gone."]);
});

// ── What was said to one that is replaced ────────────────────────────────

test("what waits for an agent that couldn't be started goes to the one in its place, and a retry throws it away", async () => {
  const { queue, orchestrators: o } = app;
  queue.add(config.id, "lined up");
  queue.keep(config.id, "said early", "agent");
  queue.pause(config.id, true);
  live().state = "error";
  watch();
  await until(gone);
  expect(app.store.queued.all()).toEqual([]);
  expect(told()).toEqual([expect.stringMatching(/^api's first start failed.*Mindhead starts it again\./)]);

  let n = 0;
  (app.hosts as any).all = () => [{ id: "local", name: "This machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  ws().create = async () => {
    const made = app.store.workspaces.put({ ...config, id: `w2222${++n}` });
    ws().live.set(made.id, { state: "creating", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
    return made;
  };
  await (o as any).dispatch(lead);
  const items = queue.view("w22221").items;
  expect(items.map((m) => [m.text, m.by, m.first])).toEqual([["said early", "agent", true], ["lined up", undefined, undefined]]);
  expect(queue.paused("w22221")).toBe(true);
  expect(app.store.tasks.get(task.id)!.carried).toBeUndefined();

  await o.retry(lead, app.store.tasks.get(task.id)!, {});
  await until(() => !app.store.workspaces.get("w22221"));
  await (o as any).dispatch(lead);
  expect(app.store.tasks.get(task.id)!.workspaceId).toBe("w22222");
  expect(app.store.queued.all()).toEqual([]);
});

// ── Commands ─────────────────────────────────────────────────────────────

test("a command that is called off ends, even if what it started holds its output open", async () => {
  const off = new AbortController();
  const began = Date.now();
  const job = run(["sh", "-c", "sleep 30 & wait"], { signal: off.signal, graceMs: 50 });
  setTimeout(() => off.abort(), 50);
  await expect(job).rejects.toThrow("it was called off");
  await expect(run(["sleep", "30"], { signal: off.signal, graceMs: 50 })).rejects.toThrow("it was called off");
  expect(Date.now() - began).toBeLessThan(3000);
});
