/**
 * What an agent may ask of Mindhead, through the `mindhead` command in its
 * workspace.
 *
 * The caller is known by its link and can't claim to be another. It only
 * ever reaches the workspaces it made itself, and those never get more than
 * it has: same host, same network access, containers only if it has them.
 *
 * A project's orchestrator uses the same commands, but what it starts are
 * tasks that Mindhead runs for it (orchestrators.ts), on the hosts and
 * harnesses a person picked. It never waits in a command: answers and
 * results are told to it.
 */

import { vmStatus } from "../shared/vms.ts";
import { crewOf, type Crew, type InboxItem, type ProjectConfig, type ProviderUsage, type Workspace, type WorkspaceConfig } from "../shared/types.ts";
import { doing, since } from "../shared/adopted.ts";
import { attemptLines, reasonLines } from "../shared/attempts.ts";
import { expectLine, expectShort } from "../shared/expect.ts";
import { fromWorkspace, historyLines } from "../shared/history.ts";
import { nowOf, nowParts } from "../shared/now.ts";
import { ledTo } from "../shared/origin.ts";
import { problemsOf } from "../shared/problems.ts";
import { withoutControls } from "../shared/plain.ts";
import { AtPrompt } from "../shared/prompt.ts";
import { noteBeside, removalLine } from "../shared/removals.ts";
import { skillOrigin } from "../shared/skills.ts";
import { signalsOf, tripped } from "../shared/signals.ts";
import { biasHint, usageLine } from "../shared/usage.ts";
import { wideLine } from "../shared/wide.ts";
import { allowedOf, modelsFor, usualModel } from "./allowed.ts";
import type { Controller } from "./controller.ts";
import { canAnswer, harness } from "./harnesses.ts";
import { quote } from "./messenger.ts";
import { findModels } from "./model-search.ts";
import { split } from "./models.ts";
import { newId, slug } from "./names.ts";
import { skillsOf } from "./orchestrators.ts";
import { services } from "./providers.ts";
import { VERSION } from "../version.ts";
import { isPublic, PublicSkills } from "./public-skills.ts";
import { checkBranch } from "./repos.ts";
import { findSkills, showSkill } from "./skill-search.ts";
import { skillList } from "./skills.ts";
import { SKILL_ID_MAX } from "../shared/skills.ts";

const MAX_CHILDREN = 8;
const MAX_DEPTH = 3;
/** How long one question may hang before the caller asks again. */
const POLL_MS = 20_000;
/** An agent that is idle this long without a report is done. */
const SETTLED_MS = 4000;

function text(value: unknown, what: string, max = 100_000): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${what} is missing`);
  if (value.length > max) throw new Error(`${what} is too long`);
  return value;
}

const NO_SKILLS = "only the project's orchestrator gives skills to the agents it starts, and you aren't it. Say what the agent needs to know in its task";

/** An agent can't go to another's terminal, but it can read it, and type there on purpose. */
const orForce = <T>(name: string, sending: Promise<T>): Promise<T> => sending.catch((err) => {
  throw err instanceof AtPrompt ? new Error(`${name} waits at a prompt in its terminal${err.line ? `, which says:\n${quote(err.line)}\n` : ". "}Enter could answer that, so nothing was typed. Look with "mindhead read ${name}". To type your text there all the same, add --force`) : err;
});

const optional = (value: unknown, what: string, max = 200) => (value === undefined || value === null || value === "" ? undefined : text(value, what, max));

export class AgentApi {
  /** Questions somebody holds a command open for, and when that was last so. */
  private readonly listening = new Map<string, number>();
  /** Those it was closed for. A poll may still be under way here. */
  private readonly gone = new Set<string>();

  constructor(private readonly app: Controller) {}

  isListening(itemId: string): boolean {
    return !this.gone.has(itemId) && Date.now() - (this.listening.get(itemId) ?? 0) < 4000;
  }

  async handle(callerId: string, command: string, p: any): Promise<unknown> {
    const caller = this.app.workspaces.config(callerId);
    if (command === "status" && caller.vms && caller.vms !== "off") await this.app.workspaces.checkVm(caller).catch(() => {});
    if (caller.role === "orchestrator") {
      const own = await this.lead(caller, command, p);
      if (own !== undefined) return own;
    }
    switch (command) {
      case "status": return this.status(caller);
      case "spawn": return this.spawn(caller, p);
      case "ls": return this.children(caller).filter((c) => !c.archivedAt).map((c) => brief(this.app.workspaces.get(c.id)));
      case "read": return { text: await this.app.workspaces.readAgent(this.child(caller, p.name).id, Math.min(Number(p.lines) || 80, 1000)) };
      case "diff": return this.app.workspaces.link(this.child(caller, p.name).id).call("repo.diff", {});
      case "take": return this.app.workspaces.handOver(this.child(caller, p.name), caller.id);
      case "wait": return this.wait(caller, p.name);
      case "send": {
        const child = this.child(caller, p.name);
        const from = Date.now();
        const how = await orForce(child.name, this.app.queue.say(child.id, text(p.text, "the text"), "agent", p.force === true));
        // What it said before is about the previous task.
        this.settle((i) => i.kind === "report" && i.workspaceId === child.id && i.at <= from, "superseded");
        return { how };
      }
      case "rm": {
        const child = this.child(caller, p.name);
        const later = this.app.workspaces.lingers(child.id);
        const removal = this.app.workspaces.remove(child.id, { by: "agent", why: "with mindhead rm" });
        // Its start has to be called off first, and nobody is to wait for that. Only a failure is news then.
        if (later) void removal.catch((err) => this.app.messenger.tell(caller.id, `${child.name} couldn't be removed:\n${quote(err instanceof Error ? err.message : String(err), 1500)}\nIt is still there; see "mindhead ls".`));
        else await removal;
        return later ? { later } : {};
      }
      case "report": {
        // Whoever reads the report wants to know how much there is to look at.
        await this.app.workspaces.countChanges(caller.id).catch(() => {});
        this.post(caller, "report", text(p.body, "the summary", 20_000), caller.parentId ?? "user");
        return {};
      }
      case "ask": return { id: this.post(caller, "ask", text(p.question, "the question", 20_000), caller.parentId ?? "user").id };
      case "answered": return this.answered(caller, String(p.id));
      case "later": {
        // It stops waiting. From here on the answer has to be told.
        const item = this.app.store.inbox.get(String(p.id));
        if (!item || item.workspaceId !== caller.id) throw new Error("there is no such question of yours");
        this.listening.delete(item.id);
        this.gone.add(item.id);
        return { answer: item.answer };
      }
      case "inbox":
        return this.app.store.inbox.all()
          .filter((i) => i.to === caller.id && i.kind === "ask" && i.answeredAt === undefined)
          .map((i) => ({ id: i.id, from: this.app.orchestrators.nameOf(i.workspaceId) ?? "an agent", body: i.body }));
      case "answer": {
        const item = this.app.store.inbox.get(String(p.id));
        if (!item || item.to !== caller.id || item.kind !== "ask") throw new Error("there is no such question for you");
        this.app.answer(item.id, text(p.answer, "the answer", 20_000));
        return {};
      }
      case "publish": return this.publish(caller, p);
      case "devices": return this.app.devices.of(caller.id);
      case "ssh-keys": return this.app.sshKeys.of(caller);
      case "sync": return this.app.workspaces.sync(caller.id);
      case "skill.find":
      case "skill.show":
      case "assess":
      case "skills": throw new Error("only the project's orchestrator picks skills, and you aren't it. You have those that a person or the orchestrator gave you");
      case "models":
      case "show":
      case "accept":
      case "retry":
      case "restart": throw new Error(`"mindhead ${command}" is for a project's orchestrator, and you aren't it`);
    }
    throw new Error(`unknown command ${command}`);
  }

  /** What is different for the orchestrator. Undefined means: like for everybody. */
  private async lead(caller: WorkspaceConfig, command: string, p: any): Promise<unknown> {
    const { orchestrators, store, workspaces } = this.app;
    const { projectId } = caller;
    const task = () => orchestrators.task(projectId, p.name);
    switch (command) {
      case "status":
        if (p.problems === true) return { problems: problemsOf(orchestrators.tasks(projectId), workspaces.all(), caller.id, Date.now()).map((x) => x.text) };
        this.app.logins.checkModels(projectId);
        return this.crewStatus(caller);
      case "spawn": {
        const { names, picked } = await this.picked(projectId, p.skills);
        const list = Array.isArray(p.after) ? p.after.map(String) : [];
        this.app.logins.checkModels(projectId);
        const made = orchestrators.plan(caller, {
          brief: text(p.prompt, "the task"), name: optional(p.name, "the name"), after: list, because: Array.isArray(p.because) ? p.because.map(String) : [], why: p.why === undefined || p.why === null ? undefined : String(p.why), harness: optional(p.harness, "the harness"),
          model: optional(p.model, "the model"), host: optional(p.host, "the host"), from: !p.from || p.from === "here" ? undefined : text(p.from, "the branch", 200),
          expect: p.expect === undefined || p.expect === null ? undefined : Number(p.expect), skills: names, publicSkills: picked,
        });
        return { task: made.name, skills: skillsOf(made), stands: orchestrators.canStart(made) ? "starts right away" : orchestrators.stands(made), dirty: !made.from && workspaces.get(caller.id).changes?.dirty === true, paused: orchestrators.isPaused(caller), note: joined(PublicSkills.lost((picked ?? []).map((x) => x.skill), made), orchestrators.advice(made, !!(p.model || p.harness))) };
      }
      case "models": return findModels(this.app, projectId, text(p.query, "what to look for", 300), optional(p.harness, "the harness"));
      case "skill.find": return findSkills(this.app, projectId, text(p.query, "what to look for", 300));
      case "skill.show": return showSkill(this.app, projectId, text(p.name, "the skill name", SKILL_ID_MAX));
      case "skills": return [...this.app.skills.library(), ...this.app.publicSkills.listed(projectId)];
      case "assess": return { told: await this.app.assessments.ask(projectId, text(p.skill, "the skill", SKILL_ID_MAX), { harness: optional(p.harness, "the harness"), model: optional(p.model, "the model") }) };
      case "ls": {
        const hosts = new Map(this.app.hosts.all().map((h) => [h.id, h.name]));
        const others = workspaces.all().filter((w) => w.projectId === projectId && w.id !== caller.id && w.parentId !== caller.id && !w.archivedAt);
        const all = orchestrators.tasks(projectId);
        return {
          tasks: all.map((t) => {
            const w = t.workspaceId && store.workspaces.get(t.workspaceId) ? workspaces.get(t.workspaceId) : undefined;
            return { name: t.name, workspace: w && w.name !== t.name ? w.name : undefined, adopted: !!t.adopted, stands: orchestrators.stands(t), agent: w && t.state === "running" ? doing(w) : undefined, expect: expectShort(t), signals: tripped(signalsOf(t, w, all)).length || undefined, harness: t.harness, host: w && hosts.get(w.hostId), brief: t.brief.split("\n")[0]!.slice(0, 80), because: t.because, why: t.why, now: p.now === true && t.state === "running" ? rightNow(w).join(" · ") || undefined : undefined, wide: p.wide === true ? wideLine(t, w, (id) => hosts.get(id)) : undefined };
          }),
          others: others.map((w) => ({ name: w.name, branch: w.branch, state: w.state === "running" ? w.agent.state : w.state, brief: (w.prompt ?? "").split("\n")[0]!.slice(0, 80), now: p.now === true ? rightNow(w).join(" · ") || undefined : undefined })),
        };
      }
      case "show": {
        const t = task();
        const removed = orchestrators.removalOf(t);
        const w = t.workspaceId && store.workspaces.get(t.workspaceId) ? workspaces.get(t.workspaceId) : undefined;
        const open = store.inbox.all().filter((i) => i.workspaceId === t.workspaceId && i.kind === "ask" && i.answeredAt === undefined);
        const hosts = new Map(this.app.hosts.all().map((h) => [h.id, h.name]));
        // Empty says that nothing stands out, which only holds where the supervisor has said what it saw.
        // A line with a command or an error in it has the workspace's words, so it is quoted like the rest of them.
        const lines = tripped(signalsOf(t, w, orchestrators.tasks(projectId))).map((s) => (s.evidence.command || s.evidence.error ? quote(s.text) : s.text));
        const signals = lines.length || (t.state === "running" && w?.state === "running" && w.vitals) ? lines : undefined;
        const attempts = attemptLines(t, (id) => hosts.get(id)).map(({ line, more }) => (more && more !== reasonLines(t.note ?? "")[1] ? `${line}\n${quote(more, 1500)}` : line));
        // A line for each entry, and each entry is on one line.
        const history = p.history === true ? historyLines(t, { hostName: (id) => hosts.get(id), now: Date.now() }).map((line, i) => (fromWorkspace(t.history![i]!) ? quote(line) : line)) : undefined;
        return { attempts, history, entries: t.history?.length ?? 0, task: t.name, name: orchestrators.called(t), stands: orchestrators.stands(t), after: t.after, because: t.because, why: t.why, ledTo: ledTo(t.name, orchestrators.tasks(projectId)), harness: t.harness, model: t.model, skills: skillsOf(t), origins: t.publicSkills?.map(skillOrigin), assessments: t.publicSkills && this.app.assessments.report(projectId, t.publicSkills), lacking: t.lacking && Object.entries(t.lacking).map(([id, why]) => quote(`${id}: ${why}`)), expect: expectLine(t), now: t.state === "running" ? rightNow(w) : undefined, signals, note: noteBeside(t.note, removed), removed: removed && removalLine(removed),
          workspace: w && `Its workspace is ${w.name} (${w.id}): ${doing(w)}, on ${this.app.hosts.config(w.hostId).name}, made ${since(w.createdAt)}.`,
          adopted: t.adopted && `Mindhead adopted it ${since(t.adopted.at)}, with the workspace ${t.adopted.from}: ${t.adopted.because}.`,
          brief: t.brief, report: t.report, questions: open.map((i) => ({ id: i.id, body: i.body })) };
      }
      case "read": return orchestrators.with(task(), async (w) => ({ text: await workspaces.readAgent(w.id, Math.min(Number(p.lines) || 80, 1000)) }));
      case "diff": return orchestrators.with(task(), (w) => workspaces.link(w.id).call("repo.diff", {}));
      case "take": return orchestrators.with(task(), (w) => workspaces.handOver(w, caller.id));
      case "send": return orForce(task().name, orchestrators.send(task(), text(p.text, "the text"), p.force === true)).then((how) => ({ how }));
      // With what is left to do, so that it notices when that is nothing.
      case "accept": return orchestrators.accept(caller, task(), { merge: p.merge !== false, anyway: p.anyway === true });
      case "retry": {
        this.app.logins.checkModels(projectId);
        const { names, picked } = await this.picked(projectId, p.skills);
        const t = task();
        const before = picked?.map((x) => x.skill) ?? t.publicSkills ?? [];
        const later = !!t.workspaceId && workspaces.lingers(t.workspaceId);
        const next = await orchestrators.retry(caller, t, { harness: optional(p.harness, "the harness"), model: optional(p.model, "the model"), host: optional(p.host, "the host"), skills: names, publicSkills: picked });
        return { skills: skillsOf(next), ...(later ? { later } : {}), stands: orchestrators.stands(next), note: joined(PublicSkills.lost(before, next), orchestrators.advice(next, !!(p.model || p.harness || t.model))) };
      }
      case "restart": {
        if (p.host !== undefined && p.host !== null) throw new Error('a workspace can\'t be moved to another host yet; "mindhead retry --host" starts it over there');
        if (p.cancel === true) {
          orchestrators.cancelRestart(caller, task());
          return { cancelled: true };
        }
        this.app.logins.checkModels(projectId);
        const { names, picked } = await this.picked(projectId, p.skills);
        const t = task();
        const [toHarness, toModel] = [optional(p.harness, "the harness"), optional(p.model, "the model")];
        const copies = names && t.workspaceId && this.app.store.workspaces.get(t.workspaceId)?.skillCopies?.length;
        const next = await orchestrators.restart(caller, t, { harness: toHarness, model: toModel, skills: names, publicSkills: picked, force: p.force === true });
        const lost = picked && PublicSkills.lost(picked.map((x) => x.skill), { publicSkills: picked.map((x) => x.skill).filter((s) => next.runs.skills?.includes(s.id)) });
        // It gets what it asked for all the same, and hears if that service has no room.
        const advice = toHarness || toModel ? orchestrators.advice({ ...t, harness: next.runs.harness, model: next.runs.model }, true, (flags) => `For another: mindhead restart ${t.name} ${flags}`) : undefined;
        return { ...next, name: t.name, note: joined(lost, copies ? "The new skill list replaces all personal copies too." : undefined, advice) };
      }
      case "rm": return orchestrators.drop(task(), optional(p.why, "the reason", 2000) ?? "The orchestrator dropped it").then(({ later }) => ({ ...(later ? { later } : {}), left: orchestrators.left(projectId) }));
      case "wait": throw new Error("you don't have to wait: end your turn, and Mindhead tells you when something happens");
      // Goes on by itself: the answer is told.
      case "ask": return { later: true, id: this.post(caller, "ask", text(p.question, "the question", 20_000), "user").id };
      case "answer": {
        // By the question, or by whose it is when there's only one.
        const mine = store.inbox.all().filter((i) => i.to === caller.id && i.kind === "ask" && i.answeredAt === undefined);
        const named = store.tasks.all().find((t) => t.projectId === projectId && t.name === p.id)?.workspaceId;
        const item = mine.find((i) => i.id === p.id) ?? mine.find((i) => named && i.workspaceId === named);
        if (!item) throw new Error("there is no such open question; see mindhead inbox");
        this.app.answer(item.id, text(p.answer, "the answer", 20_000));
        return {};
      }
      case "publish": {
        const answer = await (p.name ? orchestrators.with(task(), (w) => this.publish(w, p, caller)) : this.publish(caller, p, caller));
        return "id" in answer ? { later: true, id: answer.id } : answer;
      }
    }
    return undefined;
  }

  /** The skills it names: the library's by name, and the public ones as they are in their repositories now. */
  private async picked(projectId: string, value: unknown) {
    const all = skillList(value);
    return { names: all?.filter((id) => !isPublic(id)), picked: all && await this.app.publicSkills.pick(projectId, all) };
  }

  private crewStatus(caller: WorkspaceConfig) {
    const project = this.app.project(caller.projectId);
    const crew = crewOf(project);
    const { harness: _h, startedBy: _s, workspace: _w, ...rest } = this.status(caller);
    const running = this.app.workspaces.all().filter((w) => w.state === "running" || w.state === "creating");
    return {
      you: "the orchestrator",
      ...rest,
      ...this.keyless(caller, crew),
      agents: {
        atTheSameTime: crew.atOnce,
        startsBeforeAPause: crew.startLimit || "no limit",
        notesOnModelsFrom: this.app.about.at ? new Date(this.app.about.at).toISOString().slice(0, 10) : `Mindhead ${VERSION}`,
        harnesses: crew.harnesses.map((id) => this.harnessStatus(crew, project, id)),
        hosts: this.app.hosts.all().filter((h) => crew.hosts.includes(h.id)).map((h) => ({ name: h.name, state: h.state, cpus: h.facts?.cpus, memoryGb: h.facts && Math.round(h.facts.memoryBytes / 2 ** 30), agentsThere: running.filter((w) => w.hostId === h.id).length, startingThere: h.starting, startsFailedLastHour: h.startsFailed,
          ...(project.defaults.vms === "kvm" || caller.vms === "kvm" ? { virtualMachines: vmStatus({ vms: "kvm", kvm: h.facts?.kvm ?? { ok: false, reason: "host hasn't probed KVM" } }) } : {}),
        })),
        publicSkills: {
          setting: crew.publicSkills,
          means: { off: "you can't give any", ask: "the person approves each before an agent gets it; its task waits, and others go on", allow: "you can give any skill of these repositories" }[crew.publicSkills],
          ...(crew.publicSkills === "off" ? {} : { repositories: this.app.store.skillRepos.all().filter((r) => r.projects.includes(project.id)).map((r) => r.id) }),
          ...(this.app.assessments.on(project.id) ? { assessment: this.assessmentStatus(project.id, crew) } : {}),
        },
        ...(crew.paused ? { paused: crew.paused === "limit" ? `after ${crew.startLimit || "many"} starts in a row; a person has to say that it may go on` : "by a person" } : {}),
      },
    };
  }

  /** Where nobody gets the project's SSH keys, if that isn't the same on all of its hosts. */
  private keyless(caller: WorkspaceConfig, crew: Crew): { noSshKeysOn?: string[] } {
    if (!this.app.sshKeys.all().some((k) => k.projects.includes(caller.projectId))) return {};
    const hosts = this.app.store.hosts.all().filter((h) => h.id === caller.hostId || crew.hosts.includes(h.id));
    const off = hosts.filter((h) => h.logins === false);
    return off.length && off.length < hosts.length ? { noSshKeysOn: off.map((h) => h.name) } : {};
  }

  /** Who looks public skills over, and who else could. */
  private assessmentStatus(projectId: string, crew: Crew) {
    const { assessments } = this.app;
    let by: string;
    try { by = assessments.who(assessments.assessor(projectId)); } catch (err) { by = err instanceof Error ? err.message : String(err); }
    return {
      means: `a model looks each content over before ${crew.publicSkills === "ask" ? "the person is asked" : "an agent gets it, and the person is asked about any where it finds something or fails"}`,
      ...(crew.assessor ? { by, fixed: "by the person" } : { unlessYouPick: by, canAssess: crew.harnesses.filter(canAnswer) }),
    };
  }

  /** One harness that an orchestrator's agents may use. With a list of models from the person, only those are named, and the one they start with is one of them. */
  private harnessStatus(crew: Crew, project: ProjectConfig, id: string) {
    const h = harness(id);
    const works = this.app.hosts.all().some((host) => crew.hosts.includes(host.id) && this.app.logins.can({ harness: id, projectId: project.id, hostId: host.id }));
    const at = { harness: id, projectId: project.id, hostId: crew.hosts[0]! };
    const { list, many } = this.app.logins.models(at);
    const paid = { account: "with an account. Most are plans with limits, and then the prices below don't count", key: "by use, at the prices below" }[this.app.logins.paidWith(at) ?? "" as "key"];
    const model = usualModel(this.app, project, crew, id, at.hostId);
    const allowed = allowedOf(crew, id);
    // One that a person allowed by its name isn't in the list that the logins give.
    const all = allowed ? allowed.map((m) => list.find((x) => x.id === m) ?? { id: m, name: m, of: split(m).provider?.name ?? "", note: this.app.logins.told(id, m) }) : list;
    const models = all.filter((m) => !this.app.logins.unlisted(project.id, m.id));
    const hidden = all.length - models.length;
    const usage = this.harnessUsage(crew, project, id);
    return { id, name: h.name, ...(h.about ? { about: h.about } : {}), ...(id === crew.harnesses[0] ? { default: true } : {}), ...(works || model ? {} : { signedIn: false }), ...(paid ? { paid } : {}), ...(model ? { model } : {}), ...(models.length ? { models: Object.fromEntries(models.map((m) => [m.id, m.note ?? `${m.of ? `At ${m.of}. ` : ""}Mindhead knows nothing more about it.`])) } : {}), ...(hidden ? { notShown: `${hidden} of the ${all.length} models allowed here: the project's key may not allow ${hidden === 1 ? "it" : "them"}` } : {}), ...(many && !allowed ? { more: many, toFindOne: `mindhead models "<words>" --harness ${id}` } : {}), ...(Object.keys(usage).length ? { usage } : {}) };
  }

  /** What is known about the services that would serve this harness: a line for each, with how many agents are at work on it. */
  private harnessUsage(crew: Crew, project: ProjectConfig, id: string): Record<string, string> {
    const hostId = crew.hosts[0]!;
    const by = new Map<string, { usage: ProviderUsage; models: string[] }>();
    for (const model of modelsFor(this.app, project, crew, id, hostId)) {
      const usage = this.app.usageFor({ harness: id, model, projectId: project.id, hostId });
      if (!usage) continue;
      const there = by.get(usage.provider) ?? { usage, models: [] };
      there.models.push(model);
      by.set(usage.provider, there);
    }
    // What is at work on a service is load on its plan, whoever's agents they are.
    const busy = this.app.workspaces.all().filter((w) => w.state === "running" && (w.agent.state === "working" || w.agent.state === "waiting"));
    return Object.fromEntries([...by].map(([provider, { usage, models }]) => {
      const name = services().get(provider)?.name ?? provider;
      // With one service for the harness there is nothing to tell apart. With several, which models are on which.
      const named = models.filter((m) => !m.includes("<") && m !== provider).map((m) => (m.startsWith(`${provider}/`) ? m.slice(provider.length + 1) : m));
      const which = by.size > 1 && named.length ? ` (${named.length > 3 ? `${named.length} models` : named.join(", ")})` : "";
      const n = busy.filter((w) => this.app.usage.serving(w)?.id === provider).length;
      return [`${name}${which}`, `${usageLine(usage)}; ${n} agent${n === 1 ? "" : "s"} running or waiting on it${biasHint(usage)}`];
    }));
  }

  private status(caller: WorkspaceConfig) {
    const project = this.app.project(caller.projectId);
    const parent = caller.parentId ? this.app.store.workspaces.get(caller.parentId) : undefined;
    const sshKeys = this.app.sshKeys.of(caller);
    return {
      workspace: caller.name,
      project: project.name,
      branch: caller.branch,
      startedFrom: project.defaultBranch,
      harness: caller.harness,
      ...(caller.model ? { model: caller.model } : {}),
      startedBy: parent?.role ? "the project's orchestrator" : caller.parentId ? (parent?.name ?? "an agent whose workspace is gone") : "a person",
      virtualMachines: vmStatus(this.app.workspaces.get(caller.id)),
      containers: caller.nested ? "docker, podman and docker compose work" : "not available here",
      network: caller.egress.mode === "open" ? "open" : caller.egress.mode === "public" ? "public internet only, through the proxy in the environment" : { onlyThroughProxyTo: caller.egress.allow, plus: "what the harness and the common package registries need" },
      publish: { ask: "somebody has to approve it", allow: "allowed", deny: "not allowed" }[project.publish],
      limits: caller.limits,
      ...(sshKeys.length ? { sshKeys } : {}),
    };
  }

  private async spawn(caller: WorkspaceConfig, p: any) {
    const prompt = text(p.prompt, "the task");
    if (p.skills !== undefined && p.skills !== null) throw new Error(NO_SKILLS);
    if (caller.parentId && this.app.store.workspaces.get(caller.parentId)?.role) throw new Error("the project's orchestrator decides which agents are started. Do this yourself, or tell it with mindhead ask or mindhead report that the task should be split");
    if (this.children(caller).filter((c) => !c.archivedAt).length >= MAX_CHILDREN) throw new Error(`you have ${MAX_CHILDREN} workspaces already; remove one with "mindhead rm" first`);
    let depth = 1;
    for (let at = caller.parentId; at; at = this.app.store.workspaces.get(at)?.parentId) depth++;
    if (depth >= MAX_DEPTH) throw new Error("agents this far down can't start more agents");

    let base: string | undefined;
    if (!p.from || p.from === "here") {
      const { head, dirty } = await this.app.workspaces.collect(caller.id);
      if (dirty) throw new Error("you have uncommitted changes, which the new agent would not see: commit them first, or start from another branch with --from");
      base = head;
    } else base = text(p.from, "the branch", 200);

    const made = await this.app.workspaces.create({
      projectId: caller.projectId,
      hostId: caller.hostId,
      harness: p.harness ? String(p.harness) : caller.harness,
      // One like itself, unless it says something else.
      model: p.model ? String(p.model) : !p.harness || p.harness === caller.harness ? (caller.model ?? "") : undefined,
      name: p.name ? String(p.name) : undefined,
      base,
      prompt: `${prompt}\n\n(Another agent gave you this task. Commit your work, then run: mindhead report "<what you did and how you checked it>". If you need a decision, run: mindhead ask "<question>".)`,
      nested: caller.nested,
      vms: caller.vms ?? "off",
      egress: caller.egress,
      limits: caller.limits,
      image: caller.image,
      parentId: caller.id,
    });
    return brief(made);
  }

  private async wait(caller: WorkspaceConfig, name: unknown) {
    const child = this.child(caller, name);
    const deadline = Date.now() + POLL_MS;
    while (Date.now() < deadline) {
      const open = this.app.store.inbox.all().filter((i) => i.workspaceId === child.id && i.answeredAt === undefined);
      const report = open.find((i) => i.kind === "report");
      if (report) {
        this.app.answer(report.id, "read");
        return { name: child.name, state: "finished", report: report.body };
      }
      const question = open.find((i) => i.kind === "ask");
      if (question) return { name: child.name, state: "waiting", question: { id: question.id, body: question.body } };

      const now = this.app.workspaces.get(child.id);
      if (now.state === "error" || now.state === "stopped") return { name: child.name, state: now.state, message: now.detail };
      const settled = Date.now() - now.agent.since > SETTLED_MS;
      if (now.state === "running" && settled && ["idle", "waiting", "exited"].includes(now.agent.state)) {
        return { name: child.name, state: now.agent.state, message: now.agent.message ?? `It said nothing; look with: mindhead read ${child.name}` };
      }
      await this.app.nextChange(1000);
    }
    return { pending: true };
  }

  private async answered(caller: WorkspaceConfig, id: string) {
    const deadline = Date.now() + POLL_MS;
    while (Date.now() < deadline) {
      const item = this.app.store.inbox.get(id);
      if (!item || item.workspaceId !== caller.id) throw new Error("there is no such question of yours");
      if (item.answeredAt !== undefined) {
        this.listening.delete(id);
        return { answer: item.answer ?? "" };
      }
      this.listening.set(id, Date.now());
      await this.app.nextChange(1000);
    }
    return { pending: true };
  }

  /** `by`: the orchestrator, when it asks for this, for itself or for one of its agents. */
  private async publish(caller: WorkspaceConfig, p: any, by?: WorkspaceConfig): Promise<{ id: string } | { done: true; message: string }> {
    const project = this.app.project(caller.projectId);
    const title = p.title ? text(p.title, "the title", 300) : undefined;
    const body = p.body ? text(p.body, "the body", 60_000) : undefined;
    if (project.publish === "deny") throw new Error("this project doesn't let agents publish");
    // Only under Mindhead's own prefix: which branches there are is a person's business.
    const wanted = by && p.branch ? checkBranch(`mindhead/${slug(text(p.branch, "the branch", 200).replace(/^mindhead\//, ""))}`) : undefined;
    if (project.publish === "allow") return { done: true, message: (await this.app.publish(caller.id, { title, body, branch: wanted })).message };
    // A person decides, also for an agent that another agent started.
    // What they decide about is this commit, not whatever is there later.
    const { head } = await this.app.workspaces.collect(caller.id);
    const item = this.post(caller, "publish", JSON.stringify({ title, body, head, branch: wanted }), "user", by && by.id !== caller.id ? by.id : undefined);
    return { id: item.id };
  }

  private children(caller: WorkspaceConfig): WorkspaceConfig[] {
    return this.app.store.workspaces.all().filter((w) => w.parentId === caller.id);
  }

  private child(caller: WorkspaceConfig, name: unknown): WorkspaceConfig {
    const found = this.children(caller).find((w) => w.name === name || w.id === name);
    if (!found) throw new Error(`you haven't started a workspace called "${name}"`);
    // An archived workspace is the person's to keep.
    if (found.archivedAt) throw new Error(`${found.name} is archived; it stays until the person brings it back or removes it`);
    return found;
  }

  private post(from: WorkspaceConfig, kind: InboxItem["kind"], body: string, to: string, by?: string): InboxItem {
    // It is read in terminals, too, where it is printed as it is.
    body = withoutControls(body);
    // Only the latest of a kind counts.
    if (kind !== "ask") this.settle((i) => i.workspaceId === from.id && i.kind === kind, "superseded");
    // A parent that is gone, or put away, can't answer, so a person has to.
    const target = to === "user" || (this.app.store.workspaces.get(to) && !this.app.store.workspaces.get(to)!.archivedAt) ? to : "user";
    const item = this.app.store.inbox.put({ id: newId(), workspaceId: from.id, kind, body, at: Date.now(), to: target, by });
    this.app.orchestrators.posted(item);
    this.app.changed();
    return item;
  }

  private settle(test: (item: InboxItem) => boolean, answer: string): void {
    for (const item of this.app.store.inbox.all()) if (item.answeredAt === undefined && test(item)) this.app.store.inbox.put({ ...item, answer, answeredAt: Date.now() });
  }
}

/** What it is doing. What the workspace says itself is quoted, and comes first, so that in one line all of it is. */
function rightNow(w: Workspace | undefined): string[] {
  const { said, counted } = nowParts(nowOf(w, Date.now()));
  return [...said.map((l) => quote(l)), ...counted];
}

const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join("\n") || undefined;

function brief(w: Workspace) {
  return { id: w.id, name: w.name, state: w.state === "running" ? w.agent.state : w.state, harness: w.harness, branch: w.branch };
}
