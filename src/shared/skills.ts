import type { InboxItem, PublicSkill, Task } from "./types.ts";

/** Both ends check what will become a folder or a file in a workspace. */
export interface GivenSkill {
  id: string;
  rev: string;
  files: Record<string, string>;
  exec: string[];
}

/** What a person is told about a skill a workspace should have but didn't take. */
export function missingLine(workspace: string, why: string): string {
  return `${workspace} hasn't got it: ${why}`;
}

export function checkSkillName(name: unknown): string {
  if (name === "mindhead") throw new Error("mindhead is reserved; choose another skill name");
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

const asksFor = (i: InboxItem, t: Pick<Task, "projectId" | "publicSkills">): boolean => i.kind === "skill" && i.answeredAt === undefined && i.skill?.projectId === t.projectId && !!t.publicSkills?.some((s) => s.rev === i.skill!.rev);
/** The public skills that keep a task waiting for the person, as the Inbox has them. */
export const awaited = (t: Task, inbox: InboxItem[]): string[] => (t.state === "waiting" ? inbox.filter((i) => asksFor(i, t)).map((i) => i.skill!.id) : []);
/** The tasks that wait for what is asked. */
export const waitingFor = (i: InboxItem, tasks: Task[]): Task[] => tasks.filter((t) => t.state === "waiting" && asksFor(i, t));
