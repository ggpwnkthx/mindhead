/**
 * What has been typed into the agent for the controller, by the id it gave it.
 *
 * The controller can stop waiting for an answer, or lose the link, while a text
 * is still on its way into the terminal or is there already. All it can do is to
 * ask again. With the same id that types nothing twice: a try that is still under
 * way is waited for, and what went in once is only confirmed.
 *
 * It is written down in the workspace's home, so it holds over a restart too.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** This many are remembered, the newest. The controller asks again within moments, or as soon as the workspace is back. */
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
      this.typed = new Map((typed as unknown[]).filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "number").slice(-KEEP));
      this.task = typeof task === "string" ? task : "";
    } catch { /* There is none yet, or the workspace made something else of it. */ }
  }

  /**
   * Has `type` type it, unless it was typed already: then it says how long ago,
   * in milliseconds. `type` calls what it is given right before it presses Enter.
   */
  async once<T>(id: unknown, type: (sending: () => void) => Promise<T>): Promise<T | { ago: number }> {
    // A controller from before gives none.
    if (typeof id !== "string" || !id) return type(() => {});
    for (let other; (other = this.underWay.get(id)); ) await other.catch(() => {});
    const at = this.typed.get(id);
    if (at !== undefined) return { ago: Math.max(0, Date.now() - at) };
    const job = type(() => {
      this.typed.set(id, Date.now());
      for (const old of this.typed.keys()) if (this.typed.size > KEEP) this.typed.delete(old);
      this.save();
    }).finally(() => this.underWay.delete(id));
    this.underWay.set(id, job);
    return job;
  }

  /** The task of the agent in this terminal is being typed. */
  told(terminal: string): void {
    this.task = terminal;
    this.save();
  }

  private save(): void {
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      const next = `${this.file}.new`;
      writeFileSync(next, JSON.stringify({ typed: [...this.typed], task: this.task }), { mode: 0o600 });
      renameSync(next, this.file);
    } catch { /* The home is full, say. It is still known until the next restart. */ }
  }
}
