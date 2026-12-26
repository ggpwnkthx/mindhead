import { lastWorkspace, noteBeside, removalLine } from "../shared/removals.ts";
import type { AppState, Task } from "../shared/types.ts";

/** What to say of a task that went wrong or was dropped, and of its last workspace if that was removed. */
export function wordsOn(t: Task, app: Pick<AppState, "removed">): { note?: string; removal?: string } {
  const id = lastWorkspace(t);
  const removed = id ? app.removed.find((r) => r.id === id) : undefined;
  return { note: noteBeside(t.note, removed), removal: removed && removalLine(removed) };
}
