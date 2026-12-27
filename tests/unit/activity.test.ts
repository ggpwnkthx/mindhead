import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync, truncateSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { ActivityReader, Session } from "../../src/guest/activity.ts";
import { findFiles, findFilesNow, WALK } from "../../src/guest/files.ts";
import { merge, transcript } from "../../src/core/activity.ts";
import { Controller } from "../../src/core/controller.ts";
import { createApi } from "../../src/server/api.ts";
import { eventId, type ActivityEvent } from "../../src/shared/activity.ts";
import { groupTurns, rowsOf, withoutTwins } from "../../src/web/views/chat/turns.ts";

const t = Date.UTC(2025, 2, 1);
const row = (ms: number, data: object) => JSON.stringify({ timestamp: new Date(t + ms).toISOString(), ...data }) + "\n";
const codex = (ms: number, payload: object, type = "response_item") => row(ms, { type, payload });
const claude = (ms: number, role: string, content: unknown) => row(ms, { type: role, message: { role, content } });
const home = tempDir("activity-");
function sample(dir: string, data: string) {
  mkdirSync(join(home, dir), { recursive: true });
  const file = join(home, dir, "session.jsonl");
  writeFileSync(file, data);
  return { file, reader: new ActivityReader(home) };
}
afterEach(() => { for (const entry of readdirSync(home)) rmSync(join(home, entry), { recursive: true }); });
afterAll(() => rmSync(home, { recursive: true, force: true }));

test("Claude parallel tools, turn duration, thinking stays private, partial records", async () => {
  const line = claude(100, "assistant", [
    { type: "thinking", thinking: "private" }, { type: "text", text: "Checking." },
    { type: "tool_use", id: "toolu_1", name: "Read", input: { file_path: "src/a" } },
    { type: "tool_use", id: "toolu_2", name: "Edit", input: { file_path: "src/b", old_string: "a", new_string: "b\nc" } },
  ]);
  const { file, reader } = sample(".claude/projects/-workspace", "not json\n" + claude(0, "user", "fix") + line);
  const p = { harness: "claude" };
  const first = await reader.list(p);
  expect(first.events.map(e => e.kind)).toEqual(["turn-start", "person", "agent", "tool", "tool"]);
  const edit = first.events.at(-1)!;
  expect(edit).toMatchObject({ tool: "edit", added: 2, removed: 1, diff: "-a\n+b\n+c" });
  expect((await reader.list({ ...p, cursor: first.cursor })).events).toEqual([]);
  const answer = claude(200, "user", [{ type: "tool_result", tool_use_id: "toolu_2", content: "done" }]);
  appendFileSync(file, answer.slice(0, 50));
  expect((await reader.list({ ...p, cursor: first.cursor })).events).toEqual([]);
  appendFileSync(file, answer.slice(50) + claude(450, "user", [{ type: "tool_result", tool_use_id: "toolu_1", is_error: true, content: [{ type: "text", text: "missing" }] }]) +
    row(800, { type: "system", subtype: "turn_duration", durationMs: 780 }));
  const next = await reader.list({ ...p, cursor: first.cursor });
  expect(next.events).toHaveLength(3);
  expect(next.events[0]).toMatchObject({ tool: "read", title: "src/a", output: "missing", ok: false, ms: 350 });
  expect(next.events[1]).toMatchObject({ id: edit.id, output: "done", ok: true });
  expect(next.events[2]).toMatchObject({ kind: "turn-end", ms: 780 });
  const opted = await reader.list({ ...p, thinking: true });
  expect(opted.events.find(e => e.kind === "thinking")).toMatchObject({ length: 7 });
  expect(JSON.stringify(opted)).not.toContain("private");
  expect(opted.events.find(e => e.kind === "tool" && e.tool === "edit")?.id).toBe(edit.id);
});

test("Codex rollout: duplicate messages, shell status, custom patch, sessions and paging", async () => {
  const { file, reader } = sample(".codex/sessions/2025/03/01",
    codex(10, { type: "task_started", turn_id: "1" }, "event_msg") +
    codex(11, { type: "user_message", message: "test" }, "event_msg") +
    codex(12, { type: "message", role: "user", content: [{ type: "input_text", text: "test" }] }) +
    codex(15, { type: "function_call", name: "exec_command", call_id: "a", arguments: '{"cmd":"bun test"}' }) +
    codex(20, { type: "function_call_output", call_id: "a", output: "Process exited with code 1\nOutput:\n" + "x".repeat(20000) }) +
    codex(23, { type: "custom_tool_call", name: "apply_patch", call_id: "b", input: "*** Begin Patch\n*** Update File: a.ts\n@@\n-a\n+b\n*** End Patch" }) +
    codex(30, { type: "custom_tool_call_output", call_id: "b", output: "Done" }) +
    codex(31, { type: "message", role: "assistant", content: [{ type: "output_text", text: "Fixed" }] }) +
    codex(35, { type: "task_complete" }, "event_msg") + '{"cut":');
  writeFileSync(file + ".jsonl", codex(2, { type: "agent_message", message: "Earlier" }, "event_msg"));
  const p = { harness: "codex", limit: 3 };
  const latest = await reader.list(p);
  expect(latest.more).toBe(true);
  expect(latest.events[0]).toMatchObject({ tool: "edit", title: "a.ts", added: 1, removed: 1, ok: true });
  expect(latest.events[2]).toMatchObject({ kind: "turn-end", ms: 25 });
  const older = await reader.list({ ...p, before: latest.events[0]!.id, limit: 5 });
  expect(older.events.map(e => e.kind)).toEqual(["agent", "turn-start", "person", "tool"]);
  expect(older.events[3]).toMatchObject({ tool: "command", title: "bun test", ok: false, output: expect.stringMatching(/^.{8000}$/s) });
  expect(older.more).toBe(false);
  expect((await reader.list({ harness: "crush" })).coverage).toBe("messages");
});

test("a sparse 100 MB file, tied timestamps and incremental limits", async () => {
  const { file, reader } = sample(".claude/projects/p", "");
  truncateSync(file, 100 * 1024 * 1024);
  appendFileSync(file, "\n" + claude(1, "assistant", "one"));
  const p = { harness: "claude", limit: 1 };
  const first = await reader.list(p);
  expect(first.events[0]).toMatchObject({ text: "one" });
  appendFileSync(file, claude(1, "assistant", "two") + claude(1, "assistant", "three"));
  const second = await reader.list({ ...p, cursor: first.cursor });
  expect(second.events[0]).toMatchObject({ text: "two" });
  expect(second.more).toBe(true);
  expect((await reader.list({ ...p, cursor: second.cursor })).events[0]).toMatchObject({ text: "three" });
});

test("only bounded transcript fields pass the controller", () => {
  const id = eventId(t, "g:abc:0000000000000000:000000");
  const raw = { id, at: t, kind: "tool", tool: "bad", title: "a\n\x1bb", name: "x", input: "x".repeat(9000), ms: -1, html: "bad" };
  expect(transcript([raw, null, { ...raw, kind: "publish" }, { ...raw, kind: "thinking" }])).toEqual([
    { id, at: t, session: "abc", kind: "tool", tool: "other", title: "a b", name: "x", input: "x".repeat(8000), ms: 0 },
  ]);
  expect(transcript(Array(200).fill(raw))).toHaveLength(100);
  expect(merge([{ id: "1", at: t, kind: "message", by: "agent", text: "hello" }],
    [2, 3].map(i => ({ id: String(i), at: t + i, kind: "person", text: "hello" })))).toHaveLength(2);
});

test.each([
  ["a direct message", { kind: "person", text: "Check the login.\nAdd a test." }, 'Check the login.\n<pasted_content id="7e72">\nAdd a test.\n</pasted_content id="7e72">'],
  ["a queued message", { kind: "person", text: "Check the logs.\nFix the error." }, '<pasted_content id="1234">\nCheck the logs.\nFix the error.\n</pasted_content id="1234">'],
  ["a Mindhead notification", { kind: "message", by: "mindhead", text: "[Mindhead] Review complete.\n\n[Mindhead] Tests passed." }, '<pasted_content id="Ab_12">\n[Mindhead] Review complete.\n\n[Mindhead] Tests passed.\n</pasted_content id="Ab_12">'],
  ["a message that mentions the tag", { kind: "person", text: 'Why does the chat show <pasted_content id="7e72"> here?' }, 'Why does the chat show <pasted_content id="7e72"> here?'],
  ["a wrapped message that mentions the tag", { kind: "person", text: 'Why does the chat show <pasted_content id="7e72"> here?' }, '<pasted_content id="1234">\nWhy does the chat show <pasted_content id="7e72"> here?\n</pasted_content id="1234">'],
  ["a paste that begins like a command", { kind: "person", text: "<command-line>x</command-line> fails, why?" }, '<pasted_content id="7e72">\n<command-line>x</command-line> fails, why?\n</pasted_content id="7e72">'],
] as const)("the controller and Claude transcript copies of %s give one chat row", (_name, saved, wrapped) => {
  const held: ActivityEvent = { ...saved, id: eventId(t + 10, "said"), at: t + 10 };
  const session = new Session("abc", "claude");
  session.line(claude(5, "user", wrapped), 0);
  const written = transcript(session.events).filter(e => e.kind === "person");
  expect(written).toHaveLength(1);
  const copy = written[0];
  if (copy?.kind !== "person") throw new Error("Missing Claude transcript message");
  // Only the wrapper is gone: a tag the person wrote is still there.
  expect(copy.text.replace(/\s+/g, " ")).toBe(saved.text.replace(/\s+/g, " "));

  expect(merge([held], written)).toEqual([{ ...held, text: copy.text }]);

  // The browser can have the transcript copy from a poll before the controller saved its own.
  const folded = withoutTwins([...written, held]);
  expect(folded).toEqual([held]);
  expect(rowsOf(groupTurns(folded), false)).toMatchObject([{ type: "said", event: held }]);
});

test("activity.list keeps the sender, combines local records and works offline", async () => {
  const app = new Controller();
  const id = "activity";
  const warnings = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const w = { id, projectId: "project", harness: "claude", role: "orchestrator", createdAt: t, agentStart: { at: t }, agent: { state: "idle", since: t }, state: "running" };
    const session = new Session("abc", "claude");
    session.line(claude(21, "user", "hello"), 10);
    session.line(claude(30, "assistant", "Checked."), 100);
    Object.assign(app.workspaces, { get: () => w, link: () => ({ call: async (method: string) => method === "activity.list"
      ? { events: session.events, coverage: "full" } : [{ at: t + 50, n: 3, label: "before restoring to 1" }] }) });
    app.store.said.put({ id, said: [{ by: "mindhead", at: t + 20, own: false, text: "hello" }] });
    app.store.inbox.put({ workspaceId: id, id, kind: "ask", body: "OK?", to: "user", at: t + 60, answer: "yes", answeredAt: t + 70 });
    app.store.notes.put({ workspaceId: id, id, path: "a", line: 1, code: "", side: "new", body: "rename", at: t, sentAt: t + 80 });
    app.store.tasks.put({ projectId: "project", id, name: "fix", harness: "pi", after: [], brief: "fix", state: "running", at: t + 90, startedAt: t + 95 });
    const api = createApi(app);
    const list = api["activity.list"];
    const first = await list({ id });
    expect(first.events.map(e => e.kind)).toEqual(["start", "message", "turn-start", "agent", "checkpoint", "question", "answer", "note", "task", "task"]);
    expect((await list({ id, cursor: first.cursor })).events).toEqual([]);
    Object.assign(app.checkpoints, { restore: async () => ({ n: 1, undo: 3, moved: false, told: false }) });
    await api["checkpoint.restore"]({ id, n: 1 });
    for (const [reply, why] of [
      [new Error("unknown request activity.list"), "old-supervisor"],
      [new Error("activity.list timed out after 3s"), "not-answering"],
      [new Error("read failed"), "error"],
      [null, "error"],
      [{ coverage: "messages", events: [] }, "old-supervisor"],
      [{ coverage: "messages", events: [], why: "nothing-yet" }, "nothing-yet"],
      [{ coverage: "messages", events: [], why: "limit" }, "limit"],
      [{ coverage: "messages", events: [], why: "not-running" }, "error"],
    ] as const) {
      Object.assign(app.workspaces, { link: () => ({ call: async () => {
        if (reply instanceof Error) throw reply;
        return reply;
      } }) });
      expect(await list({ id })).toMatchObject({ coverage: "messages", why });
    }
    expect(warnings.mock.calls.map(args => args[0])).toEqual([
      "Activity for activity: checkpoint read failed",
      "Activity for activity: old-supervisor", "Activity for activity: not-answering",
      "Activity for activity: error", "Activity for activity: limit",
    ]);
    w.harness = "gemini";
    Object.assign(app.workspaces, { link: () => ({ call: async () => ({ coverage: "messages", events: [] }) }) });
    expect((await list({ id })).why).toBe("harness");
    w.state = "stopped";
    const offline = await list({ id });
    expect(offline.events.at(-1)).toMatchObject({ kind: "restore", n: 1 });
    expect(offline).toMatchObject({ coverage: "messages", why: "not-running" });
    expect(offline.events.map(e => e.kind)).toContain("checkpoint");
  } finally { warnings.mockRestore(); app.store.close(); }
});

test("older pages can seek across several windows without dropping a message", async () => {
  const content = Array.from({ length: 360 }, (_, i) => claude(i, "assistant", String(i) + " " + "x".repeat(9000))).join("");
  const { reader } = sample(".claude/projects/p", content);
  let before: string | undefined;
  for (let i = 0; i < 6; i++) {
    const answer = await reader.list({ harness: "claude", before, limit: 60 });
    expect(answer.events[0]?.at).toBe(t + 300 - 60 * i);
    expect(answer.events.at(-1)?.at).toBe(t + 359 - 60 * i);
    expect(answer.more).toBe(i < 5);
    before = answer.events[0]?.id;
  }
});

test("Pi and Copilot JSONL tools pair by call id", async () => {
  const pi = sample(".pi/agent/sessions/--workspace--", row(1, { type: "message", message: {
    role: "assistant", content: [{ type: "toolCall", id: "1", name: "bash", arguments: { command: "pwd" } }],
  } }) + row(2, { type: "message", message: { role: "toolResult", toolCallId: "1", content: [{ type: "text", text: "/workspace" }] } }));
  expect((await pi.reader.list({ harness: "pi" })).events[0]).toMatchObject({ tool: "command", title: "pwd", output: "/workspace" });
  const copilot = ".copilot/session-state/abc";
  mkdirSync(join(home, copilot), { recursive: true });
  writeFileSync(join(home, copilot, "events.jsonl"),
    row(11, { type: "tool.execution_start", data: { toolCallId: "2", toolName: "grep", arguments: { pattern: "foo" } } }) +
    row(12, { type: "tool.execution_complete", data: { toolCallId: "2", success: false, error: { message: "missing" } } }));
  expect((await pi.reader.list({ harness: "copilot" })).events[0]).toMatchObject({ tool: "search", title: "foo", output: "missing", ok: false });
});

const pi = (ms: number, text: string) => row(ms, { message: { role: "assistant", content: text } });
const said = async (reader: ActivityReader, harness = "pi") => (await reader.list({ harness })).events.flatMap((e) => "text" in e ? [e.text] : []);

test("a link in the transcripts is not followed, neither in a loop nor out of the folder", async () => {
  const { file, reader } = sample(".pi/agent/sessions/a", pi(1, "mine"));
  const root = join(home, ".pi/agent/sessions");
  mkdirSync(join(home, "elsewhere"));
  writeFileSync(join(home, "elsewhere", "other.jsonl"), pi(2, "not mine"));
  symlinkSync(root, join(root, "a", "loop"));
  symlinkSync(join(home, "elsewhere"), join(root, "out"));
  symlinkSync(join(home, "elsewhere", "other.jsonl"), join(root, "a", "out.jsonl"));
  expect(await said(reader)).toEqual(["mine"]);
  // The file itself, after it was seen once.
  rmSync(file);
  symlinkSync(join(home, "elsewhere", "other.jsonl"), file);
  expect(await said(reader)).toEqual([]);
  // The folder that holds all of them.
  renameSync(root, root + ".old");
  symlinkSync(join(home, "elsewhere"), root);
  expect(await said(reader)).toEqual([]);
});

test("a pipe that is named like a transcript doesn't hold anything up", async () => {
  const { file, reader } = sample(".pi/agent/sessions/a", pi(1, "mine"));
  execFileSync("mkfifo", [file + ".pipe.jsonl"]);
  expect(await said(reader)).toEqual(["mine"]);
});

test("a tree is searched only so deep, and only so many of its entries", async () => {
  const { file } = sample(".pi/agent/sessions/a", pi(1, "mine"));
  const root = join(home, ".pi/agent/sessions");
  const deep = join(root, ...Array.from({ length: 40 }, () => "d"));
  mkdirSync(deep, { recursive: true });
  writeFileSync(join(deep, "deep.jsonl"), pi(2, "deep"));
  const jsonl = (name: string) => name.endsWith(".jsonl");
  expect((await findFiles(home, ".pi/agent/sessions", jsonl)).map((f) => f.file)).toEqual([file]);
  for (let i = 0; i < 60; i++) writeFileSync(join(root, "a", `s${i}.jsonl`), "");
  expect(await findFiles(home, ".pi/agent/sessions", jsonl, { ...WALK, files: 10 })).toHaveLength(10);
  expect((await findFiles(home, ".pi/agent/sessions", jsonl, { ...WALK, entries: 20 })).length).toBeLessThan(20);
  expect(findFilesNow(home, ".pi/agent/sessions", jsonl)).toHaveLength(61);
});

test("a transcript read yields between records and simultaneous requests get their own pages", async () => {
  const { reader } = sample(".claude/projects/p", claude(1, "assistant", "first") + claude(2, "assistant", "second"));
  let now = 0, otherWorkRan = false;
  const beforeLine: boolean[] = [];
  const clock = spyOn(performance, "now").mockImplementation(() => now);
  const parse = Session.prototype.line;
  const line = spyOn(Session.prototype, "line").mockImplementation(function (this: Session, ...args) {
    beforeLine.push(otherWorkRan);
    if (beforeLine.length === 1) {
      // The first record used up the reading budget, with other work ready to run.
      setTimeout(() => { otherWorkRan = true; }, 0);
      now += 20;
    }
    return parse.apply(this, args);
  });
  try {
    const completed: string[] = [];
    const [latest, older] = await Promise.all([
      reader.list({ harness: "claude", limit: 1 }).then((result) => { completed.push("latest"); return result; }),
      reader.list({ harness: "claude", before: t + 2 }),
      // This request needs no I/O, but still waits its turn.
      reader.list({ harness: "gemini" }).then(() => { completed.push("unsupported"); }),
    ]);
    expect(latest.events).toMatchObject([{ text: "second" }]);
    expect(older.events).toMatchObject([{ text: "first" }]);
    expect(beforeLine).toEqual([false, true]);
    expect(completed).toEqual(["latest", "unsupported"]);
  } finally { line.mockRestore(); clock.mockRestore(); }
});

test("the first complete event ends the wait, even after a poll midway through a line", async () => {
  const { reader, file } = sample(".claude/projects/p", "");
  // Which harnesses have steps to read, and which only ever have messages.
  const whys = { claude: "nothing-yet", codex: "nothing-yet", pi: "nothing-yet", copilot: "nothing-yet", crush: "harness", gemini: "harness", opencode: "harness", qwen: "harness" };
  for (const [harness, why] of Object.entries(whys))
    expect({ harness, ...await reader.list({ harness }) }).toMatchObject({ harness, coverage: "messages", why });
  const query = { harness: "claude" };
  expect((await reader.list(query)).why).toBe("nothing-yet");
  const line = claude(1, "assistant", "Working.");
  appendFileSync(file, line.slice(0, 10));
  expect((await reader.list(query)).why).toBe("nothing-yet");
  appendFileSync(file, line.slice(10));
  const ready = await reader.list(query);
  expect(ready.coverage).toBe("full");
  expect(ready.why).toBeUndefined();
  expect((await reader.list({ ...query, cursor: ready.cursor })).coverage).toBe("full");
});

test("a sparse tail with no usable position can't offer another page", async () => {
  const { reader, file } = sample(".claude/projects/p", "");
  truncateSync(file, 20 * 1024 * 1024);
  expect(await reader.list({ harness: "claude" })).toMatchObject({ coverage: "messages", why: "limit", more: false });
});

test("a file that changes during a read is retried", async () => {
  const { reader } = sample(".claude/projects/p", claude(1, "assistant", "Ready"));
  const read = reader["read"].bind(reader);
  reader["read"] = async () => { throw new Error("file changed"); };
  expect((await reader.list({ harness: "claude" })).why).toBe("error");
  reader["read"] = read;
  expect((await reader.list({ harness: "claude" })).coverage).toBe("full");
});
