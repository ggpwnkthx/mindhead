import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Task, Workspace } from "../../src/shared/types.ts";
import { inboxOf } from "../../src/web/inbox.ts";
import { countsOf, holdupsOf, MOST_AGENTS, moreWords, planOf, projectsOf, roomOf } from "../../src/web/overview.ts";

const task = (name: string, state: Task["state"], after: string[] = [], extra: Partial<Task> = {}): Task => ({ id: `t_${name}`, projectId: "p_atlas", name, brief: name, harness: "claude", state, after, at: 1, ...extra });
/** The demo, with these as the only tasks. */
const planned = (...tasks: Task[]): AppState => ({ ...demoState(), tasks });
const held = (app: AppState) => holdupsOf(app, "p_atlas").map((h) => h.text);
const names = (app: AppState) => { const { cards, quiet } = projectsOf(app, {}); return [cards.map((c) => c.project.name), quiet.map((q) => q.project.name)]; };
const agent = (app: AppState, id: string, extra: Partial<Workspace>): Workspace => ({ ...app.workspaces.find((w) => w.id === "w_metrics")!, id, name: id, ...extra });

test("the counts are those of the Inbox and of the agents' table", () => {
  const app = demoState();
  const counts = countsOf(app, {});
  expect(counts[0]!.n).toBe(inboxOf(app, {}).needs.length);
  expect(counts.map((c) => [c.label, c.n])).toEqual([["need you", 6], ["at work", 8], ["finished", 4], ["idle", 3]]);
});

test("a plan counts its tasks by state, without the dropped ones, and says it in words", () => {
  const plan = planOf([task("a", "done"), task("b", "done"), task("c", "running"), task("d", "failed"), task("e", "dropped"), task("f", "done", [], { projectId: "p_fw" })], "p_atlas");
  expect(plan.segments.map((s) => [s.state, s.n])).toEqual([["done", 2], ["running", 1], ["failed", 1]]);
  expect(plan).toMatchObject({ done: 2, total: 4, words: "2 of 4 tasks done, 1 at work, 1 failed" });
  expect(new Set(planOf(demoState().tasks, "p_shop").segments.map((s) => s.tone)).size).toBe(5);
  expect(planOf([], "p_atlas")).toMatchObject({ total: 0, words: "No tasks planned" });
});

test("what holds a project up is what is really in the way, not the next task in line", () => {
  expect(held(planned(task("schema", "running"), task("a", "waiting", ["schema"]), task("b", "waiting", ["a"]), task("c", "waiting", ["b"])))).toEqual(["3 tasks wait for schema"]);
  expect(held(planned(task("x", "running"), task("y", "review"), task("z", "waiting", ["x", "y"])))).toEqual(["1 task waits for x and y"]);
  expect(held(planned(task("x", "done"), task("y", "running")))).toEqual([]);
});

test("a failed task comes first, then the start of the critical chain, then what most wait for", () => {
  expect(held(planned(
    task("wide", "running"), task("w1", "waiting", ["wide"]), task("w2", "waiting", ["wide"]), task("w3", "waiting", ["wide"]), task("w4", "waiting", ["wide"]),
    task("long", "running"), task("l1", "waiting", ["long"]), task("l2", "waiting", ["l1"]),
    task("broken", "failed"), task("b1", "waiting", ["broken"]),
  ))).toEqual(["broken failed, 1 task waits for it", "2 tasks wait for long", "4 tasks wait for wide"]);
});

test("tasks whose turn has come say what they wait for", () => {
  const until = new Date(2026, 0, 1, 17, 10).getTime();
  const app = planned(task("a", "waiting"), task("b", "waiting"), task("c", "waiting", [], { hostId: "h_build" }), task("d", "waiting", [], { held: { provider: "OpenAI", until } }));
  const lines = held(app);
  expect(lines[0]).toBe("2 tasks wait for room");
  expect(lines[1]).toBe("1 task waits for build-server");
  expect(lines[2]).toMatch(/^1 task waits for OpenAI until .*17:10$/);
  app.projects = app.projects.map((p) => ({ ...p, orchestrator: { paused: "person" as const } }));
  expect(held(app)).toEqual(["Paused, so nothing new starts"]);
});

test("a plan that can't go on says so: a dropped task, a missing one, a loop", () => {
  expect(held(planned(task("gone", "dropped"), task("a", "waiting", ["gone"]), task("b", "waiting", ["nowhere"])))).toEqual(["1 task waits for gone (dropped)", "1 task waits for nowhere (missing)"]);
  expect(held(planned(task("a", "waiting", ["b"]), task("b", "waiting", ["a"])))).toEqual(["2 tasks wait in a dependency loop"]);
});

test("projects that need somebody come first, then those at work, then those with open tasks; the rest is folded", () => {
  const app = demoState();
  expect(names(app)).toEqual([["storefront", "atlas-api", "sensor-firmware"], []]);
  // Nobody of storefront is there any more, but its tasks are open.
  app.workspaces = app.workspaces.filter((w) => w.projectId !== "p_shop");
  expect(names(app)).toEqual([["atlas-api", "sensor-firmware", "storefront"], []]);
  app.tasks = [];
  expect(names(app)).toEqual([["atlas-api", "sensor-firmware"], ["storefront"]]);
  app.workspaces = app.workspaces.filter((w) => w.id === "w_ota" || w.id === "w_docs");
  expect(names(app)).toEqual([["sensor-firmware"], ["storefront", "atlas-api"]]);
  expect(projectsOf(app, {}).quiet.map((q) => q.words)).toEqual(["No agents", "1 agent"]);
});

test("a card shows the orchestrator apart, and those who need somebody or are at work", () => {
  const shop = projectsOf(demoState(), {}).cards[0]!;
  expect(shop.lead!.w.id).toBe("w_lead");
  // The bar has the numbers already.
  expect(shop.lead!.doing).toBe("Build checkout end to end: cart, payments, receipts and tests.");
  expect(shop.agents.map((a) => a.w.name)).toEqual(["email-receipts", "dark-mode", "checkout-ui", "invoices", "payments", "search-codex"]);
  expect(shop.agents.map((a) => a.entry?.label)).toEqual(["Inbox", "Answer", undefined, undefined, undefined, undefined]);
  expect(shop.agents[2]!.signals.length).toBeGreaterThan(0);
  expect(shop.more).toEqual({ n: 3, needs: 0, working: 0 });
});

test("without an orchestrator and tasks there is no plan", () => {
  const atlas = projectsOf(demoState(), {}).cards[1]!;
  expect(atlas).toMatchObject({ project: { id: "p_atlas" }, lead: undefined, plan: undefined, holdups: [] });
});

test("a card has only so many agents, those that need somebody among them, and says who is left out", () => {
  const app = demoState();
  app.workspaces = Array.from({ length: 20 }, (_, i) => agent(app, `w_${i}`, i === 19 ? { state: "error" } : {}));
  const [card] = projectsOf(app, {}).cards;
  expect(card!.agents).toHaveLength(MOST_AGENTS);
  expect(card!.agents[0]!.w.id).toBe("w_19");
  expect(moreWords(card!.more)).toBe(`and ${20 - MOST_AGENTS} more agents: ${20 - MOST_AGENTS} at work`);
  expect(moreWords({ n: 1, needs: 1, working: 0 })).toBe("and 1 more agent: 1 needs you");
  expect(moreWords({ n: 2, needs: 0, working: 0 }, true)).toBe("2 agents");
});

test("room: the plans in use, the one that runs short first, and each host with its agents", () => {
  const app = demoState();
  const { plans, hosts } = roomOf(app);
  expect(plans.map((u) => u.provider)).toEqual(["openai", "anthropic", "openrouter"]);
  expect(hosts.map((h) => [h.host.id, h.agents])).toEqual([["local", app.workspaces.filter((w) => w.hostId === "local" && !w.archivedAt).length], ["h_build", 1]]);
});
