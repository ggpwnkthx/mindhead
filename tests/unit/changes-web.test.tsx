import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { standIn } from "./fake-store.ts";

const app = demoState();
standIn({ useApp: () => app });
const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { AgentChanges } = await import("../../src/web/agent/changes.tsx");
const { parseDiff } = await import("../../src/web/diff.ts");

const html = (id: string) => renderToStaticMarkup(<AgentChanges
  w={app.workspaces.find((w) => w.id === id)!}
  rest={["src/branch:42:"]} visit={1} blocked={{ list: [], look() {} }}
  repo={{
    diff: { files: parseDiff("diff --git a/src/branch:42 b/src/branch:42\n@@ -1 +1 @@\n-previous\n+updated\n"), truncated: false },
    commits: [{ id: "abcd0123", subject: "Make a change", at: Date.now() }],
    viewed: { has: () => false, set() {} }, reload() {},
  }}
/>);

test("the branch's request is above the diff and uses the shared decision actions", () => {
  const page = html("w_pagination");
  expect(page).toContain("Page through orders with a cursor");
  expect(page).toContain("GET /orders returns 50 at a time");
  expect(page).toContain(">Decline</button>");
  expect(page.match(/>Publish<\/button>/g)).toHaveLength(1);
  expect(page.indexOf("Page through orders with a cursor")).toBeLessThan(page.indexOf('data-path="src/branch:42"'));
});

test("a request that the orchestrator made for another branch shows where that branch is read", () => {
  const item = app.inbox.find((i) => i.id === "i_publish")!;
  const lead = app.workspaces.find((w) => w.role === "orchestrator")!;
  item.by = lead.id;
  try {
    expect(html("w_pagination")).toContain(">Decline</button>");
    expect(html(lead.id)).not.toContain(">Decline</button>");
  } finally {
    delete item.by;
  }
});

test("the commit and review actions are available without a request", () => {
  const page = html("w_dark");
  expect(page).toContain('aria-current="location"');
  for (const label of ["Publish", "Commit all", "Make a change", "Checkpoints", "Viewed", "Add something for all of it"]) expect(page).toContain(label);
  expect(page).not.toContain(">Decline</button>");
});
