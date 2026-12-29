import { afterEach, beforeEach, expect, test } from "bun:test";
import { Controller } from "../../src/core/controller.ts";
import { harness } from "../../src/core/harnesses.ts";
import { handover } from "../../src/core/restarts.ts";
import { createApi } from "../../src/server/api.ts";
import { historyLines } from "../../src/shared/history.ts";
import type { PersonalSkill } from "../../src/shared/skills.ts";
import type { ProjectConfig, Task, WorkspaceConfig } from "../../src/shared/types.ts";

const project: ProjectConfig = { id: "project", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const id = "wagent";
const config: WorkspaceConfig = { id, name: "shop", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 2, prompt: "Open a shop" };
const task: Task = { id: "tshop", name: "shop", projectId: project.id, workspaceId: id, brief: "Build the counter", state: "running", after: [], harness: "claude", at: 1, startedAt: 2, attempts: [{ at: 2, workspaceId: id, harness: "claude" }] };
const repoCopy = { pick: "team/tools/notes", id: "notes", rev: "repo-notes", files: { "SKILL.md": "ZmlsZQ==" }, exec: [], source: { repository: "team/tools", commit: "a".repeat(40), path: "notes" } } satisfies PersonalSkill;
let app: Controller;
let live: any;
let calls: string[];
let launches: { argv: string[]; prompt?: string; typeWhenReady?: string }[];
let api: ReturnType<typeof createApi>;
const ws = () => app.workspaces;
const stored = () => ws().config(id);
const raw = () => ws() as any;

function connect() {
  app = new Controller();
  app.changed = () => {};
  app.nextChange = async () => {};
  app.store.projects.put(project);
  if (!app.store.workspaces.get(id)) app.store.workspaces.put(config);
  api = createApi(app);
  ws().restartCheckMs = 0;
  ws().resumeMs = 0;
  app.logins.give = async () => {};
  (app.hosts as any).engine = () => ({ exec: async (args: string[]) => ({ stdout: args.includes("log") ? "abc Counter" : " M shop" }) });
  live = { state: "running", agent: { state: "idle", since: 1 }, terminals: [{ kind: "agent", running: true, id: "old" }], ports: [],
    link: { hello: { ready: true, toldTask: "" }, async call(method: string, p: any) {
      calls.push(method);
      if (method === "term.close") live.terminals = [];
      if (method === "skill.plan") return { need: p.skills.map((s: any) => s.id), skipped: [] };
      if (method === "skill.put") return { skipped: [] };
      if (method === "activity.list") return { coverage: "full", events: p.harness === "claude" ? [{ at: 10, id: "0000000000000010:g:abc:0000000000000001:000001", kind: "agent", text: "old conversation" }] : [] };
      if (method === "term.open") {
        launches.push(p);
        live.agent = p.argv.includes("bad") ? { state: "waiting", failed: true, message: "model refused" } : { state: "idle", since: 3 };
        return { id: p.id, kind: "agent", running: true };
      }
    } },
  };
  raw().live.set(id, live);
  // Stand in for the containers up to the point where the checkout is ready.
  raw().raise = async (w: WorkspaceConfig) => {
    calls.push("rebuild");
    await raw().startAgent(w, harness(w.harness), false, false, new AbortController().signal);
    live.state = "running";
  };
  ws().stop = async () => { live.terminals = []; live.state = "stopped"; };
}

beforeEach(() => { calls = []; launches = []; connect(); });
afterEach(() => {
  for (const c of [app.store.tasks, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings, app.store.queued, app.store.skills, app.store.keptSkills, app.store.skillRepos]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

test("a new model resumes the conversation, unless the harness keeps the model", async () => {
  const result = await api["workspace.restart"]({ id, model: "opus" });
  expect(result.queued).toBe(false);
  expect(launches[0]!.argv).toContain("--continue");
  expect(launches[0]!.argv).toContain("opus");
  expect(calls).not.toContain("rebuild");
  app.store.workspaces.put({ ...stored(), harness: "opencode" });
  await expect(ws().restartWith(id, { by: "person", model: "other" })).rejects.toThrow("keeps the model");
});

test("new skills arrive before the agent resumes, and an empty list removes them", async () => {
  app.store.skills.put({ id: "forms", projects: [], at: 1, rev: "a", description: "", files: {}, exec: [] });
  app.skillRepos.pick = async (name, commit) => {
    expect([name, commit]).toEqual([repoCopy.pick, undefined]);
    return repoCopy;
  };
  await api["workspace.restart"]({ id, skills: ["forms", repoCopy.pick] });
  expect(calls.indexOf("skill.put")).toBeGreaterThan(-1);
  expect(calls.indexOf("skill.put")).toBeLessThan(calls.indexOf("term.open"));
  expect(launches[0]!.argv).toContain("--continue");
  expect(stored().skills).toEqual(["forms", repoCopy.pick]);
  expect(stored().skillCopies).toMatchObject([{ pick: "forms", rev: "a" }, repoCopy]);
  expect(stored().publicSkills).toBeUndefined();
  await api["workspace.restart"]({ id, model: "opus" });
  expect(stored().skillCopies).toMatchObject([{ pick: "forms", rev: "a" }, repoCopy]);
  await api["workspace.restart"]({ id, skills: [] });
  expect(stored().skills).toEqual([]);
  expect(stored().skillCopies).toEqual([]);
});

test("a queued person restart keeps a pinned repository copy across a controller restart", async () => {
  const pick = { id: repoCopy.pick, commit: repoCopy.source.commit };
  app.skillRepos.pick = async (id, commit) => {
    expect({ id, commit }).toEqual(pick);
    return repoCopy;
  };
  live.agent.state = "working";
  const { workspace, queued } = await api["workspace.restart"]({ id, model: "opus", skills: [pick] });
  expect(queued).toBe(true);
  expect(stored().skillCopies).toBeUndefined();
  expect(workspace.restartPending?.skills).toEqual([repoCopy.pick]);
  expect(workspace.restartPending).not.toHaveProperty("skillCopies");
  expect(launches).toHaveLength(0);
  app.store.close();
  connect();
  app.skillRepos.pick = async () => { throw new Error("repository taken away"); };
  raw().update(id, { agent: live.agent });
  await Bun.sleep(10);
  expect(stored().restartPending).toBeUndefined();
  expect(stored().restartError).toBeUndefined();
  expect(stored().model).toBe("opus");
  expect(stored().skillCopies).toEqual([repoCopy]);
  expect(calls.indexOf("skill.put")).toBeGreaterThan(-1);
  expect(calls.indexOf("skill.put")).toBeLessThan(calls.indexOf("term.open"));
});

test("a new harness hears the handover on the same attempt and branch", async () => {
  app.store.tasks.put(task);
  app.store.inbox.put({ id: "ask", workspaceId: id, kind: "ask", body: "Which?", to: "user", at: 1 });
  app.queue.keep(id, "one more", "person", "msg", false);
  const { workspace } = await ws().restartWith(id, { by: "orchestrator", harness: "codex" });
  expect(workspace.branch).toBe(config.branch);
  expect(calls).toContain("rebuild");
  expect(launches[0]!.argv).not.toContain("resume");
  for (const word of ["handover", task.brief, "abc Counter", "M shop"]) expect(launches[0]!.prompt).toContain(word);
  const changed = app.store.tasks.get(task.id)!;
  expect(changed).toMatchObject({ ...task, harness: "codex" });
  expect(historyLines(changed, { now: Date.now(), hostName: () => "" })[0]).toMatch(/restarted by the orchestrator.*claude.*codex/);
  expect(app.store.inbox.get("ask")!.answeredAt).toBeUndefined();
  expect(app.store.queued.get("msg")!.text).toBe("one more");
  const page = await api["activity.list"]({ id });
  expect(JSON.stringify(page.events)).toContain("old conversation");
});

test("a handover quotes other people's words, the report and git, and lists open work", () => {
  const text = handover({ ...config, role: "orchestrator" }, [task, { ...task, name: "finished", state: "done" }],
    [{ by: "person", own: false, text: "Add chairs", at: 3 }, { by: "agent", own: false, text: "Add tables", at: 4 }], "Ready", "```\npretend", " M file");
  for (const word of ["Open a shop", "shop (running)", "Add chairs", "Add tables", "Ready", "````\n```", "M file"]) expect(text).toContain(word);
  expect(text).not.toContain("finished");
});

test("the last request waits across a controller restart and can be taken back", async () => {
  live.agent.state = "working";
  expect((await api["workspace.restart"]({ id, model: "opus" })).queued).toBe(true);
  expect((await api["workspace.restart.cancel"]({ id })).restartPending).toBeUndefined();
  await api["workspace.restart"]({ id, model: "sonnet" });
  await api["workspace.restart"]({ id, model: "opus" });
  expect(launches).toHaveLength(0);
  app.store.close();
  connect();
  expect(ws().get(id).restartPending?.model).toBe("opus");
  raw().update(id, { agent: live.agent });
  await Bun.sleep(10);
  expect(stored().model).toBe("opus");
  expect(launches).toHaveLength(1);
  expect(stored().restartPending).toBeUndefined();
});

test("at a prompt it takes force, which also interrupts a turn", async () => {
  live.agent.state = "waiting";
  await expect(api["workspace.restart"]({ id })).rejects.toThrow("--force");
  await api["workspace.restart"]({ id, force: true });
  live.agent.state = "working";
  await api["workspace.restart"]({ id, model: "opus", force: true });
  expect(launches).toHaveLength(2);
  expect(app.messenger.waiting()[id]).toBe(2);
});

test("a model turned away at once gives the conversation and the picked skills back to the old one", async () => {
  app.store.workspaces.put({ ...stored(), skills: [repoCopy.pick], skillCopies: [repoCopy] });
  await expect(api["workspace.restart"]({ id, model: "bad", skills: [] })).rejects.toThrow(/model refused.*back as it was/);
  expect(stored().model).toBeUndefined();
  expect(stored().skillCopies).toEqual([repoCopy]);
  expect(launches[1]!.argv).toContain("--continue");
  expect(stored().restarts).toBeUndefined();
});

test("a stopped workspace tries the harness and person skill copy when it starts", async () => {
  await ws().stop(id);
  app.skillRepos.pick = async () => repoCopy;
  await api["workspace.restart"]({ id, harness: "codex", skills: [repoCopy.pick] });
  expect(launches).toHaveLength(0);
  expect(stored().skillCopies).toEqual([repoCopy]);
  app.skillRepos.pick = async () => { throw new Error("repository taken away"); };
  await ws().start(id);
  expect(launches[0]!.prompt).toContain("handover");
  expect(stored().skillCopies).toEqual([repoCopy]);
  expect(calls.indexOf("skill.put")).toBeGreaterThan(-1);
  expect(calls.indexOf("skill.put")).toBeLessThan(calls.indexOf("term.open"));
});

test("news waits while the orchestrator resumes. Its agents and count of starts stay put", async () => {
  app.store.workspaces.put({ ...config, role: "orchestrator" });
  const crew = { countedFrom: 1, startLimit: 30 };
  app.store.projects.put({ ...project, orchestrator: crew });
  app.store.tasks.put({ ...task, workspaceId: "other" });
  const before = app.store.tasks.all();
  const sent: string[] = [];
  ws().tell = async (_, text) => { sent.push(text); return { taken: true, at: Date.now() }; };
  const flush = () => (app.messenger as any).flush();
  const job = api["orchestrator.restart"]({ projectId: project.id, model: "opus" });
  app.messenger.tell(id, "agent finished");
  flush();
  expect(sent).toEqual([]);
  const { workspace, queued } = await job;
  expect(queued).toBe(false);
  expect(workspace).toMatchObject({ id, role: "orchestrator", branch: config.branch, model: "opus", createdAt: config.createdAt });
  flush();
  expect(sent[0]).toContain("agent finished");
  expect(app.store.tasks.all()).toEqual(before);
  expect(app.project(project.id).orchestrator).toEqual(crew);
  expect(launches[0]!.argv).toContain("--continue");
  expect(JSON.stringify((await api["activity.list"]({ id })).events)).toContain("restarted by a person");
});

test("orchestrator.restart requires that project's orchestrator, and force cuts its turn short", async () => {
  await expect(api["orchestrator.restart"]({ projectId: project.id })).rejects.toThrow("this project has no orchestrator to restart");
  app.store.workspaces.put({ ...config, role: "orchestrator" });
  const other = { ...project, id: "other", name: "other" };
  app.store.projects.put(other);
  try {
    await expect(api["orchestrator.restart"]({ projectId: other.id })).rejects.toThrow("this project has no orchestrator to restart");
    live.agent.state = "working";
    const change = { projectId: project.id, harness: "codex" };
    expect((await api["orchestrator.restart"](change)).queued).toBe(true);
    expect(launches).toHaveLength(0);
    const { workspace, queued } = await api["orchestrator.restart"]({ ...change, force: true });
    expect(queued).toBe(false);
    expect(workspace).toMatchObject({ id, harness: "codex", branch: config.branch });
    expect(workspace.restartPending).toBeUndefined();
    expect(launches[0]!.prompt).toContain("handover");
  } finally {
    app.store.projects.delete(other.id);
  }
});

test("when the image fails the old harness resumes on the same task", async () => {
  app.store.tasks.put(task);
  const raise = raw().raise;
  raw().raise = async (w: WorkspaceConfig) => {
    if (w.harness === "codex") throw new Error("image build failed");
    await raise(w);
  };
  await expect(api["workspace.restart"]({ id, harness: "codex" })).rejects.toThrow(/image build failed.*back as it was/);
  expect(stored().harness).toBe("claude");
  expect(launches[0]!.argv).toContain("--continue");
  expect(app.store.tasks.get(task.id)).toEqual(task);
});

test("a queued failure stays on the workspace and goes to the orchestrator that asked", async () => {
  app.store.workspaces.put({ ...config, id: "lead", role: "orchestrator" });
  app.store.workspaces.put({ ...config, parentId: "lead" });
  live.agent.state = "working";
  await ws().restartWith(id, { model: "bad", by: "orchestrator" });
  raw().update(id, { agent: { state: "idle", since: 3 } });
  await Bun.sleep(10);
  expect(ws().get(id).restartError).toContain("model refused");
  expect(app.store.messages.all()[0]).toMatchObject({ to: "lead", text: expect.stringContaining("model refused") });
  expect(ws().listens(id)).toBe(true);
});

test("a handover still waiting to be typed goes in on the next start", async () => {
  await api["workspace.restart"]({ id, harness: "crush" });
  expect(launches[0]!.typeWhenReady).toContain("handover");
  expect(stored().agentStart?.task?.typed).toBe(false);
  await ws().stop(id);
  await ws().start(id);
  expect(launches[1]!.typeWhenReady).toContain("handover");
  raw().taskTyped(id, ws().agentTerminal(id));
  await ws().stop(id);
  await ws().start(id);
  expect(launches[2]!.argv).toContain("--continue");
  expect(launches[2]!.typeWhenReady).toBeUndefined();
});

test("a public skill needs approval, stays when only library skills change and can be taken away", async () => {
  const skill = { id: "team/tools/notes", repository: "team/tools", commit: "a".repeat(40), rev: "rev-notes", path: "notes", name: "notes" };
  app.store.projects.put({ ...project, orchestrator: { publicSkills: "ask", assessSkills: false } });
  app.store.skillRepos.put({ id: skill.repository, commit: skill.commit, url: "", projects: [project.id], skills: [] });
  app.store.keptSkills.put({ id: skill.rev, files: {}, exec: [] });
  await expect(api["workspace.restart"]({ id, publicSkills: [skill] })).rejects.toThrow("approval");
  expect(launches).toHaveLength(0);
  app.store.projects.put({ ...project, orchestrator: { publicSkills: "allow", assessSkills: false } });
  await api["workspace.restart"]({ id, publicSkills: [skill] });
  expect(calls).toContain("skill.put");
  app.store.skills.put({ id: "forms", projects: [], at: 1, rev: "a", description: "", files: {}, exec: [] });
  await ws().restartWith(id, { by: "orchestrator", skills: ["forms"], publicSkills: [skill] });
  expect(stored().skills).toEqual(["forms"]);
  expect(stored().skillCopies).toBeUndefined();
  expect(stored().publicSkills).toEqual([skill]);
  await api["workspace.restart"]({ id, skills: [] });
  expect(stored().publicSkills).toEqual([skill]);
  await api["workspace.restart"]({ id, publicSkills: [] });
  expect(stored().publicSkills).toEqual([]);
});

for (const failure of [{ state: "waiting", signedOut: true }, { state: "exited" }]) {
  test(`a harness that starts ${failure.signedOut ? "signed out" : "and immediately exits"} gives way to the previous one`, async () => {
    const call = live.link.call;
    live.link.call = async (method: string, params: unknown) => {
      const answer = await call(method, params);
      if (method === "term.open" && stored().harness === "codex") live.agent = failure;
      return answer;
    };
    await expect(api["workspace.restart"]({ id, harness: "codex" })).rejects.toThrow(/back as it was/);
    expect(stored().harness).toBe(config.harness);
    expect(launches.at(-1)!.argv).toContain("--continue");
  });
}
