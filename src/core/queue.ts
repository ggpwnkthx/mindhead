/**
 * What a person lines up for an agent while it is still working.
 *
 * A harness only listens between two turns, so the next message has to wait
 * until the agent has finished the turn the one before started: it has to have
 * been seen at work, and then idle again for a moment. A quiet terminal isn't
 * enough, because a model that thinks for a while looks quiet too. If the agent
 * stops with a question, waits for the person, isn't signed in or its workspace
 * is stopped, the queue holds and says why. A person can always send one
 * message at once, ahead of all of this. At a prompt in its terminal that takes
 * a word more, since Enter could answer it: see shared/prompt.ts. And while its
 * workspace is still being brought up, or its task is still being typed, that
 * waits here too, first in line (`first`): an agent hears its task before
 * anything else. What waits like that was meant to go in at once, so a pause
 * of the queue doesn't hold it: that is for what was lined up.
 *
 * A turn is waited for as far as it can be seen. One that never shows as work
 * is over when the agent is idle and its state has changed since the message
 * went in, or after `staleMs`. The turns are in memory: after a restart of
 * Mindhead the next message goes as soon as its agent is idle.
 *
 * A message that somebody is editing is held, and the next one goes ahead of
 * it unless both are goals for an orchestrator. Each window renews the hold
 * while the edit is open. Once all of them are done, or have been silent for
 * a few minutes, the hold is over.
 *
 * With Mindhead's own news (messenger.ts) it shares one counter:
 *
 *   - only one thing is typed into an agent at a time;
 *   - whatever has waited longest goes first, so that neither line starves:
 *     Mindhead's news is one text of everything that waits for that agent, the
 *     person's queue is one message per turn;
 *   - anything that goes in starts a turn, which the queue waits out like its own.
 *
 * It is kept in the store, so a restart or a closed laptop loses nothing that
 * is in it. That goes for one that is being typed in, too: it is out only once
 * it is known to have gone in. If that can't be found out, it stays and says so
 * (`maybe`), and only a person sends it again. A text that is said at once and
 * was never lined up is in here only from when it had to wait, or no answer
 * came: until then Mindhead has it in memory alone.
 */

import { isBlank } from "../shared/plain.ts";
import { atPrompt, type Force, promptLine } from "../shared/prompt.ts";
import { Unanswered } from "../shared/protocol.ts";
import type { AppState, SentHow, QueuedMessage, Said, TakenOut, Workspace } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { delivery, deliveryOf, newId } from "./names.ts";

interface Turn {
  /** It has been seen working since the message went in. */
  began: boolean;
  sentAt: number;
}

interface Edit {
  workspaceId: string;
  /** The windows that have it open, and when the hold of each is over, unless it says again that it is edited there. */
  windows: Map<string, number>;
  held: boolean;
  /** It went all the same, and the window has to know how. */
  gone?: "sent" | "removed";
}

export class Queue {
  /** How long an agent has to have been idle again, after working, before the next message goes in. */
  settleMs = 3000;
  /** How long a message that never started a turn is waited for, before the queue stops waiting for it. */
  staleMs = 120_000;
  /** How long a message stays held after a window last said that it is being edited there. */
  editMs = 3 * 60_000;
  /** How many messages are remembered as put back; see `putBack`. */
  private readonly rememberBack = 500;
  private readonly speaking = new Set<string>();
  /** Where something is being said at once, and how much. Nothing else goes in meanwhile. */
  private readonly saying = new Map<string, number>();
  private readonly turns = new Map<string, Turn>();
  /** The messages that are being typed in right now: it is too late to take one of them out. */
  private readonly going = new Set<string>();
  private readonly edits = new Map<string, Edit>();
  private timer?: Timer;
  private off?: () => void;

  constructor(private readonly app: Controller) {}

  start(): void {
    // Mindhead ended while these were sent at once. The first thing is to find out whether they went in; the workspace knows them by their id.
    for (const m of this.app.store.queued.all().filter((m) => m.sending)) {
      this.keep(m.workspaceId, m.text, m.by ?? "person", m.id, m.maybe, true);
      if (!m.by) this.app.orchestrators.heard(m.workspaceId, m.text, m.maybe ? "maybe" : "unsure");
    }
    this.timer = setInterval(() => this.flush(), 2000);
    this.off = this.app.on("state", () => this.flush());
  }

  stop(): void {
    clearInterval(this.timer);
    this.off?.();
  }

  // ── What a person changes ──────────────────────────────────────────────

  add(workspaceId: string, text: string): QueuedMessage {
    this.app.workspaces.config(workspaceId);
    const items = this.items(workspaceId);
    const item = this.app.store.queued.put({ id: newId(), workspaceId, text: said(text), pos: (items.at(-1)?.pos ?? -1) + 1, at: Date.now() });
    this.app.changed();
    return item;
  }

  update(id: string, text: string, workspaceId?: string): QueuedMessage {
    const now = this.waiting(id, workspaceId);
    const next = said(text);
    // With another text it is another message, and that one hasn't been sent.
    const item = this.app.store.queued.put(next === now.text ? now : { ...now, text: next, maybe: undefined, tried: undefined, as: undefined });
    this.app.changed();
    return item;
  }

  /** Somebody edits it in the window `by`, or still does, or has finished there. */
  hold(id: string, on: boolean, by = ""): void {
    const before = this.edits.get(id);
    if (!on) {
      if (!before?.windows.delete(by)) return;
      if (!before.windows.size) this.edits.delete(id);
      else if (before.held) before.held = open(before);
      return this.app.changed();
    }
    const item = this.app.store.queued.get(id);
    if (!item) return;
    const windows = before?.windows ?? new Map<string, number>();
    windows.set(by, Date.now() + this.editMs);
    this.edits.set(id, { workspaceId: item.workspaceId, windows, held: true });
    if (!before?.held) this.app.changed();
    // An edit that nobody came back to in a day is given up.
    for (const [other, edit] of this.edits) if (!open(edit, Date.now() - 24 * 3600_000)) this.edits.delete(other);
  }

  private went(item: QueuedMessage, gone: Edit["gone"]): void {
    const edit = this.edits.get(item.id);
    if (edit) this.edits.set(item.id, { ...edit, workspaceId: item.workspaceId, held: false, gone });
  }

  /** It is in the line again, and held by whoever still has it open. */
  private isBack(item: QueuedMessage): void {
    const edit = this.edits.get(item.id);
    if (edit) this.edits.set(item.id, { workspaceId: item.workspaceId, windows: edit.windows, held: open(edit) });
  }

  /** The next one to go in: the first that nobody edits, and that can't have gone in already. Of a queue that is paused, only what was meant to go in at once. */
  private next(workspaceId: string, items = this.items(workspaceId)): { item?: QueuedMessage; held?: string } {
    const paused = this.paused(workspaceId);
    let goalHeld = false;
    for (const m of items) {
      if (m.maybe || (paused && !m.first)) continue;
      const goal = m.first && !m.by;
      if (goalHeld && goal) continue;
      if (!this.edits.get(m.id)?.held) return { item: m };
      if (goal && this.app.workspaces.config(workspaceId).role) goalHeld = true;
    }
    return goalHeld ? { held: "A goal is being edited." } : {};
  }

  /** Puts a message at a place in the line, counting from 0; the others close up. */
  move(id: string, to: number, workspaceId?: string): void {
    const item = this.item(id, workspaceId);
    const rest = this.items(item.workspaceId).filter((m) => m.id !== item.id);
    if (!Number.isInteger(to) || to < 0 || to > rest.length) throw new Error(`a place in the line is between 1 and ${rest.length + 1}`);
    rest.splice(to, 0, item);
    rest.forEach((m, pos) => this.app.store.queued.put({ ...m, pos }));
    this.app.changed();
  }

  /** Takes one out. Nothing comes back for one that went out already, or is being typed in right now. */
  delete(id: string, workspaceId?: string): TakenOut {
    const item = this.app.store.queued.get(id);
    if (item) this.item(id, workspaceId);
    return item ? this.remove(item.workspaceId, (m) => m.id === id) : { items: [], line: [] };
  }

  clear(workspaceId: string): TakenOut {
    return this.remove(workspaceId, () => true);
  }

  private remove(workspaceId: string, which: (m: QueuedMessage) => boolean): TakenOut {
    const all = this.items(workspaceId);
    const items = all.filter((m) => which(m) && !this.going.has(m.id));
    for (const m of items) {
      this.app.store.queued.delete(m.id);
      this.went(m, "removed");
    }
    this.backAlready((ids) => ids.filter((id) => !items.some((m) => m.id === id)));
    this.app.changed();
    return { items, line: all.map((m) => m.id) };
  }

  /**
   * Puts back what was taken out: behind the nearest message that was ahead of
   * it and still waits, or else ahead of the nearest that was behind it. If all
   * of those are gone, what is there now was lined up later, and comes after.
   *
   * Each only once: a window that didn't hear the answer tries again, and by
   * then the message may have gone out. That answer gets lost when Mindhead ends,
   * for one, so what was put back is remembered in the store.
   *
   * One that was tried without an answer may have gone in, and while it was out
   * its workspace was free to forget that. So it comes back as what may not
   * have arrived, and only a person sends it again.
   */
  putBack(workspaceId: string, { items, line }: TakenOut): void {
    this.app.workspaces.config(workspaceId);
    if (items.some((m) => m.workspaceId !== workspaceId)) throw new Error("that message is in another agent's queue");
    const now = this.items(workspaceId);
    const before = this.backAlready();
    for (const item of [...items].sort((a, b) => line.indexOf(a.id) - line.indexOf(b.id))) {
      if (before.includes(item.id) || this.app.store.queued.get(item.id) || now.some((m) => m.id === item.id)) continue;
      const place = line.indexOf(item.id);
      const ahead = now.findLastIndex((m) => line.slice(0, Math.max(0, place)).includes(m.id));
      const behind = now.findIndex((m) => line.slice(place + 1).includes(m.id));
      // What has to go in first stays first.
      const at = ahead >= 0 ? ahead + 1 : behind >= 0 ? behind : item.first ? 0 : now.findLastIndex((m) => m.first) + 1;
      now.splice(at, 0, { ...item, workspaceId, text: said(item.text), ...(item.tried ? { maybe: true } : {}) });
      this.isBack({ ...item, workspaceId });
    }
    now.forEach((m, pos) => this.app.store.queued.put({ ...m, pos }));
    this.backAlready((ids) => [...ids, ...items.map((m) => m.id).filter((id) => !ids.includes(id))]);
    this.app.changed();
  }

  /** The ids of what was put back and not taken out again since, the latest last. */
  private backAlready(change?: (ids: string[]) => string[]): string[] {
    const id = "queue.back";
    const ids = JSON.parse(this.app.store.settings.get(id)?.value ?? "[]") as string[];
    const next = change?.(ids).slice(-this.rememberBack);
    if (next && next.join() !== ids.join()) this.app.store.settings.put({ id, value: JSON.stringify(next) });
    return next ?? ids;
  }

  pause(workspaceId: string, paused: boolean): void {
    this.app.workspaces.config(workspaceId);
    if (paused) this.app.store.settings.put({ id: `queue:${workspaceId}`, value: "paused" });
    else this.app.store.settings.delete(`queue:${workspaceId}`);
    this.app.changed();
  }

  paused(workspaceId: string): boolean {
    return this.app.store.settings.get(`queue:${workspaceId}`)?.value === "paused" || this.pausedByArchiving(workspaceId);
  }

  private pausedByArchiving(workspaceId: string): boolean {
    return this.app.store.settings.get(`queue:${workspaceId}`)?.value === "archived";
  }

  /**
   * Its workspace was put away. What the person lined up stays, since they
   * wrote it, but nothing goes out until it is back. A queue they had paused
   * themselves stays paused then, too.
   */
  putAway(workspaceId: string): void {
    this.turns.delete(workspaceId);
    if (!this.paused(workspaceId)) this.app.store.settings.put({ id: `queue:${workspaceId}`, value: "archived" });
    this.app.changed();
  }

  /** The other half: what archiving paused goes on. */
  broughtBack(workspaceId: string): void {
    if (this.pausedByArchiving(workspaceId)) this.pause(workspaceId, false);
  }

  /** Sends one message at once, ahead of the queue and whatever the agent is doing. At a prompt in its terminal only with `force`; without, it stays where it was. */
  async send(p: { workspaceId: string; id?: string; text?: string; force?: Force }): Promise<SentHow> {
    const item = p.id ? this.waiting(p.id, p.workspaceId) : undefined;
    if (!item) return this.say(p.workspaceId, said(p.text ?? ""), undefined, p.force);
    const { queued } = this.app.store;
    // It stays in the line until it is known to have gone in, but nobody else can take it.
    this.going.add(item.id);
    queued.put({ ...item, sending: true });
    try {
      const how = await this.say(p.workspaceId, item.text, item.by, p.force, item.id);
      // Kept for later, or because no answer came, it is still in the line, as itself.
      if (waits(how)) this.isBack(item);
      else {
        queued.delete(item.id);
        this.went(item, "sent");
      }
      return how;
    } catch (err) {
      // It may have been moved, or its workspace be gone.
      const now = queued.get(item.id);
      if (now) queued.put({ ...now, sending: undefined, maybe: item.maybe });
      throw err;
    } finally {
      this.going.delete(item.id);
      this.app.changed();
    }
  }

  /** Said now, as the person asked: it interrupts, and starts a turn that the queue waits out. Kept for later, it starts none. */
  async say(workspaceId: string, text: string, by: Said["by"] = "person", force: Force = false, message?: string): Promise<SentHow> {
    const at = Date.now();
    this.saying.set(workspaceId, (this.saying.get(workspaceId) ?? 0) + 1);
    try {
      const how = await this.app.workspaces.say(workspaceId, text, by, force, message);
      // Only what went in starts a turn. Until then, and if it didn't, what was waited for before still is.
      if (!waits(how)) this.beginTurn(workspaceId, at);
      // What an orchestrator says goes into the history with what else that changes; see its send().
      if (by === "person") this.app.orchestrators.heard(workspaceId, text, how);
      return how;
    } finally {
      const left = this.saying.get(workspaceId)! - 1;
      if (left) this.saying.set(workspaceId, left);
      else this.saying.delete(workspaceId);
      this.app.changed();
    }
  }

  /** Something went in that was sent off at `at`. Of two that overlap the later one counts. */
  private beginTurn(workspaceId: string, at: number): void {
    const now = this.turns.get(workspaceId);
    if (!now || now.sentAt <= at) this.turns.set(workspaceId, { began: false, sentAt: at });
  }

  /** Keeps what can't be typed yet, or may not have been, behind what was kept like this before and ahead of what was lined up. With `maybe` only a person sends it again. `tried`: it was asked to be typed, and no answer came. `as`: what its workspace knows it by already. */
  keep(workspaceId: string, text: string, by: Said["by"], id: string = newId(), maybe?: boolean, tried?: boolean, as?: string): void {
    const clean = said(text);
    const was = this.app.store.queued.get(id);
    // Waiting again says nothing about an earlier try.
    const same = was?.text === clean ? was : undefined;
    as ??= same?.as;
    tried ||= same?.tried;
    maybe ??= same?.maybe;
    if (same?.first) {
      // It already has its place among the goals that wait.
      this.app.store.queued.put({ ...same, sending: undefined, tried, maybe, as });
      return this.app.changed();
    }
    const items = this.items(workspaceId).filter((m) => m.id !== id);
    const at = items.findLastIndex((m) => m.first) + 1;
    items.splice(at, 0, { id, workspaceId, text: clean, pos: at, at: same?.at ?? Date.now(), first: true, ...(by === "person" ? {} : { by }), ...(maybe ? { maybe } : {}), ...(tried ? { tried } : {}), ...(as ? { as } : {}) });
    items.forEach((m, pos) => this.app.store.queued.put({ ...m, pos }));
    this.app.changed();
  }

  /** It is about to be typed where that can't be written down. If no answer comes, nobody knows whether it was. With false: the workspace said that it wasn't typed. */
  doubt(id: string, maybe = true): void {
    const item = this.app.store.queued.get(id);
    if (item) this.app.store.queued.put({ ...item, maybe: maybe || undefined, ...(maybe ? {} : { tried: undefined }) });
  }

  /** What the workspace knows this message by, when it is said as `text`. */
  as(id: string, text: string): string {
    const item = this.app.store.queued.get(id);
    return item && item.text === said(text) ? deliveryOf(item) : delivery(id, text);
  }

  /** The first goal still owed, apart from what only a person sends again. */
  owed(workspaceId: string): string | undefined {
    return this.items(workspaceId).find((m) => m.first && !m.maybe && !m.by)?.id;
  }

  /** Somebody else is typing this one in, or has stopped: until then nobody sends, changes or removes it. */
  reserve(id: string, on: boolean): void {
    if (on) this.going.add(id);
    else this.going.delete(id);
  }

  /** Takes everything out that waits for a workspace, for the one that comes in its place. */
  takeOut(workspaceId: string): { items: QueuedMessage[]; paused?: boolean } | undefined {
    // The next supervisor can't tell us what this one typed.
    const items = this.items(workspaceId).map(({ sending, ...m }) => sending || m.tried || this.going.has(m.id) ? { ...m, maybe: true } : m);
    if (!items.length) return undefined;
    const paused = this.paused(workspaceId);
    this.app.store.queued.deleteWhere((m) => m.workspaceId === workspaceId);
    this.app.changed();
    return { items, ...(paused ? { paused } : {}) };
  }

  /** The other half: ahead of what was said to the new one already. */
  putIn(workspaceId: string, { items, paused }: { items: QueuedMessage[]; paused?: boolean }): void {
    [...items, ...this.items(workspaceId)].forEach((m, pos) => this.app.store.queued.put({ ...m, workspaceId, pos }));
    if (paused) this.pause(workspaceId, true);
    this.app.changed();
  }

  // ── What the window and the CLI see ────────────────────────────────────

  view(workspaceId: string): AppState["queued"][string] {
    const items = this.items(workspaceId);
    const editing = items.filter((m) => this.edits.get(m.id)?.held).map((m) => m.id);
    const gone = Object.fromEntries([...this.edits].flatMap(([id, e]) => (e.gone && e.workspaceId === workspaceId ? [[id, e.gone]] : [])));
    if (!this.app.store.workspaces.get(workspaceId)) return { items, ready: false };
    const w = this.app.workspaces.get(workspaceId);
    const paused = this.paused(workspaceId);
    const held = this.held(w) ?? (editing.length ? this.next(workspaceId, items).held : undefined);
    return { items, ready: !paused && !held && !this.turns.has(workspaceId) && !this.saying.has(workspaceId) && !items.some((m) => this.going.has(m.id)) && this.app.workspaces.listens(workspaceId), ...(paused ? { paused } : {}), ...(this.pausedByArchiving(workspaceId) ? { pausedBy: "archiving" as const } : {}), ...(held ? { held } : {}), ...(editing.length ? { editing } : {}), ...(Object.keys(gone).length ? { gone } : {}) };
  }

  all(): Record<string, ReturnType<Queue["view"]>> {
    return Object.fromEntries(this.app.store.workspaces.all().map((w) => [w.id, this.view(w.id)]));
  }

  // ── Mindhead's own news ────────────────────────────────────────────────

  /**
   * Mindhead's own news, waiting since `at`, wants to go into this agent. It
   * may if nothing is being typed there, nothing has just gone in (that gets
   * a turn of its own), and the person's next message hasn't waited longer.
   */
  take(to: string, at: number): boolean {
    if (this.speaking.has(to) || this.saying.has(to) || this.turns.has(to)) return false;
    const head = this.next(to).item;
    if (head && head.at < at && this.view(to).ready) return false;
    this.speaking.add(to);
    return true;
  }

  /** It may type again. What was said, at `told`, started a turn, which the queue waits out; what wasn't, changed nothing. */
  release(to: string, told: number | undefined): void {
    this.speaking.delete(to);
    if (told !== undefined) this.beginTurn(to, told);
  }

  // ── Saying them ────────────────────────────────────────────────────────

  private flush(): void {
    for (const edit of this.edits.values()) {
      if (!edit.held || open(edit)) continue;
      edit.held = false;
      this.app.changed();
    }
    // A turn is watched to its end whether or not anything waits behind it: Mindhead's news may not jump into it.
    for (const id of new Set([...this.app.store.queued.all().map((m) => m.workspaceId), ...this.turns.keys()])) void this.deliver(id);
  }

  private async deliver(id: string): Promise<void> {
    const config = this.app.store.workspaces.get(id);
    if (!config) {
      this.app.store.queued.deleteWhere((m) => m.workspaceId === id);
      return void this.turns.delete(id);
    }
    // One that is put away gets nothing, and nothing is waited for there.
    if (config.archivedAt) return void this.turns.delete(id);
    if (this.speaking.has(id)) return;
    const w = this.app.workspaces.get(id);
    const turn = this.turns.get(id);
    if (turn) {
      // Its turn is over once it has worked since the message went in, and has been idle again for a moment.
      if (w.agent.state === "working") turn.began = true;
      else if (w.agent.state !== "idle" || Date.now() - w.agent.since < this.settleMs) return;
      // It never began: whatever went in didn't start a turn, and after a while the queue stops waiting for it.
      else if (turn.began || w.agent.since > turn.sentAt || Date.now() - turn.sentAt > this.staleMs) this.turns.delete(id);
      else return;
    }
    const head = this.next(id).item;
    if (!head || this.saying.has(id)) return;
    if (this.held(w) || !this.app.workspaces.listens(id)) return;
    // News that has waited longer goes first.
    if (this.app.store.messages.all().some((m) => m.to === id && m.at <= head.at)) return;
    this.speaking.add(id);
    this.going.add(head.id);
    const now = Date.now();
    try {
      const { taken, at, half } = await this.app.workspaces.tell(id, head.text, deliveryOf(head), () => this.doubt(head.id));
      // Half typed, and nobody can tell whether it still stands there: a person looks, and the next one doesn't wait for that.
      if (half) return this.doubt(head.id);
      if (!taken) return this.doubt(head.id, false);
      // Typed just now, or at an earlier try that got no answer.
      this.beginTurn(id, Math.min(now, at));
      this.app.store.queued.delete(head.id);
      this.went(head, "sent");
      // Kept, so that it can be found again: see search.ts.
      this.app.search.keep(id, { by: head.by ?? "person" }, head.text);
      // One that was kept for later is in its task's history since then.
      if (!head.by && !head.first) this.app.orchestrators.heard(id, head.text, "sent");
      this.app.changed();
    } catch (err) {
      // It went away in the meantime. The message is still here, and if it went in all the same, the next try finds out. Where that can't be, there is none.
      const now = this.app.store.queued.get(head.id);
      if (!(err instanceof Unanswered)) {
        // A failed retry tells us nothing about an earlier try.
        if (now) this.app.store.queued.put({ ...now, maybe: head.maybe });
      } else if (now && !now.tried) this.app.store.queued.put({ ...now, tried: true });
    } finally {
      this.speaking.delete(id);
      this.going.delete(head.id);
    }
  }

  /** Why nothing goes to this agent, if that is something a person has to know about. */
  private held(w: Workspace): string | undefined {
    if (w.archivedAt) return "Its workspace is archived.";
    if (w.state === "stopped") return "Its workspace is stopped.";
    if (w.state === "creating" || (w.state === "running" && this.app.workspaces.comingUp(w.id))) return "Its workspace is still being set up.";
    if (w.state !== "running") return w.detail ? `Mindhead can't reach its workspace: ${w.detail.split("\n")[0]}` : "Mindhead can't reach its workspace.";
    if (this.app.orchestrators.isPaused(w)) return "Its orchestrator is paused.";
    if (w.agent.signedOut) return "Its harness isn't signed in.";
    if (w.agent.asks === "person") return "It asked you something.";
    if (w.agent.asks === "agent") return "It waits for another agent's answer.";
    if (w.agent.failed && !w.agent.asks) { const line = promptLine(w.agent); return line ? `Its last turn failed: ${line}` : "Its last turn failed."; }
    if (atPrompt(w.agent)) { const line = promptLine(w.agent); return line ? `It waits in its terminal: ${line}` : "It waits in its terminal."; }
    if (w.agent.state === "exited" || w.agent.state === "none") return "Its harness isn't running.";
    return undefined;
  }

  private items(workspaceId: string): QueuedMessage[] {
    return this.app.store.queued.all().filter((m) => m.workspaceId === workspaceId).sort((a, b) => a.pos - b.pos || a.at - b.at);
  }

  /** With the workspace it was asked for, if that was said: an id alone doesn't reach into another agent's queue. */
  private item(id: string, workspaceId?: string): QueuedMessage {
    const found = this.app.store.queued.get(id);
    if (!found) throw new Error("that message isn't in the queue any more");
    if (workspaceId !== undefined && found.workspaceId !== workspaceId) throw new Error("that message is in another agent's queue");
    return found;
  }

  /** The same, for what comes too late once it is being typed in: a new text would be lost, and sent again it would go in twice. */
  private waiting(id: string, workspaceId?: string): QueuedMessage {
    const found = this.item(id, workspaceId);
    if (this.going.has(id)) throw new Error("that message is going out right now");
    return found;
  }
}

/** Does any window still have it open, at this time? */
const open = (edit: Edit, at = Date.now()): boolean => [...edit.windows.values()].some((until) => until > at);

/** Is it in the queue still, for one reason or another? */
const waits = (how: SentHow): boolean => how === "later" || how === "unsure" || how === "maybe";

function said(text: string): string {
  const clean = text.replaceAll("\r\n", "\n").trim();
  if (isBlank(clean)) throw new Error("there is nothing to say");
  return clean;
}
