/**
 * Public skills for an orchestrator's tasks.
 *
 * A public skill is a stranger's, so a person has the say: a project's crew
 * has them off, asks for each, or allows all of the repositories picked for
 * the project. What is decided about is a content, by its `rev`, and that
 * content is kept here from the moment a task is planned with it. So an agent
 * gets what was approved, whatever became of the repository since.
 *
 * A project can have each content assessed first; see assessments.ts. That may
 * hold a skill back, and never takes the place of a person's approval.
 *
 * `waitsFor` is the one place that decides whether a planned skill may go to
 * an agent. Planning, dispatching, the Inbox and `mindhead skill ls` all ask it.
 */

import { waitsWith, type GivenSkill } from "../shared/skills.ts";
import { quoted } from "../shared/quote.ts";
import { crewOf, type PublicSkill, type SkillDecision, type SkillRuns, type Task, type WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { newId } from "./names.ts";
import { isScript, whatRuns } from "./skill-runs.ts";
import { hadAgent } from "./workspaces.ts";

/** A public skill's content, by its `rev`: once, however many tasks and projects have it. */
export interface KeptSkill extends Pick<GivenSkill, "files" | "exec"> { id: string }

/** What keeps a planned public skill from an agent. */
export type Waits = { for: "nothing" } | { for: "assessment" } | { for: "approval" } | { for: "refused"; why: string };

/** One that was read from its repository, for a task that is about to be planned. */
export interface Picked { skill: PublicSkill; content: GivenSkill }

/** `<owner>/<repo>/<name>` is a public one; the library's names have no slash. */
export const isPublic = (id: string): boolean => id.includes("/");

const key = (projectId: string, rev: string) => `${projectId}/${rev}`;

/** A start that ends because a public skill of its task may not go to an agent now. It didn't fail. */
export class Barred extends Error {}

export class PublicSkills {
  constructor(private readonly app: Controller) {}

  // ── What it waits for ──────────────────────────────────────────────────

  /**
   * What a planned public skill waits for before its task may start. It is
   * asked again each time, so what a person changes holds at once.
   *
   * With assessment on, that comes first. Then, where a person has to approve,
   * they are asked with the result, and only an approval from after it counts.
   * Where all are allowed, an agent gets one that nothing was found in, and a
   * person is asked about any other.
   */
  waitsFor(projectId: string, skill: Pick<PublicSkill, "id" | "repository" | "rev">): Waits {
    const { publicSkills, assessSkills } = crewOf(this.app.project(projectId));
    if (publicSkills === "off") return { for: "refused", why: `${skill.id} is a public skill, and this project has those switched off. Only the person can change that` };
    if (!this.app.store.skillRepos.get(skill.repository)?.projects.includes(projectId)) return { for: "refused", why: `this project may not use the skill repository ${skill.repository}, which ${skill.id} is from. Only the person can change that` };
    // A refusal is about this content, so it holds under "allow" as well.
    const said = this.decision(projectId, skill.rev);
    if (said && !said.approved) return { for: "refused", why: `the person refused ${skill.id} for this project${said.reason ? `: ${said.reason}` : ""}` };
    if (!assessSkills) return { for: said || publicSkills === "allow" ? "nothing" : "approval" };
    const result = this.app.assessments.of(skill.rev);
    if (!result) return { for: "assessment" };
    // One from before the result was given without it, whatever it is, so they are asked again.
    const approved = said && said.at >= result.at;
    return { for: approved || (publicSkills === "allow" && result.verdict === "nothing") ? "nothing" : "approval" };
  }

  decision(projectId: string, rev: string): SkillDecision | undefined {
    return this.app.store.skillDecisions.get(key(projectId, rev));
  }

  /** Why a task can't start with its public skills, if one of them was refused or taken away. */
  refusal(task: Pick<Task, "projectId" | "publicSkills">): string | undefined {
    for (const skill of task.publicSkills ?? []) {
      const waits = this.waitsFor(task.projectId, skill);
      if (waits.for === "refused") return waits.why;
    }
  }

  /** Those of a task that a person still has to decide about. */
  undecided(task: Pick<Task, "projectId" | "publicSkills">): PublicSkill[] {
    return (task.publicSkills ?? []).filter((s) => this.waitsFor(task.projectId, s).for === "approval");
  }

  /** Those of a task that no model has looked over yet, though this project wants that. */
  unassessed(task: Pick<Task, "projectId" | "publicSkills">): PublicSkill[] {
    return (task.publicSkills ?? []).filter((s) => this.waitsFor(task.projectId, s).for === "assessment");
  }

  /** What keeps one of them from an agent at this moment, if something does. */
  barred({ projectId, publicSkills }: Pick<Task, "projectId" | "publicSkills">): string | undefined {
    for (const skill of publicSkills ?? []) {
      const waits = this.waitsFor(projectId, skill);
      if (waits.for !== "nothing") return waits.for === "refused" ? waits.why : `${skill.id} waits for ${waits.for === "approval" ? "the person's approval" : "its assessment"}`;
    }
  }

  // ── For a task ─────────────────────────────────────────────────────────

  /** Reads what an orchestrator names, out of the repositories its project may use. Library skills among the names are left to the library. */
  async pick(projectId: string, names: string[] | undefined): Promise<Picked[]> {
    const out: Picked[] = [];
    for (const id of [...new Set(names ?? [])].filter(isPublic).sort()) {
      if (crewOf(this.app.project(projectId)).publicSkills === "off") throw new Error("this project has public skills switched off. Only the person can change that; use one from their library, see mindhead skill ls");
      const listed = this.app.skillRepos.list(projectId).find((s) => s.id === id);
      if (!listed) throw new Error(`there is no skill "${id}" in the public repositories this project may use; see mindhead skill ls. Only the person can add a repository: suggest one with mindhead ask`);
      if (listed.why) throw new Error(`${id} can't be given to an agent: ${listed.why}`);
      const { repository, commit, path } = listed;
      const content = await this.app.skillRepos.get(projectId, id);
      out.push({ skill: { id, name: content.id, repository, commit, path, rev: content.rev }, content });
    }
    return out;
  }

  /** The public skills a task gets beside its library ones, or why it can't have them. A folder has one name, and the library's comes first. */
  beside(projectId: string, library: string[] | undefined, wanted: PublicSkill[], harnessId: string): PublicSkill[] | undefined {
    this.app.skills.checkFolder(harnessId, wanted.map((s) => s.id));
    const taken = new Set(this.app.skills.skillsFor({ projectId, skills: library }).map((s) => s.id));
    const left = wanted.filter((s) => !taken.has(s.name));
    for (const s of left) {
      const other = left.find((o) => o !== s && o.name === s.name);
      if (other) throw new Error(`${s.id} and ${other.id} are both folders called ${s.name}, and an agent can only have one; pick one of them`);
      const waits = this.waitsFor(projectId, s);
      if (waits.for === "refused") throw new Error(waits.why);
    }
    return left.length ? left : undefined;
  }

  /** What planning says about those that the library's took the place of. */
  static lost(wanted: PublicSkill[], task: Pick<Task, "publicSkills">): string | undefined {
    const lost = wanted.filter((s) => !task.publicSkills?.some((t) => t.id === s.id));
    return lost.length ? lost.map((s) => `${s.id} is left out: its agent gets the library's skill ${s.name}, which has the same folder name, and the library's wins.`).join(" ") : undefined;
  }

  /** From here on the content is here, and the repository isn't asked again. */
  keep(picked: Picked[]): void {
    for (const { content: { rev, files, exec } } of picked) if (!this.app.store.keptSkills.get(rev)) this.app.store.keptSkills.put({ id: rev, files, exec });
  }

  has(skill: PublicSkill): boolean {
    return !!this.app.store.keptSkills.get(skill.rev);
  }

  /** What a workspace gets of them, for the delivery. Once its agent was started it keeps them; until then what a person allows now decides. */
  given(w: Pick<WorkspaceConfig, "projectId" | "publicSkills" | "launchedAt" | "agentStart">): GivenSkill[] {
    return (w.publicSkills ?? []).filter((s) => hadAgent(w) || this.waitsFor(w.projectId, s).for === "nothing").flatMap(({ name, rev }) => {
      const kept = this.app.store.keptSkills.get(rev);
      return kept ? [{ id: name, rev, files: kept.files, exec: kept.exec }] : [];
    });
  }

  /** What the label of a workspace that was found on a host says it has. Whoever can write labels there doesn't get to approve anything. */
  found(projectId: string, value: unknown): PublicSkill[] | undefined {
    if (!Array.isArray(value)) return undefined;
    const fields = ["id", "name", "repository", "commit", "path", "rev"] as const;
    const list = value.filter((s): s is PublicSkill => !!s && fields.every((f) => typeof s[f] === "string")).filter((s) => this.has(s) && this.waitsFor(projectId, s).for === "nothing");
    return list.length ? list.map((s) => Object.fromEntries(fields.map((f) => [f, s[f]])) as unknown as PublicSkill) : undefined;
  }

  // ── What a person decides ──────────────────────────────────────────────

  /**
   * Puts each content that a waiting task or restart needs an approval for into the
   * person's Inbox, once, and takes out what no task waits for any more. What
   * has to be assessed before that is handed to a model. It only compares, so it can run at any time, and after a restart.
   */
  ask(lead: WorkspaceConfig): void {
    const { store } = this.app;
    const waiting = this.app.orchestrators.tasks(lead.projectId).map((t) => ({ projectId: t.projectId, publicSkills: waitsWith(t) })).filter((t) => !this.refusal(t));
    const wanted = new Map(waiting.flatMap((t) => this.undecided(t)).map((s) => [s.rev, s]));
    for (const skill of waiting.flatMap((t) => this.unassessed(t))) this.app.assessments.want(lead.projectId, skill);
    let changed = false;
    for (const item of store.inbox.all()) {
      if (item.kind !== "skill" || item.answeredAt !== undefined || item.workspaceId !== lead.id) continue;
      if (item.skill && wanted.delete(item.skill.rev)) continue;
      store.inbox.delete(item.id);
      changed = true;
    }
    for (const skill of wanted.values()) {
      store.inbox.put({ id: newId(), workspaceId: lead.id, kind: "skill", body: `Asks to use the public skill ${skill.id}`, skill: { ...skill, projectId: lead.projectId }, at: Date.now(), to: "user" });
      changed = true;
    }
    this.prune();
    if (changed) this.app.changed();
  }

  answer(itemId: string, approve: boolean, reason?: string): void {
    const item = this.app.store.inbox.get(itemId);
    if (!item?.skill || item.answeredAt !== undefined) throw new Error("that request was dealt with already");
    // Assessment was switched on after it was asked. The entry goes, and one with the result may come.
    const early = this.tooEarly(item.skill.projectId, item.skill);
    if (early) {
      const lead = this.app.orchestrators.of(item.skill.projectId);
      if (lead) this.ask(lead);
      throw new Error(`${early}. If you are still needed then, you are asked again, with the result`);
    }
    this.decide(item.skill.projectId, item.skill.rev, approve, reason);
  }

  /** Why nobody can approve a content yet: it would be without the result, and not count. */
  private tooEarly(projectId: string, { id, rev }: Pick<PublicSkill, "id" | "rev">): string | undefined {
    const { assessments } = this.app;
    return assessments.on(projectId) && !assessments.of(rev) ? `${id} has to be assessed first, since this project has that switched on` : undefined;
  }

  /** Also when nothing is asked: a person can change their mind. Without `approve` it is as if they had never said anything, so it is asked again. */
  decide(projectId: string, rev: string, approve?: boolean, reason?: string): void {
    const { store, orchestrators } = this.app;
    this.app.project(projectId);
    const items = store.inbox.all().filter((i) => i.kind === "skill" && i.answeredAt === undefined && i.skill?.projectId === projectId && i.skill.rev === rev);
    const before = this.decision(projectId, rev);
    const wait = before && this.waitsFor(projectId, before.skill).for === "approval";
    const found = items[0]?.skill ?? before?.skill;
    if (!found) throw new Error("no task of this project has asked for that skill");
    const early = approve && this.tooEarly(projectId, found);
    if (early) throw new Error(`${early}. Choose to be asked again instead`);
    const { id, name, repository, commit, path } = found;
    const skill: PublicSkill = { id, name, repository, commit, path, rev };
    const said = reason?.trim().slice(0, 2000) || undefined;
    if (approve === undefined) store.skillDecisions.delete(key(projectId, rev));
    else {
      // The decision first: if Mindhead ends in between, the entry is only taken out later.
      store.skillDecisions.put({ id: key(projectId, rev), projectId, skill, approved: approve, reason: approve ? undefined : said, at: Date.now() });
      for (const item of items) store.inbox.put({ ...item, answer: approve ? "Approved." : `Refused.${said ? ` ${said}` : ""}`, answeredAt: Date.now() });
      if (approve && (!before?.approved || wait)) orchestrators.approved(projectId, skill);
    }
    const lead = orchestrators.of(projectId);
    if (lead) this.ask(lead);
    this.app.changed();
  }

  /** What the person looks at before they decide. */
  look(rev: string): { files: Record<string, string>; exec: string[]; runs: SkillRuns } {
    const kept = this.app.store.keptSkills.get(rev);
    if (!kept) throw new Error("that skill isn't kept any more; no task needs it");
    return { files: kept.files, exec: kept.exec, runs: whatRuns(kept.files, kept.exec) };
  }

  /** What the orchestrator may pick from, with where each stands. The words are its author's, so they are quoted. */
  listed(projectId: string): { name: string; description: string; runs: boolean; public: string }[] {
    if (crewOf(this.app.project(projectId)).publicSkills === "off") return [];
    return this.app.skillRepos.list(projectId).filter((s) => !s.why).map((s) => {
      const waits = this.waitsFor(projectId, s);
      const said = this.decision(projectId, s.rev)?.reason;
      return { name: s.id, description: quoted(s.description), runs: s.exec.length > 0 || s.files.some((f) => isScript(f.path)), public: { nothing: "ready", assessment: "assessed first", approval: "needs approval", refused: `refused${said ? `: ${quoted(said)}` : ""}` }[waits.for] };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  forgetProject(id: string): void {
    this.app.store.skillDecisions.deleteWhere((d) => d.projectId === id);
    this.prune();
  }

  /** A content is kept for a task that can still start, for a workspace that has it, and for a decision, which can be looked at again. */
  private prune(): void {
    const { store } = this.app;
    const kept = store.keptSkills.all();
    if (!kept.length) return;
    const used = new Set([
      ...store.tasks.all().filter((t) => t.state !== "done" && t.state !== "dropped"), ...store.workspaces.all(),
    ].flatMap((x) => (x.publicSkills ?? []).map((s) => s.rev)));
    for (const t of store.tasks.all()) for (const s of t.restart?.publicSkills ?? []) used.add(s.rev);
    for (const w of store.workspaces.all()) {
      for (const list of [w.restartPending?.publicSkills, w.restartBefore?.settings.publicSkills])
        for (const s of list ?? []) used.add(s.rev);
    }
    for (const d of store.skillDecisions.all()) used.add(d.skill.rev);
    for (const p of store.assessing.all()) used.add(p.id);
    for (const { id } of kept) if (!used.has(id)) store.keptSkills.delete(id);
  }
}
