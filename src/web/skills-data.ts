import { yamlLanguage } from "@codemirror/lang-yaml";
import { checkSkillPath, reservedSkill } from "../shared/skills.ts";
import type { AppState, PublicSkill, SkillInfo, Workspace } from "../shared/types.ts";
import { fromBase64, toBase64 } from "./base64.ts";

export const SKILL_MD = "SKILL.md";

const MB = 1024 * 1024;
/** Bigger than this, a text file is too much to hold in a text area. */
const MAX_TEXT = 256 * 1024;
const INSTRUCTIONS = "SKILL.md is the instructions above, not one of the files";

type Draft = { name: string; description: string; body: string };
type Source = Draft & { front: string; yaml: string; end: string };

/** The server has already read the YAML fields, including folded descriptions and aliases. */
export function parseSkill(text: string, { id: name, description }: Pick<SkillInfo, "id" | "description">): Source {
  const match = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m.exec(text);
  if (!match || match.index) throw new Error("start SKILL.md with YAML frontmatter between --- lines");
  return { name, description, body: text.slice(match[0].length), front: match[1]!, yaml: match[2]!, end: match[3]! };
}

/** Keep a folder's other frontmatter when editing its instructions or description. */
export function composeSkill({ name, description, body }: Draft, source?: Source): string {
  const desc = JSON.stringify(description.trim());
  if (!source) return `---\nname: ${JSON.stringify(name.trim())}\ndescription: ${desc}\n---\n${body}`;
  let { yaml, end } = source;
  if (description.trim() !== source.description) {
    const doc = yamlLanguage.parser.parse(yaml).topNode.getChild("Document");
    const map = doc?.getChild("BlockMapping") ?? doc?.getChild("FlowMapping");
    const pair = map?.getChildren("Pair").findLast((p) => {
      const key = p.getChild("Key");
      return key && /^(description|"description"|'description')$/.test(yaml.slice(key.from, key.to));
    });
    const colon = pair?.getChild(":");
    const raw = colon?.nextSibling;
    let value = raw;
    if (value?.name === "Anchored" || value?.name === "Tagged") value = value.lastChild;
    if (!colon || !value) throw new Error("edit the description in SKILL.md and import the folder again");
    const start = /\n/.test(yaml.slice(colon.to, value.from)) && value.from === raw?.from ? colon.to : value.from;
    yaml = `${yaml.slice(0, start)}${start === colon.to ? " " : ""}${desc}${yaml.slice(value.to)}`;
  }
  if (body && !end.endsWith("\n")) end += source.front.endsWith("\r\n") ? "\r\n" : "\n";
  return source.front + yaml + end + body;
}

/**
 * The name a folder's SKILL.md gives its skill, or undefined when there is none to read.
 * Only a plain `name:` line between the --- lines counts, so a name in the instructions
 * below them, or folded onto the next line, is not mistaken for one.
 */
export function skillName(text: string): string | undefined {
  const opened = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(text);
  const front = opened && !opened.index ? opened[1] : undefined;
  const line = front && /^["']?name["']?[ \t]*:[ \t]+(["']?)([^\s"']+)\1[ \t]*(?:#.*)?(?=\r?$)/m.exec(front);
  return line?.[2];
}

const SKIP = new Set([".git", "node_modules", ".DS_Store"]);

/** Browsers give paths from the chosen folder's parent, but no executable bits. */
export async function folderSkill(list: ArrayLike<Pick<File, "webkitRelativePath" | "arrayBuffer">>): Promise<{ files: Record<string, string>; exec: string[] }> {
  let root: string | undefined;
  const entries = Array.from(list).flatMap((file) => {
    const [folder, ...parts] = file.webkitRelativePath.split("/");
    if (!folder || !parts.length || (root && folder !== root)) throw new Error("choose one folder with SKILL.md at its top");
    root = folder;
    return parts.some((p) => SKIP.has(p)) ? [] : [{ path: parts.join("/"), file }];
  });
  if (!entries.some((e) => e.path === SKILL_MD)) throw new Error("choose a folder with SKILL.md at its top");
  const files = Object.fromEntries(await Promise.all(entries.map(async ({ path, file }) => [path, toBase64(new Uint8Array(await file.arrayBuffer()))])));
  return { files, exec: [] };
}

// ── A skill's other files ────────────────────────────────────────────────

/** One of a skill's files besides SKILL.md, as the form holds it. */
export type SkillFile = { path: string; data: string; exec: boolean };

/** The bytes of a text, as the form keeps them. */
export const textData = (text: string) => toBase64(new TextEncoder().encode(text));

/** The files of a loaded skill. SKILL.md is the instructions, and the exec list says which can be run. */
export function skillFiles(skill: { content: Record<string, string>; exec: string[] }): SkillFile[] {
  return Object.entries(skill.content).filter(([path]) => path !== SKILL_MD).map(([path, data]) => ({ path, data, exec: skill.exec.includes(path) }));
}

/** What skill.put takes: SKILL.md from the instructions, and the files and the exec list as the form has them. */
export function skillPut(files: SkillFile[], instructions: string): { files: Record<string, string>; exec: string[] } {
  return { files: { ...Object.fromEntries(files.map((f) => [f.path, f.data])), [SKILL_MD]: textData(instructions) }, exec: files.filter((f) => f.exec).map((f) => f.path).sort() };
}

/**
 * Add files under their own names; one whose path is taken replaces that file where it is.
 * A refused path stops all of it, so that nothing is half added.
 */
export function addSkillFiles(files: SkillFile[], added: { path: string; data: string }[]): { files: SkillFile[]; replaced: string[] } {
  let next = files;
  const replaced: string[] = [];
  const taken = new Set(files.map((f) => f.path));
  for (const { path, data } of added) {
    checkSkillPath(path);
    if (path === SKILL_MD) throw new Error(INSTRUCTIONS);
    // Browsers don't say what can be run, so a new file can't be run until it is marked.
    const file = { path, data, exec: false };
    next = taken.has(path) ? next.map((f) => (f.path === path ? file : f)) : [...next, file];
    if (taken.has(path)) replaced.push(path);
    taken.add(path);
  }
  return { files: next, replaced };
}

/** Change a file's path, its bytes or whether it can be run; the other files stay as they are. */
export function changeSkillFile(files: SkillFile[], at: number, patch: Partial<SkillFile>): SkillFile[] {
  return files.map((f, n) => (n === at ? { ...f, ...patch } : f));
}

/** Take a file out. What is sent is made from the list, so it goes from the exec list with it. */
export function removeSkillFile(files: SkillFile[], at: number): SkillFile[] {
  return files.filter((_, n) => n !== at);
}

/** Why each file's path can't be sent, in the server's words where it has them; "" when it can. */
export function skillFileProblems(files: SkillFile[]): string[] {
  return files.map(({ path }, n) => {
    try { checkSkillPath(path); } catch (err) { return err instanceof Error ? err.message : String(err); }
    if (path === SKILL_MD) return INSTRUCTIONS;
    if (files.some((f, k) => k !== n && f.path === path)) return `two files are called ${path}`;
    if (files.some((f) => f.path.startsWith(`${path}/`))) return `use ${path} as a file or a folder, not both`;
    return "";
  });
}

/** How many bytes a base64 string holds. */
export function sizeOf(data: string): number {
  return Math.floor(data.length / 4) * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
}

/** Sizes as the page shows them: "812 bytes", "41 kB", "1.2 MB". */
export function sizeText(size: number): string {
  return size < 1024 ? `${size} ${size === 1 ? "byte" : "bytes"}` : size < MB ? `${Math.round(size / 1024)} kB` : `${(size / MB).toFixed(1)} MB`;
}

/**
 * How much of the server's limits a skill uses, SKILL.md included, and what the server would refuse it for.
 * These are shown as warnings: the server has the last word on them.
 */
export function skillTotals(files: SkillFile[], instructions: string): { files: number; size: number; over: string[] } {
  const md = new TextEncoder().encode(instructions).length;
  const sizes = files.map((f) => sizeOf(f.data));
  const size = sizes.reduce((sum, n) => sum + n, md);
  return {
    files: files.length + 1,
    size,
    over: [
      ...(files.length + 1 > 200 ? ["keep a skill to 200 files or fewer"] : []),
      ...files.flatMap((f, n) => (sizes[n]! > MB ? [`keep ${f.path} to 1 MB or less`] : [])),
      ...(md > MB ? ["keep SKILL.md to 1 MB or less"] : []),
      ...(size > 4 * MB ? ["keep a skill to 4 MB or less"] : []),
    ],
  };
}

/** The text of a file that can be edited here: valid UTF-8 without NUL bytes, and small enough for a text area. */
export function fileText(data: string): string | undefined {
  if (sizeOf(data) > MAX_TEXT) return undefined;
  const bytes = fromBase64(data);
  if (bytes.includes(0)) return undefined;
  // The byte order mark stays part of the text, so that a file isn't changed by being opened.
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return undefined; }
}

/** A text area gives back LF where the file had CRLF; a file that used CRLF throughout gets them back. */
export function keepLineEnds(text: string, before: string): string {
  return before.includes("\r\n") && !/(?<!\r)\n/.test(before) ? text.replace(/\n/g, "\r\n") : text;
}

/** The skills shared with the project and those given to this workspace, the public ones among them. `why` is there when it hasn't got one. */
export function skillsIn(app: Pick<AppState, "skills" | "tasks">, w: Pick<Workspace, "id" | "projectId" | "skills" | "givenSkills" | "skillsMissing" | "publicSkills">): { id: string; own: boolean; why?: string; given?: NonNullable<Workspace["givenSkills"]>[number]; public?: PublicSkill }[] {
  const lacking = app.tasks.find((t) => t.workspaceId === w.id)?.lacking;
  const given = w.givenSkills ?? [];
  const here = app.skills.filter((s) => !reservedSkill(s.id) && !given.some((g) => g.id === s.id) && (s.projects === "all" || s.projects.includes(w.projectId) || w.skills?.includes(s.id)));
  const gone = (w.skills ?? []).filter((id) => !here.some((s) => s.id === id) && !given.some((s) => s.pick === id));
  return [
    ...given.map((g) => ({ id: g.pick, own: true, why: w.skillsMissing?.[g.pick], given: g })),
    ...here.map((s) => ({ id: s.id, own: !!w.skills?.includes(s.id), why: s.missing?.find((m) => m.workspaceId === w.id)?.why })),
    // The library has the folder name first, see skillsFor in core/skills.ts.
    ...(w.publicSkills ?? []).map((p) => ({ id: p.id, own: true, why: here.some((s) => s.id === p.name) ? `its agent gets the library's skill ${p.name}, which has the same folder name` : w.skillsMissing?.[p.name], public: p })),
    ...gone.map((id) => ({ id, own: true, why: lacking?.[id] ?? "it isn't in the library any more" })),
  ].sort((a, b) => Number(b.own) - Number(a.own) || a.id.localeCompare(b.id));
}

/** A project's own setting cannot take away a skill shared with every project. */
export function setSkillProject(projects: SkillInfo["projects"], id: string, on: boolean): SkillInfo["projects"] {
  if (projects === "all" || projects.includes(id) === on) return projects;
  return on ? [...projects, id] : projects.filter((p) => p !== id);
}
