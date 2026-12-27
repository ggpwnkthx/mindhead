import { afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Checkpoints as Central, said } from "../../src/core/checkpoints.ts";
import type { Controller } from "../../src/core/controller.ts";
import { demoState } from "../../src/demo/state.ts";
import { Checkpoints } from "../../src/guest/checkpoints.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { tempDir } from "../home.ts";

/** A repository that is made once. Each test works in a copy of it. */
const template = tempDir("mindhead-checkpoints-");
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

beforeAll(async () => {
  dir = template;
  // Without the sample hooks, which would be copied each time.
  await sh("git init -q -b main --template= . && git config user.name Tester && git config user.email t@example.com");
  writeFileSync(join(dir, ".gitignore"), "ignored.log\n");
  writeFileSync(join(dir, "file.txt"), "one\n");
  writeFileSync(join(dir, "gone.txt"), "still here\n");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.txt"), "a\n");
  await sh("git add -A && git commit -qm First");
});

beforeEach(() => {
  dir = tempDir("mindhead-checkpoints-");
  cpSync(template, dir, { recursive: true });
  checkpoints = new Checkpoints(dir);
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

  // Staging alone is a change, and so is taking it back.
  await sh("git add -A");
  const staged = await checkpoints.take({ why: "after" });
  expect(staged).toMatchObject({ taken: true, checkpoint: { n: 2 } });
  // A commit of what was staged isn't: neither the files nor the index are different.
  await sh("git commit -qm Second");
  expect((await checkpoints.take({ why: "before" })).taken).toBe(false);
  expect((await checkpoints.list()).map((c) => c.n)).toEqual([2, 1]);

  writeFileSync(join(dir, "file.txt"), "one\ntwo\nthree\n");
  const third = await checkpoints.take({ why: "after" });
  expect(third.taken).toBe(true);
  expect(third.checkpoint).toMatchObject({ n: 3, why: "after", prompt: undefined });

  const hand = await checkpoints.take({ why: "hand", label: "before the big change", always: true });
  expect(hand.taken).toBe(true);
  expect(hand.checkpoint).toMatchObject({ n: 4, why: "hand", label: "before the big change" });
  expect(await sh("git rev-parse refs/mindhead/checkpoints/4^{tree}")).toBe(await sh("git rev-parse refs/mindhead/checkpoints/3^{tree}"));

  expect(await checkpoints.list()).toEqual([hand.checkpoint, third.checkpoint, staged.checkpoint, first.checkpoint]);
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
  const stagedThen = await index();
  const { checkpoint: one } = await checkpoints.take({ why: "before", prompt: "Fix the login bug" });

  // A whole turn's worth of work, with a commit in it that doesn't have the rest.
  await sh("git commit -qm Second && echo three >> file.txt && rm untracked.txt && echo later > later.txt && rm src/a.txt && mkdir src/a.txt && echo in > src/a.txt/inner.txt && git add -A && echo ignored.log >> .gitignore");
  const head = await sh("git rev-parse HEAD");
  const before = { index: await index(), work: await work() };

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
  // What git has staged is what it had then, not all that the checkpoint has.
  expect(await index()).toBe(stagedThen);
  // The branch is where it was, so what it has that the checkpoint hasn't shows as changes to commit.
  expect(await sh("git rev-parse HEAD")).toBe(head);
  expect(await sh("git log --format=%s -1")).toBe("Second");
  expect(await sh("git diff --cached --name-only")).toBe("");
  expect(await sh("git diff --name-only")).toBe("file.txt\ngone.txt");
  expect(await sh("git ls-files --others --exclude-standard")).toBe("untracked.txt");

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
  expect({ index: await index(), work: await work() }).toEqual(before);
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

  // Undoing it goes forward again, commits and files.
  expect((await checkpoints.restore({ n: done.undo.n, branch: true })).moved).toBe(true);
  expect(await sh("git rev-parse HEAD")).toBe(head);
  expect(read("file.txt")).toBe("three\n");
  expect(await work()).toBe("");

  // One that was pushed, or merged somewhere else, isn't taken off the branch.
  await sh("git branch merged && git update-ref refs/remotes/origin/main HEAD");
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
  checkpoints = new Checkpoints(dir, 3);
  for (let i = 0; i < 6; i++) {
    writeFileSync(join(dir, "file.txt"), `one\n${i}\n`);
    expect((await checkpoints.take({ why: i % 2 ? "before" : "after" })).taken).toBe(true);
    if (i === 1) await checkpoints.take({ why: "hand", label: "kept", always: true });
  }
  expect((await checkpoints.list()).map((c) => [c.n, c.label])).toEqual([[7, undefined], [6, undefined], [5, undefined], [3, "kept"]]);
  // The oldest are gone from the repository, not only from the list.
  expect(await sh("git for-each-ref --format='%(refname:lstrip=-1)' refs/mindhead/checkpoints | sort")).toBe("3\n5\n6\n7");
  // What is kept still has what it had.
  expect(await sh("git show refs/mindhead/checkpoints/3:file.txt")).toBe("one\n1");
  // Numbers go on from the highest one there is.
  writeFileSync(join(dir, "file.txt"), "one\nlast\n");
  expect((await checkpoints.take({ why: "before" })).checkpoint.n).toBe(8);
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

test("a folder that became a file comes back", async () => {
  const { checkpoint: one } = await checkpoints.take({ why: "before" });
  await sh("rm -r src && echo now a file > src");

  await checkpoints.restore({ n: one.n });
  expect(read("src/a.txt")).toBe("a\n");
  expect(await work()).toBe("");
});

// ── Without a first commit ───────────────────────────────────────────────

describe("a repository without a commit", () => {
  beforeEach(async () => {
    rmSync(join(dir, ".git"), { recursive: true });
    await sh("git init -q -b main --template= . && git config user.name Tester && git config user.email t@example.com");
  });

  test("one is taken, listed and restored", async () => {
    // Without an index, too: nothing was ever staged.
    const { checkpoint: bare } = await checkpoints.take({ why: "before" });
    expect(bare).toMatchObject({ n: 1, head: "", branch: "main" });
    await sh("echo two > file.txt && git add file.txt && echo three > file.txt");
    const then = { index: await index(), work: await work() };
    const { checkpoint } = await checkpoints.take({ why: "hand", label: "early", always: true });
    expect(checkpoint).toMatchObject({ n: 2, head: "", branch: "main", label: "early" });
    expect(await checkpoints.list()).toEqual([checkpoint, bare]);
    expect((await checkpoints.diff({ n: 1, to: 2 })).text).toContain("+three\n");

    await sh("git add -A && echo four > file.txt && echo later > later.txt");
    expect(await checkpoints.restore({ n: 2 })).toMatchObject({ moved: false, commits: [], undo: { n: 3, head: "" } });
    expect({ index: await index(), work: await work() }).toEqual(then);
    expect([read("file.txt"), read("later.txt")]).toEqual(["three\n", null]);
    await checkpoints.restore({ n: 1 });
    expect(await index()).toBe("");
    expect(read("file.txt")).toBe("one\n");
  });

  test("the branch can't go back to before its first commit", async () => {
    const { checkpoint } = await checkpoints.take({ why: "before" });
    const none = "there was no commit then";
    expect((await checkpoints.plan(1)).move.why).toContain(none);
    await sh("git add -A && git commit -qm First");
    const head = await sh("git rev-parse HEAD");
    const plan = await checkpoints.plan(checkpoint.n);
    expect(plan.commits.map((c) => c.subject)).toEqual(["First"]);
    expect(plan.move).toEqual({ ok: false, why: expect.stringContaining(none) });
    await expect(checkpoints.restore({ n: 1, branch: true })).rejects.toThrow(none);
    expect((await checkpoints.restore({ n: 1 })).moved).toBe(false);
    expect(await sh("git rev-parse HEAD")).toBe(head);
    expect(await index()).toBe("");

    // Nor from a branch that has none yet to one that had.
    const { checkpoint: later } = await checkpoints.take({ why: "hand", always: true });
    await sh("git checkout -q --orphan other");
    expect((await checkpoints.plan(later.n)).move).toEqual({ ok: false, why: expect.stringContaining("isn't where it was") });
  });
});

// ── What was staged ──────────────────────────────────────────────────────

describe("what was staged", () => {
  /** Exactly what git says, with the spaces that `sh` would trim, and each staged file with its bytes. */
  const state = async () => ({
    status: (await Bun.$`git status --porcelain`.cwd(dir).quiet()).stdout.toString(),
    staged: Object.fromEntries(await Promise.all((await sh("git ls-files")).split("\n").filter(Boolean).map(async (path) => [path, (await Bun.$`git show ${`:${path}`}`.cwd(dir).quiet()).stdout.toString()]))),
  });
  /** A turn that leaves nothing as it was. */
  const wreck = () => sh("echo other > file.txt; echo other > src/a.txt; rm -f untracked.txt kept.txt moved.txt; echo later > later.txt; git add -A; echo unstaged >> later.txt; echo more > more.txt");

  /** Take one, change everything, go back, and undo that. */
  async function there(expected: string) {
    const then = await state();
    expect(then.status).toBe(expected);
    const { checkpoint } = await checkpoints.take({ why: "before" });
    expect(await state()).toEqual(then);
    await wreck();
    const wrecked = await state();
    const { undo } = await checkpoints.restore({ n: checkpoint.n });
    expect(await state()).toEqual(then);
    await checkpoints.restore({ n: undo.n });
    expect(await state()).toEqual(wrecked);
    await checkpoints.restore({ n: checkpoint.n });
    expect(await state()).toEqual(then);
    return then;
  }

  test("a staged file that was edited after, and an untracked one", async () => {
    await sh("echo first > kept.txt && git add kept.txt && echo second > kept.txt && echo x > untracked.txt");
    const then = await there("AM kept.txt\n?? untracked.txt\n");
    expect(then.staged["kept.txt"]).toBe("first\n");
    expect(read("kept.txt")).toBe("second\n");
    expect(read("untracked.txt")).toBe("x\n");
    // A commit takes what was staged, and nothing else.
    await sh("git commit -qm Kept");
    expect(await sh("git show HEAD:kept.txt")).toBe("first");
    expect(await sh("git show --name-only --format= HEAD")).toBe("kept.txt");
  });

  test("a staged deletion, with the file gone and with it still there", async () => {
    await sh("git rm -q gone.txt && git rm -q --cached src/a.txt");
    const then = await there("D  gone.txt\nD  src/a.txt\n?? src/\n");
    expect(Object.keys(then.staged)).toEqual([".gitignore", "file.txt"]);
    expect(read("gone.txt")).toBeNull();
    expect(read("src/a.txt")).toBe("a\n");
  });

  test("a staged rename, edited after", async () => {
    await sh("git mv gone.txt moved.txt && echo more >> moved.txt");
    const then = await there("RM gone.txt -> moved.txt\n");
    expect(then.staged["moved.txt"]).toBe("still here\n");
    expect(read("moved.txt")).toBe("still here\nmore\n");
    expect(read("gone.txt")).toBeNull();
  });

  test("a staged file that is gone again", async () => {
    await sh("echo first > kept.txt && git add kept.txt && rm kept.txt");
    const then = await there("AD kept.txt\n");
    expect(then.staged["kept.txt"]).toBe("first\n");
    expect(read("kept.txt")).toBeNull();
  });

  test("git's own cleaning up doesn't take it", async () => {
    await sh("echo first > kept.txt && git add kept.txt && echo second > kept.txt");
    const then = await state();
    const { checkpoint } = await checkpoints.take({ why: "before" });
    await sh("git rm -q -f --cached kept.txt && git reflog expire --expire=now --all && git gc -q --prune=now");
    await checkpoints.restore({ n: checkpoint.n });
    expect(await state()).toEqual(then);
  });

  test("a file in conflict comes back as an edit that isn't staged", async () => {
    await sh("git checkout -q -b other && echo theirs > file.txt && git commit -qam Theirs && git checkout -q main && echo ours > file.txt && git commit -qam Ours && (git merge -q other || true)");
    const conflict = read("file.txt")!;
    expect(conflict).toContain("<<<<<<<");
    expect(await work()).toBe("UU file.txt");
    const { checkpoint } = await checkpoints.take({ why: "hand", always: true });
    // Taking it leaves the conflict as it is.
    expect(await work()).toBe("UU file.txt");
    await sh("echo solved > file.txt && git add file.txt");
    await checkpoints.restore({ n: checkpoint.n });
    expect(await state()).toMatchObject({ status: " M file.txt\n", staged: { "file.txt": "ours\n" } });
    expect(read("file.txt")).toBe(conflict);
  });

  test("a restore that finds the index in use changes nothing", async () => {
    const { checkpoint } = await checkpoints.take({ why: "before" });
    await wreck();
    const wrecked = await state();
    writeFileSync(join(dir, ".git/index.lock"), "");
    await expect(checkpoints.restore({ n: checkpoint.n })).rejects.toThrow("index.lock");
    rmSync(join(dir, ".git/index.lock"));
    expect(await state()).toEqual(wrecked);
  });

  test("an old checkpoint, which doesn't have it, stages everything, and says so", async () => {
    await sh("echo first > kept.txt && git add kept.txt && echo second > kept.txt && echo x > untracked.txt");
    const then = await state();
    // As they were made: one tree with everything in it, on the branch's last commit.
    await sh(`export GIT_INDEX_FILE=.git/old-index && cp .git/index "$GIT_INDEX_FILE" && git add -A && tree=$(git write-tree) && head=$(git rev-parse HEAD) && rm "$GIT_INDEX_FILE" && git update-ref refs/mindhead/checkpoints/1 $(printf 'Checkpoint 1: before turn\n\nMindhead-Why: before\nMindhead-Head: %s\nMindhead-Branch: main\n' $head | git commit-tree $tree -p $head -F -)`);
    expect(await checkpoints.list()).toMatchObject([{ n: 1, why: "before", branch: "main", stagesAll: true }]);
    expect((await checkpoints.plan(1)).checkpoint.stagesAll).toBe(true);
    // The files are the same, but not everything about them is kept yet.
    expect(await checkpoints.take({ why: "before" })).toMatchObject({ taken: true, checkpoint: { n: 2, stagesAll: false } });

    await wreck();
    const wrecked = await state();
    const { undo } = await checkpoints.restore({ n: 1 });
    expect(await state()).toMatchObject({ status: "A  kept.txt\nA  untracked.txt\n", staged: { "kept.txt": "second\n", "untracked.txt": "x\n" } });
    // The one of before that restore is a new one.
    expect(undo.stagesAll).toBe(false);
    await checkpoints.restore({ n: undo.n });
    expect(await state()).toEqual(wrecked);
    await checkpoints.restore({ n: 2 });
    expect(await state()).toEqual(then);
  });
});

// ── What the controller does with them ───────────────────────────────────

/** A controller whose workspace runs the real thing in this repository, and whose mirror knows what it is told. */
function controller(over: { agent?: string; failed?: boolean; asks?: "person"; atOrigin?: string[] } = {}) {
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
      get: () => ({ agent: { state: over.agent ?? "idle", failed: over.failed, asks: over.asks } }),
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

  test("one whose turn failed isn't in a turn any more, but one that waits for a word is", async () => {
    const { checkpoint: one } = await checkpoints.take({ why: "before" });
    for (const waits of [{}, { failed: true, asks: "person" as const }]) await expect(controller({ agent: "waiting", ...waits }).central.restore("w", { n: one.n })).rejects.toThrow("in the middle of a turn");
    expect((await controller({ agent: "waiting", failed: true }).central.restore("w", { n: one.n })).n).toBe(one.n);
  });

  test("what the workspace says about a checkpoint is only shown, and only if it has the shape", async () => {
    const { central } = controller();
    const app = (central as any).app;
    app.workspaces.link = () => ({ call: async () => [{ n: 3, why: "whenever", at: "now", id: 7, head: {}, branch: ["x"], prompt: "p".repeat(900), label: 5 }, { n: "four" }, null, "x"] });
    expect(await central.list("w")).toEqual([{ n: 3, why: "hand", at: 0, id: "", head: "", branch: "", prompt: "p".repeat(300), label: undefined, stagesAll: true }]);
  });

  test("a checkpoint stages everything unless the workspace says that it kept what was staged", async () => {
    const { central } = controller();
    const app = (central as any).app;
    app.workspaces.link = () => ({ call: async () => [{ n: 3, stagesAll: false }, { n: 2, stagesAll: true }, { n: 1 }] });
    expect((await central.list("w")).map((c) => c.stagesAll)).toEqual([false, true, true]);
  });

  test("takes one by hand where there is no commit yet", async () => {
    rmSync(join(dir, ".git"), { recursive: true });
    await sh("git init -q -b main --template= .");
    const { central } = controller();
    expect(await central.take("w")).toMatchObject({ n: 1, why: "hand", head: "", branch: "main" });
    expect((await central.restore("w", { n: 1, tell: false })).moved).toBe(false);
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
    expect(one).toEqual({ n: 1, why: "before", at: expect.any(Number), id: "a".repeat(64), head: "b", branch: "main]0;x", prompt: "fix [31mthis[0m", label: "label", stagesAll: true });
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
    // Claude Code is what runs here: the hooks of another harness start no turn.
    (s as any).harness = "claude";
    (s as any).status.launched("claude");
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

// ── The command line ─────────────────────────────────────────────────────

test("mindhead restore says so when everything will be staged, and only then", async () => {
  const home = tempDir("mindhead-checkpoints-cli-");
  const asked: string[] = [];
  const state = demoState();
  const w = state.workspaces.find((w) => w.id === "w_dark")!;
  const server = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    async fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === "/health") return new Response("mindhead");
      asked.push(pathname);
      const p: any = await req.json().catch(() => ({}));
      return Response.json({ result: pathname === "/api/state" ? state
        : pathname === "/api/checkpoint.plan" ? { checkpoint: { n: p.n, why: "hand", at: 1, id: "a", head: "b", branch: "main", stagesAll: p.n === 1 }, commits: [], move: { ok: true } }
        : { n: p.n, undo: 3, moved: false, told: false } });
    },
  });
  mkdirSync(join(home, "state"), { recursive: true });
  writeFileSync(join(home, "state/server.json"), JSON.stringify({ url: `http://127.0.0.1:${server.port}`, token: "t" }));
  const restore = (n: string) => Bun.$`${process.execPath} ${join(import.meta.dir, "../../src/cli/main.ts")} restore ${w.name} ${n}`.env({ ...process.env, MINDHEAD_HOME: home }).quiet().then((r) => r.stdout.toString());
  try {
    const done = (n: number) => `Restored ${w.name} to checkpoint ${n}. Checkpoint 3 holds how it was just before: mindhead restore ${w.name} 3 undoes this.\n`;
    expect(await restore("1")).toBe(`This checkpoint is from before Mindhead kept what was staged: everything in it will be staged.\n${done(1)}`);
    expect(await restore("2")).toBe(done(2));
    expect(asked).toContain("/api/checkpoint.restore");
  } finally {
    server.stop(true);
    rmSync(home, { recursive: true, force: true });
  }
});
