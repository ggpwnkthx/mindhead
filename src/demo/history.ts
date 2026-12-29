/** What happened to each of the demo's tasks, told from what the rest of the demo says about it, so that the two fit together. */

import { beginning, reasonOf } from "../shared/history.ts";
import type { InboxItem, Step, Task, TaskEvent, Workspace } from "../shared/types.ts";

const SECOND = 1000;
/** What a bring-up goes through, and how long each takes here. */
const STEPS: [Step["id"], number][] = [["images", 1200], ["repository", 3400], ["containers", 8100], ["isolation", 900], ["checkout", 2100], ["engine", 60_000], ["agent", 1500]];

export function demoHistory(t: Task, workspaces: Workspace[], inbox: InboxItem[], now: number): TaskEvent[] {
  const out: TaskEvent[] = [];
  const w = workspaces.find((x) => x.id === t.workspaceId);
  // It has what it was restarted with now, and began with what it had before.
  const first = w?.restarts?.[0]?.detail.from;
  const runs = { harness: first?.harness ?? t.harness, model: first ? first.model : t.model };
  if (t.adopted) out.push({ at: t.adopted.at, what: "adopted", by: "mindhead", detail: { workspaceId: t.adopted.from, workspaceName: w?.name ?? t.name, hostId: w?.hostId ?? "local", ...runs, because: t.adopted.because } });
  else out.push({ at: t.at, what: "planned", by: "orchestrator", detail: { ...runs, hostId: t.hostId, after: t.after.length ? t.after : undefined, because: t.because, why: t.why, skills: t.skills } });
  if (t.held) out.push({ at: now - 50 * 60 * SECOND, what: "told", by: "mindhead", detail: { about: "held", reason: t.held.provider } });

  const starts: NonNullable<Task["attempts"]> = t.attempts ?? (t.startedAt && !t.adopted ? [{ at: t.startedAt, workspaceId: t.workspaceId, hostId: w?.hostId, harness: t.harness }] : []);
  for (const a of starts) {
    const place = { workspaceId: a.workspaceId ?? `w_${t.name}`, workspaceName: a.workspaceName ?? w?.name ?? t.name };
    out.push({ at: a.at, what: "started", by: "mindhead", detail: { ...place, hostId: a.hostId ?? "local", ...runs } });
    const failed = a.how === "failed";
    // The engine is only waited for this long where it doesn't come up.
    const reached = STEPS.slice(0, failed && a.step ? STEPS.findIndex(([id]) => id === a.step) + 1 : undefined).filter(([id]) => id !== "engine" || failed);
    let at = a.at;
    const steps = reached.map(([step, ms]) => ({ step, at: (at += ms) - ms, ms }));
    out.push({ at, what: "step", by: "mindhead", detail: { ...place, how: failed ? "failed" : "up", steps } });
    if (failed) out.push({ at, what: "start-failed", by: "mindhead", detail: { ...place, step: a.step, reason: reasonOf(a.why ?? "") } });
    if (a.again) {
      out.push({ at, what: "started-again", by: "mindhead", detail: {} });
      out.push({ at: at + 4 * SECOND, what: "workspace-removed", by: "mindhead", detail: { ...place, why: "to start it over" } });
    }
  }

  for (const i of inbox.filter((x) => x.kind === "ask" && x.workspaceId === t.workspaceId)) {
    out.push({ at: i.at, what: "asked", by: "agent", detail: { text: beginning(i.body) } });
    if (i.answer && i.answeredAt) out.push({ at: i.answeredAt, what: "answered", by: "orchestrator", detail: { text: beginning(i.answer) } });
  }
  out.push(...(w?.restarts ?? []));
  if (t.expect && t.ran?.told && t.ran.since) out.push({ at: t.ran.since + t.expect, what: "told", by: "mindhead", detail: { about: "overdue" } });
  if (t.report) out.push({ at: t.endedAt ? t.endedAt - 5 * 60 * SECOND : w?.agent.since ?? now, what: "reported", by: "agent", detail: { text: beginning(t.report) } });
  if (t.endedAt) {
    if (t.state === "done") out.push({ at: t.endedAt, what: "accepted", by: "orchestrator", detail: { merged: true, changes: t.changes } });
    else out.push({ at: t.endedAt, what: "dropped", by: "orchestrator", detail: t.note ? { reason: reasonOf(t.note) } : {} });
    const id = t.workspaceId ?? `w_${t.name}`;
    out.push({ at: t.endedAt + 6 * SECOND, what: "workspace-removed", by: "orchestrator", detail: { workspaceId: id, workspaceName: t.name, why: t.state === "done" ? "once it had accepted its work" : "when the task was dropped", saved: `refs/mindhead/${id}/snapshot` } });
  }
  return out.sort((a, b) => a.at - b.at);
}
