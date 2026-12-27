/** Whether a project's orchestrator can be started over: the core refuses by this, and the window explains with it. */

import type { InboxItem, Task, Workspace } from "./types.ts";

/**
 * What an orchestrator is still busy with, as a short sentence without a full
 * stop, or nothing when it can be reset. A task that couldn't start doesn't
 * count, since no agent is at it. `tasks` and `inbox` may
 * be those of every project.
 */
export function leadBusy(lead: Workspace, tasks: Task[], inbox: InboxItem[]): string | undefined {
  if (lead.state === "removing") return "It is being removed";
  // While the setup command runs it is up already, but its agent isn't.
  if (lead.state === "creating" || (lead.state === "running" && lead.progress)) return "It is still being set up";
  // Asking the person looks like waiting, and is said better below.
  if (lead.agent.state === "working" || lead.agent.state === "starting") return "It is working";
  const open = tasks.filter((t) => t.projectId === lead.projectId && (t.state === "waiting" || t.state === "running" || t.state === "review")).length;
  if (open) return open === 1 ? "1 task is still open" : `${open} tasks are still open`;
  // Its own, what it asked for one of its agents, and what they asked it.
  const left = inbox.filter((i) => i.answeredAt === undefined && ((i.by ?? i.workspaceId) === lead.id || i.to === lead.id));
  if (left.some((i) => i.kind === "publish")) return "A request to publish waits for a decision";
  if (left.some((i) => i.kind === "ask")) return "A question waits for an answer";
  if (lead.agent.state === "waiting") return lead.agent.failed ? "Its last turn failed" : "It waits for an answer in its terminal";
  return undefined;
}
