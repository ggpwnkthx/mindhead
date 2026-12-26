import { adoptedLine, doing } from "../shared/adopted.ts";
import { attemptLines } from "../shared/attempts.ts";
import { lastWorkspace, noteBeside, removalLine } from "../shared/removals.ts";
import type { AppState, Task } from "../shared/types.ts";

/** What to say of a task that went wrong or was dropped, of its starts if one failed or there were more, of its last workspace if that was removed, and of how Mindhead came to list it if nobody planned it. */
export function wordsOn(t: Task, app: Pick<AppState, "hosts" | "removed" | "workspaces">): { note?: string; removal?: string; adopted?: string; starts?: string } {
  const id = lastWorkspace(t);
  const removed = id ? app.removed.find((r) => r.id === id) : undefined;
  const from = t.adopted?.from;
  const w = app.workspaces.find((x) => x.id === from);
  const name = w?.name ?? app.removed.find((r) => r.id === from)?.name ?? t.name;
  const starts = attemptLines(t, (id) => app.hosts.find((h) => h.id === id)?.name).map((a) => (a.more ? `${a.line}\n${a.more}` : a.line)).join("\n");
  return { starts: starts || undefined, adopted: t.adopted && adoptedLine(t, { name, state: w && doing(w) }), note: noteBeside(t.note, removed), removal: removed && removalLine(removed) };
}
