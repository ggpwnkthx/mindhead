/** What an OpenRouter key may use narrows what is shown. It refuses nothing, and nobody who works waits for it. */

import { afterEach, beforeEach, expect, setSystemTime, spyOn, test } from "bun:test";
import { digest } from "../../src/core/about.ts";
import { modelsFor, usualModel } from "../../src/core/allowed.ts";
import { Controller } from "../../src/core/controller.ts";
import { modelHits } from "../../src/guest/cli.ts";
import { type Crew, crewOf, type ModelHits, type ProjectConfig, type WorkspaceConfig } from "../../src/shared/types.ts";

const project: ProjectConfig = { id: "pkeys00", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "opencode", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask", orchestrator: { harnesses: ["opencode"] } };
const lead: WorkspaceConfig = { id: "wkeys00", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "opencode", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const model = { tool_call: true, release_date: "2026-12-01", cost: { input: 1, output: 2 }, limit: { context: 200_000 } };
const models = Object.fromEntries(["z-ai/glm-5.4", "z-ai/glm-5.3-flash", "anthropic/claude-opus-5.6", ...Array.from({ length: 70 }, (_, i) => `maker/m-${i}`)].map((id) => [id, model]));
const LISTED = "openrouter/z-ai/glm-5.4", LACKING = "openrouter/z-ai/glm-5.3-flash";
const REMARK = `The OpenRouter key may not allow ${LACKING}: OpenRouter's list for this key doesn't have it.`;
const SLOW = 30_000;

// Never started: nothing here touches an engine.
let app: Controller;
let answer: () => Promise<Response>;
let request: { mockRestore(): void; mock: { calls: unknown[][] } };
let made: { name: string; model?: string }[];
beforeEach(() => {
  answer = async () => Response.json({ data: [{ id: "z-ai/glm-5.4", canonical_slug: "z-ai/glm-5.4-20261201" }] });
  request = spyOn(globalThis, "fetch").mockImplementation(Object.assign(() => answer(), { preconnect: fetch.preconnect }));
  app = new Controller();
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  (app.about as any).catalog = digest({ openrouter: { models } }, 7);
  app.secrets.set("all", "OPENROUTER_API_KEY", "key");
  made = [];
  (app.hosts as any).all = () => [{ id: "local", name: "This machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  (app.workspaces as any).get = () => ({ state: "running", agent: { state: "idle", since: 0 } });
  (app.workspaces as any).collect = async () => ({ head: "abc" });
  (app.workspaces as any).create = async (p: { name: string; model?: string }) => { made.push(p); return { id: `w-${p.name}`, name: p.name }; };
});
afterEach(() => {
  setSystemTime();
  request.mockRestore();
  for (const c of [app.store.tasks, app.store.messages, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  app.secrets.delete("all", "OPENROUTER_API_KEY");
  app.store.close();
});
const at = (harness = "opencode") => ({ harness, projectId: project.id, hostId: "local" });
const catalog = (harness?: string) => app.logins.catalog(at(harness));
const update = (patch: Partial<Crew>) => app.orchestrators.update(project.id, patch);
const crew = () => crewOf(app.project(project.id));
const plan = (name: string, more: object = {}) => app.orchestrators.plan(lead, { brief: "x", name, ...more });
const dispatch = () => (app.orchestrators as any).dispatch(lead) as Promise<void>;
const task = (name: string) => app.orchestrators.task(project.id, name);
const told = () => app.store.messages.all().map((m) => m.text);
const ask = (command: string, params: object = {}) => app.agents.handle(lead.id, command, params) as Promise<any>;
const hangs = () => { answer = () => new Promise(() => {}); };

test("1: a waiting task whose model the key doesn't list starts, and so does the other", async () => {
  plan("one", { model: LACKING });
  plan("two", { model: LISTED });
  await catalog();
  await dispatch();
  expect(made.map((m) => [m.name, m.model])).toEqual([["one", LACKING], ["two", LISTED]]);
}, SLOW);

test("1: nor does a usual model, or a whole list, that the key lacks keep any from starting", async () => {
  update({ models: { opencode: LACKING } });
  plan("usual");
  await catalog();
  await dispatch();
  update({ allowedModels: { opencode: [LACKING] } });
  plan("picked");
  await dispatch();
  expect(made.map((m) => m.name)).toEqual(["usual", "picked"]);
  expect(made[1]!.model).toBe(LACKING);
}, SLOW);

test("1: whatever throws for one task is told, and the others go on", async () => {
  for (const name of ["held", "placed", "fine"]) plan(name);
  const o = app.orchestrators as any;
  const { held, place } = o;
  o.held = (t: { name: string }, c: Crew) => { if (t.name === "held") throw new Error("no such service"); return held.call(o, t, c); };
  o.place = (l: unknown, t: { name: string }, c: Crew) => { if (t.name === "placed") throw new Error("no such host"); return place.call(o, l, t, c); };
  await dispatch();
  expect(made.map((m) => m.name)).toEqual(["fine"]);
  expect(["held", "placed", "fine"].map((n) => [task(n).state, task(n).note])).toEqual([["failed", "no such service"], ["failed", "no such host"], ["running", undefined]]);
  expect(told()).toHaveLength(2);
  expect(told()[0]).toStartWith("held couldn't be started:\n");
  expect(told()[0]).toContain("no such service");
  expect(told()[0]).toContain("mindhead retry held");
  // It is news once, and starting it over works.
  await dispatch();
  expect(told()).toHaveLength(2);
  o.held = held;
  await app.orchestrators.retry(lead, task("held"), {});
  await dispatch();
  expect(task("held").state).toBe("running");
}, SLOW);

test("1: not even a failure that can't be told stops the others", async () => {
  for (const name of ["bad", "fine"]) plan(name);
  const o = app.orchestrators as any;
  const { held } = o, { tell } = app.messenger;
  o.held = (t: { name: string }, c: Crew) => { if (t.name === "bad") throw new Error("broken"); return held.call(o, t, c); };
  app.messenger.tell = () => { throw new Error("no messages"); };
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    await dispatch();
    expect(log).toHaveBeenCalledTimes(1);
  } finally { log.mockRestore(); app.messenger.tell = tell; }
  expect(made.map((m) => m.name)).toEqual(["fine"]);
}, SLOW);

test("2: a name that OpenRouter takes is taken before and after the check", async () => {
  const opus = "openrouter/anthropic/claude-opus-5.6";
  const names = [`${opus}[1m]`, `${opus}:online`, `${opus}:exacto`, `${opus}:nitro@preset/y`, `${opus}-20261221`, "openrouter/anthropic/claude-5.6-opus", LACKING];
  const wanted = () => ["claude", "opencode"].flatMap((harness) => names.map((m) => app.logins.wanted({ ...at(harness), model: m })));
  expect(wanted()).toEqual([...names, ...names]);
  answer = async () => Response.json({ data: [{ id: "anthropic/claude-opus-5.6", canonical_slug: "anthropic/claude-opus-5.6-20261221" }] });
  await catalog();
  expect(wanted()).toEqual([...names, ...names]);
  // What only says how it is served, and the dated name, are no reason for a remark. What may be another model is.
  expect(names.map((m) => !!app.logins.unlisted(project.id, m))).toEqual([false, false, false, false, false, true, true]);
  expect(app.logins.unlisted(project.id, `${opus}:free`)?.id).toBe("openrouter");
});

test("3: the assessor stays within what a person allowed, also when the key lists none of it", async () => {
  update({ harnesses: ["claude"], allowedModels: { claude: [LACKING] } });
  await catalog("claude");
  expect(modelsFor(app, project, crew(), "claude", "local")).toEqual([LACKING]);
  expect(usualModel(app, project, crew(), "claude", "local")).toBe(LACKING);
  expect(app.assessments.assessor(project.id)).toEqual({ harness: "claude", model: LACKING });
});

test("4: a listed model that the key stopped allowing doesn't block other edits", async () => {
  update({ allowedModels: { opencode: [LACKING] } });
  await catalog();
  update({ allowedModels: { opencode: [LACKING, LISTED] }, models: { opencode: LACKING }, model: LACKING, assessor: { harness: "claude", model: LACKING } });
  expect(crew()).toMatchObject({ allowedModels: { opencode: [LACKING, LISTED] }, models: { opencode: LACKING }, model: LACKING, assessor: { model: LACKING } });
});

test("5: a failure is asked again when the list is opened again, an answer isn't", async () => {
  const good = answer, start = Date.now();
  setSystemTime(start);
  answer = async () => new Response("", { status: 500 });
  // One look at several harnesses asks once.
  expect((await catalog("opencode"))[0]!.notice).toContain("Couldn’t check");
  expect((await catalog("claude"))[0]!.notice).toContain("Couldn’t check");
  expect(request.mock.calls).toHaveLength(1);
  answer = good;
  setSystemTime(start + 5000);
  expect((await catalog())[0]!.models.map((m) => m.id)).toEqual([LISTED]);
  setSystemTime(start + 60_000);
  await catalog();
  expect(request.mock.calls).toHaveLength(2);

  answer = async () => { throw new Error("offline"); };
  const endpoints = () => app.logins.endpoints(at(), LISTED);
  expect(await endpoints()).toBeNull();
  answer = async () => Response.json({ data: { endpoints: [{ provider_name: "Z.AI" }] } });
  setSystemTime(start + 65_000);
  expect((await endpoints())!.map((e) => e.name)).toEqual(["Z.AI"]);
});

test("6: status, spawn and retry don't wait for OpenRouter", async () => {
  hangs();
  const within = <T>(job: Promise<T>) => Promise.race([job, Bun.sleep(5000).then(() => { throw new Error("it waited"); })]);
  await within(ask("status"));
  expect(request.mock.calls).toHaveLength(1);
  // Nothing is known, so nothing is said.
  expect((await within(ask("spawn", { prompt: "x", name: "api", model: LACKING }))).note).toBeUndefined();
  (app.orchestrators as any).put(task("api").id, { state: "failed" });
  await within(ask("retry", { name: "api" }));
  expect(task("api").state).toBe("waiting");
}, SLOW);

test("6: an old answer holds while the next one is on its way", async () => {
  const start = Date.now();
  setSystemTime(start);
  await catalog();
  setSystemTime(start + 10 * 60_000);
  hangs();
  app.logins.checkModels(project.id);
  expect(request.mock.calls).toHaveLength(2);
  expect(app.logins.models(at()).browse![0]!.count).toBe(1);
});

test("spawn and retry say in one line that the key may not allow a model, and do it", async () => {
  await catalog();
  expect(await ask("spawn", { prompt: "x", name: "api", model: LACKING })).toMatchObject({ task: "api", note: REMARK });
  expect((await ask("spawn", { prompt: "x", name: "ui", model: `${LISTED}:nitro` })).note).toBeUndefined();
  (app.orchestrators as any).put(task("api").id, { state: "failed" });
  expect((await ask("retry", { name: "api" })).note).toBe(REMARK);
}, SLOW);

test("what is offered stays narrowed, with the same count everywhere", async () => {
  expect(app.logins.models(at()).browse![0]!.count).toBe(73);
  const [s] = await catalog();
  expect([s!.models.length, s!.notice]).toEqual([1, "The OpenRouter key limits OpenCode to 1 of 73 models."]);
  expect(app.logins.models(at())).toMatchObject({ browse: [{ count: 1 }], many: ["OpenRouter lets this key use 1 of 73 models of many makers, named openrouter/<maker>/<model>"] });
  const found = await ask("models", { query: "glm" }) as ModelHits;
  expect(found.models.map((m) => m.id)).toEqual([LISTED]);
  expect(modelHits(found)).toContain("limits OpenCode to 1 of 73");
  update({ allowedModels: { opencode: [LACKING, LISTED] } });
  const [h] = (await ask("status")).agents.harnesses;
  expect(Object.keys(h.models)).toEqual([LISTED]);
  expect(h.notShown).toBe("1 of the 2 models allowed here: the project's key may not allow it");
});
