/** The key that archives the agent one has open, in the window as it is: main.tsx starts by itself, so it has a file of its own. */

import { expect, test } from "bun:test";
import { demoApi } from "../../src/demo/api.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { demoState } from "../../src/demo/state.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

const demo = new DemoBackend(demoState());
const state = demo.state();
const api = demoApi(demo, 1) as unknown as Record<string, (p: unknown) => unknown>;
let open = "w_metrics";
const calls: unknown[] = [];
standIn({
  useApp: () => state, useStore: () => ({ connection: "open", state }),
  useRoute: () => ({ page: "workspace", id: open, tab: "environment", rest: [] }),
  usePrefs: () => ({}), useAtLeast: () => false,
  rpc: async (method: string, p: unknown) => { if (method !== "workspace.archive") return api[method]!(p); calls.push(p); return {}; },
});
const page = openPage();

const questions = () => page.all("dialog h2").map((h) => h.textContent);
const archive = () => page.press("KeyE", { ctrlKey: true, shiftKey: true });

test("it asks for one at work, and archives an idle one at once", async () => {
  await page.show(() => <div id="root" />);
  const { act } = await import("react");
  await act(async () => { await import("../../src/web/main.tsx"); });
  await page.pass(0);
  await archive();
  expect(calls).toEqual([]);
  expect(questions()).toEqual(["Archive metrics?"]);
  // The question lies over the page, so the key does nothing more.
  await archive();
  expect(questions()).toEqual(["Archive metrics?"]);
  await page.click(page.get("dialog footer .danger"));
  expect(questions()).toEqual([]);
  expect(calls).toEqual([{ id: "w_metrics" }]);

  open = "w_docs";
  // The window draws itself, so something has to make it: opening and closing the search does.
  for (let i = 0; i < 2; i++) await page.press("KeyK", { ctrlKey: true, shiftKey: true });
  await archive();
  expect(questions()).toEqual([]);
  expect(calls).toEqual([{ id: "w_metrics" }, { id: "w_docs" }]);
});
