/** Prompt templates and saved commands: the small things a person keeps and uses again. No React here, so it can be tested. */

import { isBlank } from "./plain.ts";

/** Who something is for: every project, including ones still to come, or a list of project ids. */
export type Scope = "all" | string[];

/** What Mindhead can fill in by itself. */
export const KNOWN = ["project", "branch", "workspace", "base"];

/** Of those, what an agent only has once it exists. In a task for a new one they stay as they are, until the controller has settled both. */
export const LATER: readonly string[] = ["branch", "workspace"];

const BLANK = /\{\{\s*([\w-]+)\s*\}\}/g;
const MAX_TEXT = 20_000;

export interface Blank { name: string; start: number; end: number }

/** Every blank in a text, in order, with where it is. */
export function blanks(text: string): Blank[] {
  return [...text.matchAll(BLANK)].map((m) => ({ name: m[1]!, start: m.index, end: m.index + m[0].length }));
}

/**
 * Fills in the blanks that have a value and leaves the others as they are, so
 * that they can be found again. `left` names those, each once, in the order
 * they come up.
 */
export function fill(body: string, values: Record<string, string | undefined>): { text: string; left: string[] } {
  const { text, left } = fillKeeping(body, values);
  return { text, left };
}

/** As `fill`, and `at` is where in the new text the blanks are that it left. A value can have braces of its own, and those are none. */
export function fillKeeping(body: string, values: Record<string, string | undefined>): { text: string; left: string[]; at: number[] } {
  const left: string[] = [], at: number[] = [];
  let text = "", from = 0;
  for (const { name, start, end } of blanks(body)) {
    text += body.slice(from, start);
    from = end;
    const value = values[name];
    if (value === undefined) {
      if (!left.includes(name)) left.push(name);
      at.push(text.length);
    }
    text += value ?? body.slice(start, end);
  }
  return { text: text + body.slice(from), left, at };
}

/** The blank to go to from a place in the text: the next one, or the one before when going back. Around the end it starts over. Nobody has to go to those in `later`. */
export function nextBlank(text: string, from: number, back = false, later: readonly string[] = []): Blank | undefined {
  const all = blanks(text).filter((b) => !later.includes(b.name));
  if (!all.length) return undefined;
  if (back) return all.filter((b) => b.end <= from).at(-1) ?? all.at(-1);
  return all.find((b) => b.start >= from) ?? all[0];
}

/** What Mindhead knows about a workspace that goes into a template. */
export function knownFor(w: { name: string; branch: string; base: string }, project: string): Record<string, string> {
  return { project, branch: w.branch, workspace: w.name, base: w.base };
}

/** Which blanks of a task are filled in at its start: all that can be, or those that begin at these places. The others are somebody's own words, which happen to have braces. */
export type FillIn = boolean | number[];

/** A task for a new agent, with what is only known now that it has its name and its branch. */
export function fillAtStart(task: string, w: { name: string; branch: string }, which: FillIn = true): string {
  const values: Record<string, string> = { branch: w.branch, workspace: w.name };
  if (!Array.isArray(which)) return which ? fill(task, values).text : task;
  let text = "", from = 0;
  for (const { name, start, end } of blanks(task)) {
    if (!which.includes(start)) continue;
    text += task.slice(from, start) + (values[name] ?? task.slice(start, end));
    from = end;
  }
  return text + task.slice(from);
}

/** What an agent was asked, as it was written: the same for several at one task, though each has its own branch in its prompt. */
export const askedOf = (w: { asked?: string; prompt?: string }): string | undefined => (w.asked ?? w.prompt)?.trim();

export function appliesTo(projects: Scope, projectId: string): boolean {
  return projects === "all" || projects.includes(projectId);
}

/** What is offered for one project, in the order it is kept. */
export function forProject<T extends { projects: Scope }>(items: T[], projectId: string): T[] {
  return items.filter((item) => appliesTo(item.projects, projectId));
}

function text(what: string, value: unknown, max: number): string {
  if (typeof value !== "string" || isBlank(value)) throw new Error(`a ${what} needs some text`);
  if (value.length > max) throw new Error(`keep the ${what} to ${max} characters or fewer`);
  return value.trim();
}

export function checkName(name: unknown): string {
  const checked = text("name", name, 60);
  if (/[\r\n]/.test(checked)) throw new Error("a name is one line");
  return checked;
}

export const checkBody = (body: unknown) => text("template", body, MAX_TEXT);

export function checkCommand(command: unknown): string {
  // A second line would be typed as a second command, or pasted as one, and neither is what a person means.
  const checked = text("command", command, 4000);
  if (/[\r\n]/.test(checked)) throw new Error("a command is one line; keep several lines as several commands");
  return checked;
}

export function checkScope(projects: unknown): Scope {
  if (projects === "all") return "all";
  if (!Array.isArray(projects) || projects.some((id) => typeof id !== "string")) throw new Error("choose all projects or a list of project ids");
  return [...new Set(projects)];
}

/** What a new Mindhead starts with. They are kept like anything else, so they can be changed and deleted. */
export const EXAMPLE_TEMPLATES: { name: string; body: string }[] = [
  { name: "Review my changes", body: "Review the changes on {{branch}} compared with {{base}}. Look for bugs, missing tests, and anything that doesn't fit the rest of the project. Tell me what you find, worst first. Don't change anything yet." },
  { name: "Write tests for", body: "Write tests for {{what}}. Cover the usual cases, and the edge cases that are easy to get wrong. Run the tests when you're done, and fix what they show." },
  { name: "Fix failing CI", body: "The checks on {{branch}} are failing. Find out why, fix it, and run the tests again. Leave everything that isn't part of the failure alone." },
  { name: "Summarise what you did", body: "Summarise what you did on {{branch}}: what changed and why, what you checked, and anything still open. Keep it short enough for a pull request description." },
];

export const EXAMPLE_COMMANDS: { name: string; command: string }[] = [
  { name: "Recent commits", command: "git log --oneline -20" },
];
