/**
 * What the window and the script in a previewed page say to each other, with
 * postMessage. The page's end is src/preview/inject.ts, the window's is
 * src/web/preview-bridge.ts, and src/core/preview.ts puts the script there.
 *
 * The page is code that an agent wrote, and it runs next to our script: it can
 * read and answer everything the script can, and say anything in its name. So
 * whatever arrives from there is only what the page claims. It is checked and
 * cut to size here, once, for everybody. It stays untrusted text afterwards:
 * show it as text, and let a person look before an agent gets it.
 */

import { withoutControls } from "./plain.ts";

/** Goes up when an older end would misread a newer one. Each ignores what has another number. */
export const PREVIEW_VERSION = 1;

/** Where the proxy serves the script. Nothing else of the page's address space is taken. */
export const PREVIEW_SCRIPT = "/__mindhead/preview.js";

export const PREVIEW_LIMITS = {
  /** Different errors that are kept, the oldest go first. */
  errors: 300,
  message: 4000,
  stack: 8000,
  url: 2000,
  text: 1000,
  html: 8000,
  /** Other places that parts of a page come from. */
  hosts: 20,
  /** Of a picture, in pixels. */
  side: 8192,
  pixels: 32_000_000,
  png: 64 * 1024 * 1024,
} as const;

/**
 * Mindhead's shortcuts that work while the page has the keyboard, by `code`, each with
 * the keys of `isMod()`. The page doesn't get them, and can claim that one was pressed.
 * So only what shows something is here. What does something at once (archiving, a new
 * shell) isn't, nor what leads to a question of an agent, where the next Enter answers.
 * The arrows are the page's, to select text and to scroll.
 */
export const PREVIEW_KEYS = ["KeyB", "KeyY", "KeyU", "KeyK", "KeyJ", "KeyG", "Backslash", "Semicolon"] as const;
export type PreviewKey = (typeof PREVIEW_KEYS)[number];

export interface PreviewLocation {
  url: string;
  title: string;
  /** Unknown in a browser that doesn't tell. */
  canGoBack?: boolean;
  canGoForward?: boolean;
}

/** Plain JSON on purpose: a command line for agents could collect and print the same. */
export interface PreviewError {
  /** Counts up within one load of a page. */
  id: number;
  /** "error" was thrown and not caught, "rejection" is a promise nobody handled, "resource" an image, script or stylesheet that didn't load. */
  kind: "error" | "rejection" | "console" | "network" | "resource" | "csp";
  level: "error" | "warning";
  message: string;
  stack?: string;
  /** As the browser runs it, which for bundled code isn't the file in the repository. */
  source?: { url: string; line?: number; column?: number };
  /** No status when there was no answer at all. */
  request?: { method: string; url: string; status?: number };
  /** The page's address at the time. */
  page: string;
  /** The address of the frame inside of the page that it is from, if it is from one. */
  frame?: string;
  /** How often the same came up. */
  count: number;
  first: number;
  last: number;
}

export interface PickedElement {
  /** Leads to this element alone, at the time it was picked. */
  selector: string;
  /** The way there when it is inside shadow roots: the hosts, outermost first. `selector` counts from the last. */
  hosts?: string[];
  tag: string;
  id?: string;
  classes: string[];
  role?: string;
  /** What a screen reader would call it, roughly. */
  name?: string;
  text: string;
  html: string;
  /** Something of `text` or `html` was cut off. */
  cut?: boolean;
  /** In CSS pixels, from the top left of what is visible. */
  box: { x: number; y: number; width: number; height: number };
  styles: Record<string, string>;
  /** The page's address. */
  url: string;
  /** Where it comes from, when the page's framework tells. Often only in development builds. */
  source?: {
    file?: string;
    line?: number;
    column?: number;
    /** The component it is in, and those around it, innermost first. */
    components?: string[];
    /** Who told: "react", "vue", "svelte" or the name of an attribute. */
    by: string;
  };
}

export interface PreviewShot {
  /** The picture's size in pixels. */
  width: number;
  height: number;
  viewport: { width: number; height: number };
  /** Device pixels for each CSS pixel. */
  ratio: number;
  /** The part of the page that is on it, in CSS pixels from the top left of what is visible. */
  box: { x: number; y: number; width: number; height: number };
  /** What isn't on it or looks different, in words for a person. */
  missing: string[];
}

/** What to take a picture of: what is visible, the element that was picked last, or the first that a selector finds. */
export type CaptureOf = "view" | "picked" | { selector: string };

export type ToPage =
  /** Asks a page that may be there already to say hello again. */
  | { type: "hello" }
  | { type: "pick"; id: number }
  | { type: "cancel" }
  | { type: "capture"; id: number; of: CaptureOf }
  /** All errors again. */
  | { type: "errors" }
  | { type: "clear" }
  | { type: "go"; url: string }
  | { type: "reload" }
  | { type: "back" }
  | { type: "forward" };

export type FromPage =
  /** `page` is another one after each load. */
  | { type: "hello"; page: string; location: PreviewLocation; errors: PreviewError[]; elsewhere?: string[] }
  /** The page is about to go. `errors` are the last ones, that it hasn't told of yet. */
  | { type: "bye"; page: string; errors?: PreviewError[] }
  | { type: "location"; location: PreviewLocation }
  /** One of Mindhead's shortcuts was pressed in the page. */
  | { type: "key"; code: PreviewKey }
  /** New ones, and ones that came up again: the same `id`, with a higher count. `all` when it is the whole list. */
  | { type: "errors"; list: PreviewError[]; all?: boolean }
  /** All the hosts that frames in the page are from where nothing can be watched. */
  | { type: "elsewhere"; hosts: string[] }
  /** Without an element when the person changed their mind. */
  | { type: "picked"; id: number; element?: PickedElement }
  | { type: "captured"; id: number; shot: PreviewShot; png: ArrayBuffer }
  | { type: "failed"; id: number; error: string };

/**
 * What the script in a frame inside of the page says to the script of the page. It has a
 * name of its own, so that the window can't take it for something the page says.
 */
export interface FromFrame {
  /** A random number of the frame's own, by which the page knows it again when the browser doesn't say any more who speaks. */
  from: string;
  /** New since the last time, with how often each came up since then. `page` is the frame's address. */
  errors: PreviewError[];
  /** As "elsewhere", for frames in the frame. */
  hosts: string[];
}
export const frameEnvelope = (message: FromFrame) => ({ ...message, mindhead: "preview-frame" as const, v: PREVIEW_VERSION });

/** What goes over the wire. */
export const envelope = <T extends ToPage | FromPage>(message: T) => ({ ...message, mindhead: "preview" as const, v: PREVIEW_VERSION });

// ── Reading ──────────────────────────────────────────────────────────────

type Raw = Record<string, unknown>;
const object = (raw: unknown): Raw | undefined => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Raw) : undefined);
const text = (raw: unknown, max: number): string => (typeof raw === "string" ? withoutControls(raw.slice(0, max)) : "");
const some = (raw: unknown, max: number): string | undefined => text(raw, max) || undefined;
const number = (raw: unknown, min: number, max: number): number => (typeof raw === "number" && Number.isFinite(raw) ? Math.min(Math.max(raw, min), max) : Math.max(0, min));
const count = (raw: unknown, max = 1e9): number => Math.floor(number(raw, 0, max));
const list = (raw: unknown, max: number): unknown[] => (Array.isArray(raw) ? raw.slice(0, max) : []);
const one = <T extends string>(raw: unknown, of: readonly T[]): T | undefined => of.find((x) => x === raw);
/** Leaves out what is undefined, so that what was read equals what was sent. */
const tidy = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function open(raw: unknown): Raw | undefined {
  const m = object(raw);
  return m?.mindhead === "preview" && m.v === PREVIEW_VERSION ? m : undefined;
}

/** Only what a host can look like: the window says these in a sentence of its own. */
const readHosts = (raw: unknown): string[] => list(raw, PREVIEW_LIMITS.hosts).filter((h): h is string => typeof h === "string" && /^[\w.\-:[\]]{1,255}$/.test(h));

function readLocation(raw: unknown): PreviewLocation {
  const l = object(raw) ?? {};
  const maybe = (v: unknown) => (typeof v === "boolean" ? v : undefined);
  return tidy({ url: text(l.url, PREVIEW_LIMITS.url), title: text(l.title, 300), canGoBack: maybe(l.canGoBack), canGoForward: maybe(l.canGoForward) });
}

function readError(raw: unknown): PreviewError[] {
  const e = object(raw);
  const kind = one(e?.kind, ["error", "rejection", "console", "network", "resource", "csp"] as const);
  if (!e || !kind) return [];
  const source = object(e.source);
  const request = object(e.request);
  const at = source && some(source.url, PREVIEW_LIMITS.url);
  return [tidy({
    id: count(e.id), kind, level: one(e.level, ["warning"] as const) ?? ("error" as const),
    message: text(e.message, PREVIEW_LIMITS.message),
    stack: some(e.stack, PREVIEW_LIMITS.stack),
    source: at ? tidy({ url: at, line: count(source.line) || undefined, column: count(source.column) || undefined }) : undefined,
    request: request ? tidy({ method: text(request.method, 20), url: text(request.url, PREVIEW_LIMITS.url), status: count(request.status, 999) || undefined }) : undefined,
    page: text(e.page, PREVIEW_LIMITS.url), frame: some(e.frame, PREVIEW_LIMITS.url),
    count: Math.max(1, count(e.count)), first: count(e.first, 8.64e15), last: count(e.last, 8.64e15),
  })];
}

function readBox(raw: unknown): PreviewShot["box"] {
  const b = object(raw) ?? {};
  return { x: number(b.x, -1e7, 1e7), y: number(b.y, -1e7, 1e7), width: number(b.width, 0, 1e7), height: number(b.height, 0, 1e7) };
}

function readElement(raw: Raw): PickedElement | undefined {
  const selector = some(raw.selector, 2000);
  const tag = some(raw.tag, 100);
  if (!selector || !tag) return undefined;
  const names = (v: unknown, n: number, max: number) => list(v, n).flatMap((x) => some(x, max) ?? []);
  const source = object(raw.source);
  const hosts = names(raw.hosts, 20, 2000);
  const components = names(source?.components, 20, 100);
  return tidy({
    selector, hosts: hosts.length ? hosts : undefined, tag, id: some(raw.id, 200), classes: names(raw.classes, 50, 200),
    role: some(raw.role, 50), name: some(raw.name, 300),
    text: text(raw.text, PREVIEW_LIMITS.text), html: text(raw.html, PREVIEW_LIMITS.html), cut: raw.cut === true || undefined,
    box: readBox(raw.box),
    styles: Object.fromEntries(Object.entries(object(raw.styles) ?? {}).slice(0, 40).map(([k, v]) => [text(k, 60), text(v, 300)])),
    url: text(raw.url, PREVIEW_LIMITS.url),
    source: source ? tidy({ file: some(source.file, 1000), line: count(source.line) || undefined, column: count(source.column) || undefined, components: components.length ? components : undefined, by: text(source.by, 60) }) : undefined,
  });
}

/** A PNG of a size that can be drawn. A small file can claim to be a huge picture, and would take the window's memory. */
function isPng(raw: unknown): raw is ArrayBuffer {
  if (!(raw instanceof ArrayBuffer) || raw.byteLength < 33 || raw.byteLength > PREVIEW_LIMITS.png) return false;
  const view = new DataView(raw);
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a || view.getUint32(12) !== 0x49484452) return false;
  const [width, height] = [view.getUint32(16), view.getUint32(20)];
  return width > 0 && height > 0 && width <= PREVIEW_LIMITS.side && height <= PREVIEW_LIMITS.side && width * height <= PREVIEW_LIMITS.pixels * 1.01;
}

const readErrors = (raw: unknown): PreviewError[] => list(raw, PREVIEW_LIMITS.errors).flatMap(readError);

/** For the script of the page. Who said it is for the caller to check. */
export function readFromFrame(raw: unknown): FromFrame | undefined {
  const m = object(raw);
  return m?.mindhead === "preview-frame" && m.v === PREVIEW_VERSION ? { from: text(m.from, 60), errors: readErrors(m.errors), hosts: readHosts(m.hosts) } : undefined;
}

/** For the window. Nothing when it isn't ours, has another version, or makes no sense. */
export function readFromPage(raw: unknown): FromPage | undefined {
  const m = open(raw);
  if (!m) return undefined;
  const id = count(m.id);
  switch (m.type) {
    case "hello": {
      const elsewhere = readHosts(m.elsewhere);
      return tidy({ type: "hello" as const, page: text(m.page, 60), location: readLocation(m.location), errors: readErrors(m.errors), elsewhere: elsewhere.length ? elsewhere : undefined });
    }
    case "bye": {
      const last = readErrors(m.errors);
      return tidy({ type: "bye" as const, page: text(m.page, 60), errors: last.length ? last : undefined });
    }
    case "location": return { type: "location", location: readLocation(m.location) };
    case "key": {
      const code = one(m.code, PREVIEW_KEYS);
      return code && { type: "key", code };
    }
    case "errors": return tidy({ type: "errors" as const, list: readErrors(m.list), all: m.all === true || undefined });
    case "elsewhere": return { type: "elsewhere", hosts: readHosts(m.hosts) };
    case "picked": {
      const raw = object(m.element);
      const element = raw && readElement(raw);
      return raw && !element ? { type: "failed", id, error: "The page's answer made no sense." } : tidy({ type: "picked" as const, id, element });
    }
    case "captured": {
      if (!isPng(m.png)) return { type: "failed", id, error: "The page didn't answer with a picture." };
      const shot = object(m.shot) ?? {};
      const viewport = readBox(shot.viewport);
      // The picture's own word for its size, not the page's.
      const size = new DataView(m.png);
      return { type: "captured", id, png: m.png, shot: { width: size.getUint32(16), height: size.getUint32(20), viewport: { width: viewport.width, height: viewport.height }, ratio: number(shot.ratio, 0.1, 16), box: readBox(shot.box), missing: list(shot.missing, 50).flatMap((x) => some(x, 300) ?? []) } };
    }
    case "failed": return { type: "failed", id, error: text(m.error, 500) || "It didn't work." };
    default: return undefined;
  }
}

/** For the page. */
export function readToPage(raw: unknown): ToPage | undefined {
  const m = open(raw);
  if (!m) return undefined;
  switch (m.type) {
    case "hello": case "cancel": case "errors": case "clear": case "reload": case "back": case "forward": return { type: m.type };
    case "pick": return { type: "pick", id: count(m.id) };
    case "capture": {
      const selector = object(m.of)?.selector;
      const of = typeof selector === "string" ? { selector: selector.slice(0, 2000) } : one(m.of, ["view", "picked"] as const);
      return of && { type: "capture", id: count(m.id), of };
    }
    case "go": return typeof m.url === "string" ? { type: "go", url: m.url.slice(0, 8000) } : undefined;
    default: return undefined;
  }
}
