import { afterEach, describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let narrow = false;
const saved = new Map<string, unknown>();
let calls: unknown[] = [];
let toasts: string[] = [];
/** Those that the server refuses to do anything with. */
let stuck: string[] = [];
standIn({
  useApp: () => state,
  useNarrow: () => narrow,
  useAtLeast: () => !narrow,
  useStored: (key: string, fallback: unknown) => [saved.get(key) ?? fallback, () => {}],
  rpc: async (method: string, p: { id?: string }) => { calls.push([method, p]); if (stuck.includes(p.id!)) throw new Error("its host is away"); return {}; },
  attempt: async (job: () => Promise<unknown>, done?: (value: unknown) => string) => {
    try { const value = await job(); if (done) toasts.push(done(value)); return { ok: true, value }; } catch { return { ok: false }; }
  },
  toast: (text: string) => { toasts.push(text); },
});
const page = openPage();
const { AgentsPage, matchesAgent } = await import("../../src/web/pages/agents.tsx");
const { ProjectOverview } = await import("../../src/web/pages/project.tsx");

test("the project includes pinned agents, with the orchestrator above the table", () => {
  const html = render(<ProjectOverview projectId="p_shop" />);
  expect(html).toContain('href="#/w/w_lead/tasks"');
  expect(html).toContain('href="#/w/w_lead/changes"');
  expect(html).not.toContain('data-key="w_lead"');
  expect(html).toContain('data-key="w_dark"');
  expect(html).not.toContain('data-key="w_metrics"');
});

test("saved filters and ordering apply on a fresh visit, including the phone", () => {
  saved.set("agents.filters", { query: "search", project: "p_shop", harness: "", host: "" });
  saved.set("table.agents", { by: "name", down: true });
  try {
    for (narrow of [false, true]) {
      const html = render(<AgentsPage filter="all" />);
      const rows = [...html.matchAll(/data-key="([^"]+)"/g)].map(m => m[1]);
      expect(rows.slice(0, 3)).toEqual(["w_search_opencode", "w_search_codex", "w_search_claude"]);
      expect(rows).toContain("w_checkout");
      expect(rows).not.toContain("w_ratelimit");
      if (narrow) expect(html).toContain('aria-label="Sort Agents"');
    }
    saved.set("agents.filters", { query: "", project: "p_shop", harness: "codex", host: "missing" });
    expect(render(<AgentsPage filter="all" />)).toContain("Nothing found");
    expect(render(<AgentsPage filter="all" />)).toContain("Filters hide 19 agents");
  } finally {
    saved.clear();
    narrow = false;
  }
});

test("Find matches the name and task during setup", () => {
  const agent = state.workspaces.find(w => w.id === "w_ratelimit")!;
  expect(matchesAgent(agent, ["rate-limit", "api", "100"], ["Setting up"])).toBe(true);
  expect(matchesAgent(agent, ["200"], [])).toBe(false);
});

test("a pinned agent is marked in the table, and Pinned has those alone, in the order they were pinned", async () => {
  const pins = (html: string) => [...html.matchAll(/<tr[^>]*data-key="([^"]+)".*?<\/tr>/g)].filter(([row]) => row.includes('aria-label="Pinned"')).map(([, id]) => id);
  const rows = (html: string) => [...html.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1]);
  // Archived with its pin: that is for when it is back.
  state.workspaces.find((w) => w.id === "w_banner")!.pinnedAt = 1;
  try {
    const all = render(<AgentsPage filter="all" />);
    expect(rows(all).length).toBeGreaterThan(2);
    expect(pins(all).toSorted()).toEqual(["w_dark", "w_metrics"]);
    const html = render(<AgentsPage filter="pinned" />);
    expect(rows(html)).toEqual(["w_dark", "w_metrics"]);
    expect(html).toMatch(/href="#\/agents\/pinned"[^>]*>Pinned<small[^>]*>2</);
    expect(pins(render(<AgentsPage filter="archived" />))).toEqual([]);
    for (const w of state.workspaces) w.pinnedAt = undefined;
    expect(render(<AgentsPage filter="pinned" />)).toContain("Pin one from its “…” menu");
  } finally {
    state = demoState();
  }
});

describe("ticked rows under Archived", () => {
  afterEach(() => { state = demoState(); calls = []; toasts = []; stuck = []; });
  const show = async (...ids: string[]) => {
    for (const id of ["w_docs", "w_search_claude", "w_fw_lead"]) Object.assign(state.workspaces.find((w) => w.id === id)!, { state: "stopped", archivedAt: 5 });
    await page.show(() => <AgentsPage filter="archived" />);
    for (const id of ids) await page.click(page.get(`tr[data-key=${id}] input`));
  };
  const sorted = () => calls.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const bar = () => page.all(".agents-bulk button").map((b) => b.textContent);
  const confirm = () => page.click(page.all("dialog footer button").at(-1)!);

  test("can be brought back, with one notice", async () => {
    await show("w_banner", "w_docs");
    expect(page.get(".agents-bulk").textContent).toContain("2 ticked");
    expect(bar()).toEqual(["Bring back", "Remove"]);
    await page.click(page.button("Bring back"));
    expect(sorted()).toEqual(["w_banner", "w_docs"].map((id) => ["workspace.archive", { id, archived: false }]));
    expect(toasts).toEqual(["2 agents are back"]);
    expect(bar()).toEqual([]);
  });

  test("are removed after one question, which names those with changes that aren't published", async () => {
    Object.assign(state.workspaces.find((w) => w.id === "w_docs")!, { changes: undefined });
    await show("w_banner", "w_docs", "w_search_claude", "w_fw_lead");
    await page.click(page.button("Remove"));
    expect(page.all("dialog h2").map((h) => h.textContent)).toEqual(["Remove 4 agents?"]);
    const text = page.all("dialog p").map((p) => p.textContent);
    expect(text[0]).toBe("Their containers and volumes go. Their commits and changed files are saved on this machine first.");
    expect(text[1]).toStartWith("With changes that aren't published: ");
    expect(text[1]).toContain("search-claude");
    expect(text[1]).not.toContain("api-docs");
    expect(calls).toEqual([]);
    // One can't be saved right now: the question stays, for that one alone.
    stuck = ["w_search_claude"];
    await confirm();
    expect(sorted()).toEqual([
      ["orchestrator.remove", { projectId: "p_fw", agents: false, force: false }],
      ...["w_banner", "w_docs", "w_search_claude"].map((id) => ["workspace.remove", { id, force: false }]),
    ]);
    expect(toasts).toEqual(["Removed 3 agents. Their work is saved in the project's mirror."]);
    expect(page.all("dialog h2").map((h) => h.textContent)).toEqual(["Remove search-claude?"]);
    stuck = [];
    await confirm();
    expect(calls.at(-1)).toEqual(["workspace.remove", { id: "w_search_claude", force: false }]);
    expect(page.all("dialog")).toEqual([]);
  });

  test("the other tabs offer neither", async () => {
    await page.show(() => <AgentsPage filter="all" />);
    await page.click(page.get("tr[data-key=w_docs] input"));
    expect(bar()).toEqual(["Stop", "Archive"]);
  });
});
