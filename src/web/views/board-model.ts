/**
 * Which card is in which column of the board, and what dragging one means.
 * Nothing of React here, so that it can be tried without a browser.
 */

import { awaited, unassessed } from "../../shared/skills.ts";
import { clockAt } from "../../shared/usage.ts";
import { crewOf, type AppState, type InboxItem, type Task, type Workspace } from "../../shared/types.ts";
import { type Need, needsOf, openItems } from "../attention.ts";
import type { Status } from "../status.ts";

/** In the order a piece of work goes through them. */
export const COLUMNS = ["planned", "working", "needs", "check", "idle", "done"] as const;
export type Column = (typeof COLUMNS)[number];

export const COLUMN_NAMES: Record<Column, string> = { planned: "Planned", working: "Working", needs: "Needs you", check: "To check", idle: "Idle", done: "Done" };

/** What became of the work on a branch. */
export type Work = "none" | "unpublished" | "published" | "merged";

export function workOf(w: Pick<Workspace, "changes" | "origin" | "pr">): Work {
  const c = w.changes;
  const published = w.origin?.published;
  // Pushed, and nothing was done since.
  const out = !!published && published.head === c?.head && !c?.dirty;
  const merged = w.pr?.state.toUpperCase() === "MERGED" || !!published?.merged;
  if (merged && !c?.dirty && (!published || published.head === c?.head)) return "merged";
  if (out) return "published";
  return c && (c.files > 0 || c.ahead > 0 || c.dirty) ? "unpublished" : "none";
}

export interface Facts {
  /** The task's state, where the card is of one. */
  task?: Task["state"];
  /** Its workspace's, where there is one. What waits for the person is in it. */
  status?: Status;
  archived?: boolean;
  /** It reported that it finished, and that wasn't marked as read. */
  reported?: boolean;
  work?: Work;
}

/** Exactly one column for any of them. The first rule that fits counts. */
export function columnOf({ task, status, archived, reported, work = "none" }: Facts): Column {
  if (archived) return "done";
  if (status === "waiting" || status === "failed" || task === "failed") return "needs";
  if (task === "waiting") return "planned";
  // Setting up, or going away.
  if (status === "building") return "working";
  if (task === "dropped") return "done";
  if (task === "done") return status === "working" ? "working" : "done";
  if (task === "review") return "check";
  // Its orchestrator looks after it until it reports, so a finished turn is nothing for the person.
  if (task === "running") return status === "stopped" || status === "lost" ? "idle" : "working";
  switch (status) {
    case "working":
    case "held": return "working";
    case "lost": return "idle";
    default:
      if (work === "published" || work === "merged") return "done";
      if (status === "done") return "check";
      // Stays there after it was looked at, until the work has gone somewhere.
      return status === "ready" && (reported || work === "unpublished") ? "check" : "idle";
  }
}

export interface Card {
  /** Stays the same while the card moves. */
  key: string;
  projectId: string;
  task?: Task;
  w?: Workspace;
  status?: Status;
  column: Column;
  /** In Done, what is folded away. */
  folded?: "dropped" | "archived";
  /** What waits for the person, the most pressing first. The same as on the agent's own page and in the list. */
  needs: Need[];
  /** It asked the person something. That is still so when it is stopped, or put away and brought back. */
  asked?: boolean;
  report?: InboxItem;
  /** A question it put to another agent. */
  askedAgent?: InboxItem;
}

type State = Pick<AppState, "workspaces" | "tasks" | "inbox" | "projects">;

/** A task and its workspace are one card. In an order that doesn't change while things happen. */
export function cardsOf(app: State, projectIds: ReadonlySet<string>, statusOf: (w: Workspace) => Status): Card[] {
  const spaces = new Map(app.workspaces.filter((w) => projectIds.has(w.projectId)).map((w) => [w.id, w]));
  const card = (key: string, projectId: string, task: Task | undefined, w: Workspace | undefined): Card => {
    const needs = w ? needsOf(app, w) : [];
    const mine = w ? openItems(app, w) : [];
    const report = mine.find((i) => i.kind === "report");
    const askedAgent = w && app.inbox.find((i) => i.workspaceId === w.id && i.kind === "ask" && i.to !== "user" && i.answeredAt === undefined);
    const status = w && statusOf(w);
    const archived = !!w?.archivedAt;
    const column = columnOf({ task: task?.state, status, archived, reported: !!report, work: w && workOf(w) });
    const folded = column !== "done" ? undefined : archived ? "archived" : task?.state === "dropped" ? "dropped" : undefined;
    return { key, projectId, task, w, status, column, folded, needs, asked: mine.some((i) => i.kind !== "report"), report, askedAgent };
  };
  const out: Card[] = [];
  const taken = new Set<string>();
  // The newest first, so that a workspace goes with the task that had it last.
  for (const t of app.tasks.filter((t) => projectIds.has(t.projectId)).toSorted((a, b) => b.at - a.at)) {
    const w = t.workspaceId && !taken.has(t.workspaceId) ? spaces.get(t.workspaceId) : undefined;
    if (w) taken.add(w.id);
    out.push(card(t.id, t.projectId, t, w));
  }
  for (const w of spaces.values()) if (!taken.has(w.id)) out.push(card(w.id, w.projectId, undefined, w));
  const made = (c: Card) => c.task?.at ?? c.w!.createdAt;
  const ended = (c: Card) => c.w?.archivedAt ?? c.task?.endedAt ?? made(c);
  // Done apart from the rest, so that the two orders never meet and it stays one order whatever the list came in.
  const isDone = (c: Card) => Number(c.column === "done");
  return out.sort((a, b) => isDone(a) - isDone(b) || (isDone(a) ? ended(b) - ended(a) : made(a) - made(b)) || a.key.localeCompare(b.key));
}

/** What a drag does. Each of them is in the card's menu too. */
export type Move = "start" | "stop" | "drop" | "archive" | "bringBack";

const isOpen = (t: Task) => t.state !== "done" && t.state !== "dropped";

/** Where a card can be dragged, and what that does. A move only counts if the card then is where it was put. */
export function movesOf(c: Card): Partial<Record<Column, Move>> {
  const moves: Partial<Record<Column, Move>> = {};
  const { w, task } = c;
  const facts: Facts = { task: task?.state, reported: !!c.report, work: w && workOf(w) };
  const stopped: Facts = { ...facts, status: c.asked ? "waiting" : "stopped" };
  const busy = w?.state === "creating" || w?.state === "removing";
  if (w?.archivedAt) {
    if (columnOf(stopped) === "idle") moves.idle = "bringBack";
    return moves;
  }
  if (c.column !== "done") {
    if (task && isOpen(task)) moves.done = "drop";
    else if (w && !busy) moves.done = "archive";
  }
  if (w && (w.state === "stopped" || w.state === "error") && c.column !== "working") moves.working = "start";
  if (w?.state === "running" && c.column !== "idle" && columnOf(stopped) === "idle") moves.idle = "stop";
  return moves;
}

/** What a task whose turn hasn't come waits for. The first that holds counts. A host's `ids` tell it from another with the same name. */
export type Wait = { on: "assessment"; ids: string[] } | { on: "tasks"; names: string[] } | { on: "paused" } | { on: "host"; name: string; ids: string[] } | { on: "service"; name: string; until: number } | { on: "approval"; ids: string[] } | { on: "room" };

/** A project's tasks by name. */
export type TaskIndex = ReadonlyMap<string, Task>;

export const indexOf = (tasks: readonly Task[], projectId: string): TaskIndex => new Map(tasks.filter((t) => t.projectId === projectId).map((t) => [t.name, t]));

/** Whoever asks about many tasks of a project makes the index once and hands it over. */
export function waitOf(t: Task, app: Pick<AppState, "tasks" | "hosts" | "projects"> & Partial<Pick<AppState, "inbox" | "assessments">>, byName: TaskIndex = indexOf(app.tasks, t.projectId)): Wait {
  const before = t.after.filter((name) => byName.get(name)?.state !== "done");
  if (before.length) return { on: "tasks", names: before };
  const project = app.projects.find((p) => p.id === t.projectId);
  const crew = project && crewOf(project);
  if (crew?.paused) return { on: "paused" };
  const looked = unassessed(t, crew, app.assessments ?? []);
  if (looked.length) return { on: "assessment", ids: looked };
  // Only the person can do something about that, so it comes before what ends by itself.
  const asked = awaited(t, app.inbox ?? []);
  if (asked.length) return { on: "approval", ids: asked };
  // As when it is started: where it asked to go, or else on any of the project's that is online.
  const ids = t.hostId ? [t.hostId] : (crew?.hosts ?? []);
  const hosts = ids.map((id) => app.hosts.find((h) => h.id === id));
  if (ids.length && !hosts.some((h) => h?.state === "online")) return { on: "host", name: ids.length > 1 ? "its hosts" : (hosts[0]?.name ?? "its host"), ids };
  if (t.held) return { on: "service", name: t.held.provider, until: t.held.until };
  return { on: "room" };
}

/** Why a task's turn hasn't come. */
export function whyWaiting(t: Task, app: Parameters<typeof waitOf>[1]): string {
  const wait = waitOf(t, app);
  switch (wait.on) {
    case "tasks": return `After ${wait.names.join(" and ")}`;
    case "paused": return "Paused";
    case "host": return `Waits for ${wait.name}`;
    case "service": return `Waits for ${wait.name}'s limit until ${clockAt(wait.until)}`;
    case "approval": return `Waits for you to approve ${wait.ids.join(" and ")}`;
    case "assessment": return `Waits for the assessment of ${wait.ids.join(" and ")}`;
    case "room": return "Waits for room";
  }
}
