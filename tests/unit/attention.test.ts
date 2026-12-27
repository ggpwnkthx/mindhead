import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, InboxItem, Task, Workspace } from "../../src/shared/types.ts";
import { canOnlyRead, hasEnded, needing, needsOf, needText, nextStep, openItems, statusIn, summaryIn, tally, wishOf } from "../../src/web/attention.ts";
import { entryLabel, entryOf, inboxOf } from "../../src/web/inbox.ts";
import { workspaceStatus } from "../../src/web/status.ts";

const agentTerminal = { id: "agent-w", kind: "agent", running: true };
const ws = (over: object = {}, agent: object = {}) => ({ id: "w", name: "w", projectId: "p", state: "running", terminals: [agentTerminal], ports: [], agent: { state: "idle", since: 100, ...agent }, ...over }) as unknown as Workspace;
const item = (over: Partial<InboxItem>): InboxItem => ({ id: "i", workspaceId: "w", kind: "ask", body: "Which one?", at: 1, to: "user", ...over });
const app = (workspaces: Workspace[], inbox: InboxItem[] = [], paused?: string) => ({ projects: [{ id: "p", name: "p", defaults: { harness: "claude", host: "local" }, orchestrator: { paused } }], tasks: [], workspaces, inbox, logins: [], hosts: [] }) as unknown as AppState;
const kinds = (w: Workspace, inbox?: InboxItem[], paused?: string) => needsOf(app([w], inbox, paused), w).map((n) => n.kind);
const next = (w: Workspace, inbox: InboxItem[] = [], more: { reviewed?: boolean; unpublished?: number; paused?: string; others?: Workspace[] } = {}) => {
  const state = app([w, ...(more.others ?? [])], inbox, more.paused);
  const got = nextStep(state, w, statusIn(state, w, 1000), { reviewed: more.reviewed ?? false, unpublished: more.unpublished });
  return got && `${got.step}${got.quiet ? ", quiet" : ""}`;
};
const changes = { files: 2, additions: 3, deletions: 1, dirty: false };

test("everything that waits for a person is a need, the most pressing first", () => {
  expect(kinds(ws())).toEqual([]);
  expect(kinds(ws(), [item({})])).toEqual(["question"]);
  expect(kinds(ws({}, { signedOut: true }), [item({ id: "p", kind: "publish", body: "{}" })])).toEqual(["signIn", "publish"]);
  expect(kinds(ws({ role: "orchestrator" }), [], "limit")).toEqual(["paused"]);
  expect(kinds(ws({ role: "orchestrator" }), [], "person")).toEqual([]);
  expect(kinds(ws({ state: "error" }), [item({})])).toEqual(["failed"]);
  expect(kinds(ws({ terminals: [agentTerminal, { id: "setup-w", kind: "setup", exitCode: 2 }] }))).toEqual(["setup"]);
});

test("what is on its screen is only a need when it isn't the question it asked", () => {
  const waiting = ws({}, { state: "waiting", asks: "person" });
  expect(kinds(waiting)).toEqual(["terminal"]);
  expect(kinds(waiting, [item({})])).toEqual(["question"]);
  expect(kinds(ws({}, { state: "waiting", asks: "agent" }), [item({ to: "lead" })])).toEqual([]);
});

test("after a turn that failed nothing is there to answer", () => {
  const failed = ws({}, { state: "waiting", failed: true });
  expect(nextStep(app([failed]), failed, "waiting", { reviewed: false })).toEqual({ step: "terminal", label: "Open terminal" });
  const asks = ws({}, { state: "waiting" });
  expect(nextStep(app([asks]), asks, "waiting", { reviewed: false })).toEqual({ step: "terminal", label: "Answer" });
});

test("a request to publish is one need, though it shows the agent as waiting", () => {
  const waiting = ws({}, { state: "waiting", asks: "person" });
  const request = item({ kind: "publish", body: "{}" });
  expect(kinds(waiting, [request])).toEqual(["publish"]);
  expect(inboxOf(app([waiting], [request]), {}).needs).toHaveLength(1);
  // Once it is dealt with, what still waits is on its screen.
  expect(kinds(waiting, [{ ...request, answeredAt: 5 }])).toEqual(["terminal"]);
  // Asked for another one, it is the asker that shows as waiting. The other one may still wait in its own terminal.
  const lead = ws({ id: "lead", role: "orchestrator" }, { state: "waiting", asks: "person" });
  const state = app([waiting, lead], [{ ...request, by: "lead" }]);
  expect(needsOf(state, lead).map((n) => n.kind)).toEqual(["publish"]);
  expect(needsOf(state, waiting).map((n) => n.kind)).toEqual(["terminal"]);
  expect(needsOf(state, waiting, true).map((n) => n.kind)).toEqual(["terminal", "publish"]);
});

test("what was answered, a report, and anything of an archived one need nobody", () => {
  expect(kinds(ws(), [item({ answeredAt: 5 }), item({ kind: "report" })])).toEqual([]);
  expect(kinds(ws({ archivedAt: 5, state: "stopped" }), [item({})])).toEqual([]);
});

test("a request on behalf of another is the asker's, and is shown with both", () => {
  const child = ws(), lead = ws({ id: "lead", role: "orchestrator" });
  const request = item({ kind: "publish", body: "{}", by: "lead" });
  const state = app([child, lead], [request]);
  expect(needing(state).map((w) => w.id)).toEqual(["lead"]);
  expect(openItems(state, child)).toEqual([]);
  expect(openItems(state, child, true)).toEqual([request]);
  // With the asker gone, somebody still has to see it.
  expect(needing(app([child], [request])).map((w) => w.id)).toEqual(["w"]);
});

test("the approval a planned task waits for is found by the task, though the request is its orchestrator's", () => {
  const skill = { id: "a/b/c", name: "c", repository: "a/b", commit: "1", path: "c", rev: "r1", projectId: "p" };
  const task = (over: Partial<Task> = {}) => ({ id: "t", projectId: "p", name: "t", state: "waiting", after: [], publicSkills: [skill], ...over }) as unknown as Task;
  const lead = ws({ id: "lead", role: "orchestrator" });
  const question = item({ id: "ask", workspaceId: "lead" });
  const wish = item({ id: "wish", workspaceId: "lead", kind: "skill", body: "Asks", skill });
  const found = (of: Parameters<typeof entryOf>[1], inbox = [question, wish], w = lead) => entryOf(inboxOf(app([w], inbox), {}).needs, of)?.key;
  expect(found({ task: task() })).toBe("wish");
  // An agent's is still the first of its own.
  expect(found({ w: lead })).toBe("ask");
  expect(found({ w: ws() })).toBeUndefined();
  for (const other of [task({ publicSkills: undefined }), task({ projectId: "p2" }), task({ state: "running" }), task({ publicSkills: [{ ...skill, rev: "r2" }] })]) expect(found({ task: other })).toBeUndefined();
  // Dealt with, or not in the Inbox because its orchestrator was put away: there is nowhere to lead to.
  expect(found({ task: task() }, [{ ...wish, answeredAt: 5 }])).toBeUndefined();
  expect(found({ task: task() }, [wish], { ...lead, archivedAt: 5 })).toBeUndefined();
  const labels = inboxOf(app([lead, ws({ id: "w", state: "error" })], [question, wish]), {}).needs.map((e) => e.kind === "need" && entryLabel(e as Parameters<typeof entryLabel>[0]));
  expect(labels).toEqual(["Answer", "Approve …", "Inbox"]);
});

test("an agent that asked to publish needs you, whatever it is at itself", () => {
  const request = [item({ kind: "publish", body: "{}" })];
  for (const w of [ws(), ws({}, { state: "working" })]) expect(statusIn(app([w], request), w, 1000)).toBe("waiting");
  const failed = ws({ state: "error" });
  expect(statusIn(app([failed]), failed, 1000)).toBe("failed");
});

test("the sentence about an agent is what it needs, in one line, and what it is at otherwise", () => {
  const says = (w: Workspace, inbox: InboxItem[] = [], paused?: string) => { const state = app([w], inbox, paused); return summaryIn(state, w, statusIn(state, w, 1000)); };
  const working = ws({ prompt: "Add **search**\nand more" }, { state: "working", message: "before" });
  expect(says(working)).toBe("Add search");
  expect(says(working, [item({ body: "Which `one`?\nA or B" })])).toBe("Which one?");
  expect(says(working, [item({ kind: "publish", body: '{"title":"Search"}' })])).toBe("Wants to publish: Search");
  expect(says(ws({}, { signedOut: true, message: "bye" }))).toBe("Not signed in");
  expect(says(ws({ role: "orchestrator" }), [], "limit")).toBe("Paused after many new agents");
  expect(says(ws({ state: "error", detail: "No image\nlog" }))).toBe("No image");
  expect(says(ws({ state: "stopped" }))).toBe("Stopped");
  expect(says(ws({}, { state: "waiting", asks: "agent", message: "Is it part of this?" }))).toBe("Is it part of this?");
});

test("a request that makes no sense is still one", () => {
  for (const body of ["", "null", "[1]", "{", '{"title":{"a":1},"body":7}']) expect(wishOf({ body })).toEqual({ title: undefined, body: undefined, branch: undefined } as never);
  expect(needText({ kind: "publish", item: item({ kind: "publish", body: "{" }) }, ws())).toBe("Wants to publish its branch");
  expect(needText({ kind: "publish", item: item({ kind: "publish", body: '{"title":"Pages"}' }) }, ws())).toBe("Wants to publish: Pages");
});

test("next: what waits for a person comes before everything else", () => {
  const w = ws({ changes });
  expect(next(w, [item({})])).toBe("answer, quiet");
  expect(next(w, [item({ kind: "publish", body: "{}" })], { reviewed: true })).toBe("review, quiet");
  expect(next(ws({ changes }, { signedOut: true }))).toBe("signIn, quiet");
  expect(next(ws({ role: "orchestrator" }), [], { paused: "limit" })).toBe("goOn, quiet");
  expect(next(ws({}, { state: "waiting" }))).toBe("terminal");
  expect(next(ws({ terminals: [agentTerminal, { id: "s", kind: "setup", exitCode: 1 }] }))).toBe("setup");
});

test("next: one that doesn't run is started", () => {
  expect(next(ws({ state: "stopped" }))).toBe("start");
  expect(next(ws({ state: "stopped", archivedAt: 5 }))).toBe("bringBack");
  expect(next(ws({ state: "error" }))).toBe("retry");
  expect(next(ws({ state: "unreachable" }))).toBe("host, quiet");
  expect(next(ws({ state: "creating" }))).toBeUndefined();
  const ended = ws({ terminals: [] }, { state: "exited" });
  expect(hasEnded(ended)).toBe(true);
  expect(next(ended)).toBe("resume");
});

test("next: review what it did, then publish it, then follow its pull request", () => {
  const w = ws({ changes });
  expect(next(ws())).toBe("tell, quiet");
  expect(next(w)).toBe("review");
  expect(next(w, [], { reviewed: true })).toBe("publish");
  expect(next(w, [], { reviewed: true, unpublished: 0 })).toBe("review, quiet");
  const open = ws({ changes, pr: { number: 7, url: "", state: "OPEN" } });
  expect(next(open, [], { unpublished: 0 })).toBe("pull, quiet");
  expect(next(open, [], { unpublished: 2 })).toBe("push");
  const merged = { changes, origin: { behind: 0, at: 1, published: { branch: "b", head: "h", merged: true } } };
  expect(next(ws(merged), [], { unpublished: 0 })).toBe("archive, quiet");
  expect(next(ws({ ...merged, changes: { ...changes, dirty: true } }), [], { unpublished: 0 })).not.toContain("archive");
});

test("next: nobody is hurried while it works, or when another agent checks it", () => {
  expect(next(ws({}, { state: "working" }))).toBeUndefined();
  expect(next(ws({ changes }, { state: "working" }))).toBe("review, quiet");
  expect(next(ws({ changes, parentId: "lead" }), [], { others: [ws({ id: "lead", role: "orchestrator" })], reviewed: true })).toBe("review, quiet");
});

test("a heading counts what is below it", () => {
  expect(tally(["waiting", "working", "held", "done", "ready", "stopped"]).map((t) => t.label)).toEqual(["1 needs you", "2 at work", "1 done"]);
  expect(tally(["failed", "waiting"])[0]).toMatchObject({ tone: "needs", n: 2, label: "2 need you" });
  expect(tally(["ready", "stopped"])).toEqual([]);
});

test("in the demo, whoever has a need is marked, and nobody else changes", () => {
  const state = demoState();
  expect(needing(state).map((w) => w.id).sort()).toEqual(["w_auth", "w_dark", "w_email", "w_lead", "w_pagination"]);
  for (const w of state.workspaces) {
    const marked = ["waiting", "failed"].includes(statusIn(state, w, 0));
    expect(marked).toBe(needsOf(state, w).length > 0);
    if (!marked) expect(statusIn(state, w, 0)).toBe(workspaceStatus(w, 0, state));
  }
});

test("the conversation of one that doesn't run can be read, once there may be one", () => {
  for (const state of ["stopped", "unreachable"]) expect(canOnlyRead(ws({ state }))).toBe(true);
  expect(canOnlyRead(ws({ state: "stopped", archivedAt: 5 }))).toBe(true);
  for (const state of ["running", "creating", "error"]) expect(canOnlyRead(ws({ state }))).toBe(false);
});

test("what an agent wrote for an entry is bounded plain text", () => {
  const raw = "\x1b<b>" + "x".repeat(5000);
  expect(needText({ kind: "question", item: item({ body: raw }) }, ws())).toHaveLength(4000);
  expect(needText({ kind: "question", item: item({ body: raw }) }, ws())).not.toContain("\x1b");
  const wish = wishOf({ body: JSON.stringify({ body: raw, title: raw, branch: raw }) });
  expect([wish.title, wish.body, wish.branch].map((field) => field?.length)).toEqual([4000, 4000, 4000]);
});
