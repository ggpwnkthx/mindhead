/**
 * What goes wrong in frames inside of a previewed page. The proxy puts the script
 * into those of its own as well. There it only collects errors and hands them to the
 * script of the page, which tells the window. It doesn't talk to the window itself,
 * takes no orders, and has no say in where the page is, what is picked or which key
 * was pressed.
 */

import { frameEnvelope, type FromFrame, PREVIEW_LIMITS, readFromFrame } from "../shared/preview.ts";
import { ErrorLog, watchErrors } from "./errors.ts";

/** Tells of frames whose content isn't from one of these origins: nothing in there can be watched. */
export function watchFrames(ours: readonly string[], tell: (hosts: string[]) => void): void {
  const known = new Set<string>();
  // An element's "load" doesn't bubble, but it comes by here first. It comes with each page that the frame shows.
  document.addEventListener("load", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLIFrameElement)) return;
    try {
      const to = new URL(el.src);
      if (!/^https?:$/.test(to.protocol) || ours.includes(to.origin) || known.has(to.host) || known.size >= PREVIEW_LIMITS.hosts) return;
      known.add(to.host);
      tell([to.host]);
    } catch { /* it has no address, or none that leads anywhere */ }
  }, true);
}

/**
 * In a frame: hands everything to the page, which is at one of these origins. Browsers deliver it to no other.
 * A new error goes at once: what the frame does next may be what takes the page elsewhere. Only how often it came up again can wait.
 */
export function reportTo(page: Window, origins: readonly string[], ours: readonly string[]): void {
  const from = [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(36)).join("");
  const say = (m: Omit<FromFrame, "from">) => {
    const data = frameEnvelope({ ...m, from });
    // At the page's own origin it can be handed over right here, and is there before anything else happens.
    try {
      if (page.location.origin === location.origin) return void page.dispatchEvent(new (page as Window & typeof globalThis).MessageEvent("message", { data, origin: location.origin, source: window }));
    } catch { /* it is at another one */ }
    for (const to of origins) try { page.postMessage(data, to); } catch { /* it's gone */ }
  };
  /** How often each came up, as far as the page knows. It counts on from there. */
  const told = new Map<number, number>();
  let telling = false;
  const tell = () => {
    telling = false;
    const errors = log.news().map((e) => {
      const before = told.get(e.id) ?? 0;
      told.set(e.id, e.count);
      // The log has dropped that one.
      told.delete(e.id - PREVIEW_LIMITS.errors);
      return { ...e, count: e.count - before };
    });
    if (errors.length) say({ errors, hosts: [] });
  };
  const log = new ErrorLog((added) => {
    if (added) return tell();
    if (!telling) { telling = true; setTimeout(tell, 100); }
  });
  // So that the page knows it by the time it goes, see Senders.
  say({ errors: [], hosts: [] });
  watchErrors(log);
  watchFrames(ours, (hosts) => say({ errors: [], hosts }));
  addEventListener("pagehide", tell);
}

/** Frames that are remembered. A page that has more loses only what the first of them say as they go. */
const MOST_SENDERS = 200;

/**
 * In the page: which senders are frames inside of it, at any depth. Another preview beside this one
 * is at an origin of ours as well, and can reach this page, but isn't part of it. What a frame says as
 * it goes has no sender any more in Chrome, so then it counts by the random number it gave before.
 */
export class Senders {
  private readonly known = new Set<string>();
  constructor(private readonly page: Window) {}

  /** `from` is the number in the message. */
  isInside(source: MessageEventSource | null, from: string): boolean {
    if (!source) return this.known.has(from);
    if (!this.holds(source as Window)) return false;
    if (from) this.known.add(from);
    if (this.known.size > MOST_SENDERS) this.known.delete(this.known.values().next().value!);
    return true;
  }

  private holds(source: Window): boolean {
    // The top is its own parent. A worker has none.
    for (let at = source; at.parent && at.parent !== at; at = at.parent) if (at.parent === this.page) return true;
    return false;
  }
}

/**
 * In the page: what a frame reported, or nothing if it isn't one of ours. The browser says
 * which origin a message is from, so a frame can't claim to be at another one. The rest is
 * what it says.
 */
export function heardFrom(e: MessageEvent, ours: readonly string[], senders: Senders): FromFrame | undefined {
  const m = ours.includes(e.origin) ? readFromFrame(e.data) : undefined;
  if (!m || !senders.isInside(e.source, m.from)) return undefined;
  const at = (url: string) => { try { return new URL(url).origin === e.origin ? url : e.origin; } catch { return e.origin; } };
  return { ...m, errors: m.errors.map((x) => ({ ...x, frame: at(x.page) })) };
}
