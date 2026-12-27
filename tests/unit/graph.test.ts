import { describe, expect, test } from "bun:test";
import { act, createElement, useState } from "react";
import { demoState } from "../../src/demo/state.ts";
import { standIn } from "./fake-store.ts";
import { button, withView } from "./view-dom.ts";
import { CAUSES, kept } from "./waits.ts";
import type { AppState } from "../../src/shared/types.ts";
import { WAIT_LABEL, waitOf, whyWaiting } from "../../src/shared/waiting.ts";
import { criticalChain, layoutPlan, relatives } from "../../src/web/views/graph/layout.ts";

const task = (name: string, ...after: string[]) => ({ name, id: name, after });
const diamond = [task("brief"), task("api", "brief"), task("ui", "brief"), task("test", "api", "ui", "brief"), task("release", "test"), task("notes")];

test("longest paths set the layers and every dependency points forward", () => {
  const plan = layoutPlan(diamond);
  const layerOf = new Map(plan.layers.flatMap((layer, index) => layer.map((id) => [id, index])));
  expect(plan.layers.map((layer) => [...layer].sort())).toEqual([["brief", "notes"], ["api", "ui"], ["test"], ["release"]]);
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

describe("the graph view", () => {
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
      expect(status(host, ".graph-total")).toBe("15 tasks · 6 blocked");
      // One that only waits for room isn't held up by anything.
      expect(node("api-contract").querySelector(".graph-mark")).toBeNull();
    });
    const { app: free } = kept(CAUSES.find((c) => c.on === "room")!);
    await view(free, async (host) => expect(status(host, ".graph-total")).toBe("15 tasks · 5 blocked"));
  });
});
