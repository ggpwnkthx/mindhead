/**
 * What is known of a conversation in this window. It asks for the newest part
 * first, then for what changed since, and for older parts when somebody goes
 * up. No React, so that following along can be tested with a made-up server.
 */

import { eventId, keepSteps, type ActivityEvent, type ActivityPage, type ActivityQuery } from "../../../shared/activity.ts";
import type { Anchor } from "./scroll.ts";

const PAGE = 100;
/** After this long without a look, it starts from the newest part instead of going through all that happened. */
const AWAY_MS = 60_000;
/** More pages than this at once is no catching up any more either. */
const CATCH_UP = 10;
const SEEK_PAGES = 10;
/** An event can be written down a moment after the time it has. So it always looks back a little, and finds what came late. */
const OVERLAP_MS = 5000;
/** With this many, the oldest go, as long as nobody is reading up there. They are still on the server. */
const MANY = 6000;
const KEEP = 3000;

export type Read = (q: Omit<ActivityQuery, "id">) => Promise<ActivityPage>;

export interface Snapshot {
  /** Oldest first. The same array as long as nothing changed. */
  events: ActivityEvent[];
  /** There is more before the first one. */
  more: boolean;
  coverage: ActivityPage["coverage"];
  why?: ActivityPage["why"];
}

/** The cursor to ask with: a little before the one that was given. While there is more to come it is taken as it is, or it wouldn't get anywhere. */
export const lookBack = (cursor: string, catchingUp: boolean): string => (catchingUp ? cursor : eventId(Math.max(0, Number(cursor.split(":")[0]) - OVERLAP_MS), ""));

export class Conversation {
  private events = new Map<string, ActivityEvent>();
  private list?: ActivityEvent[];
  private more = false;
  private coverage: ActivityPage["coverage"] = "messages";
  private why?: ActivityPage["why"];
  private cursor?: string;
  private lookedAt = 0;
  private loading?: Promise<void>;
  private polling?: Promise<Snapshot>;
  /** Whether the transcript was ever read. Then what is here is as complete as it gets, also when it can't be read for a while. */
  private whole = false;

  /** Somebody waits for an older part, so what was loaded stays. */
  private reaching = 0;

  /** Keep progress across a pause for the reader to decide whether to go further. */
  awaitingContinuation = false;

  /** Kept while its tab isn't in front: where it was read, and what was unfolded. */
  anchor?: Anchor;
  readonly open = new Set<string>();

  constructor(private readonly read: Read, private readonly now: () => number = Date.now) {}

  get snapshot(): Snapshot {
    this.list ??= [...this.events.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { events: this.list, more: this.more, coverage: this.coverage, why: this.why };
  }

  /** The server has answered at least once, so that nothing here means nothing. */
  get asked(): boolean { return this.cursor !== undefined; }

  /** What is new. One look at a time, however often it is called. */
  poll(): Promise<Snapshot> {
    return (this.polling ??= this.look().finally(() => { this.polling = undefined; }));
  }

  private async look(): Promise<Snapshot> {
    if (this.cursor === undefined || this.now() - this.lookedAt > AWAY_MS) await this.newest();
    else {
      let more = false;
      for (let n = 0; ; n++) {
        if (n === CATCH_UP) { await this.newest(); break; }
        const page: ActivityPage = await this.read({ cursor: lookBack(this.cursor, more), limit: PAGE });
        // The transcript can be read again, or for the first time. What it had before wasn't asked for with this cursor.
        if (page.coverage === "full" && this.coverage !== "full") { await this.newest(); break; }
        this.why = page.why;
        if (keepSteps(this.coverage, page)) break;
        this.coverage = page.coverage;
        this.put(page.events);
        const on = page.cursor > this.cursor;
        if (on) this.cursor = page.cursor;
        // A server that has more but doesn't get on would be asked forever.
        if (!page.more || (more && !on)) break;
        more = true;
      }
    }
    this.lookedAt = this.now();
    if (this.events.size > MANY && !this.anchor && !this.reaching && !this.awaitingContinuation) this.forget();
    return this.snapshot;
  }

  private async newest(): Promise<void> {
    const page = await this.read({ limit: PAGE });
    this.why = page.why;
    if (keepSteps(this.coverage, page)) return;
    const newest = this.snapshot.events.at(-1)?.id;
    // It joins what is here if the two overlap, and if what is here was as complete. A hole in the middle would look like nothing had happened.
    const joins = newest !== undefined && (this.whole || page.coverage === "messages") && (!page.more || (page.events[0]?.id ?? "") <= newest);
    if (!joins && page.events.length) { this.events.clear(); this.list = undefined; this.more = page.more; }
    this.put(page.events);
    this.coverage = page.coverage;
    this.whole ||= page.coverage === "full";
    this.cursor = page.cursor;
  }

  /** The part before the first event. */
  older(): Promise<void> {
    const first = this.snapshot.events[0];
    if (!first || !this.more) return Promise.resolve();
    const { id } = first;
    return (this.loading ??= this.read({ before: id, limit: PAGE }).then((page) => {
      // Something newer started over in the meantime.
      if (this.snapshot.events[0]?.id !== id) return;
      if (keepSteps(this.coverage, page)) throw new Error("Couldn’t read older activity.");
      const got = page.events.some((e) => e.id < id);
      this.put(page.events);
      this.more = page.more && got;
    }).finally(() => { this.loading = undefined; }));
  }

  /** An address may ask for an arbitrarily old message. Read at most one batch per request. */
  async reach(at: number, wanted: () => boolean): Promise<"more" | "done"> {
    this.reaching++;
    try {
      if (!this.asked) await this.poll();
      for (let n = 0; wanted() && this.more; n++) {
        const first = this.snapshot.events[0];
        if (!first || first.at < at) break;
        if (n === SEEK_PAGES) return "more";
        await this.older();
      }
      return "done";
    } finally { this.reaching--; }
  }

  /** An event that didn't change stays the same object, so that its row isn't drawn again. */
  private put(events: ActivityEvent[]): void {
    for (const e of events) {
      const old = this.events.get(e.id);
      if (old && JSON.stringify(old) === JSON.stringify(e)) continue;
      this.events.set(e.id, e);
      this.list = undefined;
    }
  }

  private forget(): void {
    this.events = new Map(this.snapshot.events.slice(-KEEP).map((e) => [e.id, e]));
    this.list = undefined;
    this.more = true;
  }
}

// ── One for each agent ───────────────────────────────────────────────────

const MOST = 6;
const known = new Map<string, Conversation>();

/** The conversation with an agent. It is still there when one comes back to its tab. */
export function conversationOf(id: string, make: () => Conversation): Conversation {
  const found = known.get(id) ?? make();
  known.delete(id);
  known.set(id, found);
  if (known.size > MOST) known.delete(known.keys().next().value!);
  return found;
}
