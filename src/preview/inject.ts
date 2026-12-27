/**
 * What runs in a previewed page, before everything of its own. The proxy in
 * src/core/preview.ts puts it there, and says what the page can do with it.
 *
 * It does nothing unless the page is in a frame of one of Mindhead's windows.
 * To that window, and to nobody else, it tells what the page is and what goes
 * wrong on it, and on request lets a person pick an element or takes a picture.
 * In a frame inside of such a page it only collects errors, for the page's own
 * script to pass on, see frames.ts.
 * It must never be what breaks a page.
 */

import { envelope, PREVIEW_KEYS, PREVIEW_LIMITS, readToPage, type FromPage, type PreviewLocation, type ToPage } from "../shared/preview.ts";
import { isMod } from "../web/ui/keys.ts";
import { capture } from "./capture.ts";
import { describe } from "./describe.ts";
import { ErrorLog, watchErrors } from "./errors.ts";
import { heardFrom, reportTo, Senders, watchFrames } from "./frames.ts";
import { Picker } from "./pick.ts";

const tag = document.currentScript as HTMLScriptElement | null;
const parents = tag?.dataset.parents?.split(" ").filter(Boolean) ?? [];
/** Where the script is, too: here, and at the other ports of the same workspace that are shown. */
const ours = [location.origin, ...(tag?.dataset.beside?.split(" ").filter(Boolean) ?? [])];
// A framework that compares the page with what it made itself would stumble over it.
tag?.remove();

/** Chrome and Safari say who frames the page, nearest first. Otherwise it shows with the first message. */
const above = location.ancestorOrigins && [...location.ancestorOrigins];
const framedBy = above?.[0];
if (window.parent !== window && parents.length) {
  // Mindhead can't be in a frame, so its frames are right below the top.
  if (window.parent === window.top) { if (!framedBy || parents.includes(framedBy)) run(); }
  else if (!above || (parents.includes(above.at(-1)!) && ours.includes(above.at(-2)!))) {
    let page = window.parent;
    while (page.parent !== window.top) page = page.parent;
    reportTo(page, above ? [above.at(-2)!] : ours, ours);
  }
}

function run(): void {
  const parent = window.parent;
  const fetched = window.fetch;
  const page = Math.random().toString(36).slice(2);
  let origin = framedBy;
  /** Browsers only deliver this to a parent that is at that origin. */
  const say = (message: FromPage, transfer?: Transferable[]) => { for (const to of origin ? [origin] : parents) try { parent.postMessage(envelope(message), to, transfer); } catch { /* it's gone */ } };

  // ── What goes wrong ────────────────────────────────────────────────────

  let telling = false;
  const log = new ErrorLog(() => {
    if (telling) return;
    telling = true;
    // An error in each frame of an animation shouldn't be a message each.
    setTimeout(() => { telling = false; const list = log.news(); if (list.length) say({ type: "errors", list }); }, 100);
  });
  let shooting = 0;
  watchErrors(log, () => shooting > 0);

  /** Where frames are from that nothing is known of. */
  const elsewhere = new Set<string>();
  const alsoFrom = (hosts: string[]) => {
    const before = elsewhere.size;
    for (const host of hosts) if (elsewhere.size < PREVIEW_LIMITS.hosts) elsewhere.add(host);
    if (elsewhere.size > before) say({ type: "elsewhere", hosts: [...elsewhere] });
  };
  watchFrames(ours, alsoFrom);

  // ── Where it is ────────────────────────────────────────────────────────

  const where = (): PreviewLocation => {
    const nav = (window as { navigation?: { canGoBack?: boolean; canGoForward?: boolean } }).navigation;
    return { url: location.href, title: document.title, ...(typeof nav?.canGoBack === "boolean" ? { canGoBack: nav.canGoBack, canGoForward: nav.canGoForward } : {}) };
  };
  let told = JSON.stringify(where());
  const moved = () => {
    const at = where();
    const now = JSON.stringify(at);
    if (now === told) return;
    told = now;
    say({ type: "location", location: at });
  };
  for (const name of ["pushState", "replaceState"] as const) {
    const before = history[name];
    history[name] = function (this: History, ...args: Parameters<History["pushState"]>) {
      before.apply(this, args);
      queueMicrotask(moved);
    };
  }
  addEventListener("popstate", () => setTimeout(moved));
  addEventListener("hashchange", moved);
  const hello = () => { say({ type: "hello", page, location: where(), errors: log.all(), ...(elsewhere.size ? { elsewhere: [...elsewhere] } : {}) }); };
  addEventListener("DOMContentLoaded", () => {
    moved();
    if (document.head) new MutationObserver(moved).observe(document.head, { childList: true, subtree: true, characterData: true });
  });
  // What went wrong right before it leaves is what a person is most likely to miss.
  addEventListener("pagehide", () => { const errors = log.news(); say({ type: "bye", page, ...(errors.length ? { errors } : {}) }); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) hello(); });

  // ── Mindhead's shortcuts ───────────────────────────────────────────────

  /** Those that are held down, whose end the page doesn't get either. */
  const held = new Set<string>();
  const keep = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener("keydown", (e) => {
    if (!e.isTrusted) return;
    const code = isMod(e) ? PREVIEW_KEYS.find((c) => c === e.code) : undefined;
    if (!code) {
      // It repeats without the keys that made it a shortcut, once those are up.
      if (e.repeat && held.has(e.code)) return keep(e);
      // Pressed anew: its end wasn't seen, because the focus went elsewhere or ⌘ was down on a Mac.
      return void held.delete(e.code);
    }
    held.add(code);
    keep(e);
    if (!e.repeat) say({ type: "key", code });
  }, true);
  window.addEventListener("keyup", (e) => { if (e.isTrusted && held.delete(e.code)) keep(e); }, true);

  // ── What the window asks for ───────────────────────────────────────────

  const picker = new Picker();
  let picked: Element | undefined;
  const why = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 500);

  const pick = async (id: number) => {
    const el = await picker.pick();
    if (el) picked = el;
    say({ type: "picked", id, ...(el ? { element: await describe(el, fetched) } : {}) });
  };
  const shoot = async ({ id, of }: Extract<ToPage, { type: "capture" }>) => {
    const target = of === "view" ? undefined : of === "picked" ? picked : document.querySelector(of.selector) ?? undefined;
    if (of !== "view" && !target) throw new Error(of === "picked" ? "No element is picked on this page." : "There is no such element on the page now.");
    shooting++;
    // The browser tells of what it blocked a little later.
    const { shot, png } = await capture(target, picker.parts, fetched).finally(() => setTimeout(() => { shooting--; }, 200));
    say({ type: "captured", id, shot, png }, [png]);
  };

  const senders = new Senders(window);
  addEventListener("message", (e) => {
    // Of what a frame says only errors are taken, and they go on under its own address.
    const frame = e.source !== parent && heardFrom(e, ours, senders);
    if (frame) {
      e.stopImmediatePropagation();
      for (const { count, id: _, first: __, last: ___, ...error } of frame.errors) log.add({ ...error, page: location.href }, Date.now(), count);
      return alsoFrom(frame.hosts);
    }
    if (e.source !== parent || !parents.includes(e.origin)) return;
    const m = readToPage(e.data);
    if (!m) return;
    // Not for the page, which may be surprised by it.
    e.stopImmediatePropagation();
    origin = e.origin;
    switch (m.type) {
      case "hello": return hello();
      case "pick": return void pick(m.id).catch((err) => say({ type: "failed", id: m.id, error: why(err) }));
      case "cancel": return picker.cancel();
      case "capture": return void shoot(m).catch((err) => say({ type: "failed", id: m.id, error: why(err) }));
      case "errors": return say({ type: "errors", list: log.all(), all: true });
      case "clear": log.clear(); return say({ type: "errors", list: [], all: true });
      case "go": {
        // Only within the page's own origin: it can't show another in here, and "javascript:" is none.
        try { const to = new URL(m.url, location.href); if (to.origin === location.origin) location.assign(to); } catch { /* not an address */ }
        return;
      }
      case "reload": return location.reload();
      case "back": case "forward": {
        // The frame shares its history with the window around it. At its own end, that would go back.
        const at = where();
        if ((m.type === "back" ? at.canGoBack : at.canGoForward) !== false) history[m.type]();
      }
    }
  });

  hello();
}
