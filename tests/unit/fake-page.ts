import { afterAll, afterEach, beforeEach, jest } from "bun:test";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

/**
 * A page to use a component in: to type, press keys and click, and to let time
 * go by. fake-store.ts is enough for what a component shows when it is first
 * drawn; this is for what it does after that.
 *
 *     standIn({ useApp: () => state });
 *     const page = openPage();
 *     const { Palette } = await import("../../src/web/palette.tsx");
 *
 *     await page.show(() => <Palette onClose={close} onNew={none} />);
 *     await page.type(page.get("input"), "dark");
 *     await page.press("Enter");
 *
 * It is no browser. It has the elements React makes, their events and simple
 * selectors, but no layout and no styles: whether something can be seen is for
 * a screenshot. What a browser does by itself is only there as far as a test
 * needed it: Escape cancels the dialog on top, and a submit button submits.
 */

// ── Selectors ────────────────────────────────────────────────────────────

/** Cuts at a character, but not inside of brackets. */
function cut(text: string, at: RegExp): string[] {
  const parts = [""];
  let depth = 0;
  for (const c of text) {
    if ("([".includes(c)) depth++;
    if (")]".includes(c)) depth--;
    if (!depth && at.test(c)) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** One element's part of a selector: a name, classes, attributes, `:is()` and `:not()`. */
function isOne(el: FakeElement, one: string): boolean {
  let rest = one;
  while (rest) {
    const m = /^(?:(\*|[\w-]+)|\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:(\^?=)["']?([^"'\]]*)["']?)?\])/.exec(rest);
    if (m) {
      const [all, tag, cls, id, attr, how, value] = m;
      const has = attr === undefined ? null : attr === "open" && el instanceof FakeDialog ? (el.open ? "" : null) : el.getAttribute(attr);
      if (tag && tag !== "*" && tag !== el.localName) return false;
      if (cls && !el.classList.contains(cls)) return false;
      if (id && el.id !== id) return false;
      if (attr && (has === null || (how === "=" && has !== value) || (how === "^=" && !has.startsWith(value!)))) return false;
      rest = rest.slice(all.length);
      continue;
    }
    const pseudo = /^:(is|not|disabled)\b/.exec(rest);
    if (!pseudo) throw new Error(`fake-page.ts doesn't know the selector "${rest}"`);
    if (pseudo[1] === "disabled") {
      if (el.getAttribute("disabled") === null) return false;
      rest = rest.slice(9);
      continue;
    }
    const from = pseudo[0].length;
    let end = from;
    let depth = 0;
    do { if (rest[end] === "(") depth++; if (rest[end] === ")") depth--; end++; } while (depth && end < rest.length);
    if (isAny(el, rest.slice(from + 1, end - 1)) !== (pseudo[1] === "is")) return false;
    rest = rest.slice(end);
  }
  return true;
}

function isChain(el: FakeElement, steps: string[]): boolean {
  const last = steps.at(-1)!;
  if (!isOne(el, last)) return false;
  if (steps.length === 1) return true;
  const direct = steps.at(-2) === ">";
  const before = steps.slice(0, direct ? -2 : -1);
  for (let up = el.parentElement; up; up = direct ? null : up.parentElement) if (isChain(up, before)) return true;
  return false;
}

function isAny(el: FakeElement, selector: string): boolean {
  return cut(selector, /,/).some((s) => isChain(el, cut(s, /\s/)));
}

// ── Events ───────────────────────────────────────────────────────────────

type Listener = ((e: FakeEvent) => void) | { handleEvent(e: FakeEvent): void };

class FakeEvent {
  target: unknown = null;
  currentTarget: unknown = null;
  defaultPrevented = false;
  cancelBubble = false;
  eventPhase = 0;
  readonly timeStamp = Date.now();
  readonly bubbles: boolean;
  constructor(readonly type: string, { bubbles = true, ...rest }: Record<string, unknown> & { bubbles?: boolean } = {}) {
    this.bubbles = bubbles;
    Object.assign(this, rest);
  }
  preventDefault(): void { this.defaultPrevented = true; }
  stopPropagation(): void { this.cancelBubble = true; }
}

class FakeTarget {
  private readonly heard: { type: string; run: Listener; capture: boolean }[] = [];
  addEventListener(type: string, run: Listener, how?: boolean | { capture?: boolean }): void {
    const capture = typeof how === "object" ? !!how.capture : !!how;
    if (!this.heard.some((h) => h.type === type && h.run === run && h.capture === capture)) this.heard.push({ type, run, capture });
  }
  removeEventListener(type: string, run: Listener, how?: boolean | { capture?: boolean }): void {
    const capture = typeof how === "object" ? !!how.capture : !!how;
    const at = this.heard.findIndex((h) => h.type === type && h.run === run && h.capture === capture);
    if (at >= 0) this.heard.splice(at, 1);
  }
  /** How many listen, to see that nothing is left behind. */
  hearing(type: string): number { return this.heard.filter((h) => h.type === type).length; }
  hear(e: FakeEvent, capture: boolean): void {
    e.currentTarget = this;
    for (const h of this.heard.filter((h) => h.type === e.type && h.capture === capture)) typeof h.run === "function" ? h.run.call(this, e) : h.run.handleEvent(e);
  }
}

// ── The tree ─────────────────────────────────────────────────────────────

class FakeNode extends FakeTarget {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  constructor(readonly nodeType: number, readonly nodeName: string, readonly ownerDocument: FakeDocument | null) {
    super();
    // A test that fails prints what it compared. Through React's own notes on an element that would be the whole page and
    // all of its state, which takes minutes. So there is nothing in one to print; compare them with toBe, not toEqual.
    return new Proxy(this, { ownKeys: () => [] });
  }
  [Symbol.for("nodejs.util.inspect.custom")](): string { return `<${this.nodeName.toLowerCase()}> ${this.textContent}`; }
  get parentElement(): FakeElement | null { return this.parentNode instanceof FakeElement ? this.parentNode : null; }
  get firstChild(): FakeNode | null { return this.childNodes[0] ?? null; }
  get lastChild(): FakeNode | null { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): FakeNode | null { const all = this.parentNode?.childNodes; return all?.[all.indexOf(this) + 1] ?? null; }
  get isConnected(): boolean { return !!this.ownerDocument?.contains(this); }
  get textContent(): string { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(text: string) {
    for (const c of [...this.childNodes]) c.remove();
    if (text) this.appendChild(new FakeText(text, this.ownerDocument));
  }
  contains(other: FakeNode | null): boolean {
    for (let n = other; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  getRootNode(): FakeNode { let n: FakeNode = this; while (n.parentNode) n = n.parentNode; return n; }
  appendChild<T extends FakeNode>(child: T): T { return this.insertBefore(child, null); }
  insertBefore<T extends FakeNode>(child: T, before: FakeNode | null): T {
    child.remove();
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    if (at < 0) throw new Error("the node to insert before isn't in here");
    this.childNodes.splice(at, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild<T extends FakeNode>(child: T): T {
    const at = this.childNodes.indexOf(child);
    if (at < 0) throw new Error("the node to remove isn't in here");
    // As in a browser, the keyboard goes back to the page when what had it is taken away.
    const doc = this.ownerDocument;
    if (doc && child.contains(doc.activeElement)) doc.activeElement = doc.body;
    this.childNodes.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  remove(): void { this.parentNode?.removeChild(this); }
  /** The event at this node, and at everything around it if it bubbles. False if something prevented what the browser would do. */
  dispatchEvent(e: FakeEvent): boolean {
    e.target = this;
    const path: FakeTarget[] = [];
    for (let n: FakeNode | null = this; n; n = n.parentNode) path.push(n);
    if (this.isConnected) path.push(this.ownerDocument!.defaultView as unknown as FakeTarget);
    const go = (at: FakeTarget, capture: boolean) => { if (!e.cancelBubble) at.hear(e, capture); };
    for (const at of path.toReversed()) go(at, true);
    for (const at of e.bubbles ? path : path.slice(0, 1)) go(at, false);
    e.currentTarget = null;
    return !e.defaultPrevented;
  }
  querySelectorAll(selector: string): FakeElement[] {
    return this.childNodes.flatMap((c) => (c instanceof FakeElement ? [...(isAny(c, selector) ? [c] : []), ...c.querySelectorAll(selector)] : []));
  }
  querySelector(selector: string): FakeElement | null { return this.querySelectorAll(selector)[0] ?? null; }
}

class FakeText extends FakeNode {
  constructor(public nodeValue: string, doc: FakeDocument | null) { super(3, "#text", doc); }
  get data(): string { return this.nodeValue; }
  set data(text: string) { this.nodeValue = text; }
  override get textContent(): string { return this.nodeValue; }
  override set textContent(text: string) { this.nodeValue = text; }
}

const nothing = () => {};

export class FakeElement extends FakeNode {
  private readonly attributes = new Map<string, string>();
  readonly style: Record<string, unknown> = { setProperty(this: Record<string, unknown>, name: string, value: string) { this[name] = value; } };
  scrollTop = 0;
  scrollLeft = 0;
  /** Nothing is laid out, so everything is as big as nothing. */
  readonly scrollHeight = 0;
  readonly offsetHeight = 0;
  readonly offsetWidth = 0;
  readonly clientHeight = 0;
  readonly clientWidth = 0;
  constructor(readonly localName: string, doc: FakeDocument, readonly namespaceURI = "http://www.w3.org/1999/xhtml") { super(1, localName.toUpperCase(), doc); }
  get tagName(): string { return this.nodeName; }
  get children(): FakeElement[] { return this.childNodes.filter((c) => c instanceof FakeElement); }
  get id(): string { return this.getAttribute("id") ?? ""; }
  get className(): string { return this.getAttribute("class") ?? ""; }
  /** To read only, and for names of one word. */
  get dataset(): Record<string, string> { return Object.fromEntries([...this.attributes].filter(([name]) => name.startsWith("data-")).map(([name, value]) => [name.slice(5), value])); }
  get disabled(): boolean { return this.hasAttribute("disabled"); }
  get classList() {
    const now = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (name: string) => now().includes(name),
      add: (name: string) => this.setAttribute("class", [...new Set([...now(), name])].join(" ")),
      remove: (name: string) => this.setAttribute("class", now().filter((n) => n !== name).join(" ")),
    };
  }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string): boolean { return this.attributes.has(name); }
  setAttribute(name: string, value: unknown): void { this.attributes.set(name, String(value)); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  matches(selector: string): boolean { return isAny(this, selector); }
  closest(selector: string): FakeElement | null { return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null); }
  focus(): void {
    const doc = this.ownerDocument!;
    if (doc.activeElement === this || !this.isConnected || this.disabled) return;
    const before = doc.activeElement;
    doc.activeElement = this;
    if (before !== doc.body) { before.dispatchEvent(new FakeEvent("blur", { bubbles: false })); before.dispatchEvent(new FakeEvent("focusout", { relatedTarget: this })); }
    this.dispatchEvent(new FakeEvent("focus", { bubbles: false }));
    this.dispatchEvent(new FakeEvent("focusin", { relatedTarget: before }));
  }
  blur(): void {
    if (this.ownerDocument!.activeElement !== this) return;
    this.ownerDocument!.activeElement = this.ownerDocument!.body;
    this.dispatchEvent(new FakeEvent("focusout"));
  }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  scrollIntoView = nothing;
  scrollTo = nothing;
  showPopover = nothing;
}

/** What is written in, with its selection. React follows `value` where the class has it. */
class FakeField extends FakeElement {
  protected written = "";
  type = "text";
  name = "";
  selectionStart = 0;
  selectionEnd = 0;
  get value(): string { return this.written; }
  set value(text: string) {
    if (this.written === String(text)) return;
    this.written = String(text);
    this.selectionStart = this.selectionEnd = this.written.length;
  }
  setSelectionRange(from: number, to: number): void { this.selectionStart = from; this.selectionEnd = to; }
  select(): void { this.setSelectionRange(0, this.written.length); }
}
class FakeSelect extends FakeField {
  get options() { return this.querySelectorAll("option"); }
}

class FakeInput extends FakeField {
  defaultValue = "";
  override get value(): string { return super.value; }
  override set value(text: string) { super.value = text; }
}
class FakeTextArea extends FakeField {
  override type = "textarea";
  override get value(): string { return super.value; }
  override set value(text: string) { super.value = text; }
  get defaultValue(): string { return this.textContent; }
  set defaultValue(text: string) { this.textContent = text; }
}
class FakeDialog extends FakeElement {
  open = false;
  showModal(): void { this.open = true; }
  close(): void { this.open = false; }
}
class FakeFrame extends FakeElement {}

const CLASSES: Record<string, new (name: string, doc: FakeDocument) => FakeElement> = { select: FakeSelect, input: FakeInput, textarea: FakeTextArea, dialog: FakeDialog, iframe: FakeFrame };

class FakeDocument extends FakeNode {
  hidden = false;
  /** By this React sees that typing is told with `input`, and not in the way of old browsers. */
  readonly oninput = null;
  title = "";
  readonly fonts = { ready: Promise.resolve() };
  readonly documentElement: FakeElement;
  readonly body: FakeElement;
  activeElement: FakeElement;
  override readonly ownerDocument = this as never;
  constructor(readonly defaultView: object) {
    super(9, "#document", null);
    this.documentElement = this.appendChild(this.createElement("html"));
    this.body = this.documentElement.appendChild(this.createElement("body"));
    this.activeElement = this.body;
  }
  createElement(name: string): FakeElement { return new (CLASSES[name] ?? FakeElement)(name, this); }
  createElementNS(space: string, name: string): FakeElement { return new FakeElement(name, this, space); }
  createTextNode(text: string): FakeText { return new FakeText(text, this); }
  getElementById(id: string): FakeElement | null { return this.querySelector(`#${id}`); }
  hasFocus(): boolean { return true; }
}

// ── Using it ─────────────────────────────────────────────────────────────

/** Where the time of a page starts. */
export const NOON = Date.UTC(2026, 0, 5, 12);

type Keys = { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean };
const NO_KEYS = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
/** What stands for the browser. Each is put back when the file is done, since other files run in the same process. */
const globals = (window: FakeTarget, document: FakeDocument) => ({
  window: globalThis, document, Node: FakeNode, Element: FakeElement, HTMLElement: FakeElement, HTMLIFrameElement: FakeFrame,
  addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window),
  location: { hash: "#/", hostname: "localhost", host: "localhost", protocol: "http:", pathname: "/", origin: "http://localhost" },
  history: { state: null as unknown, replaceState(state: unknown) { this.state = state; } },
  innerWidth: 1440, innerHeight: 900,
  matchMedia: () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }),
  ResizeObserver: class { observe = nothing; disconnect = nothing; },
  requestAnimationFrame: () => 0, cancelAnimationFrame: nothing,
  IS_REACT_ACT_ENVIRONMENT: true,
});

/** For the whole of a test file, called once at its top. The time stands still at NOON, and goes on with `pass`. */
export function openPage() {
  const window = new FakeTarget();
  const document = new FakeDocument(window);
  // What React asks the page's own window for.
  Object.assign(window, { document, HTMLIFrameElement: FakeFrame });
  const before = new Map<string, PropertyDescriptor | undefined>();
  /** Something else a component asks the browser for, until the file is done. */
  const give = (name: string, value: unknown) => {
    if (!before.has(name)) before.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  };
  for (const [name, value] of Object.entries(globals(window, document))) give(name, value);

  let root: Root | undefined;
  let content: (() => ReactNode) | undefined;
  let act: typeof import("react").act;

  /** Does something, and waits until React has drawn what comes of it, also of the answers of a stand-in for the server. */
  const does = async (what: () => void) => { await act(async () => { what(); for (let i = 0; i < 10; i++) await Promise.resolve(); }); };
  const close = async () => { if (root) await does(() => root!.unmount()); root = undefined; document.body.textContent = ""; };

  beforeEach(() => { jest.useFakeTimers({ now: NOON }); location.hash = "#/"; document.hidden = false; });
  afterEach(async () => { await close(); jest.useRealTimers(); });
  afterAll(() => { for (const [name, was] of before) if (was) Object.defineProperty(globalThis, name, was); else Reflect.deleteProperty(globalThis, name); });

  const all = (selector: string) => document.querySelectorAll(selector);
  const get = (selector: string): FakeElement => {
    const found = all(selector);
    if (found.length !== 1) throw new Error(`${found.length} elements are "${selector}", not one, in: ${document.body.textContent.slice(0, 600)}`);
    return found[0]!;
  };
  /** What a button is called: by its label, or else by what is written on it. Of a row with a note, the name alone will do. */
  const called = (el: FakeElement) => [el.getAttribute("aria-label") ?? el.textContent, el.querySelector("b")?.textContent];
  const buttons = (name: string) => all("button").filter((b) => called(b).includes(name));
  const button = (name: string): FakeElement => {
    const found = buttons(name);
    if (found.length !== 1) throw new Error(`${found.length} buttons are called "${name}", not one, of: ${all("button").map((b) => called(b)[0]).join(" | ").slice(0, 1200)}`);
    return found[0]!;
  };

  return {
    document, give, all, get, button, buttons, close,
    /** Everything that is written on it. */
    text: () => document.body.textContent,
    /** What a field has selected in it. */
    selected: (el: FakeElement) => { const { value, selectionStart, selectionEnd } = el as FakeField; return value.slice(selectionStart, selectionEnd); },
    /** Puts something on the page, in place of what was there. */
    async show(what: () => ReactNode): Promise<void> {
      await close();
      // Only now, since React looks for a browser when it is loaded.
      ({ act } = await import("react"));
      const { createRoot } = await import("react-dom/client");
      const holder = document.body.appendChild(document.createElement("div"));
      root = createRoot(holder as unknown as HTMLElement);
      content = what;
      await does(() => root!.render(what()));
    },
    /** Draws the same again, after a test has changed the state it is drawn from. */
    redraw: () => does(() => root!.render(content!())),
    async click(el: FakeElement): Promise<void> {
      if (el.disabled) return;
      await does(() => {
        el.focus();
        const form = el.getAttribute("type") === "submit" && el.closest("form");
        if (el.dispatchEvent(new FakeEvent("click", { button: 0, detail: 1, ...NO_KEYS })) && form) form.dispatchEvent(new FakeEvent("submit"));
      });
    },
    /** Moves the pointer onto it. */
    point: (el: FakeElement) => does(() => void el.dispatchEvent(new FakeEvent("pointermove", { pointerType: "mouse", ...NO_KEYS }))),
    /** Writes this in a field, in place of what it has. */
    type: (el: FakeElement, text: string) => does(() => {
      el.focus();
      // Past React, which follows what is written to the element itself.
      if (el instanceof FakeSelect) el.value = text;
      else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, text);
      el.dispatchEvent(new FakeEvent(el instanceof FakeSelect ? "change" : "input"));
    }),
    /** A key, where the keyboard is. False if somebody took it, so that the browser does nothing with it. */
    async press(key: string, held: Keys = {}): Promise<boolean> {
      let free = true;
      await does(() => {
        free = document.activeElement.dispatchEvent(new FakeEvent("keydown", { key, code: key, isComposing: false, ...NO_KEYS, ...held }));
        if (key === "Escape" && free) document.querySelectorAll("dialog[open]").at(-1)?.dispatchEvent(new FakeEvent("cancel", { bubbles: false }));
      });
      return free;
    },
    /** Something that the browser says of the whole page, like `visibilitychange`. */
    tell: (type: string) => does(() => void document.dispatchEvent(new FakeEvent(type))),
    /** Lets time go by, with every timer that is due in it. What changes is drawn at least once a second, as it would be. */
    async pass(ms: number): Promise<void> {
      let left = ms;
      do { const step = Math.min(left, 1000); await does(() => void jest.advanceTimersByTime(step)); left -= step; } while (left > 0);
    },
  };
}
