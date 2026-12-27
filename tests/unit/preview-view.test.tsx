import { standIn } from "./fake-store.ts";
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { button, withView } from "./view-dom.ts";
import type { Workspace } from "../../src/shared/types.ts";
import type { Pick } from "../../src/web/views/preview/message.ts";
import type { PickedElement, PreviewControls, PreviewError } from "../../src/web/preview-bridge.ts";

// The state, the server and the page behind the bridge are stand-ins.
let state: Record<string, unknown>;
let stored: Record<string, unknown>;
let page: PreviewControls;
/** What is different about the page at an origin, for two at once. */
let beside: Record<string, Partial<PreviewControls>> = {};
let hostname = "localhost";
let rpcs: (method: string, params?: unknown) => Promise<unknown> = async () => ({});
let notices: { text: string; undo?: () => void }[] = [];
const before = Object.getOwnPropertyDescriptor(globalThis, "location");
afterAll(() => { if (before) Object.defineProperty(globalThis, "location", before); else Reflect.deleteProperty(globalThis, "location"); });
Object.defineProperty(globalThis, "location", { value: { get hostname() { return hostname; } }, configurable: true });
standIn({
  rpc: (method: string, params?: unknown) => rpcs(method, params),
  attempt: async (job: () => Promise<unknown>) => { try { return { ok: true, value: await job() }; } catch { return { ok: false }; } },
  useApp: () => state, ago: () => "5m",
  toast: (text: string, opts?: { action?: { run(): void } }) => { notices.push({ text, undo: opts?.action?.run }); },
  saveStored: (key: string, value: unknown) => { stored[key] = value; },
  loadStored: (key: string, fallback: unknown) => stored[key] ?? fallback,
  useStored: (key: string, fallback: unknown) => { const [value, set] = useState(stored[key] ?? fallback); return [value, (next: unknown) => { stored[key] = next; set(next); }]; },
});
// All of the rest stays what it is, for the test of the bridge itself.
const bridge = { ...(await import("../../src/web/preview-bridge.ts")) };
mock.module("../../src/web/preview-bridge.ts", () => ({ ...bridge, usePreviewBridge: (_: unknown, origin: string) => ({ ...page, ...(beside[origin] ?? {}) }) }));

const { Preview } = await import("../../src/web/views/preview.tsx");
const { ErrorsPanel } = await import("../../src/web/views/preview/errors-panel.tsx");
const { current, signOf, withLoad } = await import("../../src/web/views/preview/errors.ts");
const { elsewhereText, errorsMessage, merged } = await import("../../src/web/views/preview/message.ts");
const { PickTray, usePicks } = await import("../../src/web/views/preview/picks.tsx");

const w = { id: "w1", name: "api", state: "running", agent: { state: "idle", since: 1 }, terminals: [], ports: [] } as unknown as Workspace;
const ORIGIN = "http://localhost:40981";
const error = (over: Partial<PreviewError> = {}): PreviewError => ({ id: 1, kind: "error", level: "error", message: "it broke", page: `${ORIGIN}/`, count: 1, first: 1000, last: 1000, ...over });
const element: PickedElement = { selector: "main > b", tag: "b", classes: [], text: "<script>x</script>", html: "<b></b>", box: { x: 0, y: 0, width: 10, height: 20 }, styles: { color: "red" }, url: `${ORIGIN}/`, source: { file: "src/a.tsx", line: 3, components: ["Price"], by: "react" } };
const say = { now: true, label: "Send" as const, placeholder: "", send: async () => true };
const here = { port: 5173, origins: [ORIGIN] };
const places = { find: async () => undefined };
const none = () => {};
const plain = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "");
const show = () => plain(renderToStaticMarkup(<Preview w={w} port={5173} />));

beforeEach(() => {
  hostname = "localhost";
  stored = {};
  notices = [];
  rpcs = async () => ({});
  beside = {};
  state = { workspaces: [], templates: [], commands: [], projects: [], queued: { w1: { items: [], ready: true } }, forwards: [{ workspaceId: "w1", port: 5173, localPort: 40002 }], previews: [{ workspaceId: "w1", port: 5173, url: `${ORIGIN}/`, origin: ORIGIN }] };
  page = { connected: true, picking: false, errors: [], load: { id: "a", url: `${ORIGIN}/`, at: 1000 }, location: { url: `${ORIGIN}/cart?a=1`, title: "Cart", canGoBack: true, canGoForward: false }, pick: async () => undefined, cancelPick: none, capture: async () => { throw new Error("no"); }, clearErrors: none, navigate: () => true, reload: none, back: none, forward: none };
});

test("the toolbar shows where the page is, and leads to the plain port in a browser tab", () => {
  const html = show();
  expect(html).toContain('value="/cart?a=1"');
  expect(html).toContain(">Cart</span>");
  expect(html).toContain('href="http://localhost:40002/cart?a=1"');
  expect(html).toContain(`src="${ORIGIN}/"`);
  expect(html).toMatch(/aria-label="Forward"[^>]*disabled/);
  expect(html).not.toMatch(/aria-label="Back"[^>]*disabled/);
  expect(html).toContain('aria-label="Errors of the page: No errors"');
});

test("errors are counted in the toolbar, and picking says how it is done", () => {
  page = { ...page, picking: true, errors: [error(), error({ id: 2, level: "warning", kind: "console" })] };
  const html = show();
  expect(html).toContain('aria-label="Errors of the page: 1 error, 1 warning"');
  expect(html).toContain("Escape stops.");
  expect(html).toMatch(/aria-label="Stop picking"[^>]*aria-pressed="true"/);
});

test("while the page doesn't answer, there is nothing to pick and nothing is claimed about errors", () => {
  page = { ...page, connected: false, location: undefined };
  stored["preview.w1.5173.path"] = "/kept";
  const html = show();
  expect(html).toMatch(/aria-label="Pick an element"[^>]*disabled/);
  expect(html).toContain("Errors can&#x27;t be seen");
  expect(html).toContain(`src="${ORIGIN}/kept"`);
});

test("without an address yet it says what it waits for, and from elsewhere why there is none", () => {
  state = { ...state, forwards: [], previews: [] };
  expect(show()).toContain("Opening port 5173");
  hostname = "10.0.0.5";
  expect(show()).toContain("Not from this computer");
});

const panel = (errors: PreviewError[], over: object = {}) => plain(renderToStaticMarkup(<ErrorsPanel {...{ w, here, places, say }} loads={[{ id: "a", url: `${ORIGIN}/`, at: 1000, errors }]} keep onKeep={none} sentAt={() => undefined} off={false} telling={false} onTelling={none} onSend={async () => {}} onClear={none} onClose={none} {...over} />));

test("the panel lists errors with kind, count and time, and passing them on by itself is off", () => {
  const html = panel([error({ count: 12, message: `at ${ORIGIN}/x <img src=x onerror=alert(1)>` }), error({ id: 2, kind: "network", message: "GET /a answered 500" })]);
  expect(html).toContain("2 errors");
  expect(html).toContain("Uncaught error");
  expect(html).toContain("Failed request");
  expect(html).toContain('aria-label="12 times"');
  expect(html).toContain("http://localhost:5173/x &lt;img");
  expect(html).toContain("Send 2 errors");
  expect(html).toMatch(/role="switch" aria-checked="false"/);
});

test("the panel filters by kind, and says why it is empty", () => {
  const errors = [error(), error({ id: 2, kind: "network", message: "GET /a answered 500" })];
  const html = panel(errors, { first: "request" });
  expect(html).toContain("GET /a answered 500");
  expect(html).not.toContain("it broke");
  expect(html).toContain("Send 1 error<");
  expect(panel(errors, { first: "rejection" })).toContain("None of this kind.");
  expect(panel([])).toContain("None on this page.");
  expect(panel([], { off: true })).toContain("can&#x27;t be seen from here");
});

const tray = (notes: string[], over: object = {}) => plain(renderToStaticMarkup(<PickTray {...{ w, here, places, say }} picks={{ all: notes.map((note, i) => ({ id: String(i), element, note })), add: () => "", picture: none, write: none, remove: () => none, clear: () => none, sent: () => false }} canPick onPick={none} onSend={async () => {}} onClose={none} {...over} />));

test("a card says what was picked, as text, and nothing goes out without a word about it", () => {
  const html = tray([""]);
  expect(html).toContain("1 element picked");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("src/a.tsx:3");
  expect(html).toContain("Price");
  expect(html).toContain("10 × 20");
  expect(html).toMatch(/<button[^>]*primary[^>]*disabled[^>]*>Send to the agent/);
  expect(tray(["", "bigger"])).not.toMatch(/<button[^>]*primary[^>]*disabled/);
  expect(tray(["bigger"], { say: { ...say, now: false } })).toContain("Queue for the agent");
  expect(tray([])).toContain("Pick an element on the page");
});

describe("writing about picks, and taking them back", () => {
  let sent = 0;
  const picks = (...notes: string[]): Pick[] => notes.map((note, i) => ({ id: `p${i}`, element: { ...element, text: `no ${i}`, source: undefined }, note }));
  function Tray({ now = true }: { now?: boolean }) {
    const all = usePicks("tray");
    return <PickTray {...{ w, here, places }} say={{ ...say, now }} picks={all} canPick onPick={none} onSend={async () => { sent++; }} onClose={none} />;
  }
  const within = (notes: string[], check: (host: HTMLElement, press: (at: number, init?: KeyboardEventInit) => Promise<KeyboardEvent>, win: Window & typeof globalThis) => Promise<void>) => {
    sent = 0;
    stored.tray = picks(...notes);
    return withView(<Tray />, (host, win) => check(host, async (at, init) => {
      const area = host.querySelectorAll("textarea")[at]!;
      const e = new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init });
      await act(async () => { area.focus(); area.dispatchEvent(e); });
      return e;
    }, win));
  };
  const primary = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(".preview-foot .primary")!;
  const notesIn = (host: HTMLElement) => [...host.querySelectorAll("textarea")].map((a) => a.value);

  test("Enter goes to the next note, and from the last to the button that sends", () => within(["bigger", "red"], async (host, press, win) => {
    expect((await press(0)).defaultPrevented).toBe(true);
    expect(win.document.activeElement).toBe(host.querySelectorAll("textarea")[1]!);
    await press(1);
    expect(win.document.activeElement).toBe(primary(host));
    // A new line is the text's own.
    expect((await press(0, { shiftKey: true })).defaultPrevented).toBe(false);
    expect((await press(0, { isComposing: true })).defaultPrevented).toBe(false);
    expect(win.document.activeElement).toBe(host.querySelectorAll("textarea")[0]!);
    expect(sent).toBe(0);
  }));

  test("the send key sends all, from any note, once there is a word", async () => {
    await within(["bigger", ""], async (host, press) => {
      await press(0, { ctrlKey: true });
      expect(sent).toBe(1);
      await press(1, { metaKey: true });
      expect(sent).toBe(2);
      expect(primary(host).getAttribute("data-tip")).toBe("Send all  Ctrl+Enter");
    });
    await within(["", " "], async (_, press) => { await press(0, { ctrlKey: true }); expect(sent).toBe(0); });
  });

  test("the button names the picks without a note", () => {
    const words = (notes: string[], now = true) => { stored.tray = picks(...notes); return /primary[^>]*>([^<]*)</.exec(plain(renderToStaticMarkup(<Tray now={now} />)))![1]; };
    expect(words(["bigger", ""])).toBe("Send 2 picks, 1 without a note");
    expect(words(["", "bigger", " "], false)).toBe("Queue 3 picks, 2 without a note");
    expect(words(["bigger", "red"])).toBe("Send to the agent");
    expect(words([""])).toBe("Send to the agent");
  });

  test("Clear can be undone, with the notes", () => within(["bigger", "red"], async (host) => {
    await act(async () => button(host, "Clear").click());
    expect(notesIn(host)).toEqual([]);
    expect(stored.tray).toEqual([]);
    expect(notices.map((n) => n.text)).toEqual(["Cleared 2 picks"]);
    await act(async () => notices[0]!.undo!());
    expect(notesIn(host)).toEqual(["bigger", "red"]);
    expect(stored.tray).toEqual(picks("bigger", "red"));
  }));

  test("one that was removed goes back to its place", () => within(["bigger", "red", "round"], async (host) => {
    await act(async () => button(host, "Remove b “no 0”").click());
    await act(async () => button(host, "Remove b “no 1”").click());
    expect(notesIn(host)).toEqual(["round"]);
    expect(notices.map((n) => n.text)).toEqual(["Removed b “no 0”", "Removed b “no 1”"]);
    await act(async () => notices[1]!.undo!());
    expect(notesIn(host)).toEqual(["red", "round"]);
    await act(async () => notices[0]!.undo!());
    expect(notesIn(host)).toEqual(["bigger", "red", "round"]);
  }));

  test("Undo works when the tray is no longer shown", async () => {
    await within(["bigger"], async (host) => { await act(async () => button(host, "Clear").click()); });
    notices[0]!.undo!();
    expect(stored.tray).toEqual(picks("bigger"));
    await withView(<Tray />, async (host) => { expect(notesIn(host)).toEqual(["bigger"]); });
  });

  test("more than fit in one message aren't sent in part", () => within(Array(11).fill("x"), async (host, press) => {
    expect(primary(host).disabled).toBe(true);
    expect(host.textContent).toContain("Only 10 fit in one message. Remove 1 first.");
    await press(0, { ctrlKey: true });
    expect(sent).toBe(0);
  }));
});

describe("sending picks takes what went out, and only that", () => {
  const KEY = "preview.w1.5173.picks";
  const pick = (id: string, note: string): Pick => ({ id, note, element: { ...element, text: `no ${id}`, source: undefined } });
  const left = () => (stored[KEY] as Pick[]).map((p) => [p.element.text, p.note]);
  const press = (host: HTMLElement, label: string) => act(async () => button(host, label).click());
  /** The message is on its way until `arrive`. */
  const sending = async (picks: Pick[], check: (host: HTMLElement, win: Window & typeof globalThis, send: () => Promise<void>, arrive: () => Promise<void>) => Promise<void>) => {
    stored[KEY] = picks;
    let done = () => {};
    const messages: string[] = [];
    rpcs = (method, params) => method === "queue.send" ? new Promise((resolve) => { messages.push((params as { text: string }).text); done = () => resolve({}); }) : Promise.resolve({});
    page = { ...page, pick: async () => ({ ...element, text: "no new", source: undefined }) };
    await withView(<Preview w={w} port={5173} />, async (host, win) => {
      await act(async () => host.querySelector<HTMLButtonElement>('[data-tip="What you picked"]')!.click());
      await check(host, win, async () => { await press(host, "Send to the agent"); expect(messages).toHaveLength(1); }, () => act(async () => done()));
    });
  };
  const trayIn = (host: HTMLElement) => host.querySelector('[aria-label="Picked elements"]');

  test("all of them when nothing else happened, and the tray closes", () => sending([pick("a", "bigger")], async (host, _, send, arrive) => {
    await send();
    expect(left()).toHaveLength(1);
    await arrive();
    expect(left()).toEqual([]);
    expect(trayIn(host)).toBeNull();
  }));

  test("one that was picked meanwhile stays, with the tray", () => sending([pick("a", "bigger")], async (host, _, send, arrive) => {
    await send();
    await press(host, "Pick another");
    await arrive();
    expect(left()).toEqual([["no new", ""]]);
    expect(trayIn(host)).not.toBeNull();
  }));

  test("one that Undo brought back meanwhile stays", () => sending([pick("a", "bigger"), pick("b", "bigger")], async (host, _, send, arrive) => {
    await press(host, "Remove b “no a”");
    await send();
    await act(async () => notices[0]!.undo!());
    await arrive();
    expect(left()).toEqual([["no a", "bigger"]]);
  }));

  test("one whose note was changed meanwhile stays", () => sending([pick("a", "bigger"), pick("b", "red")], async (host, win, send, arrive) => {
    await send();
    const area = host.querySelectorAll("textarea")[1]!;
    // React was loaded without a page, so it looks for what was typed when a key goes up in the box that has the focus.
    await act(async () => area.focus());
    await act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value")!.set!.call(area, "red, and round");
      area.dispatchEvent(new win.KeyboardEvent("keyup", { key: "d", bubbles: true }));
    });
    expect(left()[1]).toEqual(["no b", "red, and round"]);
    await arrive();
    expect(left()).toEqual([["no b", "red, and round"]]);
  }));
});

test("of two previews side by side, the one a shortcut was pressed in takes it", async () => {
  const second = "http://localhost:40982";
  const picked: string[] = [];
  const counts = (name: string) => ({ pick: async () => { picked.push(name); return undefined; } });
  beside = { [ORIGIN]: counts("first"), [second]: counts("second") };
  state = { ...state, forwards: [], previews: [{ workspaceId: "w1", port: 5173, url: "", origin: ORIGIN }, { workspaceId: "w1", port: 5174, url: "", origin: second }] };
  await withView(<><Preview w={w} port={5173} /><Preview w={w} port={5174} /></>, async (host, win) => {
    const press = (on: Element) => act(async () => { on.dispatchEvent(new win.KeyboardEvent("keydown", { code: "KeyB", ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); });
    await press(host.querySelectorAll("iframe")[1]!);
    await press(host.querySelectorAll("iframe")[0]!);
    // Elsewhere in the window: the first.
    await press(win.document.body);
    expect(picked).toEqual(["second", "first", "first"]);
  });
});

describe("the errors of several loads", () => {
  const PAGES = { cart: { id: "a", url: `${ORIGIN}/cart`, at: 1000 }, done: { id: "b", url: `${ORIGIN}/done`, at: 2000 }, home: { id: "c", url: `${ORIGIN}/`, at: 3000 } };
  /** What the script says once the page is loaded. */
  let goTo: (load: keyof typeof PAGES, errors: PreviewError[]) => Promise<void>;
  let cleared = 0;
  function Shown() {
    const [, draw] = useState(0);
    const update = (next: Partial<PreviewControls>) => act(async () => { page = { ...page, ...next }; draw((n) => n + 1); });
    goTo = (load, errors) => update({ load: PAGES[load], errors });
    page.clearErrors = () => { cleared++; page = { ...page, errors: [] }; draw((n) => n + 1); };
    return <Preview w={w} port={5173} />;
  }
  const broken = (id: number, message: string, over: Partial<PreviewError> = {}) => error({ id, message, last: id, ...over });
  const press = (host: HTMLElement, label: string) => act(async () => button(host, label).click());
  const inToolbar = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('[aria-label^="Errors of the page"]')!;
  const groups = (host: HTMLElement) => [...host.querySelectorAll(".preview-load")].map((g) => ({
    at: g.querySelector(".preview-load-at")!.textContent, open: g.querySelector(".preview-load-head")!.getAttribute("aria-expanded") === "true", errors: [...g.querySelectorAll(".preview-error-text")].map((e) => e.textContent),
  }));
  /** Two on the first page, then one on the next, with the panel open. */
  const two = (check: (host: HTMLElement) => Promise<void>) => withView(<Shown />, async (host) => {
    await goTo("cart", [broken(1, "no cart"), broken(2, "no price")]);
    await goTo("done", [broken(1, "no receipt")]);
    await act(async () => inToolbar(host).click());
    await check(host);
  });

  test("each load is a group with its address, the newest open, and the toolbar counts that one", () => two(async (host) => {
    expect(inToolbar(host).textContent).toBe("1");
    expect(inToolbar(host).getAttribute("data-tip")).toBe("1 error, and 2 from earlier loads");
    expect(groups(host)).toEqual([{ at: "http://localhost:5173/done", open: true, errors: ["no receipt"] }, { at: "http://localhost:5173/cart", open: false, errors: [] }]);
    await act(async () => host.querySelectorAll<HTMLButtonElement>(".preview-load-head")[1]!.click());
    expect(groups(host)[1]).toEqual({ at: "http://localhost:5173/cart", open: true, errors: ["no price", "no cart"] });
    // A page without any is there as well, or the next one would look like the current one.
    await goTo("home", []);
    expect(inToolbar(host).getAttribute("data-tip")).toBe("No errors, and 3 from earlier loads");
    expect(groups(host).map((g) => [g.at, g.open])).toEqual([["http://localhost:5173/", true], ["http://localhost:5173/done", false], ["http://localhost:5173/cart", true]]);
  }));

  test("Clear empties the list, of all loads", () => two(async (host) => {
    cleared = 0;
    await press(host, "Clear");
    expect(cleared).toBe(1);
    expect(groups(host)).toEqual([]);
    expect(inToolbar(host).getAttribute("data-tip")).toBe("No errors");
    await goTo("home", [broken(1, "again")]);
    expect(groups(host).map((g) => g.errors)).toEqual([["again"]]);
  }));

  test("without the switch the list starts over with each load", () => two(async (host) => {
    const keep = button(host, "Keep over loads");
    expect(keep.getAttribute("aria-checked")).toBe("true");
    await act(async () => keep.click());
    expect(groups(host).map((g) => g.errors)).toEqual([["no receipt"]]);
    await goTo("home", [broken(1, "no home")]);
    expect(groups(host).map((g) => g.errors)).toEqual([["no home"]]);
    expect(stored["preview.w1.5173.keep"]).toBe(false);
  }));

  test("the message says where each is from when they are of several addresses", async () => {
    const cart = broken(1, "no cart", { page: PAGES.cart.url });
    expect(errorsMessage([cart, broken(2, "no price", { page: PAGES.cart.url })], here)).not.toContain(", at");
    const text = errorsMessage([cart, broken(1, "no receipt", { page: PAGES.done.url }), broken(2, "no cart", { page: PAGES.done.url })], here);
    expect(text).toContain("1. Uncaught error, 2 times, at `http://localhost:5173/cart` and `http://localhost:5173/done`:");
    expect(text).toContain("2. Uncaught error, at `http://localhost:5173/done`:");
  });
});

describe("what is kept of earlier loads", () => {
  const load = (id: string) => ({ id, url: `${ORIGIN}/${id}`, at: 1 });
  const some = (n: number) => Array.from({ length: n }, (_, i) => error({ id: i + 1, message: `no ${i + 1}` }));

  test("all together no more than one page may have, the oldest go first", () => {
    let loads = withLoad([], { load: load("a"), errors: some(200) }, true, 10);
    loads = withLoad(loads, { load: load("b"), errors: some(150) }, true, 20);
    loads = withLoad(loads, { load: load("c"), errors: some(50) }, true, 30);
    expect(loads.map((l) => [l.id, l.errors.length, l.left])).toEqual([["c", 50, undefined], ["b", 150, 30], ["a", 100, 20]]);
    expect(loads[2]!.errors.at(-1)!.id).toBe(200);
    expect(withLoad(loads, { load: loads[0], errors: loads[0]!.errors }, true)).toBe(loads);
    expect(withLoad(loads, { load: load("d"), errors: some(300) }, true).map((l) => l.id)).toEqual(["d"]);
  });

  test("a page without errors leaves nothing, and one that can't be asked has no errors", () => {
    let loads = withLoad([], { load: load("a"), errors: [] }, true);
    loads = withLoad(loads, { load: load("b"), errors: some(1) }, true);
    expect(loads.map((l) => l.id)).toEqual(["b"]);
    loads = withLoad(loads, { errors: [] }, true, 5);
    expect(loads.map((l) => [l.id, l.left])).toEqual([["b", 5]]);
    expect(withLoad(loads, { errors: [] }, true)).toBe(loads);
    expect(withLoad(loads, { errors: [] }, false)).toEqual([]);
    // It only took long to answer.
    expect(withLoad(loads, { load: load("b"), errors: some(1) }, true).map((l) => [l.id, l.left])).toEqual([["b", undefined]]);
  });

  test("the agent isn't told by itself of what was left before it finished its turn", () => {
    const loads = [{ ...load("c"), errors: [error({ message: "now" })] }, { ...load("b"), left: 30, errors: [error({ message: "right before" })] }, { ...load("a"), left: 20, errors: [error({ message: "mended by now" })] }];
    expect(current(loads, 25).map((e) => e.message)).toEqual(["now", "right before"]);
  });
});

describe("what is counted, and what is sent", () => {
  const warning = (id: number, message: string) => error({ id, level: "warning", kind: "console", message });
  const mixed = [error({ id: 1, message: "one" }), error({ id: 2, message: "two", kind: "console" }), error({ id: 3, message: "three" }), warning(4, "careful")];
  let messages: string[] = [];
  const queue = (ready: boolean) => { state = { ...state, queued: { w1: { items: [], ready } } }; };
  beforeEach(() => {
    messages = [];
    rpcs = async (_, params) => { messages.push((params as { text: string }).text); return {}; };
  });
  const press = (host: ParentNode, label: string) => act(async () => button(host, label).click());
  const toolbar = (host: ParentNode) => host.querySelector<HTMLButtonElement>('[aria-label^="Errors of the page"]')!;
  const primary = (host: ParentNode) => host.querySelector(".preview-foot .primary")?.textContent;
  const row = (host: ParentNode, text: string) => [...host.querySelectorAll(".preview-error")].find((r) => r.querySelector(".preview-error-text")!.textContent === text)!;
  const opened = (errors: PreviewError[], check: (host: HTMLElement) => Promise<void>) => {
    page = { ...page, errors };
    return withView(<Preview w={w} port={5173} />, async (host) => { await act(async () => toolbar(host).click()); await check(host); });
  };

  test("the toolbar's number is of errors, and warnings are only in its tooltip", async () => {
    const seen = (errors: PreviewError[], expected: string[]) => opened(errors, async (host) => {
      const tool = toolbar(host);
      expect([tool.getAttribute("data-tip")!, tool.querySelector("[data-tone]")!.getAttribute("data-tone")!, tool.textContent!]).toEqual(expected);
    });
    await seen(mixed, ["3 errors, 1 warning", "failed", "3"]);
    await seen([mixed[3]!], ["1 warning", "needs", "Errors"]);
    await seen([], ["No errors", "ready", "Errors"]);
  });

  test("the button names what goes: errors, and warnings when a kind with them is picked", () => {
    const words = (over: object = {}) => /btn primary[^>]*>([^<]*)</.exec(panel(mixed, over))?.[1];
    const queued = { say: { ...say, now: false, label: "Queue" } };
    expect(words()).toBe("Send 3 errors");
    expect(words(queued)).toBe("Queue 3 errors");
    expect(words({ ...queued, first: "console" })).toBe("Queue 1 error and 1 warning");
    expect(words({ first: "error" })).toBe("Send 2 errors");
    const but = (...sent: string[]) => ({ ...queued, sentAt: (e: PreviewError) => (sent.includes(e.message) ? 1 : undefined) });
    expect(words(but("one"))).toBe("Queue 2 new errors");
    expect(words({ ...but("two"), first: "console" })).toBe("Queue 1 new warning");
    expect(words(but("one", "two", "three"))).toBeUndefined();
    expect(panel(mixed, but("one", "two", "three"))).toContain("All of these were sent.");
    // One mistake in two loads is one in the message, so the button counts it once.
    expect(words({ loads: ["a", "b"].map((id) => ({ id, url: `${ORIGIN}/`, at: 1, errors: [mixed[0]!], ...(id === "b" ? { left: 2 } : {}) })) })).toBe("Send 1 error");
  });

  test("a warning on its own is no error to send, and can be sent from its row", () => opened([warning(1, "careful")], async (host) => {
    expect(primary(host)).toBeUndefined();
    await act(async () => row(host, "careful").querySelector("button")!.click());
    await press(row(host, "careful"), "Send to the agent");
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("has 1 warning");
  }));

  test("what was sent says so with the time, is skipped by the button for all, and can be sent again", () => opened(mixed, async (host) => {
    await act(async () => row(host, "two").querySelector("button")!.click());
    await press(row(host, "two"), "Send to the agent");
    expect(row(host, "two").querySelector(".preview-error-sent")!.textContent).toBe("Sent 5m");
    expect(host.querySelectorAll(".preview-error-sent")).toHaveLength(1);
    expect(primary(host)).toBe("Send 2 new errors");
    await press(host, "Send 2 new errors");
    expect(messages[1]).toContain("has 2 errors");
    expect(messages[1]).not.toMatch(/two|careful/);
    expect(host.querySelectorAll(".preview-error-sent")).toHaveLength(3);
    expect(primary(host)).toBeUndefined();
    await press(row(host, "two"), "Send to the agent");
    expect(messages).toHaveLength(3);
  }));

  test("what there was no room for isn't marked, however alike it is, and goes next", () => opened(Array.from({ length: 21 }, (_, i) => error({ id: i + 1, last: i, message: `failure ${i}` })), async (host) => {
    await press(host, "Send 21 errors");
    expect(host.querySelectorAll(".preview-error-sent")).toHaveLength(20);
    expect(row(host, "failure 0").querySelector(".preview-error-sent")).toBeNull();
    await press(host, "Send 1 new error");
    expect(messages[1]).toContain("failure 0");
    expect(primary(host)).toBeUndefined();
  }));

  test("the mark holds after the window is loaded again, and isn't there if it wasn't sent", async () => {
    rpcs = async () => { throw new Error("no"); };
    const send = async (host: HTMLElement) => { await press(host, "Send 3 errors"); };
    await opened(mixed, async (host) => { await send(host); expect(host.querySelector(".preview-error-sent")).toBeNull(); });
    rpcs = async () => ({});
    await opened(mixed, send);
    await opened(mixed, async (host) => { expect(host.querySelectorAll(".preview-error-sent")).toHaveLength(3); });
  });

  const ask = (host: HTMLElement) => host.querySelector(".preview-ask");
  const tell = "Tell the agent about new errors";

  test("switching telling on asks about those that are listed: Send", () => opened(mixed, async (host) => {
    await press(host, tell);
    expect(ask(host)!.textContent).toBe("3 are listed already. Send them now?Not nowSend");
    expect(messages).toEqual([]);
    await press(ask(host)!, "Send");
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("has 3 errors");
    expect(ask(host)).toBeNull();
    // There is nothing left to ask about.
    await press(host, tell);
    await press(host, tell);
    expect(ask(host)).toBeNull();
  }));

  test("switching telling on asks about those that are listed: Not now", () => opened([mixed[0]!, mixed[3]!], async (host) => {
    queue(false);
    await press(host, tell);
    expect(ask(host)!.textContent).toBe("1 is listed already. Queue it now?Not nowQueue");
    await press(ask(host)!, "Not now");
    expect(ask(host)).toBeNull();
    expect(button(host, tell).getAttribute("aria-checked")).toBe("true");
    expect(host.ownerDocument.activeElement).toBe(button(host, tell));
    expect(messages).toEqual([]);
    expect(primary(host)).toBe("Queue 1 error");
    await press(host, tell);
    await press(host, tell);
    await press(host, "Clear");
    expect(ask(host)).toBeNull();
  }));

  test("there is no question when only warnings are listed", () => opened([warning(1, "careful")], async (host) => {
    await press(host, tell);
    expect(ask(host)).toBeNull();
  }));
});

describe("errors in frames inside of the page", () => {
  const PAY = "http://localhost:40999";
  const inFrame = error({ message: `no key at ${PAY}/pay.js`, frame: `${PAY}/pay?x=1` });

  test("a row and the message say which frame, at the address the agent knows", async () => {
    state = { ...state, previews: [...(state.previews as object[]), { workspaceId: "w1", port: 4242, url: `${PAY}/`, origin: PAY }, { workspaceId: "w2", port: 1, url: "", origin: "http://localhost:40900" }] };
    page = { ...page, errors: [inFrame, error({ id: 2, message: "at http://localhost:40900/" })] };
    const messages: string[] = [];
    rpcs = async (_, params) => { messages.push((params as { text: string }).text); return {}; };
    await withView(<Preview w={w} port={5173} />, async (host) => {
      await act(async () => host.querySelector<HTMLButtonElement>('[aria-label^="Errors of the page"]')!.click());
      const row = [...host.querySelectorAll(".preview-error")].find((r) => r.textContent!.includes("no key"))!;
      expect(row.querySelector('[data-tip="http://localhost:4242/pay?x=1"]')!.textContent).toBe("In a frame");
      expect(host.querySelectorAll(".preview-error-kind [data-tip]")).toHaveLength(1);
      await act(async () => row.querySelector("button")!.click());
      expect(row.textContent).toContain("in the frame http://localhost:4242/pay?x=1");
      await act(async () => button(host, "Send 2 errors").click());
    });
    expect(messages[0]).toContain("2. Uncaught error, in the frame `http://localhost:4242/pay?x=1`:");
    expect(messages[0]).toContain("no key at http://localhost:4242/pay.js");
    expect(messages[0]).toContain("at http://localhost:40900/");
  });

  test("the same error in a frame and in the page are two", () => {
    expect(merged([error(), error({ frame: `${ORIGIN}/a` }), error({ frame: `${ORIGIN}/b` })])).toHaveLength(3);
    expect(new Set([error(), error({ frame: `${ORIGIN}/a` }), error({ frame: `${ORIGIN}/b` })].map(signOf)).size).toBe(3);
  });

  test("the panel says once what can't be watched, also when there are no errors", () => {
    expect(panel([])).not.toContain("be watched");
    expect(panel([], { elsewhere: ["payments.example"] })).toContain("Part of this page comes from payments.example and can&#x27;t be watched.");
    expect(elsewhereText(["a.example", "b.example"])).toBe("Parts of this page come from a.example and b.example and can't be watched.");
    expect(elsewhereText(["a.example", "b.example", "c.example"])).toBe("Parts of this page come from a.example, b.example and c.example and can't be watched.");
    expect(elsewhereText(["a.example", "b.example", "c.example", "d.example", "e.example"])).toBe("Parts of this page come from a.example, b.example and 3 other places and can't be watched.");
  });
});
