import { fakeStore } from "./fake-store.ts";
import { beforeEach, expect, mock, test } from "bun:test";
import type { Workspace } from "../../src/shared/types.ts";
import type { PickedElement, PreviewControls, PreviewError } from "../../src/web/preview-bridge.ts";

// The state, the server and the page behind the bridge are stand-ins.
let state: Record<string, unknown>;
let stored: Record<string, unknown>;
let page: PreviewControls;
let hostname = "localhost";
Object.defineProperty(globalThis, "location", { value: { get hostname() { return hostname; } }, configurable: true });
mock.module("../../src/web/store.ts", () => fakeStore({
  useApp: () => state, current: () => state,
  loadStored: (key: string, fallback: unknown) => stored[key] ?? fallback, saveStored: () => {},
  useStored: (key: string, fallback: unknown) => [stored[key] ?? fallback, () => {}],
  attempt: async (job: () => Promise<unknown>) => ({ ok: true, value: await job() }), rpc: async () => ({}), message: String, toast: () => {}, go: () => {},
  useClock: () => {}, ago: () => "5m", firstLine: (t: string) => t, titleOf: (w: { name: string }) => w.name,
  plural: (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`,
}));
mock.module("../../src/web/preview-bridge.ts", () => ({ usePreviewBridge: () => page }));

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { Preview } = await import("../../src/web/views/preview.tsx");
const { ErrorsPanel } = await import("../../src/web/views/preview/errors-panel.tsx");
const { PickTray } = await import("../../src/web/views/preview/picks.tsx");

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
  state = { templates: [], commands: [], projects: [], queued: { w1: { items: [], ready: true } }, forwards: [{ workspaceId: "w1", port: 5173, localPort: 40002 }], previews: [{ workspaceId: "w1", port: 5173, url: `${ORIGIN}/`, origin: ORIGIN }] };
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

const tray = (notes: string[], over: object = {}) => plain(renderToStaticMarkup(<PickTray {...{ w, here, places, say }} picks={{ all: notes.map((note, i) => ({ id: String(i), element, note })), add: () => "", picture: none, write: none, remove: none, clear: none }} canPick onPick={none} onSend={async () => {}} onClose={none} {...over} />));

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
