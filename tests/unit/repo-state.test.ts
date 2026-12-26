import { afterAll, expect, test } from "bun:test";
import { cpSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RepoSummary } from "../../src/shared/types.ts";
import { changes } from "../../src/core/untrusted.ts";
import { Changes } from "../../src/guest/changes.ts";
import { stamp, status, summary } from "../../src/guest/repo.ts";
import { tempDir } from "../home.ts";

const root = tempDir("repo-state-");
const dir = join(root, "work");
const initial = join(root, "initial");
afterAll(() => rmSync(root, { recursive: true, force: true }));
const git = async (...args: string[]) => (await Bun.$`git -C ${dir} -c user.name=t -c user.email=t@t ${args}`.quiet().text()).trim();
const write = (path: string, content: string | Uint8Array) => writeFileSync(join(dir, path), content);
const look = async () => summary(await status(dir));
const rev = async () => (await look()).rev;

function reset() {
  rmSync(dir, { recursive: true, force: true });
  cpSync(initial, dir, { recursive: true });
}

await Bun.$`git init -q -b work ${dir}`;
write("a.txt", "one\ntwo\n");
write("b.txt", "b\n");
await git("add", "-A");
await git("commit", "-qm", "start");
await git("update-ref", "refs/mindhead/base", "HEAD");
// Some tests move or pack the refs themselves.
cpSync(dir, initial, { recursive: true });

test("what a workspace says about its repository", async () => {
  reset();
  const base = await git("rev-parse", "HEAD");
  expect(await look()).toEqual({ files: 0, additions: 0, deletions: 0, dirty: false, ahead: 0, branch: "work", head: base, base, rev: expect.stringMatching(/^[0-9a-f]{40}$/) });
  write("a.txt", "one\n2\n");
  await git("commit", "-qam", "second");
  write("new.txt", "x\n");
  const head = await git("rev-parse", "HEAD");
  expect(await look()).toMatchObject({ files: 2, additions: 2, deletions: 1, dirty: true, ahead: 1, branch: "work", head, base });
  await git("checkout", "-q", "--detach");
  expect((await look()).branch).toBe("");
});

test("rev is the same as long as nothing is different, and looking leaves nothing behind", async () => {
  reset();
  write("a.txt", "one\nTWO\n");
  write("new.txt", "new\n");
  const before = await rev();
  // Git keeps the empty file it notes a new one as, once.
  const objects = await git("count-objects");
  expect(await rev()).toBe(before);
  // Touched, but not changed.
  utimesSync(join(dir, "a.txt"), new Date(1), new Date(1));
  expect(await rev()).toBe(before);
  write("a.txt", "one\nThree\n");
  expect(await rev()).not.toBe(before);
  expect(await git("count-objects")).toBe(objects);
});

test("rev is another one for an edit that keeps the counts", async () => {
  reset();
  const seen = new Set<string | undefined>();
  const next = async (n: number) => { const s = await look(); seen.add(s.rev); expect(seen.size).toBe(n); return [s.files, s.additions, s.deletions]; };
  write("a.txt", "one\nTWO\n");
  const counts = await next(1);
  write("a.txt", "one\nTvO\n");
  expect(await next(2)).toEqual(counts);
  // Staged, and edited once more on top of that.
  await git("add", "a.txt");
  write("a.txt", "one\nTuO\n");
  expect(await next(3)).toEqual(counts);
  // Files git doesn't know yet, binary ones too.
  write("new.bin", new Uint8Array([0, 1, 2]));
  const more = await next(4);
  write("new.bin", new Uint8Array([0, 1, 3]));
  expect(await next(5)).toEqual(more);
  // Back to what it was is back to what it was.
  write("new.bin", new Uint8Array([0, 1, 2]));
  await next(5);
});

test("rev is another one after an amend, a switch and a new base", async () => {
  reset();
  write("a.txt", "one\n2\n");
  await git("commit", "-qam", "second");
  const seen = [await rev()];
  await git("commit", "-q", "--amend", "-m", "better words");
  seen.push(await rev());
  await git("switch", "-qc", "other");
  seen.push(await rev());
  await git("update-ref", "refs/mindhead/base", "HEAD");
  seen.push(await rev());
  expect(new Set(seen).size).toBe(4);
});

test("git's own files tell of a commit, a switch, staging and a new base, but not of an edit", async () => {
  reset();
  const seen = [stamp(dir)];
  const moved = () => { const now = stamp(dir); const is = now !== seen.at(-1); seen.push(now); return is; };
  write("a.txt", "one\n2\n");
  await status(dir);
  expect(moved()).toBe(false);
  await git("add", "-A"); expect(moved()).toBe(true);
  await git("commit", "-qm", "second"); expect(moved()).toBe(true);
  const second = await git("rev-parse", "HEAD");
  // From outside, as commits arrive: neither HEAD nor the index is written.
  await git("update-ref", "refs/heads/work", "HEAD~1"); expect(moved()).toBe(true);
  await git("pack-refs", "--all"); expect(moved()).toBe(true);
  await git("symbolic-ref", "HEAD", "refs/heads/other"); expect(moved()).toBe(true);
  await git("update-ref", "refs/mindhead/base", second); expect(moved()).toBe(true);
});

test("without a terminal a commit is told at the next tick, and only what is different is told", async () => {
  reset();
  const told: RepoSummary[] = [];
  const watch = new Changes((s) => told.push(s), dir);
  await watch.tick();
  await watch.tick();
  expect(told).toHaveLength(1);
  // An edit alone waits, until a terminal stirs or somebody asks.
  write("a.txt", "one\n2\n");
  await watch.tick();
  expect(told).toHaveLength(1);
  watch.stir();
  await watch.tick();
  expect(told).toHaveLength(2);
  await git("commit", "-qam", "second");
  await watch.tick();
  expect(told.at(-1)).toMatchObject({ ahead: 1, dirty: false, head: await git("rev-parse", "HEAD") });
  // An answer to somebody is told to the others as well.
  write("b.txt", "c\n");
  await Promise.all([watch.look(), watch.look()]);
  expect(told).toHaveLength(4);
  expect(watch.summary).toEqual(told[3]!);
});

test("in the middle of something it is tried again", async () => {
  reset();
  const told: RepoSummary[] = [];
  const watch = new Changes((s) => told.push(s), dir);
  const head = join(dir, ".git/HEAD");
  writeFileSync(head, "nonsense\n");
  await watch.tick();
  expect(told).toEqual([]);
  writeFileSync(head, "ref: refs/heads/work\n");
  await watch.tick();
  expect(told).toHaveLength(1);
});

test("what a workspace says is checked", () => {
  const good = { files: 1, additions: 2, deletions: 3, dirty: true, ahead: 4, branch: "mindhead/x", head: "a".repeat(40), base: "b".repeat(64), rev: "c".repeat(40) };
  expect(changes(good)).toEqual(good);
  // Detached is something else than not said, which is how an older supervisor is.
  expect(changes({ ...good, branch: "" })!.branch).toBe("");
  expect(changes({ files: 1, additions: 2, deletions: 3, dirty: true, ahead: 4 })).toEqual({ files: 1, additions: 2, deletions: 3, dirty: true, ahead: 4 });

  const evil = changes({ files: -1, additions: "9", deletions: Infinity, dirty: "yes", ahead: 1e99, branch: `x\x1b[2J\n\u202e${"y".repeat(1000)}`, head: "--upload-pack=evil", base: `${"a".repeat(40)}\n`, rev: `\x1b${"r".repeat(1000)}`, more: "no" })!;
  expect(evil).toMatchObject({ files: 0, additions: 0, deletions: 0, dirty: false, ahead: 1e9 });
  expect(evil.head).toBeUndefined();
  expect(evil.base).toBeUndefined();
  expect(evil.branch).toMatch(/^x\[2Jy+$/);
  expect(evil.branch!.length).toBeLessThanOrEqual(250);
  expect(evil.rev).toBe("r".repeat(100));
  expect(evil).not.toHaveProperty("more");
  expect(changes({ ...good, branch: {}, head: ["a".repeat(40)], base: 7, rev: { toString: () => "x" } })).toEqual({ files: 1, additions: 2, deletions: 3, dirty: true, ahead: 4 });
  for (const raw of [undefined, null, "x", 3]) expect(changes(raw)).toBeUndefined();
});
