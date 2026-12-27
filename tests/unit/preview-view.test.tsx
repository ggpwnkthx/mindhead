import { standIn } from "./fake-store.ts";
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { act } from "react";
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
let notices: { text: string; undo?: () => void }[] = [];
const before = Object.getOwnPropertyDescriptor(globalThis, "location");
afterAll(() => { if (before) Object.defineProperty(globalThis, "location", before); else Reflect.deleteProperty(globalThis, "location"); });
Object.defineProperty(globalThis, "location", { value: { get hostname() { return hostname; } }, configurable: true });
standIn({
  useApp: () => state, ago: () => "5m",
  toast: (text: string, opts?: { action?: { run(): void } }) => { notices.push({ text, undo: opts?.action?.run }); },
  saveStored: (key: string, value: unknown) => { stored[key] = value; },
  loadStored: (key: string, fallback: unknown) => stored[key] ?? fallback,
  useStored: (key: string, fallback: unknown) => [stored[key] ?? fallback, () => {}],
});
// All of the rest stays what it is, for the test of the bridge itself.
const bridge = { ...(await import("../../src/web/preview-bridge.ts")) };
mock.module("../../src/web/preview-bridge.ts", () => ({ ...bridge, usePreviewBridge: (_: unknown, origin: string) => ({ ...page, ...(beside[origin] ?? {}) }) }));

const { Preview } = await import("../../src/web/views/preview.tsx");
const { ErrorsPanel } = await import("../../src/web/views/preview/errors-panel.tsx");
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
  beside = {};
  state = { workspaces: [], templates: [], commands: [], projects: [], queued: { w1: { items: [], ready: true } }, forwards: [{ workspaceId: "w1", port: 5173, localPort: 40002 }], previews: [{ workspaceId: "w1", port: 5173, url: `${ORIGIN}/`, origin: ORIGIN }] };
  page = { connected: true, picking: false, errors: [], location: { url: `${ORIGIN}/cart?a=1`, title: "Cart", canGoBack: true, canGoForward: false }, pick: async () => undefined, cancelPick: none, capture: async () => { throw new Error("no"); }, clearErrors: none, navigate: () => true, reload: none, back: none, forward: none };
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

const panel = (errors: PreviewError[], over: object = {}) => plain(renderToStaticMarkup(<ErrorsPanel {...{ w, errors, here, places, say }} off={false} telling={false} onTelling={none} onSend={async () => {}} onClear={none} onClose={none} {...over} />));

test("the panel lists errors with kind, count and time, and passing them on by itself is off", () => {
  const html = panel([error({ count: 12, message: `at ${ORIGIN}/x <img src=x onerror=alert(1)>` }), error({ id: 2, kind: "network", message: "GET /a answered 500" })]);
  expect(html).toContain("2 errors");
  expect(html).toContain("Uncaught error");
  expect(html).toContain("Failed request");
  expect(html).toContain('aria-label="12 times"');
  expect(html).toContain("http://localhost:5173/x &lt;img");
  expect(html).toContain("Send 2 entries");
  expect(html).toMatch(/role="switch" aria-checked="false"/);
});

test("the panel filters by kind, and says why it is empty", () => {
  const errors = [error(), error({ id: 2, kind: "network", message: "GET /a answered 500" })];
  const html = panel(errors, { first: "request" });
  expect(html).toContain("GET /a answered 500");
  expect(html).not.toContain("it broke");
  expect(html).toContain("Send to the agent");
  expect(panel(errors, { first: "rejection" })).toContain("None of this kind.");
  expect(panel([])).toContain("None on this page.");
  expect(panel([], { off: true })).toContain("can&#x27;t be seen from here");
});

const tray = (notes: string[], over: object = {}) => plain(renderToStaticMarkup(<PickTray {...{ w, here, places, say }} picks={{ all: notes.map((note, i) => ({ id: String(i), element, note })), add: () => "", picture: none, write: none, remove: () => none, clear: () => none }} canPick onPick={none} onSend={async () => {}} onClose={none} {...over} />));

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
