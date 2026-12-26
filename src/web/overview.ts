/**
 * What Overview shows, counted and put in order: how things stand, a card for
 * each project where something goes on, and the room that is left. Plain data,
 * no React, so that it can be tested without a page.
 */

import { withoutControls } from "../shared/plain.ts";
import { signalLines, signalsOf } from "../shared/signals.ts";
import { crewOf, type AppState, type Host, type ProjectConfig, type ProviderUsage, type Task, type Workspace } from "../shared/types.ts";
import { byNeed, clockAt } from "../shared/usage.ts";
import { progressOf, statusIn, summaryIn, tally } from "./attention.ts";
import { firstLine, plural } from "./format.ts";
import { type Entry, filterOf, inboxOf } from "./inbox.ts";
import { type AgentFilter, pathOf, projectPath, workspacePath } from "./route.ts";
import { openTasks, type Status, taskLook, type Tone } from "./status.ts";
import { waitOf } from "./views/board-model.ts";
import { criticalChain, layoutPlan } from "./views/graph/layout.ts";

/** As many agents as a card shows besides the orchestrator, and as many lines on what holds it up. */
export const MOST_AGENTS = 8;
export const MOST_HOLDUPS = 5;

type Seen = Record<string, number>;

// ── The counts ───────────────────────────────────────────────────────────

export interface Tally { n: number; label: string; tone: Tone; href: string }

/** The first is the length of the Inbox, and so the same number as in the navigation. */
export function countsOf(app: AppState, seen: Seen): Tally[] {
  const waiting = inboxOf(app, seen).needs.length;
  const under = new Map<AgentFilter, number>();
  for (const w of app.workspaces) {
    const filter = filterOf(w, statusIn(app, w, seen[w.id]));
    under.set(filter, (under.get(filter) ?? 0) + 1);
  }
  const of = (filter: AgentFilter, label: string, tone: Tone): Tally => ({ n: under.get(filter) ?? 0, label, tone, href: `#${pathOf({ page: "agents", filter })}` });
  return [
    { n: waiting, label: waiting === 1 ? "needs you" : "need you", tone: waiting ? "needs" : "ready", href: "#/inbox" },
    of("working", "at work", "working"), of("finished", "finished", "done"), of("idle", "idle", "ready"),
  ];
}

// ── A project's plan ─────────────────────────────────────────────────────

export interface Segment { state: Task["state"]; tone: Tone; n: number; label: string }
export interface PlanBar { done: number; total: number; /** Only those there are any of, in the order of the bar. */ segments: Segment[]; /** All of it in words. */ words: string }

const PARTS: [Task["state"], string][] = [["done", "done"], ["running", "at work"], ["review", "to check"], ["failed", "failed"], ["waiting", "next"]];

/** How far a plan is. A dropped task is no part of it any more. */
export function planOf(tasks: readonly Task[], projectId: string): PlanBar {
  const mine = tasks.filter((t) => t.projectId === projectId && t.state !== "dropped");
  const segments = PARTS.map(([state, label]) => ({ state, label, tone: taskLook({ state }).tone, n: mine.filter((t) => t.state === state).length })).filter((s) => s.n);
  const done = mine.filter((t) => t.state === "done").length;
  const words = mine.length ? [`${done} of ${plural(mine.length, "task")} done`, ...segments.filter((s) => s.state !== "done").map((s) => `${s.n} ${s.label}`)].join(", ") : "No tasks planned";
  return { done, total: mine.length, segments, words };
}

// ── What holds it up ─────────────────────────────────────────────────────

export interface Holdup { key: string; tone: Tone; text: string; href: string }

const clean = (name: string) => withoutControls(name).slice(0, 200);
const tasksWait = (n: number) => `${plural(n, "task")} ${n === 1 ? "waits" : "wait"}`;
const listed = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]!);

/**
 * What keeps a project's tasks from going on: what failed first, then the task
 * at the start of the critical chain, then what most tasks wait for. A task
 * that waits for one that itself waits counts for the one that is really in
 * the way.
 */
export function holdupsOf(app: Pick<AppState, "tasks" | "hosts" | "projects" | "workspaces">, projectId: string): Holdup[] {
  const tasks = app.tasks.filter((t) => t.projectId === projectId);
  const waiting = tasks.filter((t) => t.state === "waiting");
  const byName = new Map(tasks.map((t) => [t.name, t]));
  const plan = layoutPlan(tasks);
  const board = `#${projectPath(projectId, "board")}`;
  const graph = `#${projectPath(projectId, "graph")}`;
  const project = app.projects.find((p) => p.id === projectId);

  /** What is in the way of a task, by name: whatever isn't done and doesn't wait for another one itself. */
  const inTheWay = (task: Task): Set<string> => {
    const found = new Set<string>();
    const been = new Set([task.name]);
    const todo = [task];
    while (todo.length) {
      const wait = waitOf(todo.pop()!, app);
      if (wait.on !== "tasks") continue;
      for (const name of wait.names) {
        if (been.has(name)) continue;
        been.add(name);
        const before = byName.get(name);
        if (before?.state === "waiting" && waitOf(before, app).on === "tasks") todo.push(before);
        else found.add(name);
      }
    }
    return found;
  };
  const behind = new Map<string, string[]>();
  let looped = 0;
  for (const t of waiting) {
    if (waitOf(t, app).on !== "tasks") continue;
    const names = inTheWay(t);
    // Only a loop has nothing at its beginning.
    if (!names.size) looped++;
    for (const name of names) behind.set(name, [...(behind.get(name) ?? []), t.id]);
  }

  const out: Holdup[] = [];
  if (project && crewOf(project).paused && openTasks(tasks, projectId).length) out.push({ key: "paused", tone: "held", text: "Paused, so nothing new starts", href: board });
  const goTo = (t: Task | undefined) => (t?.workspaceId && app.workspaces.some((w) => w.id === t.workspaceId) ? `#${workspacePath(t.workspaceId)}` : graph);
  for (const t of tasks.filter((t) => t.state === "failed")) {
    const n = behind.get(t.name)?.length ?? 0;
    out.push({ key: `failed ${t.id}`, tone: "failed", text: `${clean(t.name)} failed${n ? `, ${tasksWait(n)} for it` : ""}`, href: goTo(t) });
    behind.delete(t.name);
  }
  // Those that hold up the very same tasks are said together.
  const groups = Map.groupBy(behind.keys(), (name) => behind.get(name)!.join(" "));
  const first = criticalChain(plan, new Set(openTasks(tasks, projectId).map((t) => t.id)))[0];
  const isFirst = (names: string[]) => names.some((name) => byName.get(name)?.id === first);
  const lost = (name: string) => { const t = byName.get(name); return !t ? " (missing)" : t.state === "dropped" ? " (dropped)" : ""; };
  const blocks = [...groups.values()].sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)) || behind.get(b[0]!)!.length - behind.get(a[0]!)!.length);
  for (const names of blocks) out.push({ key: `after ${names.join(" ")}`, tone: "held", text: `${tasksWait(behind.get(names[0]!)!.length)} for ${listed(names.map((n) => clean(n) + lost(n)))}`, href: names.length === 1 ? goTo(byName.get(names[0]!)) : graph });
  if (looped) out.push({ key: "loop", tone: "held", text: `${tasksWait(looped)} in a dependency loop`, href: graph });

  // Their turn has come, and still they don't start.
  const due = new Map<string, Holdup & { n: number }>();
  for (const t of waiting) {
    const wait = waitOf(t, app);
    if (wait.on === "tasks" || wait.on === "paused") continue;
    const [what, href] = wait.on === "host" ? [clean(wait.name), "#/hosts"] : wait.on === "service" ? [`${clean(wait.name)} until ${clockAt(wait.until)}`, "#/usage"] : ["room", board];
    const n = (due.get(what)?.n ?? 0) + 1;
    due.set(what, { key: `for ${what}`, tone: "held", n, text: `${tasksWait(n)} for ${what}`, href });
  }
  return [...out, ...[...due.values()].map(({ n: _, ...rest }) => rest)];
}

// ── The cards ────────────────────────────────────────────────────────────

export interface AgentTile {
  w: Workspace;
  status: Status;
  /** The one sentence about it, as in the table of agents. */
  doing: string;
  signals: string[];
  /** Where it is answered, if it waits for a person. */
  entry?: { href: string; label: string };
}

export interface ProjectCard {
  project: ProjectConfig;
  tally: ReturnType<typeof tally>;
  lead?: AgentTile;
  plan?: PlanBar;
  agents: AgentTile[];
  /** Those that aren't shown. If somebody is needed or at work among them, there was no room for them. */
  more: { n: number; needs: number; working: number };
  holdups: Holdup[];
  moreHoldups: number;
}

export interface QuietProject { project: ProjectConfig; words: string }

const isGoingOn = (status: Status) => GROUP_RANK[status] < 2;
const GROUP_RANK: Record<Status, number> = { waiting: 0, failed: 0, working: 1, building: 1, held: 1, lost: 1, done: 2, ready: 2, stopped: 2 };

/** The projects where something goes on, those that need somebody first, then those at work; and the others. Within a group they stay in their own order, so that nothing jumps about. */
export function projectsOf(app: AppState, seen: Seen, now = Date.now()): { cards: ProjectCard[]; quiet: QuietProject[] } {
  const { needs } = inboxOf(app, seen);
  const entries = new Map<string, Entry & { kind: "need" }>();
  for (const e of needs) if (e.kind === "need" && !entries.has(e.w.id)) entries.set(e.w.id, e);
  // The newest is the one its agent is at.
  const taskOf = new Map(app.tasks.filter((t) => t.workspaceId).toSorted((a, b) => a.at - b.at).map((t) => [t.workspaceId!, t]));
  const cards: { card: ProjectCard; rank: number }[] = [];
  const quiet: QuietProject[] = [];

  for (const project of app.projects) {
    const tasks = app.tasks.filter((t) => t.projectId === project.id);
    const all = app.workspaces.filter((w) => w.projectId === project.id && !w.archivedAt).map((w) => ({ w, status: statusIn(app, w, seen[w.id]) }));
    const tile = ({ w, status }: (typeof all)[number]): AgentTile => {
      const task = taskOf.get(w.id);
      const entry = entries.get(w.id);
      return { w, status, doing: doingOf(app, w, status), signals: task ? signalLines(signalsOf(task, w, tasks, now)) : [], entry: entry && { href: `#${pathOf({ page: "inbox", item: entry.key })}`, label: entry.need.kind === "question" ? "Answer" : "Inbox" } };
    };
    const lead = all.find((x) => x.w.role);
    const open = openTasks(tasks, project.id).length;
    const plan = lead || open ? planOf(tasks, project.id) : undefined;
    const rank = Math.min(open ? 2 : 3, ...all.map((x) => GROUP_RANK[x.status]).filter((r) => r < 2));
    const stand = tally(all.map((x) => x.status));
    if (rank === 3) {
      const done = stand.find((t) => t.tone === "done");
      quiet.push({ project, words: [plan?.total ? plan.words : "", all.length ? plural(all.length, "agent") : "No agents", done?.label].filter(Boolean).join(", ") });
      continue;
    }
    const others = all.filter((x) => x !== lead);
    // What needs somebody first, then what looks wrong.
    const going = others.filter((x) => isGoingOn(x.status)).map(tile);
    const order = (t: AgentTile) => (GROUP_RANK[t.status] === 0 ? 0 : t.signals.length || t.status === "lost" ? 1 : 2);
    const agents = going.toSorted((a, b) => order(a) - order(b)).slice(0, MOST_AGENTS);
    const shown = new Set(agents.map((t) => t.w));
    const hidden = others.filter((x) => !shown.has(x.w)).map((x) => GROUP_RANK[x.status]);
    const holdups = plan ? holdupsOf(app, project.id) : [];
    cards.push({ rank, card: {
      project, tally: stand, lead: lead && tile(lead), plan, agents,
      more: { n: hidden.length, needs: hidden.filter((r) => r === 0).length, working: hidden.filter((r) => r === 1).length },
      holdups: holdups.slice(0, MOST_HOLDUPS), moreHoldups: Math.max(0, holdups.length - MOST_HOLDUPS),
    } });
  }
  return { cards: cards.sort((a, b) => a.rank - b.rank).map((c) => c.card), quiet };
}

/** An orchestrator's sentence is mostly how many tasks are where. The bar says that, so its goal stands here instead. */
function doingOf(app: AppState, w: Workspace, status: Status): string {
  const line = summaryIn(app, w, status);
  const progress = w.role && progressOf(app.tasks, w.projectId);
  return ((progress && line.endsWith(progress) && firstLine(w.prompt)) || line).slice(0, 500);
}

/** "and 12 more agents", with what one should know about them. */
export function moreWords({ n, needs, working }: ProjectCard["more"], alone = false): string {
  const known = [needs && `${needs} ${needs === 1 ? "needs" : "need"} you`, working && `${working} at work`].filter(Boolean).join(", ");
  return `${alone ? plural(n, "agent") : `and ${plural(n, "more agent")}`}${known ? `: ${known}` : ""}`;
}

// ── Room ─────────────────────────────────────────────────────────────────

export interface Room { plans: ProviderUsage[]; hosts: { host: Host; agents: number }[] }

/** The plans something runs on, the fullest first, and every host with how many agents are on it. */
export function roomOf(app: Pick<AppState, "usage" | "hosts" | "workspaces">): Room {
  return {
    plans: app.usage.filter((u) => u.inUse).sort(byNeed),
    hosts: app.hosts.map((host) => ({ host, agents: app.workspaces.filter((w) => w.hostId === host.id && !w.archivedAt).length })),
  };
}
