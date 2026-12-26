/** Where the window is, as its address says it. Plain functions, so that they can be tested. */

export const PROJECT_VIEWS = ["agents", "board", "graph", "compare"] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export type Route =
  | { page: "home" }
  | { page: "settings"; section: string; item?: string }
  | { page: "project"; id: string; view: ProjectView }
  | { page: "workspace"; id: string };

/** An address that means nothing is Home, and a view that isn't there is the project's first. */
export function parseRoute(hash: string): Route {
  const [, page, a, b] = hash.split("/");
  if (page === "w" && a) return { page: "workspace", id: a };
  if (page === "p" && a) return { page: "project", id: a, view: PROJECT_VIEWS.find((v) => v === b) ?? "agents" };
  if (page === "settings") return { page: "settings", section: a || "general", item: b };
  return { page: "home" };
}

export const projectPath = (id: string, view: ProjectView = "agents") => `/p/${id}/${view}`;
export const workspacePath = (id: string) => `/w/${id}`;
export const projectSettingsPath = (id: string) => `/settings/projects/${id}`;
