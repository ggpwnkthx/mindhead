import { reservedSkill, checkSkillName, checkSkillPath, FIXED_SKILLS, SKILL_ID_MAX, skillWhen, type GivenSkill, type PersonalSkill, type SkillChange, type SkillPick } from "../shared/skills.ts";
import type { SkillInfo, WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { harness } from "./harnesses.ts";

export { checkSkillPath };
export interface StoredSkill extends GivenSkill, Omit<SkillInfo, "files" | "id" | "missing"> {}

const MB = 1024 * 1024;
const entry = "SKILL.md";

/** Harnesses look for a description and expect the name to match the folder. */
function frontmatter(files: Record<string, string>, name?: string) {
  const text = Buffer.from(files[entry]!, "base64").toString();
  const match = /^\uFEFF?---[ \t]*(\r?\n)([\s\S]*?)^---[ \t]*(?=\r?$)/m.exec(text);
  if (!match || match.index) throw new Error("start SKILL.md with YAML frontmatter between --- lines, with a name and description");
  const newline = match[1]!, yaml = match[2]!;
  let fields: Record<string, unknown>;
  try { fields = Bun.YAML.parse(yaml) as Record<string, unknown>; }
  catch { throw new Error("fix the YAML frontmatter in SKILL.md; it needs a name and description"); }
  if (typeof fields?.description !== "string" || !fields.description.trim()) throw new Error("add a description to the frontmatter of SKILL.md so harnesses find the skill");
  // Plain names like 007 or true are valid folder names but not strings to YAML.
  const plain = /^name[ \t]*:[ \t]+([a-z0-9-]+)[ \t]*(?:#.*)?$/m.exec(yaml)?.[1];
  const id = checkSkillName(name ?? (typeof fields.name === "string" ? fields.name : plain));
  if (fields.name !== id) {
    const line = /^name[ \t]*:[^\r\n]*(?:\r?\n[ \t]+[^\r\n]*)*/m;
    const updated = line.test(yaml) ? yaml.replace(line, Bun.YAML.stringify({ name: id }, null, 2)) : Bun.YAML.stringify({ ...fields, name: id }, null, 2) + newline;
    files[entry] = Buffer.from(`---${newline}${updated}---${text.slice(match[0].length)}`).toString("base64");
  }
  return { id, description: fields.description.trim(), license: typeof fields.license === "string" ? fields.license : undefined };
}

/** The whole hash: an approval goes by it, and of a short one a stranger could make a second content. */
const revOf = (content: unknown) => new Bun.CryptoHasher("sha256").update(JSON.stringify(content)).digest("hex");

/** Check and name a skill before it enters the library or a repository listing. */
export function checkSkill(p: { name?: string; files: Record<string, string>; exec?: string[] }) {
  const paths = Object.keys(p.files ?? {}).sort();
  if (!paths.includes(entry)) throw new Error("include SKILL.md at the top of the skill folder");
  if (paths.length > 200) throw new Error("keep a skill to 200 files or fewer");
  const files = Object.fromEntries(paths.map((path) => {
    checkSkillPath(path);
    const data = p.files[path]!;
    if (typeof data !== "string" || !/^[a-zA-Z0-9+/]*={0,2}$/.test(data) || data.length % 4) throw new Error(`send ${path} as base64`);
    if (Buffer.byteLength(data, "base64") > MB) throw new Error(`keep ${path} to 1 MB or less`);
    if (paths.some((other) => other.startsWith(`${path}/`))) throw new Error(`use ${path} as a file or a folder, not both`);
    return [path, data];
  }));
  const { id, description, license } = frontmatter(files, p.name);
  if (Buffer.byteLength(files[entry]!, "base64") > MB) throw new Error("keep SKILL.md to 1 MB or less");
  if (Object.values(files).reduce((sum, data) => sum + Buffer.byteLength(data, "base64"), 0) > 4 * MB) throw new Error("keep a skill to 4 MB or less");
  const exec = [...new Set(p.exec)].sort();
  for (const path of exec) if (!Object.hasOwn(files, checkSkillPath(path))) throw new Error(`include the executable file ${path}`);
  return { id, description, license, files, exec, rev: revOf([files, exec]) };
}

/** The folders of what a workspace has on its own lists: a person's picks, and its task's library and public skills. */
const ownFolders = (w: Pick<WorkspaceConfig, "skills" | "skillCopies" | "publicSkills">): string[] => [...(w.skills ?? []).map((pick) => w.skillCopies?.find((s) => s.pick === pick)?.id ?? pick), ...(w.publicSkills ?? []).map((s) => s.name)];

/** A list of skills from outside, by their ids. Whether there are such skills is for `wanted` to say. */
export function skillList(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !id.trim() || id.length > SKILL_ID_MAX)) throw new Error("name the skills as a list");
  return value;
}

export class Skills {
  private readonly giving = new Map<string, Promise<void>>();
  /** What the last delivery to each workspace found. Without an entry there was none since Mindhead started. */
  private readonly problems = new Map<string, Map<string, string>>();

  constructor(private readonly app: Controller) {}

  private info({ id, description, projects, files, at, source }: StoredSkill): SkillInfo {
    const missing = [...this.problems].flatMap(([workspaceId, errors]) => errors.has(id) ? [{ workspaceId, why: errors.get(id)! }] : []);
    return { id, description, projects, at, ...(source && { source }), ...(missing.length ? { missing } : {}), files: Object.entries(files).map(([path, data]) => ({ path, size: Buffer.byteLength(data, "base64") })) };
  }

  private projects(projects: SkillInfo["projects"]) {
    if (projects === "all") return projects;
    if (!Array.isArray(projects)) throw new Error("choose all projects or a list of project ids");
    return projects.map((id) => this.app.project(id).id);
  }

  put(p: { name?: string; files: Record<string, string>; exec?: string[]; projects?: "all" | string[] }, source?: SkillInfo["source"]): SkillInfo {
    const { id, description, files, exec, rev } = checkSkill(p);
    const projects = this.projects(p.projects ?? this.app.store.skills.get(id)?.projects ?? "all");
    const skill = this.app.store.skills.put({ id, description, files, exec, rev, projects, source, at: Date.now() });
    this.spread();
    return this.info(skill);
  }

  private stored(id: string): StoredSkill {
    const skill = this.app.store.skills.get(id);
    if (!skill) throw new Error(`there is no skill "${id}"`);
    return skill;
  }

  get(id: string) {
    const skill = this.stored(id);
    return { ...this.info(skill), content: skill.files, exec: skill.exec };
  }

  all(): SkillInfo[] {
    return this.app.store.skills.all().map((s) => this.info(s)).sort((a, b) => a.id.localeCompare(b.id));
  }

  update(id: string, p: { projects: "all" | string[] }): void {
    checkSkillName(id);
    this.app.store.skills.put({ ...this.stored(id), projects: this.projects(p.projects) });
    this.spread();
  }

  remove(id: string): void {
    this.app.store.skills.delete(id);
    for (const errors of this.problems.values()) errors.delete(id);
    this.spread();
  }

  forgetProject(id: string): void {
    let changed = false;
    for (const s of this.app.store.skills.all()) if (s.projects !== "all" && s.projects.includes(id)) {
      this.app.store.skills.put({ ...s, projects: s.projects.filter((p) => p !== id) });
      changed = true;
    }
    if (changed) this.spread();
  }

  forgetWorkspace(id: string): void {
    this.problems.delete(id);
    this.giving.delete(id);
  }

  /** The library as an orchestrator sees it, to pick from for its tasks. */
  library(): { name: string; description: string; runs: boolean }[] {
    return this.app.store.skills.all().filter((s) => !reservedSkill(s.id)).map((s) => ({ name: s.id, description: s.description, runs: s.exec.length > 0 })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The skills an orchestrator picks for a task, always in the same order. What can't work is refused now, while it can still pick another. */
  wanted(names: string[], harnessId: string): string[] | undefined {
    const ids = [...new Set(names)].sort();
    if (!ids.length) return undefined;
    ids.forEach(checkSkillName);
    const unknown = ids.filter((id) => !this.app.store.skills.get(id));
    if (unknown.length) throw new Error(`there is no skill ${unknown.map((id) => `"${id}"`).join(" or ")} in the library; see mindhead skill ls`);
    this.checkFolder(harnessId, ids);
    return ids;
  }

  /** A task or a workspace in its family. Keep this fact even if its parent goes away. */
  fixed(w: Pick<WorkspaceConfig, "id" | "role" | "parentId" | "skillsFixed">): boolean {
    const seen = new Set<string>();
    let at: typeof w | undefined = w;
    while (at && !seen.has(at.id)) {
      if (at.skillsFixed || (at !== w && at.role === "orchestrator")) return true;
      seen.add(at.id);
      at = at.parentId ? this.app.store.workspaces.get(at.parentId) : undefined;
    }
    return this.app.store.tasks.all().some((t) => t.workspaceId && seen.has(t.workspaceId));
  }

  private async personal(pick: SkillPick): Promise<PersonalSkill> {
    const id = typeof pick === "string" ? pick : pick?.id;
    if (typeof id !== "string" || !id.trim()) throw new Error("name a skill from the library or an added repository");
    if (id.includes("/")) return this.app.skillRepos.pick(id, typeof pick === "string" ? undefined : pick.commit);
    const { files, rev, exec, source } = this.stored(checkSkillName(id));
    return { pick: id, id, files, rev, exec, source };
  }

  private withCopy(copies: PersonalSkill[], next: PersonalSkill): PersonalSkill[] {
    const clash = copies.find((s) => s.id === next.id && s.pick !== next.pick);
    if (clash) throw new Error(`${clash.pick} already uses the folder ${next.id}; take it away first`);
    return [...copies.filter((s) => s.pick !== next.pick), next];
  }

  private folder(harnessId: string) {
    const h = harness(harnessId);
    if (!h.skills) throw new Error(`${h.name} has no skills folder; pick a harness that takes skills`);
    return h;
  }

  async atStart(picks: SkillPick[] | undefined, harnessId: string): Promise<PersonalSkill[]> {
    if (picks === undefined) return [];
    if (!Array.isArray(picks)) throw new Error("name the skills as a list");
    if (picks.length) this.folder(harnessId);
    let copies: PersonalSkill[] = [];
    for (const pick of picks) copies = this.withCopy(copies, await this.personal(pick));
    return copies;
  }

  async giveAsPerson(id: string, pick: SkillPick): Promise<SkillChange> {
    const before = this.app.workspaces.config(id);
    if (this.fixed(before)) throw new Error(FIXED_SKILLS);
    this.folder(before.harness);
    const copy = await this.personal(pick);
    const w = this.app.workspaces.config(id);
    if (this.fixed(w)) throw new Error(FIXED_SKILLS);
    const h = this.folder(w.harness);
    const skillCopies = this.withCopy(w.skillCopies ?? [], copy);
    this.app.store.workspaces.put({ ...w, skills: [...new Set([...(w.skills ?? []), copy.pick])], skillCopies });
    const result = await this.deliverChange(id);
    return { why: result.why ?? this.problems.get(id)?.get(copy.id), when: skillWhen(h.skillRefresh, result.running) };
  }

  async takeAsPerson(id: string, pick: string): Promise<SkillChange> {
    const w = this.app.workspaces.config(id);
    if (this.fixed(w)) throw new Error(FIXED_SKILLS);
    if (!w.skills?.includes(pick)) throw new Error(`${pick} wasn't given to ${w.name}; see its skills in the Environment tab`);
    this.app.store.workspaces.put({ ...w, skills: w.skills.filter((s) => s !== pick), skillCopies: w.skillCopies?.filter((s) => s.pick !== pick) });
    const { why } = await this.deliverChange(id);
    return { why };
  }

  private async deliverChange(id: string) {
    this.app.changed();
    const w = this.app.workspaces.get(id);
    const running = w.state === "running" && w.terminals.some((t) => t.kind === "agent" && t.running);
    if (w.state === "running") {
      try { await this.give(id); }
      catch (err) { return { running, why: `${(err as Error).message}. Start the workspace again to try delivery again` }; }
    }
    return { running };
  }

  checkFolder(harnessId: string, ids: string[]): void {
    const h = harness(harnessId);
    if (ids.length && !h.skills) throw new Error(`${h.name} has no skills folder, so its agent can't get ${ids.join(", ")}; pick another harness, or leave the skills out`);
  }

  /**
   * Everything a workspace gets, and the only place that decides it: what is
   * shared with its project, and what is on its own list, the public ones as
   * they were approved. It goes out as one plan, because a workspace drops
   * whatever a plan leaves out. Of two with one folder name, the library's wins.
   */
  skillsFor(w: Pick<WorkspaceConfig, "projectId" | "skills" | "skillCopies" | "publicSkills" | "launchedAt" | "agentStart">): GivenSkill[] {
    const library = this.app.store.skills.all().filter((s) => s.projects === "all" || s.projects.includes(w.projectId) || w.skills?.includes(s.id));
    const plan = new Map<string, GivenSkill>(library.map((s) => [s.id, s]));
    // What a person picked for this one agent is kept as it was picked.
    for (const s of w.skillCopies ?? []) if (w.skills?.includes(s.pick)) plan.set(s.id, s);
    if (w.publicSkills?.length) for (const p of this.app.publicSkills.given(w)) if (!plan.has(p.id)) plan.set(p.id, p);
    return [...plan.values()].filter((s) => !reservedSkill(s.id));
  }

  /** Which skills on its own list a workspace hasn't got, and why. Undefined while that isn't known. */
  undelivered(id: string): Record<string, string> | undefined {
    const errors = this.problems.get(id);
    if (!errors || this.giving.has(id)) return undefined;
    const w = this.app.store.workspaces.get(id);
    const own = [...(w?.skills ?? []).map((pick) => [pick, w?.skillCopies?.find((s) => s.pick === pick)?.id ?? pick] as const), ...(w?.publicSkills ?? []).map((s) => [s.name, s.name] as const)];
    return Object.fromEntries(own.flatMap(([pick, name]) => (errors.has(name) ? [[pick, errors.get(name)!]] : [])));
  }

  /** Finish one delivery before taking the next snapshot of the library. */
  give(id: string): Promise<void> {
    const send = () => this.send(id);
    const previous = this.giving.get(id);
    const next = (previous ? previous.then(send, send) : send()).finally(() => {
      if (this.giving.get(id) === next) this.giving.delete(id);
    });
    this.giving.set(id, next);
    return next;
  }

  private async send(id: string) {
    const w = this.app.workspaces.config(id);
    const h = harness(w.harness), skills = this.skillsFor(w), own = ownFolders(w);
    if (!h.skills) return this.note(id, new Map(own.map((name) => [name, `${h.name} has no skills folder`])));
    const errors = new Map(own.filter((name) => !skills.some((s) => s.id === name)).map((name) => [name, reservedSkill(name) ?? (w.publicSkills?.some((s) => s.name === name) ? "Mindhead doesn't have the approved copy any more" : "it isn't in the library any more")]));
    try {
      // What is asked for goes one skill per request: a frame has a size limit, and the library has no limit.
      const link = this.app.workspaces.link(id), by = this.app.logins.store.by;
      const { need, skipped } = await link.call<{ need: string[]; skipped: string[] }>("skill.plan", { by, skills: skills.map(({ id, rev }) => ({ id, rev })) }, 30_000);
      for (const { id, rev, files, exec } of skills) if (need.includes(id)) {
        const result = await link.call<{ skipped: string[] }>("skill.put", { by, skill: { id, rev, files, exec } }, 30_000);
        skipped.push(...result.skipped);
      }
      for (const name of skipped) errors.set(name, `move the workspace's own ${name} out of the skills folder`);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      for (const s of skills) errors.set(s.id, /unknown request/.test(why) ? "stop and start the workspace to update Mindhead" : why);
      throw err;
    } finally { this.note(id, errors); }
  }

  /** What this delivery found is what the cards and the command line show, until the next one says otherwise. */
  private note(id: string, errors: Map<string, string>): void {
    const w = this.app.store.workspaces.get(id);
    // One that was deleted is nobody's problem, except where a workspace's own list still names it.
    for (const name of errors.keys()) if (!this.app.store.skills.get(name) && !(w && ownFolders(w).includes(name))) errors.delete(name);
    if (w) this.problems.set(id, errors);
    else this.problems.delete(id);
    this.app.changed();
  }

  private spread(): void {
    this.app.changed();
    for (const w of this.app.workspaces.all()) if (w.state === "running") void this.give(w.id).catch(() => {});
  }
}
