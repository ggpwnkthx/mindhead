/** Where a task is, for `--wide`: the same line in both command lines. */

import type { Task, Workspace } from "./types.ts";

/** "workspace api (w_ab12) · 2 attempts · on host-a · starting: Send the repository" */
export function wideLine(t: Pick<Task, "workspaceId" | "attempts" | "hostId">, w: Pick<Workspace, "id" | "name" | "hostId" | "state" | "progress"> | undefined, hostName: (id: string) => string | undefined): string {
  const last = t.attempts?.at(-1);
  const tries = t.attempts?.length ?? 0;
  // The one it had is still worth naming: its work may be saved under its id.
  const before = t.workspaceId && (last?.workspaceId === t.workspaceId && last.workspaceName ? `${last.workspaceName} (${t.workspaceId})` : t.workspaceId);
  const hostId = w?.hostId ?? (t.workspaceId ? last?.hostId : undefined) ?? t.hostId;
  // It counts as running during the project's setup already, and still has a step then.
  const step = w?.progress?.steps.find((s) => s.state === "doing")?.label;
  return [
    w ? `workspace ${w.name} (${w.id})` : before ? `workspace ${before}, gone` : "no workspace",
    `${tries} attempt${tries === 1 ? "" : "s"}`,
    hostId && `${w || before ? "on" : "for"} ${hostName(hostId) ?? hostId}`,
    step ? `starting: ${step}` : w?.state === "creating" && "starting",
  ].filter(Boolean).join(" · ");
}
