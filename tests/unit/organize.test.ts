import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import type { ProjectConfig, Task, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { isBack, pinned } from "../../src/shared/organizing.ts";
import { LABEL } from "../../src/engine/engine.ts";
import { archived } from "../../src/web/organize.ts";

const { Controller } = await import("../../src/core/controller.ts");
const { Store } = await import("../../src/core/store.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const space = (id: string, name: string, extra: Partial<WorkspaceConfig> = {}): WorkspaceConfig => ({ id, name, projectId: project.id, hostId: "local", harness: "claude", branch: `mindhead/${name}`, base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, ...extra });

// Never started: no host was probed, so nothing here touches an engine. One controller does for all of them.
const app: ControllerType = new Controller();
// With a database of its own, in memory: quick, and nothing shared with the other tests.
(app as unknown as { store: InstanceType<typeof Store> }).store = new Store(":memory:");
app.store.hosts.put({ id: "local", name: "This machine" });
beforeEach(() => {
  app.store.projects.put(project);
  put("w00000", "shop-orchestrator", { role: "orchestrator", launchedAt: 1 });
});
afterEach(() => {
  for (const c of [app.store.tasks, app.store.messages, app.store.inbox, app.store.forwards, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  // What a test stood in for goes with it.
  const stood: [object, string][] = [[app.workspaces, "collect"], [app.workspaces, "connect"], [app.workspaces, "start"], [app.hosts, "engine"], [app.logins, "tidy"]];
  for (const [of, what] of stood) delete (of as Record<string, unknown>)[what];
});
afterAll(() => app.store.close());

/** What the controller knows about a workspace that isn't on a host it has reached. */
const live = (id: string) => (app.workspaces as any).live.get(id) as { state: Workspace["state"] };
const put = (id: string, name: string, extra: Partial<WorkspaceConfig> = {}) => {
  const config = app.store.workspaces.put(space(id, name, extra));
  (app.workspaces as any).live.set(id, { state: "unreachable", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  return config;
};
const putIn = (id: string, state: Workspace["state"]) => void (live(id).state = state);
const messages = () => app.store.messages.all().map((m) => [m.to, m.text]);
const set = (t: Task, patch: Partial<Task>) => app.store.tasks.put({ ...app.store.tasks.get(t.id)!, ...patch });

test("pinned ones come first, in the order they were pinned, and stay there", () => {
  const { workspaces: ws } = app;
  put("w11111", "api");
  put("w22222", "ui");
  ws.pin("w22222");
  ws.pin("w11111");
  // Pinning again doesn't move it, and two pinned in the same moment keep their order.
  ws.pin("w22222");
  expect(ws.get("w22222").pinnedAt!).toBeLessThan(ws.get("w11111").pinnedAt!);
  expect(pinned(app.state().workspaces).map((w) => w.name)).toEqual(["ui", "api"]);
  expect(ws.pin("w11111", false).pinnedAt).toBeUndefined();
  expect(pinned(app.state().workspaces).map((w) => w.name)).toEqual(["ui"]);
  // The same in every window: it is in what the controller sends.
  expect(app.state().workspaces.find((w) => w.id === "w22222")!.pinnedAt).toBe(ws.get("w22222").pinnedAt!);
});

test("archived: out of the lists, nothing is sent to it, and it can't be started", async () => {
  const { workspaces: ws, messenger } = app;
  put("w11111", "api");
  messenger.tell("w11111", "Something from before");
  expect(app.state().untold).toEqual({ w11111: 1 });
  await ws.archive("w11111");
  expect(ws.get("w11111").archivedAt).toBeNumber();
  expect(messages()).toEqual([]);
  messenger.tell("w11111", "Something from after");
  expect(messages()).toEqual([]);
  expect(archived(app.state().workspaces, app.state().projects).map((w) => w.name)).toEqual(["api"]);
  expect(() => ws.link("w11111")).toThrow("api is archived");
  expect(() => ws.start("w11111")).toThrow("bring it back first");
  expect(() => ws.pin("w11111")).toThrow("bring it back first");
  // Archiving again changes nothing.
  const at = ws.get("w11111").archivedAt;
  await ws.archive("w11111");
  expect(ws.get("w11111").archivedAt).toBe(at!);

  ws.unarchive("w11111");
  expect(ws.get("w11111").archivedAt).toBeUndefined();
  expect(() => ws.link("w11111")).toThrow("isn't running");
  // It can be started as any stopped one; here there is no host to start it on.
  await expect(ws.start("w11111")).rejects.toThrow("offline");
});

test("one that is busy can't be archived, and a pinned one is put away with its pin", async () => {
  put("w11111", "api");
  app.workspaces.pin("w11111");
  putIn("w11111", "creating");
  await expect(app.workspaces.archive("w11111")).rejects.toThrow("api is busy");
  putIn("w11111", "unreachable");
  await app.workspaces.archive("w11111");
  expect(pinned(app.state().workspaces)).toEqual([]);
  expect(app.workspaces.get("w11111").pinnedAt).toBeNumber();
});

test("an orchestrator is archived only with nothing running under it", async () => {
  put("w11111", "api", { parentId: "w00000" });
  put("w22222", "ui", { parentId: "w00000" });
  for (const id of ["w11111", "w22222"]) putIn(id, "running");
  await expect(app.workspaces.archive("w00000")).rejects.toThrow("its agents are still running: api, ui. Stop or remove them first");
  putIn("w22222", "stopped");
  await expect(app.workspaces.archive("w00000")).rejects.toThrow("still running: api");
  putIn("w11111", "unreachable");
  await expect(app.workspaces.archive("w00000")).rejects.toThrow("still running: api");
  putIn("w11111", "stopped");
  await app.workspaces.archive("w00000");
  expect(app.workspaces.get("w00000").archivedAt).toBeNumber();
  // A stopped agent can still be started; it has nobody to report to but the person.
  await expect(app.agents.handle("w11111", "report", { body: "done" })).resolves.toEqual({});
  expect(app.store.inbox.all().map((i) => i.to)).toEqual(["user"]);
});

test("an orchestrator is told once that a task's workspace was archived, and it takes no room", async () => {
  const { orchestrators: o } = app;
  const lead = app.store.workspaces.get("w00000")!;
  put("w11111", "api", { parentId: "w00000" });
  const task = set(o.plan(lead, { brief: "a", name: "api" }), { state: "running", workspaceId: "w11111" });
  const next = o.plan(lead, { brief: "b", name: "ui" });
  o.update(project.id, { atOnce: 1 });
  expect(o.canStart(next)).toBe(false);

  await app.workspaces.archive("w11111");
  (o as any).watch(lead, app.store.tasks.get(task.id));
  (o as any).watch(lead, app.store.tasks.get(task.id));
  expect(messages()).toEqual([["w00000", 'A person archived api. Nothing is sent to it, and it takes no room. It goes on with "mindhead send api" once they bring it back and start it.']]);
  expect(o.stands(task)).toBe("was archived");
  // It takes no room, although the task is still open.
  expect(o.canStart(next)).toBe(true);
  expect(app.store.tasks.get(task.id)!.state).toBe("running");

  // The workspace is the person's: the orchestrator can't start it over or take it away.
  await expect(o.retry(lead, task, {})).rejects.toThrow("api's workspace is archived");
  await o.drop(task, "not needed");
  expect(app.store.tasks.get(task.id)!.state).toBe("dropped");
  expect(app.store.workspaces.get("w11111")).toBeDefined();
});

test("an agent doesn't see its archived workspaces, and can't reach or remove them", async () => {
  put("w11111", "docs");
  put("w22222", "parent");
  put("w33333", "api", { parentId: "w22222" });
  put("w44444", "ui", { parentId: "w22222" });
  // What the orchestrator sees of the others in its project, and what an agent sees of its own.
  const others = async () => ((await app.agents.handle("w00000", "ls", {})) as { others: { name: string }[] }).others.map((w) => w.name);
  const children = async () => ((await app.agents.handle("w22222", "ls", {})) as { name: string }[]).map((w) => w.name);
  expect([await others(), await children()]).toEqual([["docs", "parent", "api", "ui"], ["api", "ui"]]);
  await app.workspaces.archive("w11111");
  await app.workspaces.archive("w33333");
  expect([await others(), await children()]).toEqual([["parent", "ui"], ["ui"]]);
  for (const command of ["rm", "read", "send"]) await expect(app.agents.handle("w22222", command, { name: "api", text: "x" })).rejects.toThrow("api is archived; it stays");
});

test("one archived while its host was away is stopped when that host is back", async () => {
  put("w11111", "api");
  await app.workspaces.archive("w11111");
  // Away: nothing could be stopped.
  expect(live("w11111").state).toBe("unreachable");
  const stopped: string[] = [];
  const engine = { list: async () => [{ name: "mindhead-w11111", labels: { [LABEL.role]: "workspace", [LABEL.workspace]: "w11111" }, running: true }], stop: async (name: string) => void stopped.push(name) };
  (app.hosts as any).engine = () => engine;
  (app.logins as any).tidy = async () => {};
  await app.workspaces.reconcile("local", engine as any);
  expect(stopped).toEqual(["mindhead-w11111-engine", "mindhead-w11111", "mindhead-w11111-gate"]);
  expect(live("w11111").state).toBe("stopped");
  // Only now it is known that it ran, so that is when it is noted.
  const starts = startsOf();
  expect(app.workspaces.unarchive("w11111")).toEqual({ started: true, cut: false });
  expect(starts).toEqual(["w11111"]);
});

/** Which ones are started from now on. Nothing comes up. */
function startsOf(): string[] {
  const starts: string[] = [];
  app.workspaces.start = async (id) => void starts.push(id);
  return starts;
}

test("brought back it is as it was: started if it ran, with a word about a turn that was cut short", async () => {
  const starts = startsOf();
  const said: string[] = [];
  for (const [id, state, agent] of [["w11111", "running", "working"], ["w22222", "running", "waiting"], ["w33333", "running", "idle"], ["w44444", "stopped", "none"]] as const) {
    put(id, id);
    host();
    app.workspaces.collect = async () => { throw new Error("no work"); };
    (app.workspaces as any).connect = () => ({ waitUp: async () => {} });
    Object.assign(live(id), { state, agent: { state: agent, since: 1 }, link: { hello: { ready: true }, close() {} } });
    await app.workspaces.archive(id);
    expect(live(id).state).toBe("stopped");
    const back = app.workspaces.unarchive(id);
    said.push(isBack(id, back));
    expect(app.workspaces.get(id)).not.toHaveProperty("archivedRunning");
    // It is back already, so there is nothing more to bring back.
    expect(app.workspaces.unarchive(id)).toEqual({});
  }
  expect(starts).toEqual(["w11111", "w22222", "w33333"]);
  expect(said).toEqual(["w11111 is back. The turn it was in was cut short.", "w22222 is back. The turn it was in was cut short.", "w33333 is back", "w44444 is back"]);
});

test("a turn that ends while its work is fetched isn't cut short", async () => {
  startsOf();
  put("w11111", "api");
  host();
  Object.assign(live("w11111"), { state: "running", agent: { state: "working", since: 1 }, link: { hello: { ready: true }, close() {} } });
  app.workspaces.collect = async () => { Object.assign(live("w11111"), { agent: { state: "idle", since: 2 } }); return { ref: "r", dirty: false, head: "a".repeat(40) }; };
  await app.workspaces.archive("w11111");
  expect(app.workspaces.unarchive("w11111")).toEqual({ started: true, cut: false });
});

test("one that is back can fail to start, and says so itself", async () => {
  put("w11111", "api");
  app.store.workspaces.put({ ...app.store.workspaces.get("w11111")!, archivedAt: 5, archivedRunning: { cut: false } });
  expect(app.workspaces.unarchive("w11111")).toMatchObject({ started: true });
  for (let i = 0; i < 1000 && live("w11111").state !== "error"; i++) await Bun.sleep(1);
  expect(app.workspaces.get("w11111")).toMatchObject({ state: "error", archivedAt: undefined });
  expect(app.workspaces.get("w11111").detail).toContain("offline");
});

test("a project or host with archived workspaces on it says so before it goes", async () => {
  put("w11111", "api");
  app.store.hosts.put({ id: "h11111", name: "Elsewhere", ssh: { target: "me@elsewhere" } });
  await app.workspaces.archive("w11111");
  await expect(app.removeProject(project.id)).rejects.toThrow("1 workspace(s) still belong to it, and 1 are archived: remove or bring back those too");
  const host = app.hosts.all().find((h) => h.name === "Elsewhere")!;
  app.store.workspaces.put({ ...app.store.workspaces.get("w11111")!, hostId: host.id });
  expect(() => app.hosts.remove(host.id)).toThrow("0 workspace(s) are still on it, and 1 are archived: remove or bring back those too");
  app.store.hosts.delete(host.id);
});

/** A host that says yes to everything, and remembers what it was asked. */
function host() {
  const started: string[] = [];
  const stopped: string[] = [];
  const engine = { start: async (name: string) => void started.push(name), stop: async (name: string) => void stopped.push(name) };
  (app.hosts as any).engine = () => engine;
  return { started, stopped };
}

test("archiving a running one: its work is fetched, its containers stop, its ports close", async () => {
  put("w11111", "api");
  const { stopped } = host();
  const now = (app.workspaces as any).live.get("w11111");
  now.state = "running";
  now.link = { hello: { ready: true }, close() {} };
  app.workspaces.collect = async () => ({ ref: "refs/mindhead/w11111/snapshot", dirty: true, head: "a".repeat(40) });
  app.forwards.start();
  const local = await app.forwards.to("w11111", 3000);
  expect(local).toBeNumber();
  expect(app.forwards.all()).toHaveLength(1);

  const { saved } = await app.workspaces.archive("w11111");
  expect(saved).toBe("refs/mindhead/w11111/snapshot");
  expect(stopped).toEqual(["mindhead-w11111-engine", "mindhead-w11111", "mindhead-w11111-gate"]);
  expect([now.state, now.link]).toEqual(["stopped", undefined]);
  // Closed as for a stopped one, and remembered for when it starts again.
  for (let i = 0; i < 5000 && app.forwards.all().length; i++) await Bun.sleep(1);
  expect(app.forwards.all()).toEqual([]);
  expect(app.store.forwards.all()).toMatchObject([{ workspaceId: "w11111", port: 3000 }]);
  app.forwards.stop();
});

test("archiving a stopped one starts it once more for its work, and goes on when that fails", async () => {
  put("w11111", "api");
  const { started, stopped } = host();
  putIn("w11111", "stopped");
  (app.workspaces as any).connect = () => ({ waitUp: async () => { throw new Error("it didn't answer"); } });
  expect(await app.workspaces.archive("w11111")).toEqual({});
  expect(started).toEqual(["mindhead-w11111"]);
  expect(stopped).toEqual(["mindhead-w11111-engine", "mindhead-w11111", "mindhead-w11111-gate"]);
  expect(live("w11111").state).toBe("stopped");
  expect(app.workspaces.get("w11111").archivedAt).toBeNumber();
});

test("the archived list: newest first, and a search looks at name, project and branch", () => {
  const projects = [project, { ...project, id: "p11111", name: "docs" }];
  const list = [
    { ...space("w11111", "api", { archivedAt: 20 }), projectId: "p11111", branch: "mindhead/fix-login" },
    { ...space("w22222", "ui", { archivedAt: 30 }), branch: "mindhead/ui" },
    { ...space("w33333", "api", { pinnedAt: 5 }), projectId: "p11111" },
    { ...space("w44444", "old", { archivedAt: 10, pinnedAt: 5 }) },
  ] as Workspace[];
  expect(archived(list, projects).map((w) => w.id)).toEqual(["w22222", "w11111", "w44444"]);
  expect(archived(list, projects, "docs").map((w) => w.id)).toEqual(["w11111"]);
  expect(archived(list, projects, "API docs").map((w) => w.id)).toEqual(["w11111"]);
  expect(archived(list, projects, "fix").map((w) => w.id)).toEqual(["w11111"]);
  expect(archived(list, projects, "mindhead/").map((w) => w.id)).toEqual(["w22222", "w11111", "w44444"]);
  expect(archived(list, projects, "nothing")).toEqual([]);
  expect(pinned(list).map((w) => w.id)).toEqual(["w33333"]);
});


test("a turn that failed is over, so archiving cuts none short", async () => {
  startsOf();
  put("w11111", "api");
  host();
  app.workspaces.collect = async () => { throw new Error("no work"); };
  (app.workspaces as any).connect = () => ({ waitUp: async () => {} });
  Object.assign(live("w11111"), { state: "running", agent: { state: "waiting", failed: true, since: 1 }, link: { hello: { ready: true }, close() {} } });
  await app.workspaces.archive("w11111");
  expect(app.workspaces.unarchive("w11111")).toEqual({ started: true, cut: false });
});
