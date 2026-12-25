/**
 * Checkpoints of a workspace's code, as a person gets at them.
 *
 * The supervisor takes them before and after every turn. Here they are
 * listed, compared and restored, and the agent is told when files were put
 * back, so that it doesn't go on from a picture that is no longer true.
 */

import type { Checkpoint, Commit } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { commits as untrustedCommits } from "./untrusted.ts";

export interface Plan {
  checkpoint: Checkpoint;
  /** What the branch has that the checkpoint's head doesn't. */
  commits: Commit[];
  /** Whether the branch could go back to where it was then, and why not. */
  move: { ok: boolean; why?: string };
}

export interface Restored {
  n: number;
  /** The checkpoint of how it was just before, so that this can be undone. */
  undo: number;
  /** The branch went back to where it was at the checkpoint. */
  moved: boolean;
  /** The agent was told. */
  told: boolean;
}

const WHYS = ["before", "after", "hand"];
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** What comes out of a workspace could be anything; it is only ever shown. */
function checkpoint(raw: any): Checkpoint {
  const n = Number(raw?.n);
  if (!Number.isInteger(n) || n < 1) throw new Error("the workspace didn't name a checkpoint");
  return {
    n,
    why: WHYS.includes(raw.why) ? raw.why : "hand",
    at: Number(raw.at) || 0,
    id: text(raw.id, 64),
    head: text(raw.head, 64),
    branch: text(raw.branch, 200),
    prompt: text(raw.prompt, 300) || undefined,
    label: text(raw.label, 300) || undefined,
  };
}

export class Checkpoints {
  constructor(private readonly app: Controller) {}

  async list(id: string): Promise<Checkpoint[]> {
    const raw = await this.app.workspaces.link(id).call<unknown[]>("checkpoint.list", {}, 60_000);
    // One that makes no sense is left out rather than shown wrong.
    return (Array.isArray(raw) ? raw : []).flatMap((one) => { try { return [checkpoint(one)]; } catch { return []; } });
  }

  /** One right now, because somebody asked. */
  async take(id: string, label?: string): Promise<Checkpoint> {
    const raw = await this.app.workspaces.link(id).call<{ checkpoint: unknown }>("checkpoint.take", { why: "hand", label, always: true }, 5 * 60_000);
    return checkpoint(raw?.checkpoint);
  }

  /** Before a turn whose prompt goes in with the command, where the supervisor can't see it coming. */
  async before(id: string, prompt: string): Promise<void> {
    await this.app.workspaces.link(id).call("checkpoint.take", { why: "before", prompt }, 60_000);
  }

  /** What changed since a checkpoint, or between two of them. */
  diff(id: string, n: number, to?: number): Promise<{ text: string; truncated: boolean }> {
    return this.app.workspaces.link(id).call("checkpoint.diff", { n, to }, 5 * 60_000);
  }

  /** What restoring would do, without doing it. `askOrigin`: find out first what the origin has now. */
  async plan(id: string, n: number, askOrigin = false): Promise<Plan> {
    const raw = await this.app.workspaces.link(id).call<any>("checkpoint.plan", { n }, 60_000);
    const plan: Plan = {
      checkpoint: checkpoint(raw?.checkpoint),
      commits: untrustedCommits(raw?.commits),
      move: raw?.move?.ok === false ? { ok: false, why: text(raw.move.why, 400) } : { ok: true },
    };
    if (!plan.move.ok || !plan.commits.length) return plan;
    // The workspace only knows what it fetched itself. The mirror knows what was pushed from here, and what the origin has.
    const config = this.app.workspaces.config(id);
    const mirror = this.app.mirror(this.app.project(config.projectId));
    // A restore isn't held up for long by an origin that doesn't answer.
    if (askOrigin) await Promise.race([mirror.update(), Bun.sleep(15_000)]).catch(() => {});
    const on = await mirror.branchesWith(plan.commits.map((c) => c.id).filter((id) => /^[0-9a-f]{40,64}$/.test(id))).catch(() => []);
    if (on.length) plan.move = { ok: false, why: `The branch can't go back: ${plan.commits.length === 1 ? "a commit made since is" : "commits made since are"} already on ${on.join(", ")} at the origin.` };
    return plan;
  }

  /**
   * Put the files and what git has staged back to a checkpoint. A
   * checkpoint of now is taken first, so that this can be undone. The
   * branch keeps what it has gained since, which then shows as changes,
   * unless `branch` says to move it back as well.
   */
  async restore(id: string, p: { n: number; branch?: boolean; tell?: boolean; anyway?: boolean }): Promise<Restored> {
    const { agent } = this.app.workspaces.get(id);
    if ((agent.state === "working" || agent.state === "waiting") && !p.anyway) throw new Error("the agent is in the middle of a turn, and its files would change under it. Say that it's fine to go ahead.");
    const n = Number(p.n);
    const plan = await this.plan(id, n, true);
    if (p.branch && !plan.move.ok) throw new Error(plan.move.why ?? "The branch can't go back");
    const raw = await this.app.workspaces.link(id).call<any>("checkpoint.restore", { n, branch: p.branch === true }, 5 * 60_000);
    const undo = Number(raw?.undo?.n);
    const moved = raw?.moved === true;
    const told = p.tell !== false;
    if (told) this.app.messenger.tell(id, said(plan, moved, undo));
    this.app.changed();
    return { n, undo: Number.isInteger(undo) ? undo : 0, moved, told };
  }
}

/** One line for the agent, as it is told. */
export function said(plan: Plan, moved: boolean, undo: number): string {
  const { checkpoint: c, commits } = plan;
  const since = commits.length ? ` ${commits.length === 1 ? "The commit" : `The ${commits.length} commits`} made since ${commits.length === 1 ? "is" : "are"} ${moved ? `in checkpoint ${undo}, no longer on the branch` : "still on the branch, as changes to commit"}.` : "";
  return `The files were put back to how they were at checkpoint ${c.n} (${clock(c.at)}, ${c.why === "hand" ? "taken by hand" : c.why === "before" ? "before a turn" : "after a turn"}${c.prompt ? `: "${c.prompt}"` : ""}). Read them again before you go on.${since}`;
}
