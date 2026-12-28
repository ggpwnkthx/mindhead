/**
 * Git, inside the workspace.
 *
 * Everything that touches the working tree runs here and never on the
 * controller or the host: hooks, filters, fsmonitor and the rest of what a
 * repository can make git execute stays in the container.
 */

import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync, copyFileSync, readFileSync, statSync, utimesSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import type { ChangedFile, RepoStatus, RepoSummary } from "../shared/types.ts";

export const WORKSPACE = "/workspace";
const MIRROR = "/mindhead/repo";
const BASE_REF = "refs/mindhead/base";
export const MAX_DIFF = 4 * 1024 * 1024;

export interface GitOptions {
  /** Let the repository's own hooks run. Only for what a person asked for. */
  hooks?: boolean;
  env?: Record<string, string>;
  allowFailure?: boolean;
  stdin?: string | Uint8Array;
  /** Another repository than the workspace's. Only the tests have one. */
  cwd?: string;
}

export async function git(args: string[], opts: GitOptions = {}): Promise<string> {
  return new TextDecoder().decode(await gitBytes(args, opts));
}

/** What git wrote, as it wrote it: for a patch that is to go back to git unchanged. */
export async function gitBytes(args: string[], opts: GitOptions = {}): Promise<Uint8Array> {
  const proc = start(args, opts);
  const [out, err] = await Promise.all([new Response(proc.stdout).bytes(), new Response(proc.stderr).text()]);
  if ((await proc.exited) !== 0 && !opts.allowFailure) throw new Error(err.trim() || `git ${args[0]} failed`);
  return out;
}

/** A hash of what git wrote, without ever holding all of it. */
async function gitHash(args: string[], opts: GitOptions = {}): Promise<string> {
  const proc = start(args, opts);
  const hash = createHash("sha256");
  const [, err] = await Promise.all([(async () => { for await (const chunk of proc.stdout) hash.update(chunk); })(), new Response(proc.stderr).text()]);
  if ((await proc.exited) !== 0) throw new Error(err.trim() || `git ${args[0]} failed`);
  return hash.digest("hex");
}

function start(args: string[], opts: GitOptions) {
  // Mindhead's own bookkeeping must work whatever the repository is set up to do,
  // most of all when it is saving the work before a workspace goes away.
  const quiet = opts.hooks ? [] : ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false"];
  return Bun.spawn(["git", ...quiet, ...args], {
    cwd: opts.cwd ?? WORKSPACE,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C.UTF-8", ...opts.env },
    stdin: opts.stdin === undefined ? "ignore" : typeof opts.stdin === "string" ? new TextEncoder().encode(opts.stdin) : opts.stdin,
    stdout: "pipe",
    stderr: "pipe",
  });
}

export function isReady(): boolean {
  return ready(WORKSPACE);
}

/** There as long as the repository is only being set up. If that is cut off, it is done again from the start. */
const UNFINISHED = ".git/mindhead-unfinished";
const ready = (dir: string) => existsSync(`${dir}/.git/HEAD`) && !existsSync(`${dir}/${UNFINISHED}`);

/** Set up the repository: objects are borrowed from the read-only mirror, everything else is its own. */
export async function init(p: { branch: string; base: string; origin?: string; name?: string; email?: string }, cwd = WORKSPACE, mirror = MIRROR): Promise<void> {
  if (ready(cwd)) return;
  if (existsSync(`${cwd}/${UNFINISHED}`)) rmSync(`${cwd}/.git`, { recursive: true, force: true });
  mkdirSync(`${cwd}/.git`, { recursive: true });
  writeFileSync(`${cwd}/${UNFINISHED}`, "");
  await git(["init", "-q", "-b", p.branch, "."], { cwd });
  mkdirSync(`${cwd}/.git/objects/info`, { recursive: true });
  writeFileSync(`${cwd}/.git/objects/info/alternates`, `${mirror}/objects\n`);
  // Without a name git refuses to commit, and the agent would have to guess why.
  await git(["config", "user.name", p.name || "Mindhead"], { cwd });
  await git(["config", "user.email", p.email || "mindhead@localhost"], { cwd });
  if (p.origin) await git(["remote", "add", "origin", p.origin], { cwd });
  // The objects are all there already, so this only writes refs.
  await git(["fetch", "-q", "--no-auto-gc", mirror, "+refs/heads/*:refs/remotes/origin/*", "+refs/tags/*:refs/tags/*"], { cwd });
  await git(["update-ref", BASE_REF, p.base], { cwd });
  await git(["reset", "-q", "--hard", p.base], { cwd });
  mkdirSync(`${cwd}/.git/info`, { recursive: true });
  appendFileSync(`${cwd}/.git/info/exclude`, "\n/.vms/\n");
  try { mkdirSync(`${cwd}/.vms`); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  rmSync(`${cwd}/${UNFINISHED}`);
}

/** The origin moved on. What the branch changed is measured from where it left that, so this alone changes nothing. */
export async function setBase(p: { base: string }): Promise<void> {
  await git(["update-ref", BASE_REF, p.base]);
}

async function base(cwd?: string): Promise<string> {
  const point = (await git(["merge-base", BASE_REF, "HEAD"], { allowFailure: true, cwd })).trim();
  return point || (await git(["rev-parse", BASE_REF], { cwd })).trim();
}

/** Runs with a copy of the index, so that nothing it does there reaches the real one. */
export async function withIndex<T>(run: (env: Record<string, string>) => Promise<T>, cwd = WORKSPACE): Promise<T> {
  const index = `/tmp/mindhead-index-${randomUUID()}`;
  try {
    const real = `${cwd}/.git/index`;
    if (existsSync(real)) {
      copyFileSync(real, index);
      // With its age: git takes a file written in the same moment as the index for unchanged only after reading it, and tells that moment by the index's own time. A copy that looks newer would hide such a change.
      const { atime, mtime } = statSync(real);
      utimesSync(index, atime, mtime);
    }
    return await run({ GIT_INDEX_FILE: index });
  } finally {
    rmSync(index, { force: true });
    rmSync(`${index}.lock`, { force: true });
  }
}

/** Runs with a copy of the index in which untracked files are known, so that they show up in diffs. */
export function withEverything<T>(run: (env: Record<string, string>) => Promise<T>, add: string[], cwd = WORKSPACE): Promise<T> {
  return withIndex(async (env) => {
    await git(["add", ...add, "."], { env, allowFailure: true, cwd });
    return run(env);
  }, cwd);
}

export const DIFF = ["-c", "core.quotepath=off", "diff", "--no-color", "--no-ext-diff", "--no-textconv", "-M"];

export async function status(cwd?: string): Promise<RepoStatus> {
  const from = await base(cwd);
  const [branch, head, ahead, porcelain] = await Promise.all([
    git(["symbolic-ref", "--short", "-q", "HEAD"], { allowFailure: true, cwd }).then((out) => out.trim()),
    git(["rev-parse", "HEAD"], { cwd }).then((out) => out.trim()),
    git(["rev-list", "--count", `${from}..HEAD`], { cwd }),
    git(["status", "--porcelain", "-z"], { cwd }),
  ]);
  const { files, content } = await withEverything(async (env) => {
    const [names, numbers, content] = await Promise.all([
      git([...DIFF, "--name-status", "-z", from], { env, cwd }),
      git([...DIFF, "--numstat", "-z", from], { env, cwd }),
      // Not `write-tree`: an index with `-N` has nothing of what isn't staged, and one with everything added leaves an object in the repository for each state a file was ever seen in.
      // The full ids are what tells one binary file from another.
      gitHash([...DIFF, "--full-index", "-U0", from], { env, cwd }),
    ]);
    return { files: combine(names, numbers), content };
  }, ["-N"], cwd);
  const rev = createHash("sha256").update(JSON.stringify([head, branch, from, content])).digest("hex").slice(0, 40);
  return { branch, head, base: from, ahead: Number(ahead), dirty: porcelain.length > 0, files, rev };
}

/** What the controller is told of it, every time any of it changes. */
export function summary(s: RepoStatus): RepoSummary {
  return {
    files: s.files.length,
    additions: s.files.reduce((n, f) => n + f.additions, 0),
    deletions: s.files.reduce((n, f) => n + f.deletions, 0),
    dirty: s.dirty,
    ahead: s.ahead,
    branch: s.branch,
    head: s.head,
    base: s.base,
    rev: s.rev,
  };
}

/**
 * Whether HEAD, the branch it is on, the index or the base may have moved, for
 * the price of a few stats: this differs whenever one of their files was
 * written. What is only edited doesn't show here.
 */
export function stamp(cwd = WORKSPACE): string {
  const dir = `${cwd}/.git`;
  let head = "";
  try { head = readFileSync(`${dir}/HEAD`, "utf8").trim(); } catch { /* there is none yet */ }
  const on = /^ref: (refs\/.+)$/.exec(head)?.[1];
  // The last one is all there is to see where refs are kept in tables.
  const files = ["index", ...(on ? [on] : []), "packed-refs", BASE_REF, "reftable/tables.list"];
  return JSON.stringify([head, ...files.map((file) => {
    const st = statSync(`${dir}/${file}`, { bigint: true, throwIfNoEntry: false });
    return st ? `${st.ino} ${st.size} ${st.mtimeNs} ${st.ctimeNs}` : "";
  })]);
}

const STATUS = { A: "added", M: "modified", D: "deleted", R: "renamed", C: "added", T: "modified" } as const;

export function combine(names: string, numbers: string): ChangedFile[] {
  const counts = new Map<string, { additions: number; deletions: number; binary: boolean }>();
  const nums = numbers.split("\0");
  for (let i = 0; i < nums.length; i++) {
    const [add, del, path] = (nums[i] ?? "").split("\t");
    if (add === undefined || del === undefined) continue;
    // For a rename the path is empty here, and old and new name follow.
    const name = path || nums[(i += 2)]!;
    counts.set(name, { additions: Number(add) || 0, deletions: Number(del) || 0, binary: add === "-" });
  }
  const files: ChangedFile[] = [];
  const parts = names.split("\0");
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const code = parts[i]![0] as keyof typeof STATUS;
    let path = parts[i + 1]!;
    let oldPath: string | undefined;
    if (code === "R" || code === "C") {
      oldPath = path;
      path = parts[i + 2]!;
      i++;
    }
    files.push({ path, oldPath, status: STATUS[code] ?? "modified", ...(counts.get(path) ?? { additions: 0, deletions: 0, binary: false }) });
  }
  return files;
}

/** The branch's own commits, newest first. */
export async function log(): Promise<{ id: string; subject: string; at: number }[]> {
  const out = await git(["log", "-n", "100", "--format=%H%x1f%s%x1f%ct%x1e", `${await base()}..HEAD`]);
  return out.split("\x1e").map((row) => row.trim().split("\x1f")).filter((f) => f.length === 3).map(([id, subject, at]) => ({ id: id!, subject: subject!, at: Number(at) * 1000 }));
}

export async function diff(p: { path?: string }, cwd?: string): Promise<{ text: string; truncated: boolean; base: string }> {
  const { bytes: out, base } = await diffBytes({ path: p.path, cwd });
  // An end in the middle of a character would only show up as a garbled one.
  const truncated = out.length > MAX_DIFF;
  let end = truncated ? MAX_DIFF : out.length;
  while (truncated && end > 0 && (out[end]! & 0xc0) === 0x80) end--;
  return { text: new TextDecoder().decode(out.subarray(0, end)), truncated, base };
}

/** Keep the commit used for the diff with the bytes git wrote. */
export async function diffBytes(p: { path?: string; cwd?: string } = {}) {
  const from = await base(p.cwd);
  const bytes = await withEverything(
    (env) => gitBytes([...DIFF, "-U4", from, ...(p.path ? ["--", p.path] : [])], { env, cwd: p.cwd }),
    ["-N"],
    p.cwd,
  );
  return { bytes, base: from };
}

/** Puts a patch into the working tree, or takes it out again. It fails, changing nothing, if it doesn't fit. */
export async function applyPatch(patch: Uint8Array, reverse: boolean, cwd?: string): Promise<void> {
  await git(["apply", "--whitespace=nowarn", ...(reverse ? ["-R"] : []), "-"], { stdin: patch, cwd });
}

export async function commit(p: { message: string }): Promise<{ head: string }> {
  await git(["add", "-A"]);
  await git(["commit", "-q", "-F", "-"], { stdin: p.message, hooks: true });
  return { head: (await git(["rev-parse", "HEAD"])).trim() };
}

/**
 * Everything as a commit, without touching the branch, the index or the
 * files. It is what keeps a removed workspace's work.
 */
export async function snapshot(cwd = WORKSPACE): Promise<{ head: string; commit: string; dirty: boolean }> {
  const head = (await git(["rev-parse", "HEAD"], { cwd })).trim();
  const tree = await withEverything(async (env) => (await git(["write-tree"], { env, cwd })).trim(), ["-A"], cwd);
  const dirty = tree !== (await git(["rev-parse", "HEAD^{tree}"], { cwd })).trim();
  const env = { GIT_AUTHOR_NAME: "Mindhead", GIT_AUTHOR_EMAIL: "mindhead@localhost", GIT_COMMITTER_NAME: "Mindhead", GIT_COMMITTER_EMAIL: "mindhead@localhost" };
  const made = dirty ? (await git(["commit-tree", tree, "-p", head, "-m", "Uncommitted work, saved by Mindhead"], { env, cwd })).trim() : head;
  await git(["update-ref", "refs/mindhead/snapshot", made], { cwd });
  return { head, commit: made, dirty };
}

export async function discard(p: { path: string }): Promise<void> {
  const from = await base();
  const known = await git(["ls-tree", "--name-only", from, "--", p.path]);
  if (known.trim()) await git(["checkout", "-q", from, "--", p.path]);
  else {
    await git(["rm", "-q", "--cached", "--ignore-unmatch", "--", p.path]);
    rmSync(`${WORKSPACE}/${p.path}`, { force: true });
  }
}
