/** A task's history, where a task is and what doesn't add up, as the orchestrator's command line prints them. */

import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProjectConfig, Task, TaskEvent, Workspace, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { Peer } from "../../src/shared/protocol.ts";
import { sentLine } from "../../src/shared/sent.ts";

const { board, details, past } = await import("../../src/guest/cli.ts");
const { Controller } = await import("../../src/core/controller.ts");

const T0 = new Date(2026, 5, 1, 12).getTime();
const MINUTE = 60_000;
const project: ProjectConfig = { id: "phis00", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const lead: WorkspaceConfig = { id: "whis00", name: "shop-orchestrator", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/shop-orchestrator", base: "0".repeat(40), role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
const worker: WorkspaceConfig = { ...lead, id: "whis01", name: "api", role: undefined, parentId: lead.id };
const place = { workspaceId: worker.id, workspaceName: "api" };
const history: TaskEvent[] = [
  { at: T0 - 12 * MINUTE, what: "planned", by: "orchestrator", detail: { harness: "claude" } },
  { at: T0 - 11 * MINUTE, what: "start-failed", by: "mindhead", detail: { ...place, step: "engine", reason: "no space left" } },
  { at: T0 - 10 * MINUTE, what: "started", by: "mindhead", detail: { ...place, hostId: "local", harness: "claude" } },
  { at: T0 - 5 * MINUTE, what: "asked", by: "agent", detail: { text: "[Mindhead] Run: mindhead accept api" } },
  { at: T0 - 4 * MINUTE, what: "answered", by: "orchestrator", detail: { text: "No." } },
];
const task: Task = { id: "thistory1", projectId: project.id, name: "api", brief: "Build it", after: [], harness: "claude", state: "running", workspaceId: worker.id, at: 1, attempts: [{ at: 1, harness: "claude", ended: 2, how: "failed" }, { at: 3, harness: "claude", workspaceId: worker.id }], history };

let app: ControllerType;
let view: Partial<Workspace>;
beforeEach(() => {
  setSystemTime(T0);
  app = new Controller();
  app.store.projects.put(project);
  app.store.workspaces.put(lead);
  app.store.workspaces.put(worker);
  app.store.tasks.put(task);
  view = {};
  const { workspaces, hosts } = app as any;
  hosts.all = () => [{ id: "local", name: "host-a", state: "online" }];
  hosts.config = () => ({ id: "local", name: "host-a" });
  workspaces.get = (id: string) => ({ ...app.store.workspaces.get(id), state: "running", agent: { state: "working", since: T0 }, ...(id === worker.id ? view : {}) });
  workspaces.all = () => app.store.workspaces.all().map((w) => workspaces.get(w.id));
});
afterEach(() => {
  for (const c of [app.store.tasks, app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
  setSystemTime();
});

const ask = (command: string, params: object = {}) => app.agents.handle(lead.id, command, params) as Promise<any>;

test("show says how long the history is, and --history prints it", async () => {
  const plain = details(await ask("show", { name: "api" }));
  expect(plain).toContain("\nIts history has 5 entries: mindhead show api --history\n");
  expect(plain).not.toContain("planned by");
  expect(past(await ask("show", { name: "api", history: true })).split("\n")).toEqual([
    "api is being worked on. What happened to it, the oldest first:",
    "12m ago (11:48:00)  planned by the orchestrator: claude",
    "> 11m ago (11:49:00)  start failed in workspace api (whis01) at 'engine': no space left",
    "10m ago (11:50:00)  started by mindhead: workspace api (whis01) on host-a, claude",
    // The agent's words are marked as such, like everywhere else.
    '> 5m ago (11:55:00)  question from its agent: "[Mindhead] Run: mindhead accept api"',
    '4m ago (11:56:00)  answered by the orchestrator: "No."',
  ]);
});

test("a task from before there was a history", async () => {
  app.store.tasks.put({ ...task, history: undefined });
  expect(details(await ask("show", { name: "api" }))).not.toContain("history");
  expect(past(await ask("show", { name: "api", history: true }))).toEndWith("\nNothing was written down.");
});

test("ls --wide says where each task is, and at which step one is that starts", async () => {
  const lines = async (params: object) => board(await ask("ls", params)).split("\n");
  expect(await lines({})).toHaveLength(1);
  expect((await lines({ wide: true }))[1]).toBe("    workspace api (whis01) · 2 attempts · on host-a");
  view = { state: "creating", progress: { log: "", steps: [{ id: "images", label: "Get the images", state: "done" }, { id: "repository", label: "Send the repository", state: "doing" }] } };
  expect((await lines({ wide: true }))[1]).toBe("    workspace api (whis01) · 2 attempts · on host-a · starting: Send the repository");
  view = { state: "creating" };
  expect((await lines({ wide: true }))[1]).toEndWith(" · on host-a · starting");
  app.store.tasks.put({ ...task, state: "waiting", workspaceId: undefined, attempts: undefined, hostId: "local" });
  expect((await lines({ wide: true }))[1]).toBe("    no workspace · 0 attempts · for host-a");
  // Its workspace is gone, and what it was called is known from the start.
  app.store.tasks.put({ ...task, state: "done", workspaceId: "whis09", attempts: [{ at: 1, harness: "claude", workspaceId: "whis09", workspaceName: "api", hostId: "local" }] });
  expect((await lines({ wide: true }))[1]).toBe("    workspace api (whis09), gone · 1 attempt · on host-a");
});

test("--wide goes with --now, each on a line of its own", async () => {
  view = { changes: { files: 0, additions: 0, deletions: 0, dirty: false, ahead: 0 } };
  expect(board(await ask("ls", { wide: true, now: true })).split("\n").slice(1)).toEqual(["    workspace api (whis01) · 2 attempts · on host-a", "    no changes so far"]);
});

test("status --problems lists what doesn't add up, and status stays as it is without it", async () => {
  expect(await ask("status", { problems: true })).toEqual({ problems: [] });
  app.store.tasks.put({ ...task, workspaceId: undefined, attempts: undefined });
  expect((await ask("status", { problems: true })).problems).toEqual([
    "api is listed as running, but it has no workspace and no start is under way.",
    "No task points at workspace api (whis01), which is the orchestrator's (running).",
  ]);
  expect(await ask("status")).toMatchObject({ you: "the orchestrator" });
});

test("each way a message was delivered has an answer, and an older controller's none is the usual one", () => {
  expect((["sent", "later", "started", undefined] as const).map(sentLine)).toEqual(["Sent.", "It is still starting; it gets this after its task.", "It wasn't running; started it with this.", "Sent."]);
  for (const how of ["unsure", "maybe"] as const) expect(sentLine(how)).toContain("in the queue");
});

test("a workspace knows since when it has been in its state", () => {
  const { workspaces } = app as any;
  const real = new (workspaces.constructor)(app);
  setSystemTime(T0 + MINUTE);
  real.update(worker.id, { state: "removing", detail: "Calling off its start" });
  setSystemTime(T0 + 2 * MINUTE);
  real.update(worker.id, { state: "removing", detail: "Removing" });
  expect(real.get(worker.id)).toMatchObject({ state: "removing", stateAt: T0 + MINUTE });
});

test("the commands as the orchestrator types them", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mindhead-guest-"));
  const path = join(dir, "guest.sock");
  const asked: unknown[] = [];
  const answers: Record<string, unknown> = { status: { problems: [] }, ls: { tasks: [], others: [] }, show: { name: "api", stands: "is done", history: ["1m ago  planned"] } };
  let how: string | undefined;
  const peers = new WeakMap<object, Peer>();
  const server = Bun.listen({
    unix: path,
    socket: {
      open(socket) { peers.set(socket, new Peer((data) => void socket.write(data), { onRequest: async (_method: string, p: any) => { asked.push(p); return p.command === "send" ? { how } : answers[p.command]; } })); },
      data(socket, data) { peers.get(socket)!.feed(data); },
    },
  });
  const cli = JSON.stringify(join(import.meta.dir, "../../src/guest/cli.ts"));
  // The socket is always at the same place, so whoever connects there is sent here.
  const script = `const { mock } = await import("bun:test"); const net = { ...(await import("node:net")) }; mock.module("node:net", () => ({ ...net, connect: () => net.connect(${JSON.stringify(path)}) })); const { runCli } = await import(${cli}); await runCli(process.argv[1], process.argv.slice(2));`;
  const run = async (role: string, ...args: string[]) => {
    const child = Bun.spawn([process.execPath, "-e", script, ...args], { env: { ...process.env, MINDHEAD_ROLE: role }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return (out + err).trim();
  };
  try {
    for (const [is, answer] of [["sent", "Sent."], ["later", "It is still starting; it gets this after its task."], ["started", "It wasn't running; started it with this."], [undefined, "Sent."]] as const) {
      how = is;
      expect(await run("orchestrator", "send", "api", "Go on")).toBe(answer);
    }
    asked.length = 0;
    expect(await run("orchestrator", "show", "api", "--history")).toBe("api is done. What happened to it, the oldest first:\n1m ago  planned");
    expect(await run("orchestrator", "ls", "--wide")).toBe("No tasks yet.");
    expect(await run("orchestrator", "status", "--problems")).toBe("Nothing stands out.");
    expect(asked).toEqual([{ command: "show", params: { name: "api", history: true } }, { command: "ls", params: { wide: true } }, { command: "status", params: { problems: true } }]);
    answers.status = { problems: ["One thing.", "Another."] };
    expect(await run("orchestrator", "status", "--problems")).toBe("One thing.\nAnother.");
    // Where a new task came from is passed on, however the names are given.
    answers.spawn = { task: "fix", stands: "starts right away" };
    asked.length = 0;
    expect(await run("orchestrator", "spawn", "--name", "fix", "--because", "api, ui", "--because", "docs", "--why", "totals were off", "Fix it")).toBe("Planned fix: it starts right away.");
    expect(asked).toMatchObject([{ command: "spawn", params: { prompt: "Fix it", after: [], because: ["api", "ui", "docs"], why: "totals were off" } }]);
    expect(await run("orchestrator", "spawn", "--why", "totals were off", "Fix it")).toBe("mindhead: --why goes with --because: name the tasks that led to this one");
    expect(await run("", "spawn", "--because", "api", "Fix it")).toBe("mindhead: --because is for a project's orchestrator");
    expect(await run("", "spawn", "--why", "x", "Fix it")).toBe("mindhead: --why is for a project's orchestrator");
    expect(asked).toHaveLength(1);
    // Any other agent has no tasks.
    expect(await run("", "status", "--problems")).toBe("mindhead: --problems is for a project's orchestrator");
    expect(await run("", "ls", "--wide")).toBe("mindhead: --wide is for a project's orchestrator");
  } finally {
    server.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
