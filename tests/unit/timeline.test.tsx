import { expect, test } from "bun:test";
import { timelineFixture } from "../../src/demo/timeline.ts";
import { eventId, type ActivityEvent } from "../../src/shared/activity.ts";
import { EventRow } from "../../src/web/views/timeline/event.tsx";
import { eventPaths, filesTouched, filterEntries, groupTurns, mergeEvents, summarise, toEntry } from "../../src/web/views/timeline/model.ts";

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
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
