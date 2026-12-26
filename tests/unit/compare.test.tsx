import { fakeStore } from "./fake-store.ts";
import { expect, mock, test } from "bun:test";
import { comparisonFixture } from "../../src/demo/compare.ts";
import { unified } from "../../src/demo/diff.ts";
import { WORK } from "../../src/demo/code.ts";
import { against, patches, suggestions, union } from "../../src/web/views/compare/data.ts";
import { workspaceStatus } from "../../src/web/status.ts";
import { plural } from "../../src/web/format.ts";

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

mock.module("../../src/web/store.ts", () => fakeStore({
  ago: () => {},
  attempt: () => {},
  message: () => {},
  rpc: () => {},
  loadStored: () => {},
  saveStored: () => {},
  setPrefs: () => {},
  toast: () => {},
  usePrefs: () => {},
  go: () => {},
  titleOf: () => {},
  useStored: () => {},
  firstLine: () => {},
  bytes: () => {},
  useApp: () => state, useSeen: () => ({}), statusOf: workspaceStatus, plural,
  useRoute: () => ({}), useClock: () => {}, useNarrow: () => false,
}));
const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = await import(server) as typeof import("react-dom/server");
const { Compare } = await import("../../src/web/views/compare.tsx");

test("the linked comparison renders the demo, including only known tests and independent failures", () => {
  search[1]!.agent.message = "<img onerror=bad>" + "x".repeat(5000);
  search[2]!.base = "different";
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  const hash = "#/p/p_shop/compare/" + [...search.map(w => w.id), "w_email"].join("/");
  Object.defineProperty(globalThis, "location", { configurable: true, value: { hash } });
  try {
    const html = renderToStaticMarkup(<Compare projectId="p_shop" />);
    for (const w of search) expect(html).toContain(w.name);
    expect(html).toContain("8 passed");
    expect(html).toContain("different bases");
    expect(html).toContain("&lt;img onerror=bad&gt;");
    expect(html).not.toContain("x".repeat(4001));
    expect(html).toContain("Reading changes");
    expect(html).toContain("Live changes are unavailable");
    expect(html).toContain("Keep this one");
  } finally {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  }
});
