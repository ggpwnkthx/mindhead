/**
 * What state something is in, said the same way everywhere.
 *
 * There are nine tones. A tone decides the shape and the colour (ui/status.tsx
 * draws it); one function per kind of thing decides the tone and the words.
 * Nothing else picks a colour or an icon for a state.
 */

import { crewOf, type AppState, type AuditReport, type DeviceInfo, type Host, type LoginInfo, type ProviderUsage, type RoomInfo, type Step, type Task, type TerminalInfo, type Workspace } from "../shared/types.ts";
import { levelOf } from "../shared/usage.ts";
import { type Wait, WAIT_LABEL } from "../shared/waiting.ts";
import { plural } from "./format.ts";

export type Tone =
  /** Something is going on. */
  | "working"
  /** Somebody has to look or answer: you. */
  | "needs"
  /** Waits for somebody or something else than you. */
  | "held"
  /** Its turn hasn't come. */
  | "next"
  /** Finished or passed, and worth a look. */
  | "done"
  /** Fine, and nothing is going on. */
  | "ready"
  /** Not running, not wanted, not set up. */
  | "stopped"
  /** It went wrong, or was turned away. */
  | "failed"
  /** Can't be told right now. */
  | "unknown";

export const TONES: readonly Tone[] = ["working", "needs", "held", "next", "done", "ready", "stopped", "failed", "unknown"];

/** The look of a state: which sign, and what it is called. */
export interface Look { tone: Tone; label: string }

const look = (tone: Tone, label: string): Look => ({ tone, label });

// ── A workspace, and the agent in it ─────────────────────────────────────

/** Waiting is for a person. Held is for another agent, and nobody else has to do anything about it. */
export type Status = "building" | "working" | "waiting" | "held" | "done" | "ready" | "stopped" | "failed" | "lost";

const WORKSPACE: Record<Status, Look> = {
  building: look("working", "Setting up"),
  working: look("working", "Working"),
  waiting: look("needs", "Needs you"),
  held: look("held", "Waiting for another agent"),
  done: look("done", "Done"),
  ready: look("ready", "Ready"),
  stopped: look("stopped", "Stopped"),
  failed: look("failed", "Failed"),
  lost: look("unknown", "Can't be reached"),
};

export const workspaceLook = (status: Status): Look => WORKSPACE[status];

const isOpen = (t: Task) => t.state !== "done" && t.state !== "dropped";

/** The tasks of a project that aren't over. */
export const openTasks = (tasks: readonly Task[], projectId: string): Task[] => tasks.filter((t) => t.projectId === projectId && isOpen(t));

/** `seenAt` is when somebody last looked at it. Without the state of everything else, only what the workspace itself says counts. */
export function workspaceStatus(w: Workspace, seenAt: number | undefined, app?: Pick<AppState, "projects" | "tasks" | "workspaces">): Status {
  if (w.state === "creating" || w.state === "removing") return "building";
  if (w.state === "error") return "failed";
  if (w.state === "unreachable") return "lost";
  if (w.state === "stopped") return "stopped";
  if (w.agent.signedOut) return "waiting";
  const project = w.role && app?.projects.find((p) => p.id === w.projectId);
  if (project && crewOf(project).paused === "limit") return "waiting";
  switch (w.agent.state) {
    case "starting":
    case "working": return "working";
    case "waiting": return w.agent.asks === "agent" ? "held" : "waiting";
    case "exited":
    case "none": return "stopped";
  }
  // Its turns end while its agents go on. It's done when nothing is left.
  if (w.role) { const open = openTasks(app?.tasks ?? [], w.projectId); if (open.length) return open.some((t) => t.state === "running") ? "working" : "ready"; }
  // Somebody else is waiting for this one.
  if (w.parentId && app?.workspaces.some((x) => x.id === w.parentId)) return "ready";
  // Finished since anybody looked, and not just sitting at its first prompt.
  return w.agent.message && w.agent.since > (seenAt ?? 0) ? "done" : "ready";
}

// ── An orchestrator's task ───────────────────────────────────────────────

const TASK: Record<Task["state"], Look> = {
  waiting: look("next", "Next"),
  running: look("working", "At work"),
  // Its orchestrator has to look at it, not a person.
  review: look("held", "To check"),
  failed: look("failed", "Failed"),
  done: look("done", "Done"),
  dropped: look("stopped", "Dropped"),
};

const WAIT_TONE: Record<Wait["on"], Tone> = { archived: "held", tasks: "held", paused: "held", assessment: "held", approval: "needs", removal: "held", host: "held", service: "held", room: "next" };

/**
 * While its agent is at it, a task looks like its agent. `status` is that agent's, where it is there already.
 * A planned one looks like what it waits for. Without `wait`, for where only its state is known, it is just next.
 */
export function taskLook(t: Pick<Task, "state">, status?: Status, wait?: Wait): Look {
  if (t.state === "running" && status) return workspaceLook(status);
  return t.state === "waiting" && wait ? look(WAIT_TONE[wait.on], WAIT_LABEL[wait.on]) : TASK[t.state];
}

// ── Tests ────────────────────────────────────────────────────────────────

const TEST: Record<string, Look> = {
  passed: look("done", "Passed"),
  failed: look("failed", "Failed"),
  running: look("working", "Running"),
  skipped: look("stopped", "Skipped"),
  pending: look("next", "Not run yet"),
  errored: look("failed", "Couldn't run"),
  cancelled: look("stopped", "Cancelled"),
};

/** One test, or a whole run. The words come from a workspace, so one that isn't known is said to be so. */
export const testLook = (result: string | undefined): Look => (result !== undefined && Object.hasOwn(TEST, result) ? TEST[result]! : look("unknown", "Unknown"));

// ── Machines and what is in them ─────────────────────────────────────────

const HOST: Record<Host["state"], Look> = {
  online: look("ready", "Online"),
  connecting: look("working", "Connecting"),
  offline: look("failed", "Offline"),
};
export const hostLook = (h: Pick<Host, "state">): Look => HOST[h.state];

/** "3 starts failed here in the last hour", or nothing if none did. */
export const failedStarts = (h: Pick<Host, "startsFailed">): string => (h.startsFailed ? `${plural(h.startsFailed, "start")} failed here in the last hour` : "");

/** Something that was checked and is as it should be, or isn't: an isolation check, a check of a host. */
export const checkLook = (ok: boolean): Look => (ok ? look("done", "Passed") : look("failed", "Failed"));

export const auditLook = (audit: Pick<AuditReport, "ok"> | undefined): Look => (!audit ? look("unknown", "Not checked yet") : audit.ok ? look("done", "Isolated") : look("failed", "Not isolated"));

/** `undefined` for one that runs: that is what a terminal is for, so there is nothing to say. */
export function terminalLook(t: Pick<TerminalInfo, "running" | "exitCode">): Look | undefined {
  return t.running ? undefined : t.exitCode ? look("failed", `Exit ${t.exitCode}`) : look("stopped", "Ended");
}

const STEP: Record<Step["state"], Look> = {
  todo: look("next", "Next"),
  doing: look("working", "At it"),
  done: look("done", "Done"),
  failed: look("failed", "Failed"),
};
export const stepLook = (s: Pick<Step, "state">): Look => STEP[s.state];

export function deviceLook(d: Pick<DeviceInfo, "present" | "problem" | "user">): Look {
  if (d.problem) return look("failed", d.problem);
  if (!d.present) return look("stopped", "Not plugged in");
  return d.user ? look("working", "In use") : look("ready", "Free");
}

// ── Services ─────────────────────────────────────────────────────────────

const SOON = 14 * 86_400_000;
export const day = (at: number) => new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

/** What a person should do something about. */
export function loginTrouble(l: LoginInfo): string | undefined {
  if (!l.signedIn || (l.use === "key" && l.key)) return undefined;
  if (l.problem) return l.problem;
  if (!l.renews && l.expiresAt && l.expiresAt < Date.now() + SOON) return l.expiresAt < Date.now() ? "It has run out. Sign in again." : `It runs out on ${day(l.expiresAt)}. Sign in again before that.`;
  return undefined;
}

export function loginLook(l: LoginInfo): Look {
  if (loginTrouble(l)) return look("needs", "Needs a new sign-in");
  if (l.signedIn) return look("ready", "Signed in");
  return l.key ? look("ready", "API key") : look("stopped", "Not signed in");
}

const ROOM: Record<RoomInfo["state"], Look> = {
  making: look("working", "Getting ready"),
  open: look("needs", "Waits for you"),
  done: look("done", "Signed in"),
  failed: look("failed", "Failed"),
};
export const roomLook = (r: Pick<RoomInfo, "state">): Look => ROOM[r.state];

const USAGE: Record<ReturnType<typeof levelOf>, Look> = {
  limited: look("failed", "Limited"),
  near: look("needs", "Nearly used up"),
  ok: look("ready", "Fine"),
  balance: look("ready", "Balance only"),
  unknown: look("unknown", "Nothing known"),
};
export const usageLook = (u: ProviderUsage): Look => USAGE[levelOf(u)];

/** A pull request. The state is the forge's own word, in its own case. */
export function pullLook(pr: { state: string }): Look {
  const state = pr.state.toLowerCase();
  return state === "open" ? look("ready", "Open") : state === "merged" ? look("done", "Merged") : state === "closed" ? look("stopped", "Closed") : look("unknown", state);
}

// ── A page in the preview ────────────────────────────────────────────────

const PREVIEW = {
  error: look("failed", "Error"),
  warning: look("needs", "Warning"),
  none: look("ready", "No errors"),
};
/** One entry of its errors, or the worst of them all. `undefined` when the page can't be asked. */
export const previewLook = (worst: keyof typeof PREVIEW | undefined): Look => (worst ? PREVIEW[worst] : look("unknown", "Errors can't be seen"));

// ── Activity ────────────────────────────────────────────────────────────

/** Some events record an action with no state of its own. */
export function activityLook(event: import("../shared/activity.ts").ActivityEvent, active = false, test = false): Look | undefined {
  switch (event.kind) {
    case "tool": {
      if (event.ok === undefined) return active ? workspaceLook("working") : look("unknown", "Outcome not recorded");
      if (test) return testLook(event.ok ? "passed" : "failed");
      return workspaceLook(event.ok ? "done" : "failed");
    }
    case "task": return taskLook(event);
    case "exit": return workspaceLook("stopped");
    case "signed-out": return look("needs", "Needs a new sign-in");
    default: return undefined;
  }
}
