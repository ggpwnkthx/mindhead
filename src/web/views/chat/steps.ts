/** What a step of an agent was about: the file, the command, the change. Harnesses each have their own words for it. */

import { type FileDiff, type Line, parseDiff } from "../../diff.ts";
import { filePath } from "./markdown.ts";
import type { Step } from "./turns.ts";

/** Where the server cuts what went in and what came out, and a change. */
const CUT = 8000;
const CUT_DIFF = 4000;
export const isCut = (text: string | undefined, diff = false) => (text?.length ?? 0) >= (diff ? CUT_DIFF : CUT);

function args(step: Step): Record<string, unknown> {
  // What was cut off isn't JSON any more.
  try { const x: unknown = JSON.parse(step.input); return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {}; } catch { return {}; }
}
const text = (x: unknown) => (typeof x === "string" && x.trim() ? x : undefined);

/** The file it read or changed, if it is one of the workspace's. Elsewhere there is no tab for it. */
export function fileOf(step: Step): string | undefined {
  if (step.tool !== "read" && step.tool !== "edit") return undefined;
  const a = args(step);
  return filePath(text(a.file_path) ?? text(a.path) ?? text(a.notebook_path) ?? step.title)?.path;
}

/** A command as it was typed, with its line breaks, which a title doesn't have. */
export function commandOf(step: Step): string {
  const a = args(step);
  const list = Array.isArray(a.command) ? a.command.filter((x) => typeof x === "string").join(" ") : undefined;
  return text(a.command) ?? text(a.cmd) ?? text(list) ?? (step.input.startsWith("{") ? step.title : step.input || step.title);
}

/** What went in, a line for each part. */
export function inputOf(step: Step): string {
  const parts = Object.entries(args(step));
  if (!parts.length) return step.input === "{}" ? "" : step.input;
  return parts.map(([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`).join("\n");
}

/** The colours a program gives its output are for terminals. Their first character was taken out on the way here, which leaves the rest. */
export const outputOf = (step: Step) => (step.output ?? "").replace(/\x1b?\[(?:\d{1,3}(?:;\d{1,3})*)?m/g, "").replace(/\n+$/, "");

/**
 * The change an edit made, as the rest of the window has them. A harness only
 * says which lines went and which came, or gives a patch in a format of its
 * own; neither says where in the file that is, so there are no line numbers.
 */
export function editOf(step: Step): FileDiff[] {
  if (!step.diff) return [];
  if (step.diff.startsWith("diff --git ")) return parseDiff(step.diff);
  const files: FileDiff[] = [];
  const begin = (path: string, status: FileDiff["status"] = "modified") => files.push({ path, status, binary: false, hunks: [{ header: "", lines: [] }], additions: 0, deletions: 0 });
  const patch = /^\*\*\* (?:Begin Patch|(?:Update|Add|Delete) File: )/m.test(step.diff);
  if (!patch) begin(fileOf(step) ?? step.title);
  for (const line of step.diff.split("\n")) {
    const head = patch && /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(line);
    if (head) { begin(head[2]!, head[1] === "Add" ? "added" : head[1] === "Delete" ? "deleted" : "modified"); continue; }
    const file = files.at(-1);
    if (!file || (patch && line.startsWith("*** "))) continue;
    if (patch && line.startsWith("@@")) { if (file.hunks.at(-1)!.lines.length) file.hunks.push({ header: "", lines: [] }); file.hunks.at(-1)!.header = line.slice(2).trim(); continue; }
    const kind: Line["kind"] = line[0] === "+" ? "add" : line[0] === "-" ? "del" : "context";
    if (kind === "add") file.additions++;
    if (kind === "del") file.deletions++;
    file.hunks.at(-1)!.lines.push({ kind, text: kind === "context" && line[0] !== " " ? line : line.slice(1) });
  }
  // The empty line at the end of a patch.
  for (const f of files) for (const h of f.hunks) if (h.lines.at(-1)?.kind === "context" && !h.lines.at(-1)!.text) h.lines.pop();
  return files;
}
