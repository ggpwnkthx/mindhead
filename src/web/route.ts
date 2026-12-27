/** Where the window is, as its address says it: all of what is shown, so that Back returns to it. Plain functions, so that they can be tested. */

export const AGENT_TABS = ["conversation", "tasks", "changes", "tests", "preview", "files", "shell", "environment"] as const;
/** The same conversation, read in three ways. */
export const READINGS = ["chat", "terminal", "timeline"] as const;
export const PROJECT_TABS = ["overview", "board", "graph", "issues", "compare", "settings"] as const;
export const AGENT_FILTERS = ["all", "needs", "working", "finished", "idle", "pinned", "archived"] as const;
export type AgentTab = (typeof AGENT_TABS)[number];
export type Reading = (typeof READINGS)[number];
export type ProjectTab = (typeof PROJECT_TABS)[number];
export type AgentFilter = (typeof AGENT_FILTERS)[number];

/** `rest` is what comes after the tab, and only the tab knows what it means. */
export type Route =
  | { page: "overview" } | { page: "projects" } | { page: "hosts" } | { page: "usage" }
  | { page: "inbox"; item?: string } | { page: "agents"; filter: AgentFilter }
  | { page: "project"; id: string; tab: ProjectTab; rest: string[] }
  | { page: "workspace"; id: string; tab: AgentTab; reading?: Reading; rest: string[] }
  | { page: "settings"; section: string; item?: string };

function decoded(part: string): string {
  try { return decodeURIComponent(part); } catch { return part; }
}

const one = <T extends string>(all: readonly T[], part: string | undefined): T | undefined => all.find((x) => x === part);

/** An address that means nothing is Overview, and a tab that isn't there is the first. Addresses from before lead to where that is now. */
export function parseRoute(hash: string): Route {
  const [page, a, b, ...more] = hash.replace(/^#/, "").split("/").filter(Boolean).map(decoded);
  switch (page) {
    case "inbox": return a ? { page, item: a } : { page };
    case "agents": return { page, filter: one(AGENT_FILTERS, a) ?? "all" };
    case "projects": case "hosts": case "usage": return { page };
    case "p": {
      if (!a) break;
      const tab = one(PROJECT_TABS, b);
      return { page: "project", id: a, tab: tab ?? "overview", rest: tab ? more : [] };
    }
    case "w": {
      if (!a) break;
      const reading = one(READINGS, b);
      if (reading) return { page: "workspace", id: a, tab: "conversation", reading, rest: more };
      const tab = one(AGENT_TABS, b);
      return { page: "workspace", id: a, tab: tab ?? "conversation", rest: tab ? more : [] };
    }
    case "settings":
      if (a === "projects") return b && b !== "new" ? { page: "project", id: b, tab: "settings", rest: more } : { page: "projects" };
      if (a === "hosts") return { page: "hosts" };
      if (a === "shortcuts") return { page, section: "general", item: "shortcuts" };
      return b ? { page, section: a!, item: b } : { page, section: a ?? "general" };
  }
  return { page: "overview" };
}

/** Half of a character, as a broken file name may have, can't be encoded. A colon is safe and easier to read as it is. */
const encoded = (part: string) => encodeURIComponent(part.toWellFormed()).replaceAll("%3A", ":");

/** The address of a route, without the "#". */
export function pathOf(route: Route): string {
  const parts = (): string[] => {
    switch (route.page) {
      case "overview": return [];
      case "projects": case "hosts": case "usage": return [route.page];
      case "inbox": return ["inbox", route.item ?? ""];
      case "agents": return ["agents", route.filter === "all" ? "" : route.filter];
      case "project": return ["p", route.id, route.tab === "overview" && !route.rest.length ? "" : route.tab, ...route.rest];
      case "workspace": return ["w", route.id, route.reading ?? (route.tab === "conversation" && !route.rest.length ? "" : route.tab), ...route.rest];
      case "settings": return ["settings", route.section, route.item ?? ""];
    }
  };
  return `/${parts().filter(Boolean).map(encoded).join("/")}`;
}

/** What placeIn() reads: a file, and where in it. */
export const placePart = (path: string, line?: number): string => (line ? `${path}:${line}` : /:\d*$/.test(path) ? `${path}:` : path);

/** The file, and the line if there is one, that an address ends with. By hand somebody writes the slashes as they are. */
export function placeIn(rest: string[]): { path: string; line?: number } | undefined {
  const [, path, line] = /^(.*?)(?::(\d*))?$/s.exec(rest.join("/"))!;
  if (!path) return undefined;
  return Number(line) ? { path, line: Number(line) } : { path };
}

/** Something that was said, as an address has it: when, and the words that were searched for, which are marked in it. */
export interface Said { at: number; words: string }
export const saidParts = ({ at, words }: Said): string[] => [String(at), words].filter(Boolean);

/** What the address of a chat leads to, if it is more than the chat. */
export function saidIn([at = "", ...words]: string[]): Said | undefined {
  return /^[1-9]\d{0,15}$/.test(at) ? { at: Number(at), words: words.join("/") } : undefined;
}

export const projectPath = (id: string, tab: ProjectTab = "overview") => pathOf({ page: "project", id, tab, rest: [] });
export const workspacePath = (id: string, tab: AgentTab | Reading = "conversation", ...rest: string[]) => {
  const reading = one(READINGS, tab);
  return pathOf({ page: "workspace", id, tab: reading ? "conversation" : (tab as AgentTab), reading, rest });
};
export const projectSettingsPath = (id: string) => projectPath(id, "settings");
