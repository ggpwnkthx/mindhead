import { expect, mock, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Task, Workspace } from "../../src/shared/types.ts";
import * as inbox from "../../src/web/inbox.ts";
import { countsOf, holdupsOf, MOST_AGENTS, moreWords, planOf, projectsOf, roomOf } from "../../src/web/overview.ts";

const task = (name: string, state: Task["state"], after: string[] = [], extra: Partial<Task> = {}): Task => ({ id: `t_${name}`, projectId: "p_atlas", name, brief: name, harness: "claude", state, after, at: 1, ...extra });
const { inboxOf } = inbox;
/** The demo, with these as the only tasks. */
const planned = (...tasks: Task[]): AppState => ({ ...demoState(), tasks });
const held = (app: AppState) => holdupsOf(app, "p_atlas").map((h) => h.text);
const names = (app: AppState) => { const { cards, quiet } = projectsOf(app, {}); return [cards.map((c) => c.project.name), quiet.map((q) => q.project.name)]; };
const agent = (app: AppState, id: string, extra: Partial<Workspace>): Workspace => ({ ...app.workspaces.find((w) => w.id === "w_metrics")!, id, name: id, ...extra });

test("the counts are those of the Inbox and of the agents' table", () => {
  const app = demoState();
  const counts = countsOf(app, {});
  expect(counts[0]!.n).toBe(inboxOf(app, {}).needs.length);
  expect(counts.map((c) => [c.label, c.n])).toEqual([["need you", 7], ["at work", 7], ["finished", 4], ["idle", 3]]);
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
  expect(lines[2]).toMatch(/^1 task waits for OpenAI's limit until .*17:10$/);
  app.projects = app.projects.map((p) => ({ ...p, orchestrator: { paused: "person" as const } }));
  expect(held(app)).toEqual(["Paused, so nothing new starts"]);
});

test("a task without a wish waits for a host when none of the project's is online", () => {
  const app = planned(task("a", "waiting", [], { projectId: "p_shop" }));
  const shop = app.projects.find((p) => p.id === "p_shop")!;
  const on = (orchestrator: typeof shop.orchestrator) => { shop.orchestrator = orchestrator; return holdupsOf(app, "p_shop").map((h) => [h.text, h.href]); };
  const room = [["1 task waits for room", "#/p/p_shop/board"]];
  expect(on({ hosts: ["h_build"], atOnce: 4 })).toEqual([["1 task waits for build-server", "#/settings/hosts"]]);
  // One that is online will do, and without a choice it is the project's default.
  expect(on({ hosts: ["h_build", "local"] })).toEqual(room);
  expect(on(undefined)).toEqual(room);
  app.hosts.find((h) => h.id === "local")!.state = "offline";
  expect(on({ hosts: ["h_build", "local"] })).toEqual([["1 task waits for its hosts", "#/settings/hosts"]]);
});

test("what waits for different things stays apart, whatever they are called", () => {
  const app = planned(task("a", "waiting", [], { hostId: "h_build" }), task("b", "waiting"), task("c", "waiting", [], { hostId: "h_other" }));
  const build = app.hosts.find((h) => h.id === "h_build")!;
  build.name = "room";
  app.hosts.push({ ...build, id: "h_other" });
  const holdups = holdupsOf(app, "p_atlas");
  expect(holdups.map((h) => [h.text, h.href])).toEqual([["1 task waits for room", "#/settings/hosts"], ["1 task waits for room", "#/p/p_atlas/board"], ["1 task waits for room", "#/settings/hosts"]]);
  expect(new Set(holdups.map((h) => h.key)).size).toBe(3);
});

test("a long plan is worked out quickly", () => {
  const app = planned(...Array.from({ length: 400 }, (_, i) => task(String(i), i ? "waiting" : "running", i ? [String(i - 1)] : [])));
  const started = performance.now();
  expect(held(app)).toEqual(["399 tasks wait for 0"]);
  expect(performance.now() - started).toBeLessThan(100);
});

test("a plan that can't go on says so: a dropped task, a missing one, a loop", () => {
  expect(held(planned(task("gone", "dropped"), task("a", "waiting", ["gone"]), task("b", "waiting", ["nowhere"])))).toEqual(["1 task waits for gone (dropped)", "1 task waits for nowhere (missing)"]);
  expect(held(planned(task("a", "waiting", ["b"]), task("b", "waiting", ["a"])))).toEqual(["2 tasks wait in a dependency loop"]);
  // One behind a loop is stuck with it, unless something else is in the way of the loop as well.
  expect(held(planned(task("a", "waiting", ["b"]), task("b", "waiting", ["a"]), task("c", "waiting", ["b"])))).toEqual(["3 tasks wait in a dependency loop"]);
  expect(held(planned(task("x", "running"), task("a", "waiting", ["b", "x"]), task("b", "waiting", ["a"]), task("c", "waiting", ["b"])))).toEqual(["3 tasks wait for x"]);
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
  expect(shop.lead!).toMatchObject({ doing: "Asks to use the public skill example/agent-skills/accessibility", entry: { label: "Inbox" } });
  // The bar has the numbers already.
  const state = demoState();
  state.inbox = state.inbox.filter((i) => i.kind !== "skill");
  expect(projectsOf(state, {}).cards[0]!.lead!.doing).toBe("Build checkout end to end: cart, payments, receipts and tests.");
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
  expect(hosts.map((h) => [h.host.id, h.agents])).toEqual([["local", app.workspaces.filter((w) => w.hostId === "local" && !w.archivedAt).length], ["h_build", 1], ["h_test", 1]]);
});

test("who needs somebody and who is at work is what the agents' table says", () => {
  const app = demoState();
  app.tasks = [];
  app.workspaces = Array.from({ length: MOST_AGENTS + 2 }, (_, i) => agent(app, `w_${i}`, { state: "stopped" }));
  expect(names(app)[0]).toEqual([]);
  const real = { ...inbox };
  try {
    // As if the table had those that are stopped under another filter.
    for (const [group, more] of [["working", { n: 2, needs: 0, working: 2 }], ["needs", { n: 2, needs: 2, working: 0 }]] as const) {
      mock.module("../../src/web/inbox.ts", () => ({ ...real, filterOf: () => group }));
      const { cards } = projectsOf(app, {});
      expect(cards.map((c) => c.project.name)).toEqual(["atlas-api"]);
      expect(cards[0]!.agents).toHaveLength(MOST_AGENTS);
      expect(cards[0]!.more).toEqual(more);
    }
  } finally {
    mock.module("../../src/web/inbox.ts", () => real);
  }
});
