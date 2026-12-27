import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createDemo } from "../../src/demo/index.ts";
import { serve } from "../../src/server/server.ts";
import { browserTest, startBrowser } from "./browser.ts";
import { timelineFixture } from "../../src/demo/timeline.ts";
import { eventId, page, type ActivityEvent, type ActivityQuery } from "../../src/shared/activity.ts";
import { eventPaths, filesTouched, filterEntries, Follow, groupTurns, mergeEvents, summarise, toEntry, turnTitle } from "../../src/web/views/timeline/model.ts";
import { standIn } from "./fake-store.ts";

standIn();
const { EventRow } = await import("../../src/web/views/timeline/event.tsx");

const events = timelineFixture("checkout-ui", 2_000_000);
const turns = groupTurns(events);

test("groups events in order with prompts before or after the start marker", () => {
  const [setup, completed, between, current] = turns;
  expect(setup?.entries.map(e => e.event.kind)).toEqual(["start"]);
  expect(completed?.prompt?.event).toMatchObject({ text: "Find where checkout charges for pickup." });
  expect(completed?.ms).toBe(85_000);
  expect(completed?.ended).toBe(true);
  expect(completed?.entries.some(e => e.event.kind === "checkpoint")).toBe(true);
  expect(between?.entries[0]?.event.kind).toBe("start");
  expect(current?.prompt?.event).toMatchObject({ text: "Make pickup free and run the checkout tests." });
  expect(current?.ended).toBeUndefined();
  expect(current?.entries.map(e => e.event.kind)).toEqual(["person", "note", "tool", "tool", "checkpoint", "tool"]);
  expect(turns.flatMap(t => t.entries.map(e => e.event.id))).toEqual(events.filter(e => !["turn-start", "turn-end"].includes(e.kind)).map(e => e.id));
});

test("a prompt stays with work that begins two minutes later, past startup and a checkpoint", () => {
  const work = groupTurns([
    { id: "prompt", at: 0, kind: "person", text: "Fix checkout" },
    { id: "start", at: 1000, kind: "start" },
    { id: "checkpoint", at: 2000, kind: "checkpoint", n: 1, text: "Before editing" },
    { id: "begin", at: 120_000, kind: "turn-start" },
    { id: "edit", at: 121_000, kind: "tool", tool: "edit", name: "Edit", title: "src/checkout.ts", input: '{"path":"src/checkout.ts"}', ok: true },
    { id: "test", at: 122_000, kind: "tool", tool: "command", name: "Bash", title: "bun test", input: "", ok: false },
    { id: "end", at: 123_000, kind: "turn-end" },
  ]);
  expect(work).toHaveLength(1);
  expect(turnTitle(work[0]!)).toBe("Fix checkout");
  expect(summarise(work[0]!.entries)).toMatchObject({ commands: 0, edited: 1, tests: 1, failed: 1 });
  expect(filterEntries(work[0]!.entries, { kinds: [], text: "", errors: true })).toHaveLength(1);
});

test("unprompted turns use the Mindhead news or answer that started them", () => {
  const work = groupTurns([
    { id: "prompt", at: 0, kind: "person", text: "Run checkout tests" },
    { id: "first-response", at: 500, kind: "agent", text: "Checkout tests passed." },
    { id: "end", at: 1000, kind: "turn-end" },
    { id: "news", at: 2000, kind: "message", by: "mindhead", text: "Checkout is ready to review.\nOne task is next." },
    { id: "begin", at: 3000, kind: "turn-start" },
    { id: "response", at: 4000, kind: "agent", text: "I'll review the changes." },
    { id: "next", at: 5000, kind: "person", text: "Check pickup too" },
    { id: "end-check", at: 6000, kind: "turn-end" },
    { id: "answer", at: 7000, kind: "answer", by: "person", inboxId: "pickup", text: "Yes, for all orders." },
    { id: "continue", at: 8000, kind: "turn-start" },
  ]);
  expect(work.map(turnTitle)).toEqual(["Run checkout tests", "Checkout is ready to review.", "Check pickup too", "Yes, for all orders."]);
});

test("summarises commands, distinct changed files, recorded line counts, tests and questions", () => {
  expect(summarise(turns[1]!.entries)).toEqual({ commands: 1, edited: 0, added: 0, removed: 0, tests: 1, questions: 1, failed: 1 });
  expect(summarise(turns.at(-1)!.entries)).toEqual({ commands: 0, edited: 2, added: 3, removed: 1, tests: 1, questions: 0, failed: 0 });
  expect(groupTurns(timelineFixture("inventory-sync", 0))).toEqual([]);
  expect(groupTurns(timelineFixture("search-opencode", 2_000_000)).flatMap(t => t.entries)).toHaveLength(2);
});

test("combines kind, error, text, and exact file filters", () => {
  const everything = turns.flatMap(turn => turn.entries);
  const filters = { kinds: [], text: "", errors: false };
  expect(filterEntries(everything, filters)).toBe(everything);
  const failed = filterEntries(everything, { ...filters, kinds: ["tests", "messages"], errors: true, text: "checkout RECEIVED" });
  expect(failed.map(e => e.event.kind)).toEqual(["tool"]);
  expect(filterEntries(everything, { ...filters, kinds: ["tests"], errors: true, text: "checkout absent" })).toEqual([]);
  expect(filterEntries(everything, { ...filters, kinds: ["edits"], file: "src/checkout.ts" })).toHaveLength(2);
  expect(filterEntries(everything, { ...filters, kinds: ["edits"], file: "checkout.ts" })).toHaveLength(0);
  expect(filterEntries(everything, { ...filters, kinds: ["mindhead"], text: "checkpoint 2" }).map(e => e.event.kind)).toEqual(["checkpoint"]);
});

test("indexes each edited path once per successful call, latest change first", () => {
  const files = filesTouched(turns);
  const edits = turns.at(-1)!.entries.filter(e => e.kind === "edits");
  expect(files.map(f => [f.path, f.count, f.at])).toEqual([
    ["src/checkout.ts", 2, edits[1]!.event.at],
    ["tests/fixtures/checkout/international-pickup-with-a-very-long-fixture-name.ts", 1, edits[0]!.event.at],
  ]);
  const event = edits[1]!.event;
  if (event.kind !== "tool") throw new Error("Expected edit");
  expect(eventPaths({ ...event, input: '{"path":"/workspace/src/checkout.ts"}' })).toEqual(["src/checkout.ts"]);
  expect(eventPaths({ ...event, input: '{"path":"../other.ts"}', title: "../other.ts" })).toEqual([]);
  expect(filesTouched(groupTurns([{ ...event, ok: false }]))).toEqual([]);
});

test("an older page and a tool completion can arrive in either order", () => {
  const running = events.at(-1)!;
  if (running.kind !== "tool") throw new Error("Expected running test");
  const done = { ...running, ok: true, updatedAt: running.at + 12, ms: 12, output: "Passed" };
  const older: ActivityEvent = { at: 1, id: eventId(1, "p"), kind: "person", text: "Go on" };
  expect(mergeEvents(mergeEvents([running], [done]), [older, running])).toEqual([older, done]);
  expect(mergeEvents(mergeEvents([running], [older]), [done])).toEqual([older, done]);
});

test("an event that is written late is found, once, and nothing changes when nothing is new", () => {
  const said = (at: number, key = "said"): ActivityEvent => ({ id: eventId(at, key), at, kind: "agent", text: `${key} ${at}` });
  const server = [said(10_000), said(20_000)];
  const follow = new Follow();
  let shown: readonly ActivityEvent[] = [];
  let reads = 0;
  const look = () => {
    for (let more = true; more;) {
      const got = page(server, { cursor: follow.cursor, limit: 100 }, "full");
      shown = mergeEvents(shown, got.events);
      more = follow.took(got);
      if (++reads > 50) throw new Error("It doesn't come to an end");
    }
  };
  look();
  const before = shown;
  look();
  expect(shown).toBe(before);
  // Later than the newest one, with a time before it.
  server.push(said(17_000, "late"));
  look();
  expect(shown.map(e => e.at)).toEqual([10_000, 17_000, 20_000]);
  // Also among more than fit on a page.
  for (let i = 0; i < 350; i++) server.push(said(21_000 + i));
  look();
  server.push(said(21_100, "late"), said(21_340, "late"));
  look();
  expect(shown).toHaveLength(355);
  expect(new Set(shown.map(e => e.id)).size).toBe(355);
  reads = 0;
  look();
  expect(reads).toBeLessThan(6);
});

test("renders every activity and tool kind with text and a time", () => {
  const cases = [
    "Agent started", "Your message", "Turn started", "Search", "Read", "Web search", "Helper", "Plan", "Tool",
    "Command", "Test run", "Agent message", "Thinking", "Question", "Answer", "Report", "Turn ended",
    "Checkpoint", "Restored checkpoint", "Request to publish", "Published branch", "Task", "Agent signed out",
    "Agent exited", "File note", "Edit", "Mindhead message",
  ];
  const seen = new Set<string>();
  const actions = { openFile() {}, restore() {} };
  for (const event of [...events, ...timelineFixture("search-opencode", 2_000_000)]) {
    const html = renderToStaticMarkup(<EventRow entry={toEntry(event)} {...actions} />);
    expect(html).toContain("<time");
    for (const word of cases) if (html.includes(`<b>${word}</b>`)) seen.add(word);
  }
  expect(seen).toEqual(new Set(cases));
  const html = renderToStaticMarkup(<EventRow entry={toEntry({ id: "x", at: 1, kind: "person", text: "<script>bad()</script>" })} {...actions} />);
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
});

browserTest("Files touched says when a page is missing and Load all adds its file", async () => {
  const edit = (at: number, path: string): ActivityEvent => ({
    id: eventId(at, path), at, kind: "tool", tool: "edit", name: "Edit", title: path, input: JSON.stringify({ path }), ok: true,
  });
  const now = Date.now();
  const history = [
    edit(now - 86_400_000, "src/old.ts"),
    ...Array.from({ length: 199 }, (_, i): ActivityEvent => ({
      at: now - 200 + i, id: eventId(now - 200 + i, "note"), kind: "agent", text: "Working on checkout.",
    })),
    edit(now, "src/new.ts"),
  ];

  const browser = await startBrowser();
  try {
    const demo = createDemo();
    demo.api = { ...demo.api, "activity.list": (query: ActivityQuery) => page(history, query, "full") };
    const server = await serve({ port: 0, demo });
    try {
      const tab = await browser.open(`${server.info.url}/#/w/w_dark/timeline`);
      const button = (label: string) => `[...document.querySelectorAll("button")].find(el => el.textContent === ${JSON.stringify(label)})`;
      await tab.until(`!!${button("Files touched")}`);
      await tab.run(`${button("Files touched")}.click()`);
      const dialog = `document.querySelector('dialog[open][aria-label="Files touched"]')`;
      const words = () => tab.run<string>(`${dialog}.textContent`);
      expect(await words()).toContain("From the last 1 turn. Older activity isn't loaded.");
      expect(await words()).toContain("src/new.ts");
      expect(await words()).not.toContain("src/old.ts");

      await tab.run(`${button("Load all")}.click()`);
      await tab.until(`${dialog}.textContent.includes("src/old.ts")`);
      expect(await words()).toContain("src/new.ts");
      expect(await words()).not.toContain("Older activity isn't loaded.");
      await tab.close();
    } finally {
      server.stop();
    }
  } finally {
    browser.stop();
  }
}, 30_000);

test("a prompt within a turn splits the elapsed time at the prompt", () => {
  const turns = groupTurns([
    { id: "start", at: 0, kind: "turn-start" },
    { id: "first", at: 0, kind: "person", text: "first" },
    { id: "second", at: 20000, kind: "person", text: "also this" },
    { id: "end", at: 60000, kind: "turn-end", ms: 60000 },
  ]);
  expect(turns.map(t => [t.ended, t.ms])).toEqual([[true, 20000], [true, 40000]]);
});
