import type { Crew, InboxItem, PublicSkill, SkillAssessment, SkillSource, Task } from "./types.ts";

/** Both ends check what will become a folder or a file in a workspace. */
export interface GivenSkill {
  id: string;
  rev: string;
  files: Record<string, string>;
  exec: string[];
}

/** The longest id a skill can be named by. A public one has its folder's path in it when two share a name. */
export const SKILL_ID_MAX = 512;

export interface SkillHit {
  name: string;
  description: string;
  source: string;
  runs: boolean;
  state: "ready" | "needs approval" | "needs assessment";
}

/** A repository choice in the window names the commit the person saw. */
export type SkillPick = string | { id: string; commit: string };

export interface PersonalSkill extends GivenSkill {
  pick: string;
  source?: SkillSource;
}

export type SkillRefresh = "live" | "restart" | { command: string };

export const FIXED_SKILLS = "This agent's skills are fixed when it starts.";

export interface SkillChange {
  when?: string;
  why?: string;
}

export function skillWhen(refresh: SkillRefresh | undefined, agentRunning: boolean): string {
  if (!agentRunning) return "It takes effect when the agent starts.";
  if (refresh === "live") return "It takes effect in the running session.";
  if (refresh && typeof refresh === "object") return `Run ${refresh.command} in the agent's terminal to use it now, or start the agent again.`;
  return "It takes effect when the agent is started again.";
}

/** What a person is told about a skill a workspace should have but didn't take. */
export function missingLine(workspace: string, why: string): string {
  return `${workspace} hasn't got it: ${why}`;
}

export function reservedSkill(name: unknown): string | undefined {
  if (name === "mindhead" || name === "find-skills") return `${name} is reserved by Mindhead. No agent gets this copy. Rename it and add it again.`;
}

export function checkSkillName(name: unknown): string {
  const why = reservedSkill(name);
  if (why) throw new Error(why);
  if (typeof name !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error("use 1 to 64 lowercase letters, digits or hyphens for the skill name, starting with a letter or digit");
  return name;
}

export function checkSkillPath(path: unknown): string {
  if (typeof path !== "string" || /[\\\0]/.test(path) || path.split("/").some((p) => !p || p === "." || p === "..")) throw new Error(`use a path inside the skill folder, not "${path}"`);
  return path;
}

export const copyNotice = "A copy is yours. Agents get it like any library skill, without approval or assessment.";

export function skillChanges(diff: { added: string[]; changed: string[]; gone: string[] }) {
  return [`New: ${diff.added.join(", ") || "none"}`, `Changed: ${diff.changed.join(", ") || "none"}`, `Gone: ${diff.gone.join(", ") || "none"}`].join("\n");
}

type Skilled = Pick<Task, "skills" | "publicSkills">;
/** Everything a task was given, by the names it is given with. */
export const skillIds = (t: Skilled): string[] => [...(t.skills ?? []), ...(t.publicSkills ?? []).map((s) => s.id)];
/** The same as folders in its workspace. */
export const skillFolders = (t: Skilled): string[] => [...(t.skills ?? []), ...(t.publicSkills ?? []).map((s) => s.name)];
/** Where a public one is from, in a line. */
export const skillOrigin = (s: PublicSkill): string => `${s.id} at ${s.commit.slice(0, 10)}`;

/** The public skills a task waits with: its own before it starts, and after that those of a restart that is held back. */
export const waitsWith = (t: Pick<Task, "state" | "publicSkills" | "restart">): PublicSkill[] => (t.state === "waiting" ? t.publicSkills : (t.state === "running" || t.state === "review") && t.restart?.held ? t.restart.publicSkills : undefined) ?? [];

const asksFor = (i: InboxItem, t: Pick<Task, "projectId" | "publicSkills">): boolean => i.kind === "skill" && i.answeredAt === undefined && i.skill?.projectId === t.projectId && !!t.publicSkills?.some((s) => s.rev === i.skill!.rev);
/** The public skills that keep a task waiting for the person, as the Inbox has them. */
export const awaited = (t: Task, inbox: InboxItem[]): string[] => (t.state === "waiting" ? inbox.filter((i) => asksFor(i, t)).map((i) => i.skill!.id) : []);
/** The public skills that keep a task waiting for a model to look them over. */
export const unassessed = (t: Task, crew: Pick<Crew, "assessSkills" | "publicSkills"> | undefined, done: Pick<SkillAssessment, "id">[]): string[] => (t.state === "waiting" && crew?.assessSkills && crew.publicSkills !== "off" ? (t.publicSkills ?? []).filter((s) => !done.some((a) => a.id === s.rev)).map((s) => s.id) : []);
/** The tasks that wait for what is asked, to start or to be restarted. */
export const waitingFor = (i: InboxItem, tasks: Task[]): Task[] => tasks.filter((t) => asksFor(i, { projectId: t.projectId, publicSkills: waitsWith(t) }));
