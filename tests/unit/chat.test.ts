import { expect, test } from "bun:test";
import { eventId, page, type ActivityEvent, type ActivityPage } from "../../src/shared/activity.ts";
import { Conversation, type Read } from "../../src/web/views/chat/conversation.ts";
import { type Block, filePath, type Inline, parseInline, parseMarkdown, safeHref } from "../../src/web/views/chat/markdown.ts";
import { anchorAt, isAtEnd, offsets, rowAt, topFor, visible, wantsOlder } from "../../src/web/views/chat/scroll.ts";
import { commandOf, editOf, fileOf, inputOf, outputOf } from "../../src/web/views/chat/steps.ts";
import { groupTurns, type Row, rowsOf, sameRow, sender, shownSteps, type Step, summarize, withoutTwins } from "../../src/web/views/chat/turns.ts";

// ── Markdown ─────────────────────────────────────────────────────────────

const plain = (parts: Inline[]): string => parts.map((p) => ("children" in p ? plain(p.children) : p.text)).join("");
const only = (text: string) => { const all = parseMarkdown(text); expect(all).toHaveLength(1); return all[0]!; };

test("marks inside a line", () => {
  expect(parseInline("a **b *c*** `d*e*` ~~f~~")).toEqual([
    { type: "text", text: "a " },
    { type: "strong", children: [{ type: "text", text: "b " }, { type: "em", children: [{ type: "text", text: "c" }] }] },
    { type: "text", text: " " }, { type: "code", text: "d*e*" }, { type: "text", text: " " },
    { type: "del", children: [{ type: "text", text: "f" }] },
  ]);
  // Names and sums are left alone, and so is what is never closed.
  for (const text of ["snake_case_name", "2 * 3 * 4", "**open", "`open", "[a]("])
    expect(parseInline(text), text).toEqual([{ type: "text", text }]);
  expect(parseInline("\\*not\\*")).toEqual([{ type: "text", text: "*not*" }]);
  expect(parseInline("`` a`b ``")).toEqual([{ type: "code", text: "a`b" }]);
});

test("links lead to the web, or to a file of the workspace", () => {
  expect(parseInline("see https://a.example/x_(y). Or")).toEqual([{ type: "text", text: "see " }, { type: "link", href: "https://a.example/x_(y)", children: [{ type: "text", text: "https://a.example/x_(y)" }] }, { type: "text", text: ". Or" }]);
  expect(parseInline("[the **docs**](https://a.example 'title')")).toMatchObject([{ type: "link", href: "https://a.example/" }]);
  expect(parseInline("[here](src/a.ts#L12-L20)")).toMatchObject([{ type: "file", path: "src/a.ts", line: 12 }]);
  expect(parseInline("[here](/workspace/src/a.ts:3:14)")).toMatchObject([{ type: "file", path: "src/a.ts", line: 3 }]);
  expect(["src/a.ts", "src/a.ts:0", "src/a.ts:5-9"].map(filePath)).toEqual([{ path: "src/a.ts" }, { path: "src/a.ts" }, { path: "src/a.ts", line: 5 }]);
  // A picture would be fetched from wherever the agent says.
  expect(parseInline("![cat](https://a.example/cat.png)")).toMatchObject([{ type: "link", href: "https://a.example/cat.png" }]);
});

test("a link can't run anything, however it is written", () => {
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)", "\x01javascript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "file:///etc/passwd", "blob:https://x/y", "//evil.example/x", "#/settings", "?x"]) {
    expect(safeHref(bad), bad).toBeUndefined();
    expect(filePath(bad), bad).toBeUndefined();
    const parts = parseInline(`[click](${bad})`);
    expect(parts.some((p) => p.type === "link" || p.type === "file"), bad).toBe(false);
  }
  for (const bad of ["../../etc/passwd", "/etc/passwd", "~/.ssh/id", "a/../../b", "%2e%2e/x", ""]) expect(filePath(bad), bad).toBeUndefined();
  // Links don't nest.
  expect(JSON.stringify(parseInline("[a [b](https://b.example) c](https://a.example)")).match(/"link"/g)?.length).toBe(1);
});

test("HTML is text", () => {
  const text = `<img src=x onerror=alert(1)> <script>alert(1)</script>`;
  expect(only(text)).toEqual({ type: "p", children: [{ type: "text", text }] });
});

test("blocks", () => {
  const all = parseMarkdown("# One\ntext\nmore\n\n```ts title\nconst a = 1;\n\n  # not a heading\n```\n---\n> quoted\n> - in it\n\n| a | b |\n|:--|--:|\n| 1 | `x|y` |\n| 2 |\n");
  expect(all.map((b) => b.type)).toEqual(["heading", "p", "code", "hr", "quote", "table"]);
  expect(all[2]).toEqual({ type: "code", lang: "ts", text: "const a = 1;\n\n  # not a heading" });
  expect((all[4] as Extract<Block, { type: "quote" }>).children.map((b) => b.type)).toEqual(["p", "list"]);
  const table = all[5] as Extract<Block, { type: "table" }>;
  expect(table.align).toEqual(["left", "right"]);
  // A short row is filled up, so that every row has as many cells.
  expect(table.rows.map((r) => r.map(plain))).toEqual([["1", "x|y"], ["2", ""]]);
  // The agent is still writing it.
  expect(only("```sh\nls")).toEqual({ type: "code", lang: "sh", text: "ls" });
});

test("lists", () => {
  const list = only("- one\n  goes on\n  - inner\n    ```\n    code\n    ```\n- [x] two\n\n- [ ] three") as Extract<Block, { type: "list" }>;
  expect(list.items.map((i) => i.done)).toEqual([undefined, true, false]);
  expect(list.items[0]!.children.map((b) => b.type)).toEqual(["p", "list"]);
  expect((list.items[0]!.children[1] as typeof list).items[0]!.children[1]).toEqual({ type: "code", lang: "", text: "code" });
  expect(only("3. a\n4. b")).toMatchObject({ type: "list", ordered: true, start: 3 });
  expect(parseMarkdown("- a\n\ntext").map((b) => b.type)).toEqual(["list", "p"]);
  expect(only("It was in\n1986. A year.")).toMatchObject({ type: "p" });
});

test("text made to be slow or deep is read all the same, soon", () => {
  const n = 40_000;
  const nasty = ["*a ", "**a ", "_a ", "[", "[a](", "`", "` `` ", "<h", "\\", "~~a ", "![", "*_", "> ", "- ", "|", "|-", "  - ", "#", "``` ", "1. ", "https://", "(", "a*b_c`d["].map((s) => s.repeat(Math.ceil(n / s.length)));
  nasty.push("> ".repeat(500) + "x", Array.from({ length: 300 }, (_, i) => `${" ".repeat(i * 2)}- x`).join("\n"), "*".repeat(n), "-\n".repeat(n / 2), "a|b\n-|-\n" + "|\n".repeat(n / 2));
  for (const text of nasty) {
    const began = performance.now();
    parseMarkdown(text);
    expect(performance.now() - began, JSON.stringify(text.slice(0, 12))).toBeLessThan(1500);
  }
});

// ── Turns ────────────────────────────────────────────────────────────────

let n = 0;
type Rest = Record<string, unknown>;
const ev = (kind: ActivityEvent["kind"], rest: Rest = {}, at = ++n * 1000): ActivityEvent => ({ id: eventId(at, `${kind}${++n}`), at, session: "s", kind, ...rest }) as unknown as ActivityEvent;
const tool = (kind: string, rest: Rest = {}) => ev("tool", { tool: kind, name: kind, title: kind, input: "{}", ok: true, output: "", ...rest }) as Step;

test("a turn is what was said and everything done about it", () => {
  const events = [
    ev("person", { text: "hi" }), ev("start"), ev("turn-start"), ev("agent", { text: "hello" }), ev("turn-end", { ms: 5 }), ev("checkpoint", { n: 1, text: "" }), ev("agent", { text: "one more" }),
    // Codex starts its turn before the message, Claude after it. Two messages at once are one turn.
    ev("turn-start"), ev("person", { text: "a" }), ev("message", { by: "mindhead", text: "b" }), ev("agent", { text: "c" }),
  ];
  expect(groupTurns(events).map((t) => t.events.length)).toEqual([7, 4]);
  expect(groupTurns([])).toEqual([]);
  const rows = rowsOf(groupTurns(events), false);
  expect(rows.map((r) => r.type)).toEqual(["said", "marks", "text", "marks", "text", "said", "said", "text"]);
  expect(rows.filter((r) => r.type === "said").map((r) => r.type === "said" && r.first)).toEqual([true, true, false]);
});

test("steps in a row are one row, and only the last is still going on", () => {
  const events = [tool("read"), tool("command"), ev("thinking", { length: 3 }), tool("command"), ev("agent", { text: "x" }), tool("edit", { ok: undefined })];
  const rows = rowsOf(groupTurns(events), true);
  expect(rows.map((r) => (r.type === "steps" ? [r.steps.length, r.live] : r.type))).toEqual([[3, false], "text", [1, true]]);
  expect(rowsOf(groupTurns(events), false).some((r) => r.type === "steps" && r.live)).toBe(false);
  expect(summarize([tool("read"), tool("command"), tool("command"), tool("search")])).toBe("Ran 2 commands, read 1 file, searched once");
  const five = [1, 2, 3, 4, 5].map(() => tool("read"));
  expect(shownSteps(five.slice(0, 3), false, false)).toMatchObject({ folded: false });
  expect(shownSteps(five, false, false)).toEqual({ steps: [], folded: true });
  expect(shownSteps(five, true, false)).toEqual({ steps: five.slice(-3), folded: true });
  expect(shownSteps(five, false, true)).toEqual({ steps: five, folded: false });
});

test("an answer goes to its question, or stands alone while that isn't loaded", () => {
  const asked = ev("question", { inboxId: "i1", by: "agent", text: "?" });
  const answer = ev("answer", { inboxId: "i1", by: "person", text: "!" });
  expect(rowsOf(groupTurns([asked, ev("agent", { text: "meanwhile" }), answer]), false)).toMatchObject([{ type: "asked", answer: { text: "!" }, ids: [asked.id, answer.id] }, { type: "text" }]);
  expect(rowsOf(groupTurns([answer]), false)).toMatchObject([{ type: "answer" }]);
});

test("what is known twice is shown once", () => {
  const written = (kind: "agent" | "person", text: string, at: number) => ev(kind, { text }, at);
  const held = (kind: ActivityEvent["kind"], rest: Rest, at: number) => ({ ...ev(kind, rest, at), session: undefined }) as ActivityEvent;
  const last = held("agent", { text: "Done.  All good." }, 61_000);
  expect(withoutTwins([written("agent", "Done. All good.", 60_000), last])).toEqual([last]);
  const told = held("message", { by: "mindhead", text: "[Mindhead] news" }, 60_000);
  expect(withoutTwins([told, written("person", "[Mindhead] news", 60_500)])).toEqual([told]);
  // Said again, or much later: that is another one.
  expect(withoutTwins([written("agent", "Done.", 60_000), written("agent", "Done.", 61_000), held("agent", { text: "Done." }, 62_000)])).toHaveLength(2);
  expect(withoutTwins([written("agent", "Done.", 60_000), held("agent", { text: "Done." }, 600_000)])).toHaveLength(2);
  // The controller's own mark for the same end of a turn.
  expect(withoutTwins([ev("turn-end", { ms: 5 }, 60_000), held("turn-end", { ms: 6 }, 61_000), held("turn-end", { ms: 7 }, 600_000)]).map((e) => e.at)).toEqual([60_000, 600_000]);
  expect(sender(ev("person", { text: "[Mindhead] news" }) as never)).toBe("mindhead");
  expect(sender(ev("person", { text: "news of [Mindhead]" }) as never)).toBe("person");
});

test("a row that shows the same is the same", () => {
  const events = [tool("read"), tool("read")];
  const [a, b] = [rowsOf(groupTurns(events), true)[0]!, rowsOf(groupTurns(events), true)[0]!];
  expect(sameRow(a, b)).toBe(true);
  expect(sameRow(a, rowsOf(groupTurns(events), false)[0]!)).toBe(false);
  expect(sameRow(a, rowsOf(groupTurns([events[0]!, { ...events[1]!, ok: false } as ActivityEvent]), true)[0]!)).toBe(false);
});

// ── Steps ────────────────────────────────────────────────────────────────

test("what a step was about, in the words of each harness", () => {
  expect(fileOf(tool("read", { input: '{"file_path":"/workspace/src/a.ts"}' }))).toBe("src/a.ts");
  expect(fileOf(tool("read", { title: "src/b.ts", input: '{"file_pa' }))).toBe("src/b.ts");
  expect(fileOf(tool("read", { title: "/etc/passwd" }))).toBeUndefined();
  expect(fileOf(tool("command", { title: "src/b.ts" }))).toBeUndefined();
  expect(commandOf(tool("command", { input: '{"command":"a\\nb"}' }))).toBe("a\nb");
  expect(commandOf(tool("command", { input: '{"cmd":"ls"}' }))).toBe("ls");
  expect(commandOf(tool("command", { input: "ls -l" }))).toBe("ls -l");
  expect(commandOf(tool("command", { title: "cut off", input: '{"command":"cut of' }))).toBe("cut off");
  expect(inputOf(tool("other", { input: '{"a":"x","b":[1]}' }))).toBe("a: x\nb: [1]");
  expect(inputOf(tool("other", { input: "{}" }))).toBe("");
  expect(outputOf(tool("command", { output: "[32mok[0m a[1] [x]\n\n" }))).toBe("ok a[1] [x]");
});

test("an edit becomes a change, from lines or from a patch", () => {
  const lines = editOf(tool("edit", { title: "src/a.ts", diff: "-a\n+b\n+c" }));
  expect(lines).toMatchObject([{ path: "src/a.ts", additions: 2, deletions: 1, hunks: [{ lines: [{ kind: "del", text: "a" }, { kind: "add", text: "b" }, { kind: "add", text: "c" }] }] }]);
  const patch = editOf(tool("edit", { title: "a", diff: "*** Begin Patch\n*** Update File: a.ts\n@@ fn()\n x\n-y\n+z\n@@\n+q\n*** Add File: b.ts\n+new\n*** End Patch\n" }));
  expect(patch.map((f) => [f.path, f.status, f.additions, f.deletions, f.hunks.length])).toEqual([["a.ts", "modified", 2, 1, 2], ["b.ts", "added", 1, 0, 1]]);
  expect(patch[0]!.hunks[0]!.header).toBe("fn()");
  expect(editOf(tool("edit"))).toEqual([]);
});

// ── Scrolling ────────────────────────────────────────────────────────────

const row = (id: number, ...more: number[]): Row => ({ type: "answer", key: `r${id}`, ids: [id, ...more].map(String), event: {} as never });
const rows = Array.from({ length: 1000 }, (_, i) => row(i));
const heights = new Map(rows.map((r) => [r.key, 100]));

test("only the rows near the visible part are drawn", () => {
  const tops = offsets(rows, heights);
  expect(tops.at(-1)).toBe(100_000);
  expect([rowAt(tops, -5), rowAt(tops, 99), rowAt(tops, 100), rowAt(tops, 1e9)]).toEqual([0, 0, 1, 999]);
  expect(visible(tops, 50_000, 800)).toEqual([493, 516]);
  // Before anything was scrolled: the end.
  expect(visible(tops, Infinity, 800)).toEqual([985, 1000]);
  expect(visible(tops, 0, 800)[0]).toBe(0);
  expect(visible([0], 0, 800)).toEqual([0, 0]);
  expect(isAtEnd(99_200, 800, 100_000)).toBe(true);
  expect(isAtEnd(99_000, 800, 100_000)).toBe(false);
});

test("what is read stays in its place when older rows come in above", () => {
  const some = rows.slice(500, 600);
  const anchor = anchorAt(some, offsets(some, heights), 230)!;
  expect(anchor).toEqual({ id: "502", by: -30 });
  // A row below grows, and a hundred come in above.
  const more = rows.slice(400, 700);
  expect(topFor(anchor, more, offsets(more, heights))).toBe(10_230);
  // Older steps joined the row at its front: it has another key, and is still found.
  const joined = [row(480, 501, 502), ...rows.slice(503, 600)];
  expect(topFor(anchor, joined, offsets(joined, heights))).toBe(30);
  // Above the first row, one stays above it.
  expect(topFor(anchorAt(some, offsets(some, heights), -39)!, some, offsets(some, heights))).toBe(-39);
  expect(topFor({ id: "gone", by: 0 }, more, offsets(more, heights))).toBeUndefined();
  expect([wantsOlder(100, true, false), wantsOlder(100, false, false), wantsOlder(100, true, true), wantsOlder(5000, true, false)]).toEqual([true, false, false, false]);
});

// ── Following along ──────────────────────────────────────────────────────

/** A server with this record, that counts what it is asked. */
function served(count: number) {
  const events: ActivityEvent[] = Array.from({ length: count }, (_, i) => ({ id: eventId(1000 + i, "e"), at: 1000 + i, session: "s", kind: "agent", text: `${i}` }));
  const state = { events, coverage: "full" as ActivityPage["coverage"], asked: 0, now: 1000 };
  const read: Read = async (q) => { state.asked++; return structuredClone(page(state.events, q, state.coverage)); };
  return { state, talk: new Conversation(read, () => state.now) };
}
const texts = (events: ActivityEvent[]) => events.map((e) => ("text" in e ? e.text : e.kind));

test("the newest part first, then older ones, until there are none", async () => {
  const { state, talk } = served(250);
  expect(talk.asked).toBe(false);
  const first = await talk.poll();
  expect([first.events.length, first.more, texts(first.events).at(-1)]).toEqual([100, true, "249"]);
  // Asked for twice while it is under way, it is read once.
  await Promise.all([talk.older(), talk.older()]);
  expect(state.asked).toBe(2);
  await talk.older();
  expect([talk.snapshot.events.length, talk.snapshot.more]).toEqual([250, false]);
  await talk.older();
  expect(state.asked).toBe(3);
  expect(texts(talk.snapshot.events)).toEqual(state.events.map((_, i) => `${i}`));
});

test("a look brings what is new and what changed, and leaves the rest as it is", async () => {
  const { state, talk } = served(10);
  const before = (await talk.poll()).events;
  expect((await talk.poll()).events).toBe(before);
  state.events[9] = { ...state.events[9]!, updatedAt: 9000, text: "changed" } as ActivityEvent;
  // Written down late: its time is before the newest that is known.
  state.events.push({ ...state.events[0]!, id: eventId(1005, "late"), at: 1005, text: "late" } as ActivityEvent);
  const after = (await talk.poll()).events;
  expect(texts(after)).toContain("late");
  expect(texts(after).at(-1)).toBe("changed");
  expect(after[0]).toBe(before[0]!);
  // Far more than fits in one answer.
  for (let i = 0; i < 350; i++) state.events.push({ ...state.events[0]!, id: eventId(20_000 + i * 100, "n"), at: 20_000 + i * 100, text: `n${i}` } as ActivityEvent);
  expect((await talk.poll()).events).toHaveLength(361);
});

test("after a long time away it starts over instead of leaving a hole", async () => {
  const { state, talk } = served(50);
  await talk.poll();
  state.now += 10 * 60_000;
  for (let i = 0; i < 500; i++) state.events.push({ ...state.events[0]!, id: eventId(90_000 + i, "n"), at: 90_000 + i, text: `n${i}` } as ActivityEvent);
  const { events, more } = await talk.poll();
  expect([events.length, more, texts(events)[0]]).toEqual([100, true, "n400"]);
  // Not much happened: what was there stays.
  state.now += 10 * 60_000;
  await talk.older();
  state.events.push({ ...state.events[0]!, id: eventId(95_000, "n"), at: 95_000, text: "last" } as ActivityEvent);
  expect((await talk.poll()).events).toHaveLength(201);
});

test("when the transcript can be read again, what it had is there", async () => {
  const { state, talk } = served(30);
  const all = state.events;
  state.events = all.slice(28);
  state.coverage = "messages";
  expect(await talk.poll()).toMatchObject({ coverage: "messages", more: false });
  state.events = all;
  state.coverage = "full";
  const full = await talk.poll();
  expect([full.coverage, full.events.length]).toEqual(["full", 30]);
  // It is away for a moment, and nothing is lost by that.
  state.coverage = "messages";
  state.events = all.slice(28);
  expect((await talk.poll()).events).toHaveLength(30);
  state.coverage = "full";
  state.events = all;
  expect((await talk.poll()).events).toHaveLength(30);
});

test("a server that says there is more but has nothing isn't asked forever", async () => {
  let asked = 0;
  const talk = new Conversation(async (q) => { asked++; return { events: q.before || q.cursor ? [] : [{ id: eventId(1, "a"), at: 1, kind: "start" }], cursor: "0", more: true, coverage: "full" }; });
  await talk.poll();
  await talk.poll();
  await talk.older();
  await talk.older();
  expect(talk.snapshot.more).toBe(false);
  expect(asked).toBeLessThan(6);
});

test("a timeout keeps the full view and cursor until the missing steps arrive", async () => {
  const requests: (string | undefined)[] = [];
  const talk = new Conversation(async q => {
    requests.push(q.cursor);
    if (requests.length === 2) return { events: [], cursor: eventId(90000, "later"), coverage: "messages", why: "not-answering", more: false };
    const at = requests.length * 10000;
    return { events: [{ at, id: eventId(at, "start"), kind: "start" }], cursor: eventId(at, "a"), coverage: "full", more: false };
  });
  const first = await talk.poll();
  expect(await talk.poll()).toMatchObject({ ...first, why: "not-answering" });
  const recovered = await talk.poll();
  expect(recovered.why).toBeUndefined();
  expect(recovered.events).toHaveLength(2);
  expect(requests[2]).toBe(requests[1]);
});

test("a chat link reaches back a bounded number of pages at a time", async () => {
  const { talk, state } = served(2100);
  expect(await talk.reach(-120000, () => true)).toBe("more");
  expect(state.asked).toBeLessThanOrEqual(11);
  expect(talk.snapshot.events.length).toBeLessThanOrEqual(1100);
  expect(await talk.reach(-120000, () => true)).toBe("done");
  expect(talk.snapshot.events.length).toBe(2100);
});
