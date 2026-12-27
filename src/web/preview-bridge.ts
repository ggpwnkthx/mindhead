/**
 * The window's end of the bridge to a previewed page: src/shared/preview.ts is what
 * they say, src/preview/inject.ts the other end.
 *
 *   const { url, origin } = await rpc("preview.open", { id: w.id, port });
 *   const frame = useRef<HTMLIFrameElement>(null);
 *   const page = usePreviewBridge(frame, origin);
 *   <iframe ref={frame} src={url} … />
 *
 * All of it is what the page says, which an agent wrote: show it as text, never as
 * HTML, and let a person see what is sent on.
 */

import { type RefObject, useEffect, useState, useSyncExternalStore } from "react";
import { type CaptureOf, envelope, type FromPage, type PickedElement, PREVIEW_LIMITS, type PreviewError, type PreviewKey, type PreviewLocation, type PreviewShot, readFromPage, type ToPage } from "../shared/preview.ts";
import { mac } from "./ui/keys.ts";

export type { CaptureOf, PickedElement, PreviewError, PreviewLocation, PreviewShot } from "../shared/preview.ts";
export type Screenshot = PreviewShot & { png: Blob };

/** One time that a page was loaded. The page says so, but `at` is this window's clock. */
export interface PageLoad { id: string; url: string; at: number }

export interface PreviewState {
  /** The script is in the page that is shown. Not for a picture or JSON, on another site, or while a page loads. */
  connected: boolean;
  picking: boolean;
  /** Oldest first. They start over with each page that is loaded. */
  errors: PreviewError[];
  /** The load that the errors are of. It stays until another page says hello. */
  load?: PageLoad;
  /** Hosts that parts of the page are from which can't be watched. */
  elsewhere?: string[];
  /** Where it was last, when it isn't connected. */
  location?: PreviewLocation;
}

type Asked = { type: "pick" | "capture"; done(answer: Extract<FromPage, { id: number }>): void; fail(err: Error): void };
/** The parts of a window that are needed here, so that a test can be one. */
type Around = Pick<Window, "addEventListener" | "removeEventListener">;

export class PreviewBridge {
  private state: PreviewState = { connected: false, picking: false, errors: [] };
  private readonly listeners = new Set<() => void>();
  private readonly asked = new Map<number, Asked>();
  private frame?: HTMLIFrameElement;
  private page = "";
  private last = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private late?: ReturnType<typeof setTimeout>;

  constructor(private readonly origin: string | undefined, private readonly around: Around = window) {}

  get = (): PreviewState => this.state;
  subscribe = (l: () => void) => (this.listeners.add(l), () => void this.listeners.delete(l));

  attach(frame: HTMLIFrameElement): () => void {
    this.frame = frame;
    this.around.addEventListener("message", this.hear);
    this.around.addEventListener("keydown", this.key, true);
    frame.addEventListener("load", this.loaded);
    // The page may have been there first.
    this.send({ type: "hello" });
    return () => {
      this.around.removeEventListener("message", this.hear);
      this.around.removeEventListener("keydown", this.key, true);
      frame.removeEventListener("load", this.loaded);
      clearTimeout(this.timer);
      this.timer = undefined;
      clearTimeout(this.late);
      this.gone();
      this.frame = undefined;
    };
  }

  /** The element a person chooses, or nothing if they change their mind. */
  async pick(): Promise<PickedElement | undefined> {
    for (const a of this.asked.values()) if (a.type === "pick") a.fail(new Error("Another choice was begun."));
    // Escape and the arrow keys are for the page now.
    this.frame?.focus();
    this.set({ picking: true });
    try {
      const m = await this.ask("pick", (id) => ({ type: "pick", id }));
      return m.type === "picked" ? m.element : undefined;
    } finally { if (![...this.asked.values()].some((a) => a.type === "pick")) this.set({ picking: false }); }
  }

  /** Ends here at once. The page is told too, but one that was left, crashed or hangs can't answer. */
  cancelPick = (): void => {
    this.send({ type: "cancel" });
    for (const [id, a] of [...this.asked]) if (a.type === "pick") a.done({ type: "picked", id });
    this.set({ picking: false });
  };

  async capture(of: CaptureOf = "view"): Promise<Screenshot> {
    const m = await this.ask("capture", (id) => ({ type: "capture", id, of }), 45_000);
    if (m.type !== "captured") throw new Error("The page didn't answer with a picture.");
    return { ...m.shot, png: new Blob([m.png], { type: "image/png" }) };
  }

  clearErrors = (): void => {
    this.set({ errors: [] });
    this.send({ type: "clear" });
  };

  /** Takes a path or an address in the preview, and says whether it can go there. */
  navigate = (to: string): boolean => {
    let url: URL;
    try { url = new URL(to, this.state.location?.url || this.origin); } catch { return false; }
    if (!this.origin || url.origin !== this.origin) return false;
    if (this.state.connected) this.send({ type: "go", url: url.href });
    else if (this.frame) this.frame.src = url.href;
    return true;
  };

  reload = (): void => {
    if (this.state.connected) this.send({ type: "reload" });
    else if (this.frame) this.frame.src = this.state.location?.url || this.frame.src;
  };
  back = (): void => this.send({ type: "back" });
  forward = (): void => this.send({ type: "forward" });

  // ── The messages ───────────────────────────────────────────────────────

  /** Only that origin gets it, wherever the frame is by now. */
  private send(message: ToPage): void {
    if (this.origin) this.frame?.contentWindow?.postMessage(envelope(message), this.origin);
  }

  private ask(type: Asked["type"], make: (id: number) => ToPage, within?: number): Promise<Extract<FromPage, { id: number }>> {
    if (!this.state.connected) return Promise.reject(new Error("The page can't be reached. It may still be loading, or not be a web page."));
    return new Promise((resolve, reject) => {
      const id = ++this.last;
      const timer = within && setTimeout(() => this.asked.get(id)?.fail(new Error("The page took too long to answer.")), within);
      const end = () => { this.asked.delete(id); clearTimeout(timer); };
      this.asked.set(id, { type, done: (m) => { end(); resolve(m); }, fail: (err) => { end(); reject(err); } });
      this.send(make(id));
    });
  }

  private readonly hear = (e: MessageEvent) => {
    if (!this.origin || e.origin !== this.origin || !this.frame || (e.source && e.source !== this.frame.contentWindow)) return;
    const m = readFromPage(e.data);
    if (!m) return;
    // What a page says as it goes has no sender any more in Chrome. It could be from any page of that
    // origin, so only a goodbye counts, by the number of the load, and it can only add errors.
    if (!e.source) {
      if (m.type === "bye" && this.state.connected && m.page === this.page && m.errors) this.set({ errors: merged(this.state.errors, m.errors) });
      return;
    }
    if (m.type === "hello") {
      clearTimeout(this.late);
      if (m.page !== this.page) this.gone();
      this.page = m.page;
      const { load } = this.state;
      return this.set({ connected: true, location: m.location, errors: m.errors, elsewhere: m.elsewhere, load: load?.id === m.page ? load : { id: m.page, url: m.location.url, at: Date.now() } });
    }
    if (m.type === "bye") {
      if (m.page !== this.page) return;
      if (m.errors) this.set({ errors: merged(this.state.errors, m.errors) });
      return this.gone();
    }
    if (!this.state.connected) return;
    switch (m.type) {
      case "location": return this.set({ location: m.location }, true);
      case "elsewhere": return this.set({ elsewhere: m.hosts }, true);
      case "key": return this.press(m.code);
      case "errors": return this.set({ errors: m.all ? m.list : merged(this.state.errors, m.list) }, true);
      default: {
        const a = this.asked.get(m.id);
        if (!a) return;
        if (m.type === "failed") a.fail(new Error(m.error));
        else if ((m.type === "picked") === (a.type === "pick")) a.done(m);
      }
    }
  };

  /** Something was loaded. If it is a page with the script, that says so at once. */
  private readonly loaded = () => {
    clearTimeout(this.late);
    this.late = setTimeout(() => this.gone(), 1500);
    this.send({ type: "hello" });
  };

  private readonly key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !this.state.picking) return;
    e.preventDefault();
    e.stopPropagation();
    this.cancelPick();
  };

  /**
   * As if it had been pressed here, on the frame, so that whoever listens for it hears it.
   * The page can say this without anybody pressing a key. It counts only while the
   * keyboard is in the frame, where a real one would come from.
   */
  private press(code: PreviewKey): void {
    const { frame } = this;
    if (!frame || frame.ownerDocument.activeElement !== frame || !frame.ownerDocument.hasFocus()) return;
    frame.dispatchEvent(new KeyboardEvent("keydown", { code, ...(mac ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }));
  }

  private gone(): void {
    this.page = "";
    for (const a of [...this.asked.values()]) a.fail(new Error("The page went away."));
    this.set({ connected: false, picking: false });
  }

  /** What a page sends by itself is shown a few times a second at most, however often it does. */
  private set(patch: Partial<PreviewState>, soon = false): void {
    this.state = { ...this.state, ...patch };
    const tell = () => { this.timer = undefined; for (const l of this.listeners) l(); };
    if (!soon) { clearTimeout(this.timer); return tell(); }
    this.timer ??= setTimeout(tell, 100);
  }
}

function merged(known: PreviewError[], news: PreviewError[]): PreviewError[] {
  const all = new Map(known.map((e) => [e.id, e]));
  for (const e of news) all.set(e.id, e);
  return [...all.values()].slice(-PREVIEW_LIMITS.errors);
}

export interface PreviewControls extends PreviewState {
  pick(): Promise<PickedElement | undefined>;
  cancelPick(): void;
  capture(of?: CaptureOf): Promise<Screenshot>;
  clearErrors(): void;
  navigate(to: string): boolean;
  reload(): void;
  back(): void;
  forward(): void;
}

/** `origin` is what "preview.open" answered; without one yet, nothing is connected. An iframe with another `key` is found again. */
export function usePreviewBridge(iframeRef: RefObject<HTMLIFrameElement | null>, origin: string | undefined): PreviewControls {
  const [bridge, setBridge] = useState(() => new PreviewBridge(origin));
  const [made, setMade] = useState(origin);
  if (made !== origin) { setMade(origin); setBridge(new PreviewBridge(origin)); }
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  // Refs don't tell when they change, so this looks after each render.
  useEffect(() => { if (iframeRef.current !== frame) setFrame(iframeRef.current); });
  useEffect(() => (frame ? bridge.attach(frame) : undefined), [bridge, frame]);
  const state = useSyncExternalStore(bridge.subscribe, bridge.get);
  const [controls] = useState(() => new WeakMap<PreviewBridge, Omit<PreviewControls, keyof PreviewState>>());
  let own = controls.get(bridge);
  if (!own) controls.set(bridge, own = { pick: () => bridge.pick(), cancelPick: bridge.cancelPick, capture: (of) => bridge.capture(of), clearErrors: bridge.clearErrors, navigate: bridge.navigate, reload: bridge.reload, back: bridge.back, forward: bridge.forward });
  return { ...state, ...own };
}
