/** Skills that an orchestrator gives to one task: who may, what is delivered, and what it hears when that fails. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import type { ProjectConfig, Task, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import { skillsIn } from "../../src/web/skills-data.ts";
import { demoState } from "../../src/demo/state.ts";
import { parseRoute } from "../../src/web/route.ts";
import { standIn } from "./fake-store.ts";

const shown = demoState();
standIn({ useApp: () => shown, useRoute: () => parseRoute("#/w/w_checkout/environment"), usePrefs: () => ({}), since: () => "", progress: () => "" });
const { AgentEnvironment } = await import("../../src/web/agent/environment.tsx");
const { details, library, past, pickedSkills } = await import("../../src/guest/cli.ts");
const { Controller } = await import("../../src/core/controller.ts");
const { briefing } = await import("../../src/core/orchestrators.ts");

const project: ProjectConfig = { id: "pskill", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask", orchestrator: { harnesses: ["claude", "codex", "shell"] } };
const lead: WorkspaceConfig = { id: "wskill0", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const worker = (id: string, more: Partial<WorkspaceConfig> = {}): WorkspaceConfig => ({ ...lead, id, name: id, role: undefined, parentId: lead.id, ...more });
const files = (name: string, body = "x") => ({ "SKILL.md": Buffer.from(`---\nname: ${name}\ndescription: How to do\n  ${name}.\n---\n${body}\n`).toString("base64") });

let app: ControllerType;
let plans: Record<string, string[][]>;
/** What a workspace answers to a plan. */
let answer: (ids: string[]) => { need: string[]; skipped: string[] };
beforeEach(() => {
  app = new Controller();
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  plans = {};
  answer = () => ({ need: [], skipped: [] });
  const { workspaces } = app as any;
  workspaces.get = (id: string) => ({ ...app.store.workspaces.get(id), state: "running", agent: { state: "working", since: Date.now() }, terminals: [], ports: [] });
  workspaces.all = () => app.store.workspaces.all().map((w) => workspaces.get(w.id));
  workspaces.link = (id: string) => ({ call: async (method: string, p: any) => {
    if (method !== "skill.plan") return { skipped: [] };
    const ids = p.skills.map((s: { id: string }) => s.id).sort();
    (plans[id] ??= []).push(ids);
    return answer(ids);
  } });
  workspaces.remove = async (id: string) => { app.store.workspaces.delete(id); return {}; };
  workspaces.collect = async () => ({ head: "a".repeat(40), dirty: false });
  app.skills.put({ files: files("shared") });
  app.skills.put({ files: { ...files("browser"), "run.sh": "" }, exec: ["run.sh"], projects: [] });
  app.skills.put({ files: files("elsewhere"), projects: [] });
});
afterEach(async () => {
  await settled();
  for (const c of [app.store.tasks, app.store.workspaces, app.store.projects, app.store.messages, app.store.skills, app.store.inbox]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

const settled = () => Promise.allSettled(app.skills["giving"].values());
const ask = (command: string, params: object = {}, id = lead.id) => app.agents.handle(id, command, params) as Promise<any>;
const task = (name: string) => app.orchestrators.task(project.id, name);
const told = () => app.store.messages.all().map((m) => m.text);
const watch = (name: string) => (app.orchestrators as any).watch(lead, task(name));
/** A planned task whose agent is at work, with its workspace made as a start makes it. */
function atWork(name: string, skills?: string[]): Task {
  const t = app.orchestrators.plan(lead, { brief: "x", name, skills });
  app.store.workspaces.put(worker(`w${name}`, { skills: t.skills, prompt: briefing(t) }));
  return app.store.tasks.put({ ...t, state: "running", workspaceId: `w${name}` });
}

test("an orchestrator may give any skill of the library, and an unknown one or a harness without skills is refused at planning", async () => {
  expect(await ask("spawn", { prompt: "x", name: "ui", skills: ["elsewhere", "browser", "browser"] })).toMatchObject({ task: "ui", skills: ["browser", "elsewhere"] });
  expect(task("ui").skills).toEqual(["browser", "elsewhere"]);
  expect(task("ui").history![0]!.detail).toMatchObject({ skills: ["browser", "elsewhere"] });
  await expect(ask("spawn", { prompt: "x", name: "no", skills: ["nope", "neither"] })).rejects.toThrow('there is no skill "neither" or "nope" in the library; see mindhead skill ls');
  await expect(ask("spawn", { prompt: "x", name: "no", skills: ["a/b/c"] })).rejects.toThrow('there is no skill "a/b/c" in the public repositories this project may use');
  await expect(ask("spawn", { prompt: "x", name: "no", harness: "shell", skills: ["browser"] })).rejects.toThrow("Shell only has no skills folder");
  await expect(ask("spawn", { prompt: "x", name: "no", skills: "browser" })).rejects.toThrow("as a list");
  expect(app.orchestrators.tasks(project.id).map((t) => t.name)).toEqual(["ui"]);
  expect((await ask("spawn", { prompt: "x", name: "bare" })).skills).toBeUndefined();
  expect(await ask("skills")).toEqual([
    { name: "browser", description: "How to do browser.", runs: true }, { name: "elsewhere", description: "How to do elsewhere.", runs: false }, { name: "shared", description: "How to do shared.", runs: false },
  ]);
});

test("no other agent can give skills or see the library, and nobody can give one to an agent that runs", async () => {
  app.store.workspaces.put(worker("wmine", { parentId: undefined }));
  atWork("ui");
  for (const id of ["wmine", "wui"]) {
    await expect(ask("spawn", { prompt: "x", skills: ["browser"] }, id)).rejects.toThrow("only the project's orchestrator gives skills");
    await expect(ask("skills", {}, id)).rejects.toThrow("only the project's orchestrator picks skills");
    await expect(ask("skill.find", { query: "browser" }, id)).rejects.toThrow("only the project's orchestrator");
    await expect(ask("skill.show", { name: "browser" }, id)).rejects.toThrow("only the project's orchestrator");
    await expect(ask("retry", { name: "ui", skills: ["browser"] }, id)).rejects.toThrow("is for a project's orchestrator");
  }
  app.queue.say = async () => "sent";
  await ask("send", { name: "ui", text: "Go on", skills: ["browser"] });
  expect([task("ui").skills, app.store.workspaces.get("wui")!.skills]).toEqual([undefined, undefined]);
});

test("one plan has the project's skills and the task's own, and the other agents get only the project's", async () => {
  atWork("ui", ["browser"]);
  atWork("api");
  for (const id of ["wui", "wapi"]) await app.skills.give(id);
  expect(plans).toMatchObject({ wui: [["browser", "shared"]], wapi: [["shared"]] });
  expect(app.skills.skillsFor(app.workspaces.config("wui")).find((s) => s.id === "browser")).toMatchObject({ rev: expect.any(String), files: { "run.sh": "" }, exec: ["run.sh"] });
  // One that is shared as well is named once.
  app.skills.update("browser", { projects: "all" });
  await settled();
  expect(plans.wui!.at(-1)).toEqual(["browser", "shared"]);
  // Taken from the project it stays with the task.
  app.skills.update("browser", { projects: [] });
  await settled();
  expect([plans.wui!.at(-1), plans.wapi!.at(-1)]).toEqual([["browser", "shared"], ["shared"]]);
});

test("a changed skill reaches the running agent, and the orchestrator hears once of one that is deleted", async () => {
  atWork("ui", ["browser"]);
  await app.skills.give("wui");
  watch("ui");
  expect(told()).toEqual([]);
  app.skills.put({ files: files("browser", "new") });
  await settled();
  expect(plans.wui).toHaveLength(2);
  app.skills.remove("browser");
  // Not while the delivery is under way: it may still go well.
  watch("ui");
  expect(told()).toEqual([]);
  await settled();
  watch("ui"); watch("ui");
  expect(plans.wui!.at(-1)).toEqual(["shared"]);
  expect(told()).toHaveLength(1);
  expect(told()[0]).toStartWith("ui (workspace wui)'s agent hasn't got a skill that you gave it:\n> browser: it isn't in the library any more\n");
  expect(task("ui").history!.at(-1)).toMatchObject({ what: "told", detail: { about: "skills" } });
  const show = await ask("show", { name: "ui", history: true });
  expect(details(show)).toContain("claude, skill browser\nIts agent hasn't got:\n> browser: it isn't in the library any more\n");
  expect(past(show)).toMatch(/planned by the orchestrator: claude, with the skill browser\n/);
  // It comes back under its name: the agent has it again, and losing it once more is news.
  app.skills.put({ files: files("browser"), projects: [] });
  await settled();
  watch("ui");
  expect([plans.wui!.at(-1), task("ui").lacking]).toEqual([["browser", "shared"], undefined]);
  app.skills.remove("browser");
  await settled();
  watch("ui");
  expect(told()).toHaveLength(2);
});

test("a folder in the way and a failed delivery are told, and a restart of Mindhead doesn't tell them again", async () => {
  atWork("ui", ["browser"]);
  answer = (ids) => ({ need: [], skipped: ids });
  await app.skills.give("wui");
  watch("ui");
  // The shared one is in the way as well, but that is the person's, on its card.
  expect(told()).toHaveLength(1);
  expect(told()[0]).toContain("> browser: move the workspace's own browser out of the skills folder\n");
  expect(told()[0]).not.toContain("shared");
  expect(app.skills.get("shared").missing).toHaveLength(1);
  app.skills["problems"].clear();
  watch("ui");
  expect(task("ui").lacking).toBeDefined();
  await app.skills.give("wui");
  watch("ui");
  expect(told()).toHaveLength(1);
  answer = () => { throw new Error("no space left on device"); };
  await expect(app.skills.give("wui")).rejects.toThrow();
  watch("ui");
  expect(told().at(-1)).toContain("> browser: no space left on device\n");
});

test("retry keeps the skills, replaces them or drops them", async () => {
  const retry = async (p: object) => { app.store.tasks.put({ ...task("ui"), state: "failed", workspaceId: undefined, lacking: { browser: "x" } }); return ask("retry", { name: "ui", ...p }); };
  atWork("ui", ["browser"]);
  expect((await retry({})).skills).toEqual(["browser"]);
  expect(task("ui").lacking).toBeUndefined();
  expect((await retry({ skills: ["shared", "elsewhere"] })).skills).toEqual(["elsewhere", "shared"]);
  expect(task("ui").history!.at(-1)).toMatchObject({ what: "retried", detail: { skills: ["elsewhere", "shared"] } });
  await expect(retry({ skills: ["nope"] })).rejects.toThrow('no skill "nope" in the library; see mindhead skill ls');
  // What it keeps has to work as well, and nothing is thrown away before that is clear.
  await expect(retry({ harness: "shell" })).rejects.toThrow("none with --no-skills");
  app.skills.remove("elsewhere");
  await expect(retry({})).rejects.toThrow('no skill "elsewhere" in the library; see mindhead skill ls. ui keeps its skills unless you name others with --skill, or none with --no-skills');
  expect(task("ui")).toMatchObject({ state: "failed", skills: ["elsewhere", "shared"] });
  expect((await retry({ skills: [] })).skills).toBeUndefined();
  expect(task("ui").skills).toBeUndefined();
});

test("the skills go into the workspace with the start, and the briefing is the same each time", async () => {
  let made: any;
  (app.hosts as any).all = () => [{ id: "local", name: "this machine", state: "online", facts: { cpus: 4, nesting: { ok: true } } }];
  (app.workspaces as any).create = async (p: any) => { made = p; app.store.workspaces.put(worker("wnew", { name: p.name, skills: p.skills, prompt: p.prompt })); return app.store.workspaces.get("wnew"); };
  app.orchestrators.plan(lead, { brief: "Test it", name: "ui", skills: ["shared", "browser"] });
  await (app.orchestrators as any).dispatch(lead);
  expect(made.skills).toEqual(["browser", "shared"]);
  expect(made.prompt).toStartWith("Test it\n\n(For this task you have skills of your own, where your harness looks for them: browser, shared.");
  expect(briefing({ name: "ui", brief: "x" })).toStartWith("x\n\n(You are one of several agents");
  // Mindhead ended before it wrote the workspace down with the task. Not even a deleted skill changes the text.
  app.store.tasks.put({ ...task("ui"), workspaceId: undefined });
  app.skills.remove("browser");
  (app.orchestrators as any).reclaim(lead);
  expect(task("ui")).toMatchObject({ workspaceId: "wnew", skills: ["browser", "shared"] });
});

test("the skills outlast adoption, by a Mindhead that lost its tasks or never had them", () => {
  app.store.workspaces.put(worker("wlost", { skills: ["browser"], prompt: "x" }));
  (app.orchestrators as any).recover(lead);
  expect(task("wlost").skills).toEqual(["browser"]);
  const { prompt: _, ...rest } = worker("wfound0", { name: "found", branch: "mindhead/found", skills: ["browser"] });
  const adopt = (workspace: object) => (app.workspaces as any).adopt("local", "wfound0", JSON.stringify({ workspace, project: { ...project, source: "https://example.com/shop.git" } }));
  adopt({ ...rest, skills: [{ no: 1 }] });
  expect(app.store.workspaces.get("wfound0")).toBeUndefined();
  adopt(rest);
  expect(app.store.workspaces.get("wfound0")!.skills).toEqual(["browser"]);
});

test("--skill and --no-skills say where they belong", () => {
  expect(pickedSkills("spawn", ["a, b", "c"], false, true)).toEqual(["a", "b", "c"]);
  expect(pickedSkills("retry", ["owner/repo/name"], false, true)).toEqual(["owner/repo/name"]);
  expect([pickedSkills("retry", undefined, true, true), pickedSkills("retry", undefined, false, true)]).toEqual([[], undefined]);
  expect([pickedSkills("restart", ["a"], false, true), pickedSkills("restart", undefined, true, true)]).toEqual([["a"], []]);
  expect(() => pickedSkills("spawn", ["a"], false, false)).toThrow("--skill is for a project's orchestrator");
  expect(() => pickedSkills("send", ["a"], false, true)).toThrow("fixed once its agent starts");
  expect(() => pickedSkills("spawn", undefined, true, true)).toThrow("is for mindhead retry");
  expect(() => pickedSkills("retry", ["a"], true, true)).toThrow("either --skill or --no-skills");
  expect(() => pickedSkills("spawn", [" ,"], false, true)).toThrow("needs the name of a skill");
  expect(library([])).toBe("The person's library has no skills.");
  expect(library([{ name: "browser", description: "Test\n  a page.", runs: true }, { name: "notes", description: "Take notes.", runs: false }]).split("\n").map((l) => l.replace(/ +/g, " "))).toEqual(["browser Test a page. (has files that can run)", "notes Take notes."]);
});

test("the window shows a workspace's skills, where each is from, and the one it hasn't got", () => {
  const w = shown.workspaces.find((x) => x.id === "w_checkout")!;
  expect(skillsIn(shown, w)).toEqual([{ id: "example/agent-skills/forms", own: true, public: w.publicSkills![0] }, { id: "webapp-testing", own: true }, { id: "release-notes", own: false }, { id: "stripe-testing", own: false }].map((s) => ({ ...s, why: undefined })));
  expect(skillsIn({ ...shown, skills: [] }, w).filter((s) => !s.public)).toEqual([{ id: "webapp-testing", own: true, why: "it isn't in the library any more" }]);
  const html = renderToStaticMarkup(<AgentEnvironment w={w} route={{ page: "workspace", id: w.id } as any} blocked={{ list: [], look() {} }} {...({} as any)} />);
  expect(html).toContain("Given by the orchestrator, for this task");
  expect(html).toContain("webapp-testing");
  expect(html).toContain("skills are fixed when it starts");
  expect(html).not.toContain("Give a skill");
});

test("the window can give and take skills for an independent agent", () => {
  const w = shown.workspaces.find((x) => x.id === "w_dark")!;
  const skill = { id: "notes", pick: "example/tools/notes", rev: "rev", source: { repository: "example/tools", commit: "abcdef0", path: "notes" } };
  const given = { ...w, skills: [skill.pick], givenSkills: [skill] };
  const html = renderToStaticMarkup(<AgentEnvironment w={given} route={{ page: "workspace", id: w.id } as any} blocked={{ list: [], look() {} }} {...({} as any)} />);
  expect(html).toContain("Give a skill");
  expect(html).toContain("example/tools/notes");
  expect(html).toContain("example/tools at abcdef0");
  expect(html).toContain("Take back");
});

test("the Environment tab shows a task's public skills, where each is from, and why one wasn't delivered", async () => {
  const commit = "c".repeat(40);
  const open = (name: string) => ({ id: `acme/skills/${name}`, name, repository: "acme/skills", commit, path: name, rev: `rev-${name}` });
  for (const name of ["a11y", "forms"]) app.store.keptSkills.put({ id: `rev-${name}`, files: files(name), exec: [] });
  answer = () => ({ need: [], skipped: ["forms"] });
  const view = async (w: WorkspaceConfig) => {
    app.store.workspaces.put(w);
    await app.skills.give(w.id);
    return (app.workspaces as any).view(w) as Workspace;
  };
  const only = await view(worker("wonly", { publicSkills: [open("a11y"), open("forms")] }));
  const both = await view(worker("wboth", { skills: ["browser"], publicSkills: [open("a11y"), open("forms")] }));
  const state = { ...shown, skills: app.skills.all(), tasks: [] };
  const why = "move the workspace's own forms out of the skills folder";
  expect(skillsIn(state, only).filter((s) => s.own).map((s) => [s.id, s.why])).toEqual([["acme/skills/a11y", undefined], ["acme/skills/forms", why]]);
  expect(skillsIn(state, both).filter((s) => s.own).map((s) => [s.id, s.why])).toEqual([["acme/skills/a11y", undefined], ["acme/skills/forms", why], ["browser", undefined]]);
  // A library skill that takes the folder name later is delivered in the public one's place.
  app.skills.put({ files: files("a11y") });
  await settled();
  expect(skillsIn({ ...state, skills: app.skills.all() }, only).find((s) => s.id === "acme/skills/a11y")!.why).toBe("its agent gets the library's skill a11y, which has the same folder name");
  const html = renderToStaticMarkup(<AgentEnvironment w={both} route={{ page: "workspace", id: both.id } as any} blocked={{ list: [], look() {} }} {...({} as any)} />);
  expect(html).toContain("acme/skills at cccccccccc");
  expect(html).toContain("move the workspace&#x27;s own forms out of the skills folder");
  expect(html).not.toContain("Take back");
});

test("the demo shows a task's public skill in its workspace", () => {
  const w = shown.workspaces.find((x) => x.id === "w_checkout")!;
  const html = renderToStaticMarkup(<AgentEnvironment w={w} route={{ page: "workspace", id: w.id } as any} blocked={{ list: [], look() {} }} {...({} as any)} />);
  expect(html).toContain("example/agent-skills at 4b1c6d0e9f");
});

test("the docs don't say that every change reaches a running agent", async () => {
  const docs = (await Bun.file(new URL("../../docs/SKILLS.md", import.meta.url)).text()).replace(/\s+/g, " ");
  expect(docs).toContain("Changes reach the files of running agents too, except for a skill that you gave to a [single agent](#a-skill-for-one-agent): it is kept as you picked it.");
});
