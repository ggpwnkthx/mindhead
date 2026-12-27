/** An agent whose harness waits at a prompt in its terminal: what is typed there could answer it (#77). */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createServer } from "node:net";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import type { AgentState, ProjectConfig, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { createDemo } from "../../src/demo/index.ts";
import { AgentStatus } from "../../src/guest/status.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { programStatus, Terminal } from "../../src/guest/terminals.ts";
import { serve } from "../../src/server/server.ts";
import { Kind, Peer } from "../../src/shared/protocol.ts";
import { isBlank } from "../../src/shared/plain.ts";
import { AtPrompt, failure, HalfTyped, thrown } from "../../src/shared/prompt.ts";
import { agentStatus } from "../../src/core/untrusted.ts";

const { Controller } = await import("../../src/core/controller.ts");
const { createApi } = await import("../../src/server/api.ts");

/** Nothing anybody could see: control characters, spaces, and marks without a shape. */
const BLANK = ["", " \n\t", "\x1b", "\x01\x02\x7f", "\r\n\x03\r\n", "\u200b\ufeff", "\x9b"];

test("a text is blank when nothing of it could be seen", () => {
  for (const text of BLANK) expect(isBlank(text)).toBe(true);
  for (const text of ["y", "\x1b[A", " . ", "é", "是", "👍"]) expect(isBlank(text)).toBe(false);
});

describe("what the controller types", () => {
  const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
  const lead: WorkspaceConfig = { id: "w00000", name: "lead", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/lead", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
  const config: WorkspaceConfig = { ...lead, id: "w11111", name: "api", parentId: lead.id };
  let app: ControllerType;
  let calls: { method: string; p: any }[];
  /** What the supervisor answers when it is to type. */
  let answer: unknown;
  const live = () => (app.workspaces as any).live.get(config.id);
  const agent = (state: AgentState, rest: Partial<Workspace["agent"]> = {}) => { live().agent = { state, since: Date.now(), ...rest }; };
  const typed = () => calls.filter((c) => c.method === "term.type").map((c) => c.p.text);
  const items = () => app.queue.view(config.id).items.map((m) => m.text);
  const thrownBy = (job: Promise<unknown>) => job.then(() => undefined, (err: Error) => err);

  beforeEach(() => {
    app = new Controller();
    app.changed = () => {};
    calls = [];
    answer = undefined;
    app.store.projects.put(project);
    for (const w of [lead, config]) {
      app.store.workspaces.put(w);
      (app.workspaces as any).live.set(w.id, {
        state: "running", agent: { state: "idle", since: 1 }, ports: [], terminals: [{ id: "agent-1", n: 1, title: "x", kind: "agent", cols: 80, rows: 24, running: true }],
        link: { close() {}, call: async (method: string, p: any) => { calls.push({ method, p }); return method === "term.type" ? answer : undefined; } },
      });
    }
  });
  afterEach(() => {
    for (const c of [app.store.queued, app.store.said, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
    app.store.close();
  });

  test("nothing goes to one that waits in its terminal, and the refusal says at what", async () => {
    agent("waiting", { message: "Allow this command?\nrm -rf old" });
    const err = await thrownBy(app.queue.say(config.id, "go on"));
    expect(err).toBeInstanceOf(AtPrompt);
    expect(err!.message).toBe('it waits at a prompt in its terminal ("Allow this command?"), and Enter could answer that. Nothing was typed. Answer it there first');
    agent("waiting");
    expect((await thrownBy(app.workspaces.say(config.id, "go on")))!.message).toStartWith("it waits at a prompt in its terminal, and");
    expect(typed()).toEqual([]);
    expect(app.store.said.get(config.id)).toBeUndefined();
  });

  test("a refused Send now leaves the message queued at its place, and a forced one sends it", async () => {
    const [, two] = ["one", "two", "three"].map((text) => app.queue.add(config.id, text));
    agent("waiting", { message: "Allow this?" });
    const turn = { began: true, sentAt: 5 };
    (app.queue as any).turns.set(config.id, turn);
    expect(await thrownBy(app.queue.send({ workspaceId: config.id, id: two!.id }))).toBeInstanceOf(AtPrompt);
    expect([items(), typed()]).toEqual([["one", "two", "three"], []]);
    // Nothing went in, so the turn that was waited for still is.
    expect((app.queue as any).turns.get(config.id)).toBe(turn);
    expect(await app.queue.send({ workspaceId: config.id, id: two!.id, force: true })).toBe("sent");
    expect([items(), typed()]).toEqual([["one", "three"], ["two"]]);
    expect(await app.queue.say(config.id, "yes", "person", true)).toBe("sent");
    expect(typed()).toEqual(["two", "yes"]);
    // The supervisor is told that it may.
    expect(calls.filter((c) => c.method === "term.type").map((c) => c.p.notAtPrompt)).toEqual([false, false]);
  });

  test("one that is at work, idle, or asked something through Mindhead is sent to as before", async () => {
    for (const state of ["idle", "working"] as const) {
      agent(state);
      expect(await app.queue.say(config.id, state)).toBe("sent");
    }
    app.store.inbox.put({ id: "q1", workspaceId: config.id, kind: "ask", body: "Cents?", at: 1, to: "user" });
    expect(app.workspaces.get(config.id).agent).toMatchObject({ state: "waiting", asks: "person" });
    expect(await app.queue.say(config.id, "cents")).toBe("sent");
    expect(typed()).toEqual(["idle", "working", "cents"]);
  });

  test("a question in the inbox doesn't hide a prompt that its harness shows at the same time", async () => {
    app.store.inbox.put({ id: "q1", workspaceId: config.id, kind: "ask", body: "Cents?", at: 1, to: "user" });
    agent("waiting", { message: "Allow this?" });
    expect(app.workspaces.get(config.id).agent).toMatchObject({ asks: "person", message: "Cents?" });
    expect(await thrownBy(app.queue.say(config.id, "cents"))).toMatchObject({ line: "Allow this?" });
    expect(typed()).toEqual([]);
    // And one that only the supervisor knows of yet is still its to refuse.
    agent("working");
    await app.queue.say(config.id, "cents");
    expect(calls.at(-1)!.p.notAtPrompt).toBe(true);
    answer = { atPrompt: { line: "And this?" } };
    expect(await thrownBy(app.queue.say(config.id, "cents"))).toMatchObject({ line: "And this?" });
  });

  test("only a real yes forces, not a word that comes over the wire", async () => {
    const api = createApi(app);
    const item = app.queue.add(config.id, "one");
    agent("waiting");
    for (const force of ["false", "true", 1, {}] as any[]) {
      for (const send of [() => api["queue.send"]({ workspaceId: config.id, text: "x", force }), () => api["queue.send"]({ workspaceId: config.id, id: item.id, force }), () => api["agent.say"]({ id: config.id, text: "x", force })]) expect(await thrownBy(send())).toBeInstanceOf(AtPrompt);
    }
    expect([typed(), items()]).toEqual([[], ["one"]]);
    // The refusal names the terminal, also over the wire, and a yes may name it back. For another one it is no yes: the message waits.
    const refused = failure(await thrownBy(api["queue.send"]({ workspaceId: config.id, id: item.id })));
    expect(refused.atPrompt).toEqual({ line: undefined, terminal: "agent-1" });
    expect((thrown(refused) as AtPrompt).terminal).toBe("agent-1");
    expect(await api["queue.send"]({ workspaceId: config.id, id: item.id, force: "agent-2" })).toBe("later");
    expect([typed(), items()]).toEqual([[], ["one"]]);
    expect(await api["queue.send"]({ workspaceId: config.id, id: item.id, force: "agent-1" })).toBe("sent");
    expect(await api["queue.send"]({ workspaceId: config.id, text: "two", force: true })).toBe("sent");
  });

  test("a text whose Enter wasn't pressed isn't sent, and the refusal doesn't say that nothing was typed", async () => {
    const one = app.queue.add(config.id, "one");
    answer = { atPrompt: { line: "Allow this?" }, half: true };
    const err = await thrownBy(app.queue.send({ workspaceId: config.id, id: one.id }));
    expect(err).toBeInstanceOf(HalfTyped);
    expect(err).not.toBeInstanceOf(AtPrompt);
    expect(err!.message).toContain('("Allow this?")');
    expect(err!.message).not.toContain("Nothing was typed");
    expect(items()).toEqual(["one"]);
    expect(app.store.said.get(config.id)).toBeUndefined();
    expect((app.queue as any).turns.size).toBe(0);
  });

  test("what a workspace says of its agent, asks and reports can't act on the terminal that reads it", async () => {
    const nasty = "real\x1b[2Jfake\u202e\x9b1m";
    const s = new AgentStatus(() => {}, "generic");
    s.program({ kind: "agent" } as Terminal, programStatus(`state=blocked:msg=${Buffer.from(nasty).toString("base64")}`)!);
    live().agent = agentStatus({ state: s.state, message: s.message, since: 1 });
    const wait = () => app.agents.handle(lead.id, "wait", { name: "api" }) as Promise<any>;
    expect(await wait()).toMatchObject({ state: "waiting", message: "real[2Jfake1m" });
    await app.agents.handle(config.id, "ask", { question: nasty });
    expect((await wait()).question.body).toBe("real[2Jfake1m");
    await app.agents.handle(config.id, "report", { body: `${nasty}\n\tdone` });
    expect((await wait()).report).toBe("real[2Jfake1m\n\tdone");
  });

  test("review notes that were refused are still there to send, and go with force", async () => {
    app.addNote({ workspaceId: config.id, path: "a.ts", side: "new", line: 1, code: "x", body: "Why?" });
    const unsent = () => app.store.notes.all().filter((n) => n.workspaceId === config.id && !n.sentAt).length;
    try {
      agent("waiting");
      expect(await thrownBy(app.sendNotes(config.id))).toBeInstanceOf(AtPrompt);
      expect(unsent()).toBe(1);
      expect(await app.sendNotes(config.id, undefined, true)).toBe("sent");
      expect([unsent(), typed().length]).toEqual([0, 1]);
    } finally { for (const n of app.store.notes.all()) app.store.notes.delete(n.id); }
  });

  test("a goal for an orchestrator that comes up at a prompt waits in its queue", async () => {
    app.store.workspaces.put({ ...lead, role: "orchestrator" });
    const at = (app.workspaces as any).live.get(lead.id);
    at.state = "stopped";
    app.workspaces.start = async () => { Object.assign(at, { state: "running", agent: { state: "waiting", since: 1 } }); return undefined as never; };
    await app.orchestrators.begin(project.id, "Build the shop");
    await Bun.sleep(5);
    expect(typed()).toEqual([]);
    expect(app.queue.view(lead.id).items.map((m) => m.text)).toEqual(["Build the shop"]);
  });

  test("a goal for an orchestrator that waits at a prompt is refused, and goes in with force", async () => {
    app.store.workspaces.put({ ...lead, role: "orchestrator" });
    app.issues = async () => [{ number: 12, title: "Cents", body: "", url: "https://x/12", labels: [] }];
    const api = createApi(app);
    const ways = [(force?: any) => api["orchestrator.begin"]({ projectId: project.id, goal: "Build the shop", force }), (force?: any) => api["orchestrator.issues"]({ projectId: project.id, numbers: [12], force })];
    const at = (app.workspaces as any).live.get(lead.id);
    app.orchestrators.pause(project.id, "person");
    try {
      for (const give of ways) {
        // One that the controller knows of, and one that only the supervisor does.
        at.agent = { state: "waiting", since: 1, message: "Allow this?" };
        for (const force of [undefined, false, "true", 1]) expect(await thrownBy(give(force))).toMatchObject({ line: "Allow this?" });
        expect(typed()).toEqual([]);
        at.agent = { state: "working", since: 1 };
        answer = { atPrompt: { line: "And this?" } };
        expect(await thrownBy(give())).toMatchObject({ line: "And this?" });
        expect(await thrownBy(give())).toBeInstanceOf(AtPrompt);
        // It wasn't told anything, so a project that is paused still is, and nothing waits to go in later.
        expect(app.project(project.id).orchestrator?.paused).toBe("person");
        expect(app.queue.view(lead.id).items).toEqual([]);
        answer = undefined;
        calls = [];
      }
      at.agent = { state: "waiting", since: 1, message: "Allow this?" };
      for (const give of ways) expect(await give(true)).toMatchObject({ id: lead.id });
      expect(typed()).toEqual(["Build the shop", expect.stringContaining("#12")]);
      expect(calls.filter((c) => c.method === "term.type").map((c) => c.p.notAtPrompt)).toEqual([false, false]);
      expect(app.project(project.id).orchestrator?.paused).toBeUndefined();
    } finally { app.store.projects.put(project); }
  });

  test("force is for the prompt somebody saw: one that comes up as a stopped orchestrator starts isn't answered", async () => {
    app.store.workspaces.put({ ...lead, role: "orchestrator" });
    const at = (app.workspaces as any).live.get(lead.id);
    at.state = "stopped";
    app.workspaces.start = async () => { Object.assign(at, { state: "running", agent: { state: "waiting", since: 1 } }); return undefined as never; };
    await app.orchestrators.begin(project.id, "Build the shop", { force: true });
    await Bun.sleep(5);
    expect(typed()).toEqual([]);
    expect(app.queue.view(lead.id).items.map((m) => m.text)).toEqual(["Build the shop"]);
  });

  test("a prompt that only the supervisor knows of yet refuses as well", async () => {
    const one = app.queue.add(config.id, "one");
    answer = { atPrompt: { line: "Trust this folder?\x1b[2J" } };
    const err = await thrownBy(app.queue.send({ workspaceId: config.id, id: one.id }));
    expect(err).toMatchObject({ line: "Trust this folder?[2J" });
    expect(items()).toEqual(["one"]);
    expect(app.store.said.get(config.id)).toBeUndefined();
  });

  test("another agent is told how to look, and has to say so too", async () => {
    app.store.inbox.put({ id: "r1", workspaceId: config.id, kind: "report", body: "Done", at: 1, to: lead.id });
    agent("waiting", { message: "Allow this?" });
    const send = (p: object) => app.agents.handle(lead.id, "send", { name: "api", text: "yes", ...p });
    const err = await thrownBy(send({ force: "true" }));
    expect(err!.message).toBe('api waits at a prompt in its terminal, which says:\n> Allow this?\nEnter could answer that, so nothing was typed. Look with "mindhead read api". To type your text there all the same, add --force');
    // It wasn't told anything, so its report still stands.
    expect(app.store.inbox.get("r1")!.answeredAt).toBeUndefined();
    expect(await send({ force: true })).toEqual({ how: "sent" });
    expect(app.store.inbox.get("r1")!.answeredAt).toBeNumber();
  });

  test("a text with nothing in it is refused, also with force", async () => {
    for (const text of BLANK) {
      expect(() => app.queue.add(config.id, text)).toThrow("there is nothing to say");
      await expect(app.queue.send({ workspaceId: config.id, text, force: true })).rejects.toThrow("there is nothing to say");
      await expect(app.workspaces.say(config.id, text, "person", true)).rejects.toThrow("there is nothing to say");
    }
    expect([calls, items()]).toEqual([[], []]);
  });

  test("the refusal is still one after it went over the wire, and other errors aren't", () => {
    const over = (err: unknown) => thrown(JSON.parse(JSON.stringify(failure(err))));
    expect(over(new AtPrompt("Allow this?"))).toMatchObject({ line: "Allow this?", message: new AtPrompt("Allow this?").message });
    expect(over(new AtPrompt())).toBeInstanceOf(AtPrompt);
    expect(over(new Error("no"))).not.toBeInstanceOf(AtPrompt);
  });
});

test("the server says that it is a prompt, and not only that it failed", async () => {
  const demo = createDemo();
  demo.app.state().workspaces.find((w) => w.id === "w_docs")!.agent = { state: "waiting", since: 1, message: "Allow this?" };
  const server = await serve({ port: 0, demo });
  try {
    const send = async (p: object) => (await fetch(`${server.info.url}/api/agent.say`, { method: "POST", headers: { Authorization: `Bearer ${server.info.token}` }, body: JSON.stringify({ id: "w_docs", text: "hi", ...p }) })).json();
    expect(await send({})).toEqual(failure(new AtPrompt("Allow this?")));
    expect(await send({ force: true })).toEqual({ result: "sent" });
  } finally { server.stop(); }
});

describe("in the workspace", () => {
  const events = { exit() {}, activity() {}, attention() {} };
  const open = (script: string, more: object = {}) => new Terminal(1, { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", script], env: { PATH: process.env.PATH! } }, { ...events, ...more });
  const until = async (what: string, is: () => boolean | Promise<boolean>) => { for (const end = Date.now() + 4000; !(await is()); await Bun.sleep(5)) if (Date.now() > end) throw new Error(`never: ${what}`); };
  const shows = (t: Terminal, text: string) => until(text, async () => (await t.text(20)).includes(text));

  test("a text with nothing in it types nothing, and doesn't press Enter", async () => {
    const t = open("stty raw -echo; echo ready; head -c 3 | od -An -tx1; cat");
    try {
      await shows(t, "ready");
      for (const text of BLANK) await t.type(text, true);
      await t.type("hi", true);
      // These are the first bytes that came.
      await shows(t, "68 69 0d");
    } finally { t.close(); }
  });

  test("mindhead send passes --force on, and only when it is there", async () => {
    // The real command line, on a socket of the test's own in the place of the supervisor's.
    const path = join(tempDir("mindhead-test-"), "guest.sock");
    const heard: any[] = [];
    const server = createServer((socket) => {
      const peer = new Peer((data) => socket.write(data), { onRequest: async (_, p) => { heard.push(p); return { how: "sent" }; } });
      socket.on("data", (data) => peer.feed(data as Buffer));
    }).listen(path);
    const at = (file: string) => JSON.stringify(join(import.meta.dir, "../../src/guest", file));
    const script = `Bun.plugin({ name: "socket", setup: (b) => void b.onLoad({ filter: /guest\\/supervisor\\.ts$/ }, () => ({ loader: "ts", contents: ${JSON.stringify(`export const SOCKET = ${JSON.stringify(path)}; export const guide = () => "";`)} })) });
      const { runCli } = await import(${at("cli.ts")}); await runCli("send", process.argv.slice(1)); process.exit(0);`;
    try {
      for (const args of [["api", "go on"], ["api", "go on", "--force"]]) {
        const run = Bun.spawn([process.execPath, "-e", script, "--", ...args], { stdout: "pipe", stderr: "pipe" });
        expect([await new Response(run.stderr).text(), await run.exited]).toEqual(["", 0]);
      }
      expect(heard.map((p) => [p.command, p.params.text, p.params.force])).toEqual([["send", "go on", undefined], ["send", "go on", true]]);
    } finally { server.close(); }
  });

  test("a program that asks whether its status is wanted hears yes, and what it says of itself is passed on", async () => {
    const heard: unknown[] = [];
    const msg = Buffer.from("Allow this?").toString("base64");
    const t = open(`stty raw -echo; printf '\\033]7501;?\\033\\\\'; head -c 10 | od -An -c; printf '\\033]7501;state=blocked:app=pi:kind=permission:msg=${msg}\\033\\\\\\033]7501;state=working:app=pi\\033\\\\'; cat`, { status: (_: Terminal, s: unknown) => heard.push(s) });
    try {
      await until("both", () => heard.length === 2);
      expect(heard).toEqual([{ state: "blocked", message: "Allow this?" }, { state: "working" }]);
      expect((await t.text(5)).replace(/\s+/g, " ")).toContain("033 ] 7 5 0 1 ; ? 033 \\");
    } finally { t.close(); }
    for (const data of ["", "?", "state=", "state=asleep", "app=pi", "state"]) expect(programStatus(data)).toBeUndefined();
  });

  test("a dialog that a program reports is waiting until it says that it is over, whatever moves behind it", () => {
    const terminal = { kind: "agent" } as Terminal;
    const s = new AgentStatus(() => {}, "generic", undefined, 1);
    const moves = () => { for (let i = 0; i < 4; i++) { s.activity(terminal, false); Bun.sleepSync(2); } };
    s.launched("generic");
    // What it says when it isn't waiting changes nothing: that shows from outside.
    s.program(terminal, { state: "done" });
    expect(s.state).toBe("starting");
    s.program(terminal, { state: "blocked", message: "Allow this?" });
    moves();
    s.attention(terminal, undefined);
    expect(s).toMatchObject({ state: "waiting", message: "Allow this?" });
    s.program(terminal, { state: "working" });
    expect(s.state).toBe("working");
    for (const [over, state] of [["idle", "idle"], ["done", "idle"], ["error", "idle"], ["clear", "starting"]] as const) {
      s.program(terminal, { state: "blocked" });
      expect(s.state).toBe("waiting");
      s.program(terminal, { state: over });
      expect(s.state).toBe(state);
    }
    moves();
    expect(s.state).toBe("working");
    // Claude Code has hooks for this.
    s.launched("claude");
    s.program(terminal, { state: "blocked" });
    expect(s.state).toBe("starting");
  });

  test("a Codex turn-complete hook leaves a reported permission dialog waiting", () => {
    const terminal = { kind: "agent" } as Terminal;
    const s = new AgentStatus(() => {}, "codex");
    s.launched("codex");
    s.program(terminal, programStatus("state=blocked:app=codex:kind=permission")!);
    s.hook("codex", { type: "agent-turn-complete", "last-assistant-message": '{"title":"Request approval"}' });
    expect(s.state).toBe("waiting");
    s.program(terminal, programStatus("state=working:app=codex")!);
    expect(s.state).toBe("working");
    s.hook("codex", { type: "agent-turn-complete", "last-assistant-message": "Finished." });
    expect(s).toMatchObject({ state: "idle", message: "Finished." });
  });

  test("the supervisor looks once more before it types, and types all the same when it is told to", async () => {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} }) as any;
    s.checkpoint = async () => {};
    const call = (method: string, p: object): Promise<any> => s.request({} as never, method, p);
    await call("term.open", { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", "stty raw -echo; echo ready; cat"], status: "generic" });
    const terminal: Terminal = s.terminals.get("agent-1");
    try {
      await shows(terminal, "ready");
      s.status.program(terminal, { state: "blocked", message: "Allow this?" });
      expect(await call("term.type", { id: "agent-1", text: "one", notAtPrompt: true })).toEqual({ atPrompt: { line: "Allow this?" } });
      expect(await call("term.type", { id: "agent-1", text: "two", notAtPrompt: false })).toBeUndefined();
      await shows(terminal, "two");
      s.status.program(terminal, { state: "idle" });
      expect(await call("term.type", { id: "agent-1", text: "three", notAtPrompt: true })).toBeUndefined();
      await shows(terminal, "three");
      // Keeping what the code is now takes a moment, and the prompt may come up in it.
      s.checkpoint = async () => s.status.program(terminal, { state: "blocked", message: "And this?" });
      expect(await call("term.type", { id: "agent-1", text: "four", notAtPrompt: true })).toEqual({ atPrompt: { line: "And this?" } });
      await Bun.sleep(50);
      expect(await terminal.text(20)).not.toContain("one");
      expect(await terminal.text(20)).not.toContain("four");
    } finally { await call("term.close", { id: "agent-1" }); }
  });

  /** A supervisor with an agent in a real terminal. What is written into that is kept, each with how the agent stood right then. */
  const supervised = async (more: object = {}, script = "stty raw -echo; echo ready; cat") => {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} }) as any;
    s.checkpoint = async () => {};
    const call = (method: string, p: object): Promise<any> => s.request({} as never, method, p);
    await call("term.open", { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", script], status: "generic", ...more });
    const t: Terminal = s.terminals.get("agent-1");
    const writes: string[] = [];
    const write = t.write.bind(t);
    t.write = (data) => { writes.push(`${s.status.state === "waiting" ? "AT PROMPT " : ""}${JSON.stringify(String(data))}`); write(data); };
    await shows(t, "ready");
    return { s, t, call, writes, idle: () => { s.status.blocked = false; s.status.set("idle"); }, close: () => call("term.close", { id: "agent-1" }) };
  };
  const bell = (s: any, t: Terminal) => s.status.attention(t, "Allow?");
  const blocks = (s: any, t: Terminal) => s.status.program(t, { state: "blocked", message: "Allow?" });

  test("what is told by itself isn't, when the agent stops being idle while the code is kept", async () => {
    const { s, t, call, writes, idle, close } = await supervised();
    try {
      for (const asks of [bell, blocks, (s: any) => s.status.set("working"), (_: any, t: Terminal) => { t.input(Buffer.from("half a sen")); writes.length = 0; }]) {
        // Being idle again ends a turn, and keeps the code as well.
        s.checkpoint = async () => {};
        idle();
        s.checkpoint = async () => asks(s, t);
        expect(await call("agent.tell", { text: "queued" })).toEqual({ taken: false });
        expect(writes).toEqual([]);
      }
      t.input(Buffer.from("\x15"));
      writes.length = 0;
      s.checkpoint = async () => {};
      idle();
      expect(await call("agent.tell", { text: "queued" })).toEqual({ taken: true });
      expect(writes).toEqual(['"queued"', '"\\r"']);
    } finally { await close(); }
  });

  test("a prompt that comes up between a text and its Enter keeps the Enter back, and what waited behind it too", async () => {
    for (const asks of [bell, blocks]) {
      const { s, t, call, writes, idle, close } = await supervised();
      try {
        idle();
        const both = ["first text", "second text"].map((text) => call("term.type", { id: "agent-1", text, notAtPrompt: true }));
        await until("the first", () => writes.length > 0);
        asks(s, t);
        expect(await Promise.all(both)).toEqual([{ atPrompt: { line: "Allow?" }, half: true }, { atPrompt: { line: "Allow?" } }]);
        expect(writes).toEqual(['"first text"']);
        // Sent again after the prompt, it stands there still, and only its Enter was missing.
        idle();
        expect(await call("agent.tell", { text: "first text" })).toEqual({ taken: true });
        expect(writes).toEqual(['"first text"', '"\\r"']);
        expect(await call("agent.tell", { text: "first text" })).toEqual({ taken: true });
        expect(writes).toHaveLength(4);
      } finally { await close(); }
    }
  });

  test("a text that is gone from the screen after a prompt is typed as a whole again", async () => {
    const { s, t, call, writes, idle, close } = await supervised({}, "stty raw -echo; echo ready; head -c 10 >/dev/null; cat");
    try {
      idle();
      const sent = call("term.type", { id: "agent-1", text: "first text", notAtPrompt: true });
      await until("the text", () => writes.length > 0);
      blocks(s, t);
      expect(await sent).toMatchObject({ half: true });
      idle();
      expect(await call("agent.tell", { text: "first text" })).toEqual({ taken: true });
      expect(writes).toEqual(['"first text"', '"first text"', '"\\r"']);
    } finally { await close(); }
  });

  test("a prompt that the terminal has said, but that wasn't read yet, counts", async () => {
    const { t, call, writes, idle, close } = await supervised();
    try {
      idle();
      // It arrives, and is only looked at a few milliseconds later.
      (t as any).receive(Buffer.from("\x1b]7501;state=blocked\x1b\\"));
      expect(await call("term.type", { id: "agent-1", text: "x", notAtPrompt: true })).toMatchObject({ atPrompt: {} });
      expect(writes).toEqual([]);
    } finally { await close(); }
  });

  test("a text for a program that has ended isn't taken for typed", async () => {
    const { t, call, idle, close } = await supervised({}, "echo ready; sleep 0.1");
    try {
      await until("its end", () => !t.running);
      idle();
      expect(await call("agent.tell", { text: "x" })).toEqual({ taken: false });
      for (const submit of [true, false]) await expect(call("term.type", { id: "agent-1", text: "x", submit, notAtPrompt: true })).rejects.toThrow("has ended");
    } finally { await close(); }
  });

  test("the task that is typed at the start waits until a prompt is over, and nothing goes ahead of it", async () => {
    // A program says itself when its dialog is over. After a bell only somebody's keys tell.
    const over: [typeof bell, (s: any, t: Terminal) => void][] = [
      [blocks, (s, t) => s.status.program(t, { state: "idle" })],
      [bell, (s, t) => s.binary({}, { kind: Kind.TermIn, channel: t.n, payload: Buffer.from("\r") })],
    ];
    await Promise.all(over.map(async ([asks, answer]) => {
      const { s, t, call, writes, close } = await supervised({ typeWhenReady: "initial" });
      try {
        asks(s, t);
        await Bun.sleep(1300);
        expect(writes).toEqual([]);
        // Looking around in the dialog isn't an answer.
        s.binary({}, { kind: Kind.TermIn, channel: t.n, payload: Buffer.from("\x1b[B") });
        expect(s.status.state).toBe("waiting");
        writes.length = 0;
        answer(s, t);
        writes.length = 0;
        expect(s.status.state).not.toBe("waiting");
        s.status.set("idle");
        expect(await call("agent.tell", { text: "news" })).toEqual({ taken: false });
        await until("the task", () => writes.length === 2);
        expect(writes).toEqual(['"initial"', '"\\r"']);
        await until("the news", async () => (await call("agent.tell", { text: "news" })).taken);
      } finally { await close(); }
    }));
  });
  describe("Claude Code, with a prompt that its hooks don't hold", () => {
    const RULE = "─".repeat(60);
    const PROMPT = `ready\n${RULE}\n Bash command\n touch made.txt\n Do you want to proceed?\n ❯ 1. Yes\n   2. No\n tab to amend · esc to cancel`;
    const BOX = `ready\n${RULE}\n❯ \n${RULE}\n  ? for shortcuts`;
    const TOUCH = { tool_name: "Bash", tool_input: { command: "touch made.txt" } };
    const ASKS = ["PermissionRequest", TOUCH] as const;
    const NETWORK = ["Notification", { notification_type: "permission_prompt", message: "Claude needs your permission to use the network" }] as const;
    // Draws the first screen, and the second once a key is pressed.
    const script = 'stty raw -echo; printf "%s" "$1" | sed "s/$/\\r/"; head -c 1 >/dev/null; printf "\\033[2J\\033[H%s" "$2" | sed "s/$/\\r/"; cat';
    const claude = async (first: string, second = BOX) => {
      const all = await supervised({ status: "claude", argv: ["bash", "-c", script, "claude", first, second] });
      const hooks = async (...events: (readonly [string, object?])[]) => { for (const [hook_event_name, data] of events) await all.call("hook", { source: "claude", data: { hook_event_name, ...data } }); };
      const refused = async (line: string) => {
        expect(await all.call("term.type", { id: "agent-1", text: "hi", notAtPrompt: true })).toEqual({ atPrompt: { line } });
        expect(await all.call("agent.tell", { text: "queued" })).toEqual({ taken: false });
        expect(all.writes).toEqual([]);
      };
      return { ...all, hooks, refused };
    };

    test("nothing is typed at the second of two equal permission requests, though the first one's tool is done", async () => {
      // Nothing to go by on the screen: the hooks alone say it.
      const { hooks, refused, close } = await claude("ready");
      try {
        await hooks(["UserPromptSubmit"], ASKS, ASKS, ["PostToolUse", TOUCH]);
        await refused("Wants to run: touch made.txt");
      } finally { await close(); }
    });

    for (const [name, events, line, after] of [
      ["a prompt of something in the background that only a notification tells of, after the turn", [["UserPromptSubmit"], ["Stop"], NETWORK], NETWORK[1].message, "idle"],
      ["a prompt that is still there when its turn has ended", [["UserPromptSubmit"], ASKS, ["Stop"]], "Wants to run: touch made.txt", "idle"],
      ["a prompt that is still there when its turn has failed", [["UserPromptSubmit"], ASKS, ["StopFailure", { error: "rate_limit" }]], "Wants to run: touch made.txt", "failed"],
      ["a prompt that is still there when its hooks told of another's end", [["UserPromptSubmit"], ASKS, ["PostToolUse", TOUCH], ["Stop"]], "Bash command", "idle"],
      ["a dialog that comes after a late word of the harness that ran before", [["SessionEnd"]], "Bash command", "starting"],
    ] as const) test(`nothing is typed at ${name}, until the box is back`, async () => {
      const { s, t, writes, call, hooks, refused, close } = await claude(PROMPT);
      try {
        await hooks(...events);
        await until("the look", () => s.status.state === "waiting" && !s.status.failed && s.status.message === line);
        await refused(line);
        // Somebody answers it there.
        t.write("n");
        writes.length = 0;
        await until("the box", () => s.status.state !== "waiting" || s.status.failed);
        expect([s.status.state, !!s.status.failed]).toEqual(after === "failed" ? ["waiting", true] : [after, false]);
        expect(await call("term.type", { id: "agent-1", text: "hi", notAtPrompt: true })).toBeUndefined();
        // A turn that failed still waits for somebody, but its box is there to write in.
        expect(writes.map((w) => w.replace("AT PROMPT ", ""))).toEqual(['"hi"', '"\\r"']);
      } finally { await close(); }
    });
  });
});
