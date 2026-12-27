/**
 * What waits for a person, and what to do next with an agent. The navigation, Overview,
 * a project's page and its views, an agent's page and the shortcut that goes to
 * the next one all ask here, so that they agree. In a component that is
 * statusOf() and summary() of the store, and useStatus() in a view. Nothing of React or the browser, so that it can be tested.
 */

import { plain } from "../core/untrusted.ts";
import { leadBusy } from "../shared/lead.ts";
import { crewOf, type AppState, type InboxItem, type Task, type TerminalInfo, type Workspace } from "../shared/types.ts";
import { firstLine } from "./format.ts";
import { branchStatus } from "./repo.ts";
import { openTasks, type Status, workspaceLook, workspaceStatus } from "./status.ts";

type App = Pick<AppState, "projects" | "tasks" | "workspaces" | "inbox">;

/** Something that doesn't go on, or shouldn't, before a person has dealt with it. */
export type Need =
  /** It asked with `mindhead ask`. */
  | { kind: "question"; item: InboxItem }
  | { kind: "publish"; item: InboxItem }
  /** Its tasks wait for a public skill to be approved. */
  | { kind: "skill"; item: InboxItem }
  | { kind: "signIn" }
  /** Mindhead stopped an orchestrator that started very many agents. */
  | { kind: "paused" }
  /** Its harness asks something on its own screen. */
  | { kind: "terminal" }
  /** Its workspace couldn't be made or started. */
  | { kind: "failed" }
  /** The project's setup command failed; the agent was started anyway. */
  | { kind: "setup"; terminal: TerminalInfo };

/** Whose request it is: the orchestrator's when it asked for one of its agents, unless that one is out of the way. */
const ownerOf = (app: App, i: InboxItem): string => (i.by && app.workspaces.some((w) => w.id === i.by && !w.archivedAt) ? i.by : i.workspaceId);

const isOpen = (i: InboxItem) => i.to === "user" && i.answeredAt === undefined;

/** What this one put to the person and nobody has dealt with. With `about`, also what another one asked about it. */
export function openItems(app: App, w: Workspace, about = false): InboxItem[] {
  return app.inbox.filter((i) => isOpen(i) && (ownerOf(app, i) === w.id || (about && i.workspaceId === w.id)));
}

/** Everything about this agent that waits for a person, the most pressing first. An archived one is out of all of this. */
export function needsOf(app: App, w: Workspace, about = false): Need[] {
  if (w.archivedAt || w.state === "creating" || w.state === "removing" || w.state === "unreachable") return [];
  if (w.state === "error") return [{ kind: "failed" }];
  const items = openItems(app, w, about);
  const needs: Need[] = [];
  if (w.state === "running" && w.agent.signedOut) needs.push({ kind: "signIn" });
  const project = w.role && app.projects.find((p) => p.id === w.projectId);
  if (w.state === "running" && project && crewOf(project).paused === "limit") needs.push({ kind: "paused" });
  for (const item of items) if (item.kind === "ask") needs.push({ kind: "question", item });
  // A question or a request to publish of its own is what it waits with. Without one, it is something on its screen.
  if (w.state === "running" && !w.agent.signedOut && w.agent.state === "waiting" && w.agent.asks !== "agent" && !items.some((i) => i.kind !== "report" && i.kind !== "skill" && (i.by ?? i.workspaceId) === w.id)) needs.push({ kind: "terminal" });
  for (const item of items) if (item.kind === "publish") needs.push({ kind: "publish", item });
  for (const item of items) if (item.kind === "skill" && item.skill) needs.push({ kind: "skill", item });
  const setup = w.state === "running" && w.terminals.find((t) => t.kind === "setup" && t.exitCode);
  if (setup) needs.push({ kind: "setup", terminal: setup });
  return needs;
}

/** All that need somebody, in the order of the list. */
export const needing = (app: App): Workspace[] => app.workspaces.filter((w) => needsOf(app, w).length > 0);

/** The status with everything that waits for a person in it: an agent that asked to publish is idle, but not just ready. */
export function statusIn(app: App, w: Workspace, seenAt: number | undefined): Status {
  const status = workspaceStatus(w, seenAt, app);
  return status !== "failed" && needsOf(app, w).length ? "waiting" : status;
}

export interface Wish { title?: string; body?: string; branch?: string }

/** What a request to publish says. An agent wrote it, so nothing in it is taken for granted, and it is only so long. */
export function wishOf(item: Pick<InboxItem, "body">): Wish {
  try {
    const got = JSON.parse(item.body) as Record<string, unknown> | null;
    const text = (key: string) => (plain(got?.[key], 4000) || undefined);
    return { title: text("title"), body: text("body"), branch: text("branch") };
  } catch {
    return {};
  }
}

/** `other` is whose branch it is, where that isn't the one who asks. */
export const publishWords = ({ title }: Wish, other?: string): string => `Wants to publish${other ? ` ${other}` : ""}${title ? `: ${title}` : other ? "" : " its branch"}`;

/** A need in one sentence, for where there is one line. What an agent wrote may have more than one. */
export function needText(need: Need, w: Workspace): string {
  switch (need.kind) {
    case "question": return plain(need.item.body, 4000);
    case "publish": return publishWords(wishOf(need.item));
    case "skill": return plain(need.item.body, 500);
    case "signIn": return "Not signed in";
    case "paused": return "Paused after many new agents";
    case "terminal": return plain(w.agent.message, 4000) || (w.agent.failed ? "Its last turn failed" : "Waits for an answer in its terminal");
    case "failed": return plain(w.detail, 4000) || "Couldn't be started";
    case "setup": return "The setup command failed";
  }
}

/** "3 at work, 1 to check, 2 next", or nothing when there is nothing left to do. */
export function progressOf(tasks: readonly Task[], projectId: string): string {
  const open = openTasks(tasks, projectId);
  const count = (...states: Task["state"][]) => open.filter((t) => states.includes(t.state)).length;
  return [[count("running"), "at work"], [count("review"), "to check"], [count("failed"), "failed"], [count("waiting"), "next"]].filter(([n]) => n).map(([n, what]) => `${n} ${what}`).join(", ");
}

/** A finished entry can offer a fresh start when there is no more work to do or publish. */
export function finishedLead(app: Pick<App, "tasks" | "inbox">, w: Workspace): boolean {
  const clean = w.changes?.dirty === false && (w.changes.ahead === 0 || branchStatus(w).unpublished === 0);
  return !!w.role && clean && !leadBusy(w, app.tasks, app.inbox)
    && app.tasks.every((t) => t.projectId !== w.projectId || t.state === "done" || t.state === "dropped");
}

/** The one sentence about an agent: what it needs, if it needs something, and what it is at otherwise. */
export function summaryIn(app: App, w: Workspace, status: Status): string {
  const need = needsOf(app, w)[0];
  const asked = need && firstLine(needText(need, w));
  if (asked) return asked;
  if (status === "building") return w.state === "removing" ? "Removing" : (w.progress?.steps.find((s) => s.state === "doing")?.label ?? "Setting up");
  if (status === "failed" || status === "lost") return firstLine(w.detail) || workspaceLook(status).label;
  if (w.role && w.agent.state !== "waiting") {
    const line = progressOf(app.tasks, w.projectId);
    const project = app.projects.find((p) => p.id === w.projectId);
    if (line && status !== "stopped" && status !== "done") return project && crewOf(project).paused ? `Paused: ${line}` : line;
  }
  if (status === "waiting" || status === "held") return firstLine(w.agent.message) || "Waiting for an answer";
  if (status === "stopped") return w.state === "stopped" ? "Stopped" : "The agent has ended";
  if (status === "working") return firstLine(w.prompt) || "Working";
  return firstLine(w.agent.message) || firstLine(w.prompt) || "Waiting for a task";
}

// ── What to do next ──────────────────────────────────────────────────────

export type Step =
  | "answer" | "signIn" | "goOn" | "terminal" | "setup"
  | "bringBack" | "start" | "retry" | "resume" | "host"
  | "review" | "publish" | "push" | "pull" | "archive" | "tell";

export interface Next {
  step: Step;
  label: string;
  /** The button isn't the main one: nothing waits for it, or the main one is elsewhere on the page. */
  quiet?: boolean;
}

/** Runs, but no agent is in it, and none is about to be. */
export const hasEnded = (w: Workspace): boolean => w.state === "running" && !w.progress && ["exited", "none"].includes(w.agent.state) && !w.terminals.some((t) => t.kind === "agent" && t.running);

/** It has no tabs, but Mindhead still knows what was said to it and what it answered. */
export const canOnlyRead = (w: Workspace): boolean => w.state !== "running" && (!!w.archivedAt || w.state === "stopped" || w.state === "unreachable");

/** Quiet for what is spelled out right below the header, where the main button is: two of those at once would leave one wondering. */
const ASKED: Record<Need["kind"], Next> = {
  question: { step: "answer", label: "Answer", quiet: true },
  // To publish or to decline is below. What one wants first is to see what it is about.
  publish: { step: "review", label: "Review", quiet: true },
  skill: { step: "answer", label: "Look", quiet: true },
  signIn: { step: "signIn", label: "Sign in", quiet: true },
  paused: { step: "goOn", label: "Go on", quiet: true },
  terminal: { step: "terminal", label: "Answer" },
  failed: { step: "retry", label: "Try again" },
  setup: { step: "setup", label: "See why" },
};

/**
 * The one thing for the header of an agent. `reviewed` is whether this browser
 * has been through all of the changes, and `unpublished` how many commits the
 * origin doesn't have, where that is known.
 */
export function nextStep(app: App, w: Workspace, status: Status, { reviewed, unpublished }: { reviewed: boolean; unpublished?: number }): Next | undefined {
  if (w.archivedAt) return { step: "bringBack", label: "Bring back" };
  if (w.state === "creating" || w.state === "removing") return undefined;
  if (w.state === "stopped") return { step: "start", label: "Start" };
  if (w.state === "unreachable") return { step: "host", label: "See the host", quiet: true };
  const need = needsOf(app, w, true)[0];
  // Nothing is asked after a turn that failed: there is only the terminal to look at.
  if (need) return need.kind === "terminal" && w.agent.failed ? { step: "terminal", label: "Open terminal" } : ASKED[need.kind];
  if (hasEnded(w)) return { step: "resume", label: "Continue" };
  const changed = !!w.changes?.files;
  // At work, or waiting for another one: one can look on, and nobody has to.
  if (status === "working" || status === "held") return changed ? { step: "review", label: "Review", quiet: true } : undefined;
  if (w.pr?.state.toUpperCase() === "OPEN") return unpublished ? { step: "push", label: `Push ${unpublished === 1 ? "1 commit" : `${unpublished} commits`}` } : { step: "pull", label: `#${w.pr.number}`, quiet: true };
  if (w.origin?.published?.merged && unpublished === 0 && !w.changes?.dirty) return { step: "archive", label: "Archive", quiet: true };
  if (!changed) return { step: "tell", label: "Give it a task", quiet: true };
  // Whoever started it checks its work and takes it from there.
  if (w.parentId && app.workspaces.some((x) => x.id === w.parentId)) return { step: "review", label: "Review", quiet: true };
  if (!reviewed) return { step: "review", label: "Review" };
  return unpublished === 0 ? { step: "review", label: "Review", quiet: true } : { step: "publish", label: "Publish" };
}

// ── The list ─────────────────────────────────────────────────────────────

/** How many need somebody, are at it, and have finished since anybody looked: what a heading says about those below it. */
export function tally(statuses: readonly Status[]): { tone: "needs" | "working" | "done"; n: number; label: string }[] {
  const count = (...of: Status[]) => statuses.filter((s) => of.includes(s)).length;
  const all = [
    { tone: "needs" as const, n: count("waiting", "failed"), label: "need you" },
    { tone: "working" as const, n: count("working", "building", "held", "lost"), label: "at work" },
    { tone: "done" as const, n: count("done"), label: "done" },
  ];
  return all.filter((t) => t.n > 0).map((t) => ({ ...t, label: `${t.n} ${t.n === 1 && t.tone === "needs" ? "needs you" : t.label}` }));
}

/** A reply and a queue update can arrive together. Start with what followed the entry before it disappeared. */
export function nextInQueue<T extends { key: string }>(before: readonly T[], now: readonly T[], key: string): T | undefined {
  const i = before.findIndex((e) => e.key === key);
  const live = new Map(now.map((e) => [e.key, e]));
  const following = [...before.slice(i + 1), ...before.slice(0, Math.max(0, i))];
  for (const entry of following) {
    const next = live.get(entry.key);
    if (next) return next;
  }
  return now.find((e) => e.key !== key);
}
