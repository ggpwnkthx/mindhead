import { standIn } from "./fake-store.ts";
import { expect, test } from "bun:test";
import type { ActivityEvent, ActivityReason } from "../../src/shared/activity.ts";
import type { InboxItem, Workspace } from "../../src/shared/types.ts";

// As in queue-web.test.tsx: the page's store is a stand-in.
let inbox: Partial<InboxItem>[] = [];
const w = { id: "w1", name: "api", state: "running", agent: { state: "working", since: 1 }, terminals: [], ports: [] } as unknown as Workspace;
const lead = { ...w, id: "w0", name: "lead", role: "orchestrator" } as Workspace;
standIn({
  useApp: () => ({ inbox, harnesses: [{ id: "opencode", name: "OpenCode" }], workspaces: [lead, w], templates: [], commands: [], projects: [], tasks: [], queued: {}, forwards: [] }),
  statusOf: (x: Workspace) => (x.state === "stopped" ? "stopped" : "working"), ago: () => "5m", since: () => "Working for 5m",
});

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { RowView, TalkContext } = await import("../../src/web/views/chat/rows.tsx");
const { Markdown, nameFor } = await import("../../src/web/views/chat/text.tsx");
const { quoted } = await import("../../src/web/views/chat/composer.ts");
const { Conversation, conversationOf } = await import("../../src/web/views/chat/conversation.ts");
const { Chat, chatFind } = await import("../../src/web/views/chat.tsx");
const { groupTurns, rowsOf } = await import("../../src/web/views/chat/turns.ts");

let n = 0;
const ev = (kind: ActivityEvent["kind"], rest: object = {}) => ({ id: `e${++n}`, at: 1, session: "s", kind, ...rest }) as unknown as ActivityEvent;
const tool = (kind: string, rest: object = {}) => ev("tool", { tool: kind, name: kind, title: "x", input: "{}", ok: true, output: "", ...rest });
function show(events: ActivityEvent[], { open = false, working = false } = {}): string {
  const context = { w, isOpen: () => open, setOpen: () => {} };
  return renderToStaticMarkup(<TalkContext value={context}>{rowsOf(groupTurns(events), working).map((row) => <RowView key={row.key} row={row} />)}</TalkContext>).replace(/<svg.*?<\/svg>/gs, "");
}
const md = (text: string) => renderToStaticMarkup(<Markdown id="w1" text={text} />).replace(/<svg.*?<\/svg>/gs, "");

test("nothing an agent writes becomes an element of its own", () => {
  const html = md('<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n[a](javascript:alert(1)) ![p](https://e.example/p.png)\n\n```html\n<iframe src="x"></iframe>\n```\n\n| <b>a</b> |\n| --- |\n| <style>*{}</style> |');
  for (const tag of ["<img", "<script", "<iframe", "<style", "<b>", 'href="javascript']) expect(html).not.toContain(tag);
  expect(html).toContain("&lt;script&gt;");
  const link = md("[words](https://a.example/x)");
  expect(link).toContain('href="https://a.example/x"');
  expect(link).toContain('target="_blank" rel="noopener noreferrer"');
  // Where it really goes shows, whatever the words say.
  expect(link).toContain('title="https://a.example/x"');
});

test("code has its colours, and a button to copy it", () => {
  const html = md("```typescript\nconst a = 1;\n```");
  expect(html).toContain('<span class="tok-keyword">const</span>');
  expect(html).toContain('aria-label="Copy the code"');
  expect(md("```diff\n-a\n+b\n```")).toContain('class="add"');
  expect(["bash", "Dockerfile", "c++", "src/a.rs", ""].map(nameFor)).toEqual(["x.sh", "Dockerfile", "x.cpp", "src/a.rs", "x."]);
  // A path in backticks opens the file; other code doesn't.
  expect(md("`src/a.ts:12`")).toContain('title="Open src/a.ts, line 12"');
  expect(md("`a.b` `and/or` `/etc/x.conf`")).not.toContain("<button");
});

test("who said it can be told apart", () => {
  const person = show([ev("person", { text: "**hi** <b>" })]);
  expect(person).toContain('data-by="person" aria-label="You"');
  // What the person typed stays as it was typed.
  expect(person).toContain("<p>**hi** &lt;b&gt;</p>");
  const mindhead = show([ev("message", { by: "mindhead", text: "[Mindhead] It is **done**." })]);
  expect(mindhead).toContain('data-by="mindhead" aria-label="Mindhead"');
  expect(mindhead).toContain("It is <strong>done</strong>.");
  expect(show([ev("person", { text: "[Mindhead] news" })])).toContain('data-by="mindhead"');
  expect(show([ev("message", { by: "agent", text: "do it" })])).toContain('aria-label="Another agent"');
  expect(show([ev("agent", { text: "# Done" })])).toContain('<h3 class="level-1">Done</h3>');
  expect(show([ev("person", { text: "line\n".repeat(40) })])).toContain("Show all of it");
});

test("a command, with what it printed once it is open", () => {
  const e = tool("command", { title: "bun test", input: '{"command":"bun test"}', output: "1 failed <x>", ok: false, ms: 2400 });
  const shut = show([e]);
  expect(shut).toContain('aria-expanded="false"');
  expect(shut).toContain("bun test");
  expect(shut).toContain('aria-label="Failed"');
  expect(shut).toContain("2s");
  expect(shut).not.toContain("1 failed");
  const open = show([e], { open: true });
  expect(open).toContain("1 failed &lt;x&gt;");
  expect(open).toContain("Output");
  expect(show([tool("command", { output: "" })], { open: true })).toContain("It said nothing.");
  expect(show([tool("command", { output: "x".repeat(8000) })], { open: true })).toContain("Only the first part is shown.");
});

test("a step without an outcome is going on, or nobody knows", () => {
  const e = tool("command", { ok: undefined, output: undefined });
  expect(show([e], { working: true })).toContain('aria-label="At it"');
  expect(show([e])).toContain('aria-label="Unknown"');
  expect(show([e], { open: true })).toContain("How it ended wasn&#x27;t recorded.");
});

test("a file that was read is a link, an edit a small change", () => {
  const read = show([tool("read", { title: "/workspace/src/a.ts" })]);
  expect(read).toContain('title="Open src/a.ts"');
  expect(show([tool("read", { title: "/etc/hosts" })])).not.toContain('title="Open');
  const edit = show([tool("edit", { title: "src/a.ts", diff: "-const a = 1\n+const a = 2", added: 1, removed: 1, output: "ok" })], { open: true });
  expect(edit).toContain("<ins>+1</ins><del>−1</del>");
  expect(edit).toContain('class="del"');
  expect(edit).toMatch(/class="[^"]*changed">2</);
  // What the change says already isn't said again.
  expect(edit).not.toContain("Output");
});

test("many steps are one line, with what failed", () => {
  const html = show([tool("read"), tool("read"), tool("command", { ok: false }), tool("web"), tool("helper"), tool("plan"), tool("other"), tool("search")]);
  expect(html).toContain("Read 2 files, ran 1 command, looked on the web once, started 1 helper, updated its plan once, used 1 other tool, searched once");
  expect(html).toContain("1 failed");
  expect(html).not.toContain("<li");
  expect(show([1, 2, 3, 4, 5].map(() => tool("read")), { working: true }).match(/<li/g)).toHaveLength(3);
});

test("a question is shown as it was said, and answered elsewhere", () => {
  const e = ev("question", { inboxId: "i1", by: "agent", text: "Which **one**?" });
  inbox = [{ id: "i1", workspaceId: "w1", kind: "ask", to: "user", body: "Which one?" }];
  const open = show([e]);
  // Its sign says that it waits. The box for the answer is the bar's, and there is only that one.
  expect(open).toContain('aria-label="Needs you"');
  for (const no of ["<form", "<input", "<button type=\"submit", ">Answer</button>"]) expect(open).not.toContain(no);
  expect(open).toContain("The agent asks");
  // For the orchestrator: there is nothing for a person to do.
  inbox = [{ id: "i1", workspaceId: "w1", kind: "ask", to: "w0", body: "Which one?" }];
  expect(show([e])).toContain("It is for the orchestrator to answer.");
  expect(show([e])).not.toContain("<form");
  inbox = [{ id: "i1", workspaceId: "w1", kind: "ask", to: "w0", body: "", answeredAt: 5, answer: "The first.", answeredBy: "agent" }];
  const answered = show([e]);
  expect(answered).toContain("The orchestrator answered");
  expect(answered).toContain("The first.");
  expect(answered).not.toContain("<form");
  // The inbox has forgotten it; the record hasn't.
  inbox = [];
  expect(show([e, ev("answer", { inboxId: "i1", by: "person", text: "The second." })])).toContain("You answered");
});

test("a wish to publish says what it is about, and a report is a report", () => {
  const e = ev("publish-request", { inboxId: "i1", by: "agent", text: "Cursor" });
  inbox = [{ id: "i1", workspaceId: "w1", kind: "publish", to: "user", body: JSON.stringify({ title: "Cursor", branch: "x/y", body: "Closes #1" }) }];
  const html = show([e]);
  for (const no of [">Decline</button>", ">Publish</button>"]) expect(html).not.toContain(no);
  for (const text of ['aria-label="Needs you"', "The agent wants to publish: Cursor", "<code>x/y</code>", "Closes #1"]) expect(html).toContain(text);
  // Its body comes from the workspace, and may be anything.
  for (const body of ["not json", "null", "[]", '{"title":{"a":1}}']) { inbox = [{ id: "i1", workspaceId: "w1", kind: "publish", to: "user", body }]; expect(show([e])).toContain("Cursor"); }
  inbox = [{ id: "i1", workspaceId: "w1", kind: "publish", to: "user", body: "{}", answeredAt: 5, answer: "Not approved. Later." }];
  expect(show([e])).toContain("Not approved. Later.");
  inbox = [{ id: "i2", workspaceId: "w1", kind: "report", to: "user", body: "All done" }];
  const report = show([ev("report", { inboxId: "i2", by: "agent", text: "All done" })]);
  expect(report).toContain("<b>Report</b>");
  expect(report).not.toContain(">Got it</button>");
});

test("the small things get a word", () => {
  inbox = [];
  const html = show([ev("start"), ev("turn-end", { ms: 61_000 }), ev("turn-end"), ev("checkpoint", { n: 3, text: "After" }), ev("restore", { n: 2, text: "" }), ev("publish", { branch: "a/b", head: "1" }), ev("task", { taskId: "t", name: "cart", state: "review" }), ev("note", { path: "src/a.ts", line: 4, text: "x" }), ev("signed-out"), ev("exit"), ev("thinking", { length: 9 })]);
  for (const text of ["The agent started", "Worked 1m 01s", "Checkpoint 3", "Went back to checkpoint 2", "Published as <code>a/b</code>", "cart: to check", "src/a.ts:4", "isn&#x27;t signed in", "The agent ended"]) expect(html).toContain(text);
  expect(html.match(/Worked/g)).toHaveLength(1);
});

test("a quote has a mark on every line, and room below it", () => {
  expect(quoted("a\n\nb\n")).toBe("> a\n>\n> b\n\n");
});

/** The whole view, for a workspace whose record was read once. */
async function view(id: string, patch: Partial<Workspace>, events: ActivityEvent[], coverage: "full" | "messages", why?: ActivityReason): Promise<string> {
  const talk = conversationOf(id, () => new Conversation(async () => ({ events, cursor: "1", more: false, coverage, why })));
  await talk.poll();
  return renderToStaticMarkup(<Chat w={{ ...w, id, ...patch }} />).replace(/<svg.*?<\/svg>/gs, "");
}

test("where the steps can't be read, it says so and where they are", async () => {
  const said = [ev("person", { text: "Do it" }), ev("agent", { text: "Did it" })];
  const partly = await view("w2", { harness: "opencode" }, said, "messages", "harness");
  expect(partly).toContain("Mindhead can’t read OpenCode’s steps. The terminal has the rest.");
  expect(partly).not.toMatch(/banner|Open the terminal|Try again/);
  const waiting = await view("waiting", {}, said, "messages", "nothing-yet");
  expect(waiting).toContain("No steps to show yet. Mindhead will keep checking.");
  expect(waiting).not.toMatch(/banner|Open the terminal|Try again/);
  for (const [why, words] of [
    ["not-answering", "didn’t answer in time"],
    ["old-supervisor", "version of the workspace supervisor"],
    ["limit", "reached its reading limit"],
    ["error", "couldn’t read the agent’s activity"],
  ] as const) {
    const fault = await view(why, {}, said, "messages", why);
    expect(fault).toContain(words);
    expect(fault.match(/Try again/g)).toHaveLength(1);
    expect(fault).toContain('data-tone="failed"');
  }
  const stopped = await view("w3", { state: "stopped" }, said, "messages", "not-running");
  expect(stopped).toContain("It isn&#x27;t running, so this is only what Mindhead itself knows");
  expect(stopped).toContain("Did it");
  // There is no terminal to open, and nobody to quote to.
  for (const text of ["Open the terminal", "Quote in your message", "Working for"]) expect(stopped).not.toContain(text);
  const full = await view("w4", {}, said, "full");
  expect(full).not.toContain("banner");
  expect(full).toContain("Working for 5m");
  expect(await view("w5", {}, [], "full")).toContain("Nothing was said yet");
});

test("of a long conversation only the end is in the page at first", async () => {
  const html = await view("w6", {}, Array.from({ length: 3000 }, (_, i) => ({ ...ev("agent", { text: `Answer ${i}.` }), id: String(i).padStart(6, "0") })), "full");
  expect(html).toContain("Answer 2999.");
  expect(html).not.toContain("Answer 1000.");
  expect(html.match(/data-row=/g)!.length).toBeLessThan(80);
});

test("conversation Find takes Ctrl or Command F and leaves other shortcuts alone", () => {
  const key = { code: "KeyF", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  expect(chatFind(key)).toBe(true);
  expect(chatFind({ ...key, ctrlKey: false, metaKey: true })).toBe(true);
  for (const change of [{ ctrlKey: false }, { shiftKey: true }, { altKey: true }, { defaultPrevented: true }, { code: "KeyG" }]) {
    expect(chatFind({ ...key, ...change })).toBe(false);
  }
});
