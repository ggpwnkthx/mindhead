import { standIn } from "./fake-store.ts";
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { comparisonFixture } from "../../src/demo/compare.ts";
import { unified } from "../../src/demo/diff.ts";
import { WORK } from "../../src/demo/code.ts";
import { against, patches, suggestions, union } from "../../src/web/views/compare/data.ts";
import { parseRoute } from "../../src/web/route.ts";

const { state, search } = comparisonFixture();
const agents = state.workspaces.filter(w => w.projectId === "p_shop" && !w.archivedAt);

test("prompt and orchestrator suggestions leave out one-offs and unassigned tasks", () => {
  const groups = suggestions(agents, state.tasks);
  expect(groups.find(g => g.label.startsWith("Same prompt"))?.ids).toEqual(search.map(w => w.id));
  const tasks = groups.find(g => g.label.startsWith("Tasks"))!;
  expect(tasks.ids).toContain("w_inventory");
  expect(tasks.ids).not.toContain("w_search_codex");
  expect(suggestions([search[0]!, { ...search[1]!, prompt: " " }], [])).toEqual([]);
});

test("common files first, then frequency and path, with gaps in place", () => {
  const files = (paths: string[]) => patches(unified(paths.map(path => ({ path, after: "ok\n" }))));
  const rows = union([files(["z", "b", "c"]), files(["z", "a", "b"]), files(["z"])]);
  expect(rows.map(r => r.path)).toEqual(["z", "b", "a", "c"]);
  expect(rows[2]!.files.map(f => f?.additions)).toEqual([undefined, 1, undefined]);
});

const patch = (after?: string, before?: string) => patches(unified([{ path: "a", before, after }]))[0]!;
test("direct edits transform A into B, including shared context and repeated lines", () => {
  for (const before of [undefined, "a\nb\nc\n"]) {
    const a = patch("a\na\nc\n", before), b = patch("a\nb\nb\nc\n", before);
    const result = against(a, b);
    if (typeof result === "string") throw Error(result);
    expect(result.filter(l => l.sign !== "@" && l.sign !== "+").map(l => l.text)).toEqual(["a", "a", "c"]);
    expect(result.filter(l => l.sign !== "@" && l.sign !== "-").map(l => l.text)).toEqual(["a", "b", "b", "c"]);
    expect(against(a, a)).toEqual([]);
  }
  const files = search.map(w => patches(unified(WORK[w.id]!.changes))[0]);
  expect(Array.isArray(against(files[0], files[1]))).toBe(true);
});

test("refuse unknown, binary, partial, deleted, renamed and differently based results", () => {
  const a = patch("a\n");
  for (const b of [undefined, { ...a, binary: true }, patch(undefined, "a\n"), { ...a, status: "renamed" as const },
    patches(unified([{ path: "a", after: "test\n" }]), true)[0],
    patches(unified([{ path: "a", after: "test\n" }]) + "\\ No newline at end of file\n")[0]]) {
    expect(typeof against(a, b)).toBe("string");
  }
  const incomplete = unified([{ path: "a", after: "a\nb\n" }]).replace("+b\n", "");
  expect(typeof against(a, patches(incomplete)[0])).toBe("string");
  expect(typeof against(a, patch("a".repeat(2100) + "\n"))).toBe("string");
  expect(typeof against(a, a, false)).toBe("string");
  expect(typeof against(patch("a\n", "old\n"), patch("b\n", "different\n"))).toBe("string");
});

let address = "";
standIn({ useApp: () => state, useRoute: () => parseRoute(address) });
const { Compare, replaceAgent } = await import("../../src/web/views/compare.tsx");

/** The page at an address with these agents in it. */
function linked(...ids: string[]) {
  address = ["#/p/p_shop/compare", ...ids].join("/");
  return renderToStaticMarkup(<Compare projectId="p_shop" />);
}

test("the linked comparison renders the demo, including only known tests and independent failures", () => {
  search[1]!.agent.message = "<img onerror=bad>" + "x".repeat(5000);
  search[2]!.base = "different";
  const html = linked(...search.map(w => w.id), "w_email");
  for (const w of search) expect(html).toContain(w.name);
  for (const text of ["8 passed", "different bases", "&lt;img onerror=bad&gt;", "Reading changes", "Live changes are unavailable", "Keep this one"]) expect(html).toContain(text);
  expect(html).not.toContain("x".repeat(4001));
});

test("Compare starts with attempts at the same prompt", () => {
  const html = linked();
  const heading = html.split("<thead>")[1]!.split("</thead>")[0]!;
  for (const w of search) expect(heading).toContain(w.name);
  expect(heading).not.toContain("checkout-ui");
});

test("an incomplete comparison keeps the survivor without offering actions on substitutes", () => {
  const html = linked("w_banner", "w_checkout", "w_gone");
  expect(html).toContain("sale-banner");
  expect(html).toContain("archived");
  expect(html).toContain("w_gone");
  expect(html).toContain("checkout-ui");
  expect(html).not.toContain("Keep this one");
  expect(html).not.toContain("Suggestions");
  expect(linked("w_gone")).not.toContain("Keep this one");
});

test("the first four are compared and the rest accounted for", () => {
  const html = linked("w_checkout", "w_payments", "w_inventory", "w_dark", "w_email");
  expect(html).toContain("1 agent left out");
  expect(html.match(/Keep this one/g)).toHaveLength(4);
  expect(html.split("<thead>")[1]!.split("</thead>")[0]).not.toContain("email-receipts");
});

test("changing one phone slot keeps other pairs and can swap with an omitted agent", () => {
  expect(replaceAgent(["a", "b", "c"], 0, "d")).toEqual(["d", "b", "c"]);
  expect(replaceAgent(["a", "b", "c", "d", "e"], 2, "e")).toEqual(["a", "b", "e", "d", "c"]);
});
