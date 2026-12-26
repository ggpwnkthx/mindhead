import { expect, test } from "bun:test";
import { parseRoute, PROJECT_VIEWS, projectPath, projectSettingsPath, workspacePath } from "../../src/web/route.ts";

test("addresses from before still go where they went", () => {
  expect(parseRoute("")).toEqual({ page: "home" });
  expect(parseRoute("#/")).toEqual({ page: "home" });
  expect(parseRoute("#/w/w_1")).toEqual({ page: "workspace", id: "w_1" });
  expect(parseRoute("#/settings")).toEqual({ page: "settings", section: "general", item: undefined });
  expect(parseRoute("#/settings/projects/p_1")).toEqual({ page: "settings", section: "projects", item: "p_1" });
});

test("a project has a page with views, and its agents are the first", () => {
  expect(parseRoute("#/p/p_1")).toEqual({ page: "project", id: "p_1", view: "agents" });
  for (const view of PROJECT_VIEWS) expect(parseRoute(`#${projectPath("p_1", view)}`)).toEqual({ page: "project", id: "p_1", view });
  expect(parseRoute("#/p/p_1/nonsense")).toEqual({ page: "project", id: "p_1", view: "agents" });
});

test("half an address is Home, and the paths lead to their pages", () => {
  for (const odd of ["#/p", "#/p/", "#/w", "#/w/", "#/x/y"]) expect(parseRoute(odd)).toEqual({ page: "home" });
  expect(parseRoute(`#${workspacePath("w_1")}`)).toMatchObject({ page: "workspace", id: "w_1" });
  expect(parseRoute(`#${projectSettingsPath("p_1")}`)).toMatchObject({ page: "settings", section: "projects", item: "p_1" });
});
