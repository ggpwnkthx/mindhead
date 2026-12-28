import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { browse, router } from "../../src/demo/catalog.ts";
import { demoState } from "../../src/demo/state.ts";
import type { CatalogModel } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

const app = demoState();
const calls: unknown[] = [];
standIn({ useApp: () => app, rpc: async (...args: unknown[]) => { calls.push(args); return args[0] === "models.endpoints" ? [{ name: "<Alpha>", tag: "a", price: [0.16, 0.8], context: 1000000 }, { name: "Beta", tag: "b" }] : [{ ...router, models, notice: "Key limited" }]; } });
const page = openPage();
const { catalogItems, CatalogView, matching, pickModel } = await import("../../src/web/catalog.tsx");
const { AllowedModels, toggled } = await import("../../src/web/allowed.tsx");
const { ModelPick, modelName } = await import("../../src/web/models.tsx");

const target = { ...browse[0]!, harness: "claude" };
const props = { projectId: "p_shop", target, picked: [], onClose() {}, onPick() {} };
const a: CatalogModel = { id: "openrouter/a/one", maker: "Alpha", name: "One", description: "Great for <code>", released: "2025-01", price: [2, 3], context: 128000 };
const b: CatalogModel = { id: "openrouter/b/two", maker: "Beta", name: "Two", released: "2026-01", price: [1, 5], textOnly: true };
const c: CatalogModel = { id: "openrouter/a/three", maker: "Alpha", name: "Three" };
const models = [c, a, b];

test("each service in browse adds one entry to the model menus", () => {
  const choices = app.models.p_shop!;
  let opened: unknown;
  const items = catalogItems("claude", choices.claude!.browse, (t) => { opened = t; });
  expect(items.map((i) => i.label)).toEqual(["All 84 models of OpenRouter"]);
  expect(opened).toBeUndefined();
  items[0]!.run();
  expect(opened).toEqual(target);
  expect(catalogItems("codex", choices.codex!.browse, () => {})).toEqual([]);
});

test("search across fields, maker and picked filters, unknown values last", () => {
  expect(matching(models, "CODE one alpha", "", "newest")).toEqual([a]);
  expect(matching(models, "", "Alpha", "newest")).toEqual([a, c]);
  expect(matching(models, "", "", "newest", new Set([c.id]))).toEqual([c]);
  expect(matching(models, "", "", "newest")).toEqual([b, a, c]);
  expect(matching(models, "", "", "input")).toEqual([b, a, c]);
  expect(matching(models, "", "", "output")).toEqual([a, b, c]);
  expect(matching(models, "", "", "context")[0]).toBe(a);
});

test("pass the exact id, show the display name and close only for a single pick", () => {
  let closed = 0;
  let picked: string[] = [];
  const p = { ...props, onClose() { closed++; }, onPick(id: string) { picked = toggled(picked, id); } };
  pickModel(p, a);
  expect(picked).toEqual([a.id]);
  expect(modelName(app, p.projectId, target.harness, a.id)).toBe("One");
  expect(closed).toBe(1);
  for (const m of [b, c, a]) pickModel({ ...p, multiple: true }, m);
  expect(picked).toEqual([b.id, c.id]);
  expect(closed).toBe(1);
});

test("loading, failure, empty catalog and a bounded list with quoted plain text", () => {
  const view = (models?: CatalogModel[] | null) => renderToStaticMarkup(<CatalogView {...props} picked={[a.id]} models={models} />);
  expect(view()).toContain("Loading models");
  expect(view(null)).toContain("load models");
  expect(view([])).toContain("No models in this catalog");
  const html = view(models);
  expect(html).toContain("<q>Great for &lt;code&gt;</q>");
  expect(html).toContain('aria-checked="true"');
  expect(html).toContain("No images");
  expect(html).toContain("Price unknown");
  expect(view(router.models).match(/role="option"/g)).toHaveLength(60);
});

test("open the catalog from the model menu and pick with the keyboard", async () => {
  let picked = "";
  const show = (harness: string) => page.show(() => <ModelPick projectId="p_shop" harnesses={[harness]} there value={{}} onChange={(_, id) => { picked = id; }} />);
  await show("codex");
  await page.click(page.button("Model: Default model"));
  expect(page.text()).not.toContain("All 84 models");
  await show("claude");
  await page.click(page.button("Model: Default model"));
  expect(calls).toEqual([]);
  await page.click(page.button("All 84 models of OpenRouter"));
  expect(calls).toEqual([["models.catalog", { projectId: "p_shop", harness: "claude" }]]);
  const box = page.get("input[role=combobox]");
  expect(page.document.activeElement === box).toBe(true);
  await page.type(box, "nothing");
  expect(page.text()).toContain("OpenRouter guarantees only Anthropic’s models");
  expect(page.text()).toContain("No models match");
  await page.type(box, "code one");
  await page.press("Enter");
  expect(picked).toBe(a.id);
  expect(page.all("dialog")).toHaveLength(0);
});

test("allowed models stay open across several picks", async () => {
  let value: Record<string, string[]> = {};
  await page.show(() => <AllowedModels projectId="p_shop" harnesses={["claude"]} value={value} onChange={(v) => { value = v; }} />);
  await page.click(page.button("Models for Claude Code: Any model"));
  await page.click(page.button("All 84 models of OpenRouter"));
  const [maker, order] = page.all("select");
  await page.type(maker!, "Alpha");
  expect(page.all(".catalog button")).toHaveLength(2);
  await page.type(maker!, "");
  await page.type(order!, "output");
  await page.click(page.all(".catalog button")[0]!);
  await page.redraw();
  await page.press("ArrowDown");
  await page.press("Enter");
  await page.redraw();
  expect(value.claude).toEqual([a.id, b.id]);
  expect(page.all(".catalog [aria-checked=true]")).toHaveLength(2);
  await page.click(page.button("Done"));
  expect(page.buttons("Models for Claude Code: Only One +1")).toHaveLength(1);
});

test("a provider order in the window keeps the order of the ticks", async () => {
  let picked = "";
  await page.show(() => <ModelPick projectId="p_shop" harnesses={["opencode"]} there value={{}} onChange={(_, id) => { picked = id; }} />);
  await page.click(page.button("Model: Default model"));
  await page.click(page.button("All 84 models of OpenRouter"));
  expect(page.text()).toContain("Key limited");
  await page.press("Enter", { shiftKey: true });
  expect(page.text()).toContain("$0.16 in, $0.80 out · 1M context");
  expect(page.text()).toContain("<Alpha>");
  const [first, second] = page.all(".endpoint input");
  await page.click(second!);
  await page.click(first!);
  await page.click(page.button("Use only these in order"));
  expect(picked).toBe(b.id + "~via~b~via~a");
  expect(modelName(app, "p_shop", "opencode", picked)).toBe("Two via «b» → «a»");
});

test("Claude Code explains provider order, goes back to the search and accepts a shortcut", async () => {
  let picked = "";
  await page.show(() => <CatalogView {...props} models={models} onPick={(id) => { picked = id; }} />);
  await page.press("Enter", { shiftKey: true });
  expect(page.text()).toContain("can’t send a provider order");
  expect(page.all(".endpoint input")).toHaveLength(0);
  await page.click(page.button("Back"));
  expect(page.document.activeElement === page.get("input[role=combobox]")).toBe(true);
  await page.press("Enter", { shiftKey: true });
  await page.click(page.button("Prefer speed"));
  expect(picked).toBe(b.id + ":nitro");
});
