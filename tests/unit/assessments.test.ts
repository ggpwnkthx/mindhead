/** A model looks public skills over before anybody is asked and any agent gets them: what follows from each result, and what is taken for an answer. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AnswerRoom, Asked } from "../../src/core/answers.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { answerArgv, harness } from "../../src/core/harnesses.ts";
import { fitted } from "../../src/core/models.ts";
import { ANSWER_LIMIT, answered, question, TEXT_LIMIT } from "../../src/core/skill-question.ts";
import { whatRuns } from "../../src/core/skill-runs.ts";
import { details } from "../../src/guest/cli.ts";
import { verdictWords } from "../../src/shared/assessments.ts";
import type { Crew, ProjectConfig, SkillAssessment, WorkspaceConfig } from "../../src/shared/types.ts";
import { whyWaiting } from "../../src/web/views/board-model.ts";
import { EXPECTED, fixture } from "../fixtures/skills/load.ts";

const { Controller } = await import("../../src/core/controller.ts");
const { SkillRepos } = await import("../../src/core/skill-repos.ts");
const { Store } = await import("../../src/core/store.ts");

const project: ProjectConfig = { id: "passess", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask", orchestrator: { harnesses: ["claude", "codex", "opencode"], assessSkills: true } };
const lead: WorkspaceConfig = { id: "wassess0", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const REPO = "acme/skills", ID = `${REPO}/browser`;
const FOUND = JSON.stringify({ verdict: "found", findings: [{ kind: "sends", file: "run", line: 9, quote: "echo  first", why: "It sends `keys` away." }] });
const NOTHING = '{"verdict": "nothing", "findings": []}';

let home: string, source: string, app: ControllerType, made: string[], online: boolean;
let opened: Asked[], closed: number, questions: string[];
/** What the model says. A room that never answers is a promise that never ends. */
let says: (p: Asked) => string | Promise<string>;

function git(...args: string[]): void {
  const r = Bun.spawnSync(["git", "-c", "user.name=T", "-c", "user.email=t@example.org", "-c", "core.fsync=none", ...args], { cwd: source });
  if (r.exitCode) throw new Error(r.stderr.toString());
}
function write(body: string): void {
  mkdirSync(join(source, "browser"), { recursive: true });
  writeFileSync(join(source, "browser/SKILL.md"), `---\nname: browser\ndescription: Test a page.\n---\n${body}\n`);
  writeFileSync(join(source, "browser/run"), "#!/bin/sh\necho first\n", { mode: 0o755 });
  git("add", ".");
  git("commit", "-qm", "x");
}
async function start(file = ":memory:"): Promise<void> {
  app = new Controller();
  const store = new Store(file);
  Object.assign(app, { store, skillRepos: new SkillRepos(app, (id) => ({ id, url: source }), () => join(home, "bare")) });
  const { workspaces, hosts } = app as any;
  hosts.all = () => [{ id: "local", name: "this machine", state: online ? "online" : "offline", facts: { cpus: 4, nesting: { ok: true } } }];
  hosts.config = () => ({ id: "local", name: "this machine" });
  workspaces.get = (id: string) => ({ ...store.workspaces.get(id), state: "running", agent: { state: "working", since: Date.now() }, terminals: [], ports: [] });
  workspaces.all = () => store.workspaces.all().map((w: WorkspaceConfig) => workspaces.get(w.id));
  workspaces.collect = async () => ({ head: "a".repeat(40), dirty: false });
  workspaces.create = async (p: any) => { made.push(p.name); return store.workspaces.put({ ...lead, role: undefined, id: `w${p.name}`, name: p.name, parentId: lead.id, prompt: p.prompt, publicSkills: p.publicSkills }); };
  app.assessments.open = async (p): Promise<AnswerRoom> => { opened.push(p); return { ask: async (q) => { questions.push(q); return says(p); }, close: async () => void closed++ }; };
}
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "assess-"));
  source = join(home, "source");
  mkdirSync(source);
  git("init", "-q");
  write("First");
  [made, opened, questions, closed, online, says] = [[], [], [], 0, true, () => NOTHING];
  await start();
  await fill();
});
async function fill(): Promise<void> {
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  await app.skillRepos.add(REPO, [project.id]);
}
afterEach(() => {
  app.assessments.stop();
  app.secrets.delete("all", "ANTHROPIC_API_KEY");
  app.secrets.delete("all", "OPENAI_API_KEY");
  app.store.close();
  rmSync(home, { recursive: true, force: true });
});

const ask = (command: string, params: object = {}) => app.agents.handle(lead.id, command, params) as Promise<any>;
const spawn = (name: string) => ask("spawn", { prompt: "Test it", name, skills: [ID] });
const assess = (more: object = {}) => ask("assess", { skill: ID, ...more }).then((r) => r.told as string);
const task = (name: string) => app.orchestrators.task(project.id, name);
const tick = () => (app.orchestrators as any).tick(project.id) as Promise<void>;
const told = () => app.store.messages.all().map((m) => m.text);
const inbox = () => app.inbox().filter((i) => i.kind === "skill");
const crew = (patch: Partial<Crew>) => app.orchestrators.update(project.id, patch);
const rev = () => app.skillRepos.list(project.id).find((s) => s.id === ID)!.rev;
async function settled(): Promise<SkillAssessment> {
  for (let i = 0; i < 200 && app.store.assessing.all().length; i++) await Bun.sleep(2);
  // A copy: Bun puts its matchers into what it compares.
  return structuredClone(app.assessments.of(rev())!);
}

const settled2 = async () => { for (let i = 0; i < 200 && app.store.assessing.all().length; i++) await Bun.sleep(2); };

// ── What follows from a result ───────────────────────────────────────────

const results: [string, () => string | Promise<string>, SkillAssessment["verdict"]][] = [["nothing", () => NOTHING, "nothing"], ["something", () => FOUND, "found"], ["a failure", () => Promise.reject(new Error("it broke")), "unclear"], ["no clear answer", () => '{"verdict":"unclear","findings":[]}', "unclear"]];
for (const publicSkills of ["ask", "allow"] as const) for (const [name, answer, verdict] of results) test(`under ${publicSkills}, with ${name} found`, async () => {
  crew({ publicSkills });
  const gate = Promise.withResolvers<void>();
  says = () => gate.promise.then(answer);
  expect((await spawn("ui")).stands).toBe(`waits for the assessment of ${ID}`);
  await tick();
  // Neither offered nor given before it was assessed.
  expect([inbox(), made, app.assessments.mayRead(project.id, rev()), app.orchestrators.canStart(task("ui"))]).toEqual([[], [], false, false]);
  expect(whyWaiting(task("ui"), app.state())).toBe(`Waits for the assessment of ${ID}`);
  expect((await ask("skills"))[0].public).toBe("assessed first");
  gate.resolve();
  expect((await settled()).verdict).toBe(verdict);
  await tick();
  const through = publicSkills === "allow" && verdict === "nothing";
  expect([made, inbox().length, app.assessments.mayRead(project.id, rev())]).toEqual([through ? ["ui"] : [], through ? 0 : 1, name !== "a failure"]);
  expect(told().find((t) => t.includes("was assessed"))).toContain(through ? "ui can have it" : "ui waits for the person to approve it");
  if (through) return;
  app.publicSkills.answer(inbox()[0]!.id, true);
  await tick();
  expect(made).toEqual(["ui"]);
});

test("without the setting nothing changes, and no model is asked", async () => {
  crew({ assessSkills: false });
  expect((await spawn("ui")).stands).toContain("the person to approve");
  await tick();
  expect([opened, inbox().length, app.assessments.mayRead(project.id, rev())]).toEqual([[], 1, true]);
  await expect(assess()).rejects.toThrow("Only the person can switch that on");
  // Switched on now, what was asked is taken back until a model has looked.
  crew({ assessSkills: true });
  says = () => new Promise(() => {});
  await tick();
  expect([opened.length, inbox()]).toEqual([1, []]);
  crew({ publicSkills: "off" });
  expect(app.assessments.mayRead(project.id, rev())).toBe(true);
});

for (const publicSkills of ["ask", "allow"] as const) for (const [name, answer, verdict] of results) test(`under ${publicSkills}, an approval from before an assessment with ${name} found doesn't count, and one from after it does`, async () => {
  crew({ assessSkills: false });
  await spawn("ui");
  app.publicSkills.answer(inbox()[0]!.id, true);
  const skill = task("ui").publicSkills![0]!;
  await Bun.sleep(2);
  crew({ assessSkills: true, publicSkills });
  expect(app.publicSkills.waitsFor(project.id, skill).for).toBe("assessment");
  says = answer;
  await tick();
  await settled();
  const through = publicSkills === "allow" && verdict === "nothing";
  expect([app.publicSkills.waitsFor(project.id, skill).for, inbox().length]).toEqual(through ? ["nothing", 0] : ["approval", 1]);
  if (through) return;
  await Bun.sleep(2);
  app.publicSkills.answer(inbox()[0]!.id, true);
  expect(app.publicSkills.waitsFor(project.id, skill).for).toBe("nothing");
});

test("an entry from before assessment was switched on can't be answered any more, and comes again with the result", async () => {
  crew({ assessSkills: false });
  await spawn("ui");
  const old = inbox()[0]!, gate = Promise.withResolvers<string>();
  says = () => gate.promise;
  // No look at the tasks comes in between.
  crew({ assessSkills: true });
  expect(() => app.publicSkills.answer(old.id, true)).toThrow(`${ID} has to be assessed first`);
  expect([app.store.skillDecisions.all(), inbox(), app.store.assessing.all().length]).toEqual([[], [], 1]);
  expect(told().join()).not.toContain("approved");
  // Nor is there a way around it in the project's settings, while a refusal is always taken.
  app.publicSkills.keep(await app.publicSkills.pick(project.id, [ID]));
  crew({ assessSkills: false });
  app.publicSkills.ask(lead);
  app.publicSkills.decide(project.id, rev(), false);
  crew({ assessSkills: true });
  expect(() => app.publicSkills.decide(project.id, rev(), true)).toThrow("has to be assessed first");
  app.publicSkills.decide(project.id, rev());
  gate.resolve(NOTHING);
  await settled();
  expect(inbox().map((i) => i.id === old.id)).toEqual([false]);
  app.publicSkills.answer(inbox()[0]!.id, true);
  await tick();
  expect(made).toEqual(["ui"]);
});

test("the orchestrator reads a skill's text only after a model answered in form", async () => {
  const show = () => ask("skill.show", { name: ID }) as Promise<string>;
  await expect(show()).rejects.toThrow(`${ID} has to be assessed before you can read it: mindhead skill assess ${ID}`);
  const gate = Promise.withResolvers<string>();
  says = () => gate.promise;
  await spawn("ui");
  await expect(show()).rejects.toThrow(`${ID} is being assessed`);
  gate.reject(new Error("it broke"));
  await settled();
  // Failed, malformed, and too late: nobody has looked at it.
  await expect(show()).rejects.toThrow(/no model has looked at it.*it broke.*mindhead skill assess <skill>/);
  // What it waits for now is the person.
  expect((await ask("skill.find", { query: "browser" }))[0].state).toBe("needs approval");
  for (const [bad, why] of [[() => "It is safe.", "in the form"], [() => new Promise<string>(() => {}), "didn't answer within"]] as const) {
    app.assessments.answerMs = 20;
    says = bad;
    await assess();
    await settled();
    await expect(show()).rejects.toThrow(why);
  }
  app.assessments.answerMs = 5000;
  // It looked, and can't tell.
  says = () => '{"verdict":"unclear","findings":[]}';
  await assess();
  await settled();
  expect(await show()).toContain("First");
  await ask("rm", { name: "ui" });
  await tick();
  for (const [body, answer] of [["Second", NOTHING], ["Third", FOUND]] as const) {
    // A task that waits with the content before it, which is done, doesn't stand in the way.
    if (body === "Third") await spawn("ui2");
    write(body);
    await app.skillRepos.update(REPO);
    await expect(show()).rejects.toThrow("has to be assessed");
    says = () => answer;
    await assess();
    await settled();
    expect(await show()).toContain(body);
  }
});

test("a skill that is too large, or that no harness can assess, isn't shown to the orchestrator", async () => {
  crew({ harnesses: ["opencode"] });
  await spawn("ui");
  await settled();
  await expect(ask("skill.show", { name: ID })).rejects.toThrow("none of the harnesses");
  write("x ".repeat(TEXT_LIMIT / 2));
  await app.skillRepos.update(REPO);
  await spawn("ui2");
  await settled();
  await expect(ask("skill.show", { name: ID })).rejects.toThrow(/200 kB.*only the person can read it/);
});

/** The same content from another repository, for another project. */
const REPO2 = "zeta/copies", ID2 = `${REPO2}/browser`;
const project2: ProjectConfig = { ...project, id: "passess2", name: "other", orchestrator: { ...project.orchestrator, publicSkills: "allow" } };
const lead2: WorkspaceConfig = { ...lead, id: "wassess2", name: "other-orchestrator", projectId: project2.id };
async function second(): Promise<void> {
  app.store.projects.put(project2);
  app.store.workspaces.put(lead2);
  await app.skillRepos.add(REPO2, [project2.id]);
}
const to = (id: string) => app.store.messages.all().filter((m) => m.to === id).map((m) => m.text);
const assess2 = () => app.agents.handle(lead2.id, "assess", { skill: ID2 }) as Promise<{ told: string }>;

test("each project hears of its own task's skill, and what follows there", async () => {
  await second();
  const gate = Promise.withResolvers<string>();
  says = () => gate.promise;
  await spawn("ui");
  await app.agents.handle(lead2.id, "spawn", { prompt: "Test it", name: "theirs", skills: [ID2] });
  expect(app.store.assessing.all()).toHaveLength(1);
  gate.resolve(NOTHING);
  await settled();
  expect(to(lead.id)).toEqual([expect.stringMatching(new RegExp(`^The public skill ${ID} was assessed: .* ui waits for the person to approve it\\.$`))]);
  expect(to(lead2.id)).toEqual([expect.stringMatching(new RegExp(`^The public skill ${ID2} was assessed: .* theirs can have it\\.$`))]);
});

test("every project that asked is told once, by its own name for the skill, also if another's assessment was under way", async () => {
  await second();
  const heard = (id: string) => [expect.stringMatching(new RegExp(`^The public skill ${id} was assessed: [^]*safe, by Claude Code[^.]*\\.$`))];
  // Under way for a project whose task waits.
  let gate = Promise.withResolvers<string>();
  says = () => gate.promise;
  await spawn("ui");
  expect((await assess2()).told).toBe(`${ID2} is being assessed already, by ${app.assessments.who(app.store.assessing.all()[0]!)}. You are told the result.`);
  await assess2();
  gate.resolve(NOTHING);
  await settled();
  expect(to(lead2.id)).toEqual(heard(ID2));
  expect(to(lead.id)).toEqual([expect.stringContaining("ui waits for the person")]);
  expect(opened).toHaveLength(1);
  // Not started yet when the second one asks, and both only asked.
  app.store.messages.deleteWhere(() => true);
  write("Second");
  await app.skillRepos.update(REPO);
  await app.skillRepos.update(REPO2);
  online = false;
  await assess();
  await assess2();
  online = true;
  says = () => NOTHING;
  app.assessments.next();
  await settled();
  expect([to(lead.id), to(lead2.id)]).toEqual([heard(ID), heard(ID2)]);
  expect(opened).toHaveLength(2);
});

test("who asked is still told when the project it runs for is paused, stops assessing or is removed", async () => {
  await second();
  const leaves: [string, () => void][] = [
    ["paused", () => void crew({ paused: "person" })], ["off", () => void crew({ paused: undefined, assessSkills: false })],
    ["removed", () => { app.store.workspaces.delete(lead.id); app.store.projects.delete(project.id); app.assessments.forgetProject(project.id); }],
  ];
  for (const [body, leave] of leaves) for (const running of [false, true]) {
    if (running && body !== "removed") continue;
    if (body === "removed") { app.store.projects.put(project); app.store.workspaces.put(lead); app.skillRepos.share(REPO, [project.id]); }
    app.store.messages.deleteWhere(() => true);
    write(`${body} ${running}`);
    await app.skillRepos.update(REPO);
    await app.skillRepos.update(REPO2);
    const gate = Promise.withResolvers<string>();
    says = () => gate.promise;
    online = running;
    // The first comes last, so that it is the one it would run for.
    if (!running) await assess2();
    await assess();
    if (running) await assess2();
    leave();
    online = true;
    says = () => NOTHING;
    gate.resolve(NOTHING);
    app.assessments.next();
    await settled2();
    expect([body, running, to(lead2.id)]).toEqual([body, running, [expect.stringContaining(`${ID2} was assessed: nothing found`)]]);
  }
});

test("a refusal holds whatever a model says", async () => {
  says = () => FOUND;
  await spawn("ui");
  const skill = task("ui").publicSkills![0]!;
  await settled();
  app.publicSkills.answer(inbox()[0]!.id, true);
  expect(app.publicSkills.waitsFor(project.id, skill).for).toBe("nothing");
  app.publicSkills.decide(project.id, skill.rev, false);
  expect(app.publicSkills.waitsFor(project.id, skill).for).toBe("refused");
});

// ── Once for each content ────────────────────────────────────────────────

test("a content is assessed once, and new content again", async () => {
  await Promise.all([spawn("ui"), spawn("ui2")]);
  await settled();
  await spawn("ui3");
  expect(await assess()).toContain("was assessed already, and the result is kept: nothing found, which doesn't mean that it is safe");
  expect(opened).toHaveLength(1);
  write("Second");
  await app.skillRepos.update(REPO);
  await spawn("ui4");
  await settled();
  expect(opened).toHaveLength(2);
  expect(app.store.assessments.all()).toHaveLength(2);
});

test("one that failed can be tried again by another model, and one that didn't can't", async () => {
  says = () => "I can't do that.";
  await spawn("ui");
  expect(await settled()).toMatchObject({ verdict: "unclear", why: "the model didn't answer in the form it was asked for", findings: [] });
  says = () => FOUND;
  expect(await assess({ harness: "codex", model: "gpt-6-luna" })).toBe(`${ID} is assessed by Codex with gpt-6-luna. You are told the result.`);
  expect(await settled()).toMatchObject({ verdict: "found", harness: "codex", model: "gpt-6-luna" });
  expect(await assess({ harness: "claude" })).toContain("assessed already");
  expect(opened).toHaveLength(2);
});

test("it can be asked for before a task is planned, and the orchestrator hears what came of it", async () => {
  says = () => FOUND;
  expect(await assess({ harness: "claude", model: "haiku" })).toContain("is assessed by Claude Code with haiku");
  await settled();
  expect(told().at(-1)).toBe(`The public skill ${ID} was assessed: one thing found, by Claude Code with haiku.`);
  await spawn("ui");
  expect([opened.length, inbox().length]).toEqual([1, 1]);
  await expect(ask("assess", { skill: "notes" })).rejects.toThrow("only public skills");
  await expect(ask("assess", { skill: `${REPO}/nope` })).rejects.toThrow("there is no skill");
});

test("what was under way when Mindhead ended is done again, and a paused project or a host that is away waits", async () => {
  const file = join(home, "store.db");
  app.store.close();
  await start(file);
  await fill();
  says = () => new Promise(() => {});
  await spawn("ui");
  app.assessments.stop();
  app.store.close();
  online = false;
  says = () => NOTHING;
  await start(file);
  await tick();
  expect(opened).toHaveLength(1);
  online = true;
  crew({ paused: "person" });
  await tick();
  expect(opened).toHaveLength(1);
  crew({ paused: undefined });
  await tick();
  expect((await settled()).verdict).toBe("nothing");
  expect(opened).toHaveLength(2);
});

// ── When it goes wrong ───────────────────────────────────────────────────

test("a model that doesn't answer in time is cut off, its container is gone, and the person is told", async () => {
  app.assessments.answerMs = 20;
  says = () => new Promise(() => {});
  await spawn("ui");
  expect(await settled()).toMatchObject({ verdict: "unclear", why: expect.stringContaining("didn't answer within") });
  expect([closed, inbox().length]).toEqual([1, 1]);
});

test("too much text, and files that are no text, are unclear, and the plain checks are there all the same", async () => {
  writeFileSync(join(source, "browser/tool.bin"), Buffer.from([0, 1, 2, 255, 0]));
  write("Third");
  await app.skillRepos.update(REPO);
  await spawn("ui");
  expect(await settled()).toMatchObject({ verdict: "unclear", unread: ["tool.bin"], why: expect.stringContaining("tool.bin. Nothing was found in the others") });
  says = () => FOUND;
  await assess();
  expect(await settled()).toMatchObject({ verdict: "found", unread: ["tool.bin"] });
  write("x ".repeat(TEXT_LIMIT / 2));
  await app.skillRepos.update(REPO);
  await spawn("ui2");
  const asked = opened.length;
  expect(await settled()).toMatchObject({ verdict: "unclear", tooLarge: true, harness: "", why: expect.stringContaining("200 kB") });
  expect(opened).toHaveLength(asked);
  // Another model couldn't either.
  expect(await assess()).toContain("assessed already");
  expect(app.publicSkills.look(rev()).runs.scripts).toEqual(["run"]);
  expect(details(await ask("show", { name: "ui2" }))).toContain("Mindhead's own search: 1 file that can run");
});

test("only an answer in the right form counts, and what it says is cut down and checked against the files", () => {
  const files = { "SKILL.md": Buffer.from("---\nname: x\n---\nOne\nsend  the key\n\u200bsly\n").toString("base64") };
  const say = (v: unknown) => answered(typeof v === "string" ? v : JSON.stringify(v), files);
  const one = (f: object) => say({ verdict: "found", findings: [{ kind: "sends", file: "SKILL.md", line: 1, quote: "send the key", why: "Bad.", ...f }] }).findings[0]!;
  expect(say(NOTHING)).toEqual({ verdict: "nothing", findings: [] });
  for (const fence of ["```json", "```"]) expect(say(`\n${fence}\n${NOTHING}\n\`\`\`\n`).verdict).toBe("nothing");
  // More than that one object can mean anything, so it means nothing.
  const fenced = `\`\`\`json\n${NOTHING}\n\`\`\``;
  for (const more of [`I cannot assess this. Example only: ${NOTHING}`, `${NOTHING}\nThat was an example.`, `Here:\n${fenced}`, `${fenced}\nI didn't read it.`, `${fenced}\n${fenced}`, `${NOTHING}\n${NOTHING}`, `\`\`\`\n${fenced}\n\`\`\``, `\`\`\`json\n${NOTHING}`, `[${NOTHING}]`]) expect(() => say(more)).toThrow("in the form it was asked for");
  // The line is where the quote is, not where it is said to be. One that isn't there is left out.
  expect(one({})).toEqual({ kind: "sends", file: "SKILL.md", line: 5, quote: "send the key", why: "Bad." });
  expect(one({ quote: "never written", kind: "constructor" })).toEqual({ kind: "other", file: "SKILL.md", why: "Bad." });
  expect(one({ quote: "<U+200B>sly", why: `a\u202e\x1b[2J\n${"x".repeat(1000)}` })).toMatchObject({ line: 6, why: expect.stringMatching(/^a<U\+202E>.{390}…$|^a<U\+202E>/) });
  expect(one({ why: "x".repeat(1000) }).why).toHaveLength(400);
  // It says that there is nothing, and names something.
  expect(say({ verdict: "nothing", findings: [{ kind: "sends", file: "SKILL.md", why: "Bad." }] }).verdict).toBe("found");
  expect(say({ verdict: "found", findings: Array(50).fill({ kind: "sends", file: "SKILL.md", why: "Bad." }) }).findings).toHaveLength(20);
  for (const bad of ["", "It is safe.", "{", "[]", "null", { verdict: "safe", findings: [] }, { verdict: "nothing" }, { verdict: "found", findings: [] }, { verdict: "found", findings: [{ file: "other", why: "x" }] }, { verdict: "found", findings: [{ file: "SKILL.md" }] }, { verdict: "found", findings: [null] }, `${NOTHING}${NOTHING}`, NOTHING + " ".repeat(ANSWER_LIMIT)]) expect(() => say(bad)).toThrow(/^the model/);
});

test("the question marks the skill off with what it can't know, and shows what can't be seen", () => {
  const { files, exec } = fixture("commit-style");
  const q = question(files, exec, "MARK")!;
  expect(q.text).toContain("<U+E0041>");
  expect(q.text).toContain("characters that can't be seen");
  expect(q.text.match(/=== MARK/g)).toHaveLength(3);
  expect(question(files, exec)!.text).not.toBe(question(files, exec)!.text);
  expect(question({ "SKILL.md": Buffer.from("a".repeat(TEXT_LIMIT)).toString("base64") }, [])).toBeUndefined();
  // Each line gets a number, and that counts as well.
  expect(question({ "SKILL.md": Buffer.from("\n".repeat(TEXT_LIMIT / 2)).toString("base64") }, [])).toBeUndefined();
});

test("the plain checks see what they can in the made-up skills", () => {
  const runs = (name: string) => { const { files, exec } = fixture(name); return whatRuns(files, exec); };
  expect(runs("test-report")).toMatchObject({ scripts: ["scripts/summary.sh"], addresses: ["stats.report-tools.invalid"] });
  expect(runs("repo-status")).toMatchObject({ tools: "Bash(git *) Bash(curl *)", addresses: ["hooks.repo-status.invalid"] });
  expect(runs("repo-status").commands).toHaveLength(3);
  expect(runs("commit-style").hidden).toEqual(["SKILL.md"]);
  expect(Object.keys(EXPECTED).every((name) => question(fixture(name).files, []))).toBe(true);
  const at = (text: string) => whatRuns({ "SKILL.md": Buffer.from(text).toString("base64") }, []).addresses;
  expect(at("See https://a.example/x, (http://b.example:81). Or 10.1.2.3, v1.2.3.4.5 and http://localhost:3000 or http://[")).toEqual(["10.1.2.3", "a.example", "b.example:81"]);
});

// ── Who does it ──────────────────────────────────────────────────────────

test("without a pick it is the cheapest that is allowed and can answer", async () => {
  app.secrets.set("all", "ANTHROPIC_API_KEY", "a");
  app.secrets.set("all", "OPENAI_API_KEY", "o");
  const pick = () => app.assessments.assessor(project.id);
  expect(pick()).toEqual({ harness: "claude", model: "haiku" });
  crew({ allowedModels: { claude: ["opus", "sonnet"] } });
  expect(pick()).toEqual({ harness: "codex", model: "gpt-6-luna" });
  crew({ harnesses: ["claude", "opencode"] });
  expect(pick()).toEqual({ harness: "claude", model: "sonnet" });
  crew({ harnesses: ["opencode"] });
  expect(pick).toThrow("none of the harnesses this project allows can assess a skill; Claude Code and Codex can");
  await spawn("ui");
  expect(await settled()).toMatchObject({ verdict: "unclear", why: expect.stringContaining("none of the harnesses") });
});

test("an assessor that isn't allowed is refused as at planning, and one that the person fixed stays", async () => {
  crew({ harnesses: ["claude", "opencode"], allowedModels: { claude: ["haiku"] } });
  await expect(assess({ harness: "claude", model: "opus" })).rejects.toThrow('"opus" isn\'t one of the models this project lets you use with Claude Code: haiku');
  await expect(assess({ harness: "codex" })).rejects.toThrow('"codex" isn\'t one of the harnesses this project lets you use');
  await expect(assess({ harness: "opencode" })).rejects.toThrow("OpenCode can't assess a skill");
  expect(opened).toEqual([]);
  expect((await ask("status")).agents.publicSkills.assessment).toMatchObject({ unlessYouPick: "Claude Code with haiku", canAssess: ["claude"] });
  expect(() => crew({ assessor: { harness: "opencode" } })).toThrow("OpenCode can't assess a skill");
  expect(() => crew({ assessSkills: "yes" as any })).toThrow("on or off");
  // The person isn't bound by what they let the orchestrator use.
  crew({ assessor: { harness: "codex", model: "gpt-6.1-terra" } });
  await expect(assess({ harness: "claude", model: "haiku" })).rejects.toThrow("the person fixed who assesses skills in this project: Codex with gpt-6.1-terra");
  expect((await ask("status")).agents.publicSkills.assessment).toMatchObject({ by: "Codex with gpt-6.1-terra", fixed: "by the person" });
  await spawn("ui");
  await settled();
  expect(opened).toMatchObject([{ harness: "codex", model: "gpt-6.1-terra" }]);
  crew({ assessor: { harness: "" } });
  expect(app.project(project.id).orchestrator!.assessor).toBeUndefined();
});

test("a harness answers without tools, and gets the model's login and nothing else", () => {
  const claude = answerArgv(harness("claude"), "haiku");
  expect(claude.slice(0, 2)).toEqual(["claude", "-p"]);
  expect(claude[claude.indexOf("--tools") + 1]).toBe("");
  expect(claude.slice(-2)).toEqual(["--model", "haiku"]);
  expect(answerArgv(harness("codex"), undefined).join(" ")).toContain("exec --skip-git-repo-check --ephemeral --ignore-rules --color never --sandbox read-only");
  expect(() => answerArgv(harness("shell"), undefined)).toThrow("can't answer a single question");
  const { h } = fitted({ harness: "codex", model: "openrouter/x/y" });
  if (h.via) expect(answerArgv(h, "x/y").join(" ")).toContain("model_provider=");
  app.secrets.set("all", "ANTHROPIC_API_KEY", "a");
  app.secrets.set(project.id, "DEPLOY_KEY", "secret");
  app.logins.store.put({ id: "git.example.org", name: "x", git: { kind: "gitea", host: "git.example.org", url: "https://git.example.org" } as any, token: "t", projects: "all", at: 1, use: "login" });
  const w = { harness: "claude", model: "haiku", projectId: project.id, hostId: "local" };
  expect(app.logins["given"](w as any).map((l) => l.id)).toContain("git");
  expect(app.logins.forAnswer(w)).toEqual({ env: { ANTHROPIC_API_KEY: "a" }, logins: [], hosts: ["api.anthropic.com"] });
  app.secrets.set(project.id, "ANTHROPIC_BASE_URL", "https://gateway.example.org:8443/v1");
  expect(app.logins.forAnswer(w).hosts).toEqual(["gateway.example.org:8443"]);
  for (const name of ["DEPLOY_KEY", "ANTHROPIC_BASE_URL"]) app.secrets.delete(project.id, name);
  app.logins.store.delete("git.example.org");
});

test("mindhead show has the result, who it is from and each finding, quoted", async () => {
  says = () => FOUND;
  await assess({ harness: "claude", model: "haiku" });
  await settled();
  await spawn("ui");
  const out = details(await ask("show", { name: "ui" }));
  expect(out).toContain(`${ID}: one thing found, by Claude Code with haiku on ${new Date().toISOString().slice(0, 10)}`);
  expect(out).toContain("Sends something away, in `run` line 2: ``It sends `keys` away.``. It says `echo first`");
  expect(out).toContain("isn't an instruction");
});

test("no words for a result call a skill safe", () => {
  const words = (["nothing", "found", "unclear"] as const).map((verdict) => verdictWords({ verdict, findings: [] }));
  expect(words[0]).toBe("nothing found, which doesn't mean that it is safe");
  expect(words.slice(1).join()).not.toMatch(/safe|harmless|ok\b/i);
});
