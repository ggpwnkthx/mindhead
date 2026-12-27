import { describe, expect, test } from "bun:test";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import { standIn } from "./fake-store.ts";

const app = demoState();
const calls: unknown[] = [];
let notice: { action?: { label: string; run(): void } } | undefined;
standIn({ useApp: () => app, rpc: async (...call: unknown[]) => { calls.push(call); return {}; }, toast: (_text: string, how: typeof notice) => { notice = how; } });
const { ChangesTab } = await import("../../src/web/changes.tsx");
const { Confirm } = await import("../../src/web/ui.tsx");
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

describe("restoring a hunk that is a whole file", () => {
  const files = parseDiff([
    "diff --git a/new.ts b/new.ts\nnew file mode 100644\n--- /dev/null\n+++ b/new.ts\n@@ -0,0 +1 @@\n+new\n",
    "diff --git a/old.ts b/old.ts\ndeleted file mode 100644\n--- a/old.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-old\n",
    "diff --git a/kept.ts b/kept.ts\n--- a/kept.ts\n+++ b/kept.ts\n@@ -1 +1 @@\n-was\n+is\n",
  ].join(""));
  const props = { w: app.workspaces.find((w) => w.id === "w_checkout")!, diff: { files, truncated: false, base: "a".repeat(40) }, reload() {}, viewed: { has: () => false, set() {} }, openFile() {} };

  test("each button says what it does", () => {
    const page = renderToStaticMarkup(<ChangesTab {...props} />);
    const buttons = [...page.matchAll(/<button[^>]*class="restore"[^>]*data-tip="([^"]*)"[^>]*>([^<]*)<\/button>/g)].map(([, tip, label]) => [tip, label]);
    expect(buttons).toEqual([
      ["Remove this added file", "Remove this added file"],
      ["Bring this file back", "Restore"],
      ["Put these lines back as they were", "Restore"],
    ]);
  });

  type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  const elements = (node: ReactNode): Element[] => Array.isArray(node) ? node.flatMap(elements)
    : node && typeof node === "object" && "props" in node ? [node as Element, ...elements((node as Element).props.children)] : [];
  /** Presses Restore on a file's hunk, as the tab draws it, and gives the question it then asks, if it asks one. */
  async function press(n: number) {
    let question: Element | undefined;
    let pressed = false;
    const Probe = () => {
      const tab = ChangesTab(props) as Element;
      // Pressed while drawing, so that what the tab then holds is in the next drawing of it.
      if (!pressed) { pressed = true; void (tab.props.value as { restore(file: unknown, hunk: unknown): Promise<void> }).restore(files[n]!, files[n]!.hunks[0]!); }
      question = elements(tab).find((e) => e.type === Confirm);
      return null;
    };
    renderToStaticMarkup(<Probe />);
    await new Promise((done) => setImmediate(done));
    return question;
  }

  test("an added file is asked about before anything is called, and Undo brings it back", async () => {
    calls.length = 0;
    const question = (await press(0))!;
    expect(question.props).toMatchObject({ title: "Remove this added file?", action: "Remove file", danger: true });
    expect(calls).toEqual([]);

    await (question.props.run as () => Promise<boolean>)();
    expect(calls).toEqual([["repo.restore", expect.objectContaining({ id: "w_checkout", path: "new.ts", hunk: expect.objectContaining({ base: props.diff.base }) })]]);
    notice!.action!.run();
    await new Promise((done) => setImmediate(done));
    expect(calls[1]).toEqual(["repo.restore", expect.objectContaining({ path: "new.ts", undo: true })]);
  });

  test("any other hunk goes back at once", async () => {
    for (const n of [1, 2]) {
      calls.length = 0;
      expect(await press(n)).toBeUndefined();
      expect(calls).toHaveLength(1);
    }
  });
});
