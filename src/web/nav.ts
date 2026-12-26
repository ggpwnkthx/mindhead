/**
 * Going somewhere from anywhere. What is on the screen is laid out by the page
 * of a workspace, which only is there once it is open; so what is asked for is
 * kept until it can be done.
 */

import { useEffect, useRef } from "react";
import type { ViewKind } from "./layout.ts";
import { type ProjectView, projectPath, projectSettingsPath, workspacePath } from "./route.ts";
import { go } from "./store.ts";

/** Something a workspace can show in a tab. */
export type Shown =
  | { tab: "agent" | ViewKind }
  /** With a path, at that file. */
  | { tab: "changes"; path?: string }
  /** With a line, at that line, also when the file is open already. */
  | { tab: "file"; path: string; line?: number }
  | { tab: "port"; port: number }
  | { tab: "terminal"; terminal: string };

export const openWorkspace = (id: string) => go(workspacePath(id));
export const openProject = (id: string, view?: ProjectView) => go(projectPath(id, view));
export const openProjectSettings = (id: string) => go(projectSettingsPath(id));

/** The box for a new agent, for this project if one is given. The window itself has the dialog. */
export const newAgent = (project?: string) => void window.dispatchEvent(new CustomEvent("mindhead:new", { detail: project }));

/** A workspace that doesn't run has no tabs. What was asked of it is forgotten rather than done much later. */
const PATIENCE = 10_000;
let pending: { id: string; shown: Shown; at: number } | undefined;
const there = new Map<string, (shown: Shown) => void>();

/** Open a workspace with this tab in front. */
export function openTab(id: string, shown: Shown): void {
  openWorkspace(id);
  const show = there.get(id);
  if (show) show(shown);
  else pending = { id, shown, at: Date.now() };
}

/** For the page of a workspace: does what is asked for, now or as soon as it is ready for it. */
export function useShown(id: string, ready: boolean, show: (shown: Shown) => void): void {
  const latest = useRef(show);
  latest.current = show;
  useEffect(() => {
    if (!ready) return;
    const act = (shown: Shown) => latest.current(shown);
    there.set(id, act);
    const asked = pending;
    if (asked?.id === id) {
      pending = undefined;
      if (Date.now() - asked.at < PATIENCE) act(asked.shown);
    }
    return () => { if (there.get(id) === act) there.delete(id); };
  }, [id, ready]);
}
