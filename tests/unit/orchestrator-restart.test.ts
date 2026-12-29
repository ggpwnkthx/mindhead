/** `mindhead restart`: what an orchestrator may restart a task's agent with, when that happens, and what it hears of it. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApi } from "../../src/server/api.ts";
import { Controller } from "../../src/core/controller.ts";
import { harness } from "../../src/core/harnesses.ts";
import { restartLine } from "../../src/shared/restarted.ts";
import { waitingFor } from "../../src/shared/skills.ts";
import { historyLines } from "../../src/shared/history.ts";
import { Peer } from "../../src/shared/protocol.ts";
import type { Crew, ProjectConfig, Task, WorkspaceConfig } from "../../src/shared/types.ts";

const project: ProjectConfig = { id: "project", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask", orchestrator: { harnesses: ["claude", "codex"], allowedModels: { claude: ["sonnet", "opus"] }, publicSkills: "ask", assessSkills: false } };
const lead: WorkspaceConfig = { id: "wlead", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", role: "orchestrator", branch: "mindhead/lead", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const config: WorkspaceConfig = { ...lead, id: "wui", name: "ui", role: undefined, parentId: lead.id, model: "sonnet", branch: "mindhead/ui", prompt: "Build the counter", createdAt: 2, launchedAt: 2 };
const planned: Task = { id: "tui", name: "ui", projectId: project.id, workspaceId: config.id, brief: "Build the counter", state: "running", after: [], harness: "claude", model: "sonnet", at: 1, startedAt: 2, attempts: [{ at: 2, workspaceId: config.id, harness: "claude" }] };
const skill = { id: "team/tools/notes", repository: "team/tools", commit: "a".repeat(40), rev: "rev-notes", path: "notes", name: "notes" };

let app: Controller;
let live: any;
let launches: { argv: string[]; prompt?: string }[];

beforeEach(() => {
  launches = [];
  app = new Controller();
  app.changed = () => {};
  app.nextChange = async () => {};
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  app.store.workspaces.put(config);
  app.store.tasks.put(planned);
  app.store.skills.put({ id: "forms", projects: [], at: 1, rev: "a", description: "", files: {}, exec: [] });
  app.store.skillRepos.put({ id: skill.repository, commit: skill.commit, url: "", projects: [project.id], skills: [] });
  Object.assign(app.skillRepos, { list: () => [skill], get: async () => ({ id: skill.name, rev: skill.rev, files: {}, exec: [] }) });
  const ws = app.workspaces as any;
  ws.restartCheckMs = 0;
  ws.resumeMs = 0;
  app.logins.give = async () => {};
  app.logins.checkModels = () => {};
  (app.hosts as any).engine = () => ({ exec: async () => ({ stdout: "" }) });
  live = { state: "running", agent: { state: "idle", since: Date.now() }, terminals: [{ kind: "agent", running: true, id: "old" }], ports: [],
    link: { hello: { ready: true, toldTask: "" }, async call(method: string, p: any) {
      if (method === "term.close") live.terminals = [];
      if (method === "skill.plan" || method === "skill.put") return { need: [], skipped: [] };
      if (method === "term.open") {
        launches.push(p);
        live.agent = p.argv.includes("opus") && refuses ? { state: "waiting", failed: true, message: "model refused", since: Date.now() } : { state: "idle", since: Date.now() };
        return { id: p.id, kind: "agent", running: true };
      }
    } } };
  refuses = false;
  ws.live.set(config.id, live);
  ws.live.set(lead.id, { state: "running", agent: { state: "working", since: 1 }, terminals: [], ports: [] });
  ws.raise = async (w: WorkspaceConfig) => {
    await ws.startAgent(w, harness(w.harness), false, false, new AbortController().signal);
    live.state = "running";
  };
  ws.stop = async () => { live.terminals = []; live.state = "stopped"; };
});
let refuses = false;
afterEach(() => {
  const { store } = app;
  for (const c of [store.tasks, store.messages, store.inbox, store.workspaces, store.projects, store.queued, store.skills, store.keptSkills, store.skillRepos, store.skillDecisions, store.assessing, store.assessments]) for (const x of c.all()) c.delete(x.id);
  store.close();
});

const restart = (p: object = {}) => app.agents.handle(lead.id, "restart", { name: "ui", ...p }) as Promise<any>;
const task = () => app.store.tasks.get(planned.id)!;
const stored = () => app.workspaces.config(config.id);
const told = () => app.store.messages.all().filter((m) => m.to === lead.id).map((m) => m.text);
const inbox = () => app.store.inbox.all().filter((i) => i.kind === "skill" && i.answeredAt === undefined);
const crew = (patch: Partial<Crew>) => app.orchestrators.update(project.id, patch);
const settle = () => Bun.sleep(5);
const look = async () => {
  for (let i = 0; i < 2; i++) {
    (app.orchestrators as any).watch(app.workspaces.config(lead.id), task());
    await settle();
  }
};
const turnEnds = async () => {
  (app.workspaces as any).update(config.id, { agent: { state: "idle", since: Date.now() } });
  await settle();
};

test("only the crew's harnesses, models and skills, and no other host", async () => {
  await expect(restart({ harness: "opencode" })).rejects.toThrow(`"opencode" isn't one of the harnesses this project lets you use`);
  await expect(restart({ model: "haiku" })).rejects.toThrow(`"haiku" isn't one of the models this project lets you use`);
  await expect(restart({ skills: ["nothing"] })).rejects.toThrow(`there is no skill "nothing" in the library`);
  await expect(restart({ skills: ["else/where/notes"] })).rejects.toThrow("in the public repositories this project may use");
  crew({ publicSkills: "off" });
  await expect(restart({ skills: [skill.id] })).rejects.toThrow("public skills switched off");
  const err = await restart({ host: "big" }).catch((e) => e);
  expect(err.message).toBe(`a workspace can't be moved to another host yet; "mindhead retry --host" starts it over there`);
  await expect(app.agents.handle(config.id, "restart", { name: "ui" })).rejects.toThrow("is for a project's orchestrator");
  expect([launches, task(), told()]).toEqual([[], planned, []]);
});

test("a task without a running agent of its own is refused in clear words", async () => {
  for (const [state, why] of [["waiting", "ui hasn't started yet"], ["done", "ui is done; plan a new task instead"], ["dropped", "ui was dropped; plan a new task instead"], ["failed", "no work to keep"]] as const) {
    app.store.tasks.put({ ...planned, state });
    await expect(restart({ model: "opus" })).rejects.toThrow(why);
    await expect(restart({ cancel: true })).rejects.toThrow(why);
  }
  app.store.tasks.put(planned);
  app.store.workspaces.put({ ...config, archivedAt: 5 });
  await expect(restart()).rejects.toThrow("workspace is archived");
  app.store.workspaces.put({ ...config, launchedAt: undefined });
  await expect(restart()).rejects.toThrow("still starting");
  expect(launches).toEqual([]);
});

test("at once between two turns: the history says who did it, and it is no new attempt or start", async () => {
  const answer = await restart({ model: "opus", skills: ["forms"] });
  expect(answer).toMatchObject({ how: "now", handover: false, runs: { harness: "claude", model: "opus", skills: ["forms"] } });
  expect(launches[0]!.argv).toContain("--continue");
  expect(task()).toMatchObject({ attempts: planned.attempts!, startedAt: 2, state: "running", model: "opus", skills: ["forms"] });
  expect(task().restart).toBeUndefined();
  expect(task().history!.map((e) => [e.what, e.by])).toEqual([["restarted", "orchestrator"]]);
  expect(historyLines(task(), { now: Date.now(), hostName: () => "" })[0]).toContain("restarted by the orchestrator: claude, sonnet, no extra skills → claude, opus, forms");
  // Its answer said so, which makes it no news.
  await look();
  expect(told()).toEqual([]);
  // What isn't named stays, and none is none.
  expect((await restart({ skills: [] })).runs).toEqual({ harness: "claude", model: "opus", skills: undefined });
  expect(stored().skills).toEqual([]);
});

test("another harness starts with a handover, and puts a task in review back to work", async () => {
  app.store.tasks.put({ ...planned, state: "review", report: "Half of it" });
  expect(await restart({ harness: "codex" })).toMatchObject({ how: "now", handover: true, runs: { harness: "codex" } });
  expect(launches[0]!.prompt).toContain("handover");
  expect(task()).toMatchObject({ state: "running", harness: "codex", attempts: planned.attempts! });
});

test("in a turn it is lined up, can be taken back, and its failure is told once", async () => {
  live.agent.state = "working";
  expect(await restart({ model: "opus" })).toMatchObject({ how: "later" });
  expect(app.orchestrators.stands(task())).toBe("is being worked on, and restarts after this turn");
  await look();
  await restart({ cancel: true });
  expect([stored().restartPending, task().restart, app.orchestrators.stands(task())]).toEqual([undefined, undefined, "is being worked on"]);
  await expect(restart({ cancel: true })).rejects.toThrow("no restart of ui to take back");
  await look();
  expect(told()).toEqual([]);
  refuses = true;
  await restart({ model: "opus" });
  await turnEnds();
  await look();
  expect(told()).toHaveLength(1);
  expect(told()[0]).toMatch(/^ui couldn't be restarted:\n> model refused.*back as it was/);
  expect([stored().model, task().restart, task().history!.at(-1)!.detail]).toMatchObject(["sonnet", undefined, { about: "restart" }]);
});

test("a lined-up one that is done, or that a person calls off or replaces, is told once", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  await turnEnds();
  await look();
  expect(told()).toEqual([expect.stringContaining("ui was restarted, as you asked, and runs on claude with opus. Its conversation goes on.")]);
  live.agent.state = "working";
  await restart({ model: "sonnet" });
  app.workspaces.cancelRestart(config.id);
  await look();
  expect(told()).toHaveLength(2);
  expect(told()[1]).toContain("The person called off the restart of ui");
  // Theirs comes first.
  await app.workspaces.restartWith(config.id, { by: "person", model: "sonnet" });
  await expect(restart({ model: "opus" })).rejects.toThrow("the person has a restart of ui lined up already");
  await expect(restart({ cancel: true })).rejects.toThrow("only they can take it back");
});

test("at a prompt it needs --force, and an earlier one that was lined up stays when a later one is refused", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  live.agent.state = "waiting";
  await expect(restart()).rejects.toThrow("--force");
  expect([stored().restartPending?.model, task().restart?.model]).toEqual(["opus", "opus"]);
  expect(await restart({ model: "opus", force: true })).toMatchObject({ how: "now", goesOn: true });
});

test("a public skill holds the restart back and not the agent, until the person approves it", async () => {
  live.agent.state = "working";
  expect(await restart({ skills: [skill.id] })).toMatchObject({ how: "held", waits: [`the person to approve ${skill.id}`], runs: { skills: [skill.id] } });
  await look();
  expect([launches, stored().restartPending, task().state, stored().publicSkills]).toEqual([[], undefined, "running", undefined]);
  expect(app.orchestrators.stands(task())).toBe(`is being worked on, and its restart waits for the person to approve ${skill.id}`);
  const [item] = inbox();
  expect(waitingFor(item!, [task()])).toHaveLength(1);
  expect(app.store.keptSkills.get(skill.rev)).toBeTruthy();
  app.publicSkills.answer(item!.id, true);
  expect(told()).toEqual([`The person approved the public skill ${skill.id} for this project. Nothing to do: the restart of ui goes on by itself.`]);
  // Its turn isn't cut off for it.
  await look();
  expect([launches.length, !!stored().restartPending]).toEqual([0, true]);
  await turnEnds();
  await look();
  expect(launches).toHaveLength(1);
  expect(stored().publicSkills).toEqual([skill]);
  expect(told()).toHaveLength(2);
  expect(told()[1]).toContain(`runs on claude with sonnet and the skill ${skill.id}`);
  expect(task()).toMatchObject({ attempts: planned.attempts!, publicSkills: [skill] });
  expect(task().history!.find((e) => e.what === "restarted")!.by).toBe("orchestrator");
});

test("a refused skill calls the restart off, which is told once, and taking it back takes the question away", async () => {
  await restart({ skills: [skill.id] });
  await restart({ cancel: true });
  expect([inbox(), task().restart]).toEqual([[], undefined]);
  await restart({ skills: [skill.id] });
  app.publicSkills.answer(inbox()[0]!.id, false, "It uploads the page.");
  await look();
  expect(told()).toHaveLength(1);
  expect(told()[0]).toStartWith(`The restart of ui is called off: the person refused ${skill.id} for this project: It uploads the page.`);
  expect([launches, inbox(), task().restart, task().state]).toEqual([[], [], undefined, "running"]);
});

test("a skill that is assessed first holds it back too, and what the person no longer allows calls it off", async () => {
  crew({ publicSkills: "allow", assessSkills: true });
  expect((await restart({ skills: [skill.id], model: "opus" })).waits).toEqual([`the assessment of ${skill.id}`]);
  await look();
  crew({ allowedModels: { claude: ["sonnet"] } });
  await look();
  expect(told()).toEqual([expect.stringContaining(`called off: "opus" isn't one of the models`)]);
  expect(launches).toEqual([]);
});

test("on a stopped workspace it is tried when that is started, and told then", async () => {
  await app.workspaces.stop(config.id);
  expect(await restart({ model: "opus" })).toMatchObject({ how: "stopped" });
  refuses = true;
  await expect(app.workspaces.start(config.id)).rejects.toThrow("model refused");
  await look();
  expect(told().filter((t) => t.includes("couldn't be restarted"))).toEqual([expect.stringContaining("model refused")]);
  expect(task().restart).toBeUndefined();
});

test("one that is lined up is called off when a person archives the workspace", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  app.store.workspaces.put({ ...stored(), archivedAt: 5 });
  await look();
  expect(told().filter((t) => t.startsWith("The restart of ui is called off: a person archived its workspace."))).toHaveLength(1);
  expect([stored().restartPending, task().restart, launches]).toEqual([undefined, undefined, []]);
});

test("a command doesn't wait forever, and the outcome is told then", async () => {
  app.orchestrators.restartMs = 1;
  const ws = app.workspaces as any;
  const raise = ws.raise;
  ws.raise = async (w: WorkspaceConfig) => { await Bun.sleep(30); await raise(w); };
  expect(await restart({ harness: "codex" })).toMatchObject({ how: "underway" });
  await expect(restart()).rejects.toThrow("being restarted right now");
  await Bun.sleep(60);
  await look();
  expect(told()).toEqual([expect.stringContaining("ui was restarted, as you asked, and runs on codex")]);
  expect(told()[0]).toContain("handover");
});

test("what the command answers", () => {
  const base = { name: "ui", runs: { harness: "codex", model: "gpt", skills: ["a", "b"] }, handover: true };
  const now = restartLine({ ...base, how: "now" });
  expect(now).toStartWith("Restarted ui on codex with gpt and the skills a, b.\n");
  expect(now).toContain("conversation doesn't carry over to another harness: it started with a handover");
  const later = restartLine({ ...base, handover: false, how: "later", note: "Beware." });
  expect(later).toBe("ui restarts after this turn, on codex with gpt and the skills a, b.\nTo take it back: mindhead restart ui --cancel\nBeware.");
  expect(restartLine({ ...base, runs: { harness: "claude" }, handover: false, how: "now" })).toBe('Restarted ui on claude with its default model.\nIts work and conversation are kept. Tell it what to do next with "mindhead send ui".');
  expect(restartLine({ ...base, how: "held", waits: ["the person to approve x"] })).toContain("waits for the person to approve x");
});

test("the command as the orchestrator types it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mindhead-restart-"));
  const path = join(dir, "guest.sock");
  const asked: any[] = [];
  const peers = new WeakMap<object, Peer>();
  const server = Bun.listen({ unix: path, socket: {
    open(socket) { peers.set(socket, new Peer((data) => void socket.write(data), { onRequest: async (_: string, p: any) => { asked.push(p); return { name: "ui", how: "later", runs: { harness: "claude" }, handover: false }; } })); },
    data(socket, data) { peers.get(socket)!.feed(data); },
  } });
  // The socket is always at the same place, so whoever connects there is sent here.
  const script = `const { mock } = await import("bun:test"); const net = { ...(await import("node:net")) }; mock.module("node:net", () => ({ ...net, connect: () => net.connect(${JSON.stringify(path)}) })); const { runCli } = await import(${JSON.stringify(join(import.meta.dir, "../../src/guest/cli.ts"))}); await runCli(process.argv[1], process.argv.slice(2));`;
  const run = async (...args: string[]) => {
    const child = Bun.spawn([process.execPath, "-e", script, ...args], { env: { ...process.env, MINDHEAD_ROLE: "orchestrator" }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return (out + err).trim();
  };
  try {
    expect(await run("restart", "ui", "--model", "opus", "--harness", "claude", "--skill", "a,b", "--force")).toStartWith("ui restarts after this turn");
    await run("restart", "ui", "--no-skills", "--host", "big");
    expect(await run("restart", "ui", "--cancel")).toBe("The restart of ui is taken back. It goes on with what it has.");
    expect(asked).toEqual([
      { command: "restart", params: { name: "ui", model: "opus", harness: "claude", skills: ["a", "b"], force: true } },
      { command: "restart", params: { name: "ui", skills: [], host: "big" } },
      { command: "restart", params: { name: "ui", cancel: true } },
    ]);
    const [both, none, help] = await Promise.all([run("restart", "ui", "--cancel", "--model", "opus"), run("restart"), run("help")]);
    expect(both).toContain("--cancel only takes a restart back");
    expect(none).toBe("mindhead: mindhead restart needs a name");
    expect(help).toContain("mindhead restart <name>");
    expect(asked).toHaveLength(3);
  } finally {
    server.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const stopped of [false, true]) test(`crew changes before a ${stopped ? "stopped" : "working"} agent restarts without a watcher tick`, async () => {
  if (stopped) await app.workspaces.stop(config.id);
  else live.agent.state = "working";
  await restart({ model: "opus" });
  crew({ allowedModels: { claude: ["sonnet"] } });
  if (stopped) await app.workspaces.start(config.id);
  else await turnEnds();
  expect(stored().model).toBe("sonnet");
  expect(launches).toHaveLength(stopped ? 1 : 0);
  await look();
  expect(told().filter(t => t.includes("isn't one of the models"))).toHaveLength(1);
});

test("dropping an archived task withdraws a restart released after approval", async () => {
  live.agent.state = "working";
  await restart({ skills: [skill.id] });
  app.publicSkills.answer(inbox()[0]!.id, true);
  await look();
  expect(stored().restartPending).toBeTruthy();
  app.store.workspaces.put({ ...stored(), archivedAt: 5 });
  await app.orchestrators.drop(task(), "done");
  expect([stored().restartPending, task().restart]).toEqual([undefined, undefined]);
});

test("a detached workspace cannot carry out its old request", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  app.store.tasks.delete(planned.id);
  await turnEnds();
  expect(launches).toEqual([]);
});

test("dismissal keeps both the task's reason and a newer request", async () => {
  const api = createApi(app);
  live.agent.state = "working";
  refuses = true;
  await restart({ model: "opus" });
  await turnEnds();
  expect(task().restart?.error).toContain("model refused");
  const id = config.id;
  await api["workspace.restart.dismiss"]({ id });
  expect(stored().restartError).toBeUndefined();
  live.agent.state = "working";
  await api["workspace.restart"]({ id, model: "sonnet" });
  await api["workspace.restart.dismiss"]({ id });
  expect(stored().restartPending).toBeTruthy();
  app.store.workspaces.put({ ...stored(), restartError: "old" });
  api["workspace.restart.cancel"]({ id });
  expect(stored().restartError).toBe("old");
  await look();
  expect(told()).toEqual([expect.stringContaining("model refused")]);
});

test("a model change keeps personal copies and an explicit list explains their replacement", async () => {
  const copy = { pick: skill.id, id: skill.name, rev: skill.rev, files: {}, exec: [] };
  app.store.workspaces.put({ ...config, skills: [copy.pick], skillCopies: [copy] });
  expect((await restart({ model: "opus" })).runs.skills).toEqual([copy.pick]);
  expect(stored().skillCopies).toEqual([copy]);
  expect((await restart({ skills: ["forms"] })).note).toContain("personal");
  expect(stored().skillCopies).toBeUndefined();
});

test("a person's handover reopens review and tells the lead once", async () => {
  app.store.tasks.put({ ...planned, state: "review" });
  await app.workspaces.restartAsPerson({ id: config.id, harness: "codex" });
  expect(task().state).toBe("running");
  await look();
  expect(told()).toEqual([expect.stringMatching(/person restarted ui.*codex/i)]);
});

test("a signed out agent gets advice that keeps the work", async () => {
  live.agent.signedOut = true;
  await look();
  expect(told()[0]).toContain("mindhead restart ui --harness");
});

test("host cancellation distinguishes nothing, held and underway", async () => {
  const cancel = () => createApi(app)["workspace.restart.cancel"]({ id: config.id });
  expect(cancel).toThrow("no restart");
  await restart({ skills: [skill.id] });
  expect(cancel).toThrow("orchestrator");
  await restart({ cancel: true });
  const job = app.orchestrators.restart(lead, task(), { harness: "codex" });
  expect(cancel).toThrow("under way");
  await job;
});

test("a second request replaces the first and a person's replaces the second", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  await restart({ skills: ["forms"] });
  expect(stored().restartPending?.model).toBeUndefined();
  expect(task().restart?.skills).toEqual(["forms"]);
  await app.workspaces.restartAsPerson({ id: config.id, model: "opus" });
  await turnEnds();
  await look();
  expect(stored().skills).toBeUndefined();
  expect(told().filter(t => /person restarted ui.*opus/i.test(t))).toHaveLength(1);
});

for (const revoke of [true, false]) test(`after assessment the restart ${revoke ? "still checks the crew" : "goes ahead"}`, async () => {
  live.agent.state = "working";
  crew({ publicSkills: "allow", assessSkills: true });
  expect((await restart({ skills: [skill.id] })).how).toBe("held");
  (app.assessments as any).finish(app.store.assessing.get(skill.rev), { id: skill.rev, harness: "claude", verdict: "nothing", answered: true, findings: [], at: Date.now() });
  await look();
  expect(stored().restartPending?.publicSkills).toEqual([skill]);
  if (revoke) crew({ publicSkills: "off" });
  await turnEnds();
  await look();
  expect(launches).toHaveLength(revoke ? 0 : 1);
  expect(stored().publicSkills).toEqual(revoke ? undefined : [skill]);
  expect(told().filter(t => t.includes(revoke ? "switched off" : "was restarted"))).toHaveLength(1);
});

for (const action of ["accept", "retry"]) test(`${action} withdraws the pending restart even if removal fails`, async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  app.workspaces.remove = async () => { throw new Error("host offline"); };
  app.workspaces.collect = async () => ({ ref: "main", head: config.base, dirty: false });
  if (action === "accept") await app.orchestrators.accept(lead, task(), { merge: false });
  else await app.orchestrators.retry(lead, task(), {});
  expect([stored().restartPending, task().restart]).toEqual([undefined, undefined]);
  await turnEnds();
  expect(launches).toEqual([]);
});

test("a stopped workspace checks a newly requested library skill again at start", async () => {
  await app.workspaces.stop(config.id);
  await restart({ skills: ["forms"] });
  app.store.skills.delete("forms");
  await app.workspaces.start(config.id);
  await look();
  expect(stored().skills).toBeUndefined();
  expect(told().filter(t => t.includes('no skill "forms"'))).toHaveLength(1);
});

test("an approved public skill needs assessment if the crew now requires it", async () => {
  live.agent.state = "working";
  await restart({ skills: [skill.id] });
  app.publicSkills.answer(inbox()[0]!.id, true);
  await look();
  crew({ assessSkills: true });
  await turnEnds();
  await look();
  expect(launches).toEqual([]);
  expect(told().filter(t => t.includes("waits for its assessment"))).toHaveLength(1);
});

test("dropping a held restart removes the approval question too", async () => {
  await restart({ skills: [skill.id] });
  expect(inbox()).toHaveLength(1);
  app.store.workspaces.put({ ...stored(), archivedAt: 5 });
  await app.orchestrators.drop(task(), "done");
  expect([task().restart, inbox()]).toEqual([undefined, []]);
});

test("taking it back in the window settles the task before a new request", async () => {
  live.agent.state = "working";
  await restart({ model: "opus" });
  createApi(app)["workspace.restart.cancel"]({ id: config.id });
  expect(task().restart).toBeUndefined();
  await restart({ skills: ["forms"] });
  await look();
  expect(told()).toEqual([expect.stringContaining("The person called off")]);
  expect(stored().restartPending?.skills).toEqual(["forms"]);
});
