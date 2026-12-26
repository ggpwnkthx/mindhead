import { expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hunkPatch, hunkRef, inside, restore, type HunkRef } from "../../src/guest/hunks.ts";
import { applyPatch, diffBytes } from "../../src/guest/repo.ts";
import { parseDiff } from "../../src/web/diff.ts";

/**
 * A repository as a workspace has it: a base where the branch started, and
 * changes that may be committed, staged, or only in the files.
 */
async function repo() {
  const dir = mkdtempSync(join(tmpdir(), "mindhead-hunks-"));
  const git = async (...args: string[]) => (await Bun.$`git -C ${dir} -c user.name=t -c user.email=t@t ${args}`.quiet().text()).trim();
  await git("init", "-q", "-b", "main");
  const write = (path: string, content: string | Uint8Array, mode?: number) => {
    writeFileSync(join(dir, path), content);
    if (mode) chmodSync(join(dir, path), mode);
  };
  const read = (path: string) => readFileSync(join(dir, path));
  /** Everything the branch started with, as a commit. */
  const start = async () => { await git("add", "-A"); await git("commit", "-qm", "start"); await git("update-ref", "refs/mindhead/base", "HEAD"); };
  // The repository as the supervisor hands it to restoring, on this one instead of the workspace's.
  const tree = { diff: () => diffBytes({ cwd: dir }), apply: (patch: Uint8Array, reverse: boolean) => applyPatch(patch, reverse, dir) };
  /** The hunks as the window reads them, named the way it names them. */
  const hunks = async (path: string): Promise<HunkRef[]> => parseDiff(new TextDecoder().decode(await tree.diff())).filter((f) => f.path === path).flatMap((f) => f.hunks.map(hunkRef));
  return { dir, git, write, read, start, tree, hunks };
}

const lines = (n: number, mark = "line") => Array.from({ length: n }, (_, i) => `${mark} ${i + 1}`).join("\n") + "\n";
const swap = (text: string, from: string, to: string) => text.replace(from, to);

test("a hunk is put back and the rest of the file stays as the agent left it", async () => {
  const r = await repo();
  r.write("a.txt", lines(30));
  await r.start();
  r.write("a.txt", swap(swap(lines(30), "line 2\n", "LINE 2\n"), "line 28\n", "LINE 28\n"));
  const [first, second] = await r.hunks("a.txt");
  expect(first!.header).toBe("@@ -1,6 +1,6 @@");
  expect(second!.header).toBe("@@ -24,7 +24,7 @@ line 23");
  const head = await r.git("rev-parse", "HEAD");
  const index = await r.git("ls-files", "-s");

  await restore(r.tree, { path: "a.txt", hunk: second! });

  expect(r.read("a.txt").toString()).toBe(swap(lines(30), "line 2\n", "LINE 2\n"));
  expect(await r.hunks("a.txt")).toEqual([first!]);
  // Nothing was committed or reset: it is a further change in the working tree.
  expect(await r.git("rev-parse", "HEAD")).toBe(head);
  expect(await r.git("ls-files", "-s")).toBe(index);
  expect(await r.git("status", "--porcelain")).toBe("M a.txt");

  await restore(r.tree, { path: "a.txt", hunk: first! });
  expect(r.read("a.txt").toString()).toBe(lines(30));
  expect(await r.hunks("a.txt")).toEqual([]);
});

test("the diff is of the base against the working tree, commits and uncommitted together", async () => {
  const r = await repo();
  r.write("a.txt", lines(30));
  await r.start();
  r.write("a.txt", swap(lines(30), "line 2\n", "COMMITTED\n"));
  await r.git("add", "-A");
  await r.git("commit", "-qm", "the agent's work");
  r.write("a.txt", swap(swap(lines(30), "line 2\n", "COMMITTED\n"), "line 28\n", "UNCOMMITTED\n"));
  const [first, second] = await r.hunks("a.txt");
  const head = await r.git("rev-parse", "HEAD");

  // The hunk that is already committed goes back in the working tree, and the commit stays.
  await restore(r.tree, { path: "a.txt", hunk: first! });
  expect(r.read("a.txt").toString()).toBe(swap(lines(30), "line 28\n", "UNCOMMITTED\n"));
  expect(await r.git("rev-parse", "HEAD")).toBe(head);
  expect(await r.git("status", "--porcelain")).toBe("M a.txt");
  expect(await r.git("show", "HEAD:a.txt")).toContain("COMMITTED");

  await restore(r.tree, { path: "a.txt", hunk: second! });
  expect(r.read("a.txt").toString()).toBe(lines(30));
});

test("a file that changed since it was looked at is left alone, and said so", async () => {
  const r = await repo();
  r.write("a.txt", lines(30));
  await r.start();
  r.write("a.txt", swap(swap(lines(30), "line 2\n", "LINE 2\n"), "line 28\n", "LINE 28\n"));
  const [first, second] = await r.hunks("a.txt");

  r.write("a.txt", swap(swap(lines(30), "line 2\n", "LINE 2\n"), "line 28\n", "SOMETHING ELSE\n"));
  await expect(restore(r.tree, { path: "a.txt", hunk: second! })).rejects.toThrow("isn't in the file any more");
  expect(r.read("a.txt").toString()).toContain("SOMETHING ELSE");

  // A hunk that is still there, though, goes back even if the file moved on around it.
  await restore(r.tree, { path: "a.txt", hunk: first! });
  expect(r.read("a.txt").toString()).toBe(swap(lines(30), "line 28\n", "SOMETHING ELSE\n"));

  // And one that was put back already can't be put back twice.
  await expect(restore(r.tree, { path: "a.txt", hunk: first! })).rejects.toThrow("isn't in the file any more");
});

test("taking back a restore brings the change back", async () => {
  const r = await repo();
  r.write("a.txt", lines(30));
  await r.start();
  const changed = swap(swap(lines(30), "line 2\n", "LINE 2\n"), "line 28\n", "LINE 28\n");
  r.write("a.txt", changed);
  const [first, second] = await r.hunks("a.txt");
  await expect(restore(r.tree, { path: "a.txt", hunk: first!, undo: true })).rejects.toThrow("too long ago");

  await restore(r.tree, { path: "a.txt", hunk: second! });
  await restore(r.tree, { path: "a.txt", hunk: second!, undo: true });
  expect(r.read("a.txt").toString()).toBe(changed);

  // What was put back, and then changed again by somebody else, stays as it is.
  await restore(r.tree, { path: "a.txt", hunk: first! });
  r.write("a.txt", swap(changed, "LINE 28\n", "LINE 28 and more\n"));
  await expect(restore(r.tree, { path: "a.txt", hunk: first!, undo: true })).rejects.toThrow("since that was restored");
  expect(r.read("a.txt").toString()).toContain("LINE 28 and more");
});

test("a renamed file keeps its name", async () => {
  const r = await repo();
  const names: [string, string][] = [["old name.txt", "new name.txt"], ['o"ld.txt', 'n"ew.txt'], ["o\tld.txt", "n\tew.txt"], ["ünï old.txt", "ünï new.txt"]];
  for (const [old] of names) r.write(old, "x\ny\nz\n");
  await r.start();
  for (const [old, fresh] of names) {
    await r.git("mv", old, fresh);
    r.write(fresh, "x\nY\nz\n");
    const [hunk] = await r.hunks(fresh);
    expect(hunk!.header).toBe("@@ -1,3 +1,3 @@");

    await restore(r.tree, { path: fresh, hunk: hunk! });

    expect(existsSync(join(r.dir, old))).toBe(false);
    expect(r.read(fresh).toString()).toBe("x\ny\nz\n");
    // Still a rename, as far as git is concerned.
    const listed = (await r.git("ls-files", "-z")).split("\0");
    expect(listed).toContain(fresh);
    expect(listed).not.toContain(old);
    expect((await r.git("status", "--porcelain")).split("\n").every((line) => line.startsWith("R "))).toBe(true);
  }
});

test("files without a newline at the end, and with CRLF", async () => {
  const r = await repo();
  r.write("gained.txt", "one\ntwo\nthree");
  r.write("lost.txt", "one\ntwo\nthree\n");
  r.write("crlf.txt", "one\r\ntwo\r\nthree\r\n");
  await r.start();
  r.write("gained.txt", "one\ntwo\nthree\n");
  r.write("lost.txt", "one\ntwo\nthree");
  r.write("crlf.txt", "one\r\nTWO\r\nthree\r\n");
  for (const path of ["gained.txt", "lost.txt", "crlf.txt"]) {
    const [hunk] = await r.hunks(path);
    await restore(r.tree, { path, hunk: hunk! });
  }
  expect(r.read("gained.txt").toString()).toBe("one\ntwo\nthree");
  expect(r.read("lost.txt").toString()).toBe("one\ntwo\nthree\n");
  expect(r.read("crlf.txt").toString()).toBe("one\r\ntwo\r\nthree\r\n");
});

test("CRLF that git normalises on its own", async () => {
  const r = await repo();
  await r.git("config", "core.autocrlf", "true");
  r.write("a.txt", "one\r\ntwo\r\nthree\r\n");
  await r.start();
  r.write("a.txt", "one\r\nTWO\r\nthree\r\n");
  const [hunk] = await r.hunks("a.txt");
  // What git shows has no carriage returns in it.
  expect(new TextDecoder().decode(await r.tree.diff())).not.toContain("\r");

  await restore(r.tree, { path: "a.txt", hunk: hunk! });
  expect(r.read("a.txt").toString()).toBe("one\r\ntwo\r\nthree\r\n");
});

test("the only hunk of an added file takes the file away, of a deleted file brings it back", async () => {
  const r = await repo();
  r.write("kept.txt", "k\n");
  r.write("gone.sh", "#!/bin/sh\n# a file of its own, nothing like the one that comes\n", 0o755);
  await r.start();
  r.write("added.sh", "#!/bin/sh\necho new\n", 0o755);
  r.write("staged.txt", "staged\n");
  await r.git("add", "staged.txt");
  await r.git("rm", "-q", "gone.sh");
  // An empty file is added too, but has nothing in it to put back.
  r.write("empty.txt", "");

  await expect(restore(r.tree, { path: "empty.txt", hunk: { header: "", hash: "" } })).rejects.toThrow("isn't in the file any more");
  for (const [path, header] of [["added.sh", "@@ -0,0 +1,2 @@"], ["staged.txt", "@@ -0,0 +1,1 @@"]] as const) {
    const [hunk] = await r.hunks(path);
    expect(hunk!.header).toBe(header);
    await restore(r.tree, { path, hunk: hunk! });
    expect(existsSync(join(r.dir, path))).toBe(false);
  }
  const [gone] = await r.hunks("gone.sh");
  expect(gone!.header).toBe("@@ -1,2 +0,0 @@");
  await restore(r.tree, { path: "gone.sh", hunk: gone! });
  expect(r.read("gone.sh").toString()).toBe("#!/bin/sh\n# a file of its own, nothing like the one that comes\n");
  expect(statSync(join(r.dir, "gone.sh")).mode & 0o777).toBe(0o755);
  expect(await r.hunks("gone.sh")).toEqual([]);
  expect(r.read("kept.txt").toString()).toBe("k\n");
});

test("a mode that changed stays as it is", async () => {
  const r = await repo();
  r.write("tool.sh", "one\ntwo\nthree\n");
  await r.start();
  r.write("tool.sh", "one\nTWO\nthree\n", 0o755);
  const [hunk] = await r.hunks("tool.sh");
  expect(new TextDecoder().decode(await r.tree.diff())).toContain("old mode 100644");

  await restore(r.tree, { path: "tool.sh", hunk: hunk! });
  expect(r.read("tool.sh").toString()).toBe("one\ntwo\nthree\n");
  expect(statSync(join(r.dir, "tool.sh")).mode & 0o777).toBe(0o755);
});

test("names and bytes that are not text", async () => {
  const r = await repo();
  r.write('q"uote.txt', "one\ntwo\nthree\n");
  r.write("t\tab.txt", "one\ntwo\nthree\n");
  r.write("ünï.txt", "one\ntwo\nthree\n");
  r.write("latin.txt", "one\ntwo\nthree\n");
  await r.start();
  const paths = ['q"uote.txt', "t\tab.txt", "ünï.txt", "latin.txt"];
  for (const path of paths) r.write(path, "one\nTWO\nthree\n");
  // A byte that is no character, in the line that is there now. The window reads it as a replacement character.
  const latin = (text: string, at: number, byte: number) => Uint8Array.from([...new TextEncoder().encode(text.slice(0, at)), byte, ...new TextEncoder().encode(text.slice(at))]);
  r.write("latin.txt", latin("one\nTWO\nthree\n", 6, 0xd6));
  expect(new TextDecoder().decode(await r.tree.diff())).toContain("TW\uFFFD");
  for (const path of paths) {
    const [hunk] = await r.hunks(path);
    await restore(r.tree, { path, hunk: hunk! });
    expect([...r.read(path)]).toEqual([...new TextEncoder().encode("one\ntwo\nthree\n")]);
  }
});

test("a binary file has no hunks to put back", async () => {
  const r = await repo();
  r.write("pic.bin", new Uint8Array([0, 1, 2, 3, 0, 255, 7]));
  await r.start();
  r.write("pic.bin", new Uint8Array([0, 1, 2, 9, 0, 255, 7]));
  expect(await r.hunks("pic.bin")).toEqual([]);
  await expect(restore(r.tree, { path: "pic.bin", hunk: { header: "@@ -1,7 +1,7 @@", hash: "x" } })).rejects.toThrow("isn't in the file any more");
  expect([...r.read("pic.bin")]).toEqual([0, 1, 2, 9, 0, 255, 7]);
});

test("only files of the workspace", async () => {
  const r = await repo();
  r.write("a.txt", "one\n");
  await r.start();
  r.write("a.txt", "two\n");
  const [hunk] = await r.hunks("a.txt");
  expect(["../a.txt", "/etc/passwd", ".git/config", "a/.git/x", "", "a\0b", "..", undefined].map(inside)).toEqual([false, false, false, false, false, false, false, false]);
  expect(["a.txt", "src/a b/c.txt", ".github/x", "a..b", "..."].map(inside)).toEqual([true, true, true, true, true]);
  await expect(restore(r.tree, { path: "../a.txt", hunk: hunk! })).rejects.toThrow("only files in the workspace");
  expect(r.read("a.txt").toString()).toBe("two\n");
});

// ── Without a repository ─────────────────────────────────────────────────

const DIFF = `diff --git a/a.txt b/a.txt
index 1111111..2222222 100644
--- a/a.txt
+++ b/a.txt
@@ -1,3 +1,3 @@
 one
-two
+TWO
 three
@@ -9,2 +9,3 @@ a function
 nine
+ten
 ten
\\ No newline at end of file
`;

test("a patch is made of one hunk alone, as git wrote it", () => {
  const diff = new TextEncoder().encode(DIFF);
  const text = (patch: Uint8Array | undefined) => patch && new TextDecoder().decode(patch);
  const at = (ref: HunkRef) => hunkPatch(diff, "a.txt", ref);
  const [first, second] = parseDiff(DIFF).flatMap((f) => f.hunks.map(hunkRef));
  expect(text(hunkPatch(diff, "b.txt", first!))).toBeUndefined();
  expect(text(at(first!))).toBe(`diff --git a/a.txt b/a.txt
--- a/a.txt
+++ b/a.txt
@@ -1,3 +1,3 @@
 one
-two
+TWO
 three
`);
  // The note about the missing newline goes with its hunk, or the patch would not apply.
  expect(text(at(second!))).toBe(`diff --git a/a.txt b/a.txt
--- a/a.txt
+++ b/a.txt
@@ -9,2 +9,3 @@ a function
 nine
+ten
 ten
\\ No newline at end of file
`);
  expect(text(at({ header: "@@ -1,3 +1,3 @@", hash: "nope" }))).toBeUndefined();
  // Whatever a hunk was called, it isn't that if its lines say something else.
  expect(text(at({ ...first!, hash: second!.hash }))).toBe(text(at(second!)));
});

test("two hunks that say the same: the one where it was seen", () => {
  const same = (at: number) => `@@ -${at},3 +${at},3 @@\n x\n-y\n+Y\n z\n`;
  const diff = new TextEncoder().encode(`diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n${same(1)}@@ -20,3 +20,3 @@\n${same(20).split("\n").slice(1).join("\n")}`);
  const [first, second] = parseDiff(new TextDecoder().decode(diff)).flatMap((f) => f.hunks.map(hunkRef));
  expect(first!.hash).toBe(second!.hash);
  const head = (patch: Uint8Array | undefined) => new TextDecoder().decode(patch).split("\n")[3];
  expect(head(hunkPatch(diff, "a.txt", first!))).toBe("@@ -1,3 +1,3 @@");
  expect(head(hunkPatch(diff, "a.txt", second!))).toBe("@@ -20,3 +20,3 @@");
  // Seen at a place that is no longer there: the first that says the same.
  expect(head(hunkPatch(diff, "a.txt", { ...second!, header: "@@ -30,3 +30,3 @@" }))).toBe("@@ -1,3 +1,3 @@");
});

test("a hunk is named by where it is and what it says", () => {
  const hunk = { header: "fn main()", lines: [{ kind: "context" as const, text: "a", old: 4, new: 4 }, { kind: "del" as const, text: "b", old: 5 }, { kind: "add" as const, text: "c", new: 5 }, { kind: "add" as const, text: "d", new: 6 }] };
  expect(hunkRef(hunk)).toEqual({ header: "@@ -4,2 +4,3 @@ fn main()", hash: hunkRef(hunk).hash });
  // Context is part of what it says, and so is the order of the lines.
  expect(hunkRef(hunk).hash).not.toBe(hunkRef({ ...hunk, lines: [hunk.lines[0]!, hunk.lines[2]!, hunk.lines[1]!, hunk.lines[3]!] }).hash);
  expect(hunkRef(hunk).hash).not.toBe(hunkRef({ ...hunk, lines: [hunk.lines[0]!, { ...hunk.lines[1]!, kind: "add" }, hunk.lines[2]!, hunk.lines[3]!] }).hash);
  expect(hunkRef(hunk).hash).not.toBe(hunkRef({ ...hunk, lines: [hunk.lines[0]!, hunk.lines[1]!, hunk.lines[2]!, hunk.lines[3]!].map((l) => ({ ...l, text: l.text.toUpperCase() })) }).hash);
});

test("the diff is made plain before the window or the CLI gets it, and a hunk is still the same hunk", async () => {
  const { createApi } = await import("../../src/server/api.ts");
  const r = await repo();
  r.write("a.txt", lines(10));
  await r.start();
  r.write("a.txt", swap(lines(10), "line 2\n", "LINE 2\x1b[31m\r\n"));
  let answer: unknown = { text: new TextDecoder().decode(await r.tree.diff()), truncated: false };
  const api = createApi({ workspaces: { link: () => ({ call: async () => answer }) } } as unknown as Parameters<typeof createApi>[0]);
  const { text, truncated } = await api["repo.diff"]({ id: "w" });
  expect([text.includes("\x1b"), text.includes("\r"), truncated]).toEqual([false, false, false]);
  // What isn't text is no diff at all.
  answer = { text: 123, truncated: "no" };
  expect(await api["repo.diff"]({ id: "w" })).toEqual({ text: "", truncated: false });
  // The window names the hunk from what it was shown, and the workspace finds that name in what it has.
  const [hunk] = parseDiff(text).flatMap((f) => f.hunks.map(hunkRef));
  await restore(r.tree, { path: "a.txt", hunk: hunk! });
  expect(r.read("a.txt").toString()).toBe(lines(10));
});
