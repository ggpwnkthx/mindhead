/** Going somewhere from anywhere. All of it is an address, so Back returns to where one was. */

import { useEffect, useRef } from "react";
import { placePart, projectPath, projectSettingsPath, type ProjectTab, type Reading, type Said, saidParts, workspacePath } from "./route.ts";
import { go, useVisits } from "./store.ts";

/** Something of an agent to show. */
export type Shown =
  /** "agent" is its terminal. */
  | { tab: "agent" | "tests" | Exclude<Reading, "terminal" | "chat"> }
  /** With something that was said, at that message. */
  | { tab: "chat"; said?: Said }
  /** With a path, at that file. */
  | { tab: "changes"; path?: string }
  /** With a line, at that line, also when the file is open already. */
  | { tab: "file"; path: string; line?: number }
  | { tab: "port"; port: number }
  /** A shell, or the terminal of the setup. */
  | { tab: "terminal"; terminal: string };

export const openWorkspace = (id: string) => go(workspacePath(id));
export const openProject = (id: string, tab?: ProjectTab) => go(projectPath(id, tab));
export const openProjectSettings = (id: string) => go(projectSettingsPath(id));

/** The address of it, without the "#". */
export function shownPath(id: string, shown: Shown): string {
  switch (shown.tab) {
    case "agent": return workspacePath(id, "terminal");
    case "chat": return workspacePath(id, "chat", ...(shown.said ? saidParts(shown.said) : []));
    case "changes": return workspacePath(id, "changes", ...(shown.path ? [placePart(shown.path)] : []));
    case "file": return workspacePath(id, "files", placePart(shown.path, shown.line));
    case "port": return workspacePath(id, "preview", String(shown.port));
    case "terminal": return workspacePath(id, "shell", shown.terminal);
    default: return workspacePath(id, shown.tab);
  }
}

/** Open an agent with this in front. */
export const openTab = (id: string, shown: Shown): void => go(shownPath(id, shown));

/** Goes up each time somebody is sent somewhere, also to where they are already: then the line or the file comes into view again. */
export const useVisit = (): number => useVisits();

let opener: ((project?: string, several?: boolean) => void) | undefined;
/** The box for a new agent, for this project if one is given, and with "Several to compare" picked if asked for. The window itself has the dialog. */
export const newAgent = (project?: string, several?: boolean): void => opener?.(project, several);

/** For the window itself: what opens the box. */
export function useNewAgent(open: (project?: string, several?: boolean) => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const mine = (project?: string, several?: boolean) => latest.current(project, several);
    opener = mine;
    return () => { if (opener === mine) opener = undefined; };
  }, []);
}
