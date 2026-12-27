/** Pinning and archiving where a person finds them: in the "…" menu of an agent and in the search. What the server does with them is in organize.test.ts. */

import { beforeEach, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { Workspace } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let calls: unknown[] = [];
let toasts: { text: string; action?: { label: string; run(): void } }[] = [];
let works = true;
let saved: string | undefined;
standIn({
  useApp: () => state,
  rpc: async (method: string, p: unknown) => { calls.push([method, p]); return { saved }; },
  toast: (text: string, { action }: { action?: { label: string; run(): void } } = {}) => { toasts.push({ text, action }); },
  attempt: async (job: () => Promise<unknown>, done?: string) => {
    if (!works) return { ok: false };
    const value = await job();
    if (done) toasts.push({ text: done });
    return { ok: true, value };
  },
});
const page = openPage();
const { organizeItems } = await import("../../src/web/organize.tsx");
const { useAgentMenu } = await import("../../src/web/agent/menu.tsx");
const { Palette } = await import("../../src/web/palette.tsx");
const { Menu } = await import("../../src/web/ui.tsx");

beforeEach(() => { state = demoState(); calls = []; toasts = []; works = true; saved = undefined; });
const agent = (id: string) => state.workspaces.find((w) => w.id === id)!;
/** In the demo one of each. */
const ORDINARY = "w_search_claude", PINNED = "w_dark", ARCHIVED = "w_banner";

const labels = (w: Workspace) => organizeItems(w).map((i) => typeof i === "object" && "label" in i && i.label);

test("an ordinary agent can be pinned and archived, a pinned one unpinned, and an archived one only brought back", () => {
  expect(labels(agent(ORDINARY))).toEqual(["Pin", "Archive"]);
  expect(labels(agent(PINNED))).toEqual(["Unpin", "Archive"]);
  expect(labels(agent(ARCHIVED))).toEqual(["Bring back"]);
  // Pinned before it was put away: that is for when it is back.
  expect(labels({ ...agent(ARCHIVED), pinnedAt: 1 })).toEqual(["Bring back"]);
});

test("one that is being made or removed can't be archived yet", () => {
  const archive = (state: Workspace["state"]) => organizeItems({ ...agent(ORDINARY), state }).find((i) => typeof i === "object" && "label" in i && i.label === "Archive");
  for (const busy of ["creating", "removing"] as const) expect(archive(busy)).toMatchObject({ disabled: true });
  for (const free of ["running", "stopped", "error"] as const) expect(archive(free)).toMatchObject({ disabled: false });
});

function More({ w }: { w: Workspace }) {
  const menu = useAgentMenu();
  return <><Menu trigger={(p) => <button type="button" aria-label="Everything else" {...p} />} items={menu.items(w)} />{menu.dialog}</>;
}
/** The two places, each with a way to open it for an agent and to say which of these entries it has. */
const ENTRIES = ["Pin", "Unpin", "Archive", "Bring back", "Remove"];
const PLACES = {
  "the menu": async (id: string) => {
    await page.show(() => <More w={agent(id)} />);
    await page.click(page.button("Everything else"));
    return page.all("[role=menuitem] b").map((b) => b.textContent).filter((t) => ENTRIES.includes(t));
  },
  "the search": async (id: string) => {
    await page.show(() => <Palette here={agent(id)} projectId="p_shop" onClose={() => {}} onNew={() => {}} />);
    return page.all("#palette-list b").map((b) => b.textContent).filter((t) => ENTRIES.includes(t));
  },
};
const press = async (name: string) => { await page.click(page.button(name)); await page.pass(0); };

for (const [place, open] of Object.entries(PLACES)) {
  test(`${place} has what fits the agent`, async () => {
    expect(await open(ORDINARY)).toEqual(["Pin", "Archive", "Remove"]);
    expect(await open(PINNED)).toEqual(["Unpin", "Archive", "Remove"]);
    expect(await open(ARCHIVED)).toEqual(["Bring back", "Remove"]);
  });

  test(`${place} pins and unpins, and says so`, async () => {
    await open(ORDINARY);
    await press("Pin");
    await open(PINNED);
    await press("Unpin");
    expect(calls).toEqual([["workspace.pin", { id: ORDINARY, pinned: true }], ["workspace.pin", { id: PINNED, pinned: false }]]);
    expect(toasts.map((t) => t.text)).toEqual(["Pinned search-claude", "Unpinned dark-mode"]);
  });

  test(`${place} archives with a way to take it back, and brings back`, async () => {
    await open(ORDINARY);
    await press("Archive");
    expect(calls).toEqual([["workspace.archive", { id: ORDINARY }]]);
    expect(toasts.map((t) => [t.text, t.action?.label])).toEqual([["search-claude is archived", "Undo"]]);
    toasts[0]!.action!.run();
    await page.pass(0);
    expect(calls[1]).toEqual(["workspace.archive", { id: ORDINARY, archived: false }]);
    expect(toasts[1]!.text).toBe("search-claude is back");
    await open(ARCHIVED);
    await press("Bring back");
    expect(calls[2]).toEqual(["workspace.archive", { id: ARCHIVED, archived: false }]);
  });
}

test("archiving says where the work went if some was saved, and nothing when it didn't work", async () => {
  await PLACES["the menu"](ORDINARY);
  works = false;
  await press("Archive");
  expect(toasts).toEqual([]);
  works = true;
  saved = "refs/mindhead/w_search_claude/snapshot";
  await PLACES["the menu"](ORDINARY);
  await press("Archive");
  expect(toasts.map((t) => t.text)).toEqual(["search-claude is archived, and its work is in the project's mirror"]);
});

test("the menu marks the entry that is pointed at, and closes when one is picked", async () => {
  await PLACES["the menu"](ORDINARY);
  await page.point(page.button("Archive"));
  expect(page.all(".menu .active b").map((b) => b.textContent)).toEqual(["Archive"]);
  await press("Archive");
  expect(page.all(".menu")).toEqual([]);
});
