import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Checkpoints } from "../../src/guest/checkpoints.ts";

let dir: string;
let checkpoints: Checkpoints;
const sh = (cmd: string) => Bun.$`sh -c ${cmd}`.cwd(dir).quiet().then((r) => r.stdout.toString().trim());
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
/** What a file has in it, or nothing if it isn't there or is a folder. */
const read = (path: string) => { const full = join(dir, path); return existsSync(full) && statSync(full).isFile() ? readFileSync(full, "utf8") : null; };
const has = (path: string) => existsSync(join(dir, path));
/** What git has staged, and what it doesn't. */
const index = () => sh("git ls-files --stage | sort");
const work = () => sh("git status --porcelain");

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "mindhead-checkpoints-"));
  checkpoints = new Checkpoints(dir);
  await sh("git init -q -b main . && git config user.name Tester && git config user.email t@example.com");
  writeFileSync(join(dir, ".gitignore"), "ignored.log\n");
  writeFileSync(join(dir, "file.txt"), "one\n");
  writeFileSync(join(dir, "gone.txt"), "still here\n");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.txt"), "a\n");
  await sh("git add -A && git commit -qm First");
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A working tree with everything in it: staged, unstaged, deleted, untracked and ignored. */
function messy(): void {
  writeFileSync(join(dir, "file.txt"), "one\ntwo\n");
  writeFileSync(join(dir, "src/a.txt"), "b\n");
  writeFileSync(join(dir, "untracked.txt"), "new\n");
  writeFileSync(join(dir, "ignored.log"), "not mine\n");
  rmSync(join(dir, "gone.txt"));
}

test("taking one leaves the branch, the index and the files alone", async () => {
  messy();
  await sh("git add src/a.txt");
  const before = { head: await sh("git rev-parse HEAD"), branches: await sh("git for-each-ref refs/heads"), index: await index(), work: await work(), staged: await sh("git diff --cached"), unstaged: await sh("git diff") };

  const { taken, checkpoint } = await checkpoints.take({ why: "before", prompt: "Fix the login bug\nand the rest" });
  expect(taken).toBe(true);
  expect(checkpoint).toMatchObject({ n: 1, why: "before", head: before.head, branch: "main", prompt: "Fix the login bug" });
  expect(checkpoint.id).toMatch(/^[0-9a-f]{40}$/);

  expect(await sh("git rev-parse HEAD")).toBe(before.head);
  expect(await sh("git for-each-ref refs/heads")).toBe(before.branches);
  expect(await index()).toBe(before.index);
  expect(await work()).toBe(before.work);
  expect(await sh("git diff --cached")).toBe(before.staged);
  expect(await sh("git diff")).toBe(before.unstaged);

  // It is a commit of its own, with everything a commit of the branch would have had.
  expect(await sh("git for-each-ref --format='%(refname)' refs/mindhead")).toBe("refs/mindhead/checkpoints/1");
  expect(await sh("git rev-parse refs/mindhead/checkpoints/1^")).toBe(before.head);
  expect(await sh("git show -s --format=%an refs/mindhead/checkpoints/1")).toBe("Mindhead");
  // (What a command prints is compared without its last newline.)
  expect(await sh("git show refs/mindhead/checkpoints/1:file.txt")).toBe("one\ntwo");
  expect(await sh("git show refs/mindhead/checkpoints/1:src/a.txt")).toBe("b");
  expect(await sh("git show refs/mindhead/checkpoints/1:untracked.txt")).toBe("new");
  expect(await sh("git ls-tree -r --name-only refs/mindhead/checkpoints/1")).toBe(".gitignore\nfile.txt\nsrc/a.txt\nuntracked.txt");
});

test("nothing changed since the last one means no new checkpoint, unless a person asks", async () => {
  messy();
  const first = await checkpoints.take({ why: "before" });
  expect(first.taken).toBe(true);
  const again = await checkpoints.take({ why: "after" });
  expect(again).toEqual({ taken: false, checkpoint: first.checkpoint });

  // A commit that changes no file isn't a change either.
  await sh("git add -A && git commit -qm Second");
  expect((await checkpoints.take({ why: "before" })).taken).toBe(false);
  expect((await checkpoints.list()).map((c) => c.n)).toEqual([1]);

  writeFileSync(join(dir, "file.txt"), "one\ntwo\nthree\n");
  const third = await checkpoints.take({ why: "after" });
  expect(third.taken).toBe(true);
  expect(third.checkpoint).toMatchObject({ n: 2, why: "after", prompt: undefined });

  const hand = await checkpoints.take({ why: "hand", label: "before the big change", always: true });
  expect(hand.taken).toBe(true);
  expect(hand.checkpoint).toMatchObject({ n: 3, why: "hand", label: "before the big change" });
  expect(await sh("git rev-parse refs/mindhead/checkpoints/3^{tree}")).toBe(await sh("git rev-parse refs/mindhead/checkpoints/2^{tree}"));

  expect(await checkpoints.list()).toEqual([hand.checkpoint, third.checkpoint, first.checkpoint]);
  expect((await checkpoints.take({ why: "hand", label: "a\nlabel\nwith  lines ", always: true })).checkpoint.label).toBe("a label with lines");
  await expect(new Checkpoints(join(dir, "nowhere")).take({ why: "before" })).rejects.toThrow("no repository");
});

test("what changed since a checkpoint, and between two of them", async () => {
  const first = await checkpoints.take({ why: "before" });
  writeFileSync(join(dir, "file.txt"), "one\ntwo\n");
  writeFileSync(join(dir, "untracked.txt"), "new\n");
  rmSync(join(dir, "gone.txt"));
  const second = await checkpoints.take({ why: "after" });
  writeFileSync(join(dir, "src/a.txt"), "b\n");
  await sh("git add src/a.txt");

  const since = await checkpoints.diff({ n: first.checkpoint.n });
  expect(since.truncated).toBe(false);
  expect(since.text).toContain("-a\n");
  expect(since.text).toContain("+b\n");
  expect(await sh(`git diff --name-only ${first.checkpoint.id}`)).toBe("file.txt\ngone.txt\nsrc/a.txt");

  const between = await checkpoints.diff({ n: first.checkpoint.n, to: second.checkpoint.n });
  expect(between.text).toContain("@@ -1 +1,2 @@\n one\n+two\n");
  expect(between.text).toContain("new file mode 100644\nindex 0000000..3e75765");
  expect(between.text).toContain("deleted file mode 100644");
  expect(between.text).not.toContain("ignored.log");
  expect((await checkpoints.diff({ n: second.checkpoint.n, to: first.checkpoint.n })).text).toContain("+still here\n");
  await expect(checkpoints.diff({ n: 9 })).rejects.toThrow("there is no checkpoint 9");
});

test("restoring puts the files and the index back, keeps the branch, and can itself be undone", async () => {
  messy();
  await sh("git add src/a.txt");
  const { checkpoint: one } = await checkpoints.take({ why: "before", prompt: "Fix the login bug" });

  // A whole turn's worth of work, with a commit in it that doesn't have the rest.
  await sh("git commit -qm Second && echo three >> file.txt && rm untracked.txt && echo later > later.txt && rm src/a.txt && mkdir src/a.txt && echo in > src/a.txt/inner.txt && git add -A && echo ignored.log >> .gitignore");
  const head = await sh("git rev-parse HEAD");

  const done = await checkpoints.restore({ n: one.n });
  expect(done).toMatchObject({ moved: false, left: [] });
  expect(done.checkpoint).toEqual(one);
  expect(done.commits.map((c) => c.subject)).toEqual(["Second"]);
  expect(done.undo).toMatchObject({ n: 2, why: "hand", label: "before restoring to 1", head });

  // The files and what is staged are as they were; what was ignored is still there.
  expect(read("file.txt")).toBe("one\ntwo\n");
  expect(read("src/a.txt")).toBe("b\n");
  expect(read("gone.txt")).toBeNull();
  expect(read("untracked.txt")).toBe("new\n");
  expect(read("later.txt")).toBeNull();
  expect(read("src/a.txt/inner.txt")).toBeNull();
  expect(has("src/a.txt")).toBe(true);
  expect(read("ignored.log")).toBe("not mine\n");
  // What git has staged is what the checkpoint has.
  expect(await sh(`git diff --cached ${one.id}`)).toBe("");
  expect(await sh(`git diff ${one.id}`)).toBe("");
  // The branch is where it was, so what it has that the checkpoint hasn't shows as changes to commit.
  expect(await sh("git rev-parse HEAD")).toBe(head);
  expect(await sh("git log --format=%s -1")).toBe("Second");
  expect(await sh("git diff --cached --name-only")).toBe("file.txt\ngone.txt\nuntracked.txt");
  expect(await work()).toBe("M  file.txt\nD  gone.txt\nA  untracked.txt");

  // Undo it: everything is as it was before the restore.
  const undone = await checkpoints.restore({ n: done.undo.n });
  expect(undone.moved).toBe(false);
  expect(read("file.txt")).toBe("one\ntwo\nthree\n");
  expect(read("untracked.txt")).toBeNull();
  expect(read("later.txt")).toBe("later\n");
  expect(read("src/a.txt/inner.txt")).toBe("in\n");
  expect(read("gone.txt")).toBeNull();
  expect(read("src/a.txt")).toBeNull();
  expect(await sh("git rev-parse HEAD")).toBe(head);
  expect(await work()).toBe("M  .gitignore\nM  file.txt\nD  gone.txt\nA  later.txt\nD  src/a.txt\nA  src/a.txt/inner.txt");
  expect(undone.undo).toMatchObject({ n: 3, why: "hand", label: "before restoring to 2" });
});

test("moving the branch back, and when that is refused", async () => {
  const { checkpoint: one } = await checkpoints.take({ why: "before" });
  await sh("echo two > file.txt && git add -A && git commit -qm Second && echo three > file.txt && git add -A && git commit -qm Third");
  const head = await sh("git rev-parse HEAD");

  const plan = await checkpoints.plan(one.n);
  expect(plan.commits.map((c) => c.subject)).toEqual(["Third", "Second"]);
  expect(plan.move).toEqual({ ok: true });

  const done = await checkpoints.restore({ n: one.n, branch: true });
  expect(done.moved).toBe(true);
  expect(await sh("git rev-parse HEAD")).toBe(one.head);
  expect(await sh("git log --format=%s")).toBe("First");
  expect(await work()).toBe("");
  // Nothing is lost: the commits are still there, under the checkpoint of before.
  expect(await sh("git rev-parse refs/mindhead/checkpoints/2^")).toBe(head);
  expect(await sh("git log --format=%s refs/mindhead/checkpoints/2^ -2")).toBe("Third\nSecond");

  // One that was pushed, or merged somewhere else, isn't taken off the branch.
  await sh("git reset -q --hard HEAD@{1} && git branch merged && git update-ref refs/remotes/origin/main HEAD");
  const published = await checkpoints.plan(one.n);
  expect(published.move.ok).toBe(false);
  expect(published.move.why).toContain("already on merged, origin/main");
  await expect(checkpoints.restore({ n: one.n, branch: true })).rejects.toThrow("already on merged, origin/main");
  expect(await sh("git rev-parse HEAD")).toBe(head);
  const kept = await checkpoints.restore({ n: one.n });
  expect(kept.moved).toBe(false);
  expect(await sh("git rev-parse HEAD")).toBe(head);
  // Nothing was committed since the last one: nothing is in the way.
  expect(await checkpoints.plan(kept.undo.n)).toMatchObject({ commits: [], move: { ok: true } });

  // And a branch that was reset or rebased since can't simply go back either.
  await sh("git checkout -q --orphan other && git commit -qm Other && git checkout -q main && git reset -q --hard other");
  const rebased = await checkpoints.plan(one.n);
  expect(rebased.commits.map((c) => c.subject)).toEqual(["Other"]);
  expect(rebased.move.ok).toBe(false);
  expect(rebased.move.why).toContain("isn't where it was");
  await expect(checkpoints.restore({ n: one.n, branch: true })).rejects.toThrow("isn't where it was");

});

test("only so many automatic ones are kept, and every one made by hand", async () => {
  for (let i = 0; i < 45; i++) {
    writeFileSync(join(dir, "file.txt"), `one\n${i}\n`);
    expect((await checkpoints.take({ why: i % 2 ? "before" : "after" })).taken).toBe(true);
    if (i % 15 === 0) await checkpoints.take({ why: "hand", label: `kept ${i}`, always: true });
  }
  const list = await checkpoints.list();
  const automatic = list.filter((c) => c.why !== "hand");
  expect(automatic).toHaveLength(40);
  // 45 were taken; the three by hand are among the numbers, and stay.
  expect(automatic.map((c) => c.n)).toEqual(Array.from({ length: 48 }, (_, i) => 48 - i).filter((n) => ![2, 18, 34].includes(n)).slice(0, 40));
  expect(list.filter((c) => c.why === "hand").map((c) => c.label)).toEqual(["kept 30", "kept 15", "kept 0"]);
  // The oldest is gone from the repository, not only from the list.
  expect(await sh("git for-each-ref --format='%(refname)' refs/mindhead/checkpoints | wc -l")).toBe("43");
  expect(await sh("git for-each-ref refs/mindhead/checkpoints/1 | wc -l")).toBe("0");
  expect(await sh("git for-each-ref refs/mindhead/checkpoints/2 | wc -l")).toBe("1");
  // What is kept still has what it had.
  expect(await sh("git show refs/mindhead/checkpoints/9:file.txt")).toBe("one\n7");
  // Numbers go on from the highest one there is.
  writeFileSync(join(dir, "file.txt"), "one\nlast\n");
  expect((await checkpoints.take({ why: "before" })).checkpoint.n).toBe(49);
});

test("a repository of its own is left alone, and so is what is ignored", async () => {
  const { checkpoint: one } = await checkpoints.take({ why: "before" });
  await sh("mkdir nested && cd nested && git init -q -b main . && git config user.name Tester && git config user.email t@example.com && echo n > n.txt && git add -A && git commit -qm Nested");
  writeFileSync(join(dir, "ignored.log"), "still not mine\n");
  mkdirSync(join(dir, "logs"));
  writeFileSync(join(dir, "logs/.gitignore"), "*.log\n");
  writeFileSync(join(dir, "logs/out.log"), "ignored in a folder of its own\n");
  mkdirSync(join(dir, "untracked-dir"));
  writeFileSync(join(dir, "untracked-dir/x.txt"), "x\n");

  const done = await checkpoints.restore({ n: one.n });
  expect(done.left).toEqual(["nested/"]);
  expect(await sh("git -C nested log --format=%s")).toBe("Nested");
  expect(read("ignored.log")).toBe("still not mine\n");
  expect(read("logs/out.log")).toBe("ignored in a folder of its own\n");
  expect(has("untracked-dir")).toBe(false);
  expect(await work()).toBe("?? logs/\n?? nested/");
});

test("a file that became a folder, and a folder that became a file, come back", async () => {
  const { checkpoint: one } = await checkpoints.take({ why: "before" });
  await sh("rm src/a.txt && mkdir src/a.txt && echo in > src/a.txt/inner.txt && rm -rf src && echo now a file > src");

  await checkpoints.restore({ n: one.n });
  expect(read("src/a.txt")).toBe("a\n");
  expect(await work()).toBe("");
});

// ── What the controller does with them ───────────────────────────────────

import { describe } from "bun:test";
import { Checkpoints as Central, said } from "../../src/core/checkpoints.ts";
import type { Controller } from "../../src/core/controller.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";

/** A controller whose workspace runs the real thing in this repository, and whose mirror knows what it is told. */
function controller(over: { agent?: string; atOrigin?: string[]; fresh?: boolean } = {}) {
  const calls: { method: string; params: any }[] = [];
  const told: string[] = [];
  let updated = 0;
  const guest: Record<string, (p: any) => unknown> = {
    "checkpoint.list": () => checkpoints.list(),
    "checkpoint.take": (p) => checkpoints.take({ why: p.why, prompt: p.prompt, label: p.label, always: p.always }),
    "checkpoint.diff": (p) => checkpoints.diff(p),
    "checkpoint.plan": (p) => checkpoints.plan(p.n),
    "checkpoint.restore": (p) => checkpoints.restore(p),
  };
  const app = {
    workspaces: {
      get: () => ({ agent: { state: over.agent ?? "idle" } }),
      config: () => ({ projectId: "p" }),
      link: () => ({ call: (method: string, params: any) => (calls.push({ method, params }), guest[method]!(params)) }),
    },
    project: () => ({ id: "p" }),
    mirror: () => ({ update: async () => void (updated++), branchesWith: async () => over.atOrigin ?? [] }),
    messenger: { tell: (_to: string, text: string) => told.push(text) },
    changed() {},
  } as unknown as Controller;
  return { central: new Central(app), calls, told, updated: () => updated };
}

describe("the controller", () => {
  test("lists what the workspace says, and takes one by hand", async () => {
    const { central, calls } = controller();
    const c = await central.take("w", "before the big change");
    expect(c).toMatchObject({ n: 1, why: "hand", label: "before the big change", branch: "main" });
    expect(calls[0]).toEqual({ method: "checkpoint.take", params: { why: "hand", label: "before the big change", always: true } });
    expect(await central.list("w")).toEqual([c]);
  });

  test("says what a restore would do, and asks the origin when it is one", async () => {
    const { central, updated } = controller({ atOrigin: ["main"] });
    const { checkpoint: one } = await checkpoints.take({ why: "before" });
    await sh("echo two > file.txt && git add -A && git commit -qm Second");
    // What the mirror knows already is enough; asking the origin is for when it matters.
    expect(await central.plan("w", one.n)).toMatchObject({ commits: [{ subject: "Second" }], move: { ok: false } });
    expect(updated()).toBe(0);
    const asked = await central.plan("w", one.n, true);
    expect(updated()).toBe(1);
    expect(asked.move).toEqual({ ok: false, why: "The branch can't go back: a commit made since is already on main at the origin." });
  });

  test("restoring keeps the branch unless told otherwise, and tells the agent in one line", async () => {
    const { central, told } = controller();
    const { checkpoint: one } = await checkpoints.take({ why: "before", prompt: "Fix the login bug" });
    await sh("echo two > file.txt && git add -A && git commit -qm Second");
    const done = await central.restore("w", { n: one.n });
    expect(done).toEqual({ n: 1, undo: 2, moved: false, told: true });
    expect(await sh("git log --format=%s -1")).toBe("Second");
    expect(told).toEqual([`The files were put back to how they were at checkpoint 1 (${clock(one.at)}, before a turn: "Fix the login bug"). Read them again before you go on. The commit made since is still on the branch, as changes to commit.`]);
    expect(said({ checkpoint: one, commits: [], move: { ok: true } }, true, 7)).toBe(`The files were put back to how they were at checkpoint 1 (${clock(one.at)}, before a turn: "Fix the login bug"). Read them again before you go on.`);

    const moved = await central.restore("w", { n: one.n, branch: true, tell: false });
    expect(moved).toMatchObject({ moved: true, told: false });
    expect(await sh("git rev-parse HEAD")).toBe(one.head);
    expect(told).toHaveLength(1);
  });

  test("the branch stays if the origin has its commits, and an agent in a turn is asked first", async () => {
    const { central } = controller({ atOrigin: ["mindhead/thing"], agent: "working" });
    const { checkpoint: one } = await checkpoints.take({ why: "before" });
    await sh("echo two > file.txt && git add -A && git commit -qm Second");
    await expect(central.restore("w", { n: one.n, branch: true, anyway: true })).rejects.toThrow("already on mindhead/thing at the origin");
    await expect(central.restore("w", { n: one.n })).rejects.toThrow("in the middle of a turn");
    expect(await sh("git log --format=%s -1")).toBe("Second");
    expect((await central.restore("w", { n: one.n, anyway: true })).moved).toBe(false);
    expect(await sh("git log --format=%s -1")).toBe("Second");
    expect(read("file.txt")).toBe("one\n");
  });

  test("what the workspace says about a checkpoint is only shown, and only if it has the shape", async () => {
    const { central } = controller();
    const app = (central as any).app;
    app.workspaces.link = () => ({ call: async () => [{ n: 3, why: "whenever", at: "now", id: 7, head: {}, branch: ["x"], prompt: "p".repeat(900), label: 5 }, { n: "four" }, null, "x"] });
    expect(await central.list("w")).toEqual([{ n: 3, why: "hand", at: 0, id: "", head: "", branch: "", prompt: "p".repeat(300), label: undefined }]);
  });

  test("the before of a prompt is left to the supervisor, which is where the prompt is typed", async () => {
    const { Controller } = await import("../../src/core/controller.ts");
    const app = new Controller();
    const calls: { method: string; params: any }[] = [];
    app.store.workspaces.put({ id: "w1", name: "api", projectId: "p00000", hostId: "local", harness: "claude", branch: "mindhead/api", base: "0".repeat(40), nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 }, image: "", createdAt: 1 });
    (app.workspaces as any).link = () => ({ hello: { started: 1 }, call: async (method: string, params: any) => { calls.push({ method, params }); return { id: "agent-1" }; } });
    (app.logins as any).give = async () => {};
    (app.skills as any).give = async () => {};
    try {
      await app.workspaces.launch("w1", { prompt: "Fix the login" });
      // One that goes in with the command is told to the supervisor; the controller takes none itself.
      expect(calls.map((c) => c.method)).toEqual(["term.open"]);
      expect(calls[0]!.params).toMatchObject({ prompt: "Fix the login", typeWhenReady: undefined });
      app.store.workspaces.delete("w1");
    } finally { app.store.close(); }
  });

  test("a time that is no time, and words that are not plain, are made harmless", async () => {
    const { central } = controller();
    const app = (central as any).app;
    const began = Date.now();
    app.workspaces.link = () => ({ call: async () => [
      { n: 1, why: "before", at: 1e300, id: `${"a".repeat(64)}\x1b[31m`, head: "b", branch: "main\x1b]0;x\x07", prompt: "fix \x1b[31mthis\x1b[0m\u0007", label: "l\u202eabel" },
      { n: 2, why: "after", at: began + 60_000, id: "c", head: "d", branch: "main" },
    ] });
    const [one, two] = await central.list("w");
    expect(one).toEqual({ n: 1, why: "before", at: expect.any(Number), id: "a".repeat(64), head: "b", branch: "main]0;x", prompt: "fix [31mthis[0m", label: "label" });
    // A clock that runs ahead, or a number no calendar has, can't crash the panel or show a time that isn't there.
    expect([one!.at >= began, one!.at <= Date.now(), two!.at <= Date.now()]).toEqual([true, true, true]);
    expect(new Date(one!.at).toISOString()).toMatch(/^\d{4}-/);
  });

  test("a diff, and why a branch can't go back, are checked before they are shown", async () => {
    const { central } = controller();
    const app = (central as any).app;
    app.workspaces.link = () => ({ call: async () => ({ text: 123, truncated: "no" }) });
    expect(await central.diff("w", 1)).toEqual({ text: "", truncated: false });
    app.workspaces.link = () => ({ call: async (method: string) => (method === "checkpoint.diff" ? { text: "--- a\x1b[31m\n+++ b\n", truncated: true } : { checkpoint: { n: 1, at: 1 }, commits: [{ id: "x", subject: "fix\x1b[2J", at: 1 }], move: { ok: false, why: "no\x1b[31m" } }) });
    expect(await central.diff("w", 1)).toEqual({ text: "--- a[31m\n+++ b\n", truncated: true });
    const plan = await central.plan("w", 1);
    expect([plan.move.why, plan.commits[0]!.subject]).toEqual(["no[31m", "fix[2J"]);
  });
});

// ── Where they are taken ─────────────────────────────────────────────────

describe("the supervisor", () => {
  /** What it kept, in place of the repository. */
  const kept: { why: string; prompt?: string }[] = [];
  const make = () => {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} });
    (s as any).checkpoint = async (why: string, prompt?: string) => void kept.push({ why, prompt });
    return s;
  };
  const call = (s: Supervisor, method: string, p: any) => s.request({} as never, method, p);
  const hook = (s: Supervisor, data: object) => call(s, "hook", { source: "claude", data });
  const opened = { id: "agent-1", kind: "agent", title: "Agent", argv: ["sh", "-c", "sleep 30"], status: "claude" };
  beforeEach(() => { kept.length = 0; });

  test("an agent that was started without a prompt ends no turn", async () => {
    const s = make();
    await call(s, "term.open", opened);
    try {
      await hook(s, { hook_event_name: "Stop", last_assistant_message: "Ready when you are" });
      await Bun.sleep(10);
      expect(kept).toEqual([]);
    } finally { call(s, "term.close", { id: "agent-1" }); }
  });

  test("a prompt that goes in with the command is one, and Claude Code saying so isn't a second", async () => {
    const s = make();
    await call(s, "term.open", { ...opened, prompt: "Fix the login" });
    try {
      await hook(s, { hook_event_name: "UserPromptSubmit", prompt: "Fix the login" });
      expect(kept).toEqual([{ why: "before", prompt: "Fix the login" }]);
    } finally { call(s, "term.close", { id: "agent-1" }); }
  });

  test("one prompt is one checkpoint before it, however it is given", async () => {
    const s = make();
    (s as any).terminals.set("agent-1", { kind: "agent", running: true, composing: false, type: async () => {} });
    await hook(s, { hook_event_name: "Stop", last_assistant_message: "Ready" });
    expect(kept).toEqual([]);
    // Mindhead's news is typed, and Claude Code says that it was submitted.
    await call(s, "agent.tell", { text: "Fix the login" });
    await hook(s, { hook_event_name: "UserPromptSubmit", prompt: "Fix the login" });
    expect(kept).toEqual([{ why: "before", prompt: "Fix the login" }]);
    // A second prompt in the same turn is a second one.
    await call(s, "term.type", { id: "agent-1", text: "And the tests" });
    await hook(s, { hook_event_name: "UserPromptSubmit", prompt: "And the tests" });
    expect(kept).toEqual([{ why: "before", prompt: "Fix the login" }, { why: "before", prompt: "And the tests" }]);
    // And the turn ends once.
    await hook(s, { hook_event_name: "Stop", last_assistant_message: "Done" });
    // What the end of a turn keeps is taken in its own time.
    for (let i = 0; i < 1000 && kept.at(-1)?.why !== "after"; i++) await Bun.sleep(1);
    expect(kept.at(-1)).toEqual({ why: "after", prompt: undefined });
    expect(kept).toHaveLength(3);
  });
});
