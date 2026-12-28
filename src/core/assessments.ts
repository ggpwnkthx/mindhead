/**
 * Has a model look public skills over for threats, before a person is asked
 * about them and before any agent gets them.
 *
 * A project has that off or on. What came of it is kept by content, so each is
 * looked over once, for all projects. It can hold a skill back and never lets
 * one through that a person has to approve: what follows from it is decided in
 * `PublicSkills.waitsFor`.
 *
 * The model reads text that is written to fool it. So it works in a container
 * with nothing to take (answers.ts), and its answer counts for its shape alone
 * (skill-question.ts). Whatever goes wrong is "unclear", and a person looks.
 */

import { catalogId } from "../shared/routing.ts";
import type { Engine } from "../engine/engine.ts";
import { LABEL } from "../engine/engine.ts";
import { assessedBy, FINDING_WORDS, runsWords, verdictWords } from "../shared/assessments.ts";
import { cut, quoted } from "../shared/quote.ts";
import { withoutControls } from "../shared/plain.ts";
import { crewOf, type Assessor, type PendingAssessment, type PublicSkill, type SkillAssessment } from "../shared/types.ts";
import { isLimited } from "../shared/usage.ts";
import { modelFor, modelsFor, refused } from "./allowed.ts";
import { type AnswerRoom, type Asked, clearAnswerRoom, openAnswerRoom } from "./answers.ts";
import type { Controller } from "./controller.ts";
import { canAnswer, harness as harnessOf, harnesses } from "./harnesses.ts";
import { LOCAL } from "./hosts.ts";
import { carriedOver, split } from "./models.ts";
import { newId } from "./names.ts";
import { services } from "./providers.ts";
import { answered, question, TEXT_LIMIT } from "./skill-question.ts";
import { whatRuns } from "./skill-runs.ts";

const AT_ONCE = 3;

export class Assessments {
  /** For the model's answer, once its container is there. */
  answerMs = 5 * 60_000;
  /** Replaced in tests. */
  open: (p: Asked) => Promise<AnswerRoom> = (p) => openAnswerRoom(this.app, p);
  /** By content, with the id of its container. */
  private readonly jobs = new Map<string, string>();
  private stopped = false;

  constructor(private readonly app: Controller) {}

  stop(): void {
    this.stopped = true;
  }

  // ── What there is ──────────────────────────────────────────────────────

  of(rev: string): SkillAssessment | undefined {
    return this.app.store.assessments.get(rev);
  }

  /** Whether a project has public skills assessed. */
  on(projectId: string): boolean {
    const crew = crewOf(this.app.project(projectId));
    return crew.assessSkills && crew.publicSkills !== "off";
  }

  /** Whether an orchestrator may read a public skill's text: with assessment on, only after a model looked at it, whatever it said. One that failed is no look. */
  mayRead(projectId: string, rev: string): boolean {
    const a = this.of(rev);
    return !this.on(projectId) || (!!a && (a.verdict !== "unclear" || !!a.answered));
  }

  /** Who does it, or did, in words. */
  who(a: Partial<Assessor>): string {
    return assessedBy({ harness: a.harness ?? "", model: a.model }, harnesses().get(a.harness ?? "")?.name ?? a.harness ?? "");
  }

  // ── Who does it ────────────────────────────────────────────────────────

  /** The one the person fixed, the one the orchestrator asks for, or the cheapest that is allowed. */
  assessor(projectId: string, asked: Partial<Assessor> = {}): Assessor {
    const project = this.app.project(projectId);
    const crew = crewOf(project);
    if (crew.assessor) {
      const { harness, model } = crew.assessor;
      if (asked.harness || asked.model) throw new Error(`the person fixed who assesses skills in this project: ${this.who(crew.assessor)}. Leave out --harness and --model`);
      return model ? { harness, model } : this.cheapest(projectId, [harness]);
    }
    const able = crew.harnesses.filter(canAnswer);
    const can = [...harnesses().values()].filter((h) => h.answer).map((h) => h.name).join(" and ");
    if (!able.length) throw new Error(`none of the harnesses this project allows can assess a skill; ${can} can. Only the person can change that`);
    if (!asked.harness && !asked.model) return this.cheapest(projectId, able);
    const { harness, model } = carriedOver({ harness: asked.harness ?? able[0]!, model: asked.model });
    const why = refused(crew, harness, model);
    if (why) throw new Error(why);
    if (!canAnswer(harness)) throw new Error(`${harnessOf(harness).name} can't assess a skill; ${can} can`);
    return model ? { harness, model: modelFor(this.app, project, crew, harness, model, crew.hosts[0] ?? LOCAL) } : this.cheapest(projectId, [harness]);
  }

  /** By the prices that Mindhead knows. A skill is long and an answer short, so what goes in counts for most of it. One without a known price comes last. */
  private cheapest(projectId: string, able: string[]): Assessor {
    const project = this.app.project(projectId);
    const crew = crewOf(project);
    const hostId = crew.hosts[0] ?? LOCAL;
    const all = able.flatMap((harness) => {
      const models = modelsFor(this.app, project, crew, harness, hostId).filter((m) => !m.includes("<"));
      return (models.length ? models : [undefined]).map((model): Assessor => ({ harness, model }));
    });
    // One that can't work now is only taken if none can: its failure says why.
    const works = (a: Assessor) => {
      const w = { ...a, projectId, hostId };
      const usage = this.app.usageFor(w);
      return this.app.logins.can(w) && !(usage && isLimited(usage));
    };
    const good = all.filter(works);
    return (good.length ? good : all).map((a) => ({ a, cost: this.cost(a) })).sort((x, y) => (x.cost === y.cost ? 0 : x.cost - y.cost))[0]!.a;
  }

  private cost({ harness, model }: Assessor): number {
    const { provider, name } = split(model && catalogId(model).replace(/\[1m\]$/, ""));
    const service = provider ?? services().get(harnessOf(harness).native ?? "");
    if (!service || !name) return Infinity;
    // Claude Code has names for the newest of a kind.
    const price = this.app.about.price(service, provider ? name : (this.app.about.kind(service, name)?.id ?? name));
    return price ? price[0] * 10 + price[1] : Infinity;
  }

  // ── Having it done ─────────────────────────────────────────────────────

  /** Has a content looked over that was read from its repository or is kept for a task. Once: one that is under way, or done, isn't done again, unless `asked` and nothing came of it. */
  want(projectId: string, skill: PublicSkill, asked?: Partial<Assessor>): void {
    const { store } = this.app;
    const { id, name, repository, commit, path, rev } = skill;
    const now = store.assessing.get(rev);
    // It was wanted for a project that is paused, and this one goes on.
    if (now && !asked && now.projectId !== projectId && !this.jobs.has(rev) && crewOf(this.app.project(now.projectId)).paused) store.assessing.put({ id: rev, projectId, skill: now.skill, askers: now.askers, at: now.at });
    if (now && (!asked || this.jobs.has(rev))) return;
    if (!now && this.of(rev) && !(asked && this.again(rev))) return;
    store.assessing.put({ id: rev, projectId, skill: { id, name, repository, commit, path, rev }, askers: now?.askers, at: Date.now(), ...asked });
    if (asked) this.asks(projectId, skill);
    this.app.changed();
    this.next();
  }

  /** Notes that a project's orchestrator is to be told what comes of a pending one. */
  private asks(projectId: string, { id, name, repository, commit, path, rev }: PublicSkill): void {
    const now = this.app.store.assessing.get(rev)!;
    const others = (now.askers ?? []).filter((a) => a.projectId !== projectId || a.skill.id !== id);
    this.app.store.assessing.put({ ...now, askers: [...others, { projectId, skill: { id, name, repository, commit, path, rev } }] });
  }

  /** Might another try say more? */
  private again(rev: string): boolean {
    const was = this.of(rev);
    return was?.verdict === "unclear" && !was.tooLarge;
  }

  /** For `mindhead skill assess`: what an orchestrator is told right away. */
  async ask(projectId: string, id: string, asked: Partial<Assessor>): Promise<string> {
    const { publicSkills, orchestrators, store } = this.app;
    const crew = crewOf(this.app.project(projectId));
    if (crew.publicSkills !== "off" && !crew.assessSkills) throw new Error("this project doesn't have public skills assessed. Only the person can switch that on");
    if (!id.includes("/")) throw new Error(`only public skills are assessed, by their whole name, <owner>/<repo>/<name>. "${id}" would be one of the person's library`);
    // What a task waits with comes first, unless that is done: its repository may have moved on.
    let skill = orchestrators.tasks(projectId).filter((t) => t.state === "waiting").flatMap((t) => t.publicSkills ?? []).find((s) => s.id === id && publicSkills.has(s) && (!this.of(s.rev) || this.again(s.rev)));
    if (!skill || crew.publicSkills === "off") {
      const picked = await publicSkills.pick(projectId, [id]);
      skill = picked[0]!.skill;
      const waits = publicSkills.waitsFor(projectId, skill);
      if (waits.for === "refused") throw new Error(waits.why);
      publicSkills.keep(picked);
    }
    const { rev } = skill;
    const who = this.assessor(projectId, asked);
    const named = !!(asked.harness || asked.model);
    const was = this.of(rev);
    if (was && !this.again(rev)) return `${id} was assessed already, and the result is kept: ${this.outcome(was)}`;
    const running = this.jobs.has(rev);
    if (!running) this.want(projectId, skill, named ? who : {});
    else this.asks(projectId, skill);
    if (running) return `${id} is being assessed already, by ${this.who(store.assessing.get(rev)!)}. You are told the result.`;
    return `${id} is assessed by ${this.who(who)}${crew.paused ? " once the project goes on" : ""}. You are told the result.`;
  }

  /** Starts what waits, where there is room and a host. */
  next(): void {
    if (this.stopped) return;
    for (const was of this.app.store.assessing.all()) {
      if (this.jobs.has(was.id)) continue;
      const p = this.heir(was);
      if (!p) { this.app.store.assessing.delete(was.id); continue; }
      if (p !== was) this.app.store.assessing.put(p);
      if (this.jobs.size >= AT_ONCE) continue;
      const crew = crewOf(this.app.project(p.projectId));
      if (crew.paused) continue;
      const host = crew.hosts.find((id) => this.app.hosts.all().some((h) => h.id === id && h.state === "online"));
      if (!host) continue;
      void this.run(p, host);
    }
  }

  /** A pending one, for another project that asked if its own is gone, is paused or has none assessed any more. Nothing if nobody is left who wants it. */
  private heir(p: PendingAssessment): PendingAssessment | undefined {
    const { projects } = this.app.store;
    const left = [p, ...(p.askers ?? [])].filter((a) => projects.get(a.projectId) && this.on(a.projectId));
    const next = left.find((a) => !crewOf(this.app.project(a.projectId)).paused) ?? left[0];
    if (!next || next.projectId === p.projectId) return next && p;
    return { id: p.id, projectId: next.projectId, skill: next.skill, askers: p.askers, at: p.at };
  }

  private async run(p: PendingAssessment, hostId: string): Promise<void> {
    const { store } = this.app;
    const id = newId();
    this.jobs.set(p.id, id);
    let who: Assessor = { harness: "" };
    let result: Pick<SkillAssessment, "verdict" | "findings"> & Partial<SkillAssessment>;
    try {
      const kept = store.keptSkills.get(p.id);
      if (!kept) throw new Error("its content isn't kept any more");
      const q = question(kept.files, kept.exec);
      if (!q) result = { verdict: "unclear", findings: [], tooLarge: true, why: `it has more text than the ${TEXT_LIMIT / 1000} kB that a model is given, so none has looked at it` };
      else {
        // Allowed when it was asked for, and maybe not any more.
        try { who = this.assessor(p.projectId, { harness: p.harness, model: p.model }); } catch { who = this.assessor(p.projectId); }
        store.assessing.put({ ...store.assessing.get(p.id)!, ...who });
        this.app.changed();
        const room = await this.open({ id, projectId: p.projectId, hostId, ...who });
        try {
          const { verdict, findings } = answered(await this.within(room.ask(q.text)), kept.files);
          const unread = q.unread.length ? { unread: q.unread } : {};
          result = verdict === "nothing" && q.unread.length ? { verdict: "unclear", findings, why: `it has files that aren't text, which no model has seen: ${q.unread.join(", ")}. Nothing was found in the others`, ...unread }
            : { verdict, findings, ...(verdict === "unclear" ? { why: "the model says that it can't tell" } : {}), ...unread };
          result.answered = true;
        } finally {
          await room.close().catch(() => {});
        }
      }
    } catch (err) {
      result = { verdict: "unclear", findings: [], why: err instanceof Error ? err.message : String(err) };
    }
    this.jobs.delete(p.id);
    // It is done anew at the next start.
    if (this.stopped) return;
    // Nor is it the skill's doing that its project was removed meanwhile.
    if (!store.projects.get(p.projectId)) return this.next();
    if (result.why) result.why = cut(withoutControls(result.why).replace(/\s+/g, " ").trim(), 600);
    this.finish(store.assessing.get(p.id) ?? p, { id: p.id, ...who, ...result, at: Date.now() });
  }

  private within<T>(job: Promise<T>): Promise<T> {
    job.catch(() => {});
    let timer: Timer;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`the model didn't answer within ${Math.round(this.answerMs / 60_000)} minutes`)), this.answerMs); });
    return Promise.race([job, late]).finally(() => clearTimeout(timer));
  }

  private finish(p: PendingAssessment, result: SkillAssessment): void {
    const { store, orchestrators, publicSkills } = this.app;
    store.assessments.put(result);
    store.assessing.delete(p.id);
    // Any project may have waited for it.
    for (const { id: projectId } of store.projects.all()) {
      const lead = orchestrators.of(projectId);
      if (!lead) continue;
      const waiting = orchestrators.tasks(projectId).filter((t) => t.state === "waiting" && t.publicSkills?.some((s) => s.rev === p.id));
      // The same content can be in several repositories, so each task has its own name for it.
      const skills = new Map(waiting.flatMap((t) => t.publicSkills!.filter((s) => s.rev === p.id)).map((s) => [s.id, s]));
      for (const a of p.askers ?? []) if (a.projectId === projectId) skills.set(a.skill.id, a.skill);
      if (this.on(projectId)) for (const skill of skills.values()) {
        const mine = waiting.filter((t) => t.publicSkills!.some((s) => s.rev === p.id && s.id === skill.id));
        const waits = publicSkills.waitsFor(projectId, skill).for;
        const next = !mine.length ? "" : ` ${mine.map((t) => t.name).join(" and ")} ${waits === "approval" ? "waits for the person to approve it" : waits === "nothing" ? "can have it" : "can't have it"}.`;
        this.app.messenger.tell(lead.id, `The public skill ${skill.id} was assessed: ${this.outcome(result)}${next}`);
      }
      publicSkills.ask(lead);
    }
    this.app.changed();
    this.next();
  }

  // ── Words ──────────────────────────────────────────────────────────────

  /** A sentence for an orchestrator. What a model or a harness said in it is quoted. */
  outcome(a: SkillAssessment): string {
    return `${verdictWords(a)}, by ${this.who(a)}${a.why ? ` (${quoted(a.why, 600)})` : ""}.${a.verdict === "unclear" && !a.tooLarge ? " Another model may say more: mindhead skill assess <skill> --harness <harness> --model <model>." : ""}`;
  }

  /** Why an orchestrator can't read a public skill's text, where `mayRead` says no, and what it can do. */
  unread({ id, rev }: Pick<PublicSkill, "id" | "rev">): string {
    const a = this.of(rev);
    if (this.app.store.assessing.get(rev)) return `${id} is being assessed. You can read it once a model has looked at it`;
    if (!a) return `${id} has to be assessed before you can read it: mindhead skill assess ${id}`;
    return `you can't read ${id}, because no model has looked at it. Its assessment: ${this.outcome(a)}${a.tooLarge ? " Another model wouldn't do either, so only the person can read it: they are asked if you plan a task with it." : ""}`;
  }

  /** For `mindhead show`: what is known of each public skill of a task, a line each and one for each finding. All that a stranger or a model wrote is quoted. */
  report(projectId: string, skills: PublicSkill[]): string[] {
    return skills.flatMap((s) => {
      const a = this.of(s.rev), now = this.app.store.assessing.get(s.rev);
      const kept = this.app.store.keptSkills.get(s.rev);
      const plain = kept ? runsWords(whatRuns(kept.files, kept.exec)) : [];
      const own = plain.length ? [`  Mindhead's own search: ${plain.join(", ")}`] : [];
      if (!a) return this.on(projectId) ? [`${s.id}: ${now?.harness ? `is being assessed by ${this.who(now)}` : "waits to be assessed"}`, ...own] : [];
      return [
        `${s.id}: ${verdictWords(a)}, by ${this.who(a)} on ${new Date(a.at).toISOString().slice(0, 10)}${a.why ? ` (${quoted(a.why, 600)})` : ""}`,
        ...a.findings.map((f) => `  ${FINDING_WORDS[f.kind]}, in ${quoted(f.file)}${f.line ? ` line ${f.line}` : ""}: ${quoted(f.why, 400)}${f.quote ? `. It says ${quoted(f.quote)}` : ""}`),
        ...own,
      ];
    });
  }

  // ── Leftovers ──────────────────────────────────────────────────────────

  /** Containers of an earlier run. */
  async tidy(engine: Engine): Promise<void> {
    const mine = new Set(this.jobs.values());
    const left = new Set((await engine.list()).map((c) => c.labels[LABEL.assessment]).filter((id): id is string => !!id && !mine.has(id)));
    for (const id of left) await clearAnswerRoom(engine, id);
  }

  /** After a project is gone: what was pending for it goes too, or on for another one that asked. */
  forgetProject(id: string): void {
    for (const p of this.app.store.assessing.all()) if (p.askers?.some((a) => a.projectId === id)) this.app.store.assessing.put({ ...p, askers: p.askers.filter((a) => a.projectId !== id) });
    this.next();
  }
}
