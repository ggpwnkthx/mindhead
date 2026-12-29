import { afterAll, beforeAll, describe, expect, setSystemTime, test } from "bun:test";
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { demoApi } from "../../src/demo/api.ts";
import { hunkRef } from "../../src/guest/hunks.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { unified } from "../../src/demo/diff.ts";
import { diff as demoDiff, files, workOf } from "../../src/demo/repo.ts";
import { cacheState, entryOf } from "../../src/shared/timers.ts";
import { demoState } from "../../src/demo/state.ts";
import { signalsOf, tripped } from "../../src/shared/signals.ts";
import type { AppState, Task } from "../../src/shared/types.ts";
import { statusIn } from "../../src/web/attention.ts";
import { parseDiff } from "../../src/web/diff.ts";

const state = demoState();

// ── The fixture ──────────────────────────────────────────────────────────

test("everything refers to things that are there", () => {
  const projects = new Set(state.projects.map((p) => p.id));
  const hosts = new Set(state.hosts.map((h) => h.id));
  const harnesses = new Set(state.harnesses.map((h) => h.id));
  const spaces = new Map(state.workspaces.map((w) => [w.id, w]));
  for (const w of state.workspaces) {
    expect(projects.has(w.projectId)).toBe(true);
    expect(hosts.has(w.hostId)).toBe(true);
    expect(harnesses.has(w.harness)).toBe(true);
    if (w.parentId) expect(spaces.get(w.parentId)?.projectId).toBe(w.projectId);
    expect(new Set(w.terminals.map((t) => t.id)).size).toBe(w.terminals.length);
  }
  for (const item of [...state.inbox, ...state.notes, ...state.forwards, ...Object.values(state.queued).flatMap((q) => q.items)]) expect(spaces.has(item.workspaceId)).toBe(true);
  for (const id of [...Object.keys(state.queued), ...Object.keys(state.untold)]) expect(spaces.has(id)).toBe(true);
  for (const t of state.tasks) {
    expect(projects.has(t.projectId)).toBe(true);
    if (t.workspaceId && !state.removed.some((r) => r.id === t.workspaceId && r.taskId === t.id)) expect(spaces.get(t.workspaceId)?.projectId).toBe(t.projectId);
  }
  expect(state.projects.length).toBeGreaterThanOrEqual(2);
  expect(state.workspaces.length).toBeGreaterThanOrEqual(12);
  expect(new Set(state.hosts.map((h) => h.state))).toEqual(new Set(["offline", "online"]));
});

test("there is a task in every state, and their order makes sense", () => {
  const all: Task["state"][] = ["waiting", "running", "review", "failed", "done", "dropped"];
  expect(new Set(state.tasks.map((t) => t.state))).toEqual(new Set(all));
  expect(state.tasks.length).toBeGreaterThanOrEqual(10);
  const byName = new Map(state.tasks.map((t) => [t.name, t]));
  expect(byName.size).toBe(state.tasks.length);
  const visit = (t: Task, path: string[]) => {
    expect(path).not.toContain(t.name);
    for (const name of t.after) {
      expect(byName.has(name)).toBe(true);
      visit(byName.get(name)!, [...path, t.name]);
    }
  };
  for (const t of state.tasks) visit(t, []);
  // Something that is under way or done can't come after something that isn't done.
  for (const t of state.tasks) if (["running", "review", "done"].includes(t.state)) for (const name of t.after) expect(byName.get(name)!.state).toBe("done");
});

test("running demo tasks show every kind of signal, and one shows none", () => {
  const now = Date.UTC(2026, 0, 1);
  const { tasks, workspaces } = demoState({ now });
  const examples = tasks.filter((t) => t.state === "running").map((t) => {
    const w = workspaces.find((w) => w.id === t.workspaceId)!;
    expect(w.vitals).toBeDefined();
    return tripped(signalsOf(t, w, tasks, now)).map((s) => s.kind);
  });
  expect(new Set(examples.flat())).toEqual(new Set(["quiet", "long-command", "repeated-command", "repeated-error", "no-progress", "overtime"]));
  expect(examples).toContainEqual([]);
});

test("three agents got the same prompt, each on a harness of its own", () => {
  const groups = Map.groupBy(state.workspaces.filter((w) => w.prompt), (w) => `${w.projectId}\n${w.prompt}`);
  const compared = [...groups.values()].find((g) => new Set(g.map((w) => w.harness)).size === 3);
  expect(compared).toHaveLength(3);
});

test("the demo's queue puts a message back once, keeps what was changed since, and nothing that went out comes back", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const workspaceId = "w_checkout";
  const texts = () => demo.state().queued[workspaceId]!.items.map((m) => m.text);
  const before = texts();
  const taken = await api["queue.delete"]({ id: "q_1" });
  const back = () => api["queue.putBack"]({ workspaceId, ...taken });
  await back();
  expect(texts()).toEqual(before);
  await api["queue.update"]({ id: "q_1", text: "better" });
  await back();
  expect(texts()).toEqual(["better", ...before.slice(1)]);
  await api["queue.send"]({ workspaceId, id: "q_1", force: true });
  await back();
  expect(texts()).toEqual(before.slice(1));
});

test.each([["update"], ["move"], ["delete"], ["putBack"], ["send"]] as const)("the demo's queue.%s refuses a message from another workspace", async (method) => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const workspaceId = "w_dark";
  demo.workspace(workspaceId).agent = { state: "idle", since: 1 };
  const item = demo.state().queued.w_checkout!.items[0]!;
  const p = { workspaceId, id: item.id };
  const taken = method === "putBack" ? await api["queue.delete"]({ id: item.id }) : { items: [], line: [] };
  const before = structuredClone(demo.state().queued);
  const call = {
    update: () => api["queue.update"]({ ...p, text: "changed" }),
    move: () => api["queue.move"]({ ...p, to: 1 }),
    delete: () => api["queue.delete"](p),
    putBack: () => api["queue.putBack"]({ workspaceId, ...taken }),
    send: () => api["queue.send"](p),
  }[method];

  await expect(Promise.resolve().then((): unknown => call())).rejects.toThrow("that message is in another agent's queue");
  expect(demo.state().queued).toEqual(before);
  expect(demo.workspace(workspaceId).agent.state).toBe("idle");
});

test("the demo holds a message for as long as one window edits it", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const editing = () => demo.state().queued.w_checkout!.editing ?? [];
  for (const by of ["a", "b"]) await api["queue.hold"]({ id: "q_1", on: true, by });
  await api["queue.hold"]({ id: "q_1", on: false, by: "b" });
  expect(editing()).toEqual(["q_1"]);
  await api["queue.hold"]({ id: "q_1", on: false, by: "a" });
  expect(editing()).toEqual([]);
});

test("the inbox, the queue and the notes have each kind of thing", () => {
  expect(new Set(state.inbox.map((i) => i.kind))).toEqual(new Set(["ask", "publish", "report", "skill"]));
  expect(Object.values(state.queued).some((q) => q.items.length > 1)).toBe(true);
  expect(Object.values(state.queued).some((q) => q.paused)).toBe(true);
  expect(state.usage.some((u) => u.limited)).toBe(true);
  expect(new Set(state.usage.map((u) => u.bias))).toEqual(new Set(["less", "more", undefined]));
  expect(state.logins.some((l) => l.problem)).toBe(true);
  for (const part of [state.forwards, state.templates, state.commands, state.skills, state.schedules, state.notes, state.devices]) expect(part.length).toBeGreaterThan(0);
  expect(state.workspaces.some((w) => w.ports.length)).toBe(true);
});

test("a review note sits on the line it quotes, and diffs say what the files say", () => {
  for (const note of state.notes) {
    const w = state.workspaces.find((x) => x.id === note.workspaceId)!;
    expect(files(w).get(note.path)!.split("\n")[note.line - 1]).toBe(note.code);
  }
  for (const w of state.workspaces) {
    const { changes } = workOf(w.id);
    const parsed = parseDiff(unified(changes));
    expect(parsed.map((f) => f.path)).toEqual(changes.map((c) => c.path));
    if (!w.changes) continue;
    expect(parsed.reduce((n, f) => n + f.additions, 0)).toBe(w.changes.additions);
    expect(parsed.reduce((n, f) => n + f.deletions, 0)).toBe(w.changes.deletions);
    for (const [i, file] of parsed.entries()) {
      const now = changes[i]!.after!.split("\n");
      for (const line of file.hunks.flatMap((h) => h.lines)) if (line.new) expect(now[line.new - 1]).toBe(line.text);
    }
  }
});

test("there is a workspace in every status, and a pinned, an archived and a signed out one", () => {
  const seen = new Set(state.workspaces.filter((w) => !w.archivedAt).map((w) => statusIn(state, w, undefined)));
  expect([...seen].sort()).toEqual(["building", "done", "failed", "held", "lost", "ready", "stopped", "waiting", "working"]);
  expect(state.workspaces.some((w) => w.pinnedAt)).toBe(true);
  expect(state.workspaces.some((w) => w.archivedAt)).toBe(true);
  expect(state.workspaces.some((w) => w.agent.signedOut)).toBe(true);
  expect(state.workspaces.find((w) => w.state === "creating")!.progress!.steps.map((s) => s.state)).toContain("doing");
});

// ── The API ──────────────────────────────────────────────────────────────

const { id: publicId, commit: publicCommit } = state.skillRepos[0]!.skills[0]!;
const publicSkill = { id: publicId, commit: publicCommit };
/** What each method is called with here. One that does with `{}` isn't listed. */
const PARAMS: Record<string, unknown> = {
  "usage.bias": { provider: "openai", bias: "more" },
  "activity.list": { id: "w_dark" },
  "agent.launch": { id: "w_docs" }, "agent.say": { id: "w_docs", text: "hi" },
  "checkpoint.diff": { id: "w_dark", n: 1 }, "checkpoint.list": { id: "w_dark" }, "checkpoint.plan": { id: "w_dark", n: 1 }, "checkpoint.restore": { id: "w_dark", n: 1 }, "checkpoint.take": { id: "w_dark" },
  "command.delete": { id: "c_test" }, "command.put": { name: "x", command: "true" }, "command.run": { id: "c_test", workspaceId: "w_dark" },
  "device.share": { id: "d_esp", workspaceId: "w_dark", on: true },
  "file.list": { id: "w_dark", path: "." }, "file.read": { id: "w_dark", path: "src/app.ts" }, "file.write": { id: "w_dark", path: "a", data: "" },
  "git.login": { url: "https://codeberg.org", token: "x" }, "git.look": { url: "git@gitlab.com:a/b.git" },
  "host.add": { target: "a@b" }, "host.probe": { id: "local" }, "host.prune": { id: "local" }, "host.remove": { id: "h_build" }, "host.update": { id: "local", logins: false },
  "inbox.answer": { id: "i_dark", answer: "yes" }, "inbox.publish": { id: "i_publish", approve: true }, "inbox.skill": { id: "i_skill", approve: true },
  "login.adopt": { workspaceId: "w_dark" }, "login.open": {}, "login.out": { id: "openai" }, "login.update": { id: "openai", use: "key" },
  "note.add": { workspaceId: "w_dark", path: "a", line: 1, side: "new", code: "", body: "x" }, "note.delete": { id: "n_1" }, "note.send": { id: "w_search_claude" },
  "orchestrator.begin": { projectId: "p_atlas" }, "orchestrator.pause": { projectId: "p_shop", paused: true }, "orchestrator.remove": { projectId: "p_shop" }, "orchestrator.reset": { projectId: "p_fw" }, "orchestrator.restart": { projectId: "p_fw", model: "opus" }, "orchestrator.issues": { projectId: "p_shop", numbers: [52, 49] }, "orchestrator.update": { projectId: "p_shop", crew: { atOnce: 2 } },
  "port.close": { id: "w_dark", port: 5173 }, "port.open": { id: "w_dark", port: 5173 }, "preview.close": { id: "w_dark", port: 5173 }, "preview.open": { id: "w_dark", port: 5173 },
  "project.add": { source: "git@example.com:a/b.git" }, "project.branches": { id: "p_shop" }, "project.issues": { id: "p_shop" }, "project.remove": { id: "p_fw_empty" }, "project.update": { id: "p_shop", patch: { setup: "true" } },
  "queue.add": { workspaceId: "w_dark", text: "x" }, "queue.clear": { workspaceId: "w_checkout" }, "queue.delete": { id: "q_1" }, "queue.move": { id: "q_1", to: 1 }, "queue.pause": { workspaceId: "w_checkout", paused: true }, "queue.putBack": { workspaceId: "w_checkout", items: [], line: [] }, "queue.send": { workspaceId: "w_checkout", id: "q_1" }, "queue.update": { id: "q_1", text: "y" },
  "repo.against": { id: "w_search_claude", other: "w_search_codex", path: "src/search/products.ts" }, "repo.commit": { id: "w_dark", message: "x" }, "repo.diff": { id: "w_dark" }, "repo.discard": { id: "w_dark", path: "a" }, "repo.log": { id: "w_dark" }, "repo.refresh": { id: "w_dark" }, "repo.restore": { id: "w_checkout", path: "src/app.ts", hunk: hunkRef(parseDiff(demoDiff("w_checkout").text).find((f) => f.path === "src/app.ts")!.hunks[0]!, demoDiff("w_checkout").base) },
  "schedule.delete": { id: "s_deps" }, "schedule.put": { name: "x", projectId: "p_shop", harness: "claude", prompt: "x", cron: "0 6 * * *", enabled: true }, "schedule.run": { id: "s_deps" },
  "search": { query: "search" }, "secret.delete": { scope: "all", name: "x" }, "secret.set": { scope: "all", name: "x", value: "y" },
  "service.put": { name: "Mine", speaks: "chat", url: "http://x", models: [] },
  "skill.repo.add": { id: "demo/tools" }, "skill.repo.update": { id: "demo/tools" }, "skill.repo.get": publicSkill, "skill.repo.copy": publicSkill,
  "sshKey.add": { name: "new-key" }, "sshKey.delete": { name: "deploy-shop" }, "sshKey.share": { name: "deploy-shop", projectId: "p_atlas", on: true }, "sshKey.log": {},
  "sshKey.host.look": { host: "example.com" }, "sshKey.host.put": { name: "deploy-shop", host: "example.com", hostKeys: ["ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl"] }, "sshKey.host.delete": { name: "deploy-shop", host: "github.com" },
  "skill.delete": { id: "release-notes" }, "skill.get": { id: "stripe-testing" }, "skill.put": { name: "x", files: { "SKILL.md": "" } }, "skill.update": { id: "release-notes", projects: [] },
  "skill.give": { id: "w_dark", skill: "release-notes" }, "skill.take": { id: "w_dark", skill: "release-notes" },
  "task.drop": { id: "t_e2e-tests" }, "template.delete": { id: "tp_fix" }, "template.put": { name: "x", body: "y" },
  "terminal.close": { id: "w_checkout", terminal: "shell-w_checkout-2" }, "terminal.shell": { id: "w_dark" },
  "tests.cancel": { id: "w_search_codex", run: "tr_s2" }, "tests.get": { id: "w_checkout", run: "tr_c5" }, "tests.list": { id: "w_checkout" }, "tests.run": { id: "w_docs" },
  "workspace.allow": { id: "w_dark", allow: [] }, "workspace.archive": { id: "w_dark" }, "workspace.audit": { id: "w_dark" }, "workspace.blocked": { id: "w_dark" }, "workspace.create": { projectId: "p_shop" }, "workspace.fromIssue": { projectId: "p_shop", number: 52 },
  "workspace.model": { id: "w_dark", model: "opus" }, "workspace.others": { id: "w_dark" }, "workspace.pin": { id: "w_dark" }, "workspace.pr": { id: "w_metrics" }, "workspace.publish": { id: "w_dark" }, "workspace.remove": { id: "w_dark" }, "workspace.rename": { id: "w_dark", name: "x" },
  "workspace.renew": { id: "w_dark" }, "workspace.restart": { id: "w_dark", harness: "codex" }, "workspace.restart.dismiss": { id: "w_dark" }, "workspace.restart.cancel": { id: "w_search_codex" }, "workspace.start": { id: "w_flaky" }, "workspace.stop": { id: "w_dark" }, "workspace.usage": { id: "w_dark" },
};

const web = join(import.meta.dir, "../../src/web");

async function calledByTheWindow(): Promise<string[]> {
  const found = new Set<string>();
  for (const file of readdirSync(web, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f))) {
    for (const [, method] of (await Bun.file(join(web, file)).text()).matchAll(/\brpc(?:<[^>]*>)?\(\s*"([\w.]+)"/g)) found.add(method!);
  }
  return [...found];
}

test("the demo answers every method the window calls", async () => {
  const methods = await calledByTheWindow();
  expect(methods.length).toBeGreaterThan(80);
  // The server answers this one itself.
  for (const method of methods.filter((m) => m !== "login.code")) {
    const demo = new DemoBackend(demoState());
    // A project without agents, so that it can be removed.
    demo.state().projects.push({ ...demo.state().projects[0]!, id: "p_fw_empty" });
    const typed = demoApi(demo, 1);
    if (method === "skill.take") await typed["skill.give"]({ id: "w_dark", skill: "release-notes" });
    const api = typed as unknown as Record<string, ((p: unknown) => unknown) | undefined>;
    expect(api[method], `no canned answer for ${method} in src/demo/api.ts`).toBeDefined();
    try {
      // Through JSON, as over the wire.
      JSON.stringify(await api[method]!(PARAMS[method] ?? {}));
    } catch (err) {
      throw new Error(`${method}: ${err instanceof Error ? err.message : err}`);
    }
  }
});

test("the demo offers older pages in a long conversation", async () => {
  const api = demoApi(new DemoBackend(demoState()), 1);
  const latest = await api["activity.list"]({ id: "w_metrics" });
  expect(latest.more).toBe(true);
  const older = await api["activity.list"]({ id: "w_metrics", before: latest.events[0]!.id });
  expect(older.events.length).toBeGreaterThan(0);
  expect(older.events.at(-1)!.id < latest.events[0]!.id).toBe(true);
});

test("a write shows in the state, and windows hear of it", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  let heard = 0;
  demo.on("state", () => heard++);
  await api["inbox.answer"]({ id: "i_dark", answer: "yes" });
  await api["workspace.pin"]({ id: "w_docs" });
  await api["workspace.archive"]({ id: "w_flaky" });
  const s: AppState = demo.state();
  expect(s.inbox.find((i) => i.id === "i_dark")!.answer).toBe("yes");
  expect(s.workspaces.find((w) => w.id === "w_dark")!.agent.state).toBe("working");
  expect(s.workspaces.find((w) => w.id === "w_docs")!.pinnedAt).toBeGreaterThan(0);
  expect(s.workspaces.find((w) => w.id === "w_flaky")!.archivedAt).toBeGreaterThan(0);
  expect(heard).toBeGreaterThanOrEqual(3);
});

test("a project goes with all that is in it, unless one of its hosts is away", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const s = demo.state();
  const remove = async (p: { id: string; agents?: boolean; force?: boolean }) => api["project.remove"](p);
  await expect(remove({ id: "p_shop" })).rejects.toThrow("remove its agents first");
  const { saved } = await remove({ id: "p_shop", agents: true });
  expect(saved).toContain("refs/mindhead/w_lead/snapshot");
  expect(saved).toContain("refs/mindhead/w_banner/snapshot");
  expect(s.projects.some((p) => p.id === "p_shop")).toBe(false);
  const there = new Set(s.workspaces.map((w) => w.id));
  for (const x of [...s.inbox, ...s.notes, ...s.forwards]) expect(there.has(x.workspaceId)).toBe(true);
  for (const id of Object.keys(s.queued)) expect(there.has(id)).toBe(true);
  expect([...s.tasks, ...s.schedules].some((x) => x.projectId === "p_shop")).toBe(false);
  // ota-updates is on a host that can't be reached.
  await expect(remove({ id: "p_fw", agents: true })).rejects.toThrow(/sensor-firmware stays.*ota-updates/);
  expect(s.projects.some((p) => p.id === "p_fw")).toBe(true);
  expect(s.workspaces.filter((w) => w.projectId === "p_fw").map((w) => w.name)).toEqual(["ota-updates"]);
  expect(await remove({ id: "p_fw", agents: true, force: true })).toEqual({ saved: [] });
  expect(s.projects.some((p) => p.id === "p_fw")).toBe(false);
});

test("the orchestrator that works on nothing can be reset, and the busy one says why not", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const reset = async (projectId: string) => api["orchestrator.reset"]({ projectId });
  await expect(reset("p_shop")).rejects.toThrow(/can't be reset now: \d+ tasks are still open/);
  await expect(reset("p_atlas")).rejects.toThrow("no orchestrator");
  const made = await reset("p_fw");
  expect(made).toMatchObject({ name: "sensor-firmware-lead", role: "orchestrator" });
  expect(demo.state().workspaces.filter((w) => w.projectId === "p_fw" && w.role).map((w) => w.id)).toEqual([made.id]);
  expect(demo.state().tasks.some((t) => t.projectId === "p_fw")).toBe(false);
});

test("the demo's issues are awkward, one is worked on, and the orchestrator takes them", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const issues = await api["project.issues"]({ id: "p_shop" });
  expect(issues.some((i) => i.title.length > 150)).toBe(true);
  expect(issues.some((i) => !i.labels.length)).toBe(true);
  expect(issues.some((i) => i.labels.length > 6)).toBe(true);
  expect(issues.some((i) => demo.state().workspaces.some((w) => w.projectId === "p_shop" && w.issue?.number === i.number && w.issue.url === i.url))).toBe(true);
  expect(await api["project.issues"]({ id: "p_fw" })).toEqual([]);
  const give = async (projectId: string, numbers: number[]) => api["orchestrator.issues"]({ projectId, numbers });
  expect(await give("p_shop", [52, 49])).toMatchObject({ id: "w_lead", agent: { state: "working" } });
  expect(await give("p_atlas", [42])).toMatchObject({ role: "orchestrator", state: "creating" });
  // At a prompt it is refused as by the real one, and goes in with force.
  demo.workspace("w_lead").agent = { state: "waiting", since: 1, message: "Allow this?" };
  for (const p of [{ goal: "Build the cart" }, { numbers: [52] }]) {
    const send = async (force?: boolean) => ("goal" in p ? api["orchestrator.begin"]({ projectId: "p_shop", ...p, force }) : api["orchestrator.issues"]({ projectId: "p_shop", ...p, force }));
    await expect(send()).rejects.toThrow("Allow this?");
  }
  expect(await api["orchestrator.begin"]({ projectId: "p_shop", goal: "Build the cart", force: true })).toMatchObject({ id: "w_lead", agent: { state: "working" } });
  await expect(give("p_shop", [52, 999])).rejects.toThrow("no open issue #999");
});

// ── The server ───────────────────────────────────────────────────────────

const home = tempDir("mindhead-demo-");
let server: ReturnType<typeof Bun.spawn>;
let origin = "";
beforeAll(async () => {
  const spawned = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), "serve", "--demo", "--port", "0"], { env: { MINDHEAD_HOME: home, PATH: "/nowhere", HOME: "/nowhere" }, stdout: "pipe", stderr: "inherit" });
  server = spawned;
  let out = "";
  for await (const chunk of spawned.stdout) {
    const found = /http:\/\/127\.0\.0\.1:\d+/.exec((out += new TextDecoder().decode(chunk)));
    if (found) return void (origin = found[0]);
  }
  throw new Error(`it said: ${out}`);
}, 30_000);
afterAll(async () => {
  if (server) {
    server.kill();
    await server.exited;
  }
  rmSync(home, { recursive: true, force: true });
});

const said = (socket: WebSocket) => new Promise<string>((resolve, reject) => { socket.onmessage = (e) => resolve(String(e.data)); socket.onerror = reject; });

test("the demo's page has a token of its own, and a real one from the same address stays", async () => {
  const script = await (await fetch(`${origin}/demo-sign-in.js`)).text();
  const saved = new Map([["mindhead.token", '"real"'], ["mindhead.prefs", "{}"]]);
  class Storage {
    getItem(key: string) { return saved.get(key) ?? null; }
    setItem(key: string, value: string) { saved.set(key, value); }
    removeItem(key: string) { saved.delete(key); }
  }
  const page = new Storage();
  new Function("Storage", "localStorage", script)(Storage, page);
  // What the window reads, see load() in src/web/store.ts.
  expect(page.getItem("mindhead.token")).toBe('"demo"');
  page.setItem("mindhead.token", '"other"');
  page.setItem("mindhead.seen", "{}");
  expect(page.getItem("mindhead.token")).toBe('"other"');
  expect(page.getItem("mindhead.prefs")).toBe("{}");
  expect(Object.fromEntries(saved)).toEqual({ "mindhead.token": '"real"', "mindhead.prefs": "{}", "mindhead.seen": "{}" });
});

test("demo mode needs no token, and leaves the configuration alone", async () => {
  const res = await fetch(`${origin}/api/state`, { method: "POST", body: "{}" });
  expect(res.status).toBe(200);
  const page = await (await fetch(origin)).text();
  expect(page).toContain('<script src="/demo-sign-in.js">');

  const events = new WebSocket(`${origin.replace("http", "ws")}/ws/events`, ["mindhead", "demo"]);
  expect((JSON.parse(await said(events)) as { state: AppState }).state.projects).toHaveLength(3);
  events.close();
  const terminal = new WebSocket(`${origin.replace("http", "ws")}/ws/terminal?workspace=w_dark&terminal=agent-w_dark`, ["mindhead", "demo"]);
  expect(JSON.parse(await said(terminal))).toMatchObject({ type: "reset", cols: 100 });
  terminal.close();

  expect(readdirSync(home)).toEqual([]);
}, 60_000);

test("every demo task has a history that goes forward and has nothing ahead of now", () => {
  const now = Date.UTC(2026, 0, 1);
  for (const t of demoState({ now }).tasks) {
    const at = t.history!.map((e) => e.at);
    expect(at.length).toBeGreaterThan(0);
    expect(at).toEqual(at.toSorted((a, b) => a - b));
    expect(at.at(-1)!).toBeLessThanOrEqual(now);
    if (!t.adopted) expect(t.history![0]!.what).toBe("planned");
  }
});

describe("the demo's repositories change with what is done to them", () => {
  const open = () => {
    const demo = new DemoBackend(demoState());
    const api = demoApi(demo, 1);
    let heard = 0;
    demo.on("state", () => heard++);
    const w = () => demo.workspace("w_checkout");
    const diff = async () => parseDiff((await api["repo.diff"]({ id: "w_checkout" })).text);
    const hunk = async (path: string) => {
      const { text, base } = await api["repo.diff"]({ id: "w_checkout" });
      expect(base).toBe(w().changes!.base!);
      return hunkRef(parseDiff(text).find((f) => f.path === path)!.hunks[0]!, base!);
    };
    return { demo, api, w, diff, hunk, heard: () => heard };
  };

  test("restoring a hunk takes it out of the diff and the counts, and Undo puts it back", async () => {
    const { api, w, diff, hunk, heard } = open();
    const before = { diff: await diff(), changes: w().changes! };
    const ref = await hunk("src/app.ts");

    await api["repo.restore"]({ id: "w_checkout", path: "src/app.ts", hunk: ref });
    expect((await diff()).map((f) => f.path)).toEqual(["src/checkout/form.ts"]);
    expect(w().changes).toMatchObject({ files: 1, additions: 11, deletions: 0, dirty: true });
    expect(w().changes!.rev).not.toBe(before.changes.rev);
    expect(heard()).toBe(1);
    await expect(api["repo.restore"]({ id: "w_checkout", path: "src/app.ts", hunk: ref }) as Promise<void>).rejects.toThrow("no longer matches the current diff");

    await api["repo.restore"]({ id: "w_checkout", path: "src/app.ts", hunk: ref, undo: true });
    expect(await diff()).toEqual(before.diff);
    expect(w().changes).toMatchObject({ files: 2, additions: before.changes.additions, deletions: before.changes.deletions });
  });

  test("restoring the only hunk of an added file removes it, and Undo brings it back", async () => {
    const { api, w, diff, hunk } = open();
    const before = await diff();
    const ref = await hunk("src/checkout/form.ts");

    await api["repo.restore"]({ id: "w_checkout", path: "src/checkout/form.ts", hunk: ref });
    expect((await diff()).map((f) => f.path)).toEqual(["src/app.ts"]);
    expect(files(w()).has("src/checkout/form.ts")).toBe(false);
    expect(w().changes!.files).toBe(1);

    await api["repo.restore"]({ id: "w_checkout", path: "src/checkout/form.ts", hunk: ref, undo: true });
    expect(await diff()).toEqual(before);
  });

  test("another demo starts with everything there again", async () => {
    const first = open();
    await first.api["repo.restore"]({ id: "w_checkout", path: "src/app.ts", hunk: await first.hunk("src/app.ts") });
    expect(open().w().changes!.files).toBe(2);
  });

  test("a checkpoint that is taken, and the one before a restore, are in the list", async () => {
    const { api, heard } = open();
    const list = async () => await api["checkpoint.list"]({ id: "w_checkout" });
    const had = await list();
    // What was there keeps its time, however much later it is listed.
    await Bun.sleep(2);
    expect(await list()).toEqual(had);

    const taken = await api["checkpoint.take"]({ id: "w_checkout", label: "before the form" });
    expect(await list()).toEqual([taken, ...had]);
    expect(taken).toMatchObject({ why: "hand", label: "before the form", n: had[0]!.n + 1 });
    expect(taken.at).toBeGreaterThan(had[0]!.at);

    const restored = await api["checkpoint.restore"]({ id: "w_checkout", n: 1 });
    const now = await list();
    expect(now).toHaveLength(had.length + 2);
    expect(now[0]).toMatchObject({ n: restored.undo!, why: "hand", label: "before restoring to 1" });
    expect(heard()).toBe(2);
  });

  test("each comparison of checkpoints has a diff of its own, not the branch's", async () => {
    const { api } = open();
    const branch = (await api["repo.diff"]({ id: "w_checkout" })).text;
    const compare = async (n: number, to?: number) => (await api["checkpoint.diff"]({ id: "w_checkout", n, to })).text;
    const { n } = await api["checkpoint.take"]({ id: "w_checkout" });
    const all = [await compare(1), await compare(2), await compare(n), await compare(1, 2), await compare(1, n), await compare(2, 1)];
    expect(new Set(all).size).toBe(all.length);
    for (const text of all) {
      expect(text).not.toBe(branch);
      expect(parseDiff(text)[0]!.hunks.length).toBeGreaterThan(0);
    }
  });
});

test("demo usage preferences can be set, cleared and reset", () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const bias = () => demo.state().usage.find((u) => u.provider === "openai")?.bias;
  api["usage.bias"]({ provider: "openai", bias: "less" });
  expect(bias()).toBe("less");
  api["usage.bias"]({ provider: "openai", bias: "none" });
  expect(bias()).toBeUndefined();
  api["usage.bias"]({ provider: "openai", bias: "more" });
  api["usage.resetBias"]({});
  expect(bias()).toBeUndefined();
  expect(demo.state().usage.some((u) => u.bias)).toBe(false);
  // A service that nothing has run on yet has no usage, and can have a preference all the same.
  api["usage.bias"]({ provider: "google", bias: "more" });
  expect(demo.state().usage.find((u) => u.provider === "google")).toMatchObject({ bias: "more", windows: [], source: "unknown" });
  // Neither is a service: a registry, another git host, and a harness's own sign-in.
  const [npm, github] = ["npm", "github"].map((id) => demo.state().logins.find((l) => l.id === id)!);
  demo.state().logins.push({ ...github!, id: "codeberg.org" }, { ...npm!, id: "own", group: "models", harnessOnly: true });
  const before = structuredClone(demo.state().usage);
  for (const provider of ["nobody", "npm", "codeberg.org", "own"]) expect(() => api["usage.bias"]({ provider, bias: "more" })).toThrow(`there is no provider "${provider}"`);
  demo.state().usage = demo.state().usage.filter((u) => u.provider !== "google");
  expect(() => api["usage.bias"]({ provider: "google", bias: "most" as "more" })).toThrow("less, more or none");
  expect(demo.state().usage).toEqual(before.filter((u) => u.provider !== "google"));
  api["usage.bias"]({ provider: "github", bias: "less" });
  expect(demo.state().usage.find((u) => u.provider === "github")?.bias).toBe("less");
});

test("each public skill in the demo is shown and copied as itself", async () => {
  const demo = new DemoBackend(demoState());
  const api = demoApi(demo, 1);
  const all = demo.state().skillRepos.flatMap((r) => r.skills);
  for (const { id, commit, name, description, repository, path } of all) {
    expect(await api["skill.repo.get"]({ id, commit })).toStartWith(`---\nname: ${name}\ndescription: ${description}\n`);
    await api["skill.repo.copy"]({ id, commit });
    expect(demo.state().skills.find((s) => s.id === name)).toMatchObject({ description, source: { repository, path, commit } });
  }
  expect(() => api["skill.repo.get"]({ id: all[0]!.id, commit: "other" })).toThrow("current commit");
});

describe("demo usage refresh", () => {
  test("fresh usage is published once and subsequent asks respect the cooldown", async () => {
    const now = Date.now();
    setSystemTime(now);
    try {
      const demo = new DemoBackend(demoState({ now }));
      const api = demoApi(demo, 1);
      const changes: number[] = [];
      demo.on("state", () => changes.push(demo.state().usage.find((u) => u.provider === "openrouter")!.at));

      const first = await api["usage.refresh"]({});
      expect(first.asked).toEqual(["anthropic", "openai", "openrouter", "routerplus", "github"]);
      expect(first.skipped).toEqual([]);
      expect(first.usage.find((u) => u.provider === "openrouter")).toMatchObject({
        at: now, windows: [{ left: 12.25 }],
      });
      expect(first.usage.find((u) => u.provider === "routerplus")).toMatchObject({
        at: now, windows: [{ left: 18.5, used: 6.5 }],
      });

      setSystemTime(now + 10_000);
      const second = await api["usage.refresh"]({ provider: "openrouter" });
      expect(second).toEqual({
        usage: first.usage, asked: [], skipped: [{ provider: "openrouter", until: now + 30_000 }],
      });
      expect(changes).toEqual([now]);

      setSystemTime(now + 30_000);
      expect((await api["usage.refresh"]({ provider: "openrouter" })).asked).toEqual(["openrouter"]);
      expect(changes).toEqual([now, now + 30_000]);
    } finally {
      setSystemTime();
    }
  });
});

describe("demo test runs", () => {
  test("a started run publishes results with one failure fixed and one new", async () => {
    const demo = new DemoBackend(demoState());
    const api = demoApi(demo, 1);
    const id = "w_checkout";
    const previous = await api["tests.get"]({ id, run: "tr_c5" });
    const states: string[] = [];
    demo.on("state", () => states.push(demo.workspace(id).tests!.state));
    const run = await api["tests.run"]({ id });
    expect(run.state).toBe("running");
    expect((await api["tests.list"]({ id })).runs[0]).toEqual(run);

    await Bun.sleep(3500);
    const result = await api["tests.get"]({ id, run: run.id });
    expect(result.state).toBe("failed");
    expect(result.totals).toEqual(previous.totals);
    expect(result.diff.fixed.map((c) => c.name)).toEqual(["an empty cart costs nothing"]);
    expect(result.diff.newlyFailing.map((c) => c.name)).toEqual(["adding the same product twice makes one line"]);
    expect(demo.workspace(id).tests).toMatchObject({ id: run.id, state: "failed" });
    expect(states).toEqual(["running", "failed"]);
    expect(() => api["tests.cancel"]({ id, run: run.id })).toThrow("That test run is no longer running");
  });

  test("a cancelled run stays cancelled after its results would have appeared", async () => {
    const demo = new DemoBackend(demoState());
    const api = demoApi(demo, 1);
    const id = "w_checkout";
    const run = await api["tests.run"]({ id });
    const cancelled = await api["tests.cancel"]({ id, run: run.id });
    expect(cancelled.state).toBe("cancelled");
    await Bun.sleep(3500);
    expect((await api["tests.list"]({ id })).runs[0]).toEqual(cancelled);
    expect(demo.workspace(id).tests).toEqual(cancelled);
  });
});

describe("the demo's conversation search", () => {
  const start = () => demoApi(new DemoBackend(demoState()), 1);
  const marked = (parts: { text: string; hit?: boolean }[]) => parts.filter((p) => p.hit).map((p) => p.text);

  test("finds what stands in a chat, with who said it and when, as the chat has it", async () => {
    const api = start();
    const { hits } = await api.search({ query: "euro" });
    expect(hits.map((h) => [h.workspaceId, h.by, h.kind, marked(h.snippet)])).toEqual([["w_checkout", "agent", "answer", ["Euro"]]]);
    const [stored] = (await api.search({ query: "localStorage", workspaceId: "w_checkout" })).hits;
    expect(stored).toMatchObject({ workspaceId: "w_checkout", by: "agent", kind: "message" });
    expect(marked(stored!.passage)).toEqual(["localStorage"]);
    // So that a hit leads to its message.
    const { events } = await api["activity.list"]({ id: "w_checkout", limit: 100 });
    for (const h of [hits[0]!, stored!]) expect(events.some((e) => e.at === h.at && "text" in e && e.text.includes(marked(h.passage)[0]!))).toBe(true);
  });

  test("has all of the words, and the words of a phrase together", async () => {
    const api = start();
    const ids = async (query: string) => [...new Set((await api.search({ query })).hits.map((h) => h.workspaceId))].sort();
    expect(await ids("address card")).toEqual(["w_checkout"]);
    expect(await ids('"address card"')).toEqual([]);
    expect(await ids('"card number"')).toEqual(["w_checkout"]);
    await expect(start().search({ query: " " })).rejects.toThrow("what should be searched for?");
  });

  test("gives the newest of an agent, and how many more there are", async () => {
    const { hits, more } = await start().search({ query: "metric handler", workspaceId: "w_metrics" });
    expect(hits).toHaveLength(12);
    expect(hits[0]!.snippet.map((p) => p.text).join("")).toBe("Add the metric for handler 380.");
    expect(more).toBe(368);
  });

  test("finds what a terminal shows where the chat isn't whole, and says who can't be searched", async () => {
    const { hits, skipped } = await start().search({ query: "bun test" });
    const [screen] = hits.filter((h) => h.kind === "terminal");
    expect(screen).toMatchObject({ workspaceId: "w_search_opencode", find: { terminal: "agent-w_search_opencode", term: "test" } });
    expect(screen!.at).toBeUndefined();
    expect(skipped).toContainEqual({ workspaceId: "w_inventory", why: "timeout" });
    expect(skipped).toContainEqual({ workspaceId: "w_flaky", why: "stopped" });
    expect(skipped).toContainEqual({ workspaceId: "w_ota", why: "offline" });
  });
});

describe("the comparison", () => {
  const changed = (id: string) => workOf(id).changes.filter((c) => c.before !== undefined);

  test("two agents edited an existing file at different lines, and one a file that only it edited", async () => {
    const [claude, codex] = ["w_search_claude", "w_search_codex"].map(changed) as [ReturnType<typeof changed>, ReturnType<typeof changed>];
    const path = "src/search/products.ts";
    const lines = [claude, codex].map((all) => {
      const { before, after } = all.find((c) => c.path === path)!;
      return parseDiff(unified([{ path, before, after }]))[0]!.hunks.flatMap((h) => h.lines).filter((l) => l.kind === "del").map((l) => l.old!);
    });
    expect(lines).toEqual([[4], [6]]);
    expect(claude.map((c) => c.path).filter((p) => !["w_search_codex", "w_search_opencode"].flatMap(changed).some((c) => c.path === p))).toEqual(["src/ui/header.ts"]);
    const { text } = await demoApi(new DemoBackend(demoState()), 1)["repo.against"]({ id: "w_search_claude", other: "w_search_codex", path });
    const file = parseDiff(text)[0]!;
    expect([file.additions, file.deletions]).toEqual([4, 2]);
  });
});

describe("the demo's cache timers", () => {
  test("one idle agent's cache goes cold in under a minute, and another's is cold", () => {
    const now = Date.now();
    const state = demoState({ now });
    const of = (id: string) => {
      const { agent } = state.workspaces.find((w) => w.id === id)!;
      return { state: agent.state, cache: cacheState(entryOf(agent)!, now)! };
    };
    const soon = of("w_inventory");
    expect([soon.state, soon.cache.phase]).toEqual(["idle", "soon"]);
    expect(soon.cache.leftMs).toBeLessThan(60_000);
    expect(of("w_sensor")).toEqual({ state: "idle", cache: { phase: "cold", leftMs: 0 } });
  });
});

describe("archiving is as in the controller", () => {
  const begin = () => {
    const demo = new DemoBackend(demoState());
    const api = demoApi(demo, 1);
    return { demo, archive: async (id: string, archived = true) => api["workspace.archive"]({ id, archived }), pause: (workspaceId: string, paused: boolean) => api["queue.pause"]({ workspaceId, paused }) };
  };

  test("the pin stays, the queue is paused until it is back, and it stops", async () => {
    const { demo, archive } = begin();
    const { pinnedAt } = demo.workspace("w_metrics");
    demo.state().queued.w_metrics = { ready: false, items: [{ id: "q_m", workspaceId: "w_metrics", pos: 0, at: 1, text: "Then write it down." }] };
    await archive("w_metrics");
    expect(demo.workspace("w_metrics")).toMatchObject({ state: "stopped", pinnedAt: pinnedAt!, agent: { state: "none" } });
    expect(demo.state().queued.w_metrics).toMatchObject({ ready: false, paused: true, pausedBy: "archiving", held: "Its workspace is archived." });
    // It was at work.
    expect(await archive("w_metrics", false)).toEqual({ started: true, cut: true });
    expect(demo.workspace("w_metrics")).toMatchObject({ state: "running", archivedAt: undefined, pinnedAt: pinnedAt! });
    expect(demo.state().queued.w_metrics).toMatchObject({ ready: true, paused: undefined, pausedBy: undefined, held: undefined });
  });

  test("one that was stopped comes back stopped, and a queue the person paused stays paused", async () => {
    const { demo, archive, pause } = begin();
    await pause("w_flaky", true);
    await archive("w_flaky");
    expect(await archive("w_flaky", false)).toEqual({});
    expect(demo.workspace("w_flaky").state).toBe("stopped");
    expect(demo.state().queued.w_flaky).toMatchObject({ paused: true, held: "Its workspace is stopped." });
  });

  test("an orchestrator can't be archived while its agents run, in the controller's words", async () => {
    const { demo, archive } = begin();
    await expect(archive("w_lead")).rejects.toThrow(/^its agents are still running: checkout-ui, payments, .*\. Stop or remove them first$/);
    expect(demo.workspace("w_lead")).toMatchObject({ state: "running" });
    expect(demo.workspace("w_lead").archivedAt).toBeUndefined();
    await expect(archive("w_ratelimit")).rejects.toThrow("is busy; try again in a moment");
    for (const w of demo.state().workspaces) if (w.parentId === "w_lead") w.state = "stopped";
    await archive("w_lead");
    expect(demo.workspace("w_lead").archivedAt).toBeGreaterThan(0);
  });
});
