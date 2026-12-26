import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { standIn } from "./fake-store.ts";

const state = demoState();
let narrow = false;
const saved = new Map<string, unknown>();
standIn({
  useApp: () => state,
  useNarrow: () => narrow,
  useAtLeast: () => !narrow,
  useStored: (key: string, fallback: unknown) => [saved.get(key) ?? fallback, () => {}],
});
const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup: render } = await import(server) as typeof import("react-dom/server");
const { AgentsPage } = await import("../../src/web/pages/agents.tsx");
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
      expect([...html.matchAll(/data-key="([^"]+)"/g)].map(m => m[1])).toEqual(["w_search_opencode", "w_search_codex", "w_search_claude"]);
      if (narrow) expect(html).toContain('aria-label="Sort Agents"');
    }
    saved.set("agents.filters", { query: "", project: "p_shop", harness: "codex", host: "missing" });
    expect(render(<AgentsPage filter="all" />)).toContain("Nothing found");
  } finally {
    saved.clear();
    narrow = false;
  }
});
