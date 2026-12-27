/** What a planned task waits for: the one answer for the board, the graph, Overview, the Tasks tab and `mindhead tasks`. */

import { withoutControls } from "./plain.ts";
import { awaited, unassessed } from "./skills.ts";
import { crewOf, type AppState, type Host, type Task } from "./types.ts";
import { clockAt } from "./usage.ts";

/**
 * The first that holds counts. With `tasks`, `words` are the names as a person
 * reads them, with what became of one that can't get done. A host's `ids` tell
 * it from another with the same name. `room` is all that is left when nothing
 * else keeps the task from starting.
 */
export type Wait =
  | { on: "tasks"; names: string[]; words: string[] }
  | { on: "paused" }
  | { on: "archived" }
  | { on: "assessment"; ids: string[] }
  | { on: "approval"; ids: string[] }
  | { on: "host"; name: string; ids: string[] }
  | { on: "service"; name: string; until: number }
  | { on: "removal" }
  | { on: "room" };

/** What a badge says about it. */
export const WAIT_LABEL: Record<Wait["on"], "Next" | "Waiting" | "Blocked"> = {
  archived: "Blocked", tasks: "Waiting", paused: "Waiting", assessment: "Waiting", approval: "Waiting", removal: "Waiting", host: "Blocked", service: "Blocked", room: "Next",
};

/** A project's tasks by name. */
export type TaskIndex = ReadonlyMap<string, Task>;

export const indexOf = (tasks: readonly Task[], projectId: string): TaskIndex => new Map(tasks.filter((t) => t.projectId === projectId).map((t) => [t.name, t]));

type State = Pick<AppState, "tasks" | "hosts" | "projects"> & Partial<Pick<AppState, "inbox" | "assessments" | "workspaces">>;

/** Agents and strangers choose these names, so there is only so much of one, and nothing in it that a terminal would obey. */
const clean = (name: string): string => withoutControls(name.slice(0, 161)).slice(0, 160) + (name.length > 160 ? "…" : "");

export const fitsTask = (h: Host, nested: boolean) => h.state === "online" && (!nested || !!h.facts?.nesting.ok);

/** Only meant for a task whose turn hasn't come. Whoever asks about many tasks of a project makes the index once and hands it over. */
export function waitOf(t: Task, app: State, byName: TaskIndex = indexOf(app.tasks, t.projectId)): Wait {
  const names = t.after.filter((name) => byName.get(name)?.state !== "done");
  if (names.length) return { on: "tasks", names, words: names.map((name) => { const before = byName.get(name); return clean(name) + (!before ? " (missing)" : before.state === "dropped" ? " (dropped)" : ""); }) };
  const project = app.projects.find((p) => p.id === t.projectId);
  const crew = project && crewOf(project);
  if (crew?.paused) return { on: "paused" };
  const leads = app.workspaces?.filter(w => w.projectId === t.projectId && w.role);
  const lead = leads?.find(w => !w.archivedAt);
  if (!lead && leads?.length) return { on: "archived" };
  const looked = unassessed(t, crew, app.assessments ?? []);
  if (looked.length) return { on: "assessment", ids: looked };
  // Only the person can do something about that, so it comes before what ends by itself.
  const asked = awaited(t, app.inbox ?? []);
  if (asked.length) return { on: "approval", ids: asked };
  // As when it is started: where it asked to go, or else on any of the project's that is online.
  const ids = t.hostId ? [t.hostId] : (crew?.hosts ?? []);
  const hosts = ids.map((id) => app.hosts.find((h) => h.id === id));
  if (ids.length && !hosts.some((h) => h?.state === "online")) return { on: "host", name: ids.length > 1 ? "its hosts" : (hosts[0]?.name ?? "its host"), ids };
  if (lead?.nested && ids.length && !hosts.some(h => h && fitsTask(h, true))) return { on: "host", name: "a host that supports nesting", ids };
  if (t.held) return { on: "service", name: t.held.provider, until: t.held.until };
  // Started over, and its last workspace still has the name.
  if (t.leaving?.some((id) => app.workspaces?.some((w) => w.id === id && !w.archivedAt))) return { on: "removal" };
  return { on: "room" };
}

const names = new Intl.ListFormat("en");
/** "a, b, and c", or with more than there is room for "a, b, and 4 more". */
export const nameList = (items: string[], most: number): string => names.format(items.length > most ? [...items.slice(0, most), `${items.length - most} more`] : items);

/** What stands after "waits for". */
export function waitsFor(wait: Exclude<Wait, { on: "paused" }>, most = 8): string {
  switch (wait.on) {
    case "tasks": return nameList(wait.words, most);
    case "archived": return "you to bring back the orchestrator";
    case "assessment": return `the assessment of ${nameList(wait.ids.map(clean), most)}`;
    case "approval": return `you to approve ${nameList(wait.ids.map(clean), most)}`;
    case "host": return clean(wait.name);
    case "service": return `${clean(wait.name)}'s limit until ${clockAt(wait.until)}`;
    case "removal": return "its last workspace to be removed";
    case "room": return "room";
  }
}

/** Why a task's turn hasn't come, in a sentence without its full stop. */
export const whyOf = (wait: Wait, most?: number): string => (wait.on === "paused" ? "Paused" : `Waits for ${waitsFor(wait, most)}`);
export const whyWaiting = (t: Task, app: State): string => whyOf(waitOf(t, app));
