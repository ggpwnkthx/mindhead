/** Dialogs that show no title have a name all the same, which a screen reader says. */

import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

const state = demoState();
standIn({ useApp: () => state, useRoute: () => ({ page: "workspace", id: "w_flaky", tab: "tests", rest: [] }), usePrefs: () => ({ picks: {}, besideWidth: 520 }), useAtLeast: () => true, useNarrow: () => false, since: () => "", progress: () => "" });
const page = openPage();
const { AgentPage } = await import("../../src/web/agent/page.tsx");
const { StartDialog } = await import("../../src/web/start.tsx");
const { order } = await import("../../src/web/orders.ts");

const name = () => page.get("dialog").getAttribute("aria-label");

test("the search of one conversation", async () => {
  const w = state.workspaces.find((w) => w.id === "w_flaky")!;
  await page.show(() => <AgentPage w={w} route={{ page: "workspace", id: w.id, tab: "tests", rest: [] }} />);
  order(w.id, { do: "find" });
  await page.pass(0);
  expect(name()).toBe("Search conversations");
});

test("starting an agent, where there is room and no title shows", async () => {
  await page.show(() => <StartDialog onClose={() => {}} />);
  expect(page.all("dialog header")).toEqual([]);
  expect(name()).toBe("New agent");
});
