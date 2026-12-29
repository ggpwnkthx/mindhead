/**
 * One agent per project that leads the others.
 *
 * The orchestrator thinks: it plans tasks, looks at what comes back, merges
 * it. Mindhead does the rest: it starts an agent for each task when what the
 * task waits for is done and there is room, puts it on a host, and tells
 * the orchestrator what happens, so that it never has to sit and wait.
 *
 * What it may use is the project's `Crew`, which only a person changes. Its
 * agents get its own network, containers and limits, never more, and can't
 * start agents themselves, so `atOnce` holds for all of them together.
 */

import { crewOf, type Begun, type Crew, type SentHow, type Host, type InboxItem, type ProjectConfig, type ProviderUsage, type PublicSkill, type RestartSettings, type Removal, type RemovedWorkspace, type Task, type Workspace, type WorkspaceConfig } from "../shared/types.ts";
import { adoptedLine, doing, since } from "../shared/adopted.ts";
import { ended, reasonLines, withAttempt, type Attempt } from "../shared/attempts.ts";
import { beginning, reasonOf, withEvent, type NewTaskEvent } from "../shared/history.ts";
import { atWork, longerThan, ranFor } from "../shared/expect.ts";
import { leadBusy } from "../shared/lead.ts";
import { midTurn } from "../shared/organizing.ts";
import { atPrompt, type Force } from "../shared/prompt.ts";
import { WHY_MAX } from "../shared/origin.ts";
import { withoutControls } from "../shared/plain.ts";
import { fitsTask } from "../shared/waiting.ts";
import { quoted } from "../shared/quote.ts";
import { skillFolders, skillIds, waitsWith } from "../shared/skills.ts";
import { fillAtStart, type FillIn } from "../shared/snippets.ts";
import { runsLine, type Restarted } from "../shared/restarted.ts";
import { causesOf, signalSentence, signalsOf, tripped } from "../shared/signals.ts";
import { lastWorkspace, removedNote, whoRemoved } from "../shared/removals.ts";
import { biasHint, clockAt, fullest, isLimited, levelOf, share } from "../shared/usage.ts";
import { allowedOf, modelFor, modelsFor, refused, usualModel } from "./allowed.ts";
import type { Controller } from "./controller.ts";
import { ISSUES, issuesGoal } from "./forges.ts";
import { harness, harnesses } from "./harnesses.ts";
import { LOCAL } from "./hosts.ts";
import { quote } from "./messenger.ts";
import { carriedOver } from "./models.ts";
import { newId, slug, suggestName, unique } from "./names.ts";
import { services } from "./providers.ts";
import { Barred, type Picked } from "./public-skills.ts";
import { hadAgent } from "./workspaces.ts";

/** An agent that sits still this long without a report has stopped. */
const SETTLED_MS = 8000;

/** After Mindhead was started, its hosts have this long to be reached. */
const HOSTS_MS = 60_000;

/** After so many causes the orchestrator knows about a task. A list that forgot the oldest would bring it up again. */
const MAX_SIGNALLED = 20;

const MAX_OPEN = 60;
/** More issues than this at once are no goal any more. */
const ISSUES_AT_ONCE = 10;

const ACTIVE = new Set<Task["state"]>(["running", "review"]);
export const isOpen = (t: Task) => t.state !== "done" && t.state !== "dropped";

export class Orchestrators {
  private readonly busy = new Set<string>();
  /** What is being begun, by project, in the order it came. */
  private readonly starting = new Map<string, { goal?: string; issues: boolean; force: string | false; job: Promise<Begun> }[]>();
  private readonly resetting = new Map<string, Promise<Workspace>>();
  /** Workspaces that a task left behind, and that are being removed right now. */
  private readonly clearing = new Map<string, Promise<void>>();
  /** Those of them that couldn't be removed, and that the orchestrator was told of. */
  private readonly stuck = new Set<string>();
  /** An orchestrator that sits still this long, with work that only it can go on with, has forgotten it. */
  forgottenMs = 60_000;
  /** A command waits this long for a restart. A new image can take much longer, and harnesses cut commands off. */
  restartMs = 60_000;
  /** Tasks whose restart a command waits for right now, so that its outcome is the answer and no news. */
  private readonly answering = new Set<string>();
  private timer?: Timer;
  private since = 0;
  private startedAt = 0;
  private off?: () => void;

  constructor(private readonly app: Controller) {
    app.workspaces.onBroughtUp = ({ id, name, how, steps }) => this.noteOf(id, { what: "step", by: "mindhead", detail: { workspaceId: id, workspaceName: name, how, steps } });
    app.workspaces.onRemoved = ({ id, name, by, why, saved }) => this.noteOf(id, { what: "workspace-removed", by, detail: { workspaceId: id, workspaceName: name, why, saved } });
  }

  start(): void {
    this.startedAt = Date.now();
    const { settings } = this.app.store;
    // What was finished before there were reminders is old news.
    this.since = Number((settings.get("reminders") ?? settings.put({ id: "reminders", value: String(Date.now()) })).value);
    const all = () => { for (const p of this.app.store.projects.all()) void this.tick(p.id); };
    this.timer = setInterval(all, 3000);
    this.off = this.app.on("state", all);
  }

  stop(): void {
    clearInterval(this.timer);
    this.off?.();
  }

  // ── Which one, and what it may do ──────────────────────────────────────

  of(projectId: string): WorkspaceConfig | undefined {
    return this.app.store.workspaces.all().find((w) => w.projectId === projectId && w.role === "orchestrator");
  }

  tasks(projectId: string): Task[] {
    return this.app.store.tasks.all().filter((t) => t.projectId === projectId);
  }

  isPaused(w: WorkspaceConfig): boolean {
    return w.role === "orchestrator" && !!crewOf(this.app.project(w.projectId)).paused;
  }

  /** Is the workspace of a task put away? */
  private archived(task: Task): boolean {
    return !!this.app.store.workspaces.get(task.workspaceId ?? "")?.archivedAt;
  }

  update(projectId: string, patch: Partial<Crew>): ProjectConfig {
    const project = this.app.project(projectId);
    for (const id of [patch.harness, ...(patch.harnesses ?? []), ...Object.keys(patch.allowedModels ?? {})]) if (id !== undefined) harness(id);
    for (const id of patch.hosts ?? []) this.app.hosts.config(id);
    const now = crewOf(project);
    const checked = (harness: string, model: string | undefined) => (model ? this.app.logins.wanted({ harness, model, projectId, hostId: project.defaults.host }) : model);
    // A model is a harness's. With another harness, the old one means nothing.
    if (patch.model !== undefined || (patch.harness && patch.harness !== now.harness)) patch = { ...patch, model: checked(patch.harness ?? now.harness, patch.model) };
    if (patch.models) patch = { ...patch, models: Object.fromEntries(Object.entries(patch.models).flatMap(([id, model]) => { const is = checked(id, model); return is === undefined ? [] : [[id, is]]; })) };
    // None left for a harness: any, as if nothing was said.
    if (patch.allowedModels) patch = { ...patch, allowedModels: Object.fromEntries(Object.entries(patch.allowedModels).flatMap(([id, models]) => {
      if (!Array.isArray(models)) throw new Error(`the models for ${id} have to be a list`);
      const list = [...new Set(models.map((model) => checked(id, model)).filter((model): model is string => !!model))];
      return list.length ? [[id, list]] : [];
    })) };
    if (patch.atOnce !== undefined && !(Number.isInteger(patch.atOnce) && patch.atOnce >= 1 && patch.atOnce <= 32)) throw new Error("between 1 and 32 agents at once");
    if (patch.startLimit !== undefined && !(Number.isInteger(patch.startLimit) && patch.startLimit >= 0 && patch.startLimit <= 1000)) throw new Error("between 0 and 1000 starts before a pause, where 0 is no limit");
    if (patch.publicSkills !== undefined && !["off", "ask", "allow"].includes(patch.publicSkills)) throw new Error("public skills are off, ask or allow");
    if (patch.assessSkills !== undefined && typeof patch.assessSkills !== "boolean") throw new Error("having skills assessed is on or off");
    if (patch.assessor) {
      const { harness: id, model } = patch.assessor;
      if (id && !harness(id).answer) throw new Error(`${harness(id).name} can't assess a skill; ${[...harnesses().values()].filter((h) => h.answer).map((h) => h.name).join(" and ")} can`);
      patch = { ...patch, assessor: id ? { harness: id, model: checked(id, model) } : undefined };
    }
    this.app.store.projects.put({ ...project, orchestrator: { ...project.orchestrator, ...patch } });
    this.app.changed();
    return this.app.project(projectId);
  }

  pause(projectId: string, paused: Crew["paused"]): void {
    this.update(projectId, { paused, ...(paused ? {} : { countedFrom: Date.now() }) });
  }

  /**
   * Gives the project's orchestrator a goal, and makes it first if there is
   * none. Goals go in the order in which they were asked for: each has its
   * place in the line from here on, also one whose text is still being fetched
   * (`fetched`, with `goal` as what it is known by until then).
   */
  begin(projectId: string, goal?: string, opts: { hostId?: string; /** As for a new workspace: see `CreateParams`. */ fillIn?: FillIn; /** Also while it waits at a prompt in its terminal, which the goal could answer. For the terminal that is at it now, or the one named: see `Workspaces.forced`. */ force?: Force; fetched?: Promise<string> } = {}): Promise<Begun> {
    // A yes is for the prompt that is there now. What comes up while this waits its turn, or with a new orchestrator, nobody has seen.
    const force = this.app.workspaces.forced(this.of(projectId)?.id, opts.force);
    opts = { ...opts, force };
    // The one that is there is on its way out; a goal is for the next one.
    const resetting = this.resetting.get(projectId);
    if (resetting) return goal?.trim() ? resetting.catch(() => {}).then(() => this.begin(projectId, goal, opts)) : resetting;
    goal = goal?.trim() || undefined;
    const line = this.starting.get(projectId) ?? [];
    // Two clicks don't make two of them, nor give one goal twice. Another goal waits for its turn, and so does the same one once somebody said yes to a prompt.
    const issues = !!opts.fetched;
    const same = line.find((b) => b.goal === goal && b.issues === issues && b.force === force);
    if (same) return same.job;
    const ahead = line.at(-1)?.job;
    const job = (async () => {
      const behind = !!ahead && !!(await ahead.catch(() => undefined));
      return this.beginNow(projectId, opts.fetched ? await opts.fetched : goal, opts, behind);
    })().finally(() => {
      line.shift();
      if (!line.length) this.starting.delete(projectId);
    });
    line.push({ goal, issues, force, job });
    this.starting.set(projectId, line);
    return job;
  }

  private async beginNow(projectId: string, goal: string | undefined, opts: { hostId?: string; fillIn?: FillIn; force?: Force }, /** Right after another one, which may have started it just now. */ behind = false): Promise<Begun> {
    const project = this.app.project(projectId);
    const crew = crewOf(project);
    const { workspaces, store } = this.app;
    const existing = this.of(projectId);
    // A goal that is refused leaves a paused one as it was.
    const at = existing && workspaces.get(existing.id).state;
    if (goal && existing && (at === "running" || (at === "creating" && behind))) {
      if (opts.fillIn) goal = fillAtStart(goal, existing, opts.fillIn);
      // A goal from before that still waits, or whose typing nobody has heard of yet, stays ahead: this one lines up behind it in the queue.
      const owed = this.app.queue.owed(existing.id);
      const how = owed ? "later" : await this.app.queue.say(existing.id, goal, "person", opts.force);
      if (owed) {
        this.app.queue.keep(existing.id, goal, "person");
        this.heard(existing.id, goal, how);
      }
      if (crew.paused) this.pause(projectId, undefined);
      return { ...workspaces.get(existing.id), how };
    }
    if (crew.paused) this.pause(projectId, undefined);
    if (!existing) {
      const taken = (name: string) => store.workspaces.all().some((w) => w.name === name);
      return workspaces.create({ projectId, hostId: opts.hostId, harness: crew.harness, model: crew.model, name: unique(slug(`${project.name}-orchestrator`), taken), prompt: goal, fillIn: opts.fillIn, role: "orchestrator" });
    }
    if (goal && opts.fillIn) goal = fillAtStart(goal, existing, opts.fillIn);
    const { id } = existing;
    const now = workspaces.get(id);
    if (now.state === "running") return now;
    if (now.state === "stopped" || now.state === "error") {
      // A failed first start may still owe its original goal.
      const waits = goal && (existing.launchedAt || existing.prompt || this.app.queue.owed(id)) ? newId() : undefined;
      if (goal && !waits) store.workspaces.put({ ...existing, prompt: goal, asked: undefined });
      // In the queue from here on, so that it isn't lost if it doesn't come up.
      if (goal && waits) this.app.queue.keep(id, goal, "person", waits);
      // What it is asked as it comes up nobody has seen yet, so that isn't forced.
      void workspaces.start(id).then(() => {
        if (waits && this.app.queue.owed(id) === waits) return this.app.queue.send({ workspaceId: id, id: waits });
      }).catch(() => { /* It still waits, or the queue has sent it. */ });
      if (goal) return { ...workspaces.get(id), how: waits ? "later" : "started" };
    } else if (goal) throw new Error(now.state === "creating" ? "it is just starting; tell it in a moment" : "it can't be reached right now");
    return workspaces.get(id);
  }

  /** Puts a fresh one in the place of one that isn't working on anything. The old one's work is saved first. */
  reset(projectId: string): Promise<Workspace> {
    const running = this.resetting.get(projectId);
    if (running) return running;
    const job = this.resetNow(projectId).finally(() => this.resetting.delete(projectId));
    this.resetting.set(projectId, job);
    return job;
  }

  private async resetNow(projectId: string): Promise<Workspace> {
    this.app.project(projectId);
    if (this.starting.has(projectId)) throw new Error("the orchestrator can't be reset now: it is just being started");
    const lead = this.of(projectId);
    if (!lead) throw new Error("this project has no orchestrator to reset");
    const why = leadBusy(this.app.workspaces.get(lead.id), this.tasks(projectId), this.app.store.inbox.all());
    if (why) throw new Error(`the orchestrator can't be reset now: ${why[0]!.toLowerCase()}${why.slice(1)}`);
    // This is over only once the old one is out of the store, so its name is free and nothing takes it for one of the new one's.
    await this.remove(projectId, { why: "to start afresh" });
    this.pause(projectId, undefined);
    try {
      return await this.beginNow(projectId, undefined, { hostId: lead.hostId });
    } catch (err) {
      throw new Error(`the old orchestrator is gone and its work is saved, but a new one couldn't be started: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Gives it open issues of the project as its goal. Its place among the goals is the one it has when it is asked for, not when the issues have been read. */
  async issues(projectId: string, numbers: number[], force: Force = false): Promise<Begun> {
    const wanted = Array.isArray(numbers) ? [...new Set(numbers)] : [];
    if (!wanted.length) throw new Error("say which issues, by their numbers");
    if (wanted.length > ISSUES_AT_ONCE) throw new Error(`at most ${ISSUES_AT_ONCE} issues at once`);
    const fetched = (async () => {
      const open = await this.app.issues(projectId);
      const unknown = wanted.filter((n) => !open.some((i) => i.number === n));
      // Only so many are read, so an old one may be open all the same.
      if (unknown.length) throw new Error(`there is no open issue ${unknown.map((n) => `#${n}`).join(", ")}${open.length >= ISSUES ? ` among the ${ISSUES} newest` : ""}`);
      return issuesGoal(wanted.map((n) => open.find((i) => i.number === n)!), this.app.forgeName(projectId));
    })();
    // Whoever waits for it hears why it failed.
    fetched.catch(() => {});
    return this.begin(projectId, `issues ${wanted.join(", ")}`, { force, fetched });
  }

  /** Takes it away, and its agents with it if that is wanted. Their work is saved first, as the refs that this gives back. */
  async remove(projectId: string, opts: { agents?: boolean; force?: boolean; why?: string } = {}): Promise<{ saved: string[] }> {
    const lead = this.of(projectId);
    if (!lead) return { saved: [] };
    const agents = this.app.store.workspaces.all().filter((w) => w.parentId === lead.id);
    const still = (w: WorkspaceConfig) => !!this.app.store.workspaces.get(w.id);
    const { saved } = await this.app.workspaces.remove(lead.id, { force: opts.force, by: "person", why: opts.why ?? "to do without an orchestrator" });
    const refs = saved ? [saved] : [];
    for (const agent of agents) this.withdrawRestart(agent.id);
    this.app.store.tasks.deleteWhere((t) => t.projectId === projectId);
    this.app.changed();
    if (!opts.agents) return { saved: refs };
    const done = await Promise.allSettled(agents.filter(still).map((w) => this.app.workspaces.remove(w.id, { force: opts.force, by: "person", why: "with the orchestrator" })));
    const left = done.filter((r) => r.status === "rejected");
    if (left.length) throw new Error(`the orchestrator is gone, but ${left.length} of its agents couldn't be removed: ${left[0]!.reason instanceof Error ? left[0]!.reason.message : left[0]!.reason}`);
    return { saved: [...refs, ...done.flatMap((r) => (r.status === "fulfilled" && r.value.saved ? [r.value.saved] : []))] };
  }

  // ── What it asks for ───────────────────────────────────────────────────

  task(projectId: string, name: unknown): Task {
    const found = this.tasks(projectId).find((t) => t.name === name);
    if (!found) throw new Error(`there is no task "${name}"; see mindhead ls`);
    return found;
  }

  plan(lead: WorkspaceConfig, p: { brief: string; name?: string; after?: string[]; because?: string[]; why?: string; harness?: string; model?: string; host?: string; from?: string; expect?: number; skills?: string[]; publicSkills?: Picked[] }): Task {
    const crew = crewOf(this.app.project(lead.projectId));
    const all = this.tasks(lead.projectId);
    if (all.filter(isOpen).length >= MAX_OPEN) throw new Error(`there are ${MAX_OPEN} unfinished tasks already`);
    const taken = (name: string) => all.some((t) => t.name === name);
    if (p.name && !slug(p.name)) throw new Error("a name needs a letter or a digit");
    const name = p.name ? slug(p.name) : suggestName(p.brief, taken);
    if (taken(name)) throw new Error(`there was a task called ${name} already; pick another name, or use "mindhead send" or "mindhead retry" on that one`);
    for (const before of p.after ?? []) {
      const t = all.find((x) => x.name === before);
      if (!t) throw new Error(`it can't come after "${before}", which isn't a task; plan that one first`);
      if (t.state === "dropped") throw new Error(`it can't come after ${before}, which was dropped`);
    }
    // What led to it is over, however it ended, and nothing waits for it.
    const because = [...new Set(p.because ?? [])];
    for (const earlier of because) {
      if (earlier === name) throw new Error("it can't come from itself; --because names earlier tasks");
      if (!all.some((x) => x.name === earlier)) throw new Error(`it can't come from "${earlier}", which isn't a task; see mindhead ls`);
    }
    if (p.why !== undefined && !because.length) throw new Error("a reason goes with the tasks that led to it; name them with --because");
    const why = withoutControls((p.why ?? "").replace(/\s+/g, " ")).trim();
    if (why.length > WHY_MAX) throw new Error(`the reason is too long: it has ${why.length} characters, and ${WHY_MAX} is the most`);
    const origin = { because: because.length ? because : undefined, why: why || undefined };
    if (p.expect !== undefined && !(Number.isSafeInteger(p.expect) && p.expect > 0)) throw new Error("the expected duration has to be more than zero");
    const choice = this.choice(lead.projectId, crew, p);
    const skills = this.app.skills.wanted(p.skills ?? [], choice.harness);
    const publicSkills = this.app.publicSkills.beside(lead.projectId, skills, (p.publicSkills ?? []).map((x) => x.skill), choice.harness);
    const task: Task = {
      id: newId(), projectId: lead.projectId, name, brief: p.brief, after: p.after ?? [], ...origin, state: "waiting", at: Date.now(),
      ...choice, from: p.from, expect: p.expect, skills, publicSkills,
    };
    // The answer to the command says that it waits, so that it isn't said again when its turn comes.
    const held = this.held(task, crew);
    const history = withEvent(undefined, { at: task.at, what: "planned", by: "orchestrator", detail: { harness: task.harness, model: task.model, hostId: task.hostId, after: task.after.length ? task.after : undefined, ...origin, skills: skillsOf(task) } });
    const saved = this.app.store.tasks.put({ ...task, held, told: held ? `held:${held.until}` : undefined, history });
    this.app.publicSkills.keep(p.publicSkills ?? []);
    this.app.publicSkills.ask(lead);
    this.app.changed();
    return saved;
  }

  private choice(projectId: string, crew: Crew, p: { harness?: string; model?: string; host?: string }): Pick<Task, "harness" | "model" | "hostId"> {
    const asked = p.harness ? carriedOver({ harness: p.harness, model: p.model }) : { harness: crew.harnesses[0]!, model: p.model };
    const id = asked.harness;
    if (!crew.harnesses.includes(id)) throw new Error(`"${id}" isn't one of the harnesses this project lets you use: ${crew.harnesses.join(", ")}`);
    const hosts = this.app.hosts.all().filter((h) => crew.hosts.includes(h.id));
    const host = p.host ? hosts.find((h) => h.name === p.host || h.id === p.host) : undefined;
    if (p.host && !host) throw new Error(`"${p.host}" isn't one of the hosts this project lets you use: ${hosts.map((h) => h.name).join(", ")}`);
    // Said now, while it can still pick another one, and not when the task's turn comes.
    const model = modelFor(this.app, this.app.project(projectId), crew, id, asked.model, host?.id ?? hosts[0]?.id ?? LOCAL) ?? crew.models?.[id];
    return { harness: id, model, hostId: host?.id };
  }

  /** A task as the orchestrator knows it, with the name of its workspace where that is another one: another project may have the name. */
  called(task: Task, workspace = this.app.store.workspaces.get(task.workspaceId ?? "")?.name): string {
    return workspace && workspace !== task.name ? `${task.name} (workspace ${workspace})` : task.name;
  }

  /** What became of the last workspace of a task, if that was removed. */
  removalOf(task: Task): RemovedWorkspace | undefined {
    const id = lastWorkspace(task);
    return id ? this.app.workspaces.removal(id) : undefined;
  }

  /** What to call a workspace: by its task, if it has one. */
  nameOf(workspaceId: string): string | undefined {
    const task = this.app.store.tasks.all().find((t) => t.workspaceId === workspaceId);
    return task ? this.called(task) : this.app.store.workspaces.get(workspaceId)?.name;
  }

  /** Does something with the task's workspace. What goes wrong there is told with the task's name, which is the one the orchestrator knows. */
  async with<T>(task: Task, job: (w: WorkspaceConfig) => Promise<T>): Promise<T> {
    const w = this.worker(task);
    try {
      return await job(w);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (w.name === task.name || !message.startsWith(`${w.name} `)) throw err;
      throw new Error(`${this.called(task, w.name)}${message.slice(w.name.length)}`);
    }
  }

  /** The task's workspace, or why there is none. */
  worker(task: Task): WorkspaceConfig {
    const w = task.workspaceId ? this.app.store.workspaces.get(task.workspaceId) : undefined;
    if (w) return w;
    throw new Error({
      waiting: this.isClearing(task) ? `${task.name} is being started over, and its last workspace is still being removed` : `${task.name} hasn't started yet`,
      failed: `${task.name} couldn't be started; see "mindhead show ${task.name}", then "mindhead retry" or "mindhead rm" it`,
      done: `${task.name} is done and its workspace is gone; its commits are in your branch`,
      dropped: `${task.name} was dropped`,
      running: `${task.name} is just being started`,
      review: `${task.name} has no workspace any more`,
    }[task.state]);
  }

  async send(task: Task, text: string, force: Force = false): Promise<SentHow> {
    const how = await this.with(task, (w) => this.app.queue.say(w.id, text, "agent", force));
    // It was said, whatever became of the task while it was typed. But only one that is still at it goes on.
    this.put(task.id, this.ceased(task) ? {} : { state: "running", told: undefined }, { what: "sent", by: "orchestrator", detail: { text: beginning(text), how } });
    return how;
  }

  /**
   * What ended a task's time in its workspace since `task` was read, if
   * something did. That it reported meanwhile, or was told to go on, doesn't.
   */
  private ceased(task: Task): string | undefined {
    const now = this.app.store.tasks.get(task.id);
    if (!now) return "was dropped";
    if (now.state !== task.state && !isOpen(now)) return now.state === "done" ? "was accepted" : "was dropped";
    return now.workspaceId === task.workspaceId ? undefined : "was started over";
  }

  /** A person said something to an agent themselves, which may be a task's. */
  heard(workspaceId: string, text: string, how: SentHow): void {
    this.noteOf(workspaceId, { what: "sent", by: "person", detail: { text: beginning(text), how } });
  }

  /** An agent, which may be a task's, asked something or reported. Written down when it does, since much can happen before the next tick. */
  posted(item: InboxItem): void {
    if (item.kind === "publish") return;
    this.noteOf(item.workspaceId, { at: item.at, what: item.kind === "ask" ? "asked" : "reported", by: "agent", detail: { text: beginning(item.body) } });
  }

  /** A question of an agent, which may be a task's, was answered. */
  answered(workspaceId: string, answer: string, by: "orchestrator" | "person"): void {
    this.noteOf(workspaceId, { what: "answered", by, detail: { text: beginning(answer) } });
  }

  /** Its work is in the orchestrator's branch, or isn't meant to get there: done. */
  async accept(lead: WorkspaceConfig, task: Task, opts: { merge: boolean; anyway?: boolean }): Promise<{ done: boolean; ref?: string; commits?: number; left?: string }> {
    const w = this.worker(task);
    const { store, workspaces } = this.app;
    if (store.inbox.all().some((i) => i.workspaceId === w.id && i.kind === "publish" && i.answeredAt === undefined)) throw new Error(`a person still has to decide about publishing ${this.called(task)}`);
    const mirror = this.app.mirror(this.app.project(lead.projectId));
    // All of this takes a while, and the task may be dropped or started over meanwhile.
    const check = () => { const what = this.ceased(task); if (what) throw new Error(`${task.name} ${what} in the meantime`); };
    const theirs = await this.with(task, () => workspaces.collect(w.id));
    check();
    if (theirs.dirty && !opts.anyway) throw new Error(`${this.called(task)} has changes it didn't commit. Tell it to, or leave them out with --anyway`);
    if (opts.merge) {
      const mine = await workspaces.collect(lead.id);
      const merged = await mirror.isAncestor(theirs.head, mine.head);
      check();
      if (!merged) {
        const { ref, commits } = await this.with(task, () => workspaces.handOver(w, lead.id));
        return { done: false, ref, commits };
      }
    }
    const now = workspaces.get(w.id).changes;
    const changes = now && { files: now.files, additions: now.additions, deletions: now.deletions };
    this.put(task.id, { state: "done", endedAt: Date.now(), attempts: this.ending(task.id, "done"), told: undefined, changes }, { what: "accepted", by: "orchestrator", detail: { merged: opts.merge, changes } });
    // Its work is saved in the mirror as well, uncommitted files included.
    void workspaces.remove(w.id, { by: "orchestrator", why: "once it had accepted its work" }).catch(() => {});
    return { done: true, left: this.left(lead.projectId) };
  }

  /** What there is still to do once a task is finished, in a sentence or two. The fan-in is the orchestrator's, and this is what it goes by. */
  left(projectId: string): string {
    const open = this.tasks(projectId).filter(isOpen);
    if (open.length) return `Still open: ${open.map((t) => `${this.called(t)} ${this.stands(t)}`).join("; ")}.`;
    const lead = this.of(projectId);
    return lead && this.unreported(lead) ? `That was the last one. ${this.finish(projectId)}` : "There are no other tasks.";
  }

  private finish(projectId: string): string {
    const publish = this.app.project(projectId).publish !== "deny";
    return `Run all the tests on your branch. Divide independent fixes among agents as the guide's "Fixes after review" says. Then ${publish ? "publish it with mindhead publish, and " : ""}tell the person with mindhead report what they have.`;
  }

  private review(name: string): string {
    return `Check with "mindhead diff ${name}". Accept with "mindhead accept ${name}" or use "mindhead send ${name}" for fixes needed first. Divide follow-up fixes as the guide's "Fixes after review" says.`;
  }

  /**
   * Not wanted any more. What waited for it is the orchestrator's to sort out.
   * `later`: its workspace is still being removed, because its start had to be
   * called off first. If that fails, the orchestrator is told.
   */
  async drop(task: Task, why: string, by: Removal["by"] = "orchestrator"): Promise<{ later: boolean }> {
    if (!isOpen(task)) return { later: false };
    const { workspaces, store, messenger } = this.app;
    this.put(task.id, { state: "dropped", note: why, endedAt: Date.now(), attempts: this.ending(task.id, "dropped", this.broken(task.workspaceId)), told: undefined, carried: undefined },
      // The usual note says no more than who it was.
      { what: "dropped", by, detail: why === `${whoRemoved({ by })} dropped it` ? {} : { reason: reasonOf(why) } });
    // An archived workspace is the person's to keep.
    const w = this.archived(task) ? undefined : store.workspaces.get(task.workspaceId ?? "");
    if (!w) return { later: false };
    const later = by === "orchestrator" && workspaces.lingers(w.id);
    const removal = workspaces.remove(w.id, { by, why: "when the task was dropped" });
    if (later) void removal.catch((err) => {
      const lead = this.of(task.projectId);
      this.note(task.id, notRemoved(err));
      if (lead) messenger.tell(lead.id, `${this.called(task, w.name)} was dropped, but its workspace couldn't be removed:\n${quote(err instanceof Error ? err.message : String(err), 1500)}\nIt's the person who can remove it now.`);
    });
    else await removal;
    return { later };
  }

  async dropAsPerson(id: string): Promise<void> {
    const task = this.app.store.tasks.get(id);
    if (!task || !isOpen(task)) return;
    await this.drop(task, "A person dropped it", "person");
    const lead = this.of(task.projectId);
    if (lead) this.app.messenger.tell(lead.id, `The person dropped the task ${task.name}. Don't start it again unless they ask for it.`);
  }

  /** Skills left out are kept, others replace them, and an empty list drops them: a new agent starts, so they aren't fixed any more. */
  async retry(lead: WorkspaceConfig, task: Task, p: { harness?: string; model?: string; host?: string; skills?: string[]; publicSkills?: Picked[] }): Promise<Task> {
    if (task.state === "done") throw new Error(`${task.name} is done; plan a new task instead`);
    if (task.state === "waiting") throw new Error(this.isClearing(task) ? `${task.name} is being started over already` : `${task.name} hasn't started yet`);
    if (this.archived(task)) throw new Error(`${this.called(task)}'s workspace is archived; it stays until the person brings it back or removes it. Plan a new task to have the work done again`);
    const crew = crewOf(this.app.project(lead.projectId));
    const next = this.choice(lead.projectId, crew, { harness: p.harness ?? task.harness, model: p.model ?? (p.harness ? undefined : task.model), host: p.host });
    const given = this.skillsAgain(task, p.skills && { skills: p.skills, publicSkills: (p.publicSkills ?? []).map((x) => x.skill) }, next.harness);
    // All of it before the removal, which can take minutes: meanwhile it waits, and may be dropped.
    // The answer says what it waits for, so that it isn't told again.
    const held = this.held({ ...task, ...next }, crew);
    const now = this.put(task.id, { ...next, ...given, lacking: undefined, state: "waiting", attempts: this.ending(task.id, "retried", this.broken(task.workspaceId)), ...this.leaving(task.id, task.workspaceId), report: undefined, note: undefined, failures: undefined, startedAt: undefined, endedAt: undefined, carried: undefined, ran: undefined, signalled: undefined, held, told: held ? `held:${held.until}` : undefined }, { what: "retried", by: "orchestrator", detail: { harness: next.harness, model: next.model, hostId: next.hostId, skills: skillsOf(given) } });
    this.app.publicSkills.keep(p.publicSkills ?? []);
    this.app.publicSkills.ask(lead);
    if (task.workspaceId) {
      const later = this.app.workspaces.lingers(task.workspaceId);
      const removal = this.clear(task.workspaceId, { by: "orchestrator", why: "to start it over" });
      // One that was still starting takes a moment. The task starts by itself after that.
      if (!later) await removal;
    }
    return this.app.store.tasks.get(task.id) ?? now;
  }

  // ── A restart that keeps the work ──────────────────────────────────────

  /** The same agent's work and workspace with other settings. No new attempt, and no start. What isn't named stays. */
  async restart(lead: WorkspaceConfig, task: Task, p: { harness?: string; model?: string; skills?: string[]; publicSkills?: Picked[]; force?: boolean }): Promise<Restarted> {
    const w = this.restartable(task);
    if (this.answering.has(task.id) || this.app.workspaces.isRestarting(w.id)) throw new Error(`${task.name} is being restarted right now; try again in a moment`);
    if (w.restartPending && w.restartPending.by !== "orchestrator") throw new Error(`the person has a restart of ${task.name} lined up already, which comes first`);
    const crew = crewOf(this.app.project(lead.projectId));
    const other = !!p.harness && p.harness !== w.harness;
    const next = this.choice(lead.projectId, crew, { harness: p.harness ?? w.harness, model: p.model ?? (other ? undefined : w.model) });
    const change = next.harness !== w.harness;
    const model = change || p.model ? this.wouldStart({ ...next, projectId: lead.projectId, hostId: w.hostId }, crew) : undefined;
    const given = p.skills ? this.skillsAgain(task, { skills: p.skills, publicSkills: (p.publicSkills ?? []).map((x) => x.skill) }, next.harness) : {};
    const settings: RestartSettings = { harness: change ? next.harness : undefined, model, ...(p.skills ? { skills: given.skills ?? [], publicSkills: given.publicSkills ?? [] } : {}) };
    const asked: Asked = { ...settings, at: Date.now(), force: p.force || undefined };
    const answer = { runs: runsWith(w, asked), handover: change };
    this.app.publicSkills.keep(p.publicSkills ?? []);
    if (task.restart?.error) this.followRestart(lead, task, w);
    const before = this.app.store.tasks.get(task.id)?.restart;

    const waits = this.waitsFor({ projectId: task.projectId, publicSkills: asked.publicSkills });
    if (waits.length) {
      // The last one counts.
      if (w.restartPending) this.app.workspaces.cancelRestart(w.id);
      this.put(task.id, { restart: { ...asked, held: true } });
      this.app.publicSkills.ask(lead);
      return { ...answer, how: "held", waits };
    }

    this.answering.add(task.id);
    let timer: Timer | undefined;
    try {
      const goesOn = midTurn(this.app.workspaces.get(w.id));
      // Before it begins: if Mindhead ends in between, the next one still says what became of it.
      this.put(task.id, { restart: asked });
      const job = this.with(task, () => this.hand(w.id, asked));
      const late = new Promise<undefined>((done) => { timer = setTimeout(() => done(undefined), this.restartMs); });
      const done = await Promise.race([job, late]);
      if (!done) {
        job.catch((err) => this.restartFailed(task.id, asked, err));
        return { ...answer, how: "underway" };
      }
      if (done.queued) return { ...answer, how: "later" };
      if (this.app.store.workspaces.get(w.id)?.restartBefore) return { ...answer, how: "stopped" };
      return { ...answer, how: "now", goesOn };
    } catch (err) {
      // One that was refused right away leaves an earlier one as it was.
      const still = before?.held || this.app.store.workspaces.get(w.id)?.restartPending;
      this.put(task.id, { restart: still ? before : undefined });
      throw err;
    } finally {
      clearTimeout(timer);
      this.answering.delete(task.id);
    }
  }

  /** Takes back one that hasn't begun. */
  cancelRestart(lead: WorkspaceConfig, task: Task): void {
    const w = this.restartable(task);
    const { workspaces } = this.app;
    if (this.answering.has(task.id) || workspaces.isRestarting(w.id)) throw new Error(`${task.name} is being restarted right now, which can't be taken back. Restart it again with the settings it had`);
    const held = this.app.store.tasks.get(task.id)?.restart?.held;
    if (!held) {
      if (w.restartPending && w.restartPending.by !== "orchestrator") throw new Error(`the person lined up the restart of ${task.name}, so only they can take it back`);
      if (w.restartBefore) throw new Error(`${task.name} isn't running and has its new settings already. Restart it again with those it had`);
      if (!w.restartPending) throw new Error(`there is no restart of ${task.name} to take back`);
      workspaces.cancelRestart(w.id);
    }
    this.put(task.id, { restart: undefined });
    this.app.publicSkills.ask(lead);
  }

  /** The workspace of a task whose agent can be restarted, or why it can't. */
  private restartable(task: Task): WorkspaceConfig {
    if (task.state === "done" || task.state === "dropped") throw new Error(`${task.name} ${task.state === "done" ? "is done" : "was dropped"}; plan a new task instead`);
    if (task.state === "waiting") throw new Error(this.isClearing(task) ? `${task.name} is being started over already` : `${task.name} hasn't started yet`);
    if (task.state === "failed") throw new Error(`${task.name} couldn't be started, so there is no work to keep; "mindhead retry ${task.name}" starts it over`);
    const w = this.worker(task);
    if (w.archivedAt) throw new Error(`${this.called(task)}'s workspace is archived; it stays until the person brings it back or removes it`);
    if (!hadAgent(w)) throw new Error(`${task.name} is still starting; try again in a moment`);
    return w;
  }

  private hand(workspaceId: string, { harness, model, skills, publicSkills, force }: Asked) {
    return this.app.workspaces.restartWith(workspaceId, { harness, model, skills, publicSkills, force, by: "orchestrator" });
  }

  private restartFailed(taskId: string, asked: Asked, err: unknown): void {
    // Another one may have been asked for since.
    if (this.app.store.tasks.get(taskId)?.restart?.at === asked.at) this.put(taskId, { restart: { ...asked, error: err instanceof Error ? err.message : String(err) } });
  }

  private withdrawRestart(workspaceId: string): void {
    if (this.app.store.workspaces.get(workspaceId)?.restartPending?.by === "orchestrator") this.app.workspaces.cancelRestart(workspaceId);
  }

  activeTask(workspaceId: string): Task | undefined {
    return this.app.store.tasks.all().find(t => t.workspaceId === workspaceId && ACTIVE.has(t.state));
  }

  /** Called just before applying settings, including those saved for a stopped workspace. */
  checkRestart(w: WorkspaceConfig): void {
    const lead = this.of(w.projectId);
    const task = this.activeTask(w.id);
    if (!lead || lead.id !== w.parentId || task?.projectId !== w.projectId) throw new Error("no open task of this orchestrator owns the workspace");
    const crew = crewOf(this.app.project(w.projectId));
    const why = refused(crew, w.harness, w.model) ?? this.app.publicSkills.barred(w);
    if (!w.model && allowedOf(crew, w.harness)) throw new Error("the crew now requires a named model");
    if (why) throw new Error(why);
    // Personal copies are already pinned. Only library names need resolving.
    this.app.skills.wanted(w.skills?.filter(id => !w.skillCopies?.some(c => c.pick === id)) ?? [], w.harness);
    for (const skill of w.publicSkills ?? []) if (!this.app.publicSkills.has(skill)) throw new Error(`Mindhead no longer has its copy of ${skill.id}`);
  }

  /** A person took back the request. Settle it before another command can replace it. */
  restartCanceled(w: WorkspaceConfig): void {
    const lead = this.of(w.projectId);
    const task = this.activeTask(w.id);
    if (lead && task?.restart && !task.restart.held) this.followRestart(lead, task, w);
  }

  restartFailedFor(w: WorkspaceConfig, reason: string, task = this.activeTask(w.id)): void {
    if (task?.restart && !task.restart.held) this.restartFailed(task.id, task.restart, reason);
    else if (task && w.parentId) this.app.messenger.tell(w.parentId, `Couldn't restart ${w.name}:\n${quote(reason)}`);
  }

  /** Lets a restart go that was held back, once nothing keeps it, and tells once what became of one that a command no longer waits for. */
  private followRestart(lead: WorkspaceConfig, task: Task, w: WorkspaceConfig): void {
    const asked = task.restart;
    if (!asked || this.answering.has(task.id)) return;
    const { messenger, publicSkills, workspaces } = this.app;
    const who = this.called(task);
    const off = (text: string, why: string) => {
      messenger.tell(lead.id, text);
      this.put(task.id, { restart: undefined }, toldOf("restart", why));
    };
    const mine = (x: { by: string } | undefined) => x?.by === "orchestrator";
    const pending = mine(w.restartPending);
    if (asked.held || pending) {
      const { harness, model } = runsWith(w, asked);
      const why = w.archivedAt ? "a person archived its workspace"
        : refused(crewOf(this.app.project(task.projectId)), harness, model) ?? publicSkills.refusal({ projectId: task.projectId, publicSkills: asked.publicSkills });
      if (why) {
        if (pending) workspaces.cancelRestart(w.id);
        return off(`The restart of ${who} is called off: ${why}.${w.archivedAt ? "" : ` Its agent goes on with what it has. To restart it with something else: mindhead restart ${task.name}`}`, why);
      }
      // One that the person lined up comes first.
      if (w.restartPending || publicSkills.barred({ projectId: task.projectId, publicSkills: asked.publicSkills })) return;
      if (!workspaces.canRestart(w.id) || (!asked.force && atPrompt(workspaces.get(w.id).agent))) return;
      const now: Asked = { ...asked, held: undefined, at: Date.now() };
      this.put(task.id, { restart: now });
      void this.hand(w.id, now).catch((err) => this.restartFailed(task.id, now, err));
      return;
    }
    // Its workspace isn't running, and tries it when it is started.
    if (mine(w.restartBefore)) return;
    if (asked.error) return off(`${who} couldn't be restarted:\n${quote(asked.error, 1500)}\nTo try something else: mindhead restart ${task.name}`, asked.error);
    off(`The person called off the restart of ${who} that you asked for, or did their own instead. It runs on ${runsLine(runsWith(w, {}))}.`, "a person called it off");
  }

  /** What public skills that aren't ready wait for, as the ends of a sentence. */
  private waitsFor(t: Pick<Task, "projectId" | "publicSkills">): string[] {
    const unassessed = this.app.publicSkills.unassessed(t).map((s) => s.id);
    const undecided = this.app.publicSkills.undecided(t).map((s) => s.id);
    return [...(unassessed.length ? [`the assessment of ${unassessed.join(" and ")}`] : []), ...(undecided.length ? [`the person to approve ${undecided.join(" and ")}`] : [])];
  }

  /** Where the restart of a running task is, to go behind where that is. */
  private restartStands(t: Task): string {
    const w = this.app.store.workspaces.get(t.workspaceId ?? "");
    if (!t.restart || !w || w.archivedAt) return "";
    if (this.app.workspaces.isRestarting(w.id)) return ", and is being restarted";
    if (t.restart.held) return `, and its restart waits for ${this.waitsFor({ projectId: t.projectId, publicSkills: t.restart.publicSkills }).join(" and ") || "a moment that suits its agent"}`;
    return w.restartPending ? ", and restarts after this turn" : w.restartBefore ? ", and restarts once its workspace is started" : "";
  }

  /** The person may have deleted one meanwhile, or the other harness takes none. Then it has to say what it wants instead. */
  private skillsAgain(task: Task, asked: { skills: string[]; publicSkills: PublicSkill[] } | undefined, harness: string): Pick<Task, "skills" | "publicSkills"> {
    const { publicSkills: wanted = [], skills: ids = [] } = asked ?? task;
    try {
      const skills = this.app.skills.wanted(ids, harness);
      const publicSkills = this.app.publicSkills.beside(task.projectId, skills, wanted, harness);
      // One that was kept stays the content it was, whatever its repository has now.
      const gone = asked ? undefined : publicSkills?.find((s) => !this.app.publicSkills.has(s));
      if (gone) throw new Error(`Mindhead doesn't have its copy of ${gone.id} any more`);
      return { skills, publicSkills };
    } catch (err) {
      if (asked) throw err;
      throw new Error(`${err instanceof Error ? err.message : err}. ${task.name} keeps its skills unless you name others with --skill, or none with --no-skills`);
    }
  }

  // ── Workspaces that a task leaves behind ───────────────────────────────

  /** What to put into a task that gives up a workspace. It is written down before anything is done about it, so that nothing takes that one for an agent without a task. */
  private leaving(taskId: string, workspaceId: string | undefined): Pick<Task, "workspaceId" | "leaving" | "restart"> {
    const before = this.app.store.tasks.get(taskId)?.leaving;
    return { workspaceId: undefined, restart: undefined, leaving: workspaceId ? [...new Set([...(before ?? []), workspaceId])] : before };
  }

  /** Is a workspace that it had before still there, and with it the name? An archived one is the person's to keep, and isn't waited for. */
  private isClearing(task: Task): boolean {
    return !!task.leaving?.some((id) => { const w = this.app.store.workspaces.get(id); return w && !w.archivedAt; });
  }

  /** Has a workspace removed that a task left behind, once at a time. If that fails, the next tick asks again, and the orchestrator hears of it once. */
  private clear(workspaceId: string, how: Removal & { force?: boolean }): Promise<void> {
    const running = this.clearing.get(workspaceId);
    if (running) return running;
    if (!this.app.store.workspaces.get(workspaceId)) return Promise.resolve();
    const { workspaces } = this.app;
    const job = workspaces.remove(workspaceId, how)
      .catch((err) => { if (how.force) throw err; return workspaces.remove(workspaceId, { ...how, force: true }); })
      .then(() => void this.stuck.delete(workspaceId), (err) => this.cantClear(workspaceId, err))
      .finally(() => this.clearing.delete(workspaceId));
    this.clearing.set(workspaceId, job);
    return job;
  }

  private cantClear(workspaceId: string, err: unknown): void {
    const task = this.app.store.tasks.all().find((t) => t.leaving?.includes(workspaceId));
    const lead = task && this.of(task.projectId);
    // It may be gone all the same: somebody else was first.
    if (!lead || this.stuck.has(workspaceId) || !this.app.store.workspaces.get(workspaceId)) return;
    this.stuck.add(workspaceId);
    this.note(task.id, notRemoved(err));
    this.app.messenger.tell(lead.id, `The last workspace of ${task.name} couldn't be removed:\n${quote(err instanceof Error ? err.message : String(err), 1500)}\nMindhead keeps trying.${task.state === "waiting" ? ` ${task.name} starts once it is gone.` : ""}`);
  }

  /** Mindhead may have been restarted in the middle of a removal, or it failed, or the container was found again. */
  private clearLeft(projectId: string): void {
    for (const task of this.tasks(projectId)) for (const id of task.leaving ?? []) {
      const config = this.app.store.workspaces.get(id);
      if (!config) continue;
      // A person put it away first, so it is theirs. If they bring it back it isn't to vanish.
      if (config.archivedAt) { this.put(task.id, { leaving: this.app.store.tasks.get(task.id)!.leaving?.filter((x) => x !== id) }); continue; }
      // Its host may just be coming up, and then its work can still be saved.
      if (this.app.workspaces.get(id).state === "unreachable" && Date.now() - this.startedAt < HOSTS_MS) continue;
      void this.clear(id, { by: "mindhead", why: "to start it over" });
    }
  }

  /** With what happened, if that is what changes it: one write for both. It happened now, unless it says when. */
  private put(id: string, patch: Partial<Task>, ...events: (NewTaskEvent & { at?: number })[]): Task {
    const now = this.app.store.tasks.get(id);
    // The orchestrator was removed meanwhile, and its tasks with it.
    if (!now) return { id, ...patch } as Task;
    if (now.workspaceId && (("workspaceId" in patch && patch.workspaceId !== now.workspaceId) || (patch.state && !ACTIVE.has(patch.state)))) {
      this.withdrawRestart(now.workspaceId);
      patch.restart = undefined;
    }
    const at = Date.now();
    const history = events.reduce((list, event) => withEvent(list, { at, ...event }), now.history);
    const next = this.app.store.tasks.put({ ...now, ...patch, ...(history ? { history } : {}) });
    if (now.restart?.held && !next.restart && !ACTIVE.has(next.state)) {
      const lead = this.of(now.projectId);
      if (lead) this.app.publicSkills.ask(lead);
    }
    this.app.changed();
    return next;
  }

  syncSettings(workspaceId: string, settings: RestartSettings, event?: Extract<NewTaskEvent, { what: "restarted" }>): void {
    const task = this.app.store.tasks.all().find(t => t.workspaceId === workspaceId);
    if (!task) return;
    const patch: Partial<Task> = { ...settings, lacking: undefined };
    const events: NewTaskEvent[] = event ? [event] : [];
    if (event && ACTIVE.has(task.state)) {
      const handover = event.detail.from.harness !== event.detail.to.harness;
      if (handover && task.state === "review") patch.state = "running";
      patch.told = undefined;
      // A person's restart leaves a separate approval or an earlier failure for the watcher.
      if (event.by === "orchestrator" || (event.by === "person" && !task.restart?.held && !task.restart?.error)) patch.restart = undefined;
      const lead = this.of(task.projectId);
      const runs = runsLine({ harness: settings.harness ?? task.harness, model: settings.model, skills: skillsOf(settings) });
      if (lead && event.by === "person") {
        this.app.messenger.tell(lead.id, `The person restarted ${this.called(task)} on ${runs}.${handover ? " It began with a handover." : ""}`);
      } else if (lead && event.by === "orchestrator" && task.restart && !this.answering.has(task.id)) {
        this.app.messenger.tell(lead.id, `${this.called(task)} was restarted, as you asked, and runs on ${runs}. ${handover ? "It began with a handover, since a conversation doesn't carry over to another harness." : `Its conversation goes on. If it has stopped and there is more to do, tell it with "mindhead send ${task.name}".`}`);
        events.push(toldOf("restart", "it was restarted"));
      }
    }
    this.put(task.id, patch, ...events);
  }

  /** Something happened to a task that changes nothing else about it. */
  private note(id: string, ...events: (NewTaskEvent & { at?: number })[]): Task {
    return this.put(id, {}, ...events);
  }

  /** The same by a workspace: the one that a task has, or one that it leaves behind. Most workspaces have no task. */
  private noteOf(workspaceId: string, event: NewTaskEvent & { at?: number }): void {
    const task = this.app.store.tasks.all().find((t) => t.workspaceId === workspaceId || t.leaving?.includes(workspaceId));
    if (task) this.note(task.id, event);
  }

  // ── Keeping it going ───────────────────────────────────────────────────

  private async tick(projectId: string): Promise<void> {
    // One that is about to go starts nothing more.
    if (this.busy.has(projectId) || this.resetting.has(projectId)) return;
    const lead = this.of(projectId);
    if (!lead || lead.archivedAt) return;
    this.busy.add(projectId);
    try {
      this.reclaim(lead);
      this.recover(lead);
      this.clearLeft(projectId);
      this.app.publicSkills.ask(lead);
      this.app.assessments.next();
      for (const task of this.tasks(projectId)) if (ACTIVE.has(task.state)) this.watch(lead, task);
      await this.dispatch(lead);
      this.remind(lead);
    } catch (err) {
      console.error(`orchestrator of ${projectId}: ${err instanceof Error ? err.message : err}`);
    } finally {
      this.busy.delete(projectId);
    }
  }

  /**
   * A task that is being worked on by nobody: Mindhead ended while its
   * workspace was being made. Only within a tick, where no start is under way.
   * The workspace is taken back if it got as far as being written down, and the
   * task waits for its turn again if not.
   */
  private reclaim(lead: WorkspaceConfig): void {
    for (const task of this.tasks(lead.projectId)) {
      if (task.state !== "running" || task.workspaceId) continue;
      const claimed = new Set(this.app.store.tasks.all().flatMap((t) => [t.workspaceId, ...(t.leaving ?? [])]));
      const made = this.app.store.workspaces.all().find((w) => w.parentId === lead.id && !claimed.has(w.id) && w.prompt === briefing(task).trim());
      // A start that never got as far as a workspace didn't happen.
      if (!made) { this.put(task.id, { state: "waiting", startedAt: undefined, attempts: task.attempts?.filter((a) => a.ended !== undefined) }); continue; }
      // Mindhead may have ended right after it wrote the start down, and each start is in the history once.
      const known = task.history?.some((e) => e.what === "started" && e.detail.workspaceId === made.id);
      this.put(task.id, { workspaceId: made.id, carried: undefined, attempts: this.madeIn(task.id, task.startedAt, made) }, ...(known ? [] : [startedIn(made, { reclaimed: true })]));
      if (task.carried) this.app.queue.putIn(made.id, task.carried);
    }
  }

  /** An agent of ours without a task: another Mindhead planned it, or this one's database was lost. */
  private recover(lead: WorkspaceConfig): void {
    const crew = crewOf(this.app.project(lead.projectId));
    const known = new Set(this.app.store.tasks.all().flatMap((t) => [t.workspaceId, ...(t.leaving ?? [])]));
    for (const w of this.app.store.workspaces.all()) {
      if (w.parentId !== lead.id || known.has(w.id) || w.archivedAt) continue;
      // On its way out, or never got as far as having an agent: nothing worth taking over.
      const now = this.app.workspaces.get(w.id);
      const { state } = now;
      if (state === "removing" || ((state === "creating" || state === "error") && !w.launchedAt)) continue;
      // What runs on what this project doesn't allow isn't the orchestrator's to use, and with a list of models one that the harness picked can't be vouched for. It is left for a person.
      if (refused(crew, w.harness, w.model) || (allowedOf(crew, w.harness) && !w.model)) continue;
      const name = unique(w.name, (n) => this.tasks(lead.projectId).some((t) => t.name === n));
      const adopted = { at: Date.now(), from: w.id, because: "no task pointed at it" } as const;
      const history = withEvent(undefined, { at: adopted.at, what: "adopted", by: "mindhead", detail: { workspaceId: w.id, workspaceName: w.name, hostId: w.hostId, harness: w.harness, model: w.model, because: adopted.because } });
      const task = this.app.store.tasks.put({ id: newId(), projectId: lead.projectId, name, brief: w.prompt ?? "(planned by another Mindhead)", after: [], harness: w.harness, model: w.model, hostId: w.hostId, skills: w.skills, publicSkills: w.publicSkills, state: "running", workspaceId: w.id, at: w.createdAt, startedAt: w.createdAt, adopted, history });
      this.app.changed();
      console.log(`adopted ${w.name} (${w.id}): ${adopted.because}, is ${doing(now)}, made ${since(w.createdAt)}, listed as the task ${name}`);
      // From here on a task points at it, so this is said once.
      this.app.messenger.tell(lead.id, `${adoptedLine(task, { name: w.name, state: doing(now) })} If you didn't plan it, drop it with mindhead rm ${name}.`);
    }
  }

  /** Sees what became of a task's agent and passes the news on. */
  private watch(lead: WorkspaceConfig, task: Task): void {
    const tell = (text: string) => this.app.messenger.tell(lead.id, text);
    if (!task.workspaceId) return;
    const config = this.app.store.workspaces.get(task.workspaceId);
    // `name` is for commands, `who` for sentences.
    const { name } = task;
    if (!config) {
      const gone = this.app.workspaces.removal(task.workspaceId);
      this.put(task.id, { state: "dropped", note: gone ? removedNote(gone) : "Its workspace was removed", endedAt: Date.now(), attempts: this.ending(task.id, "dropped") }, { what: "dropped", by: gone?.by ?? "mindhead", detail: { reason: "its workspace was removed" } });
      return tell(`${gone ? `${whoRemoved(gone)} removed ${this.called(task, gone.name)}, with its workspace${gone.why ? `, ${gone.why}` : ""}` : `${name}'s workspace is gone`}. Nothing it did is in your branch.`);
    }
    const who = this.called(task);
    const w = this.app.workspaces.get(config.id);
    if (this.app.workspaces.isRestarting(w.id)) return;
    this.followRestart(lead, task, config);
    if (this.app.workspaces.isRestarting(w.id)) return;
    const ran = this.clock(task, w);
    const once = (key: string, text: string, event: NewTaskEvent, patch: Partial<Task> = {}) => {
      if (task.told === key) return;
      // In this order: if Mindhead ends in between, it is told twice, and not never.
      tell(text);
      this.put(task.id, { told: key, ...patch }, event);
    };
    // Put away, it is out of everything: what it left open is not news.
    if (config.archivedAt) return once("archived", `A person archived ${who}. Nothing is sent to it, and it takes no room. It goes on with "mindhead send ${name}" once they bring it back and start it.`, toldOf("archived"));
    if (task.state === "running" && !hadAgent(config) && ["creating", "running", "error"].includes(w.state) && this.barred(task)) return this.takeBack(task, config.id);
    if (w.state === "running") this.missed(lead, task, w.id);
    const open = this.app.store.inbox.all().filter((i) => i.workspaceId === w.id && i.to === lead.id && i.answeredAt === undefined);

    const report = open.find((i) => i.kind === "report");
    if (report) {
      this.app.store.inbox.put({ ...report, answer: "read", answeredAt: Date.now() });
      this.put(task.id, { state: "review", report: report.body, told: undefined });
      const c = w.changes;
      return tell(`${who} finished${c?.files ? ` (${c.files} file${c.files === 1 ? "" : "s"}, +${c.additions} -${c.deletions})` : ""}. It says:\n${quote(report.body)}\n${this.review(name)}`);
    }
    for (const item of open.filter((i) => i.kind === "ask" && !i.toldAt)) {
      this.app.store.inbox.put({ ...item, toldAt: Date.now() });
      tell(`${who} asks:\n${quote(item.body)}\nAnswer with: mindhead answer ${name} "..."`);
    }
    // Whatever else is said of it: this is said once, and `told` belongs to the rest.
    if (task.expect && ran?.since !== undefined && !ran.told && w.state === "running" && ranFor(ran) > task.expect) {
      this.put(task.id, { ran: { ...ran, told: true } }, toldOf("overdue"));
      const c = w.changes;
      const message = w.agent.message ? ` Its last message:\n${quote(w.agent.message, 1500)}\n` : " ";
      const changed = !c ? "" : c.files ? `So far it changed ${c.files} file${c.files === 1 ? "" : "s"}, +${c.additions} -${c.deletions}. ` : "It hasn't changed anything so far. ";
      tell(`${who} has been running for ${longerThan(ranFor(ran), task.expect)}. ${atWork(w.agent)}${message}${changed}Nothing was stopped: look with "mindhead read ${name}" if you want to.`);
    }
    if (open.some((i) => i.kind === "ask")) return;

    if (w.state === "error" && !config.launchedAt && this.again(lead, task, failureOf(w))) return;
    if (w.state === "error") {
      const why = quote(w.detail ?? "no reason was given", 1500);
      return config.launchedAt
        ? once(`error:${w.detail}`, `${who}'s workspace has a problem:\n${why}\nTry "mindhead retry ${name}", which starts it over, or tell the person.`, toldOf("workspace-error", w.detail))
        : once("failed", `${who} couldn't be started:\n${why}\nTry "mindhead retry ${name}", maybe with another --host or --harness, or tell the person.`, startFailed(failureOf(w), config), { state: "failed", note: w.detail, attempts: this.ending(task.id, "failed", failureOf(w)) });
    }
    if (w.state === "stopped") return once("stopped", `A person stopped ${who}. It goes on with "mindhead send ${name}" once they start it again.`, toldOf("workspace-stopped"));
    if (w.state !== "running") return;
    const h = harness(w.harness).name;
    if (w.agent.signedOut) return once("signedout", `${who} can't work: ${h} isn't signed in on ${this.app.hosts.config(w.hostId).name}. The person sees that too, and it starts over by itself once they have signed in. Wait for that, or use "mindhead restart ${name} --harness ..." to keep its work on another harness.`, toldOf("signed-out"));
    if (task.state !== "running") return;
    // One that is at work, or still starting, is in none of the states below.
    if (!["waiting", "idle", "exited"].includes(w.agent.state)) return this.signal(lead, task.id, w);
    if (Date.now() - w.agent.since < SETTLED_MS) return;
    // Its service turned it away, as the usage module saw on its screen or in what its harness said.
    const u = this.app.usageFor(config);
    if (u?.why && isLimited(u) && (w.agent.state === "waiting" || w.agent.state === "idle")) {
      const service = services().get(u.provider)?.name ?? u.provider;
      const crew = crewOf(this.app.project(lead.projectId));
      return once(`limited:${w.agent.since}`, `${who} was turned away by ${service}${u.limitedUntil ? ` until ${clockAt(u.limitedUntil)}` : ""}:\n${quote(u.why)}\n${this.withRoom(crew, task, (flags) => `Move it with "mindhead restart ${name} ${flags}${atPrompt(w.agent) ? " --force" : ""}", which keeps its work.`)}`, toldOf("limited", u.why));
    }
    const stopped = (how: "no-report" | "stuck" | "failed" | "exited"): NewTaskEvent => ({ what: "stopped", by: "agent", detail: { how, text: w.agent.message ? beginning(w.agent.message) : undefined } });
    const said = w.agent.message ? ` Its last words:\n${quote(w.agent.message, 1500)}\n` : " ";
    // A turn that failed leaves no prompt behind: what is sent is typed into a free box.
    if (w.agent.state === "waiting" && w.agent.failed && !w.agent.asks) return once(`failed:${w.agent.since}`, `${who}'s last turn failed.${said}"mindhead send ${name} \"...\"" tells it to go on. Or "mindhead restart ${name}" with another --harness or --model goes on with its work on that.`, stopped("failed"));
    if (w.agent.state === "waiting") return once(`waiting:${w.agent.since}`, `${who} is stuck in its terminal.${said}Look with "mindhead read ${name}", and type to it with "mindhead send ${name} --force": what you send can be taken as the answer to what it asks there.`, stopped("stuck"));
    // A harness without a spinner is idle in the middle of a command, too. Then it hasn't stopped, and there may be more to say than that it has.
    if (w.agent.state === "idle" && w.vitals?.command && task.told === `idle:${w.agent.since}`) return this.signal(lead, task.id, w);
    if (w.agent.state === "idle") return once(`idle:${w.agent.since}`, `${who} stopped without a report.${said}Look with "mindhead read ${name}", then accept its work or tell it to go on.`, stopped("no-report"));
    if (w.agent.state === "exited") return once(`exited:${w.agent.since}`, `${who}'s harness has ended.${said}"mindhead send ${name}" starts it again.`, stopped("exited"));
  }

  /** Tells the orchestrator which of the skills it gave a task its agent hasn't got: each once, as long as the reason stays the same. */
  private missed(lead: WorkspaceConfig, task: Task, workspaceId: string): void {
    const now = this.app.skills.undelivered(workspaceId);
    const before = task.lacking ?? {};
    // Unknown right after Mindhead was started, and then what it was told still counts.
    if (!now || (Object.keys(now).length === Object.keys(before).length && Object.entries(now).every(([id, why]) => before[id] === why))) return;
    const news = Object.entries(now).filter(([id, why]) => before[id] !== why).map(([id, why]) => `${id}: ${why}`);
    if (news.length) this.app.messenger.tell(lead.id, `${this.called(task)}'s agent hasn't got ${news.length === 1 ? "a skill" : "skills"} that you gave it:\n${quote(news.join("\n"), 1500)}\nNothing was stopped, and it goes on without. If the task needs that, "mindhead restart ${task.name}" keeps its work: --skill gives it others, --no-skills none.`);
    this.put(task.id, { lacking: Object.keys(now).length ? now : undefined }, ...(news.length ? [toldOf("skills", news.join("; "))] : []));
  }

  /**
   * Tells the orchestrator which signals have tripped, all new ones in one
   * message and each cause once, also if it goes away and comes back. While a
   * person has paused the agents nothing is told or written down, so what still
   * holds after that is news then. The message that gets it to the limit still
   * has everything that is new, and it is the last one.
   */
  private signal(lead: WorkspaceConfig, taskId: string, w: Workspace): void {
    // Its running time may have been written down in this same tick.
    const task = this.app.store.tasks.get(taskId);
    const before = task?.signalled ?? [];
    if (!task || before.length >= MAX_SIGNALLED || crewOf(this.app.project(task.projectId)).paused) return;
    const news = tripped(signalsOf(task, w, this.tasks(task.projectId))).filter((s) => !causesOf(s).some((cause) => before.includes(cause)));
    if (!news.length) return;
    const [first, ...rest] = news.map(signalSentence);
    const text = [`${first![0]!.toLowerCase()}${first!.slice(1)}`, ...rest].join(" ");
    this.app.messenger.tell(lead.id, `${this.called(task)} may be stuck: ${text} Nothing was stopped: look with "mindhead read ${task.name}" before you do anything.`);
    // The message is stored first: if Mindhead ends in between, it is told twice, and not never.
    this.put(taskId, { signalled: [...new Set([...before, ...news.flatMap(causesOf)])].slice(0, MAX_SIGNALLED) }, { what: "told", by: "mindhead", detail: { about: "signal", signals: [...new Set(news.map((s) => s.kind))] } });
  }

  /**
   * Keeps the time that the agent of a task has been running, from when its
   * workspace was launched. It stands still while the workspace is stopped or
   * archived, while a person has paused the agents, and while the work is the
   * orchestrator's to review. Written down only when it starts or stops, so it
   * goes on while Mindhead isn't running.
   */
  private clock(task: Task, w: Workspace): Task["ran"] {
    // Of one that can't be reached nobody knows better, so what was so stays so.
    if (!w.launchedAt || (w.state === "unreachable" && !w.archivedAt)) return task.ran;
    // Nor of one that reported before its time was kept.
    if (!task.ran && (w.state !== "running" || task.state !== "running")) return undefined;
    const before = task.ran ?? { ms: 0, since: w.launchedAt };
    const counts = task.state === "running" && w.state === "running" && !w.archivedAt && !crewOf(this.app.project(task.projectId)).paused;
    if (task.ran && counts === (before.since !== undefined)) return before;
    const now = Date.now();
    const ran = counts ? { ...before, since: before.since ?? now } : { ...before, ms: ranFor(before, now), since: undefined };
    this.put(task.id, { ran });
    return ran;
  }

  /**
   * Everything it has to react to was told to it once. If it ends its turn
   * without having done so, nothing would ever wake it again, and the person
   * would wait for nothing. So each such thing is brought up once more, and
   * not again: maybe it has its reasons.
   */
  private remind(lead: WorkspaceConfig): void {
    const { messenger, store, workspaces } = this.app;
    const desk = this.desk(lead);
    const before = this.app.store.workspaces.get(lead.id)?.reminded ?? [];
    // What is off its desk can come back, and is news then.
    const still = before.filter((key) => desk.has(key));
    const remember = (keys: string[]) => { if (keys.join() !== before.join()) store.workspaces.put({ ...store.workspaces.get(lead.id)!, reminded: keys.length ? keys : undefined }); };
    const news = [...desk.keys()].some((key) => !still.includes(key));
    const forgotten = news && !this.isPaused(lead) && workspaces.listens(lead.id) && Date.now() - workspaces.get(lead.id).agent.since > this.forgottenMs && messenger.quiet(lead.id) > this.forgottenMs
      // It has put something to the person, and waits for that.
      && !store.inbox.all().some((i) => (i.by ?? i.workspaceId) === lead.id && i.kind !== "report" && i.kind !== "skill" && i.answeredAt === undefined);
    if (!forgotten) return remember(still);
    remember([...desk.keys()]);
    messenger.tell(lead.id, `You ended your turn, but this is left, and nobody else will go on with it:\n${[...desk.values()].map((line) => `- ${line}`).join("\n")}\nIf it's the person who has to decide something first, ask them with mindhead ask, so that they see it. You won't be reminded of this again.`);
  }

  /** What only the orchestrator can go on with, and has been told of. */
  private desk(lead: WorkspaceConfig): Map<string, string> {
    const out = new Map<string, string>();
    const all = this.tasks(lead.projectId);
    const inbox = this.app.store.inbox.all();
    for (const t of all.filter(isOpen)) {
      const { name } = t;
      const who = this.called(t);
      if (t.state === "review") out.set(`${t.id}:review`, `${who} has finished and waits for your review. ${this.review(name)}`);
      else if (t.state === "failed") out.set(`${t.id}:failed`, `${who} couldn't be started: mindhead retry ${name}, or mindhead rm ${name}.`);
      else if (t.told?.startsWith("lost:")) out.set(`${t.id}:${t.told}`, `${name} waits for a task that was dropped, so it won't start: mindhead rm ${name}, and plan it anew if it's still wanted.`);
      else if (/^(idle|exited|waiting|error|limited):/.test(t.told ?? "")) out.set(`${t.id}:${t.told}`, `${who} has stopped without a report: look with mindhead read ${name}, then accept its work, tell it to go on with mindhead send, or start it over with mindhead retry.`);
      for (const i of inbox) if (i.workspaceId === t.workspaceId && i.kind === "ask" && i.to === lead.id && i.toldAt && i.answeredAt === undefined) out.set(`${t.id}:ask:${i.id}`, `${who} waits for your answer to its question: mindhead show ${name}, then mindhead answer ${name} "...".`);
    }
    // All of it is merged, and the person doesn't know.
    const ended = this.unreported(lead);
    if (ended > this.since && !all.some(isOpen)) out.set(`finish:${ended}`, `All tasks are finished, and the person hasn't heard from you since. ${this.finish(lead.projectId)}`);
    return out;
  }

  /** When the last task was finished, if the person has heard nothing of the orchestrator since. */
  private unreported(lead: WorkspaceConfig): number {
    const ended = Math.max(0, ...this.tasks(lead.projectId).filter((t) => t.state === "done").map((t) => t.endedAt ?? 0));
    return this.app.store.inbox.all().some((i) => (i.by ?? i.workspaceId) === lead.id && i.kind !== "ask" && i.kind !== "skill" && i.at > ended) ? 0 : ended;
  }

  /**
   * Engines and networks have their moments. The first failure to start is worth
   * another try. Why it failed is kept with the task, and the orchestrator hears
   * of it as news. What was said to its agent meanwhile goes to the next one.
   */
  private again(lead: WorkspaceConfig, task: Task, failure: Failure): boolean {
    if (task.failures) return false;
    const who = this.called(task);
    const attempts = this.ending(task.id, "failed", { ...failure, again: true });
    const carried = (task.workspaceId && this.app.queue.takeOut(task.workspaceId)) || task.carried;
    this.put(task.id, { failures: 1, state: "waiting", attempts, carried, ...this.leaving(task.id, task.workspaceId), startedAt: undefined, ran: undefined, signalled: undefined, lacking: undefined },
      startFailed(failure, this.app.store.workspaces.get(task.workspaceId ?? "")), { what: "started-again", by: "mindhead", detail: {} });
    if (task.workspaceId) void this.clear(task.workspaceId, { by: "mindhead", why: "to start it over", force: true });
    const host = this.app.hosts.all().find((h) => h.id === attempts?.at(-1)?.hostId)?.name;
    const [first, rest] = reasonLines(failure.why);
    this.app.messenger.tell(lead.id, `${who}'s first start failed${host ? ` on ${host}` : ""} (${quoted(first, 200)}); Mindhead starts it again.${rest ? `\n${quote(rest, 1500)}` : ""}`);
    return true;
  }

  /** A public skill was taken away before its agent was started. That start is as if it had never been, and `dispatch` says what the task waits for or why it can't start. */
  private takeBack(task: Task, workspaceId: string): void {
    this.put(task.id, { state: "waiting", startedAt: undefined, attempts: task.attempts?.filter((a) => a.ended !== undefined), carried: this.app.queue.takeOut(workspaceId) || task.carried, ...this.leaving(task.id, workspaceId), told: undefined, lacking: undefined });
    void this.clear(workspaceId, { by: "mindhead", why: "because its agent may not have a public skill of its task now", force: true });
  }

  // ── What became of its starts ──────────────────────────────────────────

  /** Its starts with the one under way ended. A failure is kept of a task that has none, too: one that was adopted, or planned by an older Mindhead. */
  private ending(taskId: string, how: NonNullable<Attempt["how"]>, more: Partial<Failure> & { again?: boolean } = {}): Task["attempts"] {
    const task = this.app.store.tasks.get(taskId);
    if (!task) return undefined;
    let list = task.attempts;
    if (how === "failed" && (!list?.length || list.at(-1)!.ended !== undefined)) {
      const w = this.app.store.workspaces.get(task.workspaceId ?? "");
      list = withAttempt(list, { at: task.startedAt ?? Date.now(), workspaceId: w?.id, workspaceName: w?.name, hostId: w?.hostId ?? task.hostId, harness: task.harness, model: task.model });
    }
    return ended(list, how, more);
  }

  /** What is wrong with a workspace that is about to be removed, if something is. */
  private broken(workspaceId: string | undefined): Failure | undefined {
    if (!workspaceId || !this.app.store.workspaces.get(workspaceId)) return undefined;
    const w = this.app.workspaces.get(workspaceId);
    return w.state === "error" ? failureOf(w) : undefined;
  }

  /** Its starts with the workspace written into the one that was begun at `at`. */
  private madeIn(taskId: string, at: number | undefined, made: Pick<WorkspaceConfig, "id" | "name" | "model">): Task["attempts"] {
    return this.app.store.tasks.get(taskId)?.attempts?.map((a) => (a.at === at ? { ...a, workspaceId: made.id, workspaceName: made.name, model: made.model } : a));
  }

  private async dispatch(lead: WorkspaceConfig): Promise<void> {
    const project = this.app.project(lead.projectId);
    const crew = crewOf(project);
    if (crew.paused || this.app.workspaces.get(lead.id).state !== "running") return;
    const all = this.tasks(lead.projectId);
    const state = new Map(all.map((t) => [t.name, t.state]));

    const ready: Task[] = [];
    for (const t of all.filter((x) => x.state === "waiting")) {
      try { if (this.isReady(lead, crew, t, state)) ready.push(t); } catch (err) { this.cantStart(lead, t, err); }
    }
    let room = crew.atOnce - all.filter((t) => t.state === "running" && !this.archived(t)).length;
    if (!ready.length || room <= 0) return;
    let left = (crew.startLimit || Infinity) - all.filter((t) => (t.startedAt ?? 0) > (crew.countedFrom ?? lead.createdAt) && !this.archived(t)).length;

    let head: string | undefined;
    for (const task of ready) {
      try {
        if (room <= 0) return;
        // Dropped while the one before it was made.
        if (this.app.store.tasks.get(task.id)?.state !== "waiting" || this.barred(task)) continue;
        if (left <= 0) return this.pause(project.id, "limit");
        const hostId = this.place(lead, task, crew);
        if (!hostId) continue;
        room--;
        left--;
        // From here on it counts, whatever comes of it.
        const startedAt = Date.now();
        const attempts = withAttempt(this.app.store.tasks.get(task.id)!.attempts, { at: startedAt, hostId, harness: task.harness, model: task.model });
        this.put(task.id, { state: "running", startedAt, attempts, told: undefined, held: undefined });
        let made: Workspace | undefined;
        try {
          head ??= (await this.app.workspaces.collect(lead.id)).head;
          // What it left open is settled at the last moment, with what a person allows at that moment.
          const model = this.wouldStart({ ...task, hostId }, crewOf(this.app.project(project.id)));
          // A person may have taken a skill away just now. `create` asks again when it stores the workspace.
          const barred = this.app.publicSkills.barred(task);
          if (barred) throw new Barred(barred);
          made = await this.app.workspaces.create({
            projectId: project.id, hostId, harness: task.harness, model, name: task.name, base: task.from ?? head,
            prompt: briefing(task), skills: task.skills, publicSkills: task.publicSkills, nested: lead.nested, vms: lead.vms ?? "off", egress: lead.egress, limits: lead.limits, image: lead.image, parentId: lead.id,
          });
          this.put(task.id, { attempts: this.madeIn(task.id, startedAt, made) }, startedIn(made));
          // Dropped in the meantime, or even started over? Then it isn't needed.
          const now = this.app.store.tasks.get(task.id);
          if (now?.state === "running") {
            this.put(task.id, { workspaceId: made.id, carried: undefined });
            if (now.carried) this.app.queue.putIn(made.id, now.carried);
          } else {
            this.put(task.id, this.leaving(task.id, made.id));
            void this.clear(made.id, { by: "mindhead", why: `because its task was ${now?.state === "waiting" ? "started over" : "dropped"} in the meantime`, force: true });
          }
        } catch (err) {
          // Then it never began. The next look at the task says so.
          if (err instanceof Barred) {
            if (this.app.store.tasks.get(task.id)?.state === "running") this.put(task.id, { state: "waiting", startedAt: undefined, attempts: task.attempts });
            room++;
            left++;
            continue;
          }
          const note = err instanceof Error ? err.message : String(err);
          if (!made) this.note(task.id, { what: "started", by: "mindhead", detail: { hostId, harness: task.harness, model: task.model } });
          // Dropped or started over in the meantime: then this failure is no news.
          if (this.app.store.tasks.get(task.id)?.state !== "running") { this.note(task.id, startFailed({ why: note }, made)); continue; }
          if (this.again(lead, task, { why: note })) continue;
          this.put(task.id, { state: "failed", note, attempts: this.ending(task.id, "failed", { why: note }) }, startFailed({ why: note }, made));
          this.app.messenger.tell(lead.id, `${task.name} couldn't be started:\n${quote(note, 1500)}\nTry "mindhead retry ${task.name}", or tell the person.`);
        }
      } catch (err) { this.cantStart(lead, task, err); }
    }
  }

  /** Whether a waiting task's turn has come. What keeps it from starting is told. */
  private isReady(lead: WorkspaceConfig, crew: Crew, t: Task, state: Map<string, Task["state"]>): boolean {
    // What it was planned with may no longer be allowed, and it has to hear that before its turn comes.
    const why = refused(crew, t.harness, t.model);
    if (why) {
      this.put(t.id, { state: "failed", note: why, told: undefined }, startFailed({ why }));
      this.app.messenger.tell(lead.id, `${t.name} can't start: ${why}\nStart it over with "mindhead retry ${t.name} --harness h --model m" on what "mindhead status" lists, or drop it with "mindhead rm ${t.name}".`);
      return false;
    }
    // So may a public skill, by the person or with its repository.
    const without = this.app.publicSkills.refusal(t);
    if (without) {
      this.put(t.id, { state: "failed", note: without, told: undefined }, startFailed({ why: without }));
      this.app.messenger.tell(lead.id, `${t.name} can't start: ${without}\nStart it over with "mindhead retry ${t.name} --skill <name>" and another skill, or with --no-skills, or drop it with "mindhead rm ${t.name}".`);
      return false;
    }
    const lost = t.after.find((name) => state.get(name) === "dropped" || !state.has(name));
    if (lost && t.told !== `lost:${lost}`) {
      this.put(t.id, { told: `lost:${lost}` }, toldOf("lost", lost));
      this.app.messenger.tell(lead.id, `${t.name} waits for ${lost}, which was dropped, so it won't start. Drop it with "mindhead rm ${t.name}" and plan it anew if it's still wanted.`);
    }
    const due = !lost && t.after.every((name) => state.get(name) === "done");
    const held = due ? this.held(t, crew) : undefined;
    // A task that comes to wait for a limit is news once; one that was planned or started over with it was told then.
    if (held && t.told !== `held:${held.until}`) {
      this.put(t.id, { told: `held:${held.until}`, held }, toldOf("held", held.provider));
      this.app.messenger.tell(lead.id, `${t.name} waits for ${held.provider}, which turns requests away until ${clockAt(held.until)}. It starts by itself then. ${this.withRoom(crew, t, planAgain(t.name))}`);
    } else if (t.held?.until !== held?.until) this.put(t.id, { held });
    // Its last workspace still has the name.
    return due && !held && !this.isClearing(t) && !this.barred(t);
  }

  /** Something went wrong with a task that nobody foresaw. It is told like any failed start, and nothing here may keep the other tasks from theirs. */
  private cantStart(lead: WorkspaceConfig, task: Task, err: unknown): void {
    const note = err instanceof Error ? err.message : String(err);
    try {
      const now = this.app.store.tasks.get(task.id);
      // Dropped in the meantime, or it has its agent after all.
      if (!now || (now.state !== "waiting" && (now.state !== "running" || now.workspaceId))) return;
      const attempts = now.state === "running" ? this.ending(task.id, "failed", { why: note }) : now.attempts;
      this.put(task.id, { state: "failed", note, attempts, told: undefined, held: undefined }, startFailed({ why: note }));
      this.app.messenger.tell(lead.id, `${task.name} couldn't be started:\n${quote(note, 1500)}\nTry "mindhead retry ${task.name}", or tell the person.`);
    } catch (again) {
      console.error(`${task.name} couldn't be started (${note}), and that couldn't be told:`, again);
    }
  }

  /** Does something keep one of its public skills from its agent, at this moment? */
  private barred(task: Task): boolean {
    return !!this.app.publicSkills.barred(task);
  }

  /** A person approved a public skill. That one was refused is told with each task that waited for it, in `dispatch`. */
  approved(projectId: string, skill: PublicSkill): void {
    const lead = this.of(projectId);
    const waiting = this.tasks(projectId).filter((t) => waitsWith(t).some((s) => s.rev === skill.rev));
    const names = waiting.map((t) => (t.state === "waiting" ? t.name : `the restart of ${t.name}`));
    for (const t of waiting) this.note(t.id, toldOf("skill-approved", skill.id));
    if (lead) this.app.messenger.tell(lead.id, `The person approved the public skill ${skill.id} for this project. ${waiting.length ? `Nothing to do: ${names.join(" and ")} ${waiting.length === 1 ? "goes" : "go"} on by ${waiting.length === 1 ? "itself" : "themselves"}.` : "You can give it to a task."}`);
  }

  /** The host with the least to do for its size, among those that will do. */
  private place(lead: WorkspaceConfig, task: Task, crew: Crew): string | undefined {
    const hosts = this.app.hosts.all().filter((h) => (task.hostId ? h.id === task.hostId : crew.hosts.includes(h.id)) && fitsTask(h, lead.nested));
    const running = this.app.workspaces.all().filter((w) => w.state === "running" || w.state === "creating");
    const load = (h: Host) => (running.filter((w) => w.hostId === h.id).length + 1) / h.facts!.cpus;
    return hosts.toSorted((a, b) => load(a) - load(b) || crew.hosts.indexOf(a.id) - crew.hosts.indexOf(b.id))[0]?.id;
  }

  // ── What its service can take ──────────────────────────────────────────

  /**
   * The model a task would really be started with: what it asked for, what a
   * person allows now, or, as when a workspace is made, the project's own.
   * What was written down when it was planned may say nothing any more.
   */
  private wouldStart(task: Pick<Task, "projectId" | "harness" | "model" | "hostId">, crew: Crew): string | undefined {
    const project = this.app.project(task.projectId);
    const model = modelFor(this.app, project, crew, task.harness, task.model, task.hostId ?? crew.hosts[0] ?? LOCAL);
    return model ?? (task.harness === project.defaults.harness ? project.defaults.model : undefined);
  }

  /** What is known about the service that would serve a task. */
  private usageOf(task: Pick<Task, "projectId" | "harness" | "model" | "hostId">, crew: Crew): ProviderUsage | undefined {
    return this.app.usageFor({ harness: task.harness, model: this.wouldStart(task, crew), projectId: task.projectId, hostId: task.hostId ?? crew.hosts[0] ?? LOCAL });
  }

  /** What keeps a task from starting although its turn has come: its service turns requests away until a known time. */
  private held(task: Pick<Task, "projectId" | "harness" | "model" | "hostId">, crew: Crew): Task["held"] {
    const u = this.usageOf(task, crew);
    return u && isLimited(u) && u.limitedUntil ? { provider: services().get(u.provider)?.name ?? u.provider, until: u.limitedUntil } : undefined;
  }

  /**
   * What the orchestrator is told when it chooses a harness and model whose
   * service is limited or nearly used up. It gets what it asked for all the
   * same: what a person allows, and the default, are not Mindhead's to change.
   * So it does when the list of the key's service lacks the model.
   */
  advice(task: Task, named: boolean, move = planAgain(task.name)): string | undefined {
    const crew = crewOf(this.app.project(task.projectId));
    const model = this.wouldStart(task, crew);
    const service = model && this.app.logins.unlisted(task.projectId, model);
    const key = service ? `The ${service.name} key may not allow ${model}: ${service.name}'s list for this key doesn't have it.` : undefined;
    const u = this.usageOf(task, crew);
    const level = u && levelOf(u);
    if (!u || (level !== "limited" && level !== "near")) return key;
    const who = services().get(u.provider)?.name ?? u.provider;
    const full = fullest(u)!;
    const state = level === "limited"
      ? `${who} is turning requests away${u.limitedUntil ? ` until ${clockAt(u.limitedUntil)}` : ", and says nothing about when that ends"}.`
      : `${who} is nearly used up: ${full.label} at ${Math.round(share(full)!)}%${full.resetsAt ? `, which starts over at ${clockAt(full.resetsAt)}` : ""}.`;
    const stays = named ? "" : ` You named no model, so it stays on the default, ${harness(task.harness).name}${model ? ` with ${model}` : ""}.`;
    return `${state}${stays} ${this.withRoom(crew, task, move)}${key ? `\n${key}` : ""}`;
  }

  /** What else has room, and how to get there; or what to do when nothing has. */
  private withRoom(crew: Crew, task: Task, how: (flags: string) => string): string {
    const options = this.room(crew, task);
    const first = options.find((o) => o.flags);
    const nothing = "Nothing else you may use is known to have room. Never start it on something that isn't allowed; if all of it stays used up, tell the person with mindhead ask.";
    return options.length ? `With room: ${options.map((o) => o.words).join(", ")}.${first ? ` ${how(first.flags!)}` : ""}` : nothing;
  }

  /** What else a task could run on, among what the project allows, that has room: one for each harness and service. */
  private room(crew: Crew, task: Task): { words: string; flags?: string }[] {
    const project = this.app.project(task.projectId);
    const hostId = crew.hosts[0] ?? LOCAL;
    const mine = this.usageOf(task, crew)?.provider;
    const out = new Map<string, { words: string; flags?: string; rank: number }>();
    for (const id of crew.harnesses) {
      const h = harness(id);
      // The usual one first: it is what a task gets when it names none.
      for (const model of [usualModel(this.app, project, crew, id, hostId), ...modelsFor(this.app, project, crew, id, hostId)]) {
        // Nothing is proposed that the key may not allow.
        if (!model || (!model.includes("<") && this.app.logins.unlisted(project.id, model))) continue;
        const u = this.app.usageFor({ harness: id, model, projectId: project.id, hostId });
        // The same service on the same harness is no alternative.
        if (!u || levelOf(u) !== "ok" || (id === task.harness && u.provider === mine) || out.has(`${id} ${u.provider}`)) continue;
        const who = services().get(u.provider)?.name ?? u.provider;
        // A service with too many models to list is named, but none of them can be.
        const canName = !!h.modelFlag && !model.includes("<");
        const flags = id === task.harness ? (canName ? `--model ${model}` : undefined) : `--harness ${id}${canName ? ` --model ${model}` : ""}`;
        const rank = u.bias === "more" ? -1 : u.bias === "less" ? 1 : 0;
        out.set(`${id} ${u.provider}`, { rank, words: `${h.name} with ${canName ? model : `any model of ${who}`} (${who}${biasHint(u)})`, ...(flags ? { flags } : {}) });
      }
    }
    return [...out.values()].sort((a, b) => a.rank - b.rank);
  }

  // ── Words ──────────────────────────────────────────────────────────────

  /** What an orchestrator is told, with where everything stands; for others, just the text. */
  envelope(w: WorkspaceConfig, texts: string[]): string {
    const news = texts.map((t) => `[Mindhead] ${t}`).join("\n\n");
    if (w.role !== "orchestrator") return news;
    const open = this.tasks(w.projectId).filter(isOpen);
    const board = open.length ? open.map((t) => `${this.called(t)} ${this.stands(t)}`).join("; ") : "all tasks are done or dropped";
    return `${news}\n\n[Mindhead] Where it stands: ${board}. ("mindhead guide" says how this works.)`;
  }

  /** Is there more than one harness, or more than one model, to pick from? */
  hasChoice(projectId: string): boolean {
    const crew = crewOf(this.app.project(projectId));
    const { harnesses, hosts } = crew;
    return harnesses.length > 1 || harnesses.some((harness) => {
      const allowed = allowedOf(crew, harness);
      if (allowed) return allowed.length > 1;
      const { list, many } = this.app.logins.models({ harness, projectId, hostId: hosts[0]! });
      return list.length + (many?.length ?? 0) > 1;
    });
  }

  /** With nothing before it, and room for it? */
  canStart(task: Task): boolean {
    const all = this.tasks(task.projectId);
    const ready = (t: Task) => !this.isClearing(t) && t.after.every((name) => all.some((x) => x.name === name && x.state === "done"));
    const ahead = all.filter((t) => (t.state === "running" && !this.archived(t)) || (t.state === "waiting" && t.at < task.at && ready(t))).length;
    const crew = crewOf(this.app.project(task.projectId));
    return !crew.paused && ready(task) && !this.held(task, crew) && !this.barred(task) && ahead < crew.atOnce;
  }

  /** A few words on where a task is. */
  stands(t: Task): string {
    if (t.state === "waiting") {
      if (this.isClearing(t)) return "waits for its last workspace to be removed";
      const states = new Map(this.tasks(t.projectId).map((x) => [x.name, x.state]));
      const before = t.after.filter((name) => states.get(name) !== "done");
      before.push(...this.waitsFor(t));
      if (before.length) return `waits for ${before.join(" and ")}`;
      return t.held ? `waits for ${t.held.provider} until ${clockAt(t.held.until)}` : "waits for room";
    }
    if (t.state === "running" && this.archived(t)) return "was archived";
    if (t.state === "running" && this.app.store.inbox.all().some((i) => i.workspaceId === t.workspaceId && i.kind === "ask" && i.answeredAt === undefined && i.to !== "user")) return "has a question for you";
    if (t.state === "running" || t.state === "review") return `${t.state === "running" ? "is being worked on" : "is yours to review"}${this.restartStands(t)}`;
    return { failed: "couldn't start", done: "is done", dropped: "was dropped" }[t.state];
  }
}

type Asked = NonNullable<Task["restart"]>;

/** What an agent has after a restart with these settings, where what is missing stays. */
function runsWith(w: WorkspaceConfig, s: RestartSettings): Restarted["runs"] {
  const harness = s.harness ?? w.harness;
  return { harness, model: harness !== w.harness || s.model !== undefined ? s.model : w.model, skills: skillsOf({ skills: s.skills ?? w.skills, publicSkills: s.publicSkills ?? w.publicSkills }) };
}

type Failure = Pick<Attempt, "step"> & { why: string };

/** Why a workspace in error couldn't be made. */
const failureOf = (w: Workspace): Failure => ({ why: w.detail ?? "no reason was given", step: w.progress?.steps.find((s) => s.state === "failed")?.id });

/** The names of what a task was given, where there is something. */
export const skillsOf = (t: Pick<Task, "skills" | "publicSkills">): string[] | undefined => (skillIds(t).length ? skillIds(t) : undefined);

// ── Entries for a task's history ─────────────────────────────────────────

type About = Extract<NewTaskEvent, { what: "told" }>["detail"]["about"];
const toldOf = (about: About, reason?: string): NewTaskEvent => ({ what: "told", by: "mindhead", detail: { about, reason: reason ? reasonOf(reason) : undefined } });
const notRemoved = (err: unknown) => toldOf("not-removed", err instanceof Error ? err.message : String(err));
const startedIn = (w: WorkspaceConfig, more: { reclaimed?: true } = {}): NewTaskEvent => ({ what: "started", by: "mindhead", detail: { workspaceId: w.id, workspaceName: w.name, hostId: w.hostId, harness: w.harness, model: w.model, ...more } });
const startFailed = ({ why, step }: Failure, w?: Pick<WorkspaceConfig, "id" | "name">): NewTaskEvent => ({ what: "start-failed", by: "mindhead", detail: { workspaceId: w?.id, workspaceName: w?.name, step, reason: reasonOf(why) } });

/** `reclaim` finds a workspace by this text, so it may only say what is written down with the task. */
export function briefing(task: Pick<Task, "name" | "brief" | "skills" | "publicSkills">): string {
  const names = skillFolders(task);
  const skills = names.length ? `(For this task you have ${names.length === 1 ? "a skill" : "skills"} of your own, where your harness looks for them: ${names.join(", ")}. Use ${names.length === 1 ? "it" : "them"} where the task calls for it. If one isn't there, go on without it and say so in your report.)\n\n` : "";
  return `${task.brief}\n\n${skills}(You are one of several agents working on this project at the same time, each in a workspace of its own. The project's orchestrator gave you this task, "${task.name}", and will review and merge your branch. Stay with your task, so that the branches fit together. Commit your work, then run: mindhead report "<what you did, how you checked it, what is left>". If you need a decision, run: mindhead ask "<question>".)`;
}

/** How to have a task that hasn't started yet on something else. */
const planAgain = (name: string) => (flags: string) => `For another, drop it with "mindhead rm ${name}" and plan it again with ${flags}.`;

/** The first thing an orchestrator reads. The guide is on its disk as well, where its harness looks for standing instructions. */
export function opening(project: ProjectConfig, goal: string | undefined, choice = false, /** It was told once, and has no memory of that. */ lost = false): string {
  const role = `You are the orchestrator of the project "${project.name}": you plan the work, have other agents do it in parallel, check it and bring it together. Run "mindhead guide" first; it says how.${choice ? ' Then "mindhead status" tells you which harnesses and models your agents can have, what each is good for and how much of each service is used up; pick by that for each task.' : ""}`;
  if (lost) return `${role}\n\nYou were at work here before, and that conversation is lost. What the person wanted isn't told to you again. "mindhead ls" and the history of your branch show what was done; if that doesn't tell you what is left, ask the person.`;
  return goal ? `${role}\n\nWhat the person wants:\n\n${goal}` : `${role}\n\nThere is nothing to do yet. Get to know the repository, then say in a few lines what it is and that you're ready.`;
}
