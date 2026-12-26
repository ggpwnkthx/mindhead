import { expect, test } from "bun:test";
import { criticalChain, layoutPlan, relatives } from "../../src/web/views/graph/layout.ts";

const task = (name: string, ...after: string[]) => ({ name, id: name, after });
const diamond = [task("brief"), task("api", "brief"), task("ui", "brief"), task("test", "api", "ui", "brief"), task("release", "test"), task("notes")];

test("longest paths set the layers and every dependency points forward", () => {
  const plan = layoutPlan(diamond);
  const layerOf = new Map(plan.layers.flatMap((layer, index) => layer.map((id) => [id, index])));
  expect(plan.layers.map((layer) => [...layer].sort())).toEqual([["brief", "notes"], ["api", "ui"], ["test"], ["release"]]);
  for (const { from, to } of plan.edges) expect(layerOf.get(from)!).toBeLessThan(layerOf.get(to)!);
  expect(layoutPlan([...diamond].reverse())).toEqual(plan);
  expect(layoutPlan([task("alone")]).layers).toEqual([["alone"]]);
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
