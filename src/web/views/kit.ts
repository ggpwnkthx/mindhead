/**
 * What views commonly need, in one place, so that none of them has to change a
 * shared file. Add what only one view needs to that view.
 */

import { useEffect, useRef, useState } from "react";
import type { ProjectConfig, Task, Workspace } from "../../shared/types.ts";
import { indexOf, type TaskIndex, waitOf } from "../../shared/waiting.ts";
import type { Look, Status } from "../status.ts";
import { taskLook, workspaceLook } from "../status.ts";
import { message, statusOf, useApp, useSeen } from "../store.ts";

export { newAgent, openProject, openProjectSettings, openTab, openWorkspace, type Shown } from "../nav.ts";
export { type Say, useSay } from "../say.ts";

/** Everything of a project. `undefined` once it was removed. Archived agents are left out. */
export function useProject(projectId: string): { project: ProjectConfig; agents: Workspace[]; lead?: Workspace; tasks: Task[] } | undefined {
  const app = useApp();
  const project = app.projects.find((p) => p.id === projectId);
  if (!project) return undefined;
  const agents = app.workspaces.filter((w) => w.projectId === projectId && !w.archivedAt);
  return { project, agents, lead: agents.find((w) => w.role), tasks: app.tasks.filter((t) => t.projectId === projectId) };
}

/** The status of any workspace, as the list shows it: it depends on what this browser has looked at. */
export function useStatus(): (w: Workspace) => { status: Status; look: Look } {
  const seen = useSeen();
  return (w) => { const status = statusOf(w, seen[w.id]); return { status, look: workspaceLook(status) }; };
}

/** The sign for a task: that of its agent while one is at it, and before that what it waits for. */
export function useTaskLook(): (t: Task) => Look {
  const app = useApp();
  const status = useStatus();
  const indexes = new Map<string, TaskIndex>();
  return (t) => {
    if (t.state === "waiting") {
      let index = indexes.get(t.projectId);
      if (!index) indexes.set(t.projectId, index = indexOf(app.tasks, t.projectId));
      return taskLook(t, undefined, waitOf(t, app, index));
    }
    const w = app.workspaces.find((x) => x.id === t.workspaceId);
    return taskLook(t, w && status(w).status);
  };
}

/**
 * Reads something again and again while it is looked at, and right away when
 * `key` changes. What was read stays while the next one is under way and when
 * it fails; another key starts empty.
 */
export function usePolled<T>(key: string, read: () => Promise<T>, everyMs = 5000): { data?: T; error?: string; reload(): void } {
  const [got, setGot] = useState<{ key: string; data?: T; error?: string }>();
  const latest = useRef(read);
  latest.current = read;
  const again = useRef<() => void>(() => {});
  useEffect(() => {
    let gone = false;
    let turn = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      clearTimeout(timer);
      const mine = ++turn;
      // Nobody is looking at a window in the background.
      if (!document.hidden) {
        const next = await latest.current().then((data) => ({ key, data }), (err) => ({ key, error: message(err) }));
        if (gone || mine !== turn) return;
        setGot((now) => ("data" in next ? next : { ...(now?.key === key ? now : { key }), error: next.error }));
      }
      timer = setTimeout(look, everyMs);
    };
    const back = () => { if (!document.hidden) void look(); };
    again.current = () => void look();
    void look();
    document.addEventListener("visibilitychange", back);
    return () => { gone = true; clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [key, everyMs]);
  const mine = got?.key === key ? got : undefined;
  return { data: mine?.data, error: mine?.error, reload: () => again.current() };
}
