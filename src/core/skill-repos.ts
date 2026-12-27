import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { type DefaultRepoId, fetchFailed } from "../shared/default-repos.ts";
import { reservedSkill, SKILL_ID_MAX, type GivenSkill } from "../shared/skills.ts";
import type { RepoSkill, SkillRepo, SkillInfo } from "../shared/types.ts";
import { loadConfig } from "./config.ts";
import type { Controller } from "./controller.ts";
import { shortHash } from "./names.ts";
import { paths } from "./paths.ts";
import { blobs, git } from "./repos.ts";
import { checkSkill } from "./skills.ts";

export interface DefaultRepo {
  url: string;
  /** What this release fetches. Only the person's Update goes on from there. */
  commit: string;
  /** Folders whose skills aren't listed, at any commit: their authors don't ship them to users either. */
  without?: string[];
}

/** Given to each installation once; see `start`. Each commit was the head of `main` on 2026-12-27. */
export const DEFAULTS: Record<DefaultRepoId, DefaultRepo> = {
  // Drafts that may change or go without notice, and tools that are no longer looked after.
  "mattpocock/skills": { url: "https://github.com/mattpocock/skills.git", commit: "a4351dd7ce7ab86cc94a183efb05abaccbae2470", without: ["skills/in-progress", "skills/misc"] },
  "obra/superpowers": { url: "https://github.com/obra/superpowers.git", commit: "522986dabe61efd8bee711a6ffe30df679cf6195" },
  // For work on the plugin itself, and a fixture of its tests.
  "EveryInc/compound-engineering-plugin": { url: "https://github.com/EveryInc/compound-engineering-plugin.git", commit: "3caca6887f0f81651556f5c6479b7c314343cfe7", without: [".agents", "tests"] },
};

/** The setting with the ids of the defaults that this installation was given, whether it still has them or not. */
const GIVEN = "defaultSkillRepos";
/** Nobody waits for these, so one that hangs is given up on. */
const PATIENCE_MS = 10 * 60_000;

/** One spelling for the addresses that lead to the same repository. Hosts have no case, and on GitHub neither have names. */
function plain(url: string): string {
  const bare = url.replace(/\/+$/, "").replace(/\.git$/, "");
  const [, at, path] = /^https:\/\/([^/]+)(\/.*)$/.exec(bare) ?? [];
  if (!at || !path) return bare;
  const host = at.toLowerCase().replace(/:443$/, "").replace(/^www\.(?=github\.com$)/, "");
  return `https://${host}${host === "github.com" ? path.toLowerCase() : path}`;
}

/** The very same repository, however its address was typed, and not one with its name elsewhere. */
const same = (a: { id: string; url: string }, b: { id: string; url: string }) => a.id.toLowerCase() === b.id.toLowerCase() && plain(a.url) === plain(b.url);

function remote(input: string) {
  const name = input.replace(/\/+$/, "");
  const url = name.startsWith("https://") ? name : `https://github.com/${name}`;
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

/** Without the folders that are left out, so that no skill has their files, not even one whose folder they are in. */
async function tree(dir: string, commit: string, without: string[], signal?: AbortSignal): Promise<File[]> {
  const out = await git(dir, ["ls-tree", "-rlz", commit], { signal });
  return out.split("\0").filter(Boolean).map((entry) => {
    const tab = entry.indexOf("\t");
    const [mode, , oid, size] = entry.slice(0, tab).split(/ +/);
    return { path: entry.slice(tab + 1), mode: mode!, oid: oid!, size: Number(size) || 0 };
  }).filter((f) => !without.some((w) => f.path.startsWith(w + "/")));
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

async function scan(dir: string, repository: string, commit: string, without: string[], signal: AbortSignal) {
  const all = await tree(dir, commit, without, signal);
  const skills: RepoSkill[] = [];
  for (const entry of all) {
    if (entry.path.split("/").at(-1) !== "SKILL.md") continue;
    signal.throwIfAborted();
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
  /** The fetches under way. One that was called off stays here until it has let go of its folder; `done` never fails. */
  private readonly fetching = new Map<string, { off: AbortController; done: Promise<void> }>();
  private readonly listeners = new Set<Removed>();
  /** Defaults that are being fetched for the first time. */
  private readonly firsts = new Map<string, Promise<void>>();
  private readonly ended = new AbortController();

  constructor(private readonly app: Controller, private readonly resolve = remote, private readonly root = () => join(paths.mirrors(), "..", "skill-repos"), private readonly defaults: Record<string, DefaultRepo> = DEFAULTS) {}

  /**
   * Gives this installation the defaults it was never given, then fetches those that
   * weren't yet, now or at an earlier start. One that was removed stays away, as its id
   * stays in the record. Nothing waits for this, and a failure is only noted at the entry.
   */
  async start(): Promise<void> {
    this.sweep();
    try {
      if (!loadConfig().defaultSkillRepos) return;
    } catch {
      return; // Whoever needs the file says what is wrong with it.
    }
    const { settings, skillRepos } = this.app.store;
    const given = new Set<string>(JSON.parse(settings.get(GIVEN)?.value ?? "[]"));
    const fresh = Object.entries(this.defaults).filter(([id]) => !given.has(id));
    const here = skillRepos.all();
    for (const [id, { url, commit }] of fresh) if (!here.some((r) => r.id === id || same(r, { id, url }))) skillRepos.put({ id, url, commit, projects: [], skills: [], waiting: {} });
    if (fresh.length) settings.put({ id: GIVEN, value: JSON.stringify([...given, ...fresh.map(([id]) => id)]) });
    await Promise.allSettled(skillRepos.all().filter((r) => r.waiting).map((r) => this.first(r.id)));
  }

  stop(): void {
    this.ended.abort();
  }

  /** Mindhead may have ended before a fetch cleared its folder away: one that was removed meanwhile, or never got to be in the list. */
  private sweep(): void {
    const root = this.root();
    let names: string[];
    try {
      names = readdirSync(root);
    } catch {
      return; // Nothing was fetched yet.
    }
    const known = new Set(this.app.store.skillRepos.all().map((r) => this.dir(r.id)));
    for (const name of names) {
      const dir = join(root, name);
      if (/^[0-9a-f]{64}\.git$/.test(name) && !known.has(dir)) this.clear(dir);
    }
  }

  /** What can't be removed now is tried again at the next start. */
  private clear(dir: string): void {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch (err) {
      console.error(`couldn't remove ${dir}: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Fetches a default that has yet to be, at the commit this release names. Who asks meanwhile gets the same answer. */
  private first(id: string): Promise<void> {
    const running = this.firsts.get(id);
    if (running) return running;
    const job = this.fetchFirst(id).finally(() => this.firsts.delete(id));
    this.firsts.set(id, job);
    return job;
  }

  private async fetchFirst(id: string): Promise<void> {
    const { store } = this.app;
    const repo = this.repo(id);
    const { url, commit } = this.defaults[id] ?? repo;
    store.skillRepos.put({ ...repo, url, commit, waiting: {} });
    this.app.changed();
    try {
      await this.fetch(id, url, undefined, commit);
    } catch (err) {
      const problem = err instanceof Error ? err.message : String(err);
      const now = store.skillRepos.get(id);
      if (!now) throw new Error(`${id} was removed`);
      if (this.ended.signal.aborted) throw new Error(`Mindhead stopped before ${id} was fetched`);
      if (!now.waiting) throw err;
      store.skillRepos.put({ ...now, waiting: { problem } });
      this.app.changed();
      throw new Error(fetchFailed(id) + problem);
    }
  }

  private dir(id: string) {
    return join(this.root(), new Bun.CryptoHasher("sha256").update(id).digest("hex") + ".git");
  }

  /** The folders to leave out when it is fetched. */
  private without(id: string, url: string): string[] {
    const known = Object.entries(this.defaults).find(([name, d]) => same({ id: name, url: d.url }, { id, url }));
    return known?.[1].without ?? [];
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

  /** The same files that `scan` saw. An index from before anything was left out has no `without`, and holds until the person's Update. */
  private async files({ repository, commit, path }: RepoSkill): Promise<File[]> {
    return inside(await tree(this.dir(repository), commit, this.repo(repository).without ?? []), path);
  }

  private async content(skill: RepoSkill): Promise<GivenSkill> {
    if (skill.why) throw new Error(skill.why);
    const files = await this.files(skill);
    const checked = checkSkill({ files: await read(this.dir(skill.repository), files), exec: skill.exec });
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
    const entry = (await this.files(skill)).filter((f) => f.path === "SKILL.md");
    if (problem(entry)) return "";
    const files = await read(this.dir(skill.repository), entry);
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
    const here = () => { if (this.app.store.skillRepos.get(id)) throw new Error(`${id} is already here; use mindhead skill repo update ${id}`); };
    here();
    const last = this.fetching.get(id);
    if (last?.off.signal.aborted) {
      await last.done;
      here();
    }
    return this.fetch(id, url, this.projects(projects));
  }

  async update(id: string) {
    const before = this.repo(id);
    // The first time it is what this release names, not what is newest.
    if (before.waiting) await this.first(id);
    const after = before.waiting ? this.repo(id) : await this.fetch(id, before.url);
    const old = new Map(before.skills.map((s) => [s.id, s]));
    return {
      commit: after.commit,
      added: after.skills.filter((s) => !old.has(s.id)).map((s) => s.id),
      changed: after.skills.filter((s) => old.has(s.id) && old.get(s.id)!.rev !== s.rev).map((s) => s.id),
      gone: before.skills.filter((s) => !after.skills.some((n) => n.id === s.id)).map((s) => s.id),
    };
  }

  private idle(id: string) {
    if (this.fetching.has(id)) throw new Error(`wait for ${id} to finish fetching`);
  }

  private async fetch(id: string, url: string, projects?: string[], pin?: string): Promise<SkillRepo> {
    this.idle(id);
    this.ended.signal.throwIfAborted();
    const dir = this.dir(id);
    const off = new AbortController();
    const { promise: done, resolve: finish } = Promise.withResolvers<void>();
    this.fetching.set(id, { off, done });
    const signal = AbortSignal.any([this.ended.signal, off.signal]);
    try {
      mkdirSync(dir, { recursive: true });
      await git(dir, ["init", "-q", "--bare", "."], { signal });
      await git(dir, ["fetch", "-q", "--no-tags", "--no-recurse-submodules", "--depth=1", url, `+${pin ?? "HEAD"}:refs/heads/source`], { signal, ...(pin ? { timeoutMs: PATIENCE_MS } : {}) });
      const commit = (await git(dir, ["rev-parse", "--verify", "refs/heads/source^{commit}"], { signal })).trim();
      const without = this.without(id, url);
      const skills = await scan(dir, id, commit, without, signal);
      signal.throwIfAborted();
      const repo = this.app.store.skillRepos.put({ id, url, commit, skills, ...(without.length ? { without } : {}), projects: projects ? this.projects(projects) : this.repo(id).projects });
      this.app.changed();
      return repo;
    } finally {
      if (!this.app.store.skillRepos.get(id)) this.clear(dir);
      this.fetching.delete(id);
      finish();
    }
  }

  remove(id: string) {
    // The person needn't wait for a fetch they didn't ask for. It is called off, and clears its folder away itself.
    if (!this.repo(id).waiting) this.idle(id);
    const running = this.fetching.get(id);
    if (running) running.off.abort();
    else rmSync(this.dir(id), { recursive: true, force: true });
    this.app.store.skillRepos.delete(id);
    for (const f of this.listeners) f(id);
    this.app.changed();
  }
}
