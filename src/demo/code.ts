/** The demo's repositories: what is in each project, and what each workspace has made of it. */

import type { Change } from "./diff.ts";

const file = (...lines: string[]) => `${lines.join("\n")}\n`;

// ── storefront ───────────────────────────────────────────────────────────

const app = file(
  'import { Cart } from "./cart/cart.ts";',
  'import { header } from "./ui/header.ts";',
  "",
  "export function render(root: HTMLElement, cart: Cart) {",
  "  root.replaceChildren(header(cart.count));",
  "}",
);
const header = file(
  "export function header(count: number): HTMLElement {",
  '  const el = document.createElement("header");',
  '  el.textContent = `Storefront · ${count} in your cart`;',
  "  return el;",
  "}",
);
const cart = file(
  "export interface Line { sku: string; quantity: number; price: number }",
  "",
  "export class Cart {",
  "  private lines: Line[] = [];",
  "",
  "  get count(): number {",
  "    return this.lines.reduce((n, l) => n + l.quantity, 0);",
  "  }",
  "",
  "  add(line: Line): void {",
  "    this.lines.push(line);",
  "  }",
  "}",
);
const products = file(
  "export interface Product { sku: string; name: string; price: number; tags: string[] }",
  "",
  "export const products: Product[] = [",
  '  { sku: "MUG-01", name: "Enamel mug", price: 1400, tags: ["kitchen"] },',
  '  { sku: "BAG-02", name: "Canvas bag", price: 2200, tags: ["travel"] },',
  '  { sku: "CAP-03", name: "Wool cap", price: 1800, tags: ["wear", "winter"] },',
  "];",
);
const css = file(
  ":root {",
  "  --bg: #ffffff;",
  "  --text: #1a1f24;",
  "}",
  "body {",
  "  background: var(--bg);",
  "  color: var(--text);",
  "}",
);
const readme = file("# storefront", "", "The web shop.", "", "```sh", "bun install", "bun run dev", "```");
const pkg = file("{", '  "name": "storefront",', '  "scripts": { "dev": "vite", "test": "bun test" }', "}");

const cartAfter = cart.replace(
  "  add(line: Line): void {\n    this.lines.push(line);\n  }",
  "  add(line: Line): void {\n    const there = this.lines.find((l) => l.sku === line.sku);\n    if (there) there.quantity += line.quantity;\n    else this.lines.push({ ...line });\n  }\n\n  remove(sku: string): void {\n    this.lines = this.lines.filter((l) => l.sku !== sku);\n  }\n\n  get total(): number {\n    return this.lines.reduce((n, l) => n + l.quantity * l.price, 0);\n  }",
);

const checkoutForm = file(
  'import type { Cart } from "../cart/cart.ts";',
  "",
  "export function checkoutForm(cart: Cart): HTMLFormElement {",
  '  const form = document.createElement("form");',
  "  form.innerHTML = `",
  '    <label>Email <input name="email" type="email" required></label>',
  '    <label>Address <input name="address" required></label>',
  "    <button>Pay ${(cart.total / 100).toFixed(2)}</button>",
  "  `;",
  "  return form;",
  "}",
);

const payments = file(
  "export async function createIntent(amount: number, key: string) {",
  '  const res = await fetch("https://api.stripe.com/v1/payment_intents", {',
  '    method: "POST",',
  "    headers: { Authorization: `Bearer ${key}` },",
  '    body: new URLSearchParams({ amount: String(amount), currency: "eur" }),',
  "  });",
  "  return res.json();",
  "}",
);

const searchClaude = file(
  'import { type Product, products } from "./products.ts";',
  "",
  "/** Every word of the query has to be in the name or a tag. */",
  "export function search(query: string, list: Product[] = products): Product[] {",
  "  const words = query.toLowerCase().split(/\\s+/).filter(Boolean);",
  "  return list.filter((p) => {",
  '    const text = [p.name, ...p.tags].join(" ").toLowerCase();',
  "    return words.every((w) => text.includes(w));",
  "  });",
  "}",
);
const searchCodex = file(
  'import { type Product, products } from "./products.ts";',
  "",
  "function score(product: Product, query: string): number {",
  "  const name = product.name.toLowerCase();",
  "  if (name.startsWith(query)) return 3;",
  "  if (name.includes(query)) return 2;",
  "  return product.tags.includes(query) ? 1 : 0;",
  "}",
  "",
  "export function search(query: string): Product[] {",
  "  const q = query.trim().toLowerCase();",
  "  if (!q) return products;",
  "  return products",
  "    .map((p) => [score(p, q), p] as const)",
  "    .filter(([s]) => s > 0)",
  "    .sort(([a], [b]) => b - a)",
  "    .map(([, p]) => p);",
  "}",
);
const searchOpencode = file(
  'import { products } from "./products.ts";',
  "",
  "export const search = (query: string) =>",
  "  products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));",
);
const searchTest = file(
  'import { expect, test } from "bun:test";',
  'import { search } from "./search.ts";',
  "",
  'test("finds by a word of the name", () => {',
  '  expect(search("mug").map((p) => p.sku)).toEqual(["MUG-01"]);',
  "});",
);

// Two of the searches edit the same file, one line apart, and one of them a file that the others leave alone.
const productsClaude = products.replace('tags: ["kitchen"]', 'tags: ["kitchen", "cup"]');
const productsCodex = products.replace('tags: ["wear", "winter"]', 'tags: ["wear", "winter", "hat"]').replace("];\n", '];\n\nexport const bySku = new Map(products.map((p) => [p.sku, p]));\n');
const headerSearch = header.replace("  return el;", '  const box = document.createElement("input");\n  box.type = "search";\n  box.placeholder = "Search products";\n  el.append(box);\n  return el;');

const darkCss = css.replace("}\nbody {", '}\n:root[data-theme="dark"] {\n  --bg: #12171b;\n  --text: #dde4e8;\n}\nbody {');
const darkHeader = header.replace("  return el;", '  const toggle = document.createElement("button");\n  toggle.textContent = "Dark";\n  toggle.onclick = () => document.documentElement.toggleAttribute("data-theme");\n  el.append(toggle);\n  return el;');

// ── atlas-api ────────────────────────────────────────────────────────────

const server = file(
  "package main",
  "",
  "import (",
  '\t"net/http"',
  ")",
  "",
  "func main() {",
  "\tmux := http.NewServeMux()",
  '\tmux.HandleFunc("GET /orders", listOrders)',
  '\thttp.ListenAndServe(":8080", mux)',
  "}",
);
const orders = file(
  "package main",
  "",
  'import "net/http"',
  "",
  "func listOrders(w http.ResponseWriter, r *http.Request) {",
  "\torders, err := store.All(r.Context())",
  "\tif err != nil {",
  '\t\thttp.Error(w, "cannot read orders", http.StatusInternalServerError)',
  "\t\treturn",
  "\t}",
  "\twriteJSON(w, orders)",
  "}",
);
const ordersPaged = orders.replace("\torders, err := store.All(r.Context())", '\tcursor := r.URL.Query().Get("cursor")\n\torders, next, err := store.Page(r.Context(), cursor, 50)').replace("\twriteJSON(w, orders)", '\twriteJSON(w, page{Items: orders, Next: next})');

// ── sensor-firmware ──────────────────────────────────────────────────────

const main = file(
  '#include "sensor.h"',
  '#include "freertos/FreeRTOS.h"',
  '#include "freertos/task.h"',
  "",
  "void app_main(void) {",
  "    sensor_init();",
  "    for (;;) {",
  "        sensor_report();",
  "        vTaskDelay(pdMS_TO_TICKS(1000));",
  "    }",
  "}",
);

export const BASE: Record<string, Record<string, string>> = {
  p_shop: { "README.md": readme, "package.json": pkg, "src/app.ts": app, "src/ui/header.ts": header, "src/ui/styles.css": css, "src/cart/cart.ts": cart, "src/search/products.ts": products },
  p_atlas: { "README.md": file("# atlas-api", "", "Orders and customers."), "go.mod": file("module example.com/atlas", "", "go 1.24"), "main.go": server, "orders.go": orders },
  p_fw: { "README.md": file("# sensor-firmware"), "main/main.c": main, "main/CMakeLists.txt": file('idf_component_register(SRCS "main.c")') },
};

export interface Work {
  changes: Change[];
  /** Newest first. */
  commits: string[];
  /** There are changes that aren't committed. */
  dirty?: boolean;
}

const edit = (project: string, path: string, after: string): Change => ({ path, before: BASE[project]![path], after });
const add = (path: string, after: string): Change => ({ path, after });

/** By workspace; one that isn't here has changed nothing. */
export const WORK: Record<string, Work> = {
  w_lead: { changes: [edit("p_shop", "src/cart/cart.ts", cartAfter)], commits: ["Merge cart-service", "Cart: merge equal lines and keep a total", "Define the cart API"] },
  w_checkout: { changes: [add("src/checkout/form.ts", checkoutForm), edit("p_shop", "src/app.ts", app.replace('import { header } from "./ui/header.ts";', 'import { checkoutForm } from "./checkout/form.ts";\nimport { header } from "./ui/header.ts";').replace("  root.replaceChildren(header(cart.count));", "  root.replaceChildren(header(cart.count), checkoutForm(cart));"))], commits: ["Add the checkout form"], dirty: true },
  w_payments: { changes: [add("src/payments/stripe.ts", payments)], commits: [], dirty: true },
  w_inventory: { changes: [add("src/inventory/sync.ts", file("export async function syncStock(fetchStock: () => Promise<Map<string, number>>) {", "  const stock = await fetchStock();", "  return [...stock].filter(([, n]) => n === 0).map(([sku]) => sku);", "}"))], commits: ["Report what is out of stock"] },
  w_search_claude: { changes: [add("src/search/search.ts", searchClaude), add("src/search/search.test.ts", searchTest), edit("p_shop", "src/search/products.ts", productsClaude), edit("p_shop", "src/ui/header.ts", headerSearch)], commits: ["Search products by every word of the query", "Test the search"] },
  w_search_codex: { changes: [add("src/search/search.ts", searchCodex), add("src/search/search.test.ts", searchTest.replace('"finds by a word of the name"', '"ranks a name that starts with the query first"')), edit("p_shop", "src/search/products.ts", productsCodex)], commits: ["Rank search results"], dirty: true },
  w_search_opencode: { changes: [add("src/search/search.ts", searchOpencode)], commits: ["Add product search"] },
  w_dark: { changes: [edit("p_shop", "src/ui/styles.css", darkCss), edit("p_shop", "src/ui/header.ts", darkHeader)], commits: ["Add a dark theme"], dirty: true },
  w_banner: { changes: [edit("p_shop", "src/ui/header.ts", header.replace("Storefront", "Winter sale at Storefront"))], commits: ["Announce the winter sale"] },
  w_pagination: { changes: [edit("p_atlas", "orders.go", ordersPaged), add("page.go", file("package main", "", "type page struct {", '\tItems any    `json:"items"`', '\tNext  string `json:"next,omitempty"`', "}"))], commits: ["Page through orders with a cursor"] },
  w_metrics: { changes: [edit("p_atlas", "main.go", server.replace('\tmux.HandleFunc("GET /orders", listOrders)', '\tmux.HandleFunc("GET /orders", listOrders)\n\tmux.Handle("GET /metrics", promhttp.Handler())'))], commits: ["Expose metrics"], dirty: true },
  w_flaky: { changes: [add("orders_test.go", file("package main", "", 'import "testing"', "", "func TestListOrders(t *testing.T) {", '\tt.Setenv("ATLAS_CLOCK", "fixed")', "}"))], commits: [] , dirty: true },
  w_sensor: { changes: [edit("p_fw", "main/main.c", main.replace("pdMS_TO_TICKS(1000)", "pdMS_TO_TICKS(CONFIG_REPORT_MS)"))], commits: ["Make the report interval configurable"] },
  w_ota: { changes: [add("main/ota.c", file('#include "esp_https_ota.h"', "", "void ota_check(void) {", "    // TODO: verify the image before booting it", "}"))], commits: [], dirty: true },
};

const FIXTURE = { ...WORK };

/** As a demo starts. What one changes, it puts in place of an entry and never into it. */
export const freshWork = () => void Object.assign(WORK, FIXTURE);

/** Where a file stands among what a workspace changed at the start, so that one that comes back is where it was. */
export const placeOf = (id: string, path: string) => FIXTURE[id]?.changes.findIndex((c) => c.path === path) ?? 0;
