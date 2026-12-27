import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { AgentState, ProjectConfig, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { AtPrompt } from "../../src/shared/prompt.ts";

const { Controller } = await import("../../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const config: WorkspaceConfig = { id: "w00000", name: "api", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/api", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };

// Never started: nothing here touches an engine. The agent is a stand-in that
// takes a message only while it is idle, as the supervisor does.
let app: ControllerType;
let typed: string[];
let atOnce: string[];
const live = () => (app.workspaces as any).live.get(config.id);
const agent = (state: AgentState, since = Date.now(), rest: Partial<Workspace["agent"]> = {}) => { live().agent = { state, since, ...rest }; };
const working = () => agent("working");
const idle = (ms = 0) => agent("idle", Date.now() - ms);
const flush = async () => { (app.queue as any).flush(); await Bun.sleep(0); };
const news = async () => { await (app.messenger as any).deliver(config.id); };
const texts = () => app.queue.view(config.id).items.map((m) => m.text);

beforeEach(() => {
  app = new Controller();
  typed = [];
  atOnce = [];
  app.store.projects.put(project);
  app.store.workspaces.put(config);
  (app.workspaces as any).live.set(config.id, {
    state: "running", agent: { state: "idle", since: Date.now() }, terminals: [], ports: [],
    link: { call: async (_method: string, p: { text: string }) => { if (live().agent.state !== "idle") return { taken: false }; typed.push(p.text); return { taken: true }; } },
  });
  (app.workspaces as any).say = async (_id: string, text: string) => void atOnce.push(text);
});
afterEach(() => {
  for (const c of [app.store.queued, app.store.said, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  for (const s of app.store.settings.all()) app.store.settings.delete(s.id);
  app.store.close();
});

test("the next message waits for the turn the one before started, not for a quiet terminal", async () => {
  app.queue.add(config.id, "first");
  app.queue.add(config.id, "second");
  await flush();
  expect(typed).toEqual(["first"]);
  // Nothing has happened yet: the terminal is quiet, but the turn hasn't begun.
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first"]);
  expect(app.queue.view(config.id).ready).toBe(false);
  // It works, and is idle again for a moment. Still its turn.
  working();
  await flush();
  idle();
  await flush();
  expect(typed).toEqual(["first"]);
  // Settled at idle: now the next one goes.
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first", "second"]);
  expect(texts()).toEqual([]);
});

test("a turn that ended too quickly to be seen still counts", async () => {
  app.queue.add(config.id, "first");
  app.queue.add(config.id, "second");
  await flush();
  // Time went by: the state was never seen as working, but it came back to idle after the message went in.
  (app.queue as any).turns.get(config.id).sentAt = Date.now() - 20_000;
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first", "second"]);
});

test("nothing is typed over a turn that never began", async () => {
  app.queue.add(config.id, "first");
  app.queue.add(config.id, "second");
  await flush();
  // Idle since before the first one went in: it hasn't started on it.
  agent("idle", Date.now() - 60_000);
  (app.queue as any).turns.get(config.id).sentAt = Date.now();
  await flush();
  expect(typed).toEqual(["first"]);
  // Not for ever: whatever went in didn't start a turn. It has still been idle since before that.
  agent("idle", Date.now() - 300_000);
  (app.queue as any).turns.get(config.id).sentAt = Date.now() - 200_000;
  await flush();
  expect(typed).toEqual(["first", "second"]);
});

test("the queue holds, and says why, when the agent waits for a person", async () => {
  const held = async (why: string) => { await flush(); expect(typed).toEqual([]); expect(app.queue.view(config.id)).toMatchObject({ ready: false, held: why }); };
  app.queue.add(config.id, "go on");
  agent("waiting", Date.now(), { message: "Which one?" });
  await held("It waits in its terminal: Which one?");
  agent("waiting", Date.now(), { failed: true, message: "It hit a rate limit" });
  await held("Its last turn failed: It hit a rate limit");
  agent("waiting", Date.now(), { failed: true });
  await held("Its last turn failed.");
  agent("idle");
  app.store.inbox.put({ id: "q1", workspaceId: config.id, kind: "ask", body: "Cents or a string?", at: 1, to: "user" });
  await held("It asked you something.");
  app.store.inbox.put({ id: "q1", workspaceId: config.id, kind: "ask", body: "Cents or a string?", at: 1, to: "user", answer: "Cents", answeredAt: 2 });
  app.store.inbox.put({ id: "q2", workspaceId: config.id, kind: "ask", body: "And the rest?", at: 3, to: "w99999" });
  await held("It waits for another agent's answer.");
  app.store.inbox.delete("q2");
  agent("idle", Date.now(), { signedOut: true });
  await held("Its harness isn't signed in.");
  live().state = "stopped";
  await held("Its workspace is stopped.");
  live().state = "unreachable";
  live().detail = "Waiting for its host";
  await held("Mindhead can't reach its workspace: Waiting for its host");
  live().state = "running";
  live().detail = undefined;
  agent("exited");
  await held("Its harness isn't running.");
  // Once it can listen again, the message goes, and nothing was lost.
  idle(10_000);
  await flush();
  expect(typed).toEqual(["go on"]);
  expect(texts()).toEqual([]);
  expect(app.queue.view(config.id).held).toBeUndefined();
});

test("edit, reorder, delete and clear", () => {
  const [a, b, c] = ["one", "two", "three"].map((text) => app.queue.add(config.id, text));
  app.queue.move(c!.id, 0);
  expect(texts()).toEqual(["three", "one", "two"]);
  app.queue.move(c!.id, 2);
  expect(texts()).toEqual(["one", "two", "three"]);
  expect(() => app.queue.move(c!.id, 3)).toThrow("between 1 and 3");
  expect(() => app.queue.move(c!.id, -1)).toThrow("between 1 and 3");
  expect(app.queue.update(b!.id, "  two, and a half\n").text).toBe("two, and a half");
  expect(() => app.queue.update(b!.id, " \n")).toThrow("nothing to say");
  expect(() => app.queue.update("gone", "x")).toThrow("isn't in the queue");
  expect(() => app.queue.add(config.id, "")).toThrow("nothing to say");
  expect(() => app.queue.add("nowhere", "x")).toThrow("doesn't exist");
  app.queue.delete(a!.id);
  expect(texts()).toEqual(["two, and a half", "three"]);
  // A message of another workspace keeps its own line.
  app.store.workspaces.put({ ...config, id: "w11111", name: "ui" });
  app.queue.add("w11111", "elsewhere");
  expect([texts(), app.queue.view("w11111").items.map((m) => m.text)]).toEqual([["two, and a half", "three"], ["elsewhere"]]);
  app.queue.clear(config.id);
  expect(texts()).toEqual([]);
  expect(app.queue.view("w11111").items).toHaveLength(1);
});

test("archiving keeps what was lined up, pauses it until it is back, and forgets the turn that was under way", async () => {
  const { queue } = app;
  queue.add(config.id, "first");
  queue.add(config.id, "second");
  await flush();
  expect(typed).toEqual(["first"]);
  working();
  // Its host is away, so Mindhead can only mark it.
  (app.hosts as any).engine = () => { throw new Error("its host is away"); };
  await app.workspaces.archive(config.id);
  // The person wrote these, so they stay; but nothing goes out, and nothing is waited for.
  expect(texts()).toEqual(["second"]);
  expect(queue.view(config.id)).toMatchObject({ paused: true, pausedBy: "archiving", held: "Its workspace is archived.", ready: false });
  expect((queue as any).turns.size).toBe(0);
  for (let i = 0; i < 3; i++) await flush();
  expect(typed).toEqual(["first"]);
  // Brought back, it goes on where it was.
  app.workspaces.unarchive(config.id);
  expect(queue.view(config.id)).not.toHaveProperty("paused");
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first", "second"]);
});

test("a queue that the person paused stays paused when its agent was archived and is back", async () => {
  const { queue } = app;
  (app.hosts as any).engine = () => { throw new Error("its host is away"); };
  queue.add(config.id, "first");
  queue.pause(config.id, true);
  await app.workspaces.archive(config.id);
  expect(queue.view(config.id)).toMatchObject({ paused: true });
  expect(queue.view(config.id)).not.toHaveProperty("pausedBy");
  app.workspaces.unarchive(config.id);
  idle(10_000);
  await flush();
  expect(typed).toEqual([]);
  expect(queue.view(config.id)).toMatchObject({ paused: true, ready: false });
  expect(queue.view(config.id).held).toBeUndefined();
  // Until the person says so.
  queue.pause(config.id, false);
  await flush();
  expect(typed).toEqual(["first"]);
  // Paused by them while it was away, it is theirs as well.
  await app.workspaces.archive(config.id);
  queue.pause(config.id, true);
  app.workspaces.unarchive(config.id);
  expect(queue.view(config.id)).toMatchObject({ paused: true });
});

test("Mindhead's news and the person's queue: one thing at a time, whoever waited longest first", async () => {
  const { messenger, queue } = app;
  // What waits, and since when. All of it is written within the same millisecond, so each age is said here.
  const queueAt = (text: string, at: number) => app.store.queued.put({ ...queue.add(config.id, text), at });
  const newsAt = (text: string, at: number) => { messenger.tell(config.id, text); app.store.messages.all().forEach((m) => app.store.messages.put({ ...m, at })); };
  // The person's message is older than the news: it goes first, and the news waits for its turn.
  queueAt("first", 1);
  newsAt("an agent finished", 2);
  await flush();
  await news();
  expect(typed).toEqual(["first"]);
  expect(app.store.messages.all()).toHaveLength(1);
  // The news may not jump into that turn.
  working();
  await flush();
  await news();
  expect(typed).toEqual(["first"]);
  // The turn ends. Now the news has waited longer than the person's next message.
  queueAt("second", 3);
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first"]);
  await news();
  expect(typed).toEqual(["first", "[Mindhead] an agent finished"]);
  // And the person's next message waits for the turn that news started.
  await flush();
  expect(typed).toHaveLength(2);
  working();
  await flush();
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first", "[Mindhead] an agent finished", "second"]);
  working();
  await flush();
  idle(10_000);
  await flush();

  // News that is older goes first, and the person's message waits for it. (The messenger pauses after a delivery; not here.)
  (app.messenger as any).resting.clear();
  newsAt("older news", 0);
  queueAt("third", 4);
  await flush();
  await news();
  expect(typed.slice(-1)).toEqual(["[Mindhead] older news"]);
  expect(texts()).toEqual(["third"]);
  working();
  await flush();
  idle(10_000);
  await flush();
  expect(typed.slice(-1)).toEqual(["third"]);
});

test("Mindhead's news is one text of everything that waits", async () => {
  const { messenger } = app;
  messenger.tell(config.id, "one");
  messenger.tell(config.id, "two");
  await news();
  expect(typed).toEqual(["[Mindhead] one\n\n[Mindhead] two"]);
  expect(app.store.messages.all()).toEqual([]);
});

test("every message that is typed into an agent goes through the queue's books", async () => {
  const { queue } = app;
  const child = { ...config, id: "w11111", name: "api", parentId: config.id };
  const lead = { ...config, id: "w22222", name: "lead", role: "orchestrator" as const };
  for (const w of [child, lead]) {
    app.store.workspaces.put(w);
    (app.workspaces as any).live.set(w.id, live());
  }
  const said = async (id: string, text: string, say: () => Promise<unknown>) => {
    queue.add(id, "mine");
    await say();
    expect(atOnce).toEqual([text]);
    // The queue knows that a turn was started, and the next message waits for it.
    idle(10_000);
    await flush();
    expect(typed).toEqual([]);
    expect(queue.view(id).ready).toBe(false);
    working();
    await flush();
    idle(10_000);
    await flush();
    expect(typed).toEqual(["mine"]);
    typed.length = 0;
    atOnce.length = 0;
  };
  // Another agent sends it something.
  await said(child.id, "from the parent", () => app.agents.handle(config.id, "send", { name: "api", text: "from the parent" }));
  // A person sends review notes.
  await said(child.id, "and one more thing", () => app.sendNotes(child.id, "and one more thing"));
  // A person gives an orchestrator its goal.
  await said(lead.id, "Ship the shop", () => app.orchestrators.begin(project.id, "Ship the shop"));
});

test("send now jumps the queue, and the rest waits for the turn it started", async () => {
  const { queue } = app;
  queue.add(config.id, "first");
  const second = queue.add(config.id, "second");
  await flush();
  working();
  // Sent while it is at work: it interrupts, as asked.
  await queue.send({ workspaceId: config.id, id: second.id });
  expect(atOnce).toEqual(["second"]);
  expect(texts()).toEqual([]);
  queue.add(config.id, "third");
  // The third one waits for the turn that the second started.
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first"]);
  working();
  await flush();
  idle(10_000);
  await flush();
  expect(typed).toEqual(["first", "third"]);
  // A new message can be sent at once as well, and it goes in as typed.
  await queue.send({ workspaceId: config.id, text: "  right now  " });
  expect(atOnce).toEqual(["second", "right now"]);
  await expect(queue.send({ workspaceId: config.id })).rejects.toThrow("nothing to say");
});

test("a message that couldn't be sent at once stays in the queue", async () => {
  const item = app.queue.add(config.id, "mine");
  (app.workspaces as any).say = async () => { throw new Error("api isn't running"); };
  await expect(app.queue.send({ workspaceId: config.id, id: item.id })).rejects.toThrow("isn't running");
  expect(texts()).toEqual(["mine"]);
  expect(app.queue.view(config.id).ready).toBe(true);
});

test("what wasn't typed starts no turn and ends none, however many were refused at once", async () => {
  const turns = () => (app.queue as any).turns as Map<string, unknown>;
  const { say } = app.workspaces;
  (app.workspaces as any).say = async () => { await Bun.sleep(1); throw new AtPrompt(); };
  await Promise.allSettled([app.queue.say(config.id, "x"), app.queue.say(config.id, "y")]);
  expect(turns().size).toBe(0);
  app.workspaces.say = say;
  await app.queue.say(config.id, "ok");
  const turn = turns().get(config.id);
  expect(turn).toBeDefined();
  for (const why of [new AtPrompt(), new Error("there is nothing to say"), new Error("api isn't running")]) {
    (app.workspaces as any).say = async () => { throw why; };
    await expect(app.queue.say(config.id, "z")).rejects.toThrow(why.message);
    expect(turns().get(config.id)).toBe(turn);
  }
});

test("while something is said at once, the queue and Mindhead's news type nothing", async () => {
  const typing = Promise.withResolvers<void>();
  (app.workspaces as any).say = () => typing.promise;
  app.queue.add(config.id, "mine");
  const said = app.queue.say(config.id, "now");
  await flush();
  expect(typed).toEqual([]);
  app.messenger.tell(config.id, "an agent finished");
  await news();
  expect([typed, app.queue.view(config.id).ready]).toEqual([[], false]);
  typing.resolve();
  await said;
  await flush();
  await news();
  // Now for the turn that it started.
  expect(typed).toEqual([]);
});

test("somebody typing in the terminal is not typed over", async () => {
  app.queue.add(config.id, "mine");
  // The supervisor, which sees the keys, says no.
  let asked = 0;
  const { link } = live();
  live().link = { call: async () => { asked++; return { taken: false }; } };
  await flush();
  expect([asked, texts()]).toEqual([1, ["mine"]]);
  // No turn was started, so it is tried again, and goes in once they are done.
  live().link = link;
  await flush();
  expect([typed, texts()]).toEqual([["mine"], []]);
});

test("a queue survives a restart, and is gone with its workspace", async () => {
  app.queue.add(config.id, "one");
  const second = app.queue.add(config.id, "two");
  app.queue.pause(config.id, true);
  app.store.close();
  app = new Controller();
  expect(app.queue.view(config.id)).toMatchObject({ paused: true, items: [{ text: "one" }, { text: "two" }] });
  app.queue.move(second.id, 0);
  expect(app.queue.view(config.id).items.map((m) => m.text)).toEqual(["two", "one"]);
  // The agent's turn was under way when Mindhead ended; it is picked up from what the agent says.
  expect(app.state().queued[config.id]).toMatchObject({ paused: true, ready: false, items: [{ text: "two" }, { text: "one" }] });
  app.store.workspaces.delete(config.id);
  await flush();
  expect(app.store.queued.all()).toEqual([]);
});

describe("taking out and putting back", () => {
  const lineUp = (...words: string[]) => words.map((text) => app.queue.add(config.id, text));
  const back = (taken: ReturnType<typeof app.queue.clear>) => app.queue.putBack(config.id, taken);

  test("a message goes back to its place, with its text", () => {
    const [, two] = lineUp("one", "two", "three");
    const taken = app.queue.delete(two!.id);
    expect(taken.items).toEqual([two!]);
    expect(texts()).toEqual(["one", "three"]);
    back(taken);
    expect(texts()).toEqual(["one", "two", "three"]);
    // Twice is once, and leaves alone what was changed since.
    app.queue.update(two!.id, "better");
    app.queue.move(two!.id, 0);
    back(taken);
    expect(texts()).toEqual(["better", "one", "three"]);
  });

  test("trying it again after it was delivered brings nothing back, also after a restart", async () => {
    const [one] = lineUp("one", "two");
    for (const taken of [app.queue.delete(one!.id), app.queue.clear(config.id)]) {
      back(taken);
      typed.length = 0;
      (app.queue as any).turns.clear();
      await flush();
      expect(typed).toEqual([taken.items[0]!.text]);
      back(taken);
      expect(texts()).not.toContain(taken.items[0]!.text);
      app.store.close();
      const { live: was } = app.workspaces as any;
      app = new Controller();
      (app.workspaces as any).live = was;
      back(taken);
      expect(texts()).not.toContain(taken.items[0]!.text);
    }
    // One that is removed once more can be put back once more.
    const [three] = lineUp("three");
    for (let i = 0; i < 2; i++) back(app.queue.delete(three!.id));
    expect(texts()).toContain("three");
  });

  test("all of them go back in their order, ahead of what was lined up since", () => {
    const [one] = lineUp("one", "two", "three");
    app.queue.move(one!.id, 2);
    const taken = app.queue.clear(config.id);
    expect(texts()).toEqual([]);
    lineUp("four");
    back(taken);
    expect(texts()).toEqual(["two", "three", "one", "four"]);
  });

  test("the order holds when the others have gone out or moved", async () => {
    const [, two, three, four] = lineUp("one", "two", "three", "four");
    const taken = app.queue.delete(three!.id);
    // Those ahead of it are gone: it stays ahead of the one behind it.
    await flush();
    expect(typed).toEqual(["one"]);
    app.queue.delete(two!.id);
    back(taken);
    expect(texts()).toEqual(["three", "four"]);
    app.queue.move(four!.id, 0);
    back(app.queue.delete(three!.id));
    expect(texts()).toEqual(["four", "three"]);
    // A new one was put at the front: what comes back still goes right ahead of the one that was behind it.
    const gone = app.queue.delete(four!.id);
    const [five] = lineUp("five");
    app.queue.move(five!.id, 0);
    back(gone);
    expect(texts()).toEqual(["five", "four", "three"]);
  });

  test("what has to go in first stays first", () => {
    const [one] = lineUp("one");
    const taken = app.queue.delete(one!.id);
    app.queue.keep(config.id, "at once", "person");
    back(taken);
    expect(texts()).toEqual(["at once", "one"]);
  });

  test("one that is being typed in can't be taken out, so it can't come back and go twice", async () => {
    const [one] = lineUp("one", "two");
    let during: string[][] = [];
    const { link } = live();
    live().link = { call: async (...p: unknown[]) => { during = [app.queue.delete(one!.id), app.queue.clear(config.id)].map((t) => t.items.map((m) => m.text)); return link.call(...p); } };
    await flush();
    await Bun.sleep(1);
    expect(during).toEqual([[], ["two"]]);
    expect([typed, texts()]).toEqual([["one"], []]);
    expect(app.queue.delete(one!.id).items).toEqual([]);
  });
});

describe("a message that somebody edits", () => {
  /** The turn that was started is over, so the next message may go. */
  const turnOver = async () => { working(); await flush(); idle(10_000); await flush(); };

  test("is held, and the next one goes; the only one waits until the edit is over", async () => {
    const one = app.queue.add(config.id, "one");
    app.queue.add(config.id, "two");
    app.queue.hold(one.id, true);
    expect(app.queue.view(config.id).editing).toEqual([one.id]);
    await flush();
    expect([typed, texts()]).toEqual([["two"], ["one"]]);
    await turnOver();
    expect(typed).toEqual(["two"]);
    app.queue.update(one.id, "one, and a half");
    app.queue.hold(one.id, false);
    expect(app.queue.view(config.id).editing).toBeUndefined();
    await flush();
    expect(typed).toEqual(["two", "one, and a half"]);
  });

  test("isn't held for ever when its window is away, but for as long as that says so", async () => {
    const one = app.queue.add(config.id, "one");
    const long = app.queue.editMs;
    const start = Date.now();
    const clock = spyOn(Date, "now").mockReturnValue(start);
    try {
      app.queue.hold(one.id, true);
      clock.mockReturnValue(start + long - 1);
      app.queue.hold(one.id, true);
      clock.mockReturnValue(start + 2 * long - 2);
      await flush();
      expect(typed).toEqual([]);
      clock.mockReturnValue(start + 2 * long);
      await flush();
    } finally {
      clock.mockRestore();
    }
    expect(typed).toEqual(["one"]);
    // It comes back, and hears what became of the message.
    expect(app.queue.view(config.id)).toMatchObject({ items: [], gone: { [one.id]: "sent" } });
    app.queue.hold(one.id, false);
    expect(app.queue.view(config.id).gone).toBeUndefined();
  });

  test("in two windows is held until both are done", async () => {
    const one = app.queue.add(config.id, "one");
    for (const by of ["a", "b", "b"]) app.queue.hold(one.id, true, by);
    app.queue.hold(one.id, false, "b");
    expect(app.queue.view(config.id).editing).toEqual([one.id]);
    await flush();
    expect(typed).toEqual([]);
    app.queue.hold(one.id, false, "a");
    expect(app.queue.view(config.id).editing).toBeUndefined();
    await flush();
    expect(typed).toEqual(["one"]);
  });

  test("is still held when it was removed and put back", async () => {
    const one = app.queue.add(config.id, "one");
    app.queue.hold(one.id, true, "a");
    app.queue.putBack(config.id, app.queue.delete(one.id));
    expect(app.queue.view(config.id)).toMatchObject({ editing: [one.id] });
    expect(app.queue.view(config.id).gone).toBeUndefined();
    await flush();
    expect(typed).toEqual([]);
    // Not if the edit was closed in between.
    const taken = app.queue.delete(one.id);
    app.queue.hold(one.id, false, "a");
    app.queue.putBack(config.id, taken);
    await flush();
    expect(typed).toEqual(["one"]);
  });

  test("says how it went when it was sent or removed all the same", async () => {
    const [one, two, three] = ["one", "two", "three"].map((text) => app.queue.add(config.id, text));
    for (const m of [one, two]) app.queue.hold(m!.id, true);
    await app.queue.send({ workspaceId: config.id, id: one!.id });
    app.queue.clear(config.id);
    // Nobody edited the third, so nobody has to hear of it.
    expect(app.queue.view(config.id).gone).toEqual({ [one!.id]: "sent", [two!.id]: "removed" });
    app.queue.putBack(config.id, { items: [two!, three!], line: [two!.id, three!.id] });
    expect(app.queue.view(config.id).gone).toEqual({ [one!.id]: "sent" });
  });

  test("doesn't hold up Mindhead's news", async () => {
    const one = app.queue.add(config.id, "one");
    app.store.queued.put({ ...one, at: 1 });
    app.queue.hold(one.id, true);
    app.messenger.tell(config.id, "an agent finished");
    await news();
    expect(typed).toEqual(["[Mindhead] an agent finished"]);
  });

  test("can't be saved or sent again while it is being typed in, so no text is lost and none goes twice", async () => {
    const one = app.queue.add(config.id, "one");
    const said: string[] = [];
    const { link } = live();
    live().link = { call: async (...p: unknown[]) => {
      try { app.queue.update(one.id, "better"); } catch (err) { said.push(String(err)); }
      await app.queue.send({ workspaceId: config.id, id: one.id }).catch((err) => said.push(String(err)));
      return link.call(...p);
    } };
    await flush();
    await Bun.sleep(1);
    expect(said).toEqual(Array(2).fill("Error: that message is going out right now"));
    expect([typed, atOnce]).toEqual([["one"], []]);
  });
});

test("a replacement workspace can't know what the old one typed", async () => {
  app.queue.keep(config.id, "news", "mindhead", "row", false, true, "original");
  const carried = app.queue.takeOut(config.id)!;
  app.queue.putIn(config.id, carried);
  await flush();
  expect(typed).toEqual([]);
  expect(app.store.queued.get("row")).toMatchObject({ tried: true, maybe: true, as: "original" });
});

test("a goal keeps its place after an earlier row was removed", () => {
  const queue = app.queue;
  for (const goal of ["gone", "one", "two"]) queue.keep(config.id, goal, "person", goal);
  queue.delete("gone");
  queue.keep(config.id, "one", "person", "one");
  expect(texts()).toEqual(["one", "two"]);
});

test("a goal being edited holds the next goal", async () => {
  app.store.workspaces.put({ ...config, role: "orchestrator" });
  const queue = app.queue;
  queue.keep(config.id, "one", "person", "one");
  queue.keep(config.id, "two", "person", "two");
  queue.hold("one", true);
  await flush();
  expect(typed).toEqual([]);
  expect(queue.view(config.id)).toMatchObject({ ready: false, held: "A goal is being edited." });
  queue.hold("one", false);
  await flush();
  expect(typed).toEqual(["one"]);
});

test("a failed link on a retry says nothing about the earlier try", async () => {
  app.queue.keep(config.id, "one", "person", "row", false, true);
  live().link.call = async () => { throw new Error("not connected"); };
  await flush();
  app.queue.putBack(config.id, app.queue.delete("row"));
  expect(app.store.queued.get("row")).toMatchObject({ tried: true, maybe: true });
});

test("a lined-up message can pass a goal being edited", async () => {
  app.store.workspaces.put({ ...config, role: "orchestrator" });
  const queue = app.queue;
  queue.keep(config.id, "one", "person", "one");
  queue.keep(config.id, "two", "person", "two");
  queue.add(config.id, "lined up");
  queue.hold("one", true);
  expect(queue.view(config.id).ready).toBe(true);
  await flush();
  expect(typed).toEqual(["lined up"]);
  expect(texts()).toEqual(["one", "two"]);
});
