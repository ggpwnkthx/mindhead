import type { SkillSource } from "./types.ts";

/** Both ends check what will become a folder or a file in a workspace. */
export interface GivenSkill {
  id: string;
  rev: string;
  files: Record<string, string>;
  exec: string[];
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
