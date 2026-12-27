/**
 * Says things to agents.
 *
 * A harness has no way to be told something but its prompt, and it only
 * listens properly between two turns. So a message waits here until its
 * agent is idle and nobody is in the middle of typing in its terminal, and
 * then goes in as one text, as if pasted. It costs the agent nothing to
 * wait, and nothing is lost when Mindhead or the workspace is restarted.
 */

import type { Controller } from "./controller.ts";
import { newId } from "./names.ts";
import { Unanswered } from "../shared/protocol.ts";

/** After a delivery the harness needs a moment before it shows that it works. */
const PAUSE_MS = 5000;

export class Messenger {
  private readonly busy = new Set<string>();
  private readonly resting = new Map<string, number>();
  private timer?: Timer;
  private off?: () => void;

  constructor(private readonly app: Controller) {}

  start(): void {
    this.timer = setInterval(() => this.flush(), 2000);
    this.off = this.app.on("state", () => this.flush());
  }

  stop(): void {
    clearInterval(this.timer);
    this.off?.();
  }

  tell(to: string, text: string): void {
    const w = this.app.store.workspaces.get(to);
    // Nothing is sent to one that is put away; what it missed is not waiting for it.
    if (!w || w.archivedAt) return;
    this.app.store.messages.put({ id: newId(), to, text, at: Date.now() });
    this.app.changed();
  }

  /** For how long nothing was said to it, and nothing waits to be. */
  quiet(to: string): number {
    return this.app.store.messages.all().some((m) => m.to === to) ? 0 : Date.now() - (this.resting.get(to) ?? 0);
  }

  /** How many wait, by workspace. */
  waiting(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const m of this.app.store.messages.all()) out[m.to] = (out[m.to] ?? 0) + 1;
    return out;
  }

  private flush(): void {
    for (const to of new Set(this.app.store.messages.all().map((m) => m.to))) void this.deliver(to);
  }

  private async deliver(to: string): Promise<void> {
    if (this.busy.has(to) || Date.now() < (this.resting.get(to) ?? 0)) return;
    const w = this.app.store.workspaces.get(to);
    if (!w) return this.app.store.messages.deleteWhere((m) => m.to === to);
    if (!this.app.workspaces.listens(to) || this.app.orchestrators.isPaused(w)) return;
    const waiting = this.app.store.messages.all().filter((m) => m.to === to);
    // What got no answer may have gone in. It is tried again as it was, without what came since, so that the workspace knows it.
    const tried = waiting.find((m) => m.sending)?.sending;
    const batch = tried ? waiting.filter((m) => m.sending === tried) : waiting;
    // The person's own queue has a say in when: see queue.ts.
    if (!this.app.queue.take(to, Math.min(...batch.map((m) => m.at)))) return;
    this.busy.add(to);
    let told: number | undefined;
    let unnoted = false;
    const sending = tried ?? newId();
    const { messages, queued } = this.app.store;
    const again = () => { for (const m of batch) if (unnoted || messages.get(m.id)) messages.put({ ...m, sending: undefined }); };
    try {
      const text = this.app.orchestrators.envelope(w, batch.map((m) => m.text));
      for (const m of batch) messages.put({ ...m, sending });
      // In the queue it is the same delivery as here, whoever sends it.
      const aside = () => {
        this.app.queue.keep(to, text, "mindhead", sending, true, true, sending);
        for (const m of batch) messages.delete(m.id);
      };
      const { taken, at, half } = await this.app.workspaces.tell(to, text, sending, () => {
        // Without an answer nobody can tell whether it went in, so that is for a person to look at, in the queue. Not before this try is over: until then it is nobody's to send, change or remove.
        unnoted = true;
        this.app.queue.reserve(sending, true);
        aside();
      });
      // Half typed, and nobody can tell whether it still stands there: that is for a person, too.
      if (half) return aside();
      if (unnoted) queued.delete(sending);
      if (!taken) return again();
      told = at;
      this.app.search.keep(to, { by: "mindhead" }, text);
      for (const m of batch) messages.delete(m.id);
      this.resting.set(to, Date.now() + PAUSE_MS);
      this.app.changed();
    } catch (err) {
      // It went away in the meantime. The messages are still here, or in the queue if they may have gone in.
      if (unnoted && !(err instanceof Unanswered)) { queued.delete(sending); again(); }
    } finally {
      this.app.queue.reserve(sending, false);
      this.busy.delete(to);
      this.app.queue.release(to, told);
    }
  }
}

/** Somebody else's words, marked as such on every line, so that they can't pass for Mindhead's or a person's. */
export function quote(text: string, max = 6000): string {
  const clean = text.replaceAll("\r\n", "\n").replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g, "").trim();
  const cut = clean.length > max ? `${clean.slice(0, max)}\n(${clean.length - max} more characters)` : clean;
  return cut.split("\n").map((line) => `> ${line}`).join("\n");
}
