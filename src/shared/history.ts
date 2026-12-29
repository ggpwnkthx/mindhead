/** How a task got to where it is: a list that is only ever added to, and the same words for it wherever people read it. */

import { since } from "./adopted.ts";
import { reasonLines } from "./attempts.ts";
import { duration } from "./expect.ts";
import { withoutControls } from "./plain.ts";
import { cut } from "./quote.ts";
import type { Task, TaskEvent } from "./types.ts";
import { clockAt } from "./usage.ts";
import { nameList } from "./waiting.ts";

/** So many are kept, the last ones. */
export const KEPT = 200;
/** Of what was said, and of a reason. All of it is kept elsewhere, while it matters. */
const SAID = 80;
const WHY = 300;

/** An entry without its time, for whoever writes it down. */
export type NewTaskEvent = TaskEvent extends infer E ? (E extends TaskEvent ? Omit<E, "at"> : never) : never;

export const withEvent = (list: TaskEvent[] | undefined, event: TaskEvent): TaskEvent[] => [...(list ?? []), event].slice(-KEPT);

/** The beginning of what was said, on one line. */
export const beginning = (text: string): string => cut(withoutControls(text.replace(/\s+/g, " ")).trim(), SAID);

/** The first line of a reason. */
export const reasonOf = (why: string): string => cut(reasonLines(why)[0], WHY);

const WHO: Record<TaskEvent["by"], string> = { orchestrator: "the orchestrator", person: "a person", mindhead: "mindhead", agent: "its agent" };
const DELIVERED = { sent: "typed into the running agent", later: "kept until the agent has started and heard its task", started: "which started the agent", unsure: "left in the queue, since its workspace didn't answer in time", maybe: "which may not have arrived, since its workspace didn't answer" };
const STOPPED = { "no-report": "stopped without a report", stuck: "stuck in its terminal", failed: "its last turn failed", exited: "its harness has ended" };
const TOLD: Record<Extract<TaskEvent, { what: "told" }>["detail"]["about"], string> = {
  signal: "it may be stuck",
  overdue: "it takes longer than expected",
  archived: "a person archived its workspace",
  "workspace-stopped": "a person stopped its workspace",
  "workspace-error": "its workspace has a problem",
  "signed-out": "its harness isn't signed in",
  limited: "its service turned it away",
  held: "it waits for a service that turns requests away",
  lost: "it waits for a task that was dropped",
  "not-removed": "its last workspace couldn't be removed",
  skills: "its agent hasn't got a skill it was given",
  "skill-approved": "a public skill it waited for was approved",
  restart: "what became of the restart it asked for",
};

const quotes = (text: string | undefined) => (text ? `: "${beginning(text)}"` : "");
const because = (why: string | undefined) => (why ? `: ${reasonOf(why)}` : "");
const runs = (d: { harness: string; model?: string }) => [d.harness, d.model].filter(Boolean).join(" ");
const skills = (ids: string[] | undefined) => (ids?.length ? `, with the skill${ids.length === 1 ? "" : "s"} ${ids.join(", ")}` : "");
const place = (d: { workspaceId: string; workspaceName: string }) => `workspace ${d.workspaceName} (${d.workspaceId})`;
/** As a clock shows it, with the seconds: "14:02:11", "Thu 14:02:11". */
const clock = (at: number, now: number) => `${clockAt(at, now)}:${String(new Date(at).getSeconds()).padStart(2, "0")}`;

type Look = { hostName: (id: string) => string | undefined; now: number };

export function restartWords(e: Extract<TaskEvent, { what: "restarted" }>): string {
  const show = (s: typeof e.detail.from) => {
    const skills = [...s.skills ?? [], ...(s.publicSkills ?? []).map(p => p.id + "@" + p.rev.slice(0, 8))];
    return [[s.harness, s.version].filter(Boolean).join(" "), s.model || "default model", skills.join(", ") || "no extra skills"].join(", ");
  };
  const { from, to } = e.detail;
  return `restarted by ${WHO[e.by]}: ${show(from)}${show(from) === show(to) ? "" : " → " + show(to)}`;
}

function words(e: TaskEvent, { hostName, now }: Look): string {
  const by = `by ${WHO[e.by]}`;
  const host = (id: string) => hostName(id) ?? id;
  switch (e.what) {
    case "planned": return `planned ${by}: ${runs(e.detail)}${e.detail.hostId ? `, for ${host(e.detail.hostId)}` : ""}${e.detail.after?.length ? `, after ${e.detail.after.join(" and ")}` : ""}${skills(e.detail.skills)}${e.detail.because?.length ? `, because of ${nameList(e.detail.because, Infinity)}${because(e.detail.why)}` : ""}`;
    case "started": {
      const { workspaceId, workspaceName, hostId, reclaimed } = e.detail;
      const where = workspaceId && workspaceName ? `: ${place({ workspaceId, workspaceName })} on ${host(hostId)}` : ` on ${host(hostId)}, without getting as far as a workspace`;
      return `started ${by}${where}, ${runs(e.detail)}${reclaimed ? " (found after Mindhead was started again)" : ""}`;
    }
    case "step": {
      const { how, steps } = e.detail;
      const last = steps.at(-1);
      const took = last ? duration(last.at + last.ms - steps[0]!.at) : "0s";
      const list = steps.map((s) => `${s.step} ${clock(s.at, now)} (${duration(s.ms)}${s === last && how === "failed" ? ", failed" : ""})`).join(", ");
      return `${place(e.detail)} ${{ up: "came up in", failed: "failed to come up after", "called-off": "had its start called off after" }[how]} ${took}${list && `: ${list}`}`;
    }
    case "start-failed": {
      const { workspaceId, workspaceName, step, reason } = e.detail;
      return `start failed${workspaceId && workspaceName ? ` in ${place({ workspaceId, workspaceName })}` : ""}${step ? ` at '${step}'` : ""}${because(reason)}`;
    }
    case "started-again": return `started again ${by}, by itself`;
    case "sent": return `message from ${WHO[e.by]}, ${DELIVERED[e.detail.how]}${quotes(e.detail.text)}`;
    case "asked": return `question from ${WHO[e.by]}${quotes(e.detail.text)}`;
    case "answered": return `answered ${by}${quotes(e.detail.text)}`;
    case "reported": return `reported ${by}${quotes(e.detail.text)}`;
    case "stopped": return `${STOPPED[e.detail.how]}${quotes(e.detail.text)}`;
    case "told": return `told the orchestrator: ${TOLD[e.detail.about]}${e.detail.signals?.length ? ` (${e.detail.signals.join(", ")})` : ""}${because(e.detail.reason)}`;
    case "adopted": return `adopted ${by}: ${place(e.detail)} on ${host(e.detail.hostId)}, ${runs(e.detail)}, because ${e.detail.because}`;
    case "restarted": return restartWords(e);
    case "retried": return `retried ${by}: ${runs(e.detail)}${e.detail.hostId ? `, for ${host(e.detail.hostId)}` : ""}${skills(e.detail.skills)}`;
    case "dropped": return `dropped ${by}${because(e.detail.reason)}`;
    case "accepted": {
      const c = e.detail.changes;
      return `accepted ${by}${e.detail.merged ? "" : " without a merge"}${c?.files ? `: ${c.files} file${c.files === 1 ? "" : "s"}, +${c.additions} -${c.deletions}` : ""}`;
    }
    case "workspace-removed": return `${place(e.detail)} removed ${e.by === "agent" ? "by an agent" : by}${e.detail.why ? ` ${reasonOf(e.detail.why)}` : ""}, ${e.detail.saved ? `its work kept as ${e.detail.saved}` : "nothing of its work saved"}`;
  }
}

/** Does an entry's line have words out of the workspace in it, its agent's or an error's? For an agent that reads it, they have to be marked as such. */
export function fromWorkspace(e: TaskEvent): boolean {
  if (e.what === "asked" || e.what === "reported") return true;
  if (e.what === "stopped") return !!e.detail.text;
  return e.what === "start-failed" || (e.what === "told" && !!e.detail.reason);
}

/** A line for each entry, the oldest first: "12m ago (14:02:11)  started by mindhead: workspace api (w_ab12) on host-a, claude opus". A host that `hostName` doesn't know is called by its id. */
export const historyLines = (task: Pick<Task, "history">, look: Look): string[] =>
  (task.history ?? []).map((e) => `${since(e.at, look.now)} (${clock(e.at, look.now)})  ${words(e, look)}`);
