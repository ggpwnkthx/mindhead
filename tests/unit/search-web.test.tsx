/** The conversation search: its box, the hits by agent, and what it says when there are none or not all. What the server finds is in search.test.ts. */

import { beforeEach, describe, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { SKIPPED } from "../../src/shared/search.ts";
import type { SearchHit, SearchResults } from "../../src/shared/types.ts";
import type { Order } from "../../src/web/orders.ts";
import type { Left } from "../../src/web/search.tsx";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let did: unknown[] = [];
let asked: object[] = [];
let visits = 0;
/** The server's answer to each question. */
let find: (p: { query: string }) => Promise<SearchResults>;
standIn({
  useApp: () => state, go: (to: string) => { did.push(to); location.hash = `#${to}`; }, replace: (to: string) => { did.push(`instead ${to}`); location.hash = `#${to}`; }, useVisits: () => visits, ago: (at: number) => `${(Date.now() - at) / 60_000}m`,
  message: (err: Error) => err.message,
  rpc: async (method: string, p: { query: string }) => { expect(method).toBe("search"); asked.push(p); return find(p); },
});
const page = openPage();
const { ConversationSearch, PassageTab, useLeft, whyNot } = await import("../../src/web/search.tsx");
const { useOrders } = await import("../../src/web/orders.ts");

const results = (over: Partial<SearchResults> = {}): SearchResults => ({ hits: [], skipped: [], more: 0, tookMs: 20, ...over });
const hit = (workspaceId: string, words: string, over: Partial<SearchHit> = {}): SearchHit => {
  const parts = words.split("*").map((text, i) => (i % 2 ? { text, hit: true } : { text })).filter((p) => p.text);
  return { workspaceId, by: "agent", kind: "message", at: Date.now() - 5 * 60_000, snippet: parts, passage: parts, ...over };
};
beforeEach(() => { state = demoState(); did = []; asked = []; find = async () => results(); });

function Page({ id }: { id: string }) {
  useOrders(id, (o: Order) => { did.push(o); return true; });
  return null;
}
const open = (props: { here?: string; workspaceId?: string; initial?: string } = {}) => page.show(() => <>
  <ConversationSearch initial={props.initial} workspaceId={props.workspaceId} here={state.workspaces.find((w) => w.id === props.here)} onClose={() => did.push("closed")} />
  <Page id="w_dark" /><Page id="w_metrics" />
</>);
const input = () => page.get('input[aria-label="Search conversations"]');
/** Types, and waits for as long as the search waits for more. */
const search = async (words: string) => { await page.type(input(), words); await page.pass(250); };
const list = () => page.get(".menu-items.talk");
const rows = () => page.all("#talk-list [role=option]");
const active = () => page.all("#talk-list .active").map((r) => r.querySelector("p")!.textContent);

test("before anything is typed it says what is searched, and asks for nothing", async () => {
  await open();
  await page.pass(1000);
  expect(list().textContent).toContain("Type words to find them in what was said");
  expect(asked).toEqual([]);
});

test("it asks once typing has paused, for the words without the spaces around them", async () => {
  await open();
  await page.type(input(), "th");
  await page.pass(200);
  await page.type(input(), " theme ");
  await page.pass(200);
  expect(asked).toEqual([]);
  expect(list().textContent).toContain("Searching");
  await page.pass(50);
  expect(asked).toEqual([{ query: "theme" }]);
});

test("words it is opened with are searched for at once", async () => {
  await open({ initial: "zebra" });
  await page.pass(250);
  expect(asked).toEqual([{ query: "zebra" }]);
});

test("hits are together by agent, with who said what and when, and the words marked", async () => {
  find = async () => results({ hits: [
    hit("w_dark", "The *theme* follows the *system*"),
    hit("w_metrics", "a *theme* here, too", { by: "person", kind: "task", at: undefined }),
    hit("w_dark", "older *theme*", { by: "mindhead", kind: "note" }),
    hit("w_away", "*theme* of old"),
  ] });
  await open();
  await search("theme");
  expect(list().querySelectorAll(":is(h4, button)").map((e) => (e.localName === "h4" ? `# ${e.querySelector("span")!.textContent}` : e.querySelector("p")!.textContent))).toEqual([
    "# dark-mode", "The theme follows the system", "older theme", "# metrics", "a theme here, too", "# An agent that is gone", "theme of old",
  ]);
  expect(rows()[0]!.querySelectorAll("mark").map((m) => m.textContent)).toEqual(["theme", "system"]);
  expect(rows().map((r) => r.querySelector("b")!.textContent)).toEqual(["Agent · message", "Mindhead · review note", "You · task", "Agent · message"]);
  expect(rows().map((r) => r.querySelector("small")!.textContent)).toEqual(["5m", "5m", "time unknown", "5m"]);
  expect(list().querySelector("h4 time")!.textContent).toBe("5m");
  expect(list().textContent).toContain("Searched in under 0.1 s.");
  // The stylesheet lays the hits out by this.
  expect(list().classList.contains("talk")).toBe(true);
});

test("arrows go through the hits of all agents as they are listed, and Enter shows the one that is marked", async () => {
  const hits = [hit("w_dark", "one"), hit("w_metrics", "three"), hit("w_dark", "two")];
  find = async () => results({ hits });
  await open();
  await search("o");
  expect(active()).toEqual(["one"]);
  expect(await page.press("ArrowDown")).toBe(false);
  expect(active()).toEqual(["two"]);
  await page.press("ArrowUp");
  await page.press("ArrowUp");
  expect(active()).toEqual(["three"]);
  await page.press("ArrowDown");
  expect(active()).toEqual(["one"]);
  await page.press("ArrowUp");
  expect(rows().map((r) => r.getAttribute("aria-selected"))).toEqual(["false", "false", "true"]);
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual(["closed", `/w/w_metrics/chat/${hits[1]!.at}/o`, { do: "show", hit: hits[1], words: "o" }]);
});

test.each([["arrow"], ["pointer"]])("changing the words drops a choice made by %s", async (how) => {
  const old = [hit("w_dark", "first *cart*"), hit("w_dark", "second *cart* total")];
  const best = hit("w_dark", "best *cart total*");
  const fresh = [best, hit("w_dark", "second *cart total*")];
  find = async ({ query }) => results({ hits: query === "cart" ? old : fresh });
  await open();
  await search("cart");
  if (how === "arrow") await page.press("ArrowDown");
  else await page.point(rows()[1]!);
  expect(active()).toEqual(["second cart total"]);
  await search("cart total");
  expect(active()).toEqual(["best cart total"]);
  await page.press("Enter");
  await page.pass(0);
  expect(did.at(-1)).toEqual({ do: "show", hit: best, words: "cart total" });
});

test.each([[true], [false]])("new results keep the chosen hit only if it is still there (%s)", async (stays) => {
  const old = [hit("w_dark", "*one* two"), hit("w_dark", "*one* and two"), hit("w_dark", "last *one*")];
  const fresh = [hit("w_dark", "first *two*"), hit("w_dark", "second *two*")];
  const chosen = hit("w_dark", "one and *two*", { at: old[1]!.at });
  if (stays) fresh.push(chosen);
  let finish: (r: SearchResults) => void = () => {};
  find = (p) => p.query === "one" ? Promise.resolve(results({ hits: old })) : new Promise((done) => { finish = done; });
  await open();
  await search("one");
  await search("two");
  await page.press("ArrowUp");
  await page.press("ArrowUp");
  expect(active()).toEqual(["one and two"]);
  finish(results({ hits: fresh }));
  await page.pass(0);
  const picked = stays ? chosen : fresh[0]!;
  expect(active()).toEqual([stays ? "one and two" : "first two"]);
  await page.press("Enter");
  await page.pass(0);
  expect(did.at(-1)).toEqual({ do: "show", hit: picked, words: "two" });
});

test("a hit can be pressed, and the pointer marks it", async () => {
  const hits = [hit("w_dark", "one"), hit("w_dark", "two")];
  find = async () => results({ hits });
  await open();
  await search("o");
  await page.point(rows()[1]!);
  expect(active()).toEqual(["two"]);
  await page.click(rows()[1]!);
  await page.pass(0);
  expect(did).toEqual(["closed", `/w/w_dark/chat/${hits[1]!.at}/o`, { do: "show", hit: hits[1], words: "o" }]);
});

test("nothing found is said, and only once the answer is there", async () => {
  await open();
  await page.type(input(), "zebra");
  expect(list().textContent).not.toContain("Nothing found");
  await page.pass(250);
  expect(list().textContent).toBe("Nothing found.");
  // Enter has nothing to take.
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual([]);
});

test("an agent that wasn't searched in full says so below its hits, and those without any are told of at the end", async () => {
  find = async () => results({ hits: [hit("w_dark", "one")], skipped: [{ workspaceId: "w_dark", why: "partial" }, { workspaceId: "w_flaky", why: "stopped" }, { workspaceId: "w_ota", why: "offline" }, { workspaceId: "w_banner", why: "stopped" }], more: 12, tookMs: 2340 });
  await open();
  await search("one");
  // Below the hits of that agent, and what a screen reader is told of its group.
  const group = list().querySelector("[role=group]")!;
  expect(group.children.at(-1)!.textContent).toBe(SKIPPED.partial);
  expect(page.get(`#${group.getAttribute("aria-describedby")}`).textContent).toBe(SKIPPED.partial);
  const left = list().querySelector("div.talk-note")!;
  expect(left.querySelector("b")!.textContent).toBe("Not searched in full");
  expect(left.querySelectorAll("p").map((p) => p.textContent)).toEqual([
    "flaky-test, sale-banner: stopped, so only what was said to the agent and what it said at the end of its turns was searched.",
    "ota-updates: can't be reached right now, so the agent's side wasn't searched.",
  ]);
  expect(list().textContent).toContain("12 more matches weren't shown. Add words to narrow it down.");
  expect(list().textContent).toContain("Searched in 2.3 s.");
});

test("what was found stays, greyed, until there is an answer for the new words", async () => {
  find = async ({ query }) => results({ hits: [hit("w_dark", `for ${query}`)] });
  await open();
  await search("one");
  expect(list().classList.contains("stale")).toBe(false);
  await page.type(input(), "two");
  expect(rows()[0]!.textContent).toContain("for one");
  expect(list().classList.contains("stale")).toBe(true);
  await page.pass(250);
  expect(rows()[0]!.textContent).toContain("for two");
  expect(list().classList.contains("stale")).toBe(false);
});

test("an emptied field has no hits, names none, and Enter does nothing", async () => {
  find = async () => results({ hits: [hit("w_dark", "one"), hit("w_dark", "two")] });
  await open();
  await search("one");
  await page.type(input(), "");
  const nothing = () => {
    expect(rows()).toEqual([]);
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(input().getAttribute("aria-activedescendant")).toBeNull();
    expect(page.get("[role=status]").textContent).toBe("");
    expect(list().textContent).toStartWith("Type words");
  };
  nothing();
  await page.press("Enter");
  await page.pass(1000);
  nothing();
  expect(did).toEqual([]);
  // Nor do they come back with the next words.
  await page.type(input(), "two");
  expect(rows()).toEqual([]);
});

test("an emptied field also forgets why the last search didn't work", async () => {
  find = async () => { throw new Error("no answer"); };
  await open();
  await search("one");
  await page.type(input(), "");
  expect(list().textContent).not.toContain("no answer");
});

test("while newer words are searched, Enter takes no hit of the old ones unless somebody went to it", async () => {
  const hits = [hit("w_dark", "one"), hit("w_dark", "two"), hit("w_dark", "three")];
  find = async () => results({ hits });
  await open();
  await search("o");
  await page.type(input(), "other");
  expect(rows()).toHaveLength(3);
  expect(input().getAttribute("aria-activedescendant")).toBeNull();
  expect(active()).toEqual([]);
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual([]);
  // The arrows start at the ends.
  await page.press("ArrowUp");
  expect(active()).toEqual(["three"]);
  expect(input().getAttribute("aria-activedescendant")).toBe(rows()[2]!.id);
  await page.type(input(), "others");
  await page.press("ArrowDown");
  expect(active()).toEqual(["one"]);
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual(["closed", `/w/w_dark/chat/${hits[0]!.at}/o`, { do: "show", hit: hits[0], words: "o" }]);
});

test("a late answer for words that have changed since is no answer", async () => {
  let late: (r: SearchResults) => void = () => {};
  find = ({ query }) => (query === "one" ? new Promise((done) => { late = done; }) : Promise.resolve(results({ hits: [hit("w_dark", "for two")] })));
  await open();
  await search("one");
  await search("two");
  late(results({ hits: [hit("w_dark", "for one")] }));
  await page.pass(0);
  expect(rows().map((r) => r.querySelector("p")!.textContent)).toEqual(["for two"]);
});

test("why it didn't work is said, and not that nothing was found", async () => {
  find = async () => { throw new Error("Mindhead's server doesn't answer"); };
  await open();
  await search("one");
  expect(list().querySelector("p.bad")!.textContent).toBe("Mindhead's server doesn't answer");
  expect(list().textContent).not.toContain("Nothing found");
});

test("beside an agent the search can be narrowed to its project, or to it alone", async () => {
  await open({ here: "w_dark", initial: "theme" });
  await page.pass(250);
  const scope = () => page.all(".talk-scope [role=radio]").map((b) => `${b.textContent}${b.getAttribute("aria-checked") === "true" ? " *" : ""}`);
  expect(scope()).toEqual(["Everywhere *", "This project", "This agent"]);
  await page.click(page.button("This project"));
  await page.pass(250);
  // The keyboard goes back to the box, to type on.
  expect(page.document.activeElement).toBe(input());
  await page.click(page.button("This agent"));
  await page.pass(250);
  expect(scope()).toEqual(["Everywhere", "This project", "This agent *"]);
  await page.click(page.button("Everywhere"));
  await page.pass(250);
  expect(asked).toEqual([{ query: "theme" }, { query: "theme", projectId: "p_shop" }, { query: "theme", workspaceId: "w_dark" }, { query: "theme" }]);
});

test("without an agent there is nothing to narrow to, and the search of one conversation has only that", async () => {
  await open();
  expect(page.all(".talk-scope")).toEqual([]);
  await open({ here: "w_dark", workspaceId: "w_dark" });
  expect(page.all(".talk-scope")).toEqual([]);
  await search("theme");
  expect(asked).toEqual([{ query: "theme", workspaceId: "w_dark" }]);
});

test("one hit on its own has all of its passage, why it is shown so, and a way to the terminal", async () => {
  await page.show(() => <PassageTab hit={hit("w_dark", "before *theme* after", { kind: "report", passage: [{ text: "All of it: " }, { text: "theme", hit: true }] })} why="It was cut." />);
  expect(page.get(".passage header").textContent).toBe("Agentreport5m");
  expect(page.get(".passage-text").textContent).toBe("All of it: theme");
  expect(page.get(".passage-text mark").textContent).toBe("theme");
  expect(page.text()).toContain("It was cut.");
  expect(page.buttons("Open terminal")).toEqual([]);
  await page.show(() => <PassageTab hit={hit("w_dark", "x")} why="" onTerminal={() => did.push("terminal")} />);
  await page.click(page.button("Open terminal"));
  expect(did).toEqual(["terminal"]);
  const why = (over: Partial<SearchHit>, id = "w_dark") => whyNot(state.workspaces.find((w) => w.id === id)!, hit(id, "x", over));
  expect(why({ kind: "note" })).toContain("wasn't sent");
  expect(why({ at: undefined })).toContain("Nobody knows when");
  expect(why({}, "w_email")).toContain("has no chat to go to");
  expect(why({ find: { terminal: "gone", line: 4, term: "x" } })).toContain("This was on the agent's terminal, which doesn't show it now.");
});

describe("the search of one conversation", () => {
  const hits = ["one", "two", "three"].map((words, i) => hit("w_dark", words, { at: 3000 - i }));
  const count = () => page.all(".talk-nth").map((e) => e.textContent).join();
  const place = (i: number) => `/w/w_dark/chat/${hits[i]!.at}/o`;
  const went = () => did.filter((d) => typeof d === "string");
  beforeEach(() => { history.replaceState(null, ""); find = async () => results({ hits }); });

  test("Enter goes to the next hit and Shift+Enter to the one before, around the ends, and it stays open", async () => {
    await open({ workspaceId: "w_dark" });
    expect(count()).toBe("");
    await search("o");
    expect(count()).toBe("1 of 3");
    // The first is a step for Back. The others take its place.
    for (const [shiftKey, i, how] of [[false, 0, ""], [false, 1, "instead "], [false, 2, "instead "], [false, 0, "instead "], [true, 2, "instead "], [true, 1, "instead "]] as const) {
      did = [];
      expect(await page.press("Enter", { shiftKey })).toBe(false);
      expect(did).toEqual([how + place(i), { do: "show", hit: hits[i], words: "o" }]);
      expect(count()).toBe(`${i + 1} of 3`);
    }
    await page.click(page.button("Next hit"));
    expect(count()).toBe("3 of 3");
    await page.click(page.button("Previous hit"));
    expect(count()).toBe("2 of 3");
    expect(page.document.activeElement).toBe(input());
  });

  test("the list folds so that the chat can be seen, and a screen reader is told so and which hit it is", async () => {
    await open({ workspaceId: "w_dark" });
    await search("o");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    await page.press("Enter");
    expect(list().hasAttribute("hidden")).toBe(true);
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(input().getAttribute("aria-activedescendant")).toBeNull();
    expect(page.get("[role=status]").textContent).toBe("1 of 3. Agent, message: one");
    await page.press("ArrowDown");
    expect(list().hasAttribute("hidden")).toBe(false);
    expect(input().getAttribute("aria-activedescendant")).toBe(rows()[1]!.id);
    // That one is chosen in the list, so Enter takes it and not the one after.
    await page.press("Enter");
    expect(went().at(-1)).toBe(`instead ${place(1)}`);
    await page.type(input(), "on");
    expect(list().hasAttribute("hidden")).toBe(false);
  });

  test("Enter before the answer is there takes the first hit of that answer", async () => {
    await open({ workspaceId: "w_dark" });
    await page.type(input(), "o");
    await page.press("Enter");
    expect(did).toEqual([]);
    await page.pass(250);
    expect(went()).toEqual([place(0)]);
  });

  test("an emptied field leaves Enter and the arrows with nothing to go to", async () => {
    await open({ workspaceId: "w_dark" });
    await search("o");
    await page.type(input(), "");
    await page.press("Enter");
    await page.press("Enter", { shiftKey: true });
    await page.press("ArrowDown");
    await page.pass(1000);
    expect(did).toEqual([]);
    expect(rows()).toEqual([]);
    expect(count()).toBe("");
    expect(input().getAttribute("aria-expanded")).toBe("false");
  });

  test("when there are more than are listed, the count says so", async () => {
    find = async () => results({ hits, more: 5 });
    await open({ workspaceId: "w_dark" });
    await search("o");
    expect(count()).toBe("1 of the newest 3");
  });

  test("where it was left, it opens again with the same words and hit, once", async () => {
    await open({ workspaceId: "w_dark" });
    await search("o");
    await page.press("ArrowDown");
    await page.press("Enter");
    const back: Left[] = [];
    const Back = ({ id }: { id?: string }) => { useLeft(id, (left) => back.push(left)); return null; };
    await page.show(() => <><Back /><Back id="w_metrics" /></>);
    expect(back).toEqual([]);
    await page.show(() => <Back id="w_dark" />);
    expect(back).toEqual([expect.objectContaining({ words: "o", where: "everywhere", workspaceId: "w_dark" })]);
    const [left] = back;
    visits++;
    await page.redraw();
    expect(back).toHaveLength(1);
    find = async () => results({ hits: [hits[1]!, hits[0]!, hits[2]!] });
    await page.show(() => <ConversationSearch workspaceId="w_dark" left={left} onClose={() => {}} />);
    await page.pass(250);
    expect(active()).toEqual(["two"]);
    expect(count()).toBe("1 of 3");
  });
});

describe("what a screen reader is told", () => {
  const chosen = () => input().getAttribute("aria-activedescendant");
  const said = () => page.get("[role=status]").textContent;

  test("the box is a combobox of the list, and names the hit that Enter would take", async () => {
    find = async () => results({ hits: [hit("w_dark", "one"), hit("w_metrics", "three"), hit("w_dark", "two")] });
    await open();
    expect(input().getAttribute("role")).toBe("combobox");
    expect(input().getAttribute("aria-controls")).toBe("talk-list");
    expect(page.get("#talk-list").getAttribute("role")).toBe("listbox");
    // Nothing in it yet.
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(chosen()).toBeNull();
    await search("o");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    const ids = rows().map((r) => r.id);
    expect(new Set(ids).size).toBe(3);
    for (const [key, at] of [["", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowDown", 0], ["ArrowUp", 2]] as const) {
      if (key) await page.press(key);
      expect(chosen()).toBe(ids[at]!);
      expect(rows().map((r) => r.getAttribute("aria-selected"))).toEqual(ids.map((_, i) => String(i === at)));
    }
    expect(rows().every((r) => r.getAttribute("tabindex") === "-1")).toBe(true);
    // The hits of other words are other rows.
    await search("on");
    expect(chosen()).toBe(rows()[0]!.id);
    expect(ids).not.toContain(chosen()!);
  });

  test("the hits are grouped under the names of their agents", async () => {
    find = async () => results({ hits: [hit("w_dark", "one"), hit("w_metrics", "two")] });
    await open();
    await search("o");
    const groups = page.all("#talk-list [role=group]");
    expect(groups.map((g) => page.get(`#${g.getAttribute("aria-labelledby")}`).textContent)).toEqual(["dark-mode", "metrics"]);
    expect(page.get("#talk-list").children.map((e) => e.getAttribute("role"))).toEqual(["group", "group"]);
  });

  test("how much was found is said once it is known", async () => {
    find = async ({ query }) => results(query === "zebra" ? {} : { hits: [hit("w_dark", "one"), hit("w_metrics", "two"), hit("w_dark", "three")], more: query === "many" ? 4 : 0 });
    await open();
    expect(page.get("[role=status]").getAttribute("aria-live")).toBe("polite");
    expect(said()).toBe("");
    await search("o");
    expect(said()).toBe("3 hits in 2 agents");
    // Not while the next answer is on its way.
    await page.type(input(), "zebra");
    expect(said()).toBe("3 hits in 2 agents");
    await page.pass(250);
    expect(said()).toBe("Nothing found");
    await search("many");
    expect(said()).toBe("3 hits in 2 agents, 4 more not shown");
    await page.type(input(), "");
    expect(said()).toBe("");
  });
});

test("the pointer over a heading reaches no hit of what was found before", async () => {
  find = async () => results({ hits: [hit("w_dark", "old")] });
  await open();
  await search("old");
  find = () => new Promise(() => {});
  await search("new");
  await page.point(page.get("#talk-list h4"));
  await page.press("Enter");
  await page.pass(0);
  expect(did).toEqual([]);
  // Over the hit itself is another matter.
  await page.point(rows()[0]!);
  await page.press("Enter");
  await page.pass(0);
  expect(did[0]).toBe("closed");
});
