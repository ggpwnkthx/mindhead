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

test("the menu for an orchestrator's agents marks what they start with, and offers what they are allowed", async () => {
  const project = app.projects.find((p) => p.id === "p_shop")!, before = [project.orchestrator, app.models.p_shop] as const;
  const items = () => page.all(".menu button").map((x) => [x.querySelector("b")!.textContent, x.getAttribute("aria-checked") === "true"]);
  const open = async (crew: object, allowed?: string[]) => {
    project.orchestrator = { ...before[0], allowedModels: allowed && { opencode: allowed } };
    app.models.p_shop = { ...before[1], opencode: { list: [{ id: "x/settled", name: "Settled", of: "X" }, { id: "x/listed", name: "Listed", of: "X" }], browse, usual: "x/settled", crew } };
    await page.show(() => <ModelPick key={JSON.stringify([crew, allowed])} crew projectId="p_shop" harnesses={["opencode"]} value={{ opencode: "x/settled" }} onChange={() => {}} />);
    await page.click(page.get("button"));
    return items();
  };
  try {
    expect(await open({ model: "x/typed", without: "x/typed" }, ["x/typed", "x/listed"])).toEqual([["typed", true], ["Listed", false]]);
    // The project's own choice stays in the menu, to go back to.
    expect((await open({ model: "x/settled", without: "x/project" })).slice(0, 3)).toEqual([["project", false], ["Settled", true], ["Listed", false]]);
    expect((await open({}))[0]).toEqual(["Default", true]);
  } finally {
    [project.orchestrator, app.models.p_shop] = [before[0], before[1]!];
  }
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

test("two ticks before the state is back both count, in the dialog and in the menu", async () => {
  let value: Record<string, string[]> = {};
  const sent: Record<string, string[]>[] = [];
  let ok = true;
  // The page isn't drawn again with what was sent.
  await page.show(() => <AllowedModels projectId="p_shop" harnesses={["claude"]} value={value} onChange={(v) => { sent.push(v); return Promise.resolve({ ok }); }} />);
  await page.click(page.button("Models for Claude Code: Any model"));
  await page.click(page.button("All 84 models of OpenRouter"));
  const [first, second, third] = page.all(".catalog button");
  await page.click(first!);
  await page.click(second!);
  expect(sent.at(-1)!.claude).toEqual([b.id, a.id]);
  // The first comes back while the second is still on its way.
  value = sent[0]!;
  await page.redraw();
  await page.click(third!);
  expect(sent.at(-1)!.claude).toEqual([b.id, a.id, c.id]);
  // One that didn't work isn't carried along.
  ok = false;
  await page.click(third!);
  ok = true;
  await page.click(first!);
  expect(sent.at(-1)!.claude).toEqual([a.id, c.id]);
  // A change from elsewhere goes before what was sent from here.
  value = { claude: [c.id] };
  await page.redraw();
  await page.click(second!);
  expect(sent.at(-1)!.claude).toEqual([c.id, a.id]);
});

test("two ticks in the menu itself", async () => {
  const sent: Record<string, string[]>[] = [];
  await page.show(() => <AllowedModels projectId="p_shop" harnesses={["claude"]} value={{}} onChange={(v) => { sent.push(v); }} />);
  await page.click(page.button("Models for Claude Code: Any model"));
  const rows = app.models.p_shop!.claude!.list;
  await page.click(page.button(rows[0]!.name));
  await page.click(page.button(rows[1]!.name));
  expect(sent.at(-1)!.claude).toEqual([rows[0]!.id, rows[1]!.id]);
});

test("Show more reaches every one of 500, with the keyboard where it was", async () => {
  const lots: CatalogModel[] = Array.from({ length: 500 }, (_, i) => ({ id: `openrouter/m/${i}`, maker: "M", name: `Model ${i}` }));
  let picked = "";
  await page.show(() => <CatalogView {...props} models={lots} onPick={(id) => { picked = id; }} />);
  const shown = () => page.all("[role=option]").length;
  const input = page.get("input[role=combobox]");
  expect(shown()).toBe(60);
  await page.click(page.button("Show more"));
  expect(shown()).toBe(120);
  expect(page.document.activeElement === input).toBe(true);
  const active = () => page.get("[aria-selected=true]");
  expect(active().textContent).toContain("Model 60");
  expect(input.getAttribute("aria-activedescendant")).toBe(active().id);
  expect(page.text()).toContain("120 shown, 380 more");
  while (page.buttons("Show more").length) await page.click(page.button("Show more"));
  expect(shown()).toBe(500);
  expect(active().textContent).toContain("Model 480");
  await page.press("ArrowUp");
  await page.press("Enter");
  expect(picked).toBe("openrouter/m/479");
  // Another search starts at the top again.
  await page.show(() => <CatalogView {...props} models={lots} />);
  await page.click(page.button("Show more"));
  await page.type(page.get("input[role=combobox]"), "model");
  expect(shown()).toBe(60);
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
  expect(page.text()).toContain("including session titles");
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
