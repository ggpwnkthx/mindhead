import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { reservedSkill, SKILL_ID_MAX, type GivenSkill } from "../shared/skills.ts";
import type { RepoSkill, SkillRepo, SkillInfo } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { shortHash } from "./names.ts";
import { paths } from "./paths.ts";
import { blobs, git } from "./repos.ts";
import { checkSkill } from "./skills.ts";

function remote(input: string) {
  const url = input.startsWith("https://") ? input : `https://github.com/${input}`;
  const id = /^https:\/\/[\w.-]+(?::\d+)?\/([\w-][\w.-]*\/[\w-][\w.-]*?)(?:\.git)?$/.exec(url)?.[1];
  if (!id) throw new Error("give owner/repo or a public https://host/owner/repo URL");
  return { id, url };
}

interface File {
  path: string;
  mode: string;
  oid: string;
  size: number;
}

async function tree(dir: string, commit: string): Promise<File[]> {
  const out = await git(dir, ["ls-tree", "-rlz", commit]);
  return out.split("\0").filter(Boolean).map((entry) => {
    const tab = entry.indexOf("\t");
    const [mode, , oid, size] = entry.slice(0, tab).split(/ +/);
    return { path: entry.slice(tab + 1), mode: mode!, oid: oid!, size: Number(size) || 0 };
  });
}

function inside(files: File[], path: string) {
  const prefix = path === "." ? "" : path + "/";
  return files.filter((f) => f.path.startsWith(prefix)).map((f) => ({ ...f, path: f.path.slice(prefix.length) }));
}

// Don't ask git to expand an oversized blob, even for a skill we will refuse.
function problem(files: File[]) {
  const link = files.find((f) => !["100644", "100755"].includes(f.mode));
  if (link) return `remove the link or submodule at ${link.path}`;
  if (files.length > 200) return "keep a skill to 200 files or fewer";
  const big = files.find((f) => f.size > 1024 * 1024);
  if (big) return `keep ${big.path} to 1 MB or less`;
  if (files.reduce((n, f) => n + f.size, 0) > 4 * 1024 * 1024) return "keep a skill to 4 MB or less";
}

// An id has to get through `skill show` and `--skill`, which splits at commas and trims.
function unnameable(id: string) {
  if (id.length > SKILL_ID_MAX) return `move it to a shorter path: its id is over ${SKILL_ID_MAX} characters`;
  if (/[,\p{Cc}]|\s$/u.test(id)) return "rename its folders: its id has a comma, a control character or a space at the end";
}

async function read(dir: string, files: File[]) {
  const data = await blobs(dir, files.map((f) => f.oid));
  return Object.fromEntries(files.map((f, i) => [f.path, data[i]!]));
}

async function scan(dir: string, repository: string, commit: string) {
  const all = await tree(dir, commit);
  const skills: RepoSkill[] = [];
  for (const entry of all) {
    if (entry.path.split("/").at(-1) !== "SKILL.md") continue;
    const path = entry.path.slice(0, -"/SKILL.md".length) || ".";
    const files = inside(all, path);
    const exec = files.filter((f) => f.mode === "100755").map((f) => f.path).sort();
    const skill: RepoSkill = {
      id: "", repository, commit, path, name: path.split("/").at(-1)!, description: "", exec,
      files: files.map(({ path, size }) => ({ path, size })), rev: shortHash(JSON.stringify(files)), why: problem(files),
    };
    // Even a refused folder may have a readable name and license.
    const selected = skill.why ? files.filter((f) => f.path === "SKILL.md") : files;
    if (!problem(selected)) {
      const content = await read(dir, selected);
      try {
        const checked = checkSkill({ files: content, exec: skill.why ? [] : exec });
        skill.name = checked.id;
        skill.description = checked.description;
        skill.license = checked.license;
        if (!skill.why) skill.rev = checked.rev;
      } catch (err) { skill.why ??= (err as Error).message; }
    }
    skills.push(skill);
  }
  for (const s of skills) {
    const duplicate = skills.some((other) => other !== s && other.name === s.name);
    s.id = `${repository}/${s.name}` + (duplicate ? `@${s.path}` : "");
    s.why ??= unnameable(s.id);
  }
  return skills;
}

type Removed = (repository: string, projectId?: string) => void;

export class SkillRepos {
  private readonly busy = new Set<string>();
  private readonly listeners = new Set<Removed>();

  constructor(private readonly app: Controller, private readonly resolve = remote, private readonly root = () => join(paths.mirrors(), "..", "skill-repos")) {}

  private dir(id: string) {
    return join(this.root(), new Bun.CryptoHasher("sha256").update(id).digest("hex") + ".git");
  }

  private repo(id: string) {
    const repo = this.app.store.skillRepos.get(id);
    if (!repo) throw new Error(`add the skill repository first with mindhead skill repo add ${id}`);
    return repo;
  }

  /** Skills the project may use, including the reason for each refusal. */
  list(projectId: string): RepoSkill[] {
    return this.app.store.skillRepos.all().filter((r) => r.projects.includes(projectId)).flatMap((r) => r.skills).filter((s) => !reservedSkill(s.name));
  }

  /** Read at the pin. The folder given to a harness uses the skill's own name. */
  async get(projectId: string, id: string): Promise<GivenSkill> {
    const skill = this.list(projectId).find((s) => s.id === id);
    if (!skill) throw new Error(`this project can't use ${id}`);
    const content = await this.content(skill);
    if (!this.list(projectId).includes(skill)) throw new Error("the repository changed; choose the skill again");
    return content;
  }

  /** A project lost permission, or the whole repository went away (no project id). */
  onRemoved(listener: Removed) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async content(skill: RepoSkill): Promise<GivenSkill> {
    if (skill.why) throw new Error(skill.why);
    const dir = this.dir(skill.repository);
    const files = inside(await tree(dir, skill.commit), skill.path);
    const checked = checkSkill({ files: await read(dir, files), exec: skill.exec });
    const { id, rev, exec } = checked;
    if (rev !== skill.rev) throw new Error("update the repository and try again");
    return { id, rev, exec, files: checked.files };
  }

  private pinned(id: string, commit: string) {
    const repo = this.repo(id.split("/").slice(0, 2).join("/"));
    const skill = repo.skills.find((s) => s.id === id && s.commit === commit);
    if (!skill) throw new Error("choose a skill at the current commit");
    return skill;
  }

  /** A person can pick directly from any repository they added. Keep the files at this commit. */
  async pick(id: string, at?: string) {
    const { commit } = this.repo(id.split("/").slice(0, 2).join("/"));
    const skill = this.pinned(id, at ?? commit);
    const content = await this.content(skill);
    const { repository, path } = this.pinned(id, skill.commit);
    return { ...content, pick: id, source: { repository, commit: skill.commit, path } };
  }

  /** A person can still read SKILL.md when another file rules out a copy. */
  async inspect(id: string, commit: string) {
    const skill = this.pinned(id, commit);
    const dir = this.dir(skill.repository);
    const entry = inside(await tree(dir, commit), skill.path).filter((f) => f.path === "SKILL.md");
    if (problem(entry)) return "";
    const files = await read(dir, entry);
    return Buffer.from(files["SKILL.md"]!, "base64").toString();
  }

  async copy(p: { id: string; commit: string; name?: string; projects?: SkillInfo["projects"] }) {
    const skill = this.pinned(p.id, p.commit);
    const { files, exec } = await this.content(skill);
    const { repository, commit, path } = this.pinned(p.id, p.commit);
    return this.app.skills.put({ files, exec, name: p.name, projects: p.projects }, { repository, commit, path });
  }

  private projects(ids: string[]) {
    return [...new Set(ids.map((id) => this.app.project(id).id))];
  }

  share(id: string, projects: string[]) {
    const repo = this.repo(id);
    const next = this.app.store.skillRepos.put({ ...repo, projects: this.projects(projects) });
    for (const p of repo.projects) if (!next.projects.includes(p)) for (const f of this.listeners) f(id, p);
    this.app.changed();
  }

  forgetProject(id: string) {
    for (const r of this.app.store.skillRepos.all()) if (r.projects.includes(id)) this.share(r.id, r.projects.filter((p) => p !== id));
  }

  async add(input: string, projects: string[] = []) {
    const { id, url } = this.resolve(input);
    if (this.app.store.skillRepos.get(id)) throw new Error(`${id} is already here; use mindhead skill repo update ${id}`);
    return this.fetch(id, url, this.projects(projects));
  }

  async update(id: string) {
    const before = this.repo(id);
    const after = await this.fetch(id, before.url);
    const old = new Map(before.skills.map((s) => [s.id, s]));
    return {
      commit: after.commit,
      added: after.skills.filter((s) => !old.has(s.id)).map((s) => s.id),
      changed: after.skills.filter((s) => old.has(s.id) && old.get(s.id)!.rev !== s.rev).map((s) => s.id),
      gone: before.skills.filter((s) => !after.skills.some((n) => n.id === s.id)).map((s) => s.id),
    };
  }

  private idle(id: string) {
    if (this.busy.has(id)) throw new Error(`wait for ${id} to finish fetching`);
  }

  private async fetch(id: string, url: string, projects?: string[]): Promise<SkillRepo> {
    this.idle(id);
    const dir = this.dir(id);
    this.busy.add(id);
    try {
      mkdirSync(dir, { recursive: true });
      await git(dir, ["init", "-q", "--bare", "."]);
      await git(dir, ["fetch", "-q", "--no-tags", "--no-recurse-submodules", "--depth=1", url, "+HEAD:refs/heads/source"]);
      const commit = (await git(dir, ["rev-parse", "--verify", "refs/heads/source^{commit}"])).trim();
      const skills = await scan(dir, id, commit);
      const repo = this.app.store.skillRepos.put({ id, url, commit, skills, projects: projects ? this.projects(projects) : this.repo(id).projects });
      this.app.changed();
      return repo;
    } finally {
      this.busy.delete(id);
      if (!this.app.store.skillRepos.get(id)) rmSync(dir, { recursive: true, force: true });
    }
  }

  remove(id: string) {
    this.idle(id);
    this.repo(id);
    rmSync(this.dir(id), { recursive: true, force: true });
    this.app.store.skillRepos.delete(id);
    for (const f of this.listeners) f(id);
    this.app.changed();
  }
}
