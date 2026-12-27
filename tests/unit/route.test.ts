import { expect, test } from "bun:test";
import { AGENT_FILTERS, AGENT_TABS, parseRoute, pathOf, placeIn, placePart, projectPath, projectSettingsPath, READINGS, type Route, saidIn, saidParts, workspacePath } from "../../src/web/route.ts";

const agent = (rest: object = {}): Route => ({ page: "workspace", id: "w_1", tab: "conversation", rest: [], ...rest }) as Route;
const project = (rest: object = {}): Route => ({ page: "project", id: "p_1", tab: "overview", rest: [], ...rest }) as Route;

/** Every address there is, and what it is. */
const NOW: [string, Route][] = [
  ["/", { page: "overview" }],
  ["/inbox", { page: "inbox" }],
  ["/inbox/i_1", { page: "inbox", item: "i_1" }],
  ["/inbox/login:openai", { page: "inbox", item: "login:openai" }],
  ["/agents", { page: "agents", filter: "all" }],
  ...AGENT_FILTERS.filter((f) => f !== "all").map((filter): [string, Route] => [`/agents/${filter}`, { page: "agents", filter }]),
  ["/projects", { page: "projects" }],
  ["/p/p_1", project()],
  ["/p/p_1/board", project({ tab: "board" })],
  ["/p/p_1/graph", project({ tab: "graph" })],
  ["/p/p_1/issues", project({ tab: "issues" })],
  ["/p/p_1/issues/58", project({ tab: "issues", rest: ["58"] })],
  ["/p/p_1/compare", project({ tab: "compare" })],
  ["/p/p_1/compare/w_1/w_2", project({ tab: "compare", rest: ["w_1", "w_2"] })],
  ["/p/p_1/settings", project({ tab: "settings" })],
  ["/p/p_1/settings/network", project({ tab: "settings", rest: ["network"] })],
  ["/w/w_1", agent()],
  ...READINGS.map((reading): [string, Route] => [`/w/w_1/${reading}`, agent({ reading })]),
  ...AGENT_TABS.filter((t) => t !== "conversation").map((tab): [string, Route] => [`/w/w_1/${tab}`, agent({ tab })]),
  ["/w/w_1/changes/src%2Fa%20b.ts", agent({ tab: "changes", rest: ["src/a b.ts"] })],
  ["/w/w_1/files/src%2Fa.ts:12", agent({ tab: "files", rest: ["src/a.ts:12"] })],
  ["/w/w_1/preview/5173", agent({ tab: "preview", rest: ["5173"] })],
  ["/w/w_1/shell/t_2", agent({ tab: "shell", rest: ["t_2"] })],
  ["/w/w_1/chat/1767614400000/login%20redirect", agent({ reading: "chat", rest: ["1767614400000", "login redirect"] })],
  ["/usage", { page: "usage" }],
  ["/settings/general", { page: "settings", section: "general" }],
  ["/settings/hosts", { page: "settings", section: "hosts" }],
  ["/settings/logins/git", { page: "settings", section: "logins", item: "git" }],
];

test("every address there is, there and back", () => {
  for (const [path, route] of NOW) expect([path, parseRoute(`#${path}`), pathOf(route)]).toEqual([path, route, path]);
});

test("addresses from before lead to where that is now", () => {
  const leads = (from: string, to: string) => expect([from, pathOf(parseRoute(from))]).toEqual([from, to]);
  leads("", "/");
  leads("#/", "/");
  leads("#/p/p_1/agents", "/p/p_1");
  leads("#/settings", "/settings/general");
  leads("#/settings/projects", "/projects");
  leads("#/settings/projects/new", "/projects");
  leads("#/settings/projects/p_1", "/p/p_1/settings");
  leads("#/settings/projects/p_1/network", "/p/p_1/settings/network");
  for (const old of ["#/hosts", "#/hosts/", "#/hosts/h_build", "#/hosts/h_build/x"]) leads(old, "/settings/hosts");
  leads("#/settings/shortcuts", "/settings/general/shortcuts");
  // The settings page itself knows where the keys went.
  leads("#/settings/keys", "/settings/keys");
});

test("an address that means nothing is Overview, and a tab that isn't there is the first", () => {
  for (const odd of ["#/p", "#/p/", "#/w", "#/w/", "#/x/y", "#nonsense", "#/constructor"]) expect(parseRoute(odd)).toEqual({ page: "overview" });
  expect(parseRoute("#/p/p_1/nonsense/x")).toEqual(project());
  expect(parseRoute("#/w/w_1/nonsense/x")).toEqual(agent());
  expect(parseRoute("#/agents/nonsense")).toEqual({ page: "agents", filter: "all" });
});

test("whatever is in an address, it can be read", () => {
  for (const odd of ["#/w/%", "#/w/w_1/files/%E0%A4%A", "#/inbox/%zz", "#////", "#/w/w_1/files//"]) expect(() => parseRoute(odd)).not.toThrow();
  for (const part of ["a/b", "a b", "ä#?&", "100%", "%2F", "\ud800"]) {
    const route = agent({ tab: "files", rest: [part] });
    expect(parseRoute(`#${pathOf(route)}`)).toEqual(agent({ tab: "files", rest: [part.toWellFormed()] }));
  }
});

test("a file and a line in it", () => {
  expect(placeIn([])).toBeUndefined();
  expect(placeIn([""])).toBeUndefined();
  expect(placeIn(["src"])).toEqual({ path: "src" });
  expect(placeIn(["src/a.ts:12"])).toEqual({ path: "src/a.ts", line: 12 });
  // Written by hand, with the slashes as they are.
  expect(placeIn(["src", "a.ts:12"])).toEqual({ path: "src/a.ts", line: 12 });
  expect(placeIn(["a.ts:0"])).toEqual({ path: "a.ts" });
  for (const [path, line] of [["a.ts"], ["a.ts", 3], ["odd:12"], ["odd:12", 4], ["odd:"]] as [string, number?][]) expect(placeIn([placePart(path, line)])).toEqual(line ? { path, line } : { path });
});

test("something that was said in a chat, with the words that were searched for", () => {
  for (const said of [{ at: 1767614400000, words: "login redirect" }, { at: 12, words: '"a/b" 100% #?ä' }, { at: 12, words: "" }]) {
    const route = agent({ reading: "chat", rest: saidParts(said) });
    const back = parseRoute(`#${pathOf(route)}`) as Extract<Route, { page: "workspace" }>;
    expect(back).toEqual(route as typeof back);
    expect(saidIn(back.rest)).toEqual(said);
  }
  // Written by hand, with the slashes as they are.
  expect(saidIn(["12", "a", "b"])).toEqual({ at: 12, words: "a/b" });
  for (const odd of [[], [""], ["x"], ["0"], ["-1"], ["1.5"], ["1e3"], ["9".repeat(20)]]) expect(saidIn(odd)).toBeUndefined();
});

test("the short ways to an address", () => {
  expect(projectPath("p_1")).toBe("/p/p_1");
  expect(projectPath("p_1", "board")).toBe("/p/p_1/board");
  expect(projectSettingsPath("p_1")).toBe("/p/p_1/settings");
  expect(workspacePath("w_1")).toBe("/w/w_1");
  expect(workspacePath("w_1", "terminal")).toBe("/w/w_1/terminal");
  expect(workspacePath("w_1", "files", "src/a.ts:3")).toBe("/w/w_1/files/src%2Fa.ts:3");
});
