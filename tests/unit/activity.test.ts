import { afterEach, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, truncateSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ActivityReader, Session } from "../../src/guest/activity.ts";
import { merge, transcript } from "../../src/core/activity.ts";
import { Controller } from "../../src/core/controller.ts";
import { createApi } from "../../src/server/api.ts";
import { eventId, page } from "../../src/shared/activity.ts";
import { activityFixture } from "../../src/demo/activity.ts";

const t = Date.UTC(2025, 2, 1);
const row = (ms: number, data: object) => JSON.stringify({ timestamp: new Date(t + ms).toISOString(), ...data }) + "\n";
const codex = (ms: number, payload: object, type = "response_item") => row(ms, { type, payload });
const claude = (ms: number, role: string, content: unknown) => row(ms, { type: role, message: { role, content } });
const homes: string[] = [];
function sample(dir: string, data: string) {
  const home = mkdtempSync(join(tmpdir(), "activity-"));
  homes.push(home);
  mkdirSync(join(home, dir), { recursive: true });
  const file = join(home, dir, "session.jsonl");
  writeFileSync(file, data);
  return { home, file, reader: new ActivityReader(home) };
}
afterEach(() => { for (const home of homes.splice(0)) rmSync(home, { recursive: true }); });

test("Claude parallel tools, turn duration, thinking stays private, partial records", () => {
  const line = claude(100, "assistant", [
    { type: "thinking", thinking: "private" }, { type: "text", text: "Checking." },
    { type: "tool_use", id: "toolu_1", name: "Read", input: { file_path: "src/a" } },
    { type: "tool_use", id: "toolu_2", name: "Edit", input: { file_path: "src/b", old_string: "a", new_string: "b\nc" } },
  ]);
  const { file, reader } = sample(".claude/projects/-workspace", "not json\n" + claude(0, "user", "fix") + line);
  const p = { harness: "claude" };
  const first = reader.list(p);
  expect(first.events.map(e => e.kind)).toEqual(["turn-start", "person", "agent", "tool", "tool"]);
  const edit = first.events.at(-1)!;
  expect(edit).toMatchObject({ tool: "edit", added: 2, removed: 1, diff: "-a\n+b\n+c" });
  expect(reader.list({ ...p, cursor: first.cursor }).events).toEqual([]);
  const answer = claude(200, "user", [{ type: "tool_result", tool_use_id: "toolu_2", content: "done" }]);
  appendFileSync(file, answer.slice(0, 50));
  expect(reader.list({ ...p, cursor: first.cursor }).events).toEqual([]);
  appendFileSync(file, answer.slice(50) + claude(450, "user", [{ type: "tool_result", tool_use_id: "toolu_1", is_error: true, content: [{ type: "text", text: "missing" }] }]) +
    row(800, { type: "system", subtype: "turn_duration", durationMs: 780 }));
  const next = reader.list({ ...p, cursor: first.cursor });
  expect(next.events).toHaveLength(3);
  expect(next.events[0]).toMatchObject({ tool: "read", title: "src/a", output: "missing", ok: false, ms: 350 });
  expect(next.events[1]).toMatchObject({ id: edit.id, output: "done", ok: true });
  expect(next.events[2]).toMatchObject({ kind: "turn-end", ms: 780 });
  const opted = reader.list({ ...p, thinking: true });
  expect(opted.events.find(e => e.kind === "thinking")).toMatchObject({ length: 7 });
  expect(JSON.stringify(opted)).not.toContain("private");
  expect(opted.events.find(e => e.kind === "tool" && e.tool === "edit")?.id).toBe(edit.id);
});

test("Codex rollout: duplicate messages, shell status, custom patch, sessions and paging", () => {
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
  const latest = reader.list(p);
  expect(latest.more).toBe(true);
  expect(latest.events[0]).toMatchObject({ tool: "edit", title: "a.ts", added: 1, removed: 1, ok: true });
  expect(latest.events[2]).toMatchObject({ kind: "turn-end", ms: 25 });
  const older = reader.list({ ...p, before: latest.events[0]!.id, limit: 5 });
  expect(older.events.map(e => e.kind)).toEqual(["agent", "turn-start", "person", "tool"]);
  expect(older.events[3]).toMatchObject({ tool: "command", title: "bun test", ok: false, output: expect.stringMatching(/^.{8000}$/s) });
  expect(older.more).toBe(false);
  expect(reader.list({ harness: "crush" }).coverage).toBe("messages");
});

test("a sparse 100 MB file, tied timestamps and incremental limits", () => {
  const { file, reader } = sample(".claude/projects/p", "");
  truncateSync(file, 100 * 1024 * 1024);
  appendFileSync(file, "\n" + claude(1, "assistant", "one"));
  const p = { harness: "claude", limit: 1 };
  const first = reader.list(p);
  expect(first.events[0]).toMatchObject({ text: "one" });
  appendFileSync(file, claude(1, "assistant", "two") + claude(1, "assistant", "three"));
  const second = reader.list({ ...p, cursor: first.cursor });
  expect(second.events[0]).toMatchObject({ text: "two" });
  expect(second.more).toBe(true);
  expect(reader.list({ ...p, cursor: second.cursor }).events[0]).toMatchObject({ text: "three" });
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

test("activity.list keeps the sender, combines local records and works offline", async () => {
  const app = new Controller();
  const id = "activity";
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
    w.state = "stopped";
    const offline = await list({ id });
    expect(offline.events.at(-1)).toMatchObject({ kind: "restore", n: 1 });
    expect(offline.coverage).toBe("messages");
    expect(offline.events.map(e => e.kind)).toContain("checkpoint");
  } finally { app.store.close(); }
});

test("demo history spans more than a page", () => {
  const all = activityFixture(t);
  expect(page(all, {}, "full").more).toBe(true);
});

test("older pages can seek across several windows without dropping a message", () => {
  const content = Array.from({ length: 360 }, (_, i) => claude(i, "assistant", String(i) + " " + "x".repeat(9000))).join("");
  const { reader } = sample(".claude/projects/p", content);
  let before: string | undefined;
  for (let i = 0; i < 6; i++) {
    const answer = reader.list({ harness: "claude", before, limit: 60 });
    expect(answer.events[0]?.at).toBe(t + 300 - 60 * i);
    expect(answer.events.at(-1)?.at).toBe(t + 359 - 60 * i);
    expect(answer.more).toBe(i < 5);
    before = answer.events[0]?.id;
  }
});

test("Pi and Copilot JSONL tools pair by call id", () => {
  const pi = sample(".pi/agent/sessions/--workspace--", row(1, { type: "message", message: {
    role: "assistant", content: [{ type: "toolCall", id: "1", name: "bash", arguments: { command: "pwd" } }],
  } }) + row(2, { type: "message", message: { role: "toolResult", toolCallId: "1", content: [{ type: "text", text: "/workspace" }] } }));
  expect(pi.reader.list({ harness: "pi" }).events[0]).toMatchObject({ tool: "command", title: "pwd", output: "/workspace" });
  const copilot = sample(".copilot/session-state/abc", "");
  writeFileSync(join(copilot.home, ".copilot/session-state/abc/events.jsonl"),
    row(11, { type: "tool.execution_start", data: { toolCallId: "2", toolName: "grep", arguments: { pattern: "foo" } } }) +
    row(12, { type: "tool.execution_complete", data: { toolCallId: "2", success: false, error: { message: "missing" } } }));
  expect(copilot.reader.list({ harness: "copilot" }).events[0]).toMatchObject({ tool: "search", title: "foo", output: "missing", ok: false });
});
