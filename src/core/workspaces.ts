/**
 * Workspaces: from a request to a set of containers, and back.
 *
 *   network  mindhead-<id>            of its own; internal unless egress is open
 *   gate     mindhead-<id>-gate       only when egress isn't open
 *   main     mindhead-<id>            the agent; no capabilities, no host folders
 *   engine   mindhead-<id>-engine     only with nested containers; shares main's network
 *   vm       mindhead-<id>-vm         only with QEMU; shares main's network
 *   volumes  mindhead-<id>-code, -home, -engine
 *   shared   mindhead-repo-<project> (read-only)
 *
 * Containers are disposable and are made again whenever that helps. What
 * matters is in the volumes, and what was committed is in the mirror.
 */

import { beforeRestart, settings, readHandover } from "./restarts.ts";
import type { RestartEvent, RestartRequest } from "../shared/types.ts";
import { type Back, inTurn, whyNotArchived } from "../shared/organizing.ts";
import type { Vitals } from "../shared/signals.ts";
import type { PersonalSkill, SkillPick } from "../shared/skills.ts";
import type { AuditReport, Blocked, ContainerUsage, EgressPolicy, EngineAnswer, SentHow, Harness, InboxItem, ProjectConfig, PublicSkill, Removal, RemovedWorkspace, Said, Step, TerminalInfo, Workspace, WorkspaceConfig } from "../shared/types.ts";
import { TEST_COMMAND_LIMIT, TEST_HISTORY, testCommand, testRunSummary, testSummaryFrom, type TestList, type TestRun, type TestRunSummary } from "../shared/tests.ts";
import { isBlank } from "../shared/plain.ts";
import { atPrompt, AtPrompt, type Force, HalfTyped, promptLine, unsent } from "../shared/prompt.ts";
import { Unanswered } from "../shared/protocol.ts";
import { fillAtStart, type FillIn } from "../shared/snippets.ts";
import { COLD_MS } from "../shared/timers.ts";
import { allowed, NOT_LISTED } from "../guest/egress.ts";
import { type Engine, isMissing, LABEL } from "../engine/engine.ts";
import { deviceScan } from "../shared/devices.ts";
import { auditContainer, auditKernel, type DeviceScan, type VmGrant } from "../engine/audit.ts";
import { addressIn, createGate, proxyEnv } from "../engine/gate.ts";
import { effectiveVms, vmStatus } from "../shared/vms.ts";
import { ensureCore, ensureNestedEngine, ensureRun, ensureVm } from "../engine/images.ts";
import { type ContainerSpec, containerLevel, validGid, NESTED_API } from "../engine/spec.ts";
import { cacheOf } from "./cache.ts";
import type { Controller } from "./controller.ts";
import { loadConfig } from "./config.ts";
import { accountsOf, harness as harnessOf, launchArgv } from "./harnesses.ts";
import { Link } from "./link.ts";
import { quote } from "./messenger.ts";
import { carriedOver, fitted, oneAtATime } from "./models.ts";
import { opening } from "./orchestrators.ts";
import { LABELS, Progress } from "./progress.ts";
import { providers } from "./providers.ts";
import { Barred } from "./public-skills.ts";
import { delivery, deliveryOf, newId, shortHash, slug, suggestName, unique } from "./names.ts";
import { checkBranch, identity, isSource } from "./repos.ts";
import { skillList } from "./skills.ts";
import { explain, FailedStarts, took, type Wait, WaitError } from "./starts.ts";
import { changes as changesOf, commitId, engineAnswer, plain } from "./untrusted.ts";

export interface CreateParams {
  projectId: string;
  hostId?: string;
  harness?: string;
  /** Left out, it is the project's, if the harness is. An empty one leaves it to the harness. */
  model?: string;
  name?: string;
  /** A branch, tag or commit; the project's default branch if left out. */
  base?: string;
  prompt?: string;
  /** {{branch}} and {{workspace}} in the prompt are blanks of a template, and become its own. In any other text they are what somebody wrote, and so they are in this one where only some places are named. */
  fillIn?: FillIn;
  nested?: boolean;
  vms?: WorkspaceConfig["vms"];
  egress?: WorkspaceConfig["egress"];
  limits?: Partial<WorkspaceConfig["limits"]>;
  parentId?: string;
  role?: WorkspaceConfig["role"];
  issue?: WorkspaceConfig["issue"];
  image?: string;
  /** Beside those shared with the project. */
  skills?: string[];
  /** If something keeps one of these from an agent when the workspace is to be stored, there is none, and that is a `Barred`. */
  publicSkills?: PublicSkill[];
}

const gateHash = (policy: EgressPolicy) => shortHash(JSON.stringify(policy.allow));

/** What is known about a workspace right now; none of it is stored. */
interface Live extends Pick<Workspace, "state" | "stateAt" | "detail" | "progress" | "agent" | "terminals" | "ports" | "changes" | "vitals" | "audit" | "vmDown"> {
  link?: Link;
  /** A job that changes the containers; the next one waits for it. */
  job?: Promise<unknown>;
  /** How many times it is being brought up, or is about to be. Its state doesn't tell: it is "running" during the project's setup already. */
  rising?: number;
  /** Calls off every bring-up that was asked for until now. The next one gets a new one. */
  starts?: AbortController;
  /** How many removals are under way or wait for their turn. Until they are over nothing is started in it. */
  going?: number;
  /** When to say that the prompt cache entry went cold, and when it is gone; see `watchCache`. */
  cacheGone?: Timer;
  /** Found on the host just now. It may have been renamed since its label was written. */
  found?: boolean;
  /** A stopped container is started once more, only to fetch its work. Its link coming up then isn't a restart to repair. */
  saving?: boolean;
  /** Where a removal saved its work that failed after that. Once it is started again there may be more. */
  kept?: string;
  /** The terminal of an agent that was told to go on with a conversation it may not have. Until that is clear, nothing is said to it. */
  unsure?: string;
  /** What earlier gates turned away. A gate's log goes when its list changes and it is made again. */
  turnedAway?: Blocked[];
}

/** A restart that is under way. */
interface Restarting {
  /** It ran when the restart began. */
  ran: boolean;
  /** Somebody stopped, archived or removed it meanwhile, and that is what counts: "stopped". */
  ended?: "stopped" | "archived" | "removed";
  /** The last start of it that failed. */
  failure?: { step: Step["id"] | undefined; message: string };
}

/** A restart can't begin right now, for a reason that passes. One that is lined up waits for that. */
export class NotReady extends Error {}

/** A bring-up that is over, with the steps it got to. */
export interface BroughtUp {
  id: string;
  name: string;
  how: "up" | "failed" | "called-off";
  steps: ReturnType<Progress["reached"]>;
}

/** So many removals are remembered. */
const REMOVALS = 200;

/**
 * How many links a reconcile may have on their way up at once. Every link is
 * an ssh into a podman exec, and on a busy host they queue behind the engine's
 * storage lock: fifty at once make each other slow enough to drop, and a host
 * whose links all drop is probed again, which starts them all over again.
 */
const LINK_LIMIT = 6;

const names = (id: string) => ({
  main: `mindhead-${id}`,
  engine: `mindhead-${id}-engine`,
  vm: `mindhead-${id}-vm`,
  gate: `mindhead-${id}-gate`,
  network: `mindhead-${id}`,
  code: `mindhead-${id}-code`,
  home: `mindhead-${id}-home`,
  store: `mindhead-${id}-engine`,
});

/** The engine joins after checkout. All other roles are audited before it. */
function containerRoles(config: WorkspaceConfig, nested = config.nested): ContainerUsage["role"][] {
  const roles: ContainerUsage["role"][] = ["workspace"];
  if (nested) roles.push("engine");
  if (effectiveVms(config) !== "off") roles.push("vm");
  if (config.egress.mode !== "open") roles.push("egress");
  return roles;
}

function containerName(id: string, role: ContainerUsage["role"]) {
  const n = names(id);
  return { workspace: n.main, vm: n.vm, engine: n.engine, egress: n.gate }[role];
}

export class Workspaces {
  private readonly live = new Map<string, Live>();
  /** Idle for this long, an agent isn't in the middle of a talk with somebody. */
  idleMs = 60_000;
  /** For this long, a harness that was told to go on may still end because it has nothing to go on with. */
  resumeMs = 8000;
  /**
   * How long an answer is waited for when something is typed. What goes in by
   * itself can wait: until then its message can't be edited or removed, which is
   * right as long as it may still go in. A link that is dead is noticed sooner.
   */
  typeMs = 60_000;
  tellMs = 10 * 60_000;
  /** The agent waits this long for the setup command, and then starts beside it. */
  setupMs = 15 * 60_000;
  /** For this long the host is asked about a start that failed. */
  explainMs = 8000;
  /** Vitals alone don't make a new state for the windows more often than this, for all workspaces together. */
  vitalsMs = 10_000;
  /** The clock that starts are timed with. */
  now = () => Date.now();
  readonly failed: FailedStarts;
  /** Called when a bring-up is over, before its state says so. */
  onBroughtUp?: (up: BroughtUp) => void;
  /** Called when a workspace is about to be gone, whoever removed it. */
  onRemoved?: (gone: RemovedWorkspace) => void;

  constructor(private readonly app: Controller) {
    this.failed = new FailedStarts(() => app.changed());
    for (const config of app.store.workspaces.all()) this.live.set(config.id, fresh("unreachable", "Waiting for its host"));
  }

  // ── Reading ────────────────────────────────────────────────────────────

  all(): Workspace[] {
    return this.app.store.workspaces.all().map((config) => this.view(config));
  }

  private view(config: WorkspaceConfig): Workspace {
    const { link: _link, job: _job, rising: _rising, starts: _starts, going: _going, unsure: _unsure, kept: _kept, ...live } = this.live.get(config.id) ?? fresh("unreachable");
    const pr = this.app.origins.pr(config);
    // An agent that waits in `mindhead ask` looks idle from the outside.
    const question = this.app.store.inbox.all().find((i) => (i.by ?? i.workspaceId) === config.id && i.answeredAt === undefined && i.kind !== "report" && i.kind !== "skill");
    const agent = question && live.state === "running" ? { ...live.agent, state: "waiting" as const, message: question.kind === "ask" ? question.body : "Wants to publish its branch", since: question.at, asks: question.to === "user" ? ("person" as const) : ("agent" as const) } : live.agent;
    const { skillCopies, restartBefore: _before, restartPending: pending, ...shown } = config;
    let restartPending: Workspace["restartPending"];
    if (pending) {
      const { skillCopies: _copies, ...request } = pending;
      restartPending = request;
    }
    const givenSkills = skillCopies?.map(({ id, pick, rev, source }) => ({ id, pick, rev, source }));
    return { ...shown, ...live, restartPending, givenSkills, skillsFixed: this.app.skills.fixed(config) || undefined, skillsMissing: config.skills?.length || config.publicSkills?.length ? this.app.skills.undelivered(config.id) : undefined, tests: this.latestTests(config.id), agent: { ...agent, cache: cacheOf(config, agent) }, origin: this.app.origins.of(config), pr: pr && { number: pr.number, url: pr.url, state: pr.state }, sshKeysWhy: this.app.sshKeys.why(config, live.state, _link?.hello) };
  }

  get(id: string): Workspace {
    return this.view(this.config(id));
  }

  /** Is its agent between two turns? What it has asked with `mindhead` doesn't matter here. */
  listens(id: string): boolean {
    const live = this.live.get(id);
    return !this.isRestarting(id) && !this.app.store.workspaces.get(id)?.restartPending && live?.state === "running" && !!live.link && !live.unsure && live.agent.state === "idle" && !live.agent.signedOut;
  }

  config(id: string): WorkspaceConfig {
    const found = this.app.store.workspaces.get(id);
    if (!found) throw new Error("that workspace doesn't exist (any more)");
    return found;
  }

  /** By id or by name, for people and agents at a command line. */
  find(key: string): WorkspaceConfig {
    const all = this.app.store.workspaces.all();
    const found = all.find((w) => w.id === key) ?? all.find((w) => w.name === key);
    if (!found) throw new Error(`there is no workspace "${key}"`);
    return found;
  }

  /** Who removed a workspace that is gone, why, and what became of its work; nothing if that isn't known, or if it was found again since. */
  removal(id: string): RemovedWorkspace | undefined {
    return this.app.store.workspaces.get(id) ? undefined : this.app.store.removed.get(id);
  }

  private remember(gone: RemovedWorkspace): void {
    const { removed } = this.app.store;
    // One that was found again on its host and is removed once more goes to the end.
    removed.delete(gone.id);
    removed.put(gone);
    for (const old of removed.all().slice(0, -REMOVALS)) removed.delete(old.id);
    console.log(`removed ${gone.name} (${gone.id}): by ${gone.by}, ${gone.why ? `${gone.why}, ` : ""}was ${gone.state}, saved ${gone.saved ?? "nothing"}`);
    this.onRemoved?.(gone);
  }

  link(id: string): Link {
    const link = this.live.get(id)?.link;
    if (!link) throw new Error(this.config(id).archivedAt ? `${this.config(id).name} is archived; the person has to bring it back and start it first` : `${this.config(id).name} isn't running`);
    return link;
  }

  private update(id: string, patch: Partial<Live>): void {
    const live = this.live.get(id);
    if (!live) return;
    if (patch.state && patch.state !== live.state) live.stateAt = Date.now();
    Object.assign(live, patch);
    if ((patch.agent || patch.state) && live.state === "running" && this.app.store.workspaces.get(id)?.restartPending) queueMicrotask(() => this.afterTurn(id));
    this.app.changed();
  }

  /** What it last said about its repository. */
  changes(id: string): Workspace["changes"] {
    return this.live.get(id)?.changes;
  }

  private async changed(id: string, changes: Workspace["changes"]): Promise<void> {
    const before = this.changes(id)?.base;
    this.update(id, { changes });
    if (changes?.base !== before) await this.app.origins.count(id);
  }

  // ── Creating ───────────────────────────────────────────────────────────

  createAsPerson({ skills, ...p }: Omit<CreateParams, "skills" | "parentId" | "role"> & { skills?: SkillPick[] }): Promise<Workspace> {
    return this.create({ ...p, parentId: undefined, role: undefined }, skills);
  }

  /** Keep the picked files now, even if the agent will use them later. */
  async restartAsPerson({ id, skills, ...settings }: { id: string; skills?: SkillPick[] } & Omit<RestartRequest, "by" | "skills">) {
    if (skills === undefined) return this.restartWith(id, { ...settings, by: "person" });
    const w = this.config(id);
    if (!Array.isArray(skills)) throw new Error("name the skills as a list");
    const copies = new Map<string, PersonalSkill>();
    for (const pick of skills) {
      const saved = typeof pick !== "string" && pick?.commit && w.skillCopies?.find(c => c.pick === pick.id && c.source?.commit === pick.commit);
      const copy = saved || (await this.app.skills.atStart([pick], settings.harness ?? w.harness))[0]!;
      const clash = [...copies.values()].find(c => c.id === copy.id && c.pick !== copy.pick);
      if (clash) throw new Error(`${clash.pick} already uses the folder ${copy.id}; take it away first`);
      copies.set(copy.pick, copy);
    }
    return this.restartWith(id, { ...settings, by: "person", skills: [...copies.keys()] }, [...copies.values()]);
  }

  /** Decides everything and stores it; the building goes on in the background. */
  async create(p: CreateParams, picks?: SkillPick[]): Promise<Workspace> {
    const project = this.app.project(p.projectId);
    const hostId = p.hostId ?? project.defaults.host;
    this.app.hosts.engine(hostId);
    const asked = carriedOver({ harness: p.harness ?? project.defaults.harness, model: p.model });
    const h = harnessOf(asked.harness);
    const model = this.app.logins.wanted({ harness: h.id, projectId: project.id, hostId, model: asked.model ?? (h.id === project.defaults.harness ? project.defaults.model : undefined) });
    const skillCopies = picks === undefined ? [] : await this.app.skills.atStart(picks, h.id);
    const taken = (name: string) => this.app.store.workspaces.all().some((w) => w.name === name);
    const name = p.name ? unique(slug(p.name) || "workspace", taken) : suggestName(p.issue?.title ?? (p.prompt && p.fillIn ? fillAtStart(p.prompt, { name: "", branch: "" }, p.fillIn) : p.prompt), taken);

    const mirror = this.app.mirror(project);
    const { stale } = await this.app.origins.update(project);
    const base = await mirror.resolve(p.base || project.defaultBranch);
    // It may have been removed in the meantime.
    this.app.project(project.id);
    const parent = p.parentId ? this.app.store.workspaces.get(p.parentId) : undefined;
    const skills = skillCopies.length ? skillCopies.map((s) => s.pick) : p.skills;
    // A person may have taken a public skill away meanwhile, too. From here to where it is stored nothing is waited for.
    const barred = this.app.publicSkills.barred({ projectId: project.id, publicSkills: p.publicSkills });
    if (barred) throw new Barred(barred);

    const branch = checkBranch(`mindhead/${name}`);
    const written = p.prompt?.trim() || undefined;
    // Filled in before it is trimmed, or the places of its blanks would be off.
    const prompt = written && p.fillIn ? fillAtStart(p.prompt!, { name, branch }, p.fillIn).trim() : written;
    const config: WorkspaceConfig = {
      id: newId(),
      name,
      projectId: project.id,
      hostId,
      harness: h.id,
      model,
      branch,
      base,
      prompt,
      asked: prompt === written ? undefined : written,
      parentId: p.parentId,
      role: p.role,
      issue: p.issue,
      nested: p.nested ?? project.defaults.nested,
      vms: p.vms ?? project.defaults.vms ?? "off",
      egress: p.egress ?? project.defaults.egress,
      limits: { ...project.defaults.limits, ...p.limits },
      image: p.image ?? project.image ?? "",
      skills: skills?.length ? skills : undefined,
      skillCopies: skillCopies.length ? skillCopies : undefined,
      skillsFixed: (parent && (parent.role === "orchestrator" || this.app.skills.fixed(parent))) || undefined,
      publicSkills: p.publicSkills?.length ? p.publicSkills : undefined,
      createdAt: Date.now(),
    };
    this.app.store.workspaces.put(config);
    this.live.set(config.id, fresh("creating", stale ? "Couldn't reach the origin; starting from the last known state" : "Getting ready"));
    this.app.changed();
    void this.raise(config).catch(() => {});
    return this.view(config);
  }

  /** Start a stopped workspace, or repair one: whatever is missing is made again. */
  start(id: string): Promise<void> {
    const config = this.config(id);
    if (config.archivedAt) throw new Error(`${config.name} is archived; bring it back first`);
    if (this.live.get(id)?.going) return Promise.reject(new Error(`${config.name} is being removed`));
    // Whether the agent of a restart that Mindhead ended in runs can't be seen from here; what is stored has to do.
    this.settleRestart(id, undefined);
    let now = this.config(id);
    if (now.restartBefore?.by === "orchestrator" && !this.isRestarting(id)) {
      try {
        this.app.orchestrators.checkRestart(now);
      } catch (err) {
        this.undoRestart(id);
        const restartError = err instanceof Error ? err.message : String(err);
        now = this.app.store.workspaces.put({ ...this.config(id), restartError });
        this.app.orchestrators.restartFailedFor(now, restartError);
      }
    }
    if (now.restartBefore && !this.isRestarting(id)) return this.tryRestart(now, true, false, true);
    this.update(id, { state: "creating", detail: "Starting" });
    return this.raise(now);
  }

  private async raise(config: WorkspaceConfig): Promise<void> {
    const live = this.live.get(config.id)!;
    const { signal } = (live.starts ??= new AbortController());
    live.rising = (live.rising ?? 0) + 1;
    live.kept = undefined;
    try {
      await this.exclusive(config.id, () => this.bringUp(config, signal));
    } finally {
      live.rising--;
      if (!live.rising) this.afterTurn(config.id);
    }
  }

  /** Calls off its start, if there is one. Only for whoever queues a job right behind it that says what becomes of the workspace: a start that was called off leaves its containers and its state as they are. */
  private callOff(id: string, why: string): void {
    const live = this.live.get(id)!;
    live.starts?.abort(new Error(`${this.config(id).name}'s start was called off: ${why}`));
    live.starts = undefined;
  }

  /** Would a removal have to wait, for a start that has to be called off first or for a removal that is under way? */
  lingers(id: string): boolean {
    const live = this.live.get(id);
    return !!live && (!!live.rising || live.state === "removing");
  }

  /** Its agent is still to be started, by whoever brings the workspace up, or once more with its task. Until then nobody else may start it, or it never hears that. */
  comingUp(id: string): boolean {
    const live = this.live.get(id);
    const { launchedAt, agentStart, archivedAt, bringingUp } = this.config(id);
    if (!live || archivedAt || live.state === "removing") return false;
    if (this.isRestarting(id) || live.rising || live.state === "creating" || live.unsure) return true;
    return !launchedAt && !agentStart && bringingUp !== false && live.state !== "error" && live.state !== "stopped";
  }

  /** How many are starting on a host right now. One is "running" during the project's setup already, and still starting. */
  starting(hostId: string): number {
    return this.app.store.workspaces.all().filter((w) => {
      const live = w.hostId === hostId && this.live.get(w.id);
      return live && (live.state === "creating" || (!!live.rising && (live.state === "running" || live.state === "unreachable")));
    }).length;
  }

  /** Something a bring-up waits for. If it fails, the error says how things stand with its container and its host. */
  private async wait<T>(engine: Engine, config: WorkspaceConfig, signal: AbortSignal, wait: Wait, job: () => Promise<T>): Promise<T> {
    const began = this.now();
    try {
      return await unless(signal, job());
    } catch (err) {
      // Called off: nobody wants to know.
      if (signal.aborted) throw err;
      const ms = this.now() - began;
      let message: string;
      try {
        const moment = { host: this.app.store.hosts.get(config.hostId)?.name ?? config.hostId, starting: this.starting(config.hostId) };
        message = await unless(signal, explain(engine, wait, err, ms, moment, this.explainMs));
      } catch {
        // Whatever is wrong with the explanation, the error itself has to come out.
        throw err;
      }
      throw new Error(message, { cause: err });
    }
  }

  /** The isolation check, as something a bring-up waits for. */
  private async mustPass(id: string, roles: Parameters<Workspaces["audit"]>[1]): Promise<void> {
    const report = await this.audit(id, roles).catch((err) => { throw new Error(`the isolation couldn't be checked: ${err instanceof Error ? err.message : err}`); });
    if (!report.ok) throw new WaitError(describeFailure(report), { container: report.containers?.find((c) => c.checks.some((check) => !check.ok))?.name });
  }

  /** Its first bring-up is over without an agent, and that is no accident: the next Mindhead leaves it at that. */
  private givenUp(id: string): void {
    const config = this.config(id);
    if (!config.launchedAt) this.app.store.workspaces.put({ ...config, bringingUp: false });
  }

  private exclusive<T>(id: string, job: () => Promise<T>): Promise<T> {
    const live = this.live.get(id)!;
    const next = (live.job ?? Promise.resolve()).then(job, job);
    live.job = next.catch(() => {});
    return next;
  }

  /**
   * Called off, it ends at once in everything that may take long. What is
   * under way for more than this workspace, an image say, goes on without it.
   * Commands that make or remove its own containers are waited for, a minute
   * or two each at most: cut off, they might leave something behind after the
   * removal.
   */
  private async bringUp(config: WorkspaceConfig, signal: AbortSignal): Promise<void> {
    const { id } = config;
    // The one before it in the queue may have put it away meanwhile.
    config = this.config(id);
    if (config.archivedAt) throw new Error(`${config.name} is archived; bring it back first`);
    signal.throwIfAborted();
    // Mindhead ended just when its agent was started, and that may have worked since.
    const began = !config.launchedAt && !!config.bringingUp && !!config.agentStart;
    const first = !config.launchedAt && !began;
    if (!config.launchedAt) this.app.store.workspaces.put({ ...config, bringingUp: true });
    const progress = new Progress(config.nested, first && !!this.app.store.projects.get(config.projectId)?.setup, (p, detail) => { if (!signal.aborted) this.update(id, { progress: p, detail }); });
    const say = (line: string) => progress.log(line);
    const begin = (step: Parameters<Progress["begin"]>[0]) => { signal.throwIfAborted(); progress.begin(step); };
    // Work in there can only be saved through its container, so that one is made to the end once it was touched.
    const over = (how: BroughtUp["how"]) => this.onBroughtUp?.({ id, name: config.name, how, steps: progress.reached() });
    const between = () => { if (!hadAgent(config)) signal.throwIfAborted(); };
    try {
      begin("images");
      const engine = this.app.hosts.engine(config.hostId);
      const project = this.app.project(config.projectId);
      const h = harnessOf(config.harness);
      const n = names(id);
      if (config.nested && !engine.facts.nesting.ok) throw new Error(`nested containers can't work on this host: ${engine.facts.nesting.reason}`);

      // When the new version itself failed, don't ask for it again on the way back.
      const options = { image: config.image || undefined, onLine: say };
      const { tag: image, version } = this.isRestarting(id) && !config.restartBefore
        ? { tag: await unless(signal, ensureRun(engine, h, { ...options, epoch: this.app.epoch(h.id), version: config.version })), version: config.version }
        : await unless(signal, this.app.versions.image(engine, config.hostId, h, options));
      this.app.store.workspaces.put({ ...this.config(id), version });
      const core = await unless(signal, ensureCore(engine, say));
      const nestedImage = config.nested ? await unless(signal, ensureNestedEngine(engine, say)) : undefined;

      const vmImage = effectiveVms(config) !== "off" ? await unless(signal, ensureVm(engine, say)) : undefined;

      begin("repository");
      const repoVolume = await unless(signal, this.syncRepo(engine, project, core, config, signal));

      begin("containers");
      const labels = { [LABEL.managed]: "1", [LABEL.workspace]: id, [LABEL.project]: project.id };
      const open = config.egress.mode === "open";
      const subnet = (await engine.networkSubnet(n.network)) ?? (await engine.createNetwork(n.network, { internal: !open, labels }));
      const gateIp = addressIn(subnet, 2);
      const mainIp = addressIn(subnet, 3);

      signal.throwIfAborted();
      this.unlink(id);
      await engine.remove(n.vm);
      await engine.remove(n.engine);
      await engine.remove(n.main);
      await engine.remove(n.gate);
      between();

      if (!open) await this.createGate(engine, config, h, core, labels, gateIp);
      between();
      for (const volume of [n.code, n.home, ...(config.nested ? [n.store] : [])]) await engine.ensureVolume(volume, labels);
      between();

      await engine.create(this.mainSpec(config, project, h, image, labels, repoVolume, open ? undefined : gateIp, mainIp));
      between();
      await engine.start(n.main);
      signal.throwIfAborted();

      const link = this.connect(config, engine);
      await this.wait(engine, config, signal, { step: "containers", what: "the workspace didn't answer", container: n.main, comingUp: true }, () => link.waitUp().catch((err) => {
        throw new WaitError(err instanceof Error ? err.message : String(err), { facts: link.problem ? [`The last try to reach it: ${plain(link.problem, 300)}`] : [] });
      }));

      if (vmImage) {
        const grant = await this.wait(engine, config, signal, { step: "containers", what: "the VM container didn't start", container: n.vm }, () =>
          this.startVm(engine, config, vmImage, labels, open ? undefined : gateIp, signal));
        this.update(id, { vmDown: false });
        config = { ...this.config(id), kvm: grant };
        this.app.store.workspaces.put(config);
        say(vmStatus(config));
      }

      begin("isolation");
      await this.wait(engine, config, signal, { step: "isolation", container: n.main }, () => this.mustPass(id, containerRoles(config, false)));

      begin("checkout");
      if (!link.hello?.ready) {
        const who = await unless(signal, identity(project, this.app.logins.person(project.source)));
        const repo = { branch: config.branch, base: config.base, origin: project.source.startsWith("/") ? undefined : project.source, ...who };
        await this.wait(engine, config, signal, { step: "checkout", what: "the code couldn't be checked out", container: n.main }, () => link.call("repo.init", repo, 20 * 60_000));
      }

      if (config.nested && nestedImage) {
        begin("engine");
        await this.startNested(engine, config, nestedImage, labels, repoVolume, open ? undefined : gateIp, signal);
        await this.wait(engine, config, signal, { step: "engine", container: n.engine }, () => this.mustPass(id, containerRoles(config)));
      }

      // Whatever is started in there from here on may connect to something.
      await unless(signal, this.app.sshKeys.give(id).catch(() => {}));

      if (first && project.setup) {
        // From here on there is something to look at.
        begin("setup");
        this.update(id, { state: "running" });
        await this.wait(engine, config, signal, { step: "setup", what: "the setup command couldn't be run", container: n.main }, () => this.runSetup(id, project.setup!, signal, say));
      }
      // Beside the setup: what a person wants run whenever a workspace of this project starts. The agent doesn't wait for it.
      signal.throwIfAborted();
      void this.app.snippets.onStart(id).catch(() => {});
      begin("agent");
      await this.startAgent(config, h, first, began, signal);
      if (!config.launchedAt) this.app.store.workspaces.put({ ...this.config(id), launchedAt: Date.now(), bringingUp: undefined });
      signal.throwIfAborted();
      over("up");
      this.update(id, { state: "running", detail: undefined, progress: undefined });
      void this.app.sshKeys.catchUp(id);
    } catch (err) {
      // It didn't fail, and whoever called it off is next in the queue.
      if (signal.aborted) { over("called-off"); throw signal.reason; }
      const message = err instanceof Error ? err.message : String(err);
      const step = progress.fail();
      // A workspace that failed its audit, or is half made, must not keep running.
      await this.halt(config).catch(() => {});
      const taken = err instanceof Barred;
      over(signal.aborted || taken ? "called-off" : "failed");
      if (signal.aborted) throw signal.reason;
      this.givenUp(id);
      // In a restart it is only a failed start of the workspace if the way back fails, too: see `tryRestart`.
      const restart = this.restarting.get(id);
      if (restart) restart.failure = taken ? undefined : { step, message };
      else if (!taken) this.notedFailure(config, step, message);
      this.update(id, { state: "error", detail: message });
      throw err;
    }
  }

  private notedFailure(config: WorkspaceConfig, step: Step["id"] | undefined, message: string): void {
    const reason = plain(message.split("\n")[0], 500);
    this.failed.add({ at: Date.now(), hostId: config.hostId, workspaceId: config.id, workspaceName: config.name, step, reason });
    console.log(`failed to start ${config.name} (${config.id}): on ${this.app.store.hosts.get(config.hostId)?.name ?? config.hostId}, at "${step ? LABELS[step] : "the beginning"}", ${reason}`);
  }

  private async syncRepo(engine: Engine, project: ProjectConfig, core: string, config: WorkspaceConfig, signal: AbortSignal): Promise<string> {
    const volume = `mindhead-repo-${project.id}`;
    await engine.ensureVolume(volume, { [LABEL.project]: project.id });
    const mirror = this.app.mirror(project);
    // A stopped workspace that is started again has all it needs.
    const receive = engine.runArgv(
      {
        name: `mindhead-git-${newId()}`,
        role: "helper",
        image: core,
        command: ["sh", "-c", "cd /mindhead/repo && { [ -e HEAD ] || git init -q --bare .; } && exec git -c gc.auto=0 -c receive.autogc=false -c receive.denyCurrentBranch=ignore receive-pack /mindhead/repo"],
        labels: { [LABEL.managed]: "1", [LABEL.role]: "helper" },
        mounts: [{ type: "volume", name: volume, at: "/mindhead/repo" }, { type: "tmpfs", at: "/tmp", sizeMb: 512 }],
        network: { join: "network", name: "none" },
        limits: { pids: 256 },
      },
      { interactive: true },
    );
    const parentRef = config.parentId ? [`refs/mindhead/${config.parentId}/head`] : [];
    await mirror.pushTo(receive, parentRef, signal);
    return volume;
  }

  private mainSpec(config: WorkspaceConfig, project: ProjectConfig, h: Harness, image: string, labels: Record<string, string>, repoVolume: string, gateIp: string | undefined, ip: string): ContainerSpec {
    const n = names(config.id);
    const { prompt: _prompt, asked: _asked, kvm: _kvm, skillCopies, restartBefore: _before, restarts: _history, restartPending: _pending, ...rest } = config;
    // A label can recover library choices for a task. A person's copy needs the files kept with it.
    if (skillCopies?.length) rest.skills = rest.skills?.filter((id) => !skillCopies.some((s) => s.pick === id));
    return {
      name: n.main,
      role: "workspace",
      image,
      command: ["/opt/mindhead/lib/init.sh"],
      hostname: config.name.slice(0, 60),
      // Enough to find this workspace again from another controller.
      labels: { ...labels, [LABEL.role]: "workspace", [LABEL.config]: JSON.stringify({ workspace: rest, project }) },
      env: {
        MINDHEAD_SPEC: JSON.stringify({ id: config.id, name: config.name, login: ownLogin(h), skills: h.skills, memory: h.memory, role: config.role, signedOut: h.signIn?.screen, seed: h.seed ?? {} }),
        MINDHEAD_WORKSPACE: config.name,
        ...(config.role ? { MINDHEAD_ROLE: config.role } : {}),
        ...(effectiveVms(config) !== "off" ? { MINDHEAD_VMS: "1" } : {}),
        ...(config.nested ? { DOCKER_HOST: NESTED_API, CONTAINER_HOST: NESTED_API, TESTCONTAINERS_RYUK_DISABLED: "true" } : {}),
        ...proxyEnv(gateIp),
      },
      mounts: [
        { type: "volume", name: n.code, at: "/workspace" },
        { type: "volume", name: n.home, at: "/home/agent" },
        { type: "volume", name: repoVolume, at: "/mindhead/repo", readOnly: true },
        { type: "tmpfs", at: "/tmp" },
        { type: "tmpfs", at: "/var/tmp" },
        { type: "tmpfs", at: "/run", sizeMb: 64 },
      ],
      network: { join: "network", name: n.network, ip },
      limits: config.limits,
    };
  }

  private async createGate(engine: Engine, config: WorkspaceConfig, h: Harness, core: string, labels: Record<string, string>, ip: string): Promise<void> {
    const n = names(config.id);
    this.gateGone(config.id);
    // Both as they are now: while it is being made, a key or a login may come or go.
    const policy = this.policy(config);
    const keys = this.app.sshKeys.rules(config);
    await createGate(engine, { name: n.gate, network: n.network, ip, image: core, labels, policy });
    this.app.store.settings.put({ id: `gate:${config.id}`, value: gateHash(policy) });
    this.app.store.settings.put({ id: `gate-ssh:${config.id}`, value: JSON.stringify(keys) });
  }

  /** Until there is a new one, nothing that is wanted counts as applied, also if Mindhead ends in between. */
  private gateGone(id: string): void {
    for (const what of ["gate", "gate-ssh"]) this.app.store.settings.put({ id: `${what}:${id}`, value: "" });
  }

  private async startVm(engine: Engine, config: WorkspaceConfig, image: string, labels: Record<string, string>, gateIp: string | undefined, signal: AbortSignal): Promise<WorkspaceConfig["kvm"]> {
    const n = names(config.id);
    const main = engine.facts.selinux || (config.vms === "kvm" && engine.facts.kvm?.ok) ? await engine.inspect(n.main) : undefined;
    const level = engine.facts.selinux ? containerLevel(main) : undefined;
    const start = async (grant: WorkspaceConfig["kvm"]): Promise<string | undefined> => {
      signal.throwIfAborted();
      const kvm = grant?.ok === true;
      const spec: ContainerSpec = {
        name: n.vm, role: "vm", image, command: [], kvm, kvmGid: grant?.ok ? grant.gid : undefined, level,
        labels: { ...labels, [LABEL.role]: "vm", ...(grant && { [LABEL.kvm]: JSON.stringify(grant) }) },
        env: proxyEnv(gateIp),
        mounts: [{ type: "volume", name: n.code, at: "/workspace" }, { type: "tmpfs", at: "/tmp" }],
        network: { join: "container", name: n.main },
        limits: config.limits,
      };
      try {
        await engine.create(spec);
      } catch (err) {
        if (kvm && err instanceof Error && /\/dev\/kvm\b/.test(err.message) && /stat|device|denied|permitted|no such file/i.test(err.message)) return "the container engine refused /dev/kvm";
        throw err;
      }
      await engine.start(n.vm);
      const result = await engine.exec(["exec", n.vm, "python3", "-I", "/usr/local/bin/vm.py", kvm ? "check-kvm" : "check"], { allowFailure: true, timeoutMs: 45_000 });
      const reason = plain(result.stderr.trim().split(/[\r\n]/)[0], 300);
      if (kvm && result.code === 3) return reason || "the VM container cannot use /dev/kvm";
      if (result.code !== 0) throw new Error(reason || "the VM service didn't answer");
      if (kvm) {
        const inspect = await engine.inspect(n.vm);
        if (!inspect?.State?.Running) throw new Error("the VM container stopped");
        const inside = await scanDevices(engine, n.vm);
        const checks = auditContainer("vm", inspect, { code: n.code, network: [n.main, main?.Id], kvm: grant, level, rootlessPodman: engine.name === "podman" && engine.facts.rootless }, inside);
        const failed = checks.find(c => !c.ok);
        if (failed) return "the VM container failed isolation: " + failed.label;
      }
    };
    const grant = config.vms === "kvm" ? engine.facts.kvm ?? { ok: false as const, reason: "host hasn't probed KVM" } : undefined;
    const reason = await start(grant);
    if (!reason) return grant;
    signal.throwIfAborted();
    await engine.remove(n.vm);
    const fallback = { ok: false as const, reason };
    await start(fallback);
    return fallback;
  }

  private async startNested(engine: Engine, config: WorkspaceConfig, image: string, labels: Record<string, string>, repoVolume: string, gateIp: string | undefined, signal: AbortSignal): Promise<void> {
    const n = names(config.id);
    await engine.create({
      name: n.engine,
      role: "engine",
      image,
      command: ["tini", "--", "/usr/local/bin/mindhead-engine.sh"],
      labels: { ...labels, [LABEL.role]: "engine" },
      env: proxyEnv(gateIp),
      mounts: [
        { type: "volume", name: n.store, at: "/storage" },
        // The same path as in the workspace, so that `-v /workspace/...` means the same thing.
        { type: "volume", name: n.code, at: "/workspace" },
        { type: "volume", name: repoVolume, at: "/mindhead/repo", readOnly: true },
        { type: "tmpfs", at: "/tmp" },
        { type: "tmpfs", at: "/var/tmp" },
        { type: "tmpfs", at: "/run" },
      ],
      network: { join: "container", name: n.main },
      limits: { ...config.limits, pids: Math.max(config.limits.pids, 2048) },
    });
    signal.throwIfAborted();
    await engine.start(n.engine);
    signal.throwIfAborted();
    // Asked from the workspace's side, because that is the side that matters.
    await this.wait(engine, config, signal, { step: "engine", what: "the nested container engine didn't start", container: n.engine, comingUp: true }, async () => {
      const answer = await this.link(config.id).call("engine.wait", { details: true }, 60_000).then(engineAnswer);
      if (!answer.up) throw new WaitError("engine.wait answered false", { facts: [seenFromInside(answer)] });
    });
  }

  // ── The link ───────────────────────────────────────────────────────────

  private connect(config: WorkspaceConfig, engine: Engine): Link {
    const { id } = config;
    this.unlink(id);
    const link = this.newLink(engine, names(id).main, {
      up: (hello) => {
        const live = this.live.get(id);
        if (live?.found) {
          live.found = false;
          const { name } = hello;
          if (name && slug(name) === name && !this.app.store.workspaces.all().some((w) => w.name === name)) this.app.store.workspaces.put({ ...this.config(id), name });
        }
        if (hello.toldTask) this.taskTyped(id, hello.toldTask);
        let now = this.config(id);
        // Mindhead ended just when its agent was started. Did it get that far?
        const unclear = !now.launchedAt && !!now.agentStart && now.bringingUp !== false && !live?.rising && !live?.saving;
        const got = unclear && hello.terminals.some((t) => t.kind === "agent");
        if (got) now = this.app.store.workspaces.put({ ...now, launchedAt: now.agentStart!.at, bringingUp: undefined });
        // Under the same supervisor it would still be there, so it never was.
        else if (unclear && now.bootedAt === hello.started) now = this.app.store.workspaces.put({ ...now, agentStart: undefined });
        const restarted = (unclear && !got) || now.launchedAt !== undefined && now.bootedAt !== undefined && now.bootedAt !== hello.started;
        this.update(id, { agent: hello.agent, terminals: hello.terminals, ports: hello.ports, changes: hello.changes ?? live?.changes, vitals: hello.vitals && { ...hello.vitals, got: Date.now() }, ...(live?.state === "unreachable" ? { state: "running" as const, detail: undefined } : {}) });
        if (hello.testRuns) this.keepTests(id, hello.testRuns);
        this.watchCache(id, hello.agent);
        this.app.usage.reported(id, hello.limits);
        this.app.origins.up(id);
        // Something may have changed while it was out of reach.
        if (live?.state === "running" || live?.state === "unreachable") {
          void this.app.logins.give(id).catch(() => {});
          void this.app.skills.give(id).catch(() => {});
          void this.app.sshKeys.catchUp(id);
        }
        // The host or its engine was restarted. The agent's process is gone,
        // and a nested engine still holds the network of the old container.
        // The same for one that Mindhead left in the middle of a restart, without the agent that it had or was to get.
        const again = !live?.saving && this.settleRestart(id, hello.terminals.some((t) => t.kind === "agent" && t.running), restarted);
        // A restart that is under way starts it itself.
        if ((restarted || again) && !this.isRestarting(id) && !live?.saving && live?.state !== "creating" && live?.state !== "removing") void this.start(id).catch(() => {});
      },
      down: (reason) => {
        if (this.live.get(id)?.state === "running") this.update(id, { state: "unreachable", detail: reason });
        void this.app.hosts.check(config.hostId);
      },
      agent: (agent) => {
        const { state: before, signedOut: was } = this.live.get(id)?.agent ?? none();
        this.update(id, { agent });
        this.watchCache(id, agent);
        const { agentStart } = this.config(id);
        // It has finished a turn, so from now on there is a conversation to go back to.
        if (agentStart?.fresh && agent.state === "idle" && agent.message && !agent.signedOut) this.app.store.workspaces.put({ ...this.config(id), agentStart: { ...agentStart, fresh: false } });
        // Some show that screen for a moment while they start.
        if (agent.signedOut && !was) setTimeout(() => { const now = this.live.get(id); if (now?.state === "running" && now.agent.signedOut) this.app.logins.refused(this.config(id)); }, 3000);
        // Coming up to an empty prompt is not worth a notification.
        if (before !== agent.state && !(before === "starting" && agent.state === "idle")) this.app.announce(id, agent);
        this.app.usage.watched(id, agent);
      },
      terminals: (terminals) => this.update(id, { terminals }),
      ports: (ports) => this.update(id, { ports }),
      changes: (changes) => void this.changed(id, changes),
      vitals: (vitals) => this.keepVitals(id, vitals),
      tests: (run) => {
        const runs = this.app.store.testRuns.get(id)?.runs ?? [];
        this.keepTests(id, [run, ...runs.filter((old) => old.id !== run.id)]);
      },
      limits: (told) => this.app.usage.reported(id, told),
      turn: (text) => this.app.search.keep(id, { by: "agent", own: true }, text, 4000),
      told: (task) => this.taskTyped(id, task),
      request: (command, params) => this.app.agents.handle(id, command, params),
      device: (port) => this.app.devices.open(id, port),
      sign: (params) => this.app.sshKeys.sign(id, params),
    });
    this.live.get(id)!.link = link;
    return link;
  }

  /** Where a link is made. A test puts its own in here, and so gets to say what a workspace says. */
  private newLink = (...args: ConstructorParameters<typeof Link>): Link => new Link(...args);
  /** Links a reconcile has started that have not answered yet. */
  private pendingLinks = 0;

  private unlink(id: string): void {
    const live = this.live.get(id);
    if (live) clearTimeout(live.cacheGone);
    live?.link?.close();
    if (live) live.link = undefined;
  }

  /** They move all the time while an agent works, so the windows only hear of them now and then. Whatever else is told takes them along. */
  private keepVitals(id: string, vitals: Vitals): void {
    const live = this.live.get(id);
    // Something may still be on its way after it was stopped.
    if (!live?.link || live.state === "stopped") return;
    live.vitals = { ...vitals, got: Date.now() };
    this.vitalsTimer ??= setTimeout(() => {
      this.vitalsTimer = undefined;
      this.vitalsShown = Date.now();
      this.app.changed();
    }, Math.max(0, this.vitalsShown + this.vitalsMs - Date.now())).unref();
  }

  private vitalsTimer?: Timer;
  private vitalsShown = 0;

  /** The window counts down by itself; this only says when the entry has gone cold, and when it is gone, so that nothing has to ask. */
  private watchCache(id: string, agent: Live["agent"]): void {
    const live = this.live.get(id);
    if (!live) return;
    clearTimeout(live.cacheGone);
    live.cacheGone = undefined;
    const cache = cacheOf(this.config(id), agent);
    if (!cache) return;
    const gone = () => { live.cacheGone = undefined; this.app.changed(); };
    const cold = () => { gone(); live.cacheGone = setTimeout(gone, COLD_MS + 100).unref(); };
    live.cacheGone = setTimeout(cold, Math.max(0, cache.at + cache.ttlMs - Date.now())).unref();
  }

  /** A host came up: see what is there and pick up the threads. */
  async reconcile(hostId: string, engine: Engine): Promise<void> {
    void this.app.logins.tidy(engine).catch(() => {});
    void this.app.assessments.tidy(engine).catch(() => {});
    const containers = await engine.list();
    const mains = new Map(containers.filter((c) => c.labels[LABEL.role] === "workspace").map((c) => [c.labels[LABEL.workspace]!, c]));
    const vms = new Map(containers.filter(c => c.labels[LABEL.role] === "vm").map(c => [c.name, c]));
    for (const [id, container] of mains) if (!this.app.store.workspaces.get(id)) this.adopt(hostId, id, container.labels[LABEL.config], vms.get(names(id).vm)?.labels[LABEL.kvm]);

    for (const config of this.app.store.workspaces.all().filter((w) => w.hostId === hostId)) {
      const live = this.live.get(config.id)!;
      if (config.restarting && live.state === "unreachable") this.app.store.workspaces.put({ ...config, restarting: undefined });
      if (live.state === "running" && effectiveVms(config) !== "off" && !vms.get(names(config.id).vm)?.running) this.update(config.id, { vmDown: true });
      if (live.state === "creating" || live.state === "removing" || live.link) {
        live.link?.retry();
        continue;
      }
      let running = !!mains.get(config.id)?.running;
      if (!config.archivedAt && !config.launchedAt) {
        // The last Mindhead ended in the middle of its first bring-up. An older one didn't write that down, but then nothing else leaves a container running without an agent.
        if ((config.bringingUp ?? running) && !(running && config.agentStart)) {
          void this.start(config.id).catch(() => {});
          continue;
        }
        // Given up, but its container couldn't be stopped then.
        if (running && !config.agentStart) {
          await this.halt(config).catch(() => {});
          running = false;
        }
      }
      // The last Mindhead ended in the middle of its restart, and its container is down: what is stored says how far that got.
      if (!running) this.settleRestart(config.id, undefined);
      if (running) {
        // One that was archived while its host was away.
        if (config.archivedAt) {
          this.app.store.workspaces.put({ ...this.config(config.id), archivedRunning: { cut: inTurn(live.agent) } });
          await this.stop(config.id).catch(() => {});
        }
        else {
          while (this.pendingLinks >= LINK_LIMIT) await Bun.sleep(50);
          this.pendingLinks++;
          // Never leaked: a link that is never made must not hold a place in line.
          const done = () => { this.pendingLinks--; };
          try {
            const link = this.connect(config, engine);
            // Not without the kernel's word on it, which comes over the link.
            void link.waitUp().then(() => this.auditNow(config.id)).catch(() => {}).finally(done);
          } catch (err) {
            done();
            throw err;
          }
        }
      } else if (live.state !== "error") {
        this.update(config.id, { state: "stopped", detail: undefined, agent: none(), terminals: [], ports: [], vitals: undefined });
        if (config.restarting) void this.renew(config.id).catch(() => {});
      }
    }
  }

  hostDown(hostId: string, reason: string): void {
    for (const config of this.app.store.workspaces.all()) {
      const live = this.live.get(config.id);
      if (config.hostId === hostId && live && (live.state === "running" || live.state === "unreachable")) this.update(config.id, { state: "unreachable", detail: reason });
    }
  }

  /** A workspace somebody else's controller made, or ours before its database was lost. */
  private adopt(hostId: string, id: string, label: string | undefined, grant?: string): void {
    try {
      const { workspace, project } = JSON.parse(label ?? "") as { workspace: WorkspaceConfig; project: ProjectConfig };
      const isId = (value: unknown) => typeof value === "string" && /^[a-z0-9]{6,32}$/.test(value);
      if (workspace.id !== id || !isId(id) || !isId(project.id) || !isSource(project.source) || slug(workspace.name) !== workspace.name) return;
      checkBranch(workspace.branch);
      commitId(workspace.base);
      // It may have been made by an older Mindhead.
      const { harness, model } = carriedOver(workspace);
      harnessOf(harness);
      if (!this.app.store.projects.get(project.id)) {
        // Whoever can write labels on that host doesn't get to decide what is pushed from here, or opened here.
        this.app.store.projects.put({ ...project, ports: undefined, name: String(project.name).slice(0, 100), publish: project.publish === "deny" ? "deny" : "ask", orchestrator: project.orchestrator && { ...project.orchestrator, publicSkills: project.orchestrator.publicSkills === "off" ? "off" : undefined, assessor: undefined }, defaults: { ...carriedOver(project.defaults), host: hostId } });
      }
      // There is only one of these for a project.
      const role = workspace.role === "orchestrator" && !this.app.orchestrators.of(project.id) ? workspace.role : undefined;
      // Its label was written before its agent started, but it did.
      this.app.store.workspaces.put({ ...workspace, restartBefore: undefined, restartPending: undefined, restartError: undefined, restarts: undefined, previousHarnesses: undefined, kvm: workspace.vms === "kvm" ? recoveredGrant(grant) : undefined, harness, model, role, hostId, skills: skillList(workspace.skills), skillCopies: undefined, publicSkills: this.app.publicSkills.found(project.id, workspace.publicSkills), projectId: project.id, launchedAt: workspace.createdAt, bringingUp: undefined });
      this.live.set(id, { ...fresh("unreachable", "Found on the host"), found: true });
    } catch {
      // Not one we can make sense of; leave it alone.
    }
  }

  // ── Audit ──────────────────────────────────────────────────────────────

  async audit(id: string, roles: ContainerUsage["role"][]): Promise<AuditReport> {
    const config = this.config(id);
    const engine = this.app.hosts.engine(config.hostId);
    const n = names(id);
    const containers: AuditReport["containers"] = [];
    const vm: VmGrant = { network: [n.main], code: n.code, rootlessPodman: engine.name === "podman" && engine.facts.rootless, kvm: config.vms === "kvm" ? config.kvm : undefined };
    for (const role of roles) {
      const name = containerName(id, role);
      const inspect = await engine.inspect(name);
      if (role === "workspace" && inspect?.Id) vm.network.push(inspect.Id);
      if (role === "workspace" && engine.facts.selinux) vm.level = containerLevel(inspect);
      if (role === "vm" && !inspect?.State?.Running) this.update(id, { vmDown: true });
      const kernel = this.live.get(id)?.link?.hello?.kernel;
      const devices = role === "workspace" ? kernel?.devices : undefined;
      const inside = inspect?.State?.Running ? (devices?.trim() ? devices : await scanDevices(engine, name)) : undefined;
      const checks = inspect ? auditContainer(role, inspect, vm, inside) : [{ id: "exists", label: "Is there", ok: false, found: "the container is missing" }];
      if (role === "workspace" && kernel) checks.push(...auditKernel(kernel, engine.facts.seccomp));
      containers.push({ name, role, checks });
    }
    const report = { at: Date.now(), ok: containers.every((c) => c.checks.every((check) => check.ok)), containers };
    this.update(id, { audit: report });
    return report;
  }

  rename(id: string, wanted: string): Workspace {
    const config = this.config(id);
    const name = slug(wanted);
    if (!name) throw new Error("a name needs a letter or a digit");
    if (name !== config.name && this.app.store.workspaces.all().some((w) => w.name === name)) throw new Error(`there is a workspace called ${name} already`);
    this.app.store.workspaces.put({ ...config, name });
    this.live.get(id)?.link?.call("rename", { name }).catch(() => {});
    this.app.changed();
    return this.get(id);
  }

  // ── Pinning and archiving ──────────────────────────────────────────────

  /** Kept at hand in the window and first in `mindhead ls`, or no longer. */
  pin(id: string, pinned = true): Workspace {
    const config = this.config(id);
    if (pinned && config.archivedAt) throw new Error(`${config.name} is archived; bring it back first`);
    // Later than the one pinned last, even when two are pinned in the same moment.
    const latest = Math.max(0, ...this.app.store.workspaces.all().map((w) => w.pinnedAt ?? 0));
    this.app.store.workspaces.put({ ...config, pinnedAt: pinned ? config.pinnedAt ?? Math.max(Date.now(), latest + 1) : undefined });
    this.app.changed();
    return this.get(id);
  }

  /**
   * Stops a workspace and puts it out of the way. Its work is fetched into
   * the mirror as well, uncommitted files included, and the volumes keep it
   * whatever happens: so a host that can't be reached doesn't keep it from
   * being archived, and that one is stopped when its host is back.
   */
  async archive(id: string): Promise<{ saved?: string }> {
    const config = this.config(id);
    const live = this.live.get(id)!;
    if (config.archivedAt) return {};
    // In a restart it is between two starts, and not busy with something that has to end first: putting it away ends the restart.
    const restart = this.restarting.get(id);
    const why = whyNotArchived({ ...this.get(id), ...(restart && live.state === "creating" ? { state: "stopped" as const } : {}) }, this.all());
    if (why) throw new Error(why);
    if (restart) {
      this.endRestart(id, "archived");
      this.callOff(id, "it is to be archived");
    }
    return this.exclusive(id, async () => {
      let saved: string | undefined;
      let engine: Engine | undefined;
      // On a host that answers, one that can't be reached was running all the same.
      const ran = live.state === "running" || live.state === "unreachable" || !!restart?.ran;
      let archivedRunning: WorkspaceConfig["archivedRunning"];
      try { engine = this.app.hosts.engine(config.hostId); } catch { /* its host is away */ }
      if (engine) {
        this.update(id, { detail: "Archiving" });
        live.saving = true;
        try {
          if (live.state === "stopped") {
            await engine.start(names(id).main);
            await this.connect(config, engine).waitUp();
          }
          if (this.link(id).hello?.ready) saved = (await this.collect(id, true)).ref;
        } catch {
          // The volumes keep its work; the mirror gets it the next time.
        } finally {
          live.saving = false;
        }
        // Only now, since its turn may have ended while its work was fetched.
        if (ran) archivedRunning = { cut: inTurn(live.agent) };
        await this.halt(config);
      }
      this.app.store.workspaces.put({ ...this.config(id), archivedAt: Date.now(), archivedRunning });
      this.givenUp(id);
      // What waited for it belongs to a moment that has passed.
      this.app.store.messages.deleteWhere((m) => m.to === id);
      this.app.queue.putAway(id);
      // A question it left with another agent can't be answered any more. That is settled, and the other one is told, once.
      for (const item of this.app.store.inbox.all()) {
        if (item.workspaceId !== id || item.kind !== "ask" || item.to === "user" || item.answeredAt !== undefined) continue;
        this.app.store.inbox.put({ ...item, answer: "archived", answeredAt: Date.now() });
        this.app.messenger.tell(item.to, `${this.app.orchestrators.nameOf(id) ?? this.config(id).name} was archived by a person, so its question needs no answer:\n${quote(item.body, 600)}`);
      }
      if (engine) this.update(id, { state: "stopped", detail: undefined, agent: none(), terminals: [], ports: [], vitals: undefined, progress: undefined });
      else this.app.changed();
      return { saved };
    });
  }

  /**
   * Back as it was: started again if it ran, with a queue that goes on unless
   * the person had paused it. That start goes on by itself, and if it fails the
   * workspace says so. A turn that was cut short is lost.
   */
  unarchive(id: string): Back {
    const { archivedRunning, ...config } = this.config(id);
    if (!config.archivedAt) return {};
    this.app.store.workspaces.put({ ...config, archivedAt: undefined });
    this.app.queue.broughtBack(id);
    this.app.changed();
    if (!archivedRunning) return {};
    void this.start(id).catch(() => {});
    return { started: true, cut: archivedRunning.cut };
  }

  /** A stopped sidecar stays down until the workspace is started again. */
  async checkVm(config: WorkspaceConfig): Promise<void> {
    const live = this.live.get(config.id);
    if (!live || live.vmDown || live.state !== "running" || effectiveVms(config) === "off") return;
    const inspect = await this.app.hosts.engine(config.hostId).inspect(names(config.id).vm);
    if (!inspect?.State?.Running && live.state === "running") this.update(config.id, { vmDown: true });
  }

  /** What its containers use right now. */
  async usage(id: string): Promise<ContainerUsage[]> {
    const config = this.config(id);
    const roles = new Map(containerRoles(config).map(role => [containerName(id, role), role]));
    const engine = this.app.hosts.engine(config.hostId);
    const stats = await engine.usage([...roles.keys()]);
    const vm = names(id).vm;
    if (roles.has(vm) && !stats.some(s => s.name === vm)) await this.checkVm(config);
    return stats.flatMap(({ name, ...rest }) => (roles.has(name) ? [{ role: roles.get(name)!, ...rest }] : []));
  }

  auditNow(id: string): Promise<AuditReport> {
    const config = this.config(id);
    return this.audit(id, containerRoles(config));
  }

  /** Everything a workspace with an allowlist can reach. */
  private reach(config: WorkspaceConfig): string[] {
    return [...new Set([...config.egress.allow, ...fitted(config).h.domains, ...this.app.logins.hostsFor(config), ...this.app.sshKeys.rules(config), ...loadConfig().allow])];
  }

  /** What its gate lets through. On the public internet only an SSH key's host can be on a port that is closed otherwise. */
  private policy(config: WorkspaceConfig): EgressPolicy {
    if (config.egress.mode === "allowlist") return { mode: "allowlist", allow: this.reach(config) };
    const closed = (rule: string) => { const [, host, port] = /^(.*):(\d+)$/.exec(rule)!; return !allowed({ mode: "public", allow: [] }, host!, Number(port)); };
    return { mode: "public", allow: [...new Set(this.app.sshKeys.rules(config).filter(closed))] };
  }

  /** Does its gate let through something else than it should by now? */
  gateBehind(config: WorkspaceConfig): boolean {
    return config.egress.mode !== "open" && this.app.store.settings.get(`gate:${config.id}`)?.value !== gateHash(this.policy(config));
  }

  /** A key or a login came or went, and with it what an agent needs to reach. */
  async regate(id: string): Promise<void> {
    const config = this.app.store.workspaces.get(id);
    if (!config || this.live.get(id)?.state !== "running" || !this.gateBehind(config)) return;
    // Another change's new gate, made while this one waited, will do.
    await this.newGate(id, () => this.gateBehind(this.config(id)));
  }

  /** What the gate turned away, newest first. */
  async blocked(id: string): Promise<Blocked[]> {
    const config = this.config(id);
    if (config.egress.mode === "open") return [];
    const logs = await this.app.hosts.engine(config.hostId).logs(names(id).gate, 400);
    const seen = new Map((this.live.get(id)?.turnedAway ?? []).toReversed().map((b) => [`${b.host}:${b.port}`, b]));
    for (const line of logs.split("\n")) {
      try {
        const entry = JSON.parse(line);
        if (entry.event !== "blocked") continue;
        seen.delete(`${entry.host}:${entry.port}`);
        seen.set(`${entry.host}:${entry.port}`, { at: String(entry.at), host: String(entry.host), port: Number(entry.port), why: String(entry.why) });
      } catch { /* not one of ours */ }
    }
    const policy = this.policy(config);
    return [...seen.values()].reverse().filter((b) => b.why !== NOT_LISTED || !allowed(policy, b.host, b.port));
  }

  /** Changes what a workspace may reach. Only the gate is made again; the agent goes on. */
  async setAllow(id: string, allow: string[]): Promise<void> {
    const config = this.config(id);
    if (config.egress.mode !== "allowlist") throw new Error("this workspace's network isn't an allowlist");
    this.app.store.workspaces.put({ ...config, egress: { mode: "allowlist", allow } });
    this.app.changed();
    await this.newGate(id);
  }

  private async newGate(id: string, needed = () => true): Promise<void> {
    const config = this.config(id);
    // A stopped one gets its new gate when it starts.
    if (this.live.get(id)?.state !== "running") return;
    await this.exclusive(id, async () => {
      const live = this.live.get(id);
      // It may have been stopped while this waited for its turn.
      if (live?.state !== "running" || !needed()) return;
      this.gateGone(id);
      const engine = this.app.hosts.engine(config.hostId);
      const n = names(id);
      const subnet = await engine.networkSubnet(n.network);
      if (!subnet) throw new Error("its network wasn't found on its host");
      const core = await ensureCore(engine);
      live.turnedAway = await this.blocked(id).catch(() => live.turnedAway);
      await engine.remove(n.gate);
      await this.createGate(engine, this.config(id), harnessOf(config.harness), core, { [LABEL.managed]: "1", [LABEL.workspace]: id, [LABEL.project]: config.projectId }, addressIn(subnet, 2));
    });
  }

  // ── Terminals and the agent ────────────────────────────────────────────

  private async startAgent(config: WorkspaceConfig, h: Harness, first: boolean, began: boolean, signal: AbortSignal): Promise<void> {
    const { id } = config;
    // A task that was typed is known to have got there, so only one that went in with the command is given again.
    // A handover is for a harness that never started here. One that did has heard it, or is still owed it, which `launchNow` knows.
    const { restartBefore, agentStart } = this.config(id);
    if (restartBefore && restartBefore.settings.harness !== h.id && !agentStart) {
      await unless(signal, this.launch(id, { handover: true, signal }));
    } else if (first || (began && !h.resume.length && !this.config(id).agentStart?.task)) await unless(signal, this.launch(id, { prompt: this.config(id).prompt, signal }));
    else await unless(signal, this.resume(id, h, signal));
  }

  /** Even without a session to resume, the home folder needs changes made while stopped. */
  private async resume(id: string, h: Harness, signal?: AbortSignal): Promise<void> {
    if (h.resume.length || this.owesTask(id)) await this.launch(id, { resume: true, signal });
    else {
      this.app.store.workspaces.put({ ...this.config(id), bootedAt: this.link(id).hello?.started });
      await this.app.skills.give(id).catch(() => {});
    }
  }

  /** Its harness takes its task typed, and ended or was cut off before that was done: there is nothing to go on with yet. */
  private owesTask(id: string): boolean {
    return this.config(id).agentStart?.task?.typed === false;
  }

  private taskTyped(id: string, terminal: string): void {
    const config = this.config(id);
    const { agentStart } = config;
    if (agentStart?.task?.terminal === terminal && !agentStart.task.typed) this.app.store.workspaces.put({ ...config, agentStart: { ...agentStart, task: { terminal, typed: true } } });
  }

  private env(config: WorkspaceConfig, h: Harness): Record<string, string> {
    return { ...h.env, ...this.app.logins.env(config, h) };
  }

  /** The start of its agent that is under way. There is one at a time; see `launch`. */
  private readonly launching = new Map<string, Promise<TerminalInfo>>();

  /**
   * Starts its agent. One start at a time for a workspace: a second one waits
   * for the first, and then finds the agent running and says so. Two that both
   * saw none would otherwise open two terminals, and one's prompt wouldn't hold
   * what goes to the other.
   */
  launch(id: string, opts: { handover?: boolean; prompt?: string; resume?: boolean; /** Its conversation is gone, and what it was typed then isn't typed again. */ lost?: boolean; /** Of the start that this belongs to. */ signal?: AbortSignal } = {}): Promise<TerminalInfo> {
    const ahead = this.launching.get(id);
    const job: Promise<TerminalInfo> = (async () => {
      await ahead?.catch(() => {});
      return this.launchNow(id, opts);
    })().finally(() => {
      if (this.launching.get(id) !== job) return;
      this.launching.delete(id);
      this.afterTurn(id);
    });
    this.launching.set(id, job);
    return job;
  }

  private async launchNow(id: string, opts: { handover?: boolean; prompt?: string; resume?: boolean; lost?: boolean; signal?: AbortSignal }): Promise<TerminalInfo> {
    const config = this.config(id);
    if (opts.resume && this.owesTask(id)) opts = { prompt: config.prompt, handover: config.agentStart?.task?.handover, signal: opts.signal };
    const wanted = () => {
      opts.signal?.throwIfAborted();
      if (this.live.get(id)?.going) throw new Error(`${this.config(id).name} is being removed`);
    };
    wanted();
    const { h, model, part } = fitted(config);
    const link = this.link(id);
    const running = this.live.get(id)?.terminals.filter((t) => t.kind === "agent") ?? [];
    if (running.some((t) => t.running)) throw new Error("the agent is running already");
    for (const old of running) await link.call("term.close", { id: old.id }).catch(() => {});
    // Like the first task, a handover that was never typed is still owed.
    if (opts.handover) opts.prompt = await readHandover(this.app, config, names(id).main);
    const prompt = config.role && !opts.resume ? opening(this.app.project(config.projectId), opts.prompt, this.app.orchestrators.hasChoice(config.projectId), opts.lost) : opts.prompt ?? (opts.lost ? LOST : undefined);
    const { argv, type } = launchArgv(h, { prompt, model, switched: config.switched, resume: opts.resume, unattended: !!(config.role || config.parentId) });
    const command = h.before ? ["bash", "-c", `${h.before}\nexec "$@"`, h.id, ...argv] : argv;
    this.app.store.workspaces.put({ ...this.config(id), bootedAt: link.hello?.started });
    // An older supervisor may know neither, or only logins. Its next start makes it new.
    const older = (err: unknown) => { if (!/unknown request/.test(String(err))) throw err; };
    // A named provider order would otherwise be lost without the model settings.
    if (part) await this.app.logins.give(id);
    else await this.app.logins.give(id).catch(older);
    if (this.isRestarting(id) && config.restartBefore) {
      // Approval can change while the image is built or a stopped workspace waits.
      const added = config.publicSkills?.filter(s => !config.restartBefore!.settings.publicSkills?.some(old => old.rev === s.rev && old.id === s.id));
      const barred = this.app.publicSkills.barred({ projectId: config.projectId, publicSkills: added });
      if (barred) throw new Barred(barred);
      await this.app.skills.give(id);
      const missing = this.app.skills.undelivered(id);
      if (missing && Object.keys(missing).length) throw new Error(Object.entries(missing).map(([name, why]) => name + ": " + why).join(", "));
    } else await this.app.skills.give(id).catch(() => {});

    // Nothing may come between this and the terminal. That it was started is known from here on, so that its work is saved.
    wanted();
    // Its first agent doesn't start with a public skill that was taken away since the workspace was stored.
    const barred = config.publicSkills?.length && !hadAgent(this.config(id)) && this.app.publicSkills.barred(config);
    if (barred) throw new Barred(barred);
    const terminalId = `agent-${newId()}`;
    const fresh = !opts.resume || !!this.config(id).agentStart?.fresh;
    // Decided here, by what this start is for: by the time its harness ends, the restart may be on its way back or over.
    const keep = this.isRestarting(id) && this.mayLoseConversation(this.config(id));
    this.app.store.workspaces.put({ ...this.config(id), agentStart: { at: Date.now(), fresh, resumed: opts.resume, ...this.taskOf(id, terminalId, type, opts) }, ...(opts.resume ? {} : { settled: this.app.logins.settled(config) }), switched: this.config(id).model !== config.model || undefined });
    // The supervisor keeps what the code was before the prompt, when it is typed or, told here, when it goes in with the command.
    const live = this.live.get(id)!;
    const clear = () => { if (live.unsure !== terminalId) return; live.unsure = undefined; this.app.changed(); };
    if (opts.resume && h.resume.length && fresh) live.unsure = terminalId;
    const terminal = await link.call<TerminalInfo>("term.open", { id: terminalId, kind: "agent", title: h.name, argv: command, env: this.env(config, h), status: h.status, typeWhenReady: type, prompt: type ? undefined : prompt }).catch((err) => { clear(); throw err; });
    // Known from here on, whether or not the workspace's word of it has come: the next start has to find it running.
    if (live && !live.terminals.some((t) => t.id === terminal.id)) live.terminals = [...live.terminals, terminal];
    // In a restart as well, which waits for what this finds.
    if (opts.resume && h.resume.length) {
      const done = this.freshIfNothingToResume(id, terminal.id, keep).catch(() => {}).finally(() => {
        clear();
        if (this.resuming.get(id)?.terminal === terminal.id) this.resuming.delete(id);
      });
      this.resuming.set(id, { terminal: terminal.id, done });
    }
    return terminal;
  }

  /** What to remember of the task at a start of the agent. Only of its own one, which is the one that can be given again, and only if the supervisor says when it was typed. That it was typed once is still true at a start without it. */
  private taskOf(id: string, terminal: string, type: string | undefined, { prompt, resume, handover }: { prompt?: string; resume?: boolean; handover?: boolean }): Pick<NonNullable<WorkspaceConfig["agentStart"]>, "task"> {
    const { prompt: own, agentStart } = this.config(id);
    if (type && handover) return { task: { terminal, typed: false, handover: true } };
    if (type && prompt === own) return this.link(id).hello?.toldTask === undefined ? {} : { task: { terminal, typed: false } };
    return (resume || prompt !== own) && agentStart?.task ? { task: agentStart.task } : {};
  }

  /** Starts its agent over, with the login it has now. What it was doing broke off when the old one was refused. */
  relaunch(id: string): Promise<void> {
    if (this.isRestarting(id)) return Promise.resolve();
    return this.relaunching.get(id) ?? this.once(id, () => this.startOver(id, "You are signed in again. Go on with what you were doing.", true));
  }

  private readonly relaunching = new Map<string, Promise<void>>();

  /** The agent that was told to go on, by its terminal, while it is watched for having nothing to go on with; see `freshIfNothingToResume`. */
  private readonly resuming = new Map<string, { terminal: string; done: Promise<void> }>();

  private once(id: string, start: () => Promise<void>): Promise<void> {
    const job = start().finally(() => {
      this.relaunching.delete(id);
      this.afterTurn(id);
    });
    this.relaunching.set(id, job);
    return job;
  }

  /** One that never got to work hears its task again. The others go on, and are told so if they were at something. */
  private async startOver(id: string, goOn?: string, always = false): Promise<void> {
    const begun = this.begun(id);
    const at = this.live.get(id)?.agent.state;
    const { prompt } = this.config(id);
    // Closed on purpose: that it ends now doesn't mean that it had nothing to go on with.
    this.resuming.delete(id);
    for (const t of this.live.get(id)?.terminals ?? []) if (t.kind === "agent") await this.link(id).call("term.close", { id: t.id }).catch(() => {});
    await this.app.nextChange(1000);
    // One that is only about to hear its task has nothing to go on with.
    const owed = this.owesTask(id);
    await this.launch(id, begun ? { resume: true } : { prompt });
    if (goOn && begun && !owed && (always || at === "working" || at === "waiting")) this.app.messenger.tell(id, goOn);
  }

  /** Not if it asked for a sign-in right after its start with its task: then it never got to that. But a task that is known to have been typed did get there, whatever the harness showed after it: that one isn't given again by itself. */
  begun(id: string): boolean {
    const { agentStart, launchedAt } = this.config(id);
    const agent = this.live.get(id)?.agent;
    if (agentStart?.task?.typed) return true;
    return agentStart ? !(agentStart.fresh && !agentStart.resumed && agent?.signedOut && agent.since - agentStart.at < 60_000) : !!launchedAt;
  }

  private readonly restarting = new Map<string, Restarting>();
  /** Workspaces whose model is being switched, and how many times. */
  private readonly switching = new Map<string, number>();
  // A refusal or an exit in the first five seconds belongs to the start.
  restartCheckMs = 5000;

  isRestarting(id: string): boolean {
    return this.restarting.has(id);
  }

  /**
   * Is nothing else going on with it that a restart would get in the way of? All of that passes, but for one that is
   * archived: a restart that is lined up stays so meanwhile, and `restartWith` says "isn't ready" with a `NotReady`.
   */
  canRestart(id: string): boolean {
    const live = this.live.get(id);
    const config = this.app.store.workspaces.get(id);
    return !!live && !!config && !config.archivedAt && !this.isRestarting(id) && !this.switching.has(id) && !live.going && !this.relaunching.has(id) && !this.launching.has(id) && !live.rising && ["running", "stopped", "error"].includes(live.state);
  }

  cancelRestart(id: string): Workspace {
    this.app.store.workspaces.put({ ...this.config(id), restartPending: undefined });
    this.app.changed();
    return this.get(id);
  }

  /** Somebody stopped it, put it away or removed it. If that is in the middle of a restart, the restart ends there and starts nothing more. */
  private endRestart(id: string, how: NonNullable<Restarting["ended"]>): void {
    const restart = this.restarting.get(id);
    if (restart) restart.ended ??= how;
  }

  /** The moment for a restart that is lined up: its turn is over, and nothing else is going on with it. Whatever ends that calls this again. */
  private afterTurn(id: string): void {
    const live = this.live.get(id);
    const pending = this.app.store.workspaces.get(id)?.restartPending;
    if (!pending || !live || live.state !== "running" || inTurn(live.agent) || !this.canRestart(id)) return;
    // A stop may finish the restart with its new settings before the controller rejects the call.
    const task = pending.by === "orchestrator" ? this.app.orchestrators.activeTask(id) : undefined;
    void this.restartWith(id, pending, pending.skillCopies).catch(err => {
      const w = this.app.store.workspaces.get(id);
      // It stays lined up.
      if (!w || err instanceof NotReady || (w.restartPending && w.restartPending.at !== pending.at)) return;
      const restartError = err instanceof Error ? err.message : String(err);
      this.app.store.workspaces.put({ ...w, restartPending: undefined, restartError });
      if (task) this.app.orchestrators.restartFailedFor(w, restartError, task);
      this.app.changed();
    });
  }

  private checkSwitch(before: WorkspaceConfig, model?: string): void {
    const { name, usualModel, switches } = harnessOf(before.harness);
    if (!switches && this.begun(before.id)) throw new Error(`${name} keeps the model that a conversation has. Switch it in its terminal`);
    if (!model && !usualModel && !oneAtATime(before.harness)) throw new Error(`${name} keeps the model that a conversation has. Name another one`);
  }

  async restartWith(id: string, request: RestartRequest, skillCopies?: PersonalSkill[]): Promise<{ workspace: Workspace; queued: boolean }> {
    const w = this.config(id);
    const live = this.live.get(id)!;
    if (w.archivedAt) throw new Error(`${w.name} is archived; bring it back first`);
    if (!this.canRestart(id)) throw new NotReady(`${w.name} isn't ready to restart. Try again in a moment`);
    const { by, skills, force } = request;
    let { publicSkills } = request;
    if (force !== undefined && typeof force !== "boolean") throw new Error("force must be true or false");
    const harness = request.harness ?? w.harness;
    const h = harnessOf(harness);
    const change = harness !== w.harness;
    if (change && harness === "shell") throw new Error("A shell can't take a handover. Pick an agent");
    const old = w.restartBefore?.settings ?? beforeRestart(w);
    // Back to the harness it had, before the other one was ever tried: that one still has its conversation, and its model unless another is named.
    const back = change && !!w.restartBefore && harness === old.harness;
    const model = back && request.model === undefined ? old.model : change || request.model !== undefined ? this.app.logins.wanted({ ...w, harness, model: request.model }) : w.model;
    if (!change && model !== w.model) this.checkSwitch(w, model);
    if (skills !== undefined && skillCopies === undefined) {
      if (!Array.isArray(skills)) throw new Error("Name the skills as a list");
      this.app.skills.wanted(skills, harness);
    }
    if (publicSkills !== undefined) {
      if (!Array.isArray(publicSkills)) throw new Error("Name the public skills as a list");
      const barred = this.app.publicSkills.barred({ projectId: w.projectId, publicSkills });
      if (barred) throw new Error(barred);
      const kept = this.app.publicSkills.found(w.projectId, publicSkills) ?? [];
      if (kept.length !== publicSkills.length) throw new Error("Mindhead hasn't kept all those public skills");
      publicSkills = kept;
      const given = this.app.publicSkills.beside(w.projectId, skills ?? w.skills, publicSkills, harness);
      if ((given?.length ?? 0) !== publicSkills.length || skillCopies?.some((copy) => kept.some((skill) => skill.name === copy.id)))
        throw new Error("A library skill already has that public skill's folder");
    }
    if (!h.skills && ((skills ?? w.skills)?.length || (publicSkills ?? w.publicSkills)?.length)) throw new Error(`${h.name} has no skills folder`);
    const running = live.state === "running";
    if (running && !force && atPrompt(live.agent)) throw new Error(`${w.name} waits at a prompt in its terminal. Answer it first or restart with --force`);
    const cut = running && inTurn(live.agent);
    if (cut && !force) {
      const restartPending = { by, at: Date.now(), skills, skillCopies, publicSkills, harness: request.harness, model: request.model };
      this.app.store.workspaces.put({ ...w, restartPending, restartError: undefined });
      this.app.changed();
      return { workspace: this.get(id), queued: true };
    }
    const rebuild = change || (skills === undefined && publicSkills === undefined && request.model === undefined);
    const next: WorkspaceConfig = {
      ...w, restarting: running && rebuild || undefined, harness, model, switched: back ? old.switched || model !== old.model : !change && (w.switched || model !== w.model),
      skills: skills ?? w.skills, skillCopies: skills === undefined ? w.skillCopies : skillCopies,
      publicSkills: publicSkills ?? w.publicSkills,
      ...(back ? { agentStart: old.agentStart, settled: old.settled, version: old.version } : change ? { agentStart: undefined, settled: undefined, version: undefined } : {}),
      restartPending: undefined, restartError: undefined, restartBefore: { settings: old, by, stopped: !running || undefined },
    };
    if (by === "orchestrator") this.app.orchestrators.checkRestart(next);
    this.app.store.workspaces.put(next);
    if (running) await this.tryRestart(next, rebuild, cut);
    else {
      this.app.orchestrators.syncSettings(id, settings(next));
      this.app.changed();
    }
    return { workspace: this.get(id), queued: false };
  }

  /**
   * Tries the settings it has now, and goes back to those in `restartBefore` if its agent doesn't come up with them.
   * `stopped`: it wasn't running when it got them, and this is its next start. Whoever stops, archives or removes it
   * meanwhile ends this: nothing is started after that, and it throws with what became of the settings.
   */
  private async tryRestart(next: WorkspaceConfig, rebuild: boolean, cut: boolean, stopped = false): Promise<void> {
    const { id, name } = next;
    const restart: Restarting = { ran: !stopped };
    // Stored, so that the next Mindhead knows that a restart was at work on it if this one ends before the restart does.
    const began = Date.now();
    this.app.store.workspaces.put({ ...this.config(id), restartBefore: { ...next.restartBefore!, began, stopped: stopped || undefined } });
    this.restarting.set(id, restart);
    const { settings: old } = next.restartBefore!;
    const ended = () => { if (restart.ended) throw new Error(`${name} was ${restart.ended}`); };
    const run = async (first: boolean) => {
      ended();
      restart.failure = undefined;
      if (rebuild) {
        if (!first || !stopped) await this.stop(id, restart);
        ended();
        await this.start(id);
      } else {
        await this.regate(id);
        ended();
        await this.startOver(id);
      }
      ended();
      if (!harnessOf(this.config(id).harness).resume.length && !this.agentTerminal(id)) return;
      let deadline = Date.now() + this.restartCheckMs;
      for (;;) {
        ended();
        const live = this.live.get(id);
        if (live?.state !== "running") throw new Error(live?.detail || "the workspace went away");
        const agent = live.agent;
        if (agent.signedOut || agent.failed) throw new Error(agent.message || (agent.signedOut ? "not signed in" : "the harness ended right away"));
        if (agent.state === "exited" || !this.agentTerminal(id)) {
          // One that was told to go on and is known to have had nothing to go on with is started once more, with its task: that is no failure of the new settings. For any other none is started, and it has failed.
          const watch = this.resuming.get(id);
          if (!watch) throw new Error(agent.message || "the harness ended right away");
          await watch.done;
          // The word of the one that was started in its place may still be on its way.
          for (const until = Date.now() + Math.min(2000, this.restartCheckMs); this.live.get(id)?.agent.state === "exited" && this.agentTerminal(id) && Date.now() < until;) await this.app.nextChange(200);
          deadline = Date.now() + this.restartCheckMs;
          continue;
        }
        const left = deadline - Date.now();
        if (left <= 0) break;
        await this.app.nextChange(left);
      }
    };
    const goOn = () => { if (cut) this.app.messenger.tell(id, "You were restarted in the middle of your work. Go on with what you were doing."); };
    try {
      await run(true);
      const same = old.harness === this.config(id).harness;
      this.finishRestart(id);
      if (same) goOn();
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const now = this.app.store.workspaces.get(id);
      if (!now) throw new Error(`${name} was removed during its restart`);
      if (restart.ended) {
        // Its new agent heard its task or its handover: these are its settings now, whatever became of it after that.
        const up = (now.agentStart?.at ?? 0) >= began;
        if (up) this.finishRestart(id);
        // It wasn't running before, and is as it was: the settings wait for its next start.
        else if (stopped) this.app.store.workspaces.put({ ...now, restartBefore: { ...now.restartBefore!, began: undefined } });
        else this.undoRestart(id);
        throw new Error(`${name} was ${restart.ended} during its restart, and the restart ended there. ${up ? "Its new agent had started by then, so it keeps its new settings" : stopped ? "It tries its new settings when it is started the next time" : "It has its old settings, and wasn't started again"}`);
      }
      // If Mindhead ends on the way back, the next one starts it again.
      this.undoRestart(id, true);
      let message = `${reason}. It's back as it was, with its old settings and conversation.`;
      let lost = false;
      try {
        await run(false);
        goOn();
      } catch (again) {
        if (restart.ended) message = `${reason}. Its old settings are back, and it was ${restart.ended} before it was started again`;
        else {
          lost = true;
          message = `${reason}. Its old settings are back, but it couldn't start again: ${again instanceof Error ? again.message : again}`;
          // Now it is a workspace that failed to start, and counts as one.
          if (restart.failure) this.notedFailure(this.config(id), restart.failure.step, restart.failure.message);
        }
      }
      const after = this.app.store.workspaces.get(id);
      // Whoever asked for it before it was started isn't the one who hears this error. And one that is left without an agent says why to everybody who looks, not only to who asked, if there still is somebody.
      if (after) this.app.store.workspaces.put({ ...after, restarting: undefined, ...(stopped || lost ? { restartError: message } : {}) });
      if (stopped && next.restartBefore?.by === "orchestrator") this.app.orchestrators.restartFailedFor(next, message);
      throw new Error(message);
    } finally {
      this.restarting.delete(id);
      this.app.changed();
    }
  }

  /** Its new settings are its settings: its history and its task say so. */
  private finishRestart(id: string): void {
    const now = this.config(id);
    if (!now.restartBefore) return;
    const { settings: old, by } = now.restartBefore;
    const event: RestartEvent = { at: Date.now(), what: "restarted", by, detail: { from: { ...settings(old), version: old.version }, to: { ...settings(now), version: now.version } } };
    const previousHarnesses = old.harness === now.harness ? now.previousHarnesses : [...new Set([...(now.previousHarnesses ?? []), old.harness])];
    this.app.store.workspaces.put({ ...now, restarting: undefined, restartBefore: undefined, previousHarnesses, restarts: [...now.restarts ?? [], event].slice(-200) });
    this.app.orchestrators.syncSettings(id, settings(now), event);
  }

  /** Back to the settings it had. `between`: it is still to be started with them, which the next Mindhead does if this one doesn't get to it. */
  private undoRestart(id: string, between = false): void {
    const now = this.config(id);
    if (!now.restartBefore) return;
    const { settings: old, stopped } = now.restartBefore;
    // Optional keys missing from a stored snapshot must clear their new values too.
    this.app.store.workspaces.put({ ...now, ...beforeRestart(old), restarting: between ? now.restarting : undefined, restartBefore: undefined, switched: old.switched || old.model !== now.model });
    // Its task was told of the new ones when it got them.
    if (stopped) this.app.orchestrators.syncSettings(id, settings(old));
  }

  /**
   * The last Mindhead ended in the middle of a restart, and this one finds what that left: new settings, the old ones
   * beside them, and nobody at work on it. `agentRuns`: whether an agent runs in it, or nothing if that can't be seen
   * because its container is down. `rebooted`: its supervisor is another one than the agent was started under, so
   * that the agent is gone says nothing about it. Says whether it is left without an agent and has to be started.
   */
  private settleRestart(id: string, agentRuns: boolean | undefined, rebooted = false): boolean {
    const config = this.app.store.workspaces.get(id);
    const before = config?.restartBefore;
    if (!config || !before?.began || this.isRestarting(id)) return false;
    // Its new agent was started: it heard its task or its handover, which is said once.
    const launched = (config.agentStart?.at ?? 0) >= before.began;
    if (launched && (agentRuns !== false || rebooted)) {
      this.finishRestart(id);
      this.app.changed();
      return false;
    }
    // It was stopped before, and never got as far as its new agent: its next start tries again.
    if (!launched && before.stopped) {
      this.app.store.workspaces.put({ ...config, restartBefore: { ...before, began: undefined } });
      return false;
    }
    this.undoRestart(id);
    const restartError = `Mindhead ended in the middle of this restart, and its new agent ${launched ? "wasn't running" : "hadn't started"} when Mindhead came back. It has its old settings and conversation again.`;
    this.app.store.workspaces.put({ ...this.config(id), restartError });
    if (before.by === "orchestrator") this.app.orchestrators.restartFailedFor(config, restartError);
    this.app.changed();
    // The old one may still run, if the restart didn't get as far as ending it.
    return agentRuns === false;
  }

  /** Has it work with another model, another service's too. The conversation goes on; only the program is started over. */
  async setModel(id: string, wanted: string | undefined): Promise<Workspace> {
    if (this.isRestarting(id)) throw new Error("That workspace is restarting");
    const before = this.config(id);
    const model = this.app.logins.wanted({ ...before, model: wanted });
    if (model === before.model) return this.get(id);
    if (this.live.get(id)?.state === "creating") throw new Error(`${before.name} is just starting; try again in a moment`);
    this.checkSwitch(before, model);
    this.app.store.workspaces.put({ ...this.config(id), model, switched: true });
    this.app.changed();
    // Until it has its model, no restart begins that would put its own in the place of this one.
    this.switching.set(id, (this.switching.get(id) ?? 0) + 1);
    try {
      await this.regate(id);
      // One that isn't running gets it when it is. And somebody else may just be starting this one over.
      const runs = () => { const live = this.live.get(id); return live?.state === "running" && !!live.link && live.terminals.some((t) => t.kind === "agent" && t.running); };
      while (this.config(id).switched && runs()) await (this.relaunching.get(id)?.catch(() => {}) ?? this.once(id, () => this.startOver(id, "You were switched to another model in the middle of your work. Go on with what you were doing.")));
    } finally {
      const left = this.switching.get(id)! - 1;
      if (left) this.switching.set(id, left);
      else this.switching.delete(id);
      // After this has answered with the model it switched to.
      queueMicrotask(() => this.afterTurn(id));
    }
    return this.get(id);
  }

  /**
   * Would a start without its conversation lose one, as far as anybody knows? Only while it tries new settings, which
   * can be taken back: a harness that won't go on with them has failed then. On the way back `restartBefore` is gone,
   * and an agent without its conversation is better than none.
   *
   * It is asked of the settings from before the restart, since the start on the new ones writes its own `agentStart`.
   * There is nothing to lose only if no turn of its ended (`fresh`), and nothing else speaks for a conversation:
   * - a task that was typed got there, and one that was told to go on (`resumed`) and stayed had something to go on with;
   * - a harness that is only watched from outside never says that a turn ended, so there `fresh` stays and says nothing.
   * `begun()` is no answer: it is true of any agent that wasn't asked for a sign-in, also of one cut off right after its
   * start. And one that `owesTask()` isn't resumed at all, but hears its task, so it never gets here.
   */
  private mayLoseConversation({ restartBefore }: WorkspaceConfig): boolean {
    if (!restartBefore) return false;
    const { harness, agentStart } = restartBefore.settings;
    return !agentStart?.fresh || !!agentStart.resumed || !!agentStart.task?.typed || harnessOf(harness).status === "generic";
  }

  /** A harness that is told to continue but never had a conversation gives up at once. `keep`: it may have one, and a restart goes back to that instead. */
  private async freshIfNothingToResume(id: string, terminalId: string, keep: boolean): Promise<void> {
    const deadline = Date.now() + this.resumeMs;
    while (Date.now() < deadline) {
      await this.app.nextChange(500);
      const terminal = this.live.get(id)?.terminals.find((t) => t.id === terminalId);
      if (!terminal) return;
      if (!terminal.running) {
        if (keep || this.resuming.get(id)?.terminal !== terminalId) return;
        // An orchestrator without a memory needs its goal again, and one that never had a turn its task. But what is known to have been typed isn't typed again: the agent is told that it lost its conversation.
        const { role, prompt, agentStart } = this.config(id);
        const lost = !!agentStart?.task?.typed;
        if (terminal.exitCode) await this.launch(id, { prompt: !lost && (role || agentStart?.fresh) ? prompt : undefined, lost }).catch(() => {});
        return;
      }
    }
  }

  /** A new shell. With a command, the shell is named after it and runs it once it is ready for typing. */
  async openShell(id: string, opts: { title?: string; command?: string } = {}): Promise<TerminalInfo> {
    const count = (this.live.get(id)?.terminals ?? []).filter((t) => t.kind === "shell").length;
    const terminal = await this.link(id).call<TerminalInfo>("term.open", { id: `shell-${newId()}`, kind: "shell", title: opts.title ?? (count ? `Shell ${count + 1}` : "Shell"), argv: ["bash", "-l"] });
    if (opts.command) await this.link(id).call("term.type", { id: terminal.id, text: opts.command, whenReady: true }, 60_000);
    return terminal;
  }

  private async runSetup(id: string, script: string, signal: AbortSignal, say: (line: string) => void): Promise<void> {
    const config = this.config(id);
    const terminal = await this.link(id).call<TerminalInfo>("term.open", { id: `setup-${newId()}`, kind: "setup", title: "Setup", argv: ["bash", "-lc", script], env: this.app.secrets.forWorkspace(config.projectId, []) });
    const deadline = this.now() + this.setupMs;
    while (!signal.aborted) {
      const now = this.live.get(id)?.terminals.find((t) => t.id === terminal.id);
      if (!now || !now.running) return;
      if (this.now() >= deadline) break;
      await Bun.sleep(300);
    }
    if (!signal.aborted) say(`The setup command is still running after ${took(this.setupMs)}; the agent starts beside it.`);
  }

  /** The terminal of its agent, while that runs. */
  agentTerminal(id: string): string | undefined {
    return this.live.get(id)?.terminals.find((t) => t.kind === "agent" && t.running)?.id;
  }

  /** Which terminal a yes to typing at a prompt is for: the one that was named, or else the agent's that runs now. Asked when the yes arrives, before anything is waited for: what comes up later nobody has seen. */
  forced(id: string | undefined, force: Force): string | false {
    // An empty name means the caller saw none. That never matches a terminal.
    if (force === "") return "";
    if (!force || !id) return false;
    return typeof force === "string" ? force : this.agentTerminal(id) ?? false;
  }

  /**
   * Say something to the agent, as if typed, and keep it. Starts the agent when
   * it isn't running; whoever comes while it is being started lines up behind
   * that. One that still has to hear its task gets it after that, from the queue.
   * One that waits at a prompt of its harness gets it only with `force`: Enter
   * could answer that. That is for the terminal somebody saw at its prompt, and
   * holds while that one runs. For another one, or one that is started for this,
   * it counts for nothing, and what was said waits in the queue.
   */
  async say(id: string, text: string, by: Said["by"] = "person", force: Force = false, /** What it is known by, if it is tried again. */ message: string = newId()): Promise<SentHow> {
    if (isBlank(text)) throw new Error("there is nothing to say");
    const yes = this.forced(id, force);
    // Send now settles any earlier doubt, and this time nothing was typed.
    const later = (): SentHow => { this.app.queue.keep(id, text, by, message, false); return "later"; };
    const type = async (terminal: string, whenReady: boolean, done: SentHow): Promise<SentHow> => {
      let unnoted = false;
      const forced = yes === terminal && done !== "started";
      try {
        const typed = await this.typeTo(id, terminal, text, whenReady, forced, this.app.queue.as(message, text), () => { unnoted = true; this.app.queue.doubt(message); });
        // Its task comes first.
        if (!typed) return later();
      } catch (err) {
        // A yes that was for another terminal is none for this prompt, and whoever gave it isn't asked again here: it waits.
        if ((done === "started" || (yes !== false && !forced)) && unsent(err)) return later();
        if (!(err instanceof Unanswered)) throw err;
        // It may be typed yet, or was. The queue asks again under the same name until it knows. If the workspace can't write it down that could type it twice, so then a person has a look.
        this.app.queue.keep(id, text, by, message, unnoted, true);
        return unnoted ? "maybe" : "unsure";
      }
      this.app.search.keep(id, { by }, text);
      return done;
    };
    if (this.comingUp(id)) return later();
    const agent = this.agentTerminal(id);
    if (!agent) {
      // Somebody else is starting it right now. That is one start, and this lines up.
      const under = this.launching.get(id);
      if (under) {
        await under.catch(() => {});
        return later();
      }
      if (!this.begun(id)) {
        await this.launch(id, { prompt: this.config(id).prompt });
        return later();
      }
      // One that ended before its first turn may have nothing to go on with, and then it hears its task first.
      const { harness, agentStart } = this.config(id);
      const owed = this.owesTask(id);
      const started = await this.launch(id, { resume: true });
      if (owed) return later();
      if (agentStart?.fresh && harnessOf(harness).resume.length) return later();
      if (this.agentTerminal(id) !== started.id) throw new Error("the agent didn't start");
      return type(started.id, true, "started");
    }
    // Its task is still being typed there, and nothing goes ahead of that.
    const { task, at } = this.config(id).agentStart ?? {};
    if (task && !task.typed && task.terminal === agent) return later();
    // One that has only just been started, after a switch of its model say, would lose it.
    const justNow = Date.now() - (at ?? 0) < 20_000;
    return type(agent, justNow, "sent");
  }

  /**
   * Says something in the agent's terminal if this is a moment to, and says
   * whether it went in, and when. If no answer comes that isn't known, but asked
   * again as the same delivery it isn't typed twice: see guest/deliveries.ts.
   * Unless `unnoted` was called before.
   */
  async tell(id: string, text: string, as: string, unnoted: () => void): Promise<{ taken: boolean; at: number; /** It was typed before without its Enter, and nobody can tell whether it still stands there: it wasn't typed again. */ half?: boolean }> {
    const { taken, ago, half } = (await this.deliver<{ taken?: unknown; ago?: unknown; half?: unknown }>(id, "agent.tell", { text, delivery: as, terminal: this.agentTerminal(id) }, this.tellMs, unnoted)) ?? {};
    return { taken: taken === true, at: Date.now() - (typeof ago === "number" && ago > 0 ? ago : 0), ...(half === true ? { half: true } : {}) };
  }

  /**
   * Has the supervisor type something. If it can't write down that it did, it
   * says so and types nothing yet, and `unnoted` hears of it before it is asked
   * to type it all the same: without an answer to that, asking again could type
   * it twice.
   */
  private async deliver<T extends object>(id: string, method: string, p: object, ms: number, unnoted: () => void): Promise<T | undefined> {
    const got = await this.link(id).call<(T & { unnoted?: unknown }) | undefined>(method, { ...p, asks: this.asksAbout(id), careful: true }, ms);
    if (got?.unnoted !== true) return got;
    unnoted();
    return this.link(id).call<T | undefined>(method, { ...p, asks: this.asksAbout(id) }, ms);
  }

  /** The deliveries that may be asked about again. The supervisor remembers them until they are no longer named. */
  private asksAbout(id: string): string[] {
    const { queued, messages } = this.app.store;
    return [...queued.all().filter((m) => m.workspaceId === id).map(deliveryOf), ...new Set(messages.all().flatMap((m) => (m.to === id && m.sending ? [m.sending] : [])))];
  }

  /** The supervisor looks once more right before it types: it knows of a prompt first, and one that was just started may come up with one. False if it types the agent's task first, and nothing was typed. */
  private async typeTo(id: string, terminal: string, text: string, whenReady: boolean, force: boolean, as: string, unnoted: () => void): Promise<boolean> {
    // What the harness itself says: a question in the inbox is no prompt, and doesn't hide one either.
    const agent = this.live.get(id)?.agent;
    if (!force && agent && atPrompt(agent)) throw new AtPrompt(promptLine(agent), terminal);
    const got = await this.deliver<{ atPrompt?: { line?: unknown }; half?: unknown; stuck?: unknown; deferred?: unknown }>(id, "term.type", { id: terminal, text, whenReady, notAtPrompt: !force, delivery: as }, this.typeMs, unnoted);
    if (got?.deferred === true) return false;
    if (!got?.atPrompt) return true;
    const line = promptLine({ message: plain(got.atPrompt.line, 500) });
    throw got.half === true ? new HalfTyped(line, got.stuck === true) : new AtPrompt(line, terminal);
  }

  async readAgent(id: string, lines: number): Promise<string> {
    const agent = this.live.get(id)?.terminals.findLast((t) => t.kind === "agent");
    if (!agent) return "";
    return this.link(id).call<string>("term.read", { id: agent.id, lines });
  }

  /** The supervisor counts the changes every few seconds. This is for when they matter now. */
  async countChanges(id: string): Promise<void> {
    const s = await this.link(id).call<any>("repo.status", {}, 60_000);
    const files: any[] = Array.isArray(s?.files) ? s.files : [];
    const sum = (key: "additions" | "deletions") => files.reduce((n, f) => n + (Number(f?.[key]) || 0), 0);
    await this.changed(id, changesOf({ files: files.length, additions: sum("additions"), deletions: sum("deletions"), dirty: s?.dirty, ahead: s?.ahead, branch: s?.branch, head: s?.head, base: s?.base, rev: s?.rev }));
  }

  // ── Tests ─────────────────────────────────────────────────────────────

  private latestTests(id: string): TestRunSummary | undefined {
    const latest = this.app.store.testRuns.get(id)?.runs[0];
    if (latest) return testRunSummary(latest);
  }

  private keepTests(id: string, runs: TestRun[]): void {
    const cached = this.app.store.testRuns.get(id);
    this.app.store.testRuns.put({ ...cached, id, runs: runs.sort((a, b) => b.at - a.at).slice(0, TEST_HISTORY) });
    this.app.changed();
  }

  async listTests(id: string): Promise<TestList> {
    const project = this.app.project(this.config(id).projectId);
    const live = this.live.get(id);
    let command = project.testCommand ? { command: project.testCommand, guessed: false } : this.app.store.testRuns.get(id)?.command;
    if (!project.testCommand && live?.state === "running" && live.link?.hello?.testRuns) {
      try {
        const raw = await live.link.call<{ command?: unknown } | null>("tests.command", {}, 3000);
        const guess = typeof raw?.command === "string" ? raw.command.slice(0, TEST_COMMAND_LIMIT) : "";
        command = guess ? { command: guess, guessed: true } : undefined;
        const cached = this.app.store.testRuns.get(id);
        if (cached?.command?.command !== command?.command && this.live.has(id)) this.app.store.testRuns.put({ id, runs: cached?.runs ?? [], command });
      } catch { /* The last guess is still available if the workspace went away. */ }
    }
    return { runs: (this.app.store.testRuns.get(id)?.runs ?? []).map(testRunSummary), command };
  }

  getTest(id: string, run: string): TestRun {
    this.config(id);
    const found = this.app.store.testRuns.get(id)?.runs.find((old) => old.id === run);
    if (!found) throw new Error("That test run isn't available");
    return found;
  }

  async runTests(id: string, override?: string): Promise<TestRunSummary> {
    const project = this.app.project(this.config(id).projectId);
    const command = (override === undefined ? undefined : testCommand(override)) ?? project.testCommand;
    return this.testRequest(id, "tests.run", { command });
  }

  async cancelTest(id: string, run: string): Promise<TestRunSummary> {
    return this.testRequest(id, "tests.cancel", { run });
  }

  private async testRequest(id: string, method: string, params: object): Promise<TestRunSummary> {
    if (this.get(id).state !== "running") throw new Error("Start the workspace to run tests");
    const link = this.link(id);
    if (link.hello && !link.hello.testRuns) throw new Error("Restart the workspace to run tests");
    const run = testSummaryFrom(await link.call(method, params));
    if (!run) throw new Error("The workspace didn't return a test run");
    return run;
  }

  // ── Commits ────────────────────────────────────────────────────────────

  private gitArgv(id: string, program: "upload-pack" | "receive-pack"): string[] {
    const config = this.config(id);
    return this.app.hosts.engine(config.hostId).execArgv(names(id).main, ["git", "-c", "receive.denyCurrentBranch=refuse", program, "/workspace"]);
  }

  /** Bring the branch's commits into the mirror. With `everything`, uncommitted work too. */
  async collect(id: string, everything = false): Promise<{ ref: string; dirty: boolean; head: string }> {
    const config = this.config(id);
    const { dirty } = await this.link(id).call<{ dirty: boolean }>("repo.snapshot", {}, 5 * 60_000);
    const mirror = this.app.mirror(this.app.project(config.projectId));
    await mirror.fetchFrom(id, this.gitArgv(id, "upload-pack"), [
      { from: "HEAD", to: "head" },
      ...(everything ? [{ from: "refs/mindhead/snapshot", to: "snapshot" }] : []),
    ]);
    // Read from what arrived here, not from what the workspace says it sent.
    return { ref: `refs/mindhead/${id}/${everything ? "snapshot" : "head"}`, dirty: dirty === true, head: await mirror.resolve(`refs/mindhead/${id}/head`) };
  }

  /** Put one workspace's commits into another, as a remote branch. */
  async handOver(from: WorkspaceConfig, to: string): Promise<{ ref: string; commits: number }> {
    const { ref, head } = await this.collect(from.id);
    const mirror = this.app.mirror(this.app.project(from.projectId));
    const target = `refs/remotes/mindhead/${from.name}`;
    await mirror.sendTo(this.gitArgv(to, "receive-pack"), ref, target);
    return { ref: target, commits: await mirror.count(from.base, head) };
  }

  /** Tell a workspace what the origin has now. Its own branch stays as it is. */
  async sync(id: string): Promise<{ ref: string; commits: number; stale?: string }> {
    const project = this.app.project(this.config(id).projectId);
    const mirror = this.app.mirror(project);
    const { stale } = await this.app.origins.update(project);
    const { head } = await this.collect(id);
    const ref = `origin/${project.defaultBranch}`;
    await mirror.sendTo(this.gitArgv(id, "receive-pack"), `refs/heads/${project.defaultBranch}`, `refs/remotes/${ref}`);
    const newest = await mirror.resolve(`refs/heads/${project.defaultBranch}`);
    await this.link(id).call("repo.base", { base: newest });
    return { ref, commits: await mirror.count(head, newest), stale };
  }

  // ── Ending ─────────────────────────────────────────────────────────────

  private async halt(config: WorkspaceConfig): Promise<void> {
    this.unlink(config.id);
    const engine = this.app.hosts.engine(config.hostId);
    const n = names(config.id);
    await Promise.all([engine.stop(n.engine, 3), engine.stop(n.main, 5), ...(effectiveVms(config) !== "off" ? [engine.stop(n.vm, 5)] : [])]);
    await engine.stop(n.gate, 1);
  }

  /** One that is still starting doesn't get to its end first. Started again, it goes on from what is there. */
  async stop(id: string, /** Only for the restart that stops it itself. */ own?: Restarting): Promise<void> {
    const config = this.config(id);
    // Whoever else stops it in the middle of a restart wants it stopped: the restart ends there.
    if (this.restarting.get(id) !== own) this.endRestart(id, "stopped");
    this.callOff(id, "it is to be stopped");
    await this.exclusive(id, async () => {
      this.givenUp(id);
      this.update(id, { detail: "Stopping" });
      await this.halt(config);
      this.update(id, { state: "stopped", detail: undefined, agent: none(), terminals: [], ports: [], vitals: undefined, progress: undefined });
    });
  }

  /**
   * Starts it over in a newer image, if nothing is lost by that: its agent has
   * said itself that its turn is over, a while ago, and nothing else runs in
   * there. A harness that Mindhead can only watch from outside might be in the
   * middle of something quiet.
   */
  async refresh(id: string): Promise<boolean> {
    const live = this.live.get(id);
    const config = this.app.store.workspaces.get(id);
    if (!live || !config || !this.listens(id) || Date.now() - live.agent.since < this.idleMs) return false;
    // Images and containers of a nested engine take a while to come back, if they do.
    if (config.nested || effectiveVms(config) !== "off" || harnessOf(config.harness).status === "generic") return false;
    // Its first turn isn't over, whatever it looks like.
    if (config.agentStart?.fresh && config.prompt) return false;
    if (this.app.store.messages.all().some((m) => m.to === id)) return false;
    if ((await this.others(id)).length || !this.listens(id)) return false;
    await this.renew(id);
    return true;
  }

  /** What else runs in there, and would end if it were started over. */
  async others(id: string): Promise<string[]> {
    const asked = await this.link(id).call<string[]>("others", {}, 10_000).catch(() => undefined);
    // Its supervisor may be from before there was this question.
    const list = Array.isArray(asked) ? asked.map(String) : ["whatever else runs in it"];
    const config = this.config(id);
    return [...list, ...(config.nested ? ["its containers"] : []), ...(effectiveVms(config) !== "off" ? ["its virtual machines"] : [])];
  }

  /** Into the newest image now, whatever goes on in there. The conversation goes on. */
  async renew(id: string): Promise<void> {
    if (this.isRestarting(id)) throw new Error("That workspace is restarting");
    const { state, agent } = this.get(id);
    if (state === "creating" || state === "removing") throw new Error(`${this.config(id).name} is busy; try again in a moment`);
    if (state === "running") {
      this.app.store.workspaces.put({ ...this.config(id), restarting: true });
      await this.stop(id);
    }
    await this.start(id).finally(() => this.app.store.workspaces.get(id) && this.app.store.workspaces.put({ ...this.config(id), restarting: undefined }));
    if (state === "running" && (agent.state === "working" || agent.state === "waiting") && !agent.asks) this.app.messenger.tell(id, "Your container was started over in the middle of your work. Go on with what you were doing.");
  }

  /**
   * Take a workspace away. Its work is fetched first, uncommitted files
   * included, and stays in the mirror; if that isn't possible the workspace
   * stays, unless `force` says that it doesn't matter. One that is still
   * starting is called off, and if its agent was never started there is
   * nothing to save.
   */
  async remove(id: string, opts: Removal & { force?: boolean }): Promise<{ saved?: string }> {
    const config = this.config(id);
    const live = this.live.get(id)!;
    const asked = live.state;
    this.givenUp(id);
    this.endRestart(id, "removed");
    live.going = (live.going ?? 0) + 1;
    // Said at once, so that nobody takes it for one that starts, stopped or failed.
    if (live.rising) this.update(id, { state: "removing", detail: "Calling off its start", progress: undefined });
    this.callOff(id, "it is being removed");
    return this.exclusive(id, async () => {
      // Somebody else asked for the same, and was first.
      if (!this.app.store.workspaces.get(id)) return {};
      const before = live.state;
      const calledOff = before === "removing";
      const worked = hadAgent(this.config(id));
      let saved = live.kept;
      if (!opts.force && (worked || !calledOff)) {
        const down = before === "stopped" || calledOff;
        // Its container coming up is no restart to repair.
        live.saving = down;
        try {
          if (down && !live.link) {
            this.update(id, { detail: "Starting it once more to save its work" });
            await this.app.hosts.engine(config.hostId).start(names(id).main);
            this.connect(config, this.app.hosts.engine(config.hostId));
          }
          const link = this.link(id);
          if (down) await link.waitUp();
          if (link.hello?.ready || before === "running" || down) saved = (await this.collect(id, true)).ref;
        } catch (err) {
          // One whose agent was never started, or that never got as far as having code, has nothing to lose.
          const never = (!worked && (before === "error" || before === "stopped")) || (before === "error" && !(await this.hasCode(config)));
          if (!never) {
            if (down) await this.halt(config).catch(() => {});
            this.update(id, { detail: undefined, ...(down ? { state: "stopped" as const, agent: none(), terminals: [], ports: [], vitals: undefined } : {}) });
            throw new Error(`couldn't save its work, so it stays: ${err instanceof Error ? err.message : err}. Remove it with "force" to lose the work.`);
          }
        } finally {
          live.saving = false;
        }
      }
      live.kept = saved;
      this.update(id, { state: "removing", detail: "Removing" });
      this.unlink(id);
      try {
        const engine = this.app.hosts.engine(config.hostId);
        const n = names(id);
        await engine.remove(n.vm);
        await engine.remove(n.engine);
        await engine.remove(n.main);
        await engine.remove(n.gate);
        for (const volume of [n.code, n.home, n.store]) await engine.removeVolume(volume);
        await engine.removeNetwork(n.network);
      } catch (err) {
        if (!opts.force) {
          this.update(id, { state: "error", detail: err instanceof Error ? err.message : String(err) });
          throw err;
        }
      }
      this.app.forwards.forget(id);
      this.app.devices.forget(id);
      const task = this.app.store.tasks.all().find((t) => t.workspaceId === id || t.leaving?.includes(id));
      this.remember({ id, name: this.config(id).name, taskId: task?.id, by: opts.by, why: opts.why, at: Date.now(), state: calledOff ? asked : before, saved });
      this.app.store.workspaces.delete(id);
      this.app.store.testRuns.delete(id);
      this.app.skills.forgetWorkspace(id);
      this.app.store.prs.deleteWhere((pr) => pr.id === id || pr.id.startsWith(`${id}/`));
      this.app.store.messages.deleteWhere((m) => m.to === id);
      this.app.store.queued.deleteWhere((m) => m.workspaceId === id);
      this.app.store.settings.delete(`queue:${id}`);
      this.app.store.said.delete(id);
      this.app.store.settings.delete(`published:${id}`);
      this.app.store.settings.delete(`gate:${id}`);
      this.app.store.settings.delete(`gate-ssh:${id}`);
      this.app.sshKeys.forgetWorkspace(id);
      this.app.store.notes.deleteWhere((note) => note.workspaceId === id);
      this.app.store.inbox.deleteWhere((item: InboxItem) => item.workspaceId === id || item.to === id);
      this.live.delete(id);
      this.app.origins.forget(id);
      this.app.changed();
      return { saved };
    }).finally(() => {
      live.going!--;
      // It stays after all, and a restart that was lined up may have waited for this.
      if (!live.going && this.app.store.workspaces.get(id)) this.afterTurn(id);
    });
  }

  private async hasCode(config: WorkspaceConfig): Promise<boolean> {
    const { code, stderr } = await this.app.hosts.engine(config.hostId).exec(["volume", "inspect", names(config.id).code], { allowFailure: true, timeoutMs: 30_000 });
    // One that didn't answer has said nothing about it.
    return code === 0 || !isMissing(stderr);
  }

  closeAll(): void {
    this.failed.stop();
    // What is called off below ends when the store is closed already.
    this.onBroughtUp = this.onRemoved = undefined;
    clearTimeout(this.vitalsTimer);
    for (const [id, live] of this.live) {
      // Not a failure: the next Mindhead goes on with it.
      live.starts?.abort(new Error("Mindhead was ended"));
      this.unlink(id);
    }
  }
}

/** What an agent is told that was started without the conversation it had. An orchestrator hears the same in its own words: see `opening`. */
const LOST = 'You were at work here before, and that conversation is lost. Your task was typed to you then and isn\'t typed again. The history of your branch and its changes show what was done; if that doesn\'t tell you what is left, ask with "mindhead ask".';

function none(): Live["agent"] {
  return { state: "none", since: Date.now() };
}

/** Was its agent ever started? If not, there is no work of its in there. */
export function hadAgent({ launchedAt, agentStart }: Pick<WorkspaceConfig, "launchedAt" | "agentStart">): boolean {
  return !!(launchedAt || agentStart);
}

/** Waits for a job until it is called off. What becomes of the job after that is nobody's concern. */
function unless<T>(signal: AbortSignal, job: Promise<T>): Promise<T> {
  const off = Promise.withResolvers<never>();
  const call = () => off.reject(signal.reason);
  if (signal.aborted) call();
  else signal.addEventListener("abort", call, { once: true });
  return Promise.race([off.promise, job]).finally(() => signal.removeEventListener("abort", call));
}

function fresh(state: Workspace["state"], detail?: string): Live {
  return { state, stateAt: Date.now(), detail, agent: none(), terminals: [], ports: [] };
}

/** What the workspace met when it asked its engine. */
function seenFromInside({ open, error, ms }: EngineAnswer): string {
  if (open === undefined) return "The workspace doesn't say what it saw (its image is an older one).";
  return `Seen from the workspace: ${open ? "something listened on the engine's port, but gave no good answer" : "nothing listened on the engine's port"}${ms === undefined ? "" : `, for ${took(ms)}`}.${error ? ` Its last try: ${error}` : ""}`;
}

async function scanDevices(engine: Engine, name: string): Promise<DeviceScan> {
  let unavailable = "no scan output";
  let partial = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await engine.exec(["exec", name, "/bin/sh", "-c", deviceScan], { timeoutMs: 15_000, allowFailure: true });
      if (result.code === 0 && result.stdout.trim()) return partial + result.stdout;
      // Even an incomplete scan can reveal an unexpected device.
      for (const row of result.stdout.split("\n")) {
        if (/^[0-9a-f]+ [0-9a-f]+:[0-9a-f]+ \//.test(row)) partial += row + "\n";
      }
      unavailable = result.code ? "device scan exited with code " + result.code : "no scan output";
    } catch (err) {
      unavailable = err instanceof Error && /timed? out|timeout/i.test(err.message) ? "device scan timed out" : "could not run the device scan";
    }
  }
  return { unavailable, partial };
}

function recoveredGrant(label?: string): WorkspaceConfig["kvm"] {
  try {
    const grant = JSON.parse(label ?? "");
    if (grant.ok === true && (grant.gid === undefined || validGid(grant.gid))) return { ok: true, gid: grant.gid };
    if (grant.ok === false && typeof grant.reason === "string") return { ok: false, reason: plain(grant.reason, 300).replace(/\s+/g, " ") };
  } catch { /* Older containers have no grant label. */ }
  return { ok: false, reason: "no valid KVM grant on the VM container" };
}

function describeFailure(report: AuditReport): string {
  const failed = report.containers.flatMap((c) => c.checks.filter((check) => !check.ok).map((check) => `${c.role}: ${check.label} (${check.found})`));
  return `the isolation check failed, so no agent was started: ${failed.join("; ")}`;
}

/** Where a sign-in by hand would show up, for a harness whose files can be shared as they are. */
function ownLogin(h: Harness): { file: string; ready: string } | undefined {
  const [id] = Object.entries(accountsOf(h)).find(([, how]) => "files" in how) ?? [];
  const spec = id ? providers().get(id)?.account : undefined;
  return spec?.ready && spec.files[0] ? { file: spec.files[0], ready: spec.ready } : undefined;
}
