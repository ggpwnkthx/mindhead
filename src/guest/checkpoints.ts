/**
 * Checkpoints: the state of a workspace's code at a moment.
 *
 * Each is a commit under refs/mindhead/checkpoints/<n>, written with a
 * temporary index: the branch, the index and the files stay as they are,
 * so the agent notices nothing. Untracked files are in it, ignored ones
 * are not, as with git itself.
 *
 * They live in the workspace's code volume and go when it does. They are
 * not collected into the mirror, which would cost every collection a fetch
 * of refs that nothing else reads.
 */

import { existsSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Checkpoint, Commit } from "../shared/types.ts";
import { DIFF, git, type GitOptions, MAX_DIFF, withEverything, WORKSPACE } from "./repo.ts";

const REFS = "refs/mindhead/checkpoints";
/** This many of the automatic ones are kept, the newest. The oldest go first; hand-made ones always stay. */
const KEEP = 40;
const MINDHEAD = { GIT_AUTHOR_NAME: "Mindhead", GIT_AUTHOR_EMAIL: "mindhead@localhost", GIT_COMMITTER_NAME: "Mindhead", GIT_COMMITTER_EMAIL: "mindhead@localhost" };
const WHY = { before: "before turn", after: "after turn", hand: "by hand" } as const;

export interface TakeOptions {
  why: Checkpoint["why"];
  /** The first line of it goes in with the checkpoint. */
  prompt?: string;
  label?: string;
  /** Take it even if nothing changed since the last one. Somebody asking for one means it. */
  always?: boolean;
}

export interface Plan {
  checkpoint: Checkpoint;
  /** What the branch has that the checkpoint's head doesn't. */
  commits: Commit[];
  /** Whether the branch could go back to where it was then, and why not. */
  move: { ok: boolean; why?: string };
}

export interface Restored extends Plan {
  /** The checkpoint of how it was just before, so that restoring can be undone. */
  undo: Checkpoint;
  moved: boolean;
  /** Repositories of their own, which a checkpoint can't hold and so were left alone. */
  left: string[];
}

/** A checkpoint as the repository has it, with the tree it holds. */
type Listed = Checkpoint & { tree: string };

export class Checkpoints {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dir = WORKSPACE, private readonly keep = KEEP) {}

  private run(args: string[], opts: GitOptions = {}): Promise<string> {
    return git(args, { ...opts, cwd: this.dir });
  }

  /** One at a time: two takes at once would want the same number. */
  private alone<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job);
    this.queue = next.catch(() => {});
    return next;
  }

  take(opts: TakeOptions): Promise<{ taken: boolean; checkpoint: Checkpoint }> {
    return this.alone(() => this.make(opts));
  }

  private async make(opts: TakeOptions): Promise<{ taken: boolean; checkpoint: Checkpoint }> {
    if (!existsSync(join(this.dir, ".git/HEAD"))) throw new Error("this workspace has no repository yet");
    const known = await this.all();
    const last = known[0];
    const tree = (await withEverything((env) => this.run(["write-tree"], { env }), ["-A"], this.dir)).trim();
    // An automatic one of a moment that is already kept is no news.
    if (last && !opts.always && last.tree === tree) return { taken: false, checkpoint: plain(last) };
    const [head, branch] = await Promise.all([
      this.run(["rev-parse", "HEAD"], { allowFailure: true }).then((out) => out.trim()),
      this.run(["symbolic-ref", "--short", "-q", "HEAD"], { allowFailure: true }).then((out) => out.trim()),
    ]);
    const n = (last?.n ?? 0) + 1;
    const label = opts.label && line(opts.label);
    // Only the first line of a prompt: the rest is the agent's to read, and often long.
    const prompt = opts.prompt && line(opts.prompt.split("\n").find((l) => l.trim()) ?? "");
    // The blank line after the first is what makes the rest a block of its own.
    const message = [
      `Checkpoint ${n}: ${WHY[opts.why]}`,
      "",
      ...[`Mindhead-Why: ${opts.why}`, `Mindhead-Head: ${head}`, `Mindhead-Branch: ${branch}`, label && `Mindhead-Label: ${label}`, prompt && `Mindhead-Prompt: ${prompt}`].filter(Boolean),
    ].join("\n");
    const id = (await this.run(["commit-tree", tree, ...(head ? ["-p", head] : []), "-F", "-"], { stdin: message, env: MINDHEAD })).trim();
    await this.run(["update-ref", `${REFS}/${n}`, id]);
    // What git records is in seconds, and it stamped the commit when it made it. What is told about one is read back from there, so that a checkpoint has one time however often it is asked for.
    const at = Number((await this.run(["for-each-ref", "--format=%(committerdate:unix)", `${REFS}/${n}`])).trim()) * 1000;
    const checkpoint: Listed = { n, id, tree, why: opts.why, at, head, branch, prompt, label };
    await this.thin([checkpoint, ...known]);
    return { taken: true, checkpoint: plain(checkpoint) };
  }

  /** Only so many of the automatic ones are kept. What a person made is never thinned. */
  private async thin(all: Listed[]): Promise<void> {
    const gone = all.filter((c) => c.why !== "hand").sort((a, b) => b.n - a.n).slice(this.keep);
    if (gone.length) await this.run(["update-ref", "--stdin"], { stdin: `${gone.map((c) => `delete ${REFS}/${c.n} ${c.id}`).join("\n")}\n` });
  }

  /** Newest first. */
  async list(): Promise<Checkpoint[]> {
    return (await this.all()).map(plain);
  }

  private async all(): Promise<Listed[]> {
    // The message goes last and has newlines in it, so each record ends with a mark of its own.
    const out = await this.run(["for-each-ref", "--format=%(refname)%00%(objectname)%00%(tree)%00%(committerdate:unix)%00%(contents:subject)%00%(contents:body)%1e", REFS]);
    return out.split("\x1e").map((row) => row.trim()).filter(Boolean).map((row) => {
      const [ref, id, tree, at, _subject, body = ""] = row.split("\0");
      const field = (name: string) => new RegExp(`^Mindhead-${name}: (.*)$`, "m").exec(body)?.[1];
      const why = field("Why");
      return {
        n: Number(ref?.slice(REFS.length + 1)),
        id: id!,
        tree: tree!,
        why: why === "before" || why === "after" ? why : ("hand" as const),
        at: Number(at) * 1000,
        head: field("Head") ?? "",
        branch: field("Branch") ?? "",
        prompt: field("Prompt"),
        label: field("Label"),
      };
    }).filter((c) => Number.isInteger(c.n) && c.n > 0).sort((a, b) => b.n - a.n);
  }

  private async find(n: number): Promise<Listed> {
    const found = (await this.all()).find((c) => c.n === n);
    if (!found) throw new Error(`there is no checkpoint ${n}`);
    return found;
  }

  /** What changed since a checkpoint, or between two of them. */
  async diff(p: { n: number; to?: number }): Promise<{ text: string; truncated: boolean }> {
    const from = await this.find(p.n);
    const text = p.to === undefined
      ? await withEverything((env) => this.run([...DIFF, "-U4", from.id], { env }), ["-N"], this.dir)
      : await this.run([...DIFF, "-U4", from.id, (await this.find(p.to)).id]);
    return { text: text.slice(0, MAX_DIFF), truncated: text.length > MAX_DIFF };
  }

  /** What restoring to a checkpoint would do, without doing it. */
  async plan(n: number): Promise<Plan> {
    const { checkpoint, ...rest } = await this.study(n);
    return { checkpoint: plain(checkpoint), ...rest };
  }

  private async study(n: number): Promise<Plan & { checkpoint: Listed }> {
    const checkpoint = await this.find(n);
    const range = checkpoint.head ? `${checkpoint.head}..HEAD` : "HEAD";
    const commits = (await this.run(["log", "--format=%H%x1f%s%x1f%ct", range], { allowFailure: true })).split("\n").filter(Boolean).map((row) => {
      const [id, subject, at] = row.split("\x1f");
      return { id: id!, subject: subject ?? "", at: Number(at) * 1000 };
    });
    let move: Plan["move"] = { ok: true };
    if (commits.length) {
      const branch = (await this.run(["symbolic-ref", "--short", "-q", "HEAD"], { allowFailure: true })).trim();
      // It only can go back if the checkpoint's head is still on the branch.
      const behind = (await this.run(["merge-base", checkpoint.head, "HEAD"], { allowFailure: true })).trim() === checkpoint.head;
      const on = (await this.run(["for-each-ref", "--format=%(refname:short)", ...commits.map((c) => `--contains=${c.id}`), "refs/heads", "refs/remotes"]))
        .split("\n").filter((ref) => ref && ref !== branch);
      if (!behind) move = { ok: false, why: "The branch isn't where it was then any more: it was reset, rebased or switched. The files can still be put back." };
      else if (on.length) move = { ok: false, why: `The branch can't go back: ${on.length === 1 ? "a commit made since is" : "commits made since are"} already on ${on.join(", ")}.` };
    }
    return { checkpoint, commits, move };
  }

  /**
   * Put the working tree and the index back to a checkpoint. The branch
   * stays where it is unless asked otherwise, so what it has gained since
   * shows up as changes; with `branch`, it goes back to where it was then.
   */
  restore(p: { n: number; branch?: boolean }): Promise<Restored> {
    return this.alone(async () => {
      const plan = await this.study(p.n);
      if (p.branch && !plan.move.ok) throw new Error(plan.move.why!);
      const { checkpoint } = plan;
      const { checkpoint: undo } = await this.make({ why: "hand", label: `before restoring to ${checkpoint.n}`, always: true });
      const now = (await this.run(["rev-parse", "HEAD"], { allowFailure: true })).trim();
      if (p.branch && now && checkpoint.head) await this.run(["update-ref", "-m", `Mindhead: back to checkpoint ${checkpoint.n}`, "HEAD", checkpoint.head, now]);
      await this.run(["read-tree", checkpoint.tree]);
      // What isn't in the checkpoint's tree and isn't ignored was added since. A repository of its own can't be in a checkpoint, so it stays.
      const left: string[] = [];
      for (const path of (await this.run(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean)) {
        if (path.endsWith("/")) { left.push(path); continue; }
        const full = join(this.dir, path);
        try { unlinkSync(full); } catch { /* gone already */ }
        prune(dirname(full), this.dir);
      }
      await this.run(["checkout-index", "-a", "-f"]);
      return { checkpoint: plain(checkpoint), commits: plan.commits, move: plan.move, undo, moved: !!p.branch && !!now, left };
    });
  }
}

/** What is told about a checkpoint; the tree is how the repository has it. */
function plain({ tree: _tree, ...rest }: Listed): Checkpoint {
  return rest;
}

/** One line, as much of it as is worth keeping. */
function line(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 300);
}

/** Take away the folders a removed file leaves empty, up to the top. */
function prune(dir: string, root: string): void {
  while (dir.startsWith(root) && dir !== root) {
    try { rmdirSync(dir); } catch { return; }
    dir = dirname(dir);
  }
}
