import { afterEach, beforeEach, expect, test } from "bun:test";
import type { ProjectConfig, Task, WorkspaceConfig } from "../../src/shared/types.ts";
import { crewOf } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "w00000", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const agent = (id: string, name: string, model?: string): WorkspaceConfig => ({ ...lead, id, name, role: undefined, parentId: lead.id, model });

// Never started: nothing here touches an engine.
let app: ControllerType;
beforeEach(() => { app = new Controller(); app.store.projects.put(project); app.store.workspaces.put(lead); });
afterEach(() => {
  for (const c of [app.store.tasks, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  for (const name of ["MINIMAX_API_KEY", "ANTHROPIC_API_KEY"]) app.secrets.delete("all", name);
  app.store.close();
});
const o = () => app.orchestrators;
const crew = () => crewOf(app.project(project.id));
const told = () => app.store.messages.all().map((m) => m.text);
// Each change is written to the database, which takes its time on some machines.
const SLOW = 30_000;

test("nothing said means any model that the logins can serve, as before", () => {
  expect(crew().allowedModels).toBeUndefined();
  expect(o().plan(lead, { brief: "a", model: "haiku" }).model).toBe("haiku");
  expect(o().plan(lead, { brief: "b", model: "sonnet" }).model).toBe("sonnet");
  expect(o().plan(lead, { brief: "c" }).model).toBeUndefined();
}, SLOW);

test("a person narrows the models down per harness, and the orchestrator is told what it may use", async () => {
  o().update(project.id, { harnesses: ["claude", "codex"], allowedModels: { claude: ["sonnet", "opus"] } });
  expect(crew().allowedModels).toEqual({ claude: ["sonnet", "opus"] });
  expect(o().plan(lead, { brief: "a", model: "opus" }).model).toBe("opus");
  const refusal = "isn't one of the models this project lets you use with Claude Code: sonnet, opus";
  expect(() => o().plan(lead, { brief: "b", model: "haiku" })).toThrow(`"haiku" ${refusal}`);
  expect(() => o().plan(lead, { brief: "b", model: "minimax/MiniMax-M4" })).toThrow(`"minimax/MiniMax-M4" ${refusal}`);
  // What it asks for itself goes through the same door as what it plans with.
  expect(app.agents.handle(lead.id, "spawn", { prompt: "b", model: "haiku" })).rejects.toThrow(`"haiku" ${refusal}`);
  expect((await app.agents.handle(lead.id, "spawn", { prompt: "b", name: "spawned", model: "sonnet" })) as { task: string }).toMatchObject({ task: "spawned" });
  // The harness still has to be one it may use, and another harness keeps all its models.
  expect(() => o().plan(lead, { brief: "d", harness: "gemini" })).toThrow('"gemini" isn\'t one of the harnesses this project lets you use: claude, codex');
  expect(o().plan(lead, { brief: "e", harness: "codex", model: "gpt-6.3-astra" }).model).toBe("gpt-6.3-astra");
  // Its own model is the person's choice, whatever its agents may have.
  o().update(project.id, { model: "haiku" });
  expect(crew().model).toBe("haiku");
}, SLOW);

test("a model is named the way its harness names it, and only one that can be had is kept", () => {
  app.secrets.set("all", "MINIMAX_API_KEY", "mm");
  o().update(project.id, { allowedModels: { claude: ["minimax", "sonnet", "sonnet"] } });
  expect(crew().allowedModels).toEqual({ claude: ["minimax/MiniMax-M4", "sonnet"] });
  expect(o().plan(lead, { brief: "a", model: "minimax" }).model).toBe("minimax/MiniMax-M4");
  expect(o().plan(lead, { brief: "b", model: "minimax/MiniMax-M4" }).model).toBe("minimax/MiniMax-M4");
  // Nothing left for a harness is the same as nothing said.
  o().update(project.id, { allowedModels: { claude: [] } });
  expect(crew().allowedModels).toEqual({});
  expect(o().plan(lead, { brief: "c", model: "haiku" }).model).toBe("haiku");
  // A harness that can't be told which model to use can't have a list, and neither can one that isn't there.
  expect(() => o().update(project.id, { allowedModels: { crush: ["gpt-6.3-astra"] } })).toThrow("can't be told which model to use");
  expect(() => o().update(project.id, { allowedModels: { nope: ["x"] } })).toThrow("no harness");
  expect(() => o().update(project.id, { allowedModels: { claude: "opus" } as never })).toThrow("have to be a list");
}, SLOW);

test("without a model a task gets the usual one if that is allowed, otherwise the first allowed", () => {
  o().update(project.id, { models: { claude: "opus" }, allowedModels: { claude: ["sonnet", "opus"] } });
  expect(o().plan(lead, { brief: "a" }).model).toBe("opus");
  // The usual one isn't allowed any more.
  o().update(project.id, { models: { claude: "haiku" } });
  expect(o().plan(lead, { brief: "b" }).model).toBe("sonnet");
  // Nothing was picked for the harness, and the harness has no model to fall back on.
  o().update(project.id, { models: {}, allowedModels: { claude: ["haiku", "opus"] } });
  expect(o().plan(lead, { brief: "c" }).model).toBe("haiku");
  // The project's own model is the usual one for the project's harness.
  app.updateProject(project.id, { defaults: { model: "opus" } as never });
  expect(o().plan(lead, { brief: "d" }).model).toBe("opus");
  o().update(project.id, { allowedModels: { claude: ["fable"] } });
  expect(o().plan(lead, { brief: "e" }).model).toBe("fable");
  // A list that came in around the controller is read the same way.
  app.store.projects.put({ ...app.project(project.id), orchestrator: { ...app.project(project.id).orchestrator, allowedModels: { claude: ["opus"] } } });
  expect(o().plan(lead, { brief: "f", model: "opus" }).model).toBe("opus");
  expect(() => o().plan(lead, { brief: "g", model: "fable" })).toThrow("isn't one of the models");
}, SLOW);

test("a task that is waiting doesn't start on what is no longer allowed", async () => {
  const made: { name: string; harness: string; model?: string }[] = [];
  (app.hosts as any).all = () => [{ id: "local", name: "This machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  (app.workspaces as any).get = () => ({ state: "running", agent: { state: "idle", since: 0 } });
  (app.workspaces as any).collect = async () => ({ head: "abc" });
  (app.workspaces as any).create = async (p: { name: string; harness: string; model?: string }) => { made.push(p); return { id: `w-${p.name}` }; };
  o().update(project.id, { harnesses: ["claude", "codex"], allowedModels: { claude: ["sonnet", "opus"] } });
  const api = o().plan(lead, { brief: "a", name: "api", model: "opus" });
  const ui = o().plan(lead, { brief: "b", name: "ui", harness: "codex" });
  const late = o().plan(lead, { brief: "c", name: "late", model: "opus", after: ["api"] });
  const docs = o().plan(lead, { brief: "d", name: "docs" });
  // The person takes opus away, and Codex with it, while all four wait.
  o().update(project.id, { harnesses: ["claude"], allowedModels: { claude: ["sonnet"] } });
  await (o() as any).dispatch(lead);
  const state = (t: Task) => app.store.tasks.get(t.id)!;
  expect([state(api).state, state(api).note]).toEqual(["failed", '"opus" isn\'t one of the models this project lets you use with Claude Code: sonnet']);
  expect([state(ui).state, state(ui).note]).toEqual(["failed", '"codex" isn\'t one of the harnesses this project lets you use: claude']);
  // It doesn't wait for its turn to hear of it, and is told what it can do.
  expect(told()).toEqual([
    'api can\'t start: "opus" isn\'t one of the models this project lets you use with Claude Code: sonnet\nStart it over with "mindhead retry api --harness h --model m" on what "mindhead status" lists, or drop it with "mindhead rm api".',
    'ui can\'t start: "codex" isn\'t one of the harnesses this project lets you use: claude\nStart it over with "mindhead retry ui --harness h --model m" on what "mindhead status" lists, or drop it with "mindhead rm ui".',
    'late can\'t start: "opus" isn\'t one of the models this project lets you use with Claude Code: sonnet\nStart it over with "mindhead retry late --harness h --model m" on what "mindhead status" lists, or drop it with "mindhead rm late".',
  ]);
  // One that asked for no model gets an allowed one, and only that one is started.
  expect(made).toMatchObject([{ name: "docs", harness: "claude", model: "sonnet" }]);
  expect(state(docs).state).toBe("running");
  // Starting over takes the same way out as planning.
  const now = (name: string) => o().task(project.id, name);
  expect(o().retry(lead, now("api"), {})).rejects.toThrow("isn't one of the models this project lets you use with Claude Code: sonnet");
  expect(o().retry(lead, now("ui"), {})).rejects.toThrow("isn't one of the harnesses");
  expect(await o().retry(lead, now("api"), { model: "sonnet" })).toMatchObject({ state: "waiting", harness: "claude", model: "sonnet" });
  expect(await o().retry(lead, now("ui"), { harness: "claude" })).toMatchObject({ state: "waiting", harness: "claude", model: "sonnet" });
}, SLOW);

test("a list that changes while a task is being started is still obeyed", async () => {
  const made: { name: string; model?: string }[] = [];
  (app.hosts as any).all = () => [{ id: "local", name: "This machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  (app.workspaces as any).get = () => ({ state: "running", agent: { state: "idle", since: 0 } });
  (app.workspaces as any).create = async (p: { name: string; model?: string }) => { made.push(p); return { id: `w-${p.name}` }; };
  o().update(project.id, { allowedModels: { claude: ["sonnet", "opus"] } });
  const one = o().plan(lead, { brief: "a", name: "one", model: "opus" });
  // The person takes opus away while Mindhead is still getting the branch to start from.
  (app.workspaces as any).collect = async () => { o().update(project.id, { allowedModels: { claude: ["sonnet"] } }); return { head: "abc" }; };
  await (o() as any).dispatch(lead);
  expect(made).toEqual([]);
  expect(app.store.tasks.get(one.id)).toMatchObject({ state: "waiting", failures: 1 });
  // And the second try, which it gets by itself, is told why.
  (app.workspaces as any).collect = async () => ({ head: "abc" });
  await (o() as any).dispatch(lead);
  expect(made).toEqual([]);
  expect(app.store.tasks.get(one.id)).toMatchObject({ state: "failed", note: '"opus" isn\'t one of the models this project lets you use with Claude Code: sonnet' });
  expect(told()).toHaveLength(1);
}, SLOW);

test("an agent without a task isn't taken on when it runs on what isn't allowed", () => {
  o().update(project.id, { allowedModels: { claude: ["sonnet"] } });
  app.store.workspaces.put(agent("w11111", "api", "opus"));
  app.store.workspaces.put(agent("w22222", "ui", "sonnet"));
  // With a list, one that the harness picked can't be vouched for.
  app.store.workspaces.put(agent("w33333", "docs"));
  app.store.workspaces.put({ ...agent("w44444", "legacy", "opus"), harness: "codex" });
  (o() as any).recover(lead);
  expect(o().tasks(project.id).map((t) => [t.name, t.workspaceId])).toEqual([["ui", "w22222"]]);
  // Nothing said: all of them, as before.
  o().update(project.id, { harnesses: ["claude", "codex"], allowedModels: {} });
  (o() as any).recover(lead);
  expect(o().tasks(project.id).map((t) => t.name).toSorted()).toEqual(["api", "docs", "legacy", "ui"]);
}, SLOW);

test("status lists only what is allowed, and the one they start with among it", async () => {
  type Status = { agents: { harnesses: { id: string; model?: string; models?: Record<string, string>; more?: string[] }[] } };
  app.secrets.set("all", "MINIMAX_API_KEY", "mm");
  app.secrets.set("all", "ANTHROPIC_API_KEY", "ant");
  const all = (await app.agents.handle(lead.id, "status", {})) as Status;
  expect(Object.keys(all.agents.harnesses[0]!.models!)).toEqual(["opus", "sonnet", "haiku", "fable", "minimax/MiniMax-M4"]);
  expect(all.agents.harnesses[0]!.model).toBeUndefined();

  o().update(project.id, { harnesses: ["claude", "opencode"], models: { claude: "opus" }, allowedModels: { claude: ["sonnet", "minimax"], opencode: ["openrouter/anthropic/claude-3.5", "minimax/MiniMax-M4"] } });
  const some = (await app.agents.handle(lead.id, "status", {})) as Status;
  const [claude, opencode] = some.agents.harnesses;
  // The usual one isn't allowed, so the first allowed is the default.
  expect([claude!.model, Object.keys(claude!.models!)]).toEqual(["sonnet", ["sonnet", "minimax/MiniMax-M4"]]);
  // One that a person allowed by its name is named all the same.
  expect([opencode!.model, Object.keys(opencode!.models!)]).toEqual(["openrouter/anthropic/claude-3.5", ["openrouter/anthropic/claude-3.5", "minimax/MiniMax-M4"]]);
  expect(opencode!.models!["openrouter/anthropic/claude-3.5"]).toBe("At OpenRouter. Mindhead knows nothing more about it.");
  expect([claude!.more, opencode!.more]).toEqual([undefined, undefined]);
  expect(o().hasChoice(project.id)).toBe(true);
  o().update(project.id, { harnesses: ["claude"], allowedModels: { claude: ["sonnet"] } });
  expect(o().hasChoice(project.id)).toBe(false);
}, SLOW);
