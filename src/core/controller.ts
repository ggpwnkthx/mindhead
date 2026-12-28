/** The controller: everything the UI and the CLI can do, in one object. */

import { EventEmitter } from "node:events";
import { crewOf, type AppState, type SentHow, type ForgeInfo, type Harness, type InboxItem, type ModelChoices, type ProjectConfig, type ProviderUsage, type ReviewNote, type Schedule, type Task, type Workspace, type WorkspaceConfig } from "../shared/types.ts";
import { cut, dataFrom, quoted } from "../shared/quote.ts";
import { testCommand } from "../shared/tests.ts";
import type { Force } from "../shared/prompt.ts";
import { pruneImages } from "../engine/images.ts";
import { VERSION } from "../version.ts";
import { About } from "./about.ts";
import { crewModel } from "./allowed.ts";
import { AgentApi } from "./agents.ts";
import { Assessments } from "./assessments.ts";
import { Checkpoints } from "./checkpoints.ts";
import { Devices } from "./devices.ts";
import { Forwards } from "./forwards.ts";
import { Previews } from "./preview.ts";
import * as forges from "./forges.ts";
import { harness, harnesses } from "./harnesses.ts";
import { Hosts, LOCAL } from "./hosts.ts";
import { newId, slug, unique } from "./names.ts";
import { checkSource, isLocal, Mirror } from "./repos.ts";
import { Logins } from "./logins.ts";
import { PublicSkills } from "./public-skills.ts";
import { SkillRepos } from "./skill-repos.ts";
import { Skills } from "./skills.ts";
import { Snippets } from "./snippets.ts";
import type { Link } from "./link.ts";
import { Messenger, quote } from "./messenger.ts";
import { carriedOver, oneAtATime, reaches } from "./models.ts";
import { isOpen, Orchestrators } from "./orchestrators.ts";
import { Origins } from "./origins.ts";
import { Queue } from "./queue.ts";
import { services } from "./providers.ts";
import { ConversationSearch } from "./search.ts";
import { Schedules } from "./schedules.ts";
import { SshKeys } from "./ssh-keys.ts";
import { Secrets, Store } from "./store.ts";
import { Usage } from "./usage.ts";
import { Versions } from "./versions.ts";
import { Workspaces } from "./workspaces.ts";

export interface Announcement {
  workspaceId: string;
  name: string;
  state: string;
  message?: string;
}

export class Controller {
  readonly store = new Store();
  readonly secrets = new Secrets();
  readonly sshKeys = new SshKeys(this);
  readonly about = new About(this);
  readonly versions = new Versions(this);
  readonly logins = new Logins(this);
  readonly usage = new Usage(this);
  readonly skillRepos = new SkillRepos(this);
  readonly skills = new Skills(this);
  readonly publicSkills = new PublicSkills(this);
  readonly assessments = new Assessments(this);
  readonly snippets = new Snippets(this);
  readonly workspaces = new Workspaces(this);
  readonly checkpoints = new Checkpoints(this);
  readonly hosts = new Hosts(this);
  readonly agents = new AgentApi(this);
  readonly forwards = new Forwards(this);
  readonly previews = new Previews(this);
  readonly devices = new Devices(this);
  readonly schedules = new Schedules(this);
  readonly messenger = new Messenger(this);
  readonly queue = new Queue(this);
  readonly orchestrators = new Orchestrators(this);
  readonly origins = new Origins(this);
  readonly search = new ConversationSearch(this);
  private readonly events = new EventEmitter().setMaxListeners(0);
  private readonly mirrors = new Map<string, Mirror>();
  private pending = false;

  start(): void {
    this.carryOver();
    this.snippets.start();
    this.versions.start();
    this.about.start();
    this.hosts.start();
    this.schedules.start();
    this.orchestrators.start();
    this.messenger.start();
    this.queue.start();
    this.origins.start();
    this.logins.start();
    this.usage.start();
    this.forwards.start();
    this.previews.start();
    this.devices.start();
    void this.skillRepos.start();
    this.forgesChanged();
  }

  /** To a workspace, or to a room somebody signs in in. */
  link(id: string): Link {
    return this.logins.link(id) ?? this.workspaces.link(id);
  }

  /** Leaves every workspace running; only the links are closed. */
  stop(): void {
    this.assessments.stop();
    this.skillRepos.stop();
    this.versions.stop();
    this.logins.stop();
    this.usage.stop();
    this.messenger.stop();
    this.queue.stop();
    this.origins.stop();
    this.orchestrators.stop();
    this.hosts.stop();
    this.schedules.stop();
    this.previews.stop();
    this.forwards.stop();
    this.devices.stop();
    this.workspaces.closeAll();
    this.store.close();
  }

  // ── State ──────────────────────────────────────────────────────────────

  state(): AppState {
    const about: Record<string, string> = {};
    // The same lines come up in every project, so they go once.
    const models = (p: ProjectConfig, h: Harness): ModelChoices => {
      const { list, ...rest } = this.logins.models({ harness: h.id, projectId: p.id, hostId: this.hosts.known(p.defaults.host) });
      const crew = crewOf(p);
      return { ...rest, ...(crew.harnesses.includes(h.id) ? { crew: crewModel(this, p, crew, h.id, this.hosts.known(crew.hosts[0])) } : {}), list: list.map(({ note, ...m }) => { if (note) about[`${h.id} ${m.id}`] = note; return m; }) };
    };
    const all = [...harnesses().values()];
    return {
      version: VERSION,
      hosts: this.hosts.all(),
      projects: this.store.projects.all(),
      workspaces: this.workspaces.all(),
      harnesses: all.map(({ id, name, about, answer, secrets, signIn, modelFlag, switches, usualModel, skills, skillRefresh }) => ({ id, name, about, takesSkills: !!skills, skillRefresh, version: this.versions.of(id), ...this.versions.news(id), signIn, picks: !!modelFlag, assesses: !!answer || undefined, switches: switches ? (usualModel || oneAtATime(id) ? "any" as const : "named" as const) : undefined, secrets: [...new Set([...secrets, ...[...services().values()].flatMap((p) => (reaches(id, p) ? p.keys! : []))])] })),
      models: Object.fromEntries(this.store.projects.all().map((p) => [p.id, Object.fromEntries(all.filter((h) => h.modelFlag).map((h) => [h.id, models(p, h)]))])),
      about: { models: about, at: this.about.at, problem: this.about.problem },
      versions: { at: this.versions.at, problem: this.versions.problem },
      inbox: this.store.inbox.all(),
      tasks: this.store.tasks.all(),
      removed: this.store.tasks.all().flatMap((t) => this.orchestrators.removalOf(t) ?? []),
      untold: this.messenger.waiting(),
      queued: this.queue.all(),
      notes: this.store.notes.all(),
      schedules: this.schedules.all(),
      logins: this.logins.all(),
      usage: this.usage.all(),
      usageChecks: this.usage.refreshTimes(),
      skillRepos: this.store.skillRepos.all(),
      skillDecisions: this.store.skillDecisions.all(),
      assessments: this.store.assessments.all(),
      assessing: this.store.assessing.all(),
      skills: this.skills.all(),
      templates: this.snippets.templates(),
      commands: this.snippets.commands(),
      forges: Object.fromEntries(this.forges),
      rooms: this.logins.roomInfo(),
      secrets: this.secrets.list(),
      sshKeys: this.sshKeys.all(),
      forwards: this.forwards.all(),
      previews: this.previews.all(),
      devices: this.devices.all(),
    };
  }

  /**
   * How much of the plan or key is used up that would serve this harness and
   * model in this project, and whether the service turns requests away right
   * now. `undefined` when no provider would serve it; `source: "unknown"` when
   * one would and Mindhead knows nothing about its usage.
   */
  usageFor(w: { harness: string; model?: string; projectId: string; hostId?: string; branch?: string; settled?: string }): ProviderUsage | undefined {
    return this.usage.for(w);
  }

  /** What there is that works with such a model. */
  usesModel(is: (model: string) => boolean): string | undefined {
    const uses = (...models: (string | undefined)[]) => models.some((m) => m && is(m));
    const w = this.store.workspaces.all().find((x) => uses(x.model));
    if (w) return w.name;
    const p = this.store.projects.all().find((x) => uses(x.defaults.model, x.orchestrator?.model, x.orchestrator?.assessor?.model, ...Object.values(x.orchestrator?.models ?? {})));
    if (p) return `the project ${p.name}`;
    const s = this.store.schedules.all().find((x) => uses(x.model));
    if (s) return `the schedule ${s.name}`;
    const t = this.store.tasks.all().find((x) => x.state !== "done" && x.state !== "dropped" && uses(x.model));
    return t && `the task ${t.name}`;
  }

  /** Until 0.7, Claude Code on MiniMax's models was a harness of its own. Now it is Claude Code with such a model. */
  private carryOver(): void {
    const { workspaces, tasks, schedules, projects } = this.store;
    for (const table of [workspaces, tasks, schedules] as { all(): (WorkspaceConfig | Task | Schedule)[]; put(x: unknown): unknown }[]) for (const x of table.all()) if (carriedOver(x) !== x) table.put(carriedOver(x));
    for (const p of projects.all()) {
      const defaults = carriedOver(p.defaults);
      const crew = p.orchestrator;
      const lead = crew?.harness ? carriedOver({ harness: crew.harness, model: crew.model }) : undefined;
      const team = crew?.harnesses?.map((id) => carriedOver<{ harness: string; model?: string }>({ harness: id }));
      if (defaults === p.defaults && lead?.harness === crew?.harness && !team?.some((x) => x.model)) continue;
      // The first one for a harness was the one its agents got.
      const models = team && Object.fromEntries(team.toReversed().flatMap((x) => (x.model ? [[x.harness, x.model]] : [])).filter(([id]) => team.find((x) => x.harness === id)!.model));
      projects.put({ ...p, defaults, orchestrator: crew && { ...crew, ...lead, ...(team ? { harnesses: [...new Set(team.map((x) => x.harness))], models: { ...crew.models, ...models } } : {}) } });
    }
  }

  /** Many changes in a row become one event. */
  changed(): void {
    if (this.pending) return;
    this.pending = true;
    setTimeout(() => {
      this.pending = false;
      this.events.emit("state");
    }, 40);
  }

  announce(workspaceId: string, agent: Workspace["agent"]): void {
    if (agent.state !== "waiting" && agent.state !== "idle" && agent.state !== "exited") return;
    const w = this.workspaces.config(workspaceId);
    // Another agent looks after this one, and hears of it.
    if (w.parentId && this.store.workspaces.get(w.parentId) && !this.store.workspaces.get(w.parentId)!.archivedAt) return;
    // An orchestrator ends its turn after every bit of news. It is done when nothing is left to do.
    if (w.role && agent.state === "idle" && this.orchestrators.tasks(w.projectId).some(isOpen)) return;
    const announcement: Announcement = { workspaceId, name: w.role ? `${this.project(w.projectId).name}'s orchestrator` : w.name, state: agent.state, message: agent.message };
    this.events.emit("announce", announcement);
  }

  on(event: "state", listener: () => void): () => void;
  on(event: "announce", listener: (a: Announcement) => void): () => void;
  on(event: string, listener: (...args: any[]) => void): () => void {
    this.events.on(event, listener);
    return () => this.events.off(event, listener);
  }

  /** Until something changes, or the time is up. */
  nextChange(maxMs: number): Promise<void> {
    return new Promise((resolve) => {
      const off = this.on("state", done);
      const timer = setTimeout(done, maxMs);
      function done() {
        clearTimeout(timer);
        off();
        resolve();
      }
    });
  }

  // ── Projects ───────────────────────────────────────────────────────────

  project(id: string): ProjectConfig {
    const found = this.store.projects.get(id);
    if (!found) throw new Error("that project doesn't exist");
    return found;
  }

  findProject(key: string): ProjectConfig {
    const found = this.store.projects.all().find((p) => p.id === key || p.name === key);
    if (!found) throw new Error(`there is no project "${key}"`);
    return found;
  }

  mirror(project: ProjectConfig): Mirror {
    let mirror = this.mirrors.get(project.id);
    if (!mirror || mirror.project.source !== project.source) this.mirrors.set(project.id, (mirror = new Mirror(project, (remote) => { const found = this.logins.gitFor(remote); return found && forges.gitEnv(found.login, found.token, remote); })));
    return mirror;
  }

  async addProject(p: { source: string; name?: string; host?: string; harness?: string }): Promise<ProjectConfig> {
    let source = p.source.trim();
    if (source.length > 1) source = source.replace(/\/+$/, "");
    checkSource(source);
    const guess = slug(source.split(/[/:]/).at(-1)!.replace(/\.git$/, "")) || "project";
    const project: ProjectConfig = {
      id: newId(),
      name: unique(p.name?.trim() || guess, (n) => this.store.projects.all().some((x) => x.name === n)),
      source,
      defaultBranch: "main",
      defaults: {
        host: p.host ?? LOCAL,
        harness: harness(p.harness ?? "claude").id,
        nested: false,
        vms: "off",
        egress: { mode: "open", allow: [] },
        limits: { pids: 4096 },
      },
      publish: "ask",
    };
    const mirror = this.mirror(project);
    await mirror.update();
    project.defaultBranch = await mirror.defaultBranch();
    this.store.projects.put(project);
    this.forgesChanged();
    this.changed();
    return project;
  }

  updateProject(id: string, patch: Partial<Omit<ProjectConfig, "id" | "source">>): ProjectConfig {
    const now = this.project(id);
    const next = { ...now, ...patch, id: now.id, source: now.source, defaults: { ...now.defaults, ...patch.defaults } };
    harness(next.defaults.harness);
    this.hosts.config(next.defaults.host);
    // A model is a harness's; with another harness, the old one means nothing.
    if (next.defaults.harness !== now.defaults.harness && patch.defaults && !patch.defaults.model) next.defaults.model = undefined;
    else if (next.defaults.model && next.defaults.model !== now.defaults.model) next.defaults.model = this.logins.wanted({ ...next.defaults, projectId: id, hostId: next.defaults.host });
    if (next.ports) next.ports = [...new Set(next.ports)].map((n) => { if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`"${n}" isn't a port`); return n; }).sort((a, b) => a - b);
    if (patch.testCommand !== undefined) next.testCommand = testCommand(patch.testCommand);
    this.store.projects.put(next);
    this.changed();
    return next;
  }

  /** Forgets a project. With `agents`, everybody who works on it goes first, each with its work saved as a ref in the mirror, unless `force` says that it doesn't matter. */
  async removeProject(id: string, opts: { agents?: boolean; force?: boolean } = {}): Promise<{ saved: string[] }> {
    const saved = opts.agents ? await this.removeEverybody(id, opts.force) : [];
    const all = this.store.workspaces.all().filter((w) => w.projectId === id);
    const kept = all.filter((w) => w.archivedAt).length;
    if (all.length) throw new Error(`${all.length - kept} workspace(s) still belong to it${kept ? `, and ${kept} are archived: remove or bring back those too` : ""}`);
    this.store.projects.delete(id);
    this.store.schedules.deleteWhere((s) => s.projectId === id);
    this.store.tasks.deleteWhere((t) => t.projectId === id);
    this.logins.forgetProject(id);
    this.sshKeys.forgetProject(id);
    this.skillRepos.forgetProject(id);
    this.skills.forgetProject(id);
    this.assessments.forgetProject(id);
    this.publicSkills.forgetProject(id);
    this.snippets.forgetProject(id);
    this.devices.forget(id);
    this.changed();
    return { saved };
  }

  /** The orchestrator, its agents and all others of a project, archived ones too. Throws if one has to stay, and says which. */
  private async removeEverybody(projectId: string, force?: boolean): Promise<string[]> {
    const { name } = this.project(projectId);
    const saved: string[] = [];
    const stuck = new Map<string, string>();
    const take = async (w: WorkspaceConfig, job: () => Promise<string[]>) => {
      try {
        saved.push(...await job());
      } catch (err) {
        // Somebody else may have removed it, and then it is gone all the same.
        if (this.store.workspaces.get(w.id)) stuck.set(w.id, `${w.name}: ${err instanceof Error ? err.message : err}`);
      }
    };
    // First, and its tasks with it, so that it starts no more agents. If it stays, so do they.
    const lead = this.orchestrators.of(projectId);
    if (lead) await take(lead, async () => (await this.orchestrators.remove(projectId, { force, why: "with the whole project" })).saved);
    // Again until there are none: one may have been on its way when this began.
    while (!stuck.has(lead?.id ?? "")) {
      const left = this.store.workspaces.all().filter((w) => w.projectId === projectId && !stuck.has(w.id));
      if (!left.length) break;
      await Promise.all(left.map((w) => take(w, async () => { const { saved: ref } = await this.workspaces.remove(w.id, { force, by: "person", why: "with the whole project" }); return ref ? [ref] : []; })));
    }
    if (stuck.size) throw new Error(`${name} stays, because not everything in it could be removed. ${[...stuck.values()].join("; ")}${saved.length ? ` What else was in it is gone, with its work saved as ${saved.join(", ")}` : ""}`);
    return saved;
  }

  // ── Review ─────────────────────────────────────────────────────────────

  addNote(note: Omit<ReviewNote, "id" | "at" | "sentAt">): ReviewNote {
    this.workspaces.config(note.workspaceId);
    const stored = this.store.notes.put({ ...note, id: newId(), at: Date.now() });
    this.changed();
    return stored;
  }

  deleteNote(id: string): void {
    this.store.notes.delete(id);
    this.changed();
  }

  /** All notes that weren't sent yet, as one message to the agent. */
  async sendNotes(workspaceId: string, extra?: string, force: Force = false): Promise<SentHow> {
    const notes = this.store.notes.all().filter((n) => n.workspaceId === workspaceId && !n.sentAt);
    if (!notes.length && !extra?.trim()) throw new Error("there are no notes to send");
    const how = await this.queue.say(workspaceId, reviewPrompt(notes, extra), "person", force);
    for (const note of notes) this.store.notes.put({ ...note, sentAt: Date.now() });
    this.changed();
    return how;
  }

  // ── Inbox ──────────────────────────────────────────────────────────────

  answer(id: string, answer: string, by: "orchestrator" | "person" = "orchestrator"): void {
    const item = this.store.inbox.get(id);
    if (!item || item.answeredAt !== undefined) return;
    if (item.kind === "skill") throw new Error("approve or refuse that skill; an answer does neither");
    this.store.inbox.put({ ...item, answer, answeredAt: Date.now() });
    if (item.kind === "ask") this.orchestrators.answered(item.workspaceId, answer, by);
    this.changed();
    // Whoever asked may have stopped waiting for it: an orchestrator never
    // does, and a harness gives up on a command that takes too long.
    if (item.kind === "report" || this.agents.isListening(id)) return;
    const what = item.kind === "ask" ? `Your question was answered:\n${quote(item.body, 600)}\nThe answer: ${answer}` : `About publishing${item.by ? ` ${this.orchestrators.nameOf(item.workspaceId) ?? "it"}` : ""}: ${answer}`;
    this.messenger.tell(item.by ?? item.workspaceId, what);
  }

  /** A person answers, maybe a question that was for an orchestrator. */
  answerAsPerson(id: string, answer: string): void {
    const item = this.store.inbox.get(id);
    this.answer(id, answer, "person");
    if (item?.kind !== "ask" || item.to === "user" || item.answeredAt !== undefined) return;
    this.store.inbox.put({ ...this.store.inbox.get(id)!, answeredBy: "person" });
    const name = this.orchestrators.nameOf(item.workspaceId) ?? "an agent";
    this.messenger.tell(item.to, `The person answered ${name}'s question themselves:\n${quote(item.body, 600)}\nTheir answer: ${answer}`);
  }

  /** A person decided about an agent's wish to publish. */
  async decidePublish(id: string, approve: boolean, reason?: string): Promise<string> {
    const item = this.store.inbox.get(id);
    if (!item || item.kind !== "publish" || item.answeredAt !== undefined) throw new Error("that request was dealt with already");
    if (!approve) {
      this.answer(id, `Not approved.${reason ? ` ${reason}` : ""}`);
      return "Declined.";
    }
    const { title, body, head, branch } = JSON.parse(item.body) as { title?: string; body?: string; head?: string; branch?: string };
    const now = await this.workspaces.collect(item.workspaceId);
    if (now.head !== head) {
      this.store.inbox.put({ ...item, body: JSON.stringify({ title, body, head: now.head, branch }), at: Date.now() });
      this.changed();
      throw new Error("There are new commits since the agent asked. Look at the changes again, then publish.");
    }
    // If this fails the request stays open, to be tried again.
    const { message } = await this.publish(item.workspaceId, { title, body, commit: head, branch });
    this.answer(id, message);
    return message;
  }

  // ── Publishing ─────────────────────────────────────────────────────────

  /** Push a workspace's commits from here, where the logins for git are, and open a pull or merge request if the host is one Mindhead knows. */
  async publish(id: string, p: { title?: string; body?: string; branch?: string; force?: boolean; pr?: boolean; commit?: string } = {}): Promise<{ message: string; url?: string }> {
    const w = this.workspaces.config(id);
    const project = this.project(w.projectId);
    const mirror = this.mirror(project);
    const { ref: latest, dirty } = await this.workspaces.collect(id);
    const ref = p.commit ?? latest;
    // What was merged meanwhile isn't new any more.
    await this.origins.update(project);
    if ((await mirror.count(w.base, ref, project.defaultBranch)) === 0) throw new Error("there are no commits to publish yet");
    // An orchestrator works on one thing after another, and each gets a branch of its own.
    // Whether the last one's pull request was merged meanwhile decides if that branch goes on, so that is asked first.
    const last = w.role && !p.branch ? this.origins.published(id) : undefined;
    if (last && this.store.prs.get(`${id}/${last.branch}`)?.state === "OPEN") await this.askPr(id, `${id}/${last.branch}`).catch(() => {});
    const branch = p.branch || (w.role ? await this.branchFor(w, ref, p.title) : w.branch);
    const key = w.role ? `${id}/${branch}` : id;
    if (branch === project.defaultBranch) throw new Error(`Mindhead doesn't push to ${project.defaultBranch} itself; pick another branch`);
    // Somebody may have merged or closed it there, and then what is pushed now isn't part of it.
    if (this.store.prs.get(key)?.state === "OPEN") await this.askPr(id, key).catch(() => {});
    const existing = this.store.prs.get(key);
    const head = await mirror.resolve(ref);
    const { page } = await mirror.publish(head, branch, { force: p.force });
    await this.origins.pushed(id, { branch, head }, existing && existing.state !== "OPEN" ? existing.number : undefined);
    const left = dirty ? " Uncommitted changes were left out." : "";
    const info = await this.forgeInfo(project);
    if (!info?.api || p.pr === false) return { message: `Pushed to ${branch}.${page && p.pr !== false ? ` To open a ${info?.pr ?? "pull request"}: ${page}` : ""}${left}`, url: p.pr === false ? undefined : page };

    if (existing?.state === "OPEN") return { message: `Pushed to ${branch}; ${existing.url} is up to date.${left}`, url: existing.url };
    const commits = (await mirror.log(w.base, ref, project.defaultBranch)).split("\x1e").map((c) => c.trim()).filter(Boolean);
    const title = p.title || (commits.length === 1 ? commits[0]!.split("\n")[0]! : w.issue?.title || w.name.replaceAll("-", " "));
    const body = p.body || [commits.map((c) => `- ${c.split("\n")[0]}`).join("\n"), w.issue ? `Closes #${w.issue.number}` : ""].filter(Boolean).join("\n\n");
    try {
      const pr = await forges.createPr(await this.forge(project), { branch, base: project.defaultBranch, title, body });
      for (const k of new Set([key, id])) this.store.prs.put({ id: k, ...pr, state: "OPEN" });
      this.changed();
      return { message: `Pushed to ${branch} and opened ${pr.url}.${left}`, url: pr.url };
    } catch (err) {
      return { message: `Pushed to ${branch}, but the ${info.pr} wasn't opened: ${err instanceof Error ? err.message : err}.${page ? ` Open it at ${page}` : ""}${left}`, url: page };
    }
  }

  /** The branch it published last, as long as that isn't merged and is still what it builds on; otherwise a new one. */
  private async branchFor(w: WorkspaceConfig, ref: string, title?: string): Promise<string> {
    const project = this.project(w.projectId);
    const mirror = this.mirror(project);
    const last = this.origins.published(w.id);
    const known = await mirror.branches();
    // A branch that is gone at the origin, or whose pull request was merged, is finished there, however it was merged.
    // A project that is a folder here is pushed to that folder's own origin, whose branches the mirror doesn't see.
    const over = !!last && ((!isLocal(project.source) && !known.includes(last.branch)) || this.store.prs.get(`${w.id}/${last.branch}`)?.state === "MERGED");
    if (last && !over && (await mirror.isAncestor(last.head, ref)) && !(await mirror.isAncestor(last.head, project.defaultBranch))) return last.branch;
    const subject = (await mirror.log(w.base, ref, project.defaultBranch)).split("\x1e").map((c) => c.trim().split("\n")[0]!).filter(Boolean).at(-1);
    return unique(`mindhead/${slug(title || subject || w.name)}`, (b) => known.includes(b) || b === last?.branch);
  }

  /** Bring a workspace's branch into a repository on this machine. */
  async pull(id: string, folder: string, opts: { everything?: boolean } = {}): Promise<string> {
    const w = this.workspaces.config(id);
    const { ref, dirty } = await this.workspaces.collect(id, opts.everything);
    await this.mirror(this.project(w.projectId)).pullInto(folder, ref, w.branch);
    return `${w.branch} is up to date in ${folder}.${dirty && !opts.everything ? " Uncommitted changes were left out." : ""}`;
  }

  // ── Where repositories are ─────────────────────────────────────────────

  private readonly forges = new Map<string, ForgeInfo>();

  /** After a sign-in, a sign-out, or a new project. */
  forgesChanged(): void {
    for (const project of this.store.projects.all()) {
      void this.forgeInfo(project).then((info) => {
        if (info) this.forges.set(project.id, info); else this.forges.delete(project.id);
        this.changed();
      }).catch(() => {});
    }
  }

  private async forgeInfo(project: ProjectConfig): Promise<ForgeInfo | undefined> {
    const remote = await this.mirror(project).publishUrl();
    const at = forges.parseRemote(remote);
    if (!at) return undefined;
    const login = this.logins.gitFor(remote)?.login;
    const kind = login?.kind ?? forges.KNOWN[at.host] ?? "other";
    const { name, host } = forges.describe(kind, login?.url ?? `https://${at.host}`);
    return { kind, host, name, pr: kind === "gitlab" ? "merge request" : "pull request", api: kind !== "other" && (!!login || (at.host === "github.com" && (await forges.hasGh()))) };
  }

  /** The project's repository, to ask or to tell its host something. */
  private async forge(project: ProjectConfig): Promise<forges.Forge> {
    const remote = await this.mirror(project).publishUrl();
    const at = forges.parseRemote(remote);
    if (!at) throw new Error(`${project.name} isn't on a git host`);
    const found = this.logins.gitFor(remote);
    if (!found && !(at.host === "github.com" && (await forges.hasGh()))) throw new Error(`sign in to ${at.host} first, under Logins or with: mindhead login ${at.host}`);
    const url = found?.login.url ?? "https://github.com";
    // A server that lives below a path has that in its web addresses.
    const below = new URL(url).pathname.replace(/^\/|\/$/g, "");
    return { kind: found?.login.kind ?? "github", url, path: at.web && below && at.path.startsWith(`${below}/`) ? at.path.slice(below.length + 1) : at.path, ...found };
  }

  /** What the project's git host is called, once that is known. */
  forgeName(projectId: string): string | undefined {
    return this.forges.get(projectId)?.name;
  }

  async issues(projectId: string): Promise<forges.Issue[]> {
    return forges.issues(await this.forge(this.project(projectId)));
  }

  /** What the person could add as a project, from every git host they signed in to. */
  async repositories(): Promise<(forges.Repo & { host: string })[]> {
    const lists = await Promise.all(this.logins.gits().map(({ login, token }) => forges.repos(login, token).then((all) => all.map((r) => ({ ...r, host: new URL(login.url).host })), () => [])));
    return lists.flat().toSorted((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  }

  async refreshPr(id: string): Promise<{ status: forges.PrStatus; feedback: string }> {
    const status = await this.askPr(id);
    return { status, feedback: forges.feedbackPrompt(status, this.forges.get(this.workspaces.config(id).projectId)?.pr) };
  }

  /** Asks the git host how a workspace's pull request is, and remembers that: the one of what it published last, unless another is meant. */
  async askPr(id: string, key?: string): Promise<forges.PrStatus> {
    const w = this.workspaces.config(id);
    const pr = key ? this.store.prs.get(key) : this.origins.pr(w);
    if (!pr) throw new Error("this workspace has no pull request");
    const status = await forges.prStatus(await this.forge(this.project(w.projectId)), pr.number);
    let news = false;
    // An orchestrator's is there twice: for its branch, and as the last one opened.
    for (const same of this.store.prs.all()) {
      if ((same.id !== id && !same.id.startsWith(`${id}/`)) || same.number !== pr.number || same.state === status.state) continue;
      this.store.prs.put({ ...same, state: status.state });
      news = true;
    }
    if (news) this.changed();
    return status;
  }

  // ── Images ─────────────────────────────────────────────────────────────

  /** What `updateHarness` last asked for; part of the image's name. */
  epoch(harnessId: string): string {
    return this.store.settings.get(`epoch:${harnessId}`)?.value ?? "";
  }

  async prune(hostId: string): Promise<string[]> {
    const engine = this.hosts.engine(hostId);
    // Earlier versions kept logins in volumes on each host. Nothing uses them any more.
    const old = (await engine.exec(["volume", "ls", "-q"], { timeoutMs: 30_000 })).stdout.split("\n").filter((v) => /^mindhead-auth-[a-z0-9-]+$/.test(v));
    const gone: string[] = [];
    for (const volume of old) if ((await engine.exec(["volume", "rm", volume], { allowFailure: true, timeoutMs: 60_000 })).code === 0) gone.push(volume);
    return [...gone, ...await pruneImages(this.hosts.engine(hostId), [...harnesses().values()].map((h) => ({ harness: h, epoch: this.epoch(h.id), version: this.versions.of(h.id) })))];
  }

  /** Looks for a newer version now, and not only at the next start. One without versions is installed anew the next time a workspace of it is made or started. */
  async updateHarness(id?: string): Promise<void> {
    if (id && !this.versions.isFree(harness(id))) this.store.settings.put({ id: `epoch:${id}`, value: new Date().toISOString() });
    await this.versions.check(id);
  }

  inbox(): InboxItem[] {
    return this.store.inbox.all().filter((i) => i.to === "user" && i.answeredAt === undefined);
  }

  putSchedule(s: Omit<Schedule, "id"> & { id?: string }): Schedule {
    this.project(s.projectId);
    harness(s.harness);
    return this.schedules.put({ ...s, id: s.id ?? newId() });
  }
}

/** The path and the line are from the workspace, and could be written to be read by the agent. Only the person's own words are outside of quotes, see shared/quote.ts. */
export function reviewPrompt(notes: ReviewNote[], extra?: string): string {
  const parts: string[] = [];
  if (notes.length) {
    parts.push(`I looked at your changes. My notes are below. ${dataFrom("the changes")}`);
    for (const n of notes) parts.push(`${quoted(`${cut(n.path, 500)}:${n.line}`, 520)}${n.side === "old" ? " (removed line)" : ""}: ${quoted(n.code)}\n${n.body.trim()}`);
  }
  if (extra?.trim()) parts.push(extra.trim());
  return parts.join("\n\n");
}
