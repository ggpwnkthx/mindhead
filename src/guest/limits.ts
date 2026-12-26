/**
 * How much of its plan is used, as Claude Code tells its status line.
 *
 * Claude Code runs that command after every answer, but also when the screen
 * changes for another reason, and then with the numbers of its last answer.
 * Those are old news, and may be older than what another agent has told since.
 * So only what came with a new answer counts.
 */

/** What is said about one again when nothing in it changed: that it still holds. */
const AGAIN_MS = 60_000;

/** `limits` is Claude Code's own rate_limits. `age` is how long ago it told, since the clocks here and there may differ. */
export interface Told { limits: unknown; age: number }

export class Limits {
  private answer?: string;
  private last?: { limits: unknown; text: string; at: number };
  private passedAt = 0;

  constructor(private readonly pass: (told: Told) => void) {}

  /** The status line's input. */
  status(data: any): void {
    const limits = data?.rate_limits;
    // Not there before the first answer, nor without a plan.
    if (!limits || typeof limits !== "object") return;
    // Emptied by /clear and /compact, until the next answer.
    const used = data.context_window?.current_usage;
    if (used === null) return;
    const answer = JSON.stringify([data.cost?.total_api_duration_ms, used]);
    if (answer === this.answer) return;
    this.answer = answer;
    const now = Date.now(), text = JSON.stringify(limits);
    const same = text === this.last?.text;
    this.last = { limits, text, at: now };
    if (same && now - this.passedAt < AGAIN_MS) return;
    this.passedAt = now;
    this.pass({ limits, age: 0 });
  }

  /** For a controller that wasn't there when it was told. */
  now(): Told | undefined {
    return this.last && { limits: this.last.limits, age: Date.now() - this.last.at };
  }
}
