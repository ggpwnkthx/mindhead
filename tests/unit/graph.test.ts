import { describe, expect, test } from "bun:test";
import { act, createElement, useState } from "react";
import { demoState } from "../../src/demo/state.ts";
import { standIn } from "./fake-store.ts";
import { button, withView } from "./view-dom.ts";
import { CAUSES, kept } from "./waits.ts";
import type { AppState } from "../../src/shared/types.ts";
import { WAIT_LABEL, waitOf, whyWaiting } from "../../src/shared/waiting.ts";
import type { Bounds, Point } from "../../src/web/views/graph/canvas.ts";
import { card, drawing, type Line, MOST_ROWS, svgPath, wrap } from "../../src/web/views/graph/drawing.ts";
import { around, criticalChain, familiesOf, layoutPlan, type Plan, type PlanTask, relatives } from "../../src/web/views/graph/layout.ts";

const task = (name: string, ...after: string[]) => ({ name, id: name, after });
const diamond = [task("brief"), task("api", "brief"), task("ui", "brief"), task("test", "api", "ui", "brief"), task("release", "test"), task("notes")];

test("longest paths set the layers and every dependency points forward", () => {
  const plan = layoutPlan(diamond);
  const layerOf = new Map(plan.layers.flatMap((layer, index) => layer.map((id) => [id, index])));
  expect(plan.layers.map((layer) => [...layer].sort())).toEqual([["brief"], ["api", "ui"], ["test"], ["release"]]);
  expect(plan.alone).toEqual(["notes"]);
  for (const { from, to } of plan.edges) expect(layerOf.get(from)!).toBeLessThan(layerOf.get(to)!);
  expect(layoutPlan([...diamond].reverse())).toEqual(plan);
  expect(layoutPlan([]).layers).toEqual([]);
});

test("barycenter ordering uncrosses edges between adjacent layers", () => {
  const plan = layoutPlan([task("a"), task("b"), task("x", "b"), task("y", "a")]);
  expect(plan.layers).toEqual([["a", "b"], ["y", "x"]]);
});

test("cycles share a layer, and unknown or repeated dependency names create no extra edges", () => {
  const plan = layoutPlan([
    task("entry"), task("a", "entry", "b", "missing"), task("b", "a", "a"),
    task("next", "b"), task("self", "self"),
  ]);
  expect([...(plan.layers[1] ?? [])].sort()).toEqual(["a", "b"]);
  expect(plan.layers[2]).toEqual(["next"]);
  expect(plan.cyclic).toEqual(new Set(["a", "b", "self"]));
  expect(plan.missing).toEqual(new Map([["a", ["missing"]]]));
  expect(plan.edges.filter((edge) => edge.cycle)).toHaveLength(3);
  expect(relatives(plan, "a")).toEqual({ upstream: new Set(["b", "entry"]), downstream: new Set(["b", "next"]) });
  expect(relatives(plan, "self")).toEqual({ upstream: new Set(), downstream: new Set() });
  expect(criticalChain(plan, new Set(["a", "b", "next"]))).toEqual(["b", "next"]);
});

test("highlights reach both ways across a fork and a join", () => {
  const plan = layoutPlan(diamond);
  expect(relatives(plan, "api")).toEqual({ upstream: new Set(["brief"]), downstream: new Set(["test", "release"]) });
  expect(relatives(plan, "test")).toEqual({ upstream: new Set(["api", "ui", "brief"]), downstream: new Set(["release"]) });
  expect(relatives(plan, "notes")).toEqual({ upstream: new Set(), downstream: new Set() });
});

test("the critical chain follows the longest remaining path with deterministic ties", () => {
  const plan = layoutPlan(diamond);
  expect(criticalChain(plan, new Set(["ui", "test", "release", "notes"]))).toEqual(["ui", "test", "release"]);
  expect(criticalChain(plan, new Set(["brief", "api", "ui", "test", "notes"]))).toEqual(["brief", "api", "test"]);
  expect(criticalChain(plan, new Set())).toEqual([]);
});

test("200 densely connected tasks lay out quickly", () => {
  const ids = Array.from({ length: 200 }, (_, i) => String(i).padStart(3, "0"));
  const tasks = ids.map((id, i) => task(id, ...ids.slice(0, i)));
  const start = performance.now();
  const plan = layoutPlan(tasks);
  expect(performance.now() - start).toBeLessThan(1000);
  expect(plan.layers.flat()).toEqual(ids);
  expect(plan.edges).toHaveLength(19_900);
});

const came = (name: string, because: string[], ...after: string[]): PlanTask => ({ ...task(name, ...after), because });
const layerOf = (plan: Plan, id: string) => plan.layers.findIndex((layer) => layer.includes(id));

describe("what a task came from", () => {
  test("stands on its left, with a line of its own kind, and an unknown name is left out", () => {
    const plan = layoutPlan([task("api"), task("cart", "api"), came("fix", ["cart", "gone"]), came("only-gone", ["gone"])]);
    expect(plan.layers).toEqual([["api"], ["cart"], ["fix"]]);
    expect(plan.edges).toEqual([{ from: "api", to: "cart", kind: "after", cycle: false }, { from: "cart", to: "fix", kind: "because", cycle: false }]);
    expect(plan.origins.get("fix")).toEqual(["cart"]);
    expect(plan.offspring.get("cart")).toEqual(["fix"]);
    expect([plan.upstream.get("fix"), plan.downstream.get("cart")]).toEqual([[], []]);
    expect(plan.missing.size).toBe(0);
    expect(plan.alone).toEqual(["only-gone"]);
  });

  test("a pair that has both kinds has only the line of waiting", () => {
    const plan = layoutPlan([task("a"), came("b", ["a", "a"], "a")]);
    expect(plan.edges).toEqual([{ from: "a", to: "b", kind: "after", cycle: false }]);
    expect(plan.origins.get("b")).toEqual(["a"]);
  });

  test("a loop that an origin closes is no dependency loop, and waiting alone places its tasks", () => {
    const plan = layoutPlan([came("a", ["c"]), task("b", "a"), task("c", "b"), came("x", ["y"]), came("y", ["x"]), came("self", ["self"])]);
    expect(plan.cyclic.size).toBe(0);
    expect(["a", "b", "c"].map((id) => layerOf(plan, id))).toEqual([0, 1, 2]);
    expect(plan.edges.filter((edge) => edge.cycle).map(({ from, to, kind }) => [from, to, kind])).toEqual([["c", "a", "because"], ["x", "y", "because"], ["y", "x", "because"]]);
    expect(plan.alone).toEqual(["self"]);
    expect(relatives(plan, "a")).toEqual({ upstream: new Set(["b", "c"]), downstream: new Set(["b", "c"]) });
    expect(criticalChain(plan, new Set(["a", "b", "c"]))).toEqual(["a", "b", "c"]);
    checkDrawing(plan);
  });

  test("never lengthens, joins or breaks the critical chain", () => {
    const waiting = [task("a"), task("b", "a"), task("c"), task("d", "c"), task("e", "d"), task("f")];
    const all = new Set(waiting.map(({ id }) => id));
    const chain = criticalChain(layoutPlan(waiting), all);
    expect(chain).toEqual(["c", "d", "e"]);
    for (const [name, because] of [["f", ["e"]], ["c", ["b"]], ["c", ["e"]], ["d", ["a", "f"]], ["a", ["e"]]] as const) {
      const plan = layoutPlan(waiting.map((t) => t.name === name ? { ...t, because } : t));
      expect(criticalChain(plan, all)).toEqual(chain);
    }
    expect(criticalChain(layoutPlan([task("a"), came("b", ["a"]), came("c", ["b"])]), new Set(["a", "b", "c"]))).toEqual(["a"]);
  });

  test("is highlighted with what waits, and shown with it when only one task is", () => {
    const plan = layoutPlan([task("api"), task("cart", "api"), came("fix", ["cart"]), task("ship", "fix"), task("other", "api"), task("notes")]);
    expect(relatives(plan, "cart")).toEqual({ upstream: new Set(["api"]), downstream: new Set(["fix", "ship"]) });
    expect(relatives(plan, "fix")).toEqual({ upstream: new Set(["cart", "api"]), downstream: new Set(["ship"]) });
    expect(around(plan, "fix")).toEqual(new Set(["fix", "cart", "api", "ship"]));
    expect(around(plan, "notes")).toEqual(new Set(["notes"]));
    expect([...checkDrawing(plan, around(plan, "fix")).positions.keys()].sort()).toEqual(["api", "cart", "fix", "ship"]);
  });
});

/** Points along a line, close enough together that none gets past a card. */
function along({ path, curve }: Line): Point[] {
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);
  const straight = (curve ? path.slice(0, -3) : path);
  const out = straight.slice(1).flatMap((to, i) => steps.map((t) => ({ x: straight[i]!.x + (to.x - straight[i]!.x) * t, y: straight[i]!.y + (to.y - straight[i]!.y) * t })));
  if (!curve) return out;
  const [a, b, c, d] = path.slice(-4) as [Point, Point, Point, Point];
  const at = (t: number, k: "x" | "y") => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t ** 2 * c[k] + t ** 3 * d[k];
  return [...out, ...steps.map((t) => ({ x: at(t, "x"), y: at(t, "y") }))];
}

/** What holds for every plan: a place for each card, none over another, no line behind one, and no more rows than the limit. */
function checkDrawing(plan: Plan, visible = new Set([...plan.layers.flat(), ...plan.alone])) {
  const drawn = drawing(plan, visible);
  expect(new Set(drawn.positions.keys())).toEqual(visible);
  const cards = [...drawn.positions.values()];
  const over = (a: Bounds, b: Bounds) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(cards.flatMap((a, i) => cards.slice(i + 1).filter((b) => over(a, b)))).toEqual([]);
  expect(cards.filter((c) => c.x < 0 || c.y < 0 || c.x + c.width > drawn.width || c.y + c.height > drawn.height)).toEqual([]);
  const behind = drawn.lines.filter((line) => along(line).some((p) => p.x < 0 || p.y < 0 || p.x > drawn.width || p.y > drawn.height
    || cards.some((c) => p.x > c.x && p.x < c.x + c.width && p.y > c.y && p.y < c.y + c.height)));
  expect(behind.map(({ edge }) => edge)).toEqual([]);
  expect(drawn.lines).toHaveLength(plan.edges.filter(({ from, to }) => visible.has(from) && visible.has(to)).length);
  const rows = (ids: string[]) => new Set(ids.filter((id) => visible.has(id)).map((id) => drawn.positions.get(id)!.y)).size;
  expect(rows(plan.layers.flat())).toBeLessThanOrEqual(MOST_ROWS);
  expect(rows(plan.alone)).toBeLessThanOrEqual(MOST_ROWS);
  return drawn;
}

describe("the drawing", () => {
  const many = [
    ...Array.from({ length: 22 }, (_, i) => task(`base-${i}`)),
    ...Array.from({ length: 18 }, (_, i) => task(`fix-${i}`)),
    ...Array.from({ length: 6 }, (_, i) => task(`join-${i}`, `base-${i}`, `base-${i + 6}`, `base-${i + 12}`)),
    ...Array.from({ length: 4 }, (_, i) => came(`later-${i}`, [`base-${i + 18}`])),
    came("ship", ["base-0"], "join-0", "join-3"),
  ];

  test("40 tasks that wait for nothing wrap into columns, and those on their own into a grid below", () => {
    const plan = layoutPlan(many);
    const { positions, heading, width, height } = checkDrawing(plan);
    expect(plan.layers[0]).toHaveLength(22);
    expect(plan.alone).toEqual(Array.from({ length: 18 }, (_, i) => `fix-${i}`));
    const columnsOf = (ids: string[]) => Map.groupBy(ids, (id) => positions.get(id)!.x);
    expect(columnsOf(plan.layers[0]!).size).toBe(3);
    // What comes after starts to the right of all of them.
    const right = (ids: string[]) => Math.max(...ids.map((id) => positions.get(id)!.x));
    expect(Math.min(...plan.layers[1]!.map((id) => positions.get(id)!.x))).toBeGreaterThan(right(plan.layers[0]!));
    // The grid is apart from the chains, under a heading with its number.
    const bottom = Math.max(...plan.layers.flat().map((id) => positions.get(id)!.y + card.height));
    expect(heading).toMatchObject({ count: 18 });
    expect(heading!.y).toBeGreaterThan(bottom);
    for (const id of plan.alone) expect(positions.get(id)!.y).toBeGreaterThan(heading!.y);
    // Before, one column of 40 was 4700 high and 200 wide.
    expect(height).toBeLessThan(1500);
    expect(width / height).toBeGreaterThan(1);
  });

  test("tasks with the same followers stand next to each other, also where a column wraps", () => {
    const followers = ["x", "y", "z", "w"];
    // IDs that mix the families as much as they can.
    const plan = layoutPlan([...Array.from({ length: 20 }, (_, i) => task(`t${String(i).padStart(2, "0")}`)),
      ...followers.map((name, f) => task(name, ...Array.from({ length: 5 }, (_, i) => `t${String(i * 4 + f).padStart(2, "0")}`)))]);
    const family = familiesOf(plan.edges);
    const { positions } = checkDrawing(plan);
    expect(new Set(plan.layers[0]!.map((id) => positions.get(id)!.x)).size).toBe(3);
    const runs = plan.layers[0]!.filter((id, i, all) => !i || family(id) !== family(all[i - 1]!));
    expect(runs).toHaveLength(followers.length);
  });

  test("a column is cut into as few as the limit allows, between two families where it can be", () => {
    const layer = (sizes: Record<string, number>) => Object.entries(sizes).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => `${name}${i}`));
    const cut = (sizes: Record<string, number>) => wrap(layer(sizes), (id) => id[0]!).map((column) => column.length);
    expect(cut({ a: 8 })).toEqual([8]);
    expect(cut({ a: 9 })).toEqual([5, 4]);
    expect(cut({ a: 3, b: 6 })).toEqual([3, 6]);
    expect(cut({ a: 3, b: 5, c: 4 })).toEqual([8, 4]);
    expect(cut({ a: 20 })).toEqual([7, 7, 6]);
    expect(cut({})).toEqual([]);
  });

  test("holds for plans of any kind: no line behind a card, no card over another, no column over the limit", () => {
    let seed = 7;
    const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let round = 0; round < 40; round++) {
      const n = 1 + random(60);
      const pick = (most: number) => Array.from({ length: random(3) }, () => `n${random(most)}`);
      // Every fourth one has loops.
      const tasks = Array.from({ length: n }, (_, i) => { const before = round % 4 ? i : n; return random(3) && before ? came(`n${i}`, pick(before), ...pick(before)) : task(`n${i}`); });
      const plan = layoutPlan(tasks);
      checkDrawing(plan);
      checkDrawing(plan, new Set(tasks.filter(() => random(2)).map(({ id }) => id)));
    }
  });

  test("lines of two tasks never lie on each other in the gaps", () => {
    const { lines } = checkDrawing(layoutPlan(many));
    const pieces = lines.filter(({ curve }) => !curve).flatMap(({ edge, path }) => path.slice(1).map((to, i) => ({ edge, from: path[i]!, to })));
    const level = pieces.filter(({ from, to }) => from.y === to.y && Math.abs(from.x - to.x) > card.width);
    expect(level.length).toBeGreaterThan(5);
    for (const a of level) for (const b of level) {
      if (a.edge.from === b.edge.from || a.from.y !== b.from.y) continue;
      expect(Math.max(a.from.x, b.from.x)).toBeGreaterThanOrEqual(Math.min(a.to.x, b.to.x));
    }
  });

  test("a path starts and ends at its cards, and nothing in it is broken", () => {
    const { lines } = checkDrawing(layoutPlan([...many, task("a", "b"), task("b", "a"), task("self", "self")]));
    for (const line of lines) {
      expect(svgPath(line)).toMatch(/^M[-\d.]+,[-\d.]+ /);
      expect(svgPath(line)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe("the graph view", () => {
  test("says what a task came from and led to, and shows only one with its relatives until that is left", async () => {
    const state = demoState();
    standIn({ useApp: () => state, useStore: () => ({ state }), useStored: <T,>(_key: string, fallback: T) => useState(fallback) });
    const { Graph } = await import("../../src/web/views/graph.tsx");
    await withView(createElement(Graph, { projectId: "p_shop" }), async (host) => {
      const click = async (label: string, scope: ParentNode = host) => act(async () => { button(scope, label).click(); });
      const node = (name: string) => [...host.querySelectorAll<HTMLButtonElement>(".graph-node")].find((n) => n.querySelector("strong")?.textContent === name)!;
      const open = async (name: string) => { await act(async () => { node(name).click(); }); return host.querySelector("dialog[open]")!; };
      const shown = () => [...host.querySelectorAll(".graph-node strong")].map((n) => n.textContent).sort();
      const origin = "Came from cart-service: totals were rounded twice";

      expect(host.querySelector(".graph-alone")?.textContent).toBe("3 tasks on their own");
      expect(host.querySelectorAll('.graph-edge[data-kind="because"]')).toHaveLength(1);
      expect(host.querySelector('.graph-edge[data-kind="because"]')!.hasAttribute("data-tone")).toBe(false);
      expect(host.querySelector(".graph-legend")?.textContent).toContain("Came from");
      expect(node("fix-cart-rounding").dataset.tip).toBe(`fix-cart-rounding · Waits for room · ${origin}`);
      await click("Fold tasks without dependencies");
      expect(shown()).toContain("fix-cart-rounding");
      expect(shown()).not.toContain("invoices");

      let dialog = await open("cart-service");
      expect(dialog.querySelector("dl")?.textContent).toContain("Led tofix-cart-rounding");
      await click("Close", dialog);
      dialog = await open("fix-cart-rounding");
      expect(dialog.querySelector("dl")?.textContent).toContain(`Origin${origin}`);
      await click("Show only this", dialog);
      // Also those that are folded away otherwise.
      const family = ["api-contract", "cart-service", "db-schema", "fix-cart-rounding"];
      expect(shown()).toEqual(family);
      expect(host.querySelector(".graph-total")?.textContent).toBe("Only fix-cart-rounding and what it is tied to · 4 of 16 tasks");
      expect(host.ownerDocument.activeElement?.textContent).toBe("Show all tasks");
      expect([...(await open("fix-cart-rounding")).querySelectorAll("button")].map((b) => b.textContent)).not.toContain("Show only this");
      await click("Close", host.querySelector("dialog[open]")!);

      await click("Show outline");
      const rows = [...host.querySelectorAll(".graph-outline .list-row")];
      expect(rows.map((row) => row.querySelector("b")?.textContent).sort()).toEqual(family);
      expect(rows.find((row) => row.textContent.includes("fix-cart-rounding"))!.textContent).toContain(origin);
      // The chain is named whole, as with folds: with only part of it shown, a gap would read as a shorter chain.
      expect(host.querySelector(".graph-outline .hint, .graph-outline p")?.textContent).toMatch(/^Critical chain · .*e2e-tests.*load-test/);
      await click("Show all tasks");
      expect(shown()).not.toContain("invoices");
      expect(shown()).toContain("load-test");
      await click("Fold tasks without dependencies");
      const alone = [...(await open("invoices")).querySelectorAll("button")].map((b) => b.textContent);
      expect(alone).not.toContain("Show only this");
    });
  });

  test("shows the plan and the way on without an orchestrator", async () => {
    const state = demoState();
    const task = state.tasks.find((t) => t.name === "e2e-tests")!;
    const lead = state.workspaces.find((w) => w.id === "w_lead")!;
    const calls: { method: string; params: unknown }[] = [];
    let went = "";
    standIn({
      useApp: () => state,
      useStore: () => ({ state }),
      go: (path: string) => { went = path; },
      rpc: async (method: string, params: unknown) => { calls.push({ method, params }); return { id: lead.id }; },
    });
    const { Graph } = await import("../../src/web/views/graph.tsx");
    const view = createElement(Graph, { projectId: "p_shop" });
    state.workspaces = state.workspaces.filter((w) => w !== lead);

    await withView(view, async (host) => {
      expect(host.querySelector(".banner")?.textContent).toContain("This plan has no orchestrator. Nothing starts until one takes it over.");
      const node = [...host.querySelectorAll<HTMLButtonElement>(".graph-node")].find((n) => n.querySelector("strong")?.textContent === task.name)!;
      await act(() => { node.click(); });
      const dialog = host.querySelector("dialog[open]")!;
      expect(dialog.querySelector("pre")?.textContent).toBe(task.brief);
      expect(dialog.textContent).toContain("Drop task");
      await act(() => { button(dialog, "Close").click(); });
      await act(() => { button(host, "Start an orchestrator").click(); });
      expect(calls).toEqual([{ method: "orchestrator.begin", params: { projectId: "p_shop" } }]);
      expect(went).toBe("/w/w_lead");
    });

    state.workspaces.push({ ...lead, archivedAt: 1 });
    await withView(view, async (host) => {
      expect(host.querySelectorAll(".graph-node")).toHaveLength(state.tasks.filter((t) => t.projectId === "p_shop").length);
      await act(() => { button(host, "Bring back the orchestrator").click(); });
      expect(calls.at(-1)).toEqual({ method: "workspace.archive", params: { id: lead.id, archived: false } });
    });

    state.tasks = [];
    await withView(view, async (host) => {
      expect(host.querySelector(".empty")?.textContent).toContain("The graph shows the tasks the orchestrator plans and what each task waits for.");
      expect(button(host, "Bring back the orchestrator")).toBeDefined();
    });
    state.workspaces = state.workspaces.filter((w) => w.id !== lead.id);
    await withView(view, async (host) => {
      expect(host.querySelector(".empty")?.textContent).toContain("No tasks planned");
      expect(button(host, "Start an orchestrator")).toBeDefined();
      expect(host.querySelector(".graph-node")).toBeNull();
    });
  });

  test("remembers folding and the outline per project when returning and reloading", async () => {
    const state = demoState();
    const first = "p_shop";
    const second = "p_atlas";
    state.tasks.push({ ...state.tasks[0]!, id: "atlas-task", projectId: second, after: [] });
    standIn({
      useApp: () => state,
      useStore: () => ({ state }),
      useNarrow: () => true,
      useStored: <T,>(key: string, fallback: T) => {
        const storage = window.localStorage;
        const [value, setValue] = useState<T>(() => JSON.parse(storage.getItem(key) ?? "null") ?? fallback);
        return [value, (next: T) => { setValue(next); storage.setItem(key, JSON.stringify(next)); }];
      },
    });
    const { Graph } = await import("../../src/web/views/graph.tsx");
    function Tabs() {
      const [projectId, setProject] = useState<string>();
      return createElement("div", {}, ...[first, second, undefined].map((id) =>
        createElement("button", { key: id ?? "Board", onClick: () => setProject(id) }, id ?? "Board")),
      projectId && createElement(Graph, { projectId }));
    }
    const click = (host: HTMLElement, label: string) => act(() => { button(host, label).click(); });
    const folded = (host: HTMLElement) => [...host.querySelectorAll(".graph-filters button")].map((b) => b.getAttribute("aria-pressed"));
    const transform = (host: HTMLElement) => host.querySelector<HTMLElement>(".graph-drawing")!.style.transform;
    let saved = "";

    await withView(createElement(Tabs), async (host, win) => {
      await click(host, first);
      expect(host.querySelector(".graph-outline")).toBeTruthy();
      await click(host, "Show graph");
      await click(host, "Fold tasks without dependencies");
      await click(host, "Fold finished");
      await click(host, "Zoom in");
      const zoomed = transform(host);
      await click(host, "Fold finished");
      expect(transform(host)).not.toBe(zoomed);
      await click(host, "Fold finished");
      const initial = transform(host);
      await click(host, "Zoom in");
      await act(() => { host.querySelector(".graph-canvas")!.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
      const moved = transform(host);
      expect(moved).not.toBe(initial);
      await click(host, "Board");
      expect(host.querySelector(".graph")).toBeNull();
      await click(host, first);
      expect(folded(host)).toEqual(["true", "true"]);
      expect(host.querySelector(".graph-outline")).toBeNull();
      expect(transform(host)).toBe(moved);
      await click(host, "Fit to view");
      expect(transform(host)).not.toBe(moved);
      await click(host, second);
      expect(folded(host)).toEqual(["false", "false"]);
      expect(host.querySelector(".graph-outline")).toBeTruthy();
      saved = win.localStorage.getItem(`graph.${first}`)!;
    });

    await withView(createElement(Tabs), async (host, win) => {
      win.localStorage.setItem(`graph.${first}`, saved);
      await click(host, first);
      expect(folded(host)).toEqual(["true", "true"]);
      expect(host.querySelector(".graph-outline")).toBeNull();
      expect(host.querySelector(".graph-diagram")?.hasAttribute("hidden")).toBe(false);
    });
  });

  test("folds the plan, shows the outline, and asks before dropping a task", async () => {
    const state = demoState();
    const task = state.tasks.find((t) => t.name === "e2e-tests")!;
    const calls: { method: string; params: unknown }[] = [];
    standIn({
      useApp: () => state,
      useStore: () => ({ state }),
      useStored: <T,>(_key: string, fallback: T) => useState(fallback),
      rpc: async (method: string, params: unknown) => { calls.push({ method, params }); },
    });
    const { Graph } = await import("../../src/web/views/graph.tsx");
    await withView(createElement(Graph, { projectId: "p_shop" }), async (host) => {
      const click = async (label: string, scope: ParentNode = host) => act(async () => { button(scope, label).click(); });
      const nodes = () => [...host.querySelectorAll(".graph-node-title strong")].map((node) => node.textContent);
      const all = nodes();
      expect(all).toContain("api-contract");
      expect(all).toContain("cart-service");
      expect(all).toContain(task.name);
      await click("Fold tasks without dependencies");
      expect(nodes()).not.toContain("api-contract");
      expect(nodes()).toContain("cart-service");
      await click("Fold tasks without dependencies");
      expect(nodes()).toEqual(all);
      await click("Fold finished");
      expect(nodes()).not.toContain("cart-service");
      expect(nodes()).toContain(task.name);
      await click("Fold finished");
      expect(nodes()).toEqual(all);

      await click("Show outline");
      expect(host.querySelector(".graph-diagram")?.hasAttribute("hidden")).toBe(true);
      const outline = host.querySelector(".graph-outline")!;
      expect(outline.querySelector("h2")?.textContent).toBe("Task outline");
      const row = [...outline.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.querySelector("b")?.textContent === task.name)!;
      expect(row.textContent).toContain("After checkout-ui and payments");
      await act(() => { row.click(); });
      const dialog = host.querySelector("dialog[open]")!;
      expect(dialog.getAttribute("aria-label")).toBe(task.name);
      expect(dialog.textContent).toContain(task.brief);

      await click("Drop task", dialog);
      expect(dialog.textContent).toContain("Drop this task?");
      expect(calls).toEqual([]);
      await click("Cancel", dialog);
      expect(dialog.querySelector("pre")?.textContent).toBe(task.brief);
      expect(calls).toEqual([]);

      await click("Drop task", dialog);
      await click("Drop task", dialog);
      expect(calls).toEqual([{ method: "task.drop", params: { id: task.id } }]);
      expect(host.querySelector("dialog[open]")).toBeNull();
    });
  });
});

describe("a planned task in the graph", () => {
  const view = async (state: AppState, check: (host: HTMLElement, node: (name: string) => HTMLButtonElement) => Promise<void>) => {
    standIn({ useApp: () => state, useStore: () => ({ state }) });
    const { Graph } = await import("../../src/web/views/graph.tsx");
    await withView(createElement(Graph, { projectId: "p_shop" }), (host) => check(host, (name) => [...host.querySelectorAll<HTMLButtonElement>(".graph-node")].find((n) => n.querySelector("strong")?.textContent === name)!));
  };
  const status = (inView: Element, of: string) => inView.querySelector(of)!.textContent;

  for (const cause of CAUSES) test(`has the badge, the reason and the mark for ${cause.on}, on its card and in its dialog`, async () => {
    const { app } = kept(cause);
    await view(app, async (host, node) => {
      const card = node("translations");
      expect(status(card, ".graph-node-status")).toBe(cause.label);
      expect(status(card, ".graph-node-note")).toMatch(cause.why);
      expect(card.dataset.tone).toBe(cause.tone);
      expect(!!card.querySelector(".graph-mark")).toBe(cause.on !== "tasks" && cause.on !== "room");
      await act(async () => { card.click(); });
      const dialog = host.querySelector("dialog[open]")!;
      expect(status(dialog, ".graph-detail-status")).toBe(cause.label);
      expect([...dialog.querySelectorAll("p")].some((p) => cause.why.test(p.textContent.replace(/\.$/, "")))).toBe(true);
    });
  });

  test("one that waits for an approval leads to its Inbox entry from the dialog, and no other does", async () => {
    await view(demoState(), async (host, node) => {
      for (const [name, href] of [["a11y-check", "#/inbox/i_skill"], ["translations", undefined]] as const) {
        await act(async () => { node(name).click(); });
        const dialog = host.querySelector("dialog[open]")!;
        const link = dialog.querySelector('a[href^="#/inbox"]');
        expect([link?.getAttribute("href"), link?.textContent]).toEqual(href ? [href, "Approve …"] : [undefined, undefined]);
        await act(async () => { button(dialog, "Close").click(); });
      }
    });
  });

  test("the demo's read as on the board, and all that can't start are counted", async () => {
    const app = demoState();
    await view(app, async (host, node) => {
      for (const name of ["load-test", "admin-orders", "a11y-check", "translations"]) {
        const task = app.tasks.find((t) => t.name === name)!;
        expect(status(node(name), ".graph-node-status")).toBe(WAIT_LABEL[waitOf(task, app).on]);
        expect(status(node(name), ".graph-node-note")).toBe(whyWaiting(task, app));
      }
      expect(status(host, ".graph-total")).toBe("16 tasks · 6 blocked");
      // One that only waits for room isn't held up by anything.
      expect(node("api-contract").querySelector(".graph-mark")).toBeNull();
    });
    const { app: free } = kept(CAUSES.find((c) => c.on === "room")!);
    await view(free, async (host) => expect(status(host, ".graph-total")).toBe("16 tasks · 5 blocked"));
  });
});
