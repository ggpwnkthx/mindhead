/** What the controller remembers: small documents in SQLite, and secrets in a file only you can read. */

import { Database } from "bun:sqlite";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { AgentMessage, HostConfig, InboxItem, PendingAssessment, ProjectConfig, PromptTemplate, QueuedMessage, RemovedWorkspace, ReviewNote, Said, SavedCommand, Schedule, SkillAssessment, SkillDecision, SkillRepo, Task, WorkspaceConfig } from "../shared/types.ts";
import type { SshKeyUse } from "../shared/ssh-keys.ts";
import type { TestCommand, TestRun } from "../shared/tests.ts";
import type { Device } from "./devices.ts";
import type { Remembered } from "./forwards.ts";
import type { RememberedPreview } from "./preview.ts";
import type { KeptSkill } from "./public-skills.ts";
import type { StoredSkill } from "./skills.ts";
import type { Known as StoredUsage } from "./usage.ts";
import { paths } from "./paths.ts";

interface Kinds {
  host: HostConfig;
  project: ProjectConfig;
  workspace: WorkspaceConfig;
  testRuns: { id: string; runs: TestRun[]; command?: TestCommand };
  inbox: InboxItem;
  note: ReviewNote;
  schedule: Schedule;
  setting: { id: string; value: string };
  /** By workspace; an orchestrator has one more for each branch it published, as "<workspace>/<branch>". */
  pr: { id: string; number: number; url: string; state: string };
  task: Task;
  /** The last workspaces that were removed, the oldest first; see workspaces.ts. */
  removed: RemovedWorkspace;
  message: AgentMessage;
  /** What a person lined up for an agent; see queue.ts. */
  queued: QueuedMessage;
  /** By workspace: what was said to its agent, and what it said when a turn ended. */
  said: { id: string; said: Said[] };
  forward: Remembered;
  preview: RememberedPreview;
  device: Device;
  skillRepo: SkillRepo;
  skill: StoredSkill;
  /** By project and content; see public-skills.ts, like the next. */
  skillDecision: SkillDecision;
  keptSkill: KeptSkill;
  /** By content; see assessments.ts, like the next. */
  assessment: SkillAssessment;
  assessing: PendingAssessment;
  template: PromptTemplate;
  command: SavedCommand;
  /** By provider: what its service last said, and what Mindhead saw. */
  usage: StoredUsage;
  /** By key: its last uses, the newest first; see ssh-keys.ts. */
  sshKeyUses: { id: string; uses: SshKeyUse[] };
}

export class Collection<T extends { id: string }> {
  private readonly items = new Map<string, T>();

  constructor(
    private readonly db: Database,
    private readonly kind: string,
  ) {
    for (const row of db.query("select json from docs where kind = ? order by rowid").all(kind) as { json: string }[]) {
      const item = JSON.parse(row.json) as T;
      this.items.set(item.id, item);
    }
  }

  get(id: string): T | undefined {
    return this.items.get(id);
  }

  all(): T[] {
    return [...this.items.values()];
  }

  put(item: T): T {
    this.items.set(item.id, item);
    this.db.query("insert into docs (kind, id, json) values (?1, ?2, ?3) on conflict (kind, id) do update set json = ?3").run(this.kind, item.id, JSON.stringify(item));
    return item;
  }

  delete(id: string): void {
    this.items.delete(id);
    this.db.query("delete from docs where kind = ? and id = ?").run(this.kind, id);
  }

  deleteWhere(test: (item: T) => boolean): void {
    for (const item of this.all()) if (test(item)) this.delete(item.id);
  }
}

export class Store {
  private readonly db: Database;
  readonly hosts: Collection<Kinds["host"]>;
  readonly projects: Collection<Kinds["project"]>;
  readonly workspaces: Collection<Kinds["workspace"]>;
  readonly testRuns: Collection<Kinds["testRuns"]>;
  readonly inbox: Collection<Kinds["inbox"]>;
  readonly notes: Collection<Kinds["note"]>;
  readonly schedules: Collection<Kinds["schedule"]>;
  readonly settings: Collection<Kinds["setting"]>;
  readonly prs: Collection<Kinds["pr"]>;
  readonly tasks: Collection<Kinds["task"]>;
  readonly removed: Collection<Kinds["removed"]>;
  readonly messages: Collection<Kinds["message"]>;
  readonly queued: Collection<Kinds["queued"]>;
  readonly said: Collection<Kinds["said"]>;
  readonly forwards: Collection<Kinds["forward"]>;
  readonly previews: Collection<Kinds["preview"]>;
  readonly devices: Collection<Kinds["device"]>;
  readonly skillRepos: Collection<Kinds["skillRepo"]>;
  readonly skills: Collection<Kinds["skill"]>;
  readonly skillDecisions: Collection<Kinds["skillDecision"]>;
  readonly keptSkills: Collection<Kinds["keptSkill"]>;
  readonly assessments: Collection<Kinds["assessment"]>;
  readonly assessing: Collection<Kinds["assessing"]>;
  readonly templates: Collection<Kinds["template"]>;
  readonly commands: Collection<Kinds["command"]>;
  readonly usage: Collection<Kinds["usage"]>;
  readonly sshKeyUses: Collection<Kinds["sshKeyUses"]>;

  constructor(file = paths.database()) {
    this.db = new Database(file, { create: true });
    this.db.run("pragma journal_mode = wal");
    this.db.run("create table if not exists docs (kind text not null, id text not null, json text not null, primary key (kind, id))");
    if (file !== ":memory:") chmodSync(file, 0o600);
    this.hosts = new Collection(this.db, "host");
    this.projects = new Collection(this.db, "project");
    this.workspaces = new Collection(this.db, "workspace");
    this.testRuns = new Collection(this.db, "test-runs");
    this.inbox = new Collection(this.db, "inbox");
    this.notes = new Collection(this.db, "note");
    this.schedules = new Collection(this.db, "schedule");
    this.settings = new Collection(this.db, "setting");
    this.prs = new Collection(this.db, "pr");
    this.tasks = new Collection(this.db, "task");
    this.removed = new Collection(this.db, "removed");
    this.messages = new Collection(this.db, "message");
    this.queued = new Collection(this.db, "queued");
    this.said = new Collection(this.db, "said");
    this.forwards = new Collection(this.db, "forward");
    this.previews = new Collection(this.db, "preview");
    this.devices = new Collection(this.db, "device");
    this.skillRepos = new Collection(this.db, "skillRepo");
    this.skills = new Collection(this.db, "skill");
    this.skillDecisions = new Collection(this.db, "skillDecision");
    this.keptSkills = new Collection(this.db, "keptSkill");
    this.assessments = new Collection(this.db, "assessment");
    this.assessing = new Collection(this.db, "assessing");
    this.templates = new Collection(this.db, "template");
    this.commands = new Collection(this.db, "command");
    this.usage = new Collection(this.db, "usage");
    this.sshKeyUses = new Collection(this.db, "sshKeyUses");
  }

  close(): void {
    this.db.close();
  }
}

/**
 * API keys and the like. A secret has a scope: "all", or a project's id.
 *
 * They go into a workspace through its link, as the environment of the
 * processes that are started there. They are never in a container's
 * configuration, an image, a label or a command line, so `inspect` on the
 * host doesn't show them.
 */
export class Secrets {
  private data: Record<string, Record<string, string>>;

  constructor(private readonly file = paths.secretsFile()) {
    this.data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }

  list(): { name: string; scope: string }[] {
    return Object.entries(this.data).flatMap(([scope, all]) => Object.keys(all).map((name) => ({ name, scope })));
  }

  set(scope: string, name: string, value: string): void {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`"${name}" is not a valid name for an environment variable`);
    (this.data[scope] ??= {})[name] = value;
    this.save();
  }

  delete(scope: string, name: string): void {
    delete this.data[scope]?.[name];
    this.save();
  }

  get(scope: string, name: string): string | undefined {
    return this.data[scope]?.[name];
  }

  /** What a workspace gets: what its harness asks for, and everything set for its project on purpose. */
  forWorkspace(projectId: string, wanted: string[]): Record<string, string> {
    const env: Record<string, string> = {};
    for (const name of wanted) if (this.data.all?.[name]) env[name] = this.data.all[name];
    return { ...env, ...this.data[projectId] };
  }

  private save(): void {
    const temp = `${this.file}.new`;
    writeFileSync(temp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, this.file);
  }
}
