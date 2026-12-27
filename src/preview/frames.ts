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

/** In a frame: hands everything to the page, which is at one of these origins. Browsers deliver it to no other. */
export function reportTo(page: Window, origins: readonly string[], ours: readonly string[]): void {
  const say = (m: FromFrame) => { for (const to of origins) try { page.postMessage(frameEnvelope(m), to); } catch { /* it's gone */ } };
  let telling = false;
  const tell = () => {
    telling = false;
    const errors = log.all();
    // The page's script counts on from what it has.
    log.clear();
    if (errors.length) say({ errors, hosts: [] });
  };
  const log = new ErrorLog(() => { if (!telling) { telling = true; setTimeout(tell, 100); } });
  watchErrors(log);
  watchFrames(ours, (hosts) => say({ errors: [], hosts }));
  addEventListener("pagehide", tell);
}

/**
 * In the page: what a frame reported, or nothing if it isn't one of ours. The browser says
 * which origin a message is from, so a frame can't claim to be at another one. The rest is
 * what it says.
 */
export function heardFrom(e: MessageEvent, ours: readonly string[]): FromFrame | undefined {
  const m = ours.includes(e.origin) ? readFromFrame(e.data) : undefined;
  if (!m) return undefined;
  const at = (url: string) => { try { return new URL(url).origin === e.origin ? url : e.origin; } catch { return e.origin; } };
  return { ...m, errors: m.errors.map((x) => ({ ...x, frame: at(x.page) })) };
}
