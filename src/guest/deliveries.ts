/**
 * What has been typed into the agent for the controller, by the id it gave it.
 *
 * The controller can stop waiting for an answer, or lose the link, while a text
 * is still on its way into the terminal or is there already. All it can do is to
 * ask again. With the same id that types nothing twice: a try that is still under
 * way is waited for, and what went in once is only confirmed.
 *
 * It is written down in the workspace's home, so it holds over a restart too. If
 * that can't be done, because the home is full for one, the controller is told
 * before Enter is pressed: then it doesn't ask again without a person.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** This many are remembered, the newest, and besides them all that the controller still asks about. */
const KEEP = 500;

export class Deliveries {
  /** When each was typed, oldest first. */
  private typed = new Map<string, number>();
  private readonly underWay = new Map<string, Promise<unknown>>();
  private file?: string;
  /** The last start of the agent whose task was typed, by its terminal. */
  task = "";

  /** Goes on with what is written down there, and writes there from now on. */
  open(file: string): void {
    this.file = file;
    try {
      const { typed, task } = JSON.parse(readFileSync(file, "utf8"));
      this.typed = new Map((typed as unknown[]).filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "number"));
      this.task = typeof task === "string" ? task : "";
    } catch { /* There is none yet, or the workspace made something else of it. */ }
  }

  /**
   * Has `type` type it, unless it was typed already: then it says how long ago,
   * in milliseconds. `type` calls what it is given right before it presses Enter,
   * and doesn't press it if the answer is no. If the Enter couldn't be written
   * after that, it calls the second: an id stands for an Enter that was. `asks`
   * are the ones that may still be asked about. With `careful` nothing is sent
   * that can't be written down.
   */
  async once<T>(id: unknown, type: (sending: () => boolean, failed: () => void) => Promise<T>, { asks, careful }: { asks?: unknown; careful?: unknown } = {}): Promise<T | { ago: number } | { unnoted: true }> {
    // A controller from before gives none.
    if (typeof id !== "string" || !id) return type(() => true, () => {});
    for (let other; (other = this.underWay.get(id)); ) await other.catch(() => {});
    const at = this.typed.get(id);
    if (at !== undefined) return { ago: Math.max(0, Date.now() - at) };
    if (careful === true && !this.save()) return { unnoted: true };
    let unnoted = false;
    // Making room for this one forgets others. If it comes to nothing, they are still known. Between the two nothing is waited for, so no other one can have come in.
    let kept = this.typed;
    const job = type(() => {
      kept = new Map(this.typed);
      this.typed.set(id, Date.now());
      this.forget(new Set(Array.isArray(asks) ? asks : []));
      unnoted = !this.save() && careful === true;
      if (unnoted) this.typed = kept;
      return !unnoted;
    }, () => {
      this.typed = kept;
      this.save();
    }).finally(() => this.underWay.delete(id));
    this.underWay.set(id, job);
    const done = await job;
    return unnoted ? { unnoted: true } : done;
  }

  /** The oldest go, but none that is still asked about. */
  private forget(asks: Set<unknown>): void {
    let over = [...this.typed.keys()].filter((id) => !asks.has(id)).length - KEEP;
    for (const id of this.typed.keys()) if (over > 0 && !asks.has(id)) { this.typed.delete(id); over--; }
  }

  /** The task of the agent in this terminal is being typed, or there is nothing in it to type. */
  told(terminal: string): void {
    this.task = terminal;
    this.save();
  }

  /** False if it couldn't be written down. It is still known until the next restart. */
  private save(): boolean {
    if (!this.file) return true;
    try {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      const next = `${this.file}.new`;
      writeFileSync(next, JSON.stringify({ typed: [...this.typed], task: this.task }), { mode: 0o600 });
      renameSync(next, this.file);
      return true;
    } catch { return false; }
  }
}
