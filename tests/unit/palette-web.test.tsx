/** The search (⌘K): what it lists, how one gets to it with the keys, and what each entry for the open agent does. What it has of templates, saved commands, pinning and conversations is tested with those. */

import { beforeEach, describe, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { Order } from "../../src/web/orders.ts";
import { type FakeElement, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let theme = "dark";
let answer: unknown = {};
/** Everything that was done, in order: a call to the server, a page gone to, what was asked of an agent's page. */
let did: unknown[] = [];
standIn({
  useApp: () => state, usePrefs: () => ({ theme, picks: {} }), setPrefs: (patch: object) => did.push(patch),
  go: (to: string) => did.push(to), rpc: async (method: string, p: object) => { did.push([method, p]); return answer; },
  fullTitle: (w: { role?: string; name: string }) => (w.role ? `Orchestrator ${w.name}` : w.name),
});
const page = openPage();
const { Palette } = await import("../../src/web/palette.tsx");
const { useOrders } = await import("../../src/web/orders.ts");

beforeEach(() => { state = demoState(); theme = "dark"; answer = {}; did = []; });

const agent = (id: string) => state.workspaces.find((w) => w.id === id)!;
/** Stands for the agent's page, which has the dialogs. */
function Page({ id }: { id: string }) {
  useOrders(id, (o: Order) => { did.push(o); return true; });
  return null;
}
const open = (id?: string, projectId?: string) => page.show(() => <>
  <Palette here={id ? agent(id) : undefined} projectId={projectId ?? (id && agent(id).projectId)} onClose={() => did.push("closed")} onNew={(p) => did.push({ newIn: p })} />
  {id && <Page id={id} />}
</>);
const input = () => page.get('input[aria-label="Search agents and commands"]');
const rows = () => page.all("#palette-list [role=option]");
const nameOf = (row: FakeElement) => row.querySelector("b")!.textContent;
/** What is listed. When the words are offered to the conversation search has a test of its own, and is left out of the others. */
const names = () => rows().map(nameOf).filter((n) => !n.startsWith("Search conversations for"));
const active = () => page.all("#palette-list .active").map(nameOf);
/** The rows under one heading. */
function under(title: string): string[] {
  const group = page.all("#palette-list [role=group]").find((g) => g.querySelector("h4")!.textContent === title);
  return group ? group.querySelectorAll("[role=option]").map(nameOf) : [];
}
/** Finds an entry by its whole name and presses it, and says what came of it. The search closes first, and then it is done. */
async function run(name: string): Promise<unknown[]> {
  await page.type(input(), name);
  did = [];
  await page.click(page.button(name));
  await page.pass(0);
  expect(did.shift()).toBe("closed");
  return did;
}

/** What the conversation search has in its box. */
const taken = () => (page.get('input[aria-label="Search conversations"]') as FakeElement & { value: string }).value;

test("before anything is typed, everything is under a heading, and the keyboard is in the box", async () => {
  await open();
  expect(page.document.activeElement).toBe(input());
  expect(under("Go to")).toEqual(["Overview", "Inbox", "Usage", "Agents", "Projects", "Settings"]);
  expect(under("Settings")).toContain("Hosts");
  expect(under("Agents")).toContain("dark-mode");
  expect(under("Agents")).toContain("Orchestrator storefront-lead");
  expect(under("Projects")).toContain("Issues of atlas-api");
  // One that was put away is not among the others.
  expect(under("Archived")).toEqual(["sale-banner"]);
  expect(under("Agents")).not.toContain("sale-banner");
});

test("before anything is typed, no group is crowded out: each has its first entries, and typing finds the rest", async () => {
  // More agents than a list could hold, and one of them open.
  const one = agent("w_metrics");
  state.workspaces.push(...Array.from({ length: 60 }, (_, i) => ({ ...one, id: `w_more${i}`, name: `more-${i}` })));
  await open("w_checkout");
  const titles = page.all("#palette-list h4").map((h) => h.textContent);
  expect(titles).toEqual(["Go to", "checkout-ui", "Agents", "Projects", "Archived", "Ports", "Mindhead", "Settings"]);
  expect(under("Agents")).toHaveLength(12);
  // What one does with the open agent is all there, also the last of it.
  expect(under("checkout-ui").at(-1)).toBe("Remove");
  expect(under("Mindhead")[0]).toBe("New agent");
  expect(under("Settings")[0]).toBe("General");
  await page.type(input(), "more-59");
  expect(names()[0]).toBe("more-59");
});

test("those that need somebody come before those at work, each with its sign and what it says", async () => {
  await open();
  const agents = under("Agents");
  expect(agents.indexOf("dark-mode")).toBeLessThan(agents.indexOf("search-claude"));
  expect(agents.indexOf("search-claude")).toBeLessThan(agents.indexOf("checkout-ui"));
  const row = page.button("dark-mode");
  expect(row.querySelector(".status")!.getAttribute("aria-label")).toBe("Needs you");
  expect(row.querySelector("small")!.textContent).toBe("Should the theme follow the system setting until someone picks one?");
});

test("typing leaves what has every word, in its name, its note or its heading", async () => {
  await open();
  await page.type(input(), "SHOULD theme");
  expect(names()).toEqual(["dark-mode"]);
  await page.type(input(), "agents metrics");
  expect(names()).toEqual(["metrics"]);
  // What begins with the word comes first, and headings are only for the whole list.
  await page.type(input(), "theme");
  expect(names()[0]).toBe("Theme");
  expect(names()).toContain("dark-mode");
  expect(page.all("#palette-list h4")).toEqual([]);
});

test("Usage is there once, and Hosts is a page of the settings", async () => {
  await open();
  await page.type(input(), "usage");
  expect(names().filter((n) => n.includes("Usage"))).toEqual(["Usage"]);
  // By another word for it, it still isn't said to be in the settings.
  await page.type(input(), "quota");
  expect(page.button("Usage").querySelector("small")!.textContent).toBe("Usage");
  expect(await run("Usage")).toEqual(["/usage"]);
  await open();
  expect(await run("Hosts")).toEqual(["/settings/hosts"]);
});

test("agents, settings and actions are found by typing, and lead to where they should", async () => {
  await open();
  expect(await run("dark-mode")).toEqual(["/w/w_dark"]);
  expect(await run("Inbox")).toEqual(["/inbox"]);
  expect(await run("Issues of storefront")).toEqual(["/p/p_shop/issues"]);
  expect(await run("sale-banner")).toEqual(["/w/w_banner"]);
  expect(await run("Logins and keys")).toEqual(["/settings/logins"]);
  expect(await run("Settings of atlas-api")).toEqual(["/p/p_atlas/settings"]);
  expect(await run("New agent")).toEqual([{ newIn: undefined }]);
  expect(await run("New agent in atlas-api")).toEqual([{ newIn: "p_atlas" }]);
});

test("a single setting is there once words are typed, with the page it is on", async () => {
  await open();
  expect(names()).not.toContain("Prompt cache countdown");
  await page.type(input(), "countdown");
  expect(page.button("Prompt cache countdown").querySelector("small")!.textContent).toBe("Settings, General");
  expect(await run("Prompt cache countdown")).toEqual(["/settings/general/cache"]);
  // A page of the settings isn't there a second time as a setting.
  await page.type(input(), "schedules");
  expect(names()).toEqual(["Schedules"]);
});

test("the theme changes to the other one", async () => {
  await open();
  expect(await run("Light theme")).toEqual([{ theme: "light" }]);
  theme = "light";
  await open();
  expect(await run("Dark theme")).toEqual([{ theme: "dark" }]);
});

test("a project without an orchestrator can get one, and its page opens", async () => {
  await open();
  await page.type(input(), "start an orchestrator");
  expect(names()).toEqual(["Start an orchestrator for atlas-api"]);
  answer = { id: "w_new" };
  expect(await run("Start an orchestrator for atlas-api")).toEqual([["orchestrator.begin", { projectId: "p_atlas" }], "/w/w_new"]);
});

test("of the project one is in there is every view", async () => {
  await open(undefined, "p_atlas");
  expect(await run("Board of atlas-api")).toEqual(["/p/p_atlas/board"]);
  expect(under("Projects")).toEqual([]);
  await page.type(input(), "");
  expect(under("Projects")[0]).toBe("atlas-api");
  expect(under("Projects")).not.toContain("Board of storefront");
});

test("a port opens in a browser tab, and only from the machine it opens on", async () => {
  const opened: unknown[] = [];
  page.give("open", (url: string) => { opened.push(url); });
  await open();
  await run("Open 5173 of dark-mode");
  expect(opened).toEqual(["http://localhost:5173/"]);
  location.hostname = "192.168.1.20";
  try {
    await open();
    await page.type(input(), "Open 5173");
    expect(names()).not.toContain("Open 5173 of dark-mode");
  } finally { location.hostname = "localhost"; }
});

test("arrows go through the list and around its ends, and Enter takes the one that is marked", async () => {
  await open();
  const all = names();
  expect(active()).toEqual(["Overview"]);
  // The browser would move the cursor in the box.
  expect(await page.press("ArrowDown")).toBe(false);
  expect(active()).toEqual(["Inbox"]);
  expect(rows().map((r) => r.getAttribute("aria-selected"))).toEqual(all.map((_, i) => String(i === 1)));
  await page.press("ArrowUp");
  await page.press("ArrowUp");
  expect(active()).toEqual([all.at(-1)!]);
  await page.press("ArrowDown");
  expect(active()).toEqual(["Overview"]);
  await page.press("ArrowDown");
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual(["closed", "/inbox"]);
});

test("the pointer marks what it is on, and typing starts at the top again", async () => {
  await open();
  await page.point(page.button("Projects"));
  expect(active()).toEqual(["Projects"]);
  await page.type(input(), "s");
  expect(active()).toEqual([names()[0]!]);
});

test("Escape closes it, and does nothing else", async () => {
  await open("w_dark");
  await page.press("ArrowDown");
  await page.press("Escape");
  await page.pass(1000);
  expect(did).toEqual(["closed"]);
});

test("the open agent has its views, and its actions do what they say", async () => {
  await open("w_checkout");
  expect(under("checkout-ui").slice(0, 7)).toEqual(["Conversation", "Changes", "Tests", "Preview", "Files", "Shell", "Environment"]);
  expect(page.button("Changes").querySelector("kbd")!.textContent).toEndWith("G");
  expect(await run("Changes")).toEqual(["/w/w_checkout/changes"]);
  expect(await run("Terminal")).toEqual(["/w/w_checkout/terminal"]);
  expect(await run("Publish")).toEqual(["/w/w_checkout/changes"]);
  answer = { id: "shell-9" };
  expect(await run("New shell")).toEqual([["terminal.shell", { id: "w_checkout" }], "/w/w_checkout/shell/shell-9"]);
  // What has to be asked first, the agent's page asks.
  expect(await run("Remove")).toEqual(["/w/w_checkout", { do: "remove" }]);
  // It is in the middle of a turn.
  expect(await run("Stop")).toEqual(["/w/w_checkout", { do: "stop" }]);
});

test("one that isn't in a turn stops at once", async () => {
  await open("w_search_claude");
  expect(await run("Stop")).toEqual([["workspace.stop", { id: "w_search_claude" }]]);
});

test("only an orchestrator has a view of its tasks", async () => {
  await open("w_lead");
  expect(under("Orchestrator storefront-lead")).toContain("Tasks");
  await open("w_checkout");
  expect(under("checkout-ui")).not.toContain("Tasks");
});

test("one that is stopped can be started, and has nothing that needs it to run", async () => {
  await open("w_flaky");
  const mine = under("flaky-test");
  expect(mine).toContain("Start");
  for (const no of ["Stop", "New shell", "Publish", "Shell", "Terminal", "Send template fix-issue to this agent", "Run go-test"]) expect(mine).not.toContain(no);
  expect(await run("Start")).toEqual([["workspace.start", { id: "w_flaky" }]]);
});

test("without an agent open there is nothing to do to one", async () => {
  await open();
  await page.type(input(), "Remove");
  expect(names()).not.toContain("Remove");
});

test("the conversations can be searched from here, in the same dialog", async () => {
  await open();
  expect(page.get("dialog").getAttribute("aria-label")).toBe("Search");
  await page.type(input(), "search conversations");
  await page.press("Enter");
  await page.pass(0);
  // It goes on in the same place, so nothing closes.
  expect(did).toEqual([]);
  expect(page.get("input").getAttribute("aria-label")).toBe("Search conversations");
  expect(page.get("dialog").getAttribute("aria-label")).toBe("Search conversations");
  await page.press("Escape");
  expect(did).toEqual(["closed"]);
});

test("words that lead nowhere here are taken along to the conversations", async () => {
  await open();
  await page.type(input(), "zebra crossing");
  await page.click(page.button("Search conversations for “zebra crossing”"));
  expect(taken()).toBe("zebra crossing");
});

describe("the words and the conversations", () => {
  const offer = (words: string) => `Search conversations for “${words}”`;
  const all = () => rows().map(nameOf);

  test("whenever words are typed, the last row offers to search the conversations for them", async () => {
    await open();
    expect(all().some((n) => n.startsWith("Search conversations for"))).toBe(false);
    // With other hits, and without.
    await page.type(input(), "theme ");
    expect(all().length).toBeGreaterThan(1);
    expect(all().at(-1)).toBe(offer("theme"));
    await page.type(input(), "zebra");
    expect(all()).toEqual([offer("zebra")]);
    // Also when there are more hits than are listed.
    await page.type(input(), "e");
    expect(all()).toHaveLength(41);
    expect(all().at(-1)).toBe(offer("e"));
  });

  test("the row takes the words along, after other hits too", async () => {
    await open();
    await page.type(input(), "theme");
    await page.press("ArrowUp");
    expect(active()).toEqual([offer("theme")]);
    await page.press("Enter");
    expect(taken()).toBe("theme");
    expect(did).toEqual([]);
  });

  test("a shortcut goes there with the words, and is shown on the row", async () => {
    for (const held of [{ metaKey: true }, { ctrlKey: true }]) {
      await open();
      await page.type(input(), "theme");
      expect(page.button(offer("theme")).querySelector("kbd")!.textContent).toBe("Ctrl+Enter");
      expect(await page.press("Enter", held)).toBe(false);
      await page.pass(0);
      expect(taken()).toBe("theme");
      expect(did).toEqual([]);
    }
  });

  test("the entry that searches conversations keeps what was typed besides its own name", async () => {
    for (const [typed, kept] of [["search conversations", ""], ["Conv", ""], ["search said", "said"], ["what was said", "what was said"]]) {
      await open();
      await page.type(input(), typed!);
      await page.click(page.button("Search conversations"));
      expect(taken()).toBe(kept!);
    }
  });
});

describe("what a screen reader is told", () => {
  const chosen = () => input().getAttribute("aria-activedescendant");
  const marked = () => rows().filter((r) => r.getAttribute("aria-selected") === "true");
  const said = () => page.get("[role=status]").textContent;

  test("the box is a combobox of the list, and names the row that Enter would take", async () => {
    await open();
    expect(input().getAttribute("role")).toBe("combobox");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    expect(input().getAttribute("aria-controls")).toBe("palette-list");
    expect(page.get("#palette-list").getAttribute("role")).toBe("listbox");
    const ids = rows().map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id && !/\s/.test(id))).toBe(true);
    for (const [key, at] of [["", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1], ["ArrowUp", 0], ["ArrowUp", ids.length - 1]] as const) {
      if (key) await page.press(key);
      expect(chosen()).toBe(ids[at]!);
      expect(marked().map((r) => r.id)).toEqual([ids[at]!]);
    }
    // The keyboard stays in the box.
    expect(page.document.activeElement).toBe(input());
    expect(rows().every((r) => r.getAttribute("tabindex") === "-1")).toBe(true);
    // Another row in the first place is another id.
    await page.type(input(), "theme");
    expect(chosen()).toBe(rows()[0]!.id);
    expect(chosen()).not.toBe(ids[0]!);
  });

  test("the groups are named by their headings", async () => {
    await open();
    const groups = page.all("#palette-list [role=group]");
    expect(groups.length).toBeGreaterThan(3);
    for (const g of groups) expect(page.get(`#${g.getAttribute("aria-labelledby")}`).textContent).toBe(g.querySelector("h4")!.textContent);
    // A listbox has nothing but groups and options.
    expect(page.get("#palette-list").children.map((e) => e.getAttribute("role"))).toEqual(groups.map(() => "group"));
  });

  test("how much was found is said, politely", async () => {
    await open();
    expect(page.get("[role=status]").getAttribute("aria-live")).toBe("polite");
    expect(said()).toBe("");
    await page.type(input(), "agents metrics");
    // Not for every letter: once the typing pauses.
    expect(said()).toBe("");
    await page.pass(500);
    expect(said()).toBe("1 hit");
    await page.type(input(), "theme");
    expect(said()).toBe("1 hit");
    await page.pass(500);
    expect(said()).toBe(`${rows().length - 1} hits`);
    await page.type(input(), "zebra");
    await page.pass(500);
    expect(said()).toBe("Nothing found");
    // An empty box has nothing found in it, at once.
    await page.type(input(), "");
    expect(said()).toBe("");
  });
});
