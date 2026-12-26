/** A project's Issues tab: what it lists, who it says is at one, and what it does with other people's words. */

import { afterEach, expect, test } from "bun:test";
import { demoIssues } from "../../src/demo/issues.ts";
import { demoState } from "../../src/demo/state.ts";
import type { Task } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let narrow = false;
let rest: string[] = [];
let project = "p_shop";
let answer: () => Promise<unknown> = async () => demoIssues(project);
const calls: string[] = [];
standIn({
  useApp: () => state, useNarrow: () => narrow, useAtLeast: () => !narrow,
  useRoute: () => ({ page: "project", id: project, tab: "issues", rest }),
  message: (err: unknown) => (err as Error).message,
  rpc: async (method: string) => { calls.push(method); return answer(); },
});

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup: render } = (await import(server)) as typeof import("react-dom/server");
const { findIssues, issuesOf, names, readIssues, workersOf } = await import("../../src/web/issues.ts");
const { ProjectIssues } = await import("../../src/web/pages/project-issues.tsx");

afterEach(() => { state = demoState(); narrow = false; rest = []; project = "p_shop"; answer = async () => demoIssues(project); calls.length = 0; });

/** The page as it is drawn once the issues of a project were read. */
async function page(id: string, at: string[] = []) {
  project = id;
  rest = at;
  await readIssues(id);
  return render(<ProjectIssues projectId={id} />);
}

test("before anything was read it says that it reads", () => {
  expect(render(<ProjectIssues projectId="p_unread" />)).toContain("Reading the issues");
});

test("a host that can't be read says why and where to sign in, and keeps what was read before", async () => {
  answer = async () => { throw new Error("sign in to github.com first"); };
  const html = await page("p_locked");
  expect(html).toContain("sign in to github.com first");
  expect(html).toContain('href="#/settings/logins/git"');
  expect(html).toContain("Try again");

  project = "p_stale";
  answer = async () => demoIssues("p_shop");
  await readIssues("p_stale");
  answer = async () => { throw new Error("github.com answered 502"); };
  await readIssues("p_stale");
  expect(issuesOf("p_stale").list).toHaveLength(8);
  expect(render(<ProjectIssues projectId="p_stale" />)).toContain("Not read again: github.com answered 502");
});

test("one reading at a time", async () => {
  await Promise.all([readIssues("p_twice"), readIssues("p_twice")]);
  expect(calls).toEqual(["project.issues"]);
});

test("no open issues", async () => {
  answer = async () => [];
  expect(await page("p_none")).toContain("No open issues");
});

test("each row links to its issue, names who is at it, and offers both ways to have it done", async () => {
  const html = await page("p_shop");
  expect(html).toContain('href="#/p/p_shop/issues/58"');
  expect(html).toContain('href="#/w/w_dark"');
  expect(html).toContain('aria-label="Give to the orchestrator: #31"');
  expect(html).toContain('aria-label="Start an agent on #31"');
});

test("without an orchestrator the action starts one", async () => {
  const html = await page("p_atlas", ["47"]);
  expect(html).toContain("Start an orchestrator on it");
  expect(html).not.toContain("Give to the orchestrator");
});

test("on a phone each issue has the one action, and the rows are ticked only after Select", async () => {
  narrow = true;
  const html = await page("p_shop");
  expect(html).toContain('aria-label="Give to the orchestrator: #58"');
  expect(html).not.toContain("Start an agent on #58");
  expect(html).not.toContain('type="checkbox"');
  expect(html).toContain(">Select</button>");
});

test("an issue's text is text, and its link leads to the web or nowhere", async () => {
  const html = await page("p_shop", ["45"]);
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain('href="https://github.com/acme/storefront/issues/45"');

  answer = async () => [{ number: 1, title: "x", body: "[here](javascript:alert(1)) and `src/a/b.ts`", url: "javascript:alert(2)", labels: [] }];
  const bad = await page("p_bad", ["1"]);
  expect(bad).not.toContain('href="javascript:');
  expect(bad).not.toContain("Open on");
  // No workspace wrote it, so what looks like a file leads nowhere.
  expect(bad).not.toContain("chat-file");
});

test("an address of an issue that isn't open says so", async () => {
  expect(await page("p_shop", ["999"])).toContain("#999 isn&#x27;t among the open issues");
});

test("a task names an issue by its number and nothing that only looks like it", () => {
  expect(names("Closes #31.", 31)).toBe(true);
  expect(names("(#31) and #4", 31)).toBe(true);
  for (const other of ["#310", "acme/api#31", "a#31", "&#31;", "31"]) expect(names(other, 31)).toBe(false);
});

test("who works on an issue: its agents, and tasks that name it, each once", () => {
  const task = (t: Partial<Task>): Task => ({ id: "t_x", projectId: "p_shop", name: "n", brief: "", after: [], harness: "claude", state: "running", at: 0, ...t });
  state.tasks = [
    task({ id: "a", brief: "Fix it. Closes #31", workspaceId: "w_dark" }),
    task({ id: "b", brief: "Also #31", state: "waiting" }),
    task({ id: "c", brief: "#31", state: "dropped" }),
    task({ id: "d", brief: "#31", state: "done" }),
    task({ id: "e", brief: "#31", projectId: "p_atlas" }),
  ];
  const who = workersOf(state, "p_shop", 31);
  expect(who.agents.map((w) => w.id)).toEqual(["w_dark"]);
  expect(who.tasks.map((t) => t.id)).toEqual(["b"]);
});

test("Find looks in the number, title, labels and people", () => {
  const all = demoIssues("p_shop");
  const found = (q: string) => findIssues(all, q).map((i) => i.number);
  expect(found("#52")).toEqual([52]);
  expect(found("sentry bug")).toEqual([49]);
  expect(found("ada")).toEqual([52]);
  expect(found("nothing like it")).toEqual([]);
  expect(found("")).toHaveLength(all.length);
});
