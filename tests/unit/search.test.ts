import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { around, has, locate, mark, parseQuery, passage, snippet } from "../../src/shared/search.ts";
import type { ProjectConfig, SearchHit, WorkspaceConfig } from "../../src/shared/types.ts";
import * as untrusted from "../../src/core/untrusted.ts";
import { Controller } from "../../src/core/controller.ts";

const text = (parts: { text: string; hit?: boolean }[]) => parts.map((p) => (p.hit ? `[${p.text}]` : p.text)).join("");

test("words and phrases, in any case", () => {
  const q = parseQuery(`Fix "the Login Redirect" fix`);
  expect(q.words).toEqual(["fix", "the login redirect"]);
  expect(has("please FIX the login\nredirect now", q)).toBe(true);
  expect(has("please fix login redirect", q)).toBe(false);
  // What looks like an expression is a word.
  expect(has("a.b(c)", parseQuery("a.b(c)"))).toBe(true);
  expect(has("axbxc", parseQuery("a.b(c)"))).toBe(false);
  // A phrase that isn't closed yet goes to the end, so that hits show while it is typed.
  expect(parseQuery(`fix "the login`).words).toEqual(["fix", "the login"]);
  expect(parseQuery(`say"hello" now`).words).toEqual(["say", "hello", "now"]);
  expect(parseQuery("  ").words).toEqual([]);
});

test("the longest match is marked, and nothing is lost", () => {
  const q = parseQuery(`login "login redirect"`);
  expect(text(mark("the login redirect here", q))).toBe("the [login redirect] here");
  expect(text(mark("", q))).toBe("");
  expect(text(mark("nothing", parseQuery("x")))).toBe("nothing");
  expect(locate("go to the Login page", q)).toEqual({ from: 10, to: 15 });
  expect(locate("nothing", q)).toBeUndefined();
});

test("a snippet is one line, around the first word, with what was cut shown", () => {
  const q = parseQuery("redirect");
  expect(text(snippet("Fix the\n  login   redirect on Safari", q))).toBe("Fix the login [redirect] on Safari");
  const long = `${"word ".repeat(80)}redirect ${"more ".repeat(80)}`;
  const cut = text(snippet(long, q, 60));
  expect(cut).toContain("[redirect]");
  expect(cut.startsWith("…")).toBe(true);
  expect(cut.endsWith("…")).toBe(true);
  expect(cut.length).toBeLessThanOrEqual(62);
  // A long word with no nearby spaces still fits around the hit.
  expect(text(snippet(`${"x".repeat(80)}redirect${"y".repeat(80)}`, q, 40))).toMatch(/^…x+\[redirect\]y+…$/);
  // A phrase longer than the window is still shown whole.
  const phrase = parseQuery(`"${"very long ".repeat(30)}phrase"`);
  expect(text(snippet(`say ${"very long ".repeat(30)}phrase now`, phrase, 50))).toContain("[very long very long");
});

test("a passage keeps the lines, and is cut at the ends of lines", () => {
  const q = parseQuery("needle");
  const lines = Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n").replace("line 150", "line 150 with a needle in it");
  const cut = text(passage(lines, q, 120));
  expect(cut).toContain("[needle]");
  expect(cut.split("\n").filter((l) => l !== "…").every((l) => /^line \d+( with a \[needle\] in it)?…?$/.test(l))).toBe(true);
  expect(cut.length).toBeLessThan(140);
  expect(text(passage("short\ntext", q))).toBe("short\ntext");
  expect(around("nothing here at all", q, 5)).toBe("nothi…");
  expect(around("nothing here at all", q, 100)).toBe("nothing here at all");
});

test("what a workspace sends is made harmless", () => {
  const evil = "before \x1b[31mred\x1b[0m\r\n\u0007after <b>bold</b>\u202e";
  expect(untrusted.plain(evil, 100)).toBe("before [31mred[0m\nafter <b>bold</b>");
  expect(untrusted.plain(evil, 8)).toBe("before [");
  expect(untrusted.plain(7, 100)).toBe("");
  expect(untrusted.found([
    { by: "agent", text: "yes\x1b[2J", at: 9e20, find: { terminal: "agent-1", line: 12.7, term: "yes" } },
    { by: "root", text: "no" },
    { by: "person", text: "" },
    { by: "person", text: "typed", at: "now", find: { terminal: "../x", line: 1, term: "t" } },
    { by: "agent", text: "x".repeat(5000), find: { terminal: "agent-1", line: -3, term: 5 } },
    null,
  ], 10)).toEqual([
    { by: "agent", text: "yes[2J", at: expect.any(Number), find: { terminal: "agent-1", line: 12, term: "yes" } },
    { by: "person", text: "typed" },
    { by: "agent", text: "x".repeat(1200) },
  ]);
  expect(untrusted.found("nonsense", 3)).toEqual([]);
  expect(untrusted.found([{ by: "agent", text: "a" }, { by: "agent", text: "b" }], 1)).toHaveLength(1);
});

describe("what the controller finds", () => {
  const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
  const space = (id: string, over: Partial<WorkspaceConfig> = {}): WorkspaceConfig => ({ id, name: id, projectId: project.id, hostId: "local", harness: "claude", branch: `mindhead/${id}`, base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, ...over });

  let app: Controller;
  let limits: Pick<Controller["search"], "maxHits" | "keepMost">;
  const states = new Map<string, "running" | "stopped" | "unreachable">();
  const answers = new Map<string, (query: string) => unknown>();
  beforeAll(() => {
    app = new Controller();
    const { maxHits, keepMost } = app.search;
    limits = { maxHits, keepMost };
    app.store.projects.put(project);
    (app.workspaces as any).get = (id: string) => ({ ...app.store.workspaces.get(id), state: states.get(id) ?? "stopped", terminals: [{ id: "agent-1", kind: "agent" }] });
    (app.workspaces as any).link = (id: string) => {
      const answer = answers.get(id);
      if (!answer) throw new Error("isn't running");
      return { call: async (_method: string, p: { query: string }) => answer(p.query) };
    };
  });
  afterEach(() => {
    Object.assign(app.search, limits);
    states.clear();
    answers.clear();
    const { said, inbox, notes, tasks, messages, workspaces, projects } = app.store;
    for (const collection of [said, inbox, notes, tasks, messages, workspaces]) collection.deleteWhere(() => true);
    projects.deleteWhere((p) => p.id !== project.id);
  });
  afterAll(() => app?.store.close());

  const find = (query: string, scope: { projectId?: string; workspaceId?: string } = {}) => app.search.find({ query, ...scope });
  const brief = (h: SearchHit) => `${h.workspaceId} ${h.by} ${h.kind} ${h.at ?? "-"} ${text(h.snippet)}`;

  test("what the controller holds is found, whoever said it", async () => {
    const w = space("w1", { prompt: "Fix the login redirect" });
    app.store.workspaces.put(w);
    app.store.workspaces.put(space("w2", { prompt: "Fix the login redirect on Safari", parentId: "w1" }));
    app.search.keep("w1", { by: "person" }, "Use a cursor, not an offset");
    app.search.keep("w1", { by: "mindhead" }, "Your question was answered:\n> Cents or a string?\nThe answer: Cents");
    app.search.keep("w1", { by: "agent", own: true }, "I fixed the login and added a test.");
    app.store.inbox.put({ id: "q", workspaceId: "w1", kind: "ask", body: "Cents or a string for the price?", at: 20, to: "user" });
    app.store.inbox.put({ id: "a", workspaceId: "w1", kind: "ask", body: "Which login page?", at: 30, to: "w0", answer: "The old one", answeredAt: 40 });
    app.store.inbox.put({ id: "r", workspaceId: "w1", kind: "report", body: "The login works now.", at: 50, to: "user" });
    app.store.inbox.put({ id: "p", workspaceId: "w1", kind: "publish", body: JSON.stringify({ title: "Fix login", head: "abc" }), at: 60, to: "user" });
    app.store.notes.put({ id: "n", workspaceId: "w1", path: "src/login.ts", line: 3, side: "new", code: "  redirect()", body: "rename this login helper", at: 70 });
    app.store.notes.put({ id: "n2", workspaceId: "w1", path: "src/login.ts", line: 4, side: "new", code: "  login()", body: "sent already", at: 71, sentAt: 72 });

    const said = app.store.said.get("w1")!.said;
    const { hits, skipped } = await find("login");
    expect(hits.map(brief)).toEqual([
      `w1 agent message ${said[2]!.at} I fixed the [login] and added a test.`,
      "w1 person note 70 src/[login].ts:3 redirect() rename this [login] helper",
      "w1 agent report 50 The [login] works now.",
      "w1 agent question 30 Which [login] page?",
      "w1 person task 1 Fix the [login] redirect",
      "w2 agent task 1 Fix the [login] redirect on Safari",
    ]);
    expect(hits[0]!.passage.map((p) => p.text).join("")).toBe("I fixed the login and added a test.");
    expect(skipped).toEqual([{ workspaceId: "w1", why: "stopped" }, { workspaceId: "w2", why: "stopped" }]);
    // Only the last words of the turn that reported are dropped; what was sent is there.
    expect((await find("cursor")).hits.map(brief)).toEqual([`w1 person message ${said[0]!.at} Use a [cursor], not an offset`]);
    expect((await find("cents")).hits.map((h) => h.kind)).toEqual(["message", "question"]);
    // The report of a turn whose last words were something else is there too.
    expect((await find("safari")).hits.map(brief)).toEqual(["w2 agent task 1 Fix the login redirect on [Safari]"]);
    expect((await find("sent already")).hits).toEqual([]);
  });

  test("a person's answer is theirs, also when the question was an orchestrator's to answer", async () => {
    app.store.workspaces.put(space("w1"));
    app.store.workspaces.put(space("w0", { role: "orchestrator" }));
    app.store.inbox.put({ id: "q", workspaceId: "w1", kind: "ask", body: "Which?", at: 1, to: "w0" });
    app.store.inbox.put({ id: "q2", workspaceId: "w1", kind: "ask", body: "And which?", at: 2, to: "w0" });
    app.answerAsPerson("q", "This one");
    app.answer("q2", "That one");
    expect((await find("this one")).hits.map((h) => [h.by, h.kind])).toEqual([["person", "answer"]]);
    expect((await find("that one")).hits.map((h) => [h.by, h.kind])).toEqual([["agent", "answer"]]);
  });

  test("the agent's own words come from the workspace, and nothing is counted twice", async () => {
    app.store.workspaces.put(space("w1", { prompt: "Fix the login redirect" }));
    app.search.keep("w1", { by: "person" }, "Use a cursor, not an offset");
    app.search.keep("w1", { by: "agent", own: true }, "I fixed the login and added a test.");
    states.set("w1", "running");
    answers.set("w1", () => ({
      source: "transcript",
      hits: [
        { by: "person", text: "Fix the login redirect", at: 1000 },
        { by: "person", text: "Use a cursor, not an offset", at: 2000 },
        { by: "agent", text: "I looked at the router and found the login bug.", at: 3000 },
        { by: "agent", text: "I fixed the login and added a test.", at: 4000 },
        { by: "person", text: "…now add a test for the login page…", at: 5000 },
      ],
      more: 0,
    }));
    const { hits, skipped, more } = await find("login");
    expect(hits.map(brief)).toEqual([
      "w1 person message 5000 …now add a test for the [login] page…",
      "w1 agent message 4000 I fixed the [login] and added a test.",
      "w1 agent message 3000 I looked at the router and found the [login] bug.",
      "w1 person task 1 Fix the [login] redirect",
    ]);
    expect([skipped, more]).toEqual([[], 0]);
    expect(hits[1]!.passage.map((p) => p.text).join("")).toBe("I fixed the login and added a test.");
  });

  test("a message that another agent sent is found once, as from an agent", async () => {
    app.store.workspaces.put(space("w1", { role: "orchestrator" }));
    app.store.workspaces.put(space("w2", { parentId: "w1", prompt: "Fix the login redirect" }));
    app.search.keep("w2", { by: "agent" }, "Use a cursor, not an offset");
    states.set("w2", "running");
    answers.set("w2", () => ({
      source: "transcript",
      hits: [
        // The harness wrote down what it was sent as a person's words.
        { by: "person", text: "Use a cursor, not an offset", at: 2000 },
        { by: "agent", text: "I fixed the login and added a test.", at: 4000 },
      ],
      more: 0,
    }));
    expect((await find("cursor")).hits.map(brief)).toEqual([`w2 agent message ${app.store.said.get("w2")!.said[0]!.at} Use a [cursor], not an offset`]);
    // What was kept before the two were told apart is taken to be the agent's own, as it was then.
    app.store.said.put({ id: "w2", said: [{ by: "agent", text: "Use a cursor, not an offset", at: 1 } as never] });
    expect((await find("cursor")).hits).toEqual([]);
  });

  test("a stopped workspace says so, and what it said at the end of its turns is still found", async () => {
    app.store.workspaces.put(space("w1"));
    app.store.inbox.put({ id: "r", workspaceId: "w1", kind: "report", body: "The login works now.", at: 50, to: "user" });
    app.search.keep("w1", { by: "agent", own: true }, "The login works now.");
    app.search.keep("w1", { by: "agent", own: true }, "The login page needs one more test.");
    const { hits, skipped } = await find("login");
    expect(hits.map((h) => [h.by, h.kind, text(h.snippet)])).toEqual([["agent", "message", "The [login] page needs one more test."], ["agent", "report", "The [login] works now."]]);
    expect(skipped).toEqual([{ workspaceId: "w1", why: "stopped" }]);
    states.set("w1", "unreachable");
    expect((await find("login")).skipped).toEqual([{ workspaceId: "w1", why: "offline" }]);
  });

  test("why a running workspace couldn't be searched", async () => {
    app.store.workspaces.put(space("old"));
    app.store.workspaces.put(space("slow"));
    app.store.workspaces.put(space("gone"));
    for (const id of ["old", "slow", "gone"]) states.set(id, "running");
    answers.set("old", () => { throw new Error("unknown request search"); });
    answers.set("slow", () => { throw new Error("search timed out after 2s"); });
    answers.set("gone", () => { throw new Error("the workspace can't be reached right now"); });
    expect((await find("anything")).skipped).toEqual([{ workspaceId: "old", why: "old" }, { workspaceId: "slow", why: "timeout" }, { workspaceId: "gone", why: "offline" }]);
  });

  test("what a workspace sends is checked before it is shown", async () => {
    app.store.workspaces.put(space("w1"));
    states.set("w1", "running");
    answers.set("w1", () => ({
      source: "terminal",
      partial: true,
      more: "lots",
      hits: [
        { by: "agent", text: "the login \x1b[31mredirect\x1b[0m", find: { terminal: "agent-1", line: 40, term: "login" } },
        { by: "agent", text: "on a shell", find: { terminal: "shell-2", line: 3, term: "shell" } },
        { by: "agent", text: "login in the future", at: 9e20 },
        { by: "nobody", text: "login" },
      ],
    }));
    const { hits, skipped, more } = await find("login");
    expect(hits.map((h) => [h.kind, text(h.snippet), h.find])).toEqual([
      ["message", "[login] in the future", undefined],
      ["terminal", "the [login] [31mredirect[0m", { terminal: "agent-1", line: 40, term: "login" }],
    ]);
    // A clock that runs ahead is brought back.
    expect(hits[0]!.at).toBeLessThanOrEqual(Date.now());
    expect(hits[1]!.at).toBeUndefined();
    expect([skipped, more]).toEqual([[{ workspaceId: "w1", why: "partial" }], 0]);
  });

  test("newest first, a few per workspace, and the rest counted", async () => {
    app.store.workspaces.put(space("w1"));
    app.store.workspaces.put(space("w2"));
    for (let i = 0; i < 20; i++) app.store.inbox.put({ id: `q${i}`, workspaceId: "w1", kind: "ask", body: `login question ${i}`, at: 100 + i, to: "user" });
    app.store.inbox.put({ id: "old", workspaceId: "w2", kind: "ask", body: "login question from before", at: 10, to: "user" });
    app.store.inbox.put({ id: "new", workspaceId: "w2", kind: "ask", body: "login question from now", at: 500, to: "user" });
    const { hits, more } = await find("login");
    expect(hits.map((h) => h.at)).toEqual([500, 119, 118, 117, 116, 115, 114, 113, 112, 111, 110, 109, 108, 10]);
    expect(more).toBe(8);
  });

  test("when there are too many, every workspace is still in there", async () => {
    app.search.maxHits = 4;
    for (const [id, at] of [["w1", 100], ["w2", 50], ["w3", 1]] as const) {
      app.store.workspaces.put(space(id));
      app.store.inbox.put({ id: `q-${id}`, workspaceId: id, kind: "ask", body: `login ${id}`, at, to: "user" });
    }
    const { hits, more } = await find("login");
    expect(hits.map((h) => h.workspaceId)).toEqual(["w1", "w2", "w3"]);
    expect(more).toBe(0);
    app.store.inbox.put({ id: "q2", workspaceId: "w1", kind: "ask", body: "login again", at: 200, to: "user" });
    app.store.inbox.put({ id: "q3", workspaceId: "w1", kind: "ask", body: "login once more", at: 300, to: "user" });
    // The newest of each first, and what is left is counted.
    const limited = await find("login");
    expect(limited.hits.map((h) => h.at)).toEqual([300, 50, 1, 200]);
    expect(limited.more).toBe(1);
  });

  test("a project, or one workspace", async () => {
    const other: ProjectConfig = { ...project, id: "p11111", name: "docs" };
    app.store.projects.put(other);
    app.store.workspaces.put(space("w1", { prompt: "login" }));
    app.store.workspaces.put(space("w2", { prompt: "login" }));
    app.store.workspaces.put(space("w3", { prompt: "login", projectId: other.id }));
    expect((await find("login")).hits.map((h) => h.workspaceId).sort()).toEqual(["w1", "w2", "w3"]);
    expect((await find("login", { projectId: other.id })).hits.map((h) => h.workspaceId)).toEqual(["w3"]);
    expect((await find("login", { workspaceId: "w2" })).hits.map((h) => h.workspaceId)).toEqual(["w2"]);
    await expect(find("login", { workspaceId: "nope" })).rejects.toThrow("doesn't exist");
    await expect(find("  ")).rejects.toThrow("what should be searched for");
  });

  test("an orchestrator's tasks are found while their workspaces are there, and after", async () => {
    const lead = space("lead", { role: "orchestrator" });
    app.store.workspaces.put(lead);
    app.store.workspaces.put(space("api", { parentId: "lead", prompt: "Add the login endpoint" }));
    app.orchestrators.plan(lead, { brief: "Add the login endpoint", name: "api" });
    const task = app.store.tasks.all()[0]!;
    app.store.tasks.put({ ...task, workspaceId: "api", state: "review", report: "The login endpoint is in." });
    // Its workspace has the brief as its task and the report in its inbox.
    expect((await find("login")).hits.map((h) => h.workspaceId)).toEqual(["api"]);
    app.store.workspaces.delete("api");
    expect((await find("login")).hits.map(brief)).toEqual(["lead agent brief " + task.at + " Add the [login] endpoint", "lead agent report - The [login] endpoint is in."]);
  });

  test("what is kept is cut, and the oldest goes", () => {
    app.store.workspaces.put(space("w1"));
    app.search.keep("w1", { by: "person" }, "  " + "x".repeat(30_000) + "  ");
    expect(app.store.said.get("w1")!.said).toEqual([{ by: "person", own: false, text: "x".repeat(20_000), at: expect.any(Number) }]);
    app.search.keepMost = 3;
    for (let i = 0; i < 5; i++) app.search.keep("w1", { by: "mindhead" }, `news ${i}`);
    expect(app.store.said.get("w1")!.said.map((s) => s.text)).toEqual(["news 2", "news 3", "news 4"]);
    app.search.keep("w1", { by: "person" }, "   ");
    expect(app.store.said.get("w1")!.said).toHaveLength(3);
  });
});
