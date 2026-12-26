/**
 * The controller's copy of each project, and how commits travel.
 *
 *   origin ⇄ mirror (here) ⇄ volume on each host ⇢ workspaces (read-only)
 *                   ↖───────── workspace's own commits ────────┘
 *
 * All of it is git's own protocol over `exec -i`: `git push` here talks to a
 * `git-receive-pack` in a container there. Only what is missing is sent, no
 * port is opened, and the credentials for the remote never leave this
 * machine: neither the host nor the workspace ever holds them.
 *
 * Nothing is ever checked out here, and no hook or setting from a
 * workspace's repository applies: a fetch only brings objects, which are
 * checked, into a bare repository with hooks turned off.
 */

import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { ProjectConfig } from "../shared/types.ts";
import { type ExecOptions, run } from "../engine/transport.ts";
import { parseRemote } from "./forges.ts";
import { paths } from "./paths.ts";

const SAFE = [
  "-c", "core.hooksPath=/dev/null",
  "-c", "core.fsmonitor=false",
  "-c", "gc.auto=0",
  "-c", "maintenance.auto=false",
  "-c", "fetch.fsckObjects=true",
  "-c", "transfer.fsckObjects=true",
  // Old repositories have harmless flaws that a strict check would refuse.
  "-c", "fetch.fsck.missingSpaceBeforeDate=ignore",
  "-c", "fetch.fsck.badTimezone=ignore",
  "-c", "fetch.fsck.zeroPaddedFilemode=ignore",
];

/** Between here and a workspace git shows its progress, so that silence means that something hangs. */
const MOVING = { allowExt: true, idleMs: 3 * 60_000 };
const PROGRESS = /^(?:remote: )?(?:Enumerating|Counting|Compressing|Writing|Receiving|Resolving|Unpacking|Total|Delta|To |From |\s*[*+ =-]? ?(?:\[new|[0-9a-f]{7,}\.\.)).*(?:\r?\n|\r|$)/gm;

export interface GitEnv {
  /** Only for the two ends we build ourselves; see `ext`. */
  allowExt?: boolean;
  /** A login, for one command. */
  auth?: Record<string, string>;
  /** Gets what git and the server say on the side. */
  heard?: (text: string) => void;
}

/** Read raw blobs in one git process. The usual transport decodes stdout as text. */
export async function blobs(dir: string, ids: string[]): Promise<string[]> {
  const proc = Bun.spawn(["git", ...SAFE, "-C", dir, "cat-file", "--batch"], {
    stdin: Buffer.from(ids.join("\n") + "\n"), stdout: "pipe", stderr: "pipe",
  });
  const [data, error, code] = await Promise.all([new Response(proc.stdout).arrayBuffer(), new Response(proc.stderr).text(), proc.exited]);
  if (code) throw new Error(error);
  const bytes = Buffer.from(data);
  let offset = 0;
  return ids.map((id) => {
    const end = bytes.indexOf(10, offset);
    const [oid, type, size] = bytes.toString("ascii", offset, end).split(" ");
    if (oid !== id || type !== "blob") throw new Error("fetch the skill repository again");
    offset = end + 1;
    const content = bytes.toString("base64", offset, offset + Number(size));
    offset += Number(size) + 1;
    return content;
  });
}

export async function git(cwd: string, args: string[], opts: ExecOptions & GitEnv = {}): Promise<string> {
  const ext = opts.allowExt ? ["-c", "protocol.ext.allow=always"] : [];
  const env = { GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes" };
  // Git's advice about access rights is about servers. Here, what the other
  // side said is the reason, and the rest leads people astray.
  const clean = (err: unknown): never => {
    if (opts.allowExt && err instanceof Error) err.message = err.message.replace(PROGRESS, "").replace(/^git (\w+) failed \(exit \d+\): /, args[0] === "push" ? "Couldn't send the code: " : "Couldn't fetch the code: ").replace(/\s*fatal: Could not read from remote repository\.[\s\S]*$/, "");
    throw err;
  };
  const argv = ["env", ...Object.entries(env).map(([k, v]) => `${k}=${v}`), "git", ...SAFE, ...ext, "-C", cwd, ...args];
  const { stdout, stderr } = await run(argv, { timeoutMs: 30 * 60_000, ...opts, env: opts.auth }, `git ${args[0]}`).catch(clean);
  opts.heard?.(stderr);
  return stdout;
}

/** The server wants a login, or another one. */
const REFUSED = /Authentication failed|could not read (?:Username|Password)|Permission denied|terminal prompts disabled|Repository not found|not found|HTTP 40[134]|returned error: 40[134]|access denied|Could not read from remote repository|You are not allowed/i;

/** A remote for git that is a program we start: its stdin and stdout are the other git. */
export function ext(argv: string[]): string {
  return `ext::${argv.map((word) => word.replaceAll("%", "%%").replaceAll(" ", "% ")).join(" ")}`;
}

export function isLocal(source: string): boolean {
  return source.startsWith("/");
}

/** Is this a git URL or an absolute path, and nothing git would take for an option or a program to run? */
export function isSource(source: unknown): source is string {
  return typeof source === "string" && (/^\/[^\0\n]*$/.test(source) || /^(https?:\/\/|ssh:\/\/|git:\/\/|[A-Za-z0-9_][A-Za-z0-9_.-]*@[A-Za-z0-9_][A-Za-z0-9_.-]*:)[^\s]+$/.test(source));
}

export function checkSource(source: string): void {
  if (!isSource(source)) throw new Error(`"${source}" is neither a git URL nor an absolute path`);
  if (isLocal(source)) {
    if (!existsSync(source) || !statSync(source).isDirectory()) throw new Error(`${source} is not a folder`);
  }
}

export function checkBranch(name: string): string {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./-]{0,200}$/.test(name) || /\.\.|\/\/|\.lock(\/|$)|\/$|\.$|\/\./.test(name)) throw new Error(`"${name}" is not a valid branch name`);
  return name;
}

export class Mirror {
  readonly dir: string;
  private busy: Promise<unknown> = Promise.resolve();
  /** When the origin was last asked for what is new, and why it couldn't be if it couldn't. */
  asked?: { at: number; stale?: string };

  constructor(readonly project: Pick<ProjectConfig, "id" | "source">, private readonly authFor: (remote: string) => Record<string, string> | undefined = () => undefined) {
    this.dir = join(paths.mirrors(), `${project.id}.git`);
  }

  /** Is there anything here yet? Bringing in all of it may take long. */
  get begun(): boolean {
    return existsSync(join(this.dir, "HEAD"));
  }

  /** One git at a time per mirror; they'd trip over each other's locks. */
  private queue<T>(job: () => Promise<T>): Promise<T> {
    const next = this.busy.then(job, job);
    this.busy = next.catch(() => {});
    return next;
  }

  /**
   * Something with a server: with the login Mindhead has for it, and if the
   * server won't have that, the way git on this machine would do it.
   */
  private async remote(url: string, args: string[], opts: Pick<ExecOptions, "timeoutMs" | "signal"> & Pick<GitEnv, "heard"> = {}): Promise<string> {
    const auth = this.authFor(url);
    try {
      return await git(this.dir, args, { ...opts, auth });
    } catch (err) {
      if (!(err instanceof Error) || !REFUSED.test(err.message)) throw err;
      if (auth) {
        const own = await git(this.dir, args, opts).then((out) => ({ out }), () => undefined);
        if (own) return own.out;
      }
      const host = parseRemote(url)?.host;
      if (host) err.message += auth ? `\nThe login for ${host} under Logins may not reach this repository, and neither does git's own login on this machine.` : `\nSign in to ${host} under Logins, or with: mindhead login ${host}`;
      throw err;
    }
  }

  /** Bring in what's new at the origin. A failure only matters when there is nothing yet. */
  update(opts: Pick<ExecOptions, "timeoutMs" | "signal"> = {}): Promise<{ stale?: string }> {
    return this.queue(async () => {
      const fresh = !this.begun;
      if (fresh) {
        mkdirSync(this.dir, { recursive: true });
        await git(this.dir, ["init", "-q", "--bare", "."]);
        await git(this.dir, ["remote", "add", "origin", this.project.source]);
      }
      try {
        await this.remote(this.project.source, ["fetch", "-q", "--prune", "--no-auto-gc", "origin", "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"], opts);
        this.asked = { at: Date.now() };
        return {};
      } catch (err) {
        const stale = err instanceof Error ? err.message : String(err);
        this.asked = { at: Date.now(), stale };
        if (fresh) throw err;
        return { stale };
      }
    });
  }

  async defaultBranch(): Promise<string> {
    const out = await this.remote(this.project.source, ["ls-remote", "--symref", "origin", "HEAD"]).catch(() => "");
    const found = /^ref: refs\/heads\/(\S+)\s+HEAD/m.exec(out)?.[1];
    if (found) return found;
    const branches = await this.branches();
    return ["main", "master"].find((b) => branches.includes(b)) ?? branches[0] ?? "main";
  }

  async branches(): Promise<string[]> {
    const out = await git(this.dir, ["for-each-ref", "--sort=-committerdate", "--format=%(refname:short)", "refs/heads"]);
    return out.split("\n").filter(Boolean);
  }

  async resolve(ref: string): Promise<string> {
    const out = (await git(this.dir, ["rev-parse", "--verify", "-q", "--end-of-options", `${ref}^{commit}`], { allowFailure: true })).trim();
    if (!out) throw new Error(`there is no branch or commit "${ref}"`);
    return out;
  }

  /**
   * Send what a host doesn't have yet into its volume. `receive` starts
   * git-receive-pack there. Every workspace of the project can read that
   * volume, so another workspace's commits only go along when they are
   * asked for (`also`), as the starting point of a new one. Called off, it
   * lets the next git have its turn; what a host got by then is whole.
   */
  pushTo(receive: string[], also: string[] = [], signal?: AbortSignal): Promise<void> {
    return this.queue(async () => {
      signal?.throwIfAborted();
      await git(this.dir, ["push", "--progress", "--force", ext(receive), "refs/heads/*:refs/heads/*", "refs/tags/*:refs/tags/*", ...also.map((ref) => `${ref}:${ref}`)], { ...MOVING, signal });
    });
  }

  /** Bring a workspace's commits here, under a name of their own. `upload` starts git-upload-pack there. */
  fetchFrom(workspaceId: string, upload: string[], refs: { from: string; to: string }[]): Promise<void> {
    return this.queue(async () => {
      const specs = refs.map((r) => `+${r.from}:refs/mindhead/${workspaceId}/${r.to}`);
      await git(this.dir, ["fetch", "--progress", "--no-tags", "--no-auto-gc", "--no-write-fetch-head", ext(upload), ...specs], MOVING);
    });
  }

  /** Put commits from here into a workspace. */
  sendTo(receive: string[], from: string, to: string): Promise<void> {
    return this.queue(async () => {
      await git(this.dir, ["push", "--progress", "--force", ext(receive), `${from}:${to}`], MOVING);
    });
  }

  /** Pushes a branch. Most servers answer with the page to open a merge request on. */
  publish(ref: string, branch: string, opts: { force?: boolean } = {}): Promise<{ page?: string }> {
    return this.queue(async () => {
      const url = await this.publishUrl();
      let said = "";
      await this.remote(url, ["push", ...(opts.force ? ["--force"] : []), "--", url, `${ref}:refs/heads/${checkBranch(branch)}`], { heard: (text) => { said = text; } });
      return { page: /^remote:.*?(https?:\/\/\S+)/m.exec(said)?.[1] };
    });
  }

  /** For a project that is a folder here, its own origin if it has one; otherwise the folder. */
  async publishUrl(): Promise<string> {
    if (!isLocal(this.project.source)) return this.project.source;
    const own = (await run(["git", "-C", this.project.source, "config", "--get", "remote.origin.url"], { allowFailure: true })).stdout.trim();
    return own || this.project.source;
  }

  /** How many commits `ref` has that `base` doesn't, nor the branch `known`. */
  async count(base: string, ref: string, known?: string): Promise<number> {
    return Number((await git(this.dir, ["rev-list", "--count", `${base}..${ref}`, ...(known ? [`^refs/heads/${known}`] : [])], { allowFailure: true })).trim()) || 0;
  }

  async log(base: string, ref: string, known?: string): Promise<string> {
    return git(this.dir, ["log", "--reverse", "--no-merges", "--format=%s%n%n%b%x1e", `${base}..${ref}`, ...(known ? [`^refs/heads/${known}`] : [])], { allowFailure: true });
  }

  /** Which branches at the origin have any of these commits, as far as this copy knows. */
  async branchesWith(commits: string[]): Promise<string[]> {
    if (!commits.length) return [];
    const out = await git(this.dir, ["for-each-ref", "--format=%(refname:short)", ...commits.map((c) => `--contains=${c}`), "refs/heads"], { allowFailure: true });
    return out.split("\n").filter(Boolean);
  }

  async isAncestor(commit: string, of: string): Promise<boolean> {
    const argv = ["git", ...SAFE, "-C", this.dir, "merge-base", "--is-ancestor", commit, of];
    return (await run(argv, { allowFailure: true })).code === 0;
  }

  /** Give a branch in a repository on this machine what a workspace made. */
  async pullInto(folder: string, ref: string, branch: string): Promise<void> {
    await run(["git", "-C", folder, "-c", "core.hooksPath=/dev/null", "fetch", "-q", "--no-tags", this.dir, `${ref}:refs/heads/${checkBranch(branch)}`], { timeoutMs: 10 * 60_000 }, "git fetch");
  }

  async forget(workspaceId: string): Promise<void> {
    const out = await git(this.dir, ["for-each-ref", "--format=delete %(refname)", `refs/mindhead/${workspaceId}/`]);
    if (out.trim()) await git(this.dir, ["update-ref", "--stdin"], { stdin: out });
  }
}

/** Who commits in the workspaces: you, by git's own settings on this machine, or else by the login for the repository's host. */
export async function identity(project: Pick<ProjectConfig, "source">, otherwise: { name?: string; email?: string } = {}): Promise<{ name?: string; email?: string }> {
  const cwd = isLocal(project.source) ? ["-C", project.source] : [];
  const read = async (key: string) => (await run(["git", ...cwd, "config", "--get", key], { allowFailure: true })).stdout.trim() || undefined;
  return { name: (await read("user.name")) ?? otherwise.name, email: (await read("user.email")) ?? otherwise.email };
}
