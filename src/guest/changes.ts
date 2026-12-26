/**
 * Watching the workspace's repository, and telling when it is different.
 *
 * A full look runs git a few times, so it only happens when there is a
 * reason: something went on in a terminal, one of git's own files was
 * written, or it has been a while.
 */

import type { RepoStatus, RepoSummary } from "../shared/types.ts";
import { stamp, status, summary, WORKSPACE } from "./repo.ts";

/** Edits that come neither from a terminal nor with a commit are noticed after this long at most. */
const ANYWAY_MS = 30_000;

export class Changes {
  /** What was told last. */
  summary?: RepoSummary;
  private told = "";
  private active = true;
  private seen?: string;
  private lastLook = 0;
  private looks: Promise<unknown> = Promise.resolve();
  private running = 0;

  constructor(private readonly tell: (summary: RepoSummary) => void, private readonly dir = WORKSPACE) {}

  /** Something went on in a terminal: the next tick looks. */
  stir(): void {
    this.active = true;
  }

  /** Every few seconds. Looks only if there is a reason to. */
  async tick(): Promise<void> {
    if (this.running) return;
    if (!this.active && Date.now() - this.lastLook < ANYWAY_MS && stamp(this.dir) === this.seen) return;
    // The repository can be in the middle of anything. The next tick tries again.
    await this.look().catch(() => {});
  }

  /** Looks now, and tells if anything is different. One after the other, so that what is told last is the newest. */
  look(): Promise<RepoStatus> {
    const next = this.looks.then(() => this.now());
    this.looks = next.catch(() => {});
    return next;
  }

  private async now(): Promise<RepoStatus> {
    this.running++;
    this.active = false;
    this.lastLook = Date.now();
    // From before: what moves while git looks is a reason to look again.
    this.seen = stamp(this.dir);
    try {
      const s = await status(this.dir);
      const now = summary(s);
      const text = JSON.stringify(now);
      if (text !== this.told) {
        this.told = text;
        this.summary = now;
        this.tell(now);
      }
      return s;
    } catch (err) {
      this.seen = undefined;
      throw err;
    } finally {
      this.running--;
    }
  }
}
