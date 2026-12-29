import { change, type ActivityEvent, type ActivityPage, type ToolCall } from "../../../shared/activity.ts";
import { lookBack } from "../chat/conversation.ts";

export const kinds = ["messages", "commands", "edits", "reads", "tests", "mindhead"] as const;
export type Kind = typeof kinds[number];

export interface Entry {
  event: ActivityEvent;
  kind: Kind;
  paths: string[];
  failed: boolean;
}

type ToolEvent = ActivityEvent & ToolCall;
const shellTest = /^(?:(?:bun|npm|pnpm|yarn|deno|cargo|go|mix) (?:run )?(?:test|tests|test:[\w:-]+)\b|(?:npx |bunx |uv run |python[\d.]* -m )?(?:vitest|jest|pytest|playwright test|unittest)\b|make test\b|dotnet test\b|(?:\.\/)?(?:gradlew|mvn) test\b)/;

export function commandText(event: ToolEvent): string {
  const args = argumentsOf(event.input);
  const command = args?.command ?? args?.cmd;
  return typeof command === "string" ? command.slice(0, 8000) : event.title.slice(0, 300);
}

function argumentsOf(input: string): Record<string, unknown> | undefined {
  if (!input.startsWith("{")) return undefined;
  try { return JSON.parse(input.slice(0, 8000)); } catch { return undefined; }
}

function pathOf(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 500 || /[\x00-\x1f\x7f]/.test(value)) return;
  const relative = value.replace(/^\/workspace\//, "");
  if (relative.startsWith("/") || relative.startsWith("~") || relative.endsWith("/")) return;
  const names = relative.split("/").filter(name => name && name !== ".");
  if (!names.length || names.includes("..") || names[0] === ".git") return;
  return names.join("/");
}

export function eventPaths(event: ActivityEvent): string[] {
  if (event.kind === "note") {
    const path = pathOf(event.path);
    return path ? [path] : [];
  }
  if (event.kind !== "tool" || (event.tool !== "edit" && event.tool !== "read")) return [];
  const args = argumentsOf(event.input);
  const candidates = new Set<string>();
  const add = (value: unknown) => {
    const path = pathOf(value);
    if (path) candidates.add(path);
  };
  add(args?.file_path ?? args?.path);
  if (event.tool === "edit") {
    const patch = typeof args?.patch === "string" ? args.patch : typeof args?.input === "string" ? args.input : event.input;
    for (const match of patch.slice(0, 8000).matchAll(/^\*\*\* (?:Update File|Add File|Delete File|Move to): (.+)$/gm)) add(match[1]);
  }
  // Older transcript entries may only have a path in the title.
  if (!candidates.size && event.title !== event.name && /[./]/.test(event.title)) add(event.title);
  return [...candidates];
}

export function toEntry(event: ActivityEvent): Entry {
  let kind: Kind = "mindhead";
  if (event.kind === "person" || event.kind === "agent" || (event.kind === "message" && event.by === "agent")) kind = "messages";
  if (event.kind === "tool") {
    switch (event.tool) {
      case "command": {
        const test = commandText(event).split(/&&|\|\||;|\n/).some(part => shellTest.test(part.trimStart()));
        kind = test ? "tests" : "commands";
        break;
      }
      case "edit": kind = "edits"; break;
      case "read": case "search": case "web": kind = "reads"; break;
      default: kind = "commands";
    }
  }
  return { event, kind, paths: eventPaths(event), failed: (event.kind === "tool" && event.ok === false) || (event.kind === "task" && event.state === "failed") };
}

export interface Turn {
  id: string;
  at: number;
  lastAt: number;
  prompt?: Entry;
  trigger?: string;
  entries: Entry[];
  /** An explicit marker lets us attach a prompt delivered just before it. */
  startAt?: number;
  ended?: boolean;
  ms?: number;
}

/** The controller tells of a restart in a message, under a name of its own. */
export const isRestart = (e: ActivityEvent) => e.kind === "message" && e.by === "mindhead" && e.id.endsWith(":restart");
const isPrompt = (e: ActivityEvent) => e.kind === "person" || (e.kind === "message" && e.by === "agent");
const isWork = ({ event }: Entry) => event.kind === "agent" || event.kind === "thinking" || event.kind === "tool";

export function groupTurns(events: readonly ActivityEvent[]): Turn[] {
  const turns: Turn[] = [];
  let turn: Turn | undefined;
  let split = false;
  const begin = (e: ActivityEvent) => {
    split = false;
    turn = { id: e.id, at: e.at, lastAt: e.at, entries: [] };
    turns.push(turn);
    return turn;
  };
  for (const event of events) {
    if (event.kind === "turn-start") {
      // Starting the harness can take a while. A message can arrive before it starts working.
      const next = turn && !turn.ended && (turn.startAt === undefined ? turn.prompt || turn.trigger : !turn.entries.length)
        ? turn : begin(event);
      next.startAt ??= event.at;
      next.lastAt = event.at;
      continue;
    }
    if (event.kind === "turn-end") {
      if (turn && !turn.ended) {
        turn.ended = true;
        turn.lastAt = event.at;
        turn.ms = (split ? undefined : event.ms) ?? (turn.startAt === undefined ? undefined : Math.max(0, event.at - turn.startAt));
      }
      continue;
    }
    const prompt = isPrompt(event);
    const trigger = (event.kind === "message" && event.by === "mindhead") || (event.kind === "answer" && event.by === "person")
      ? isRestart(event) ? event.text.replace(/^r/, "R") : event.text : undefined;
    const followsWork = (prompt || trigger) && turn && !turn.ended && turn.entries.some(isWork);
    // A second prompt can arrive within one harness turn. Its end marker
    // measures the whole turn, so time each part from its own start.
    if (prompt && turn && !turn.ended && turn.startAt !== undefined && (turn.prompt || followsWork)) {
      turn.ended = true;
      turn.lastAt = event.at;
      turn.ms = Math.max(0, event.at - turn.startAt);
      begin(event).startAt = event.at;
      split = true;
    } else if (!turn || (turn.ended && (event.kind === "start" || prompt || trigger))
      || (prompt && (turn.prompt || followsWork || (turn.startAt === undefined && turn.entries.length > 0)))) begin(event);
    const next = turn!;
    const entry = toEntry(event);
    if (prompt) next.prompt = entry;
    if (trigger && !next.prompt && !followsWork) next.trigger ??= trigger;
    next.entries.push(entry);
    next.lastAt = event.at;
    if (event.kind === "exit" || event.kind === "signed-out") next.ended = true;
  }
  return turns.filter(turn => turn.entries.length || (turn.startAt !== undefined && !turn.ended));
}

export function turnTitle(turn: Turn): string {
  const prompt = turn.prompt?.event;
  if (prompt && "text" in prompt) return prompt.text.slice(0, 400);
  if (turn.trigger) return turn.trigger.slice(0, 400).split("\n", 1)[0]!;
  if (turn.startAt !== undefined) return "Turn";
  return turn.entries.some(entry => entry.event.kind === "tool") ? "Earlier activity" : "Between turns";
}

const isEdit = (entry: Entry): entry is Entry & { event: ToolEvent } => entry.event.kind === "tool" && entry.event.tool === "edit" && entry.event.ok === true;

export function summarise(entries: readonly Entry[]) {
  const summary = { commands: 0, edited: 0, added: 0, removed: 0, tests: 0, questions: 0, failed: 0 };
  const files = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === "commands" && entry.event.kind === "tool" && entry.event.tool === "command" && entry.event.name !== "write_stdin") summary.commands++;
    if (entry.kind === "tests") summary.tests++;
    if (entry.event.kind === "question") summary.questions++;
    if (entry.failed) summary.failed++;
    if (isEdit(entry)) {
      for (const path of entry.paths) files.add(path);
      summary.added += entry.event.added ?? 0;
      summary.removed += entry.event.removed ?? 0;
    }
  }
  summary.edited = files.size;
  return summary;
}

export interface TouchedFile { path: string; count: number; at: number }

export function filesTouched(turns: readonly Turn[]): TouchedFile[] {
  const files = new Map<string, TouchedFile>();
  for (const turn of turns) for (const entry of turn.entries) {
    if (!isEdit(entry)) continue;
    const at = entry.event.updatedAt ?? entry.event.at;
    for (const path of entry.paths) {
      const previous = files.get(path);
      if (previous) { previous.count++; previous.at = Math.max(at, previous.at); }
      else files.set(path, { path, count: 1, at });
    }
  }
  return [...files.values()].sort((a, b) => b.at - a.at || a.path.localeCompare(b.path));
}

export interface Filters { kinds: Kind[]; text: string; file?: string; errors: boolean }

function searchable({ event: e, paths }: Entry): string {
  const fields = [...paths];
  if ("text" in e) fields.push(e.text.slice(0, 12000));
  if (e.kind === "tool") fields.push(e.name.slice(0, 128), e.title.slice(0, 300), e.input.slice(0, 8000), e.output?.slice(0, 8000) ?? "", e.diff?.slice(0, 4000) ?? "");
  if (e.kind === "task") fields.push(e.name.slice(0, 250), e.state);
  if (e.kind === "publish") fields.push(e.branch.slice(0, 250), e.head.slice(0, 64));
  if ("n" in e) fields.push("checkpoint " + e.n);
  return fields.join("\n").toLowerCase();
}

export function filterEntries(entries: readonly Entry[], filters: Filters): readonly Entry[] {
  const words = filters.text.slice(0, 200).trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length && !filters.kinds.length && !filters.file && !filters.errors) return entries;
  return entries.filter(entry => {
    if ((filters.kinds.length && !filters.kinds.includes(entry.kind)) || (filters.errors && !entry.failed) || (filters.file && !entry.paths.includes(filters.file))) return false;
    if (!words.length) return true;
    const text = searchable(entry);
    return words.every(word => text.includes(word));
  });
}

/**
 * Where to go on reading. An event can be written down a moment after the time it has, so each
 * look starts a little before the newest one that is known, and goes on from there page by page.
 */
export class Follow {
  private newest?: string;
  /** Within a look that takes more than one page, how far it is. */
  private at?: string;

  /** What to ask with. Without one, it is the newest page. */
  get cursor(): string | undefined {
    return this.at ?? (this.newest === undefined ? undefined : lookBack(this.newest, false));
  }

  /** True if this look isn't at its end yet. */
  took(page: Pick<ActivityPage, "cursor" | "more">): boolean {
    const asked = this.cursor;
    // The first page has more before it, not after. And a server that doesn't get on would be asked forever.
    const more = asked !== undefined && page.more && page.cursor > asked;
    this.at = more ? page.cursor : undefined;
    if (this.newest === undefined || page.cursor > this.newest) this.newest = page.cursor;
    return more;
  }
}

/** The same array if nothing is new, and the same objects for what didn't change. */
export function mergeEvents(events: readonly ActivityEvent[], incoming: readonly ActivityEvent[]): readonly ActivityEvent[] {
  const merged = new Map(events.map(event => [event.id, event]));
  let changed = false;
  for (const event of incoming) {
    const previous = merged.get(event.id);
    if (previous && (change(event) < change(previous) || JSON.stringify(event) === JSON.stringify(previous))) continue;
    merged.set(event.id, event);
    changed = true;
  }
  if (!changed) return events;
  return [...merged.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function duration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
}

