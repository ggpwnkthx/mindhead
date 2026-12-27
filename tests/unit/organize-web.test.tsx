/** Pinning and archiving where a person finds them: in the "…" menu of an agent and in the search. What the server does with them is in organize.test.ts. */

import { beforeEach, describe, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { Workspace } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let calls: unknown[] = [];
let toasts: { text: string; action?: { label: string; run(): void } }[] = [];
let works = true;
let saved: string | undefined;
/** Those that were in a turn when they were archived. */
let cut: string[] = [];
standIn({
  useApp: () => state,
  rpc: async (method: string, p: unknown) => { calls.push([method, p]); if (method === "checkpoint.plan") return new Promise(() => {}); return (p as { archived?: boolean }).archived === false ? cut.includes((p as { id: string }).id) ? { started: true, cut: true } : {} : { saved }; },
  toast: (text: string, { action }: { action?: { label: string; run(): void } } = {}) => { toasts.push({ text, action }); },
  attempt: async (job: () => Promise<unknown>, done?: string | ((value: unknown) => string)) => {
    if (!works) return { ok: false };
    const value = await job();
    if (done) toasts.push({ text: typeof done === "string" ? done : done(value) });
    return { ok: true, value };
  },
});
const page = openPage();
const { stop } = await import("../../src/web/dialogs.tsx");
const { RestoreDialog } = await import("../../src/web/checkpoints.tsx");
const { ArchiveQuestion, organizeItems } = await import("../../src/web/organize.tsx");
const { useAgentMenu } = await import("../../src/web/agent/menu.tsx");
const { Palette } = await import("../../src/web/palette.tsx");
const { Menu } = await import("../../src/web/ui.tsx");
const { Nav } = await import("../../src/web/shell/nav.tsx");
const { AgentsPage } = await import("../../src/web/pages/agents.tsx");

beforeEach(() => { state = demoState(); calls = []; toasts = []; works = true; saved = undefined; cut = []; });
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

describe("asked before a turn is cut short", () => {
  const WORKING = "w_metrics";
  const archived = () => calls.filter((c) => (c as [string])[0] === "workspace.archive").map((c) => (c as [string, { id: string }])[1].id);
  const questions = () => page.all("dialog h2").map((h) => h.textContent);
  /** The agents' table with these ticked, and the question the window has for all pages. */
  const tick = async (...ids: string[]) => {
    await page.show(() => <><AgentsPage filter="all" /><ArchiveQuestion /></>);
    for (const id of ids) await page.click(page.get(`tr[data-key=${id}] input`));
  };
  const more = async (id: string) => {
    await page.show(() => <><More w={agent(id)} /><ArchiveQuestion /></>);
    await page.click(page.button("Everything else"));
  };

  test("from the menu: only one that is at work, and Cancel leaves it alone", async () => {
    await more(ORDINARY);
    await press("Archive");
    expect([questions(), archived()]).toEqual([[], [ORDINARY]]);
    calls = [];
    await more(WORKING);
    await press("Archive");
    expect(questions()).toEqual(["Archive metrics?"]);
    expect(page.get("dialog p").textContent).toBe("It is in the middle of a turn, which is cut short. Its files and branch are safe. Messages lined up for it wait until it is brought back.");
    await press("Cancel");
    expect([questions(), archived()]).toEqual([[], []]);
    await page.click(page.button("Everything else"));
    await press("Archive");
    // The menu is closed by now, so this is the question's.
    await press("Archive");
    expect([questions(), archived()]).toEqual([[], [WORKING]]);
    expect(toasts.at(-1)).toMatchObject({ text: "metrics is archived", action: { label: "Undo" } });
  });

  test("one that waits for a word, or doesn't run, is archived without a question", async () => {
    for (const change of [{ agent: { state: "waiting", since: 1 } }, { state: "stopped" }] as Partial<Workspace>[]) {
      calls = [];
      Object.assign(agent(WORKING), change);
      await more(WORKING);
      await press("Archive");
      expect([questions(), archived()]).toEqual([[], [WORKING]]);
    }
  });

  test("ticked rows: one question for all, which names those at work, and one notice with one Undo", async () => {
    await tick(ORDINARY, "w_docs");
    await press("Archive");
    expect([questions(), archived()]).toEqual([[], [ORDINARY, "w_docs"]]);
    expect(toasts.map((t) => t.text)).toEqual(["2 agents are archived"]);
    expect(page.text()).not.toContain("ticked");

    calls = [];
    await tick(ORDINARY, WORKING, "w_checkout");
    await press("Archive");
    expect(questions()).toEqual(["Archive 3 agents?"]);
    const [cut] = page.all("dialog p").map((p) => p.textContent);
    expect(cut).toMatch(/^(checkout-ui and metrics|metrics and checkout-ui) are in the middle of a turn, and those are cut short\.$/);
    expect(archived()).toEqual([]);
    await page.click(page.get("dialog footer .danger"));
    expect([questions(), archived().toSorted()]).toEqual([[], ["w_checkout", WORKING, ORDINARY]]);
    expect(page.text()).not.toContain("ticked");
  });

  test("an orchestrator that is ticked goes after its agents, and what can't be archived keeps its question", async () => {
    await tick("w_lead", "w_checkout");
    await press("Archive");
    works = false;
    await page.click(page.get("dialog footer .danger"));
    expect(questions()).toEqual(["Archive 2 agents?"]);
    works = true;
    await page.click(page.get("dialog footer .danger"));
    expect([questions(), archived()]).toEqual([[], ["w_checkout", "w_lead"]]);
  });

  test("nothing is asked any more once it was archived elsewhere", async () => {
    await more(WORKING);
    await press("Archive");
    agent(WORKING).archivedAt = 1;
    await page.redraw();
    agent(WORKING).archivedAt = undefined;
    await page.redraw();
    expect(questions()).toEqual([]);
  });
});

test("Undo says which turns were cut short, for one and for several", async () => {
  const { putAway } = await import("../../src/web/organize.tsx");
  const undo = async (...ids: string[]) => {
    await putAway(ids.map(agent));
    toasts.at(-1)!.action!.run();
    await page.pass(0);
    return toasts.at(-1)!.text;
  };
  await page.show(() => null);
  expect(await undo("w_docs")).toBe("api-docs is back");
  expect(await undo("w_docs", ORDINARY)).toBe("2 agents are back");
  // Idle when this window looked, and at work when it was archived.
  cut = ["w_docs"];
  expect(await undo("w_docs")).toBe("api-docs is back. The turn it was in was cut short.");
  expect(await undo("w_docs", ORDINARY)).toBe("2 agents are back. Turns that were cut short: api-docs.");
});

test("At hand marks the pinned ones, and leads to those it has no place for", async () => {
  const rows = () => page.all(".at-hand li a").map((a) => ({ to: a.getAttribute("href"), pinned: a.querySelectorAll("[aria-label=Pinned]").length }));
  const last = () => page.all(".at-hand > a").map((a) => [a.textContent, a.getAttribute("href")]);
  await page.show(() => <Nav />);
  expect(rows().filter((r) => r.pinned).map((r) => r.to)).toEqual(["#/w/w_dark", "#/w/w_metrics"]);
  expect(last().map(([text]) => text)).toEqual(["All 19 agents"]);
  const needy = rows().filter((r) => !r.pinned).length;
  expect(needy).toBeGreaterThan(0);
  state.workspaces.filter((w) => !w.archivedAt).forEach((w, i) => { w.pinnedAt = i + 1; });
  await page.redraw();
  expect(rows()).toHaveLength(8);
  expect(last()).toEqual([["and 11 more pinned", "#/agents/pinned"], ["All 19 agents", "#/agents"]]);
});

test("the note of Pin says where a pinned one is, also where there is no At hand", () => {
  expect(organizeItems(agent(ORDINARY))[0]).toMatchObject({ label: "Pin", note: "Keeps it at hand, and under Agents, Pinned" });
});

test("the menu and the search agree on who can be archived: not one that is being made or removed", async () => {
  /** Whether the place offers it as something that can be pressed. The menu greys out what it can't do, the search leaves it out. */
  const offers = async (place: keyof typeof PLACES, state: Workspace["state"]) => {
    agent(ORDINARY).state = state;
    await PLACES[place](ORDINARY);
    return page.buttons("Archive").some((b) => !b.disabled);
  };
  for (const [state, can] of [["creating", false], ["removing", false], ["running", true], ["stopped", true], ["error", true], ["unreachable", true]] as const) {
    for (const place of ["the menu", "the search"] as const) expect([place, state, await offers(place, state)]).toEqual([place, state, can]);
  }
});

test("one whose turn failed is stopped without a question", async () => {
  let asked = 0;
  stop({ ...agent("w_metrics"), agent: { state: "waiting", failed: true, since: 1 } }, () => asked++);
  await page.pass(0);
  expect([asked, calls]).toEqual([0, [["workspace.stop", { id: "w_metrics" }]]]);
});

test("restoring files under one whose turn failed needs no extra yes", async () => {
  const w = agent("w_metrics");
  const busy = async (of: Workspace["agent"]) => {
    await page.show(() => <RestoreDialog w={{ ...w, agent: of }} n={1} onClose={() => {}} onDone={() => {}} />);
    return page.text().includes("The agent is in the middle of a turn");
  };
  expect(await busy({ state: "working", since: 1 })).toBe(true);
  expect(await busy({ state: "waiting", since: 1 })).toBe(true);
  expect(await busy({ state: "waiting", failed: true, since: 1 })).toBe(false);
});
