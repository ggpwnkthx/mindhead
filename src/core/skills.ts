import { checkSkillName, checkSkillPath, type GivenSkill, skillFolders } from "../shared/skills.ts";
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

/** A list of skills from outside, by their ids. Whether there are such skills is for `wanted` to say. */
export function skillList(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !id.trim() || id.length > 200)) throw new Error("name the skills as a list");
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
    return this.app.store.skills.all().map((s) => ({ name: s.id, description: s.description, runs: s.exec.length > 0 })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The skills an orchestrator picks for a task, always in the same order. What can't work is refused now, while it can still pick another. */
  wanted(names: string[], harnessId: string): string[] | undefined {
    const ids = [...new Set(names)].sort();
    if (!ids.length) return undefined;
    const unknown = ids.filter((id) => !this.app.store.skills.get(id));
    if (unknown.length) throw new Error(`there is no skill ${unknown.map((id) => `"${id}"`).join(" or ")} in the library; see mindhead skill ls`);
    this.checkFolder(harnessId, ids);
    return ids;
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
  skillsFor(w: Pick<WorkspaceConfig, "projectId" | "skills" | "publicSkills">): GivenSkill[] {
    const library = this.app.store.skills.all().filter((s) => s.projects === "all" || s.projects.includes(w.projectId) || w.skills?.includes(s.id));
    if (!w.publicSkills?.length) return library;
    return [...library, ...this.app.publicSkills.given(w).filter((p) => !library.some((s) => s.id === p.id))];
  }

  /** Which skills on its own list a workspace hasn't got, and why. Undefined while that isn't known. */
  undelivered(id: string): Record<string, string> | undefined {
    const errors = this.problems.get(id);
    if (!errors || this.giving.has(id)) return undefined;
    const own = skillFolders(this.app.store.workspaces.get(id) ?? {});
    return Object.fromEntries(own.flatMap((skill) => (errors.has(skill) ? [[skill, errors.get(skill)!]] : [])));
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
    const h = harness(w.harness), skills = this.skillsFor(w), own = skillFolders(w);
    if (!h.skills) return this.note(id, new Map(own.map((name) => [name, `${h.name} has no skills folder`])));
    const errors = new Map(own.filter((name) => !skills.some((s) => s.id === name)).map((name) => [name, w.publicSkills?.some((s) => s.name === name) ? "Mindhead doesn't have the approved copy any more" : "it isn't in the library any more"]));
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
    for (const name of errors.keys()) if (!this.app.store.skills.get(name) && !(w && skillFolders(w).includes(name))) errors.delete(name);
    if (w) this.problems.set(id, errors);
    else this.problems.delete(id);
    this.app.changed();
  }

  private spread(): void {
    this.app.changed();
    for (const w of this.app.workspaces.all()) if (w.state === "running") void this.give(w.id).catch(() => {});
  }
}
