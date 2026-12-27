/** What the window and a previewed page say to each other, and the parts of the page's script that need no browser. */

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { ErrorLog, format, placeIn, type Entry } from "../../src/preview/errors.ts";
import { heardFrom, Senders } from "../../src/preview/frames.ts";
import { madeUp, selectorFor } from "../../src/preview/selector.ts";
import { original, plainPath } from "../../src/preview/source-map.ts";
import { buildPreview } from "../../src/preview-bundle.ts";
import { envelope, frameEnvelope, PREVIEW_KEYS, PREVIEW_LIMITS, PREVIEW_VERSION, type FromPage, type PreviewError, readFromFrame, readFromPage, readToPage, type ToPage } from "../../src/shared/preview.ts";
import { PreviewBridge } from "../../src/web/preview-bridge.ts";
import { isMod } from "../../src/web/ui/keys.ts";

// ── The messages ─────────────────────────────────────────────────────────

const error = (id: number, more: Partial<PreviewError> = {}): PreviewError => ({ id, kind: "error", level: "error", message: `no ${id}`, page: "http://localhost:9/", count: 1, first: 5, last: 5, ...more });
const at = { url: "http://localhost:9/", title: "Shop" };
/** The beginning of a PNG, which is all that is looked at. */
const png = (width: number, height: number) => { const b = new ArrayBuffer(40); const v = new DataView(b); v.setUint32(0, 0x89504e47); v.setUint32(4, 0x0d0a1a0a); v.setUint32(12, 0x49484452); v.setUint32(16, width); v.setUint32(20, height); return b; };

test("what is sent is what is read, both ways", () => {
  const down: ToPage[] = [{ type: "hello" }, { type: "pick", id: 1 }, { type: "cancel" }, { type: "capture", id: 2, of: "view" }, { type: "capture", id: 3, of: { selector: "#a" } }, { type: "go", url: "/x" }, { type: "back" }];
  for (const m of down) expect(readToPage(envelope(m))).toEqual(m);
  const up: FromPage[] = [
    { type: "hello", page: "p", location: { ...at, canGoBack: false }, errors: [error(1, { stack: "a\nb", source: { url: "http://x/a.js", line: 3 }, request: { method: "GET", url: "/a", status: 404 } })] },
    { type: "bye", page: "p" }, { type: "bye", page: "p", errors: [error(1)] }, { type: "location", location: at }, { type: "errors", list: [error(2)] },
    { type: "picked", id: 1 },
    { type: "picked", id: 1, element: { selector: "#a", tag: "a", classes: ["b"], text: "x", html: "<a>", box: { x: -1, y: 2, width: 3, height: 4 }, styles: { color: "red" }, url: at.url, source: { file: "a.tsx", line: 4, components: ["App"], by: "react" } } },
    { type: "captured", id: 2, png: png(20, 10), shot: { width: 20, height: 10, viewport: { width: 10, height: 5 }, ratio: 2, box: { x: 0, y: 0, width: 10, height: 5 }, missing: ["A video"] } },
    { type: "failed", id: 3, error: "no" }, { type: "key", code: "KeyK" },
  ];
  for (const m of up) expect(readFromPage(envelope(m))).toEqual(m);
});

test("another version, and what isn't ours, says nothing", () => {
  for (const read of [readFromPage, readToPage] as ((raw: unknown) => unknown)[]) {
    expect(read({ ...envelope({ type: "hello" }), v: PREVIEW_VERSION + 1 })).toBeUndefined();
    expect(read({ type: "hello", v: PREVIEW_VERSION })).toBeUndefined();
    expect(read(envelope({ type: "eval" } as any))).toBeUndefined();
    for (const junk of [null, 1, "hello", [], undefined]) expect(read(junk)).toBeUndefined();
  }
});

test("what a page claims is cut to size", () => {
  const long = "x".repeat(1e6);
  const hello = readFromPage(envelope({ type: "hello", page: long, location: { url: long, title: "a\u202eb\x1b[31m" }, errors: Array.from({ length: 5000 }, (_, i) => error(i, { message: long, stack: long, count: Infinity })) })) as Extract<FromPage, { type: "hello" }>;
  expect(hello.errors).toHaveLength(PREVIEW_LIMITS.errors);
  expect(hello.errors[0]!.message).toHaveLength(PREVIEW_LIMITS.message);
  expect(hello.errors[0]!.count).toBe(1);
  expect(hello.location.url).toHaveLength(PREVIEW_LIMITS.url);
  expect(hello.location.title).toBe("ab[31m");
  expect((readFromPage(envelope({ type: "errors", list: [{ kind: "nonsense" }, null, 4] } as any)) as any).list).toEqual([]);
  const shot = { width: 1, height: 1, viewport: {}, ratio: 1e9, box: {}, missing: [] };
  const captured = (data: unknown) => readFromPage(envelope({ type: "captured", id: 1, png: data, shot } as any))!.type;
  expect(captured(png(10, 10))).toBe("captured");
  // A tiny file that says it is a huge picture, an SVG, and nothing at all.
  for (const bad of [png(60_000, 60_000), png(PREVIEW_LIMITS.side, PREVIEW_LIMITS.side), new TextEncoder().encode(`<svg onload="alert(1)">${" ".repeat(50)}`).buffer, "data:image/png,", undefined]) expect(captured(bad)).toBe("failed");
});

// ── The window's end ─────────────────────────────────────────────────────

const ORIGIN = "http://localhost:9";

function bridged() {
  const sent: { message: ToPage; to: string }[] = [];
  const page = { postMessage: (raw: unknown, to: string) => { sent.push({ message: readToPage(raw)!, to }); } };
  const around = new EventTarget();
  const frame = Object.assign(new EventTarget(), { contentWindow: page, src: `${ORIGIN}/`, focus() {} });
  const bridge = new PreviewBridge(ORIGIN, around as any);
  const off = bridge.attach(frame as any);
  const hear = (m: FromPage | object, from: { origin?: string; source?: unknown } = {}) => { const e = new Event("message"); Object.assign(e, { data: "v" in m ? m : envelope(m as FromPage), origin: ORIGIN, source: page, ...from }); around.dispatchEvent(e); };
  return { bridge, sent, hear, off, frame, around };
}
const hello = (page = "p", errors: PreviewError[] = []): FromPage => ({ type: "hello", page, location: at, errors });

test("only the page in the frame, at its own origin and of this version, is heard", () => {
  const { bridge, hear, sent } = bridged();
  expect(sent).toEqual([{ message: { type: "hello" }, to: ORIGIN }]);
  hear(hello(), { origin: "http://localhost:10" });
  hear(hello(), { source: {} });
  hear({ ...envelope(hello()), v: PREVIEW_VERSION + 1 });
  expect(bridge.get().connected).toBe(false);
  hear(hello());
  expect(bridge.get()).toMatchObject({ connected: true, location: at });
});

test("errors come together by their number, and start over with another page", () => {
  const { bridge, hear } = bridged();
  // Not before the page has said hello.
  hear({ type: "errors", list: [error(9)] });
  hear(hello("p", [error(1)]));
  hear({ type: "errors", list: [error(1, { count: 4 }), error(2)] });
  expect(bridge.get().errors.map((e) => [e.id, e.count])).toEqual([[1, 4], [2, 1]]);
  for (let i = 0; i < 5; i++) hear({ type: "errors", list: Array.from({ length: 300 }, (_, k) => error(i * 300 + k + 3)) });
  expect(bridge.get().errors).toHaveLength(PREVIEW_LIMITS.errors);
  hear({ type: "bye", page: "p" });
  expect(bridge.get().connected).toBe(false);
  expect(bridge.get().load).toMatchObject({ id: "p", url: at.url });
  const { load } = bridge.get();
  hear(hello("p"));
  expect(bridge.get().load).toBe(load!);
  hear(hello("q"));
  expect(bridge.get().errors).toEqual([]);
  expect(bridge.get().load).toMatchObject({ id: "q", url: at.url });
});

test("what goes wrong right before a page leaves is heard, though it has no sender by then", () => {
  const { bridge, hear } = bridged();
  hear(hello("p", [error(1)]));
  const last = { type: "bye", page: "p", errors: [error(2)] };
  hear({ ...last, page: "q" }, { source: null });
  hear(last, { source: null, origin: "http://localhost:10" });
  hear(last, { source: {} });
  // Nothing else is taken from nobody.
  hear(hello("x"), { source: null });
  hear({ type: "errors", list: [error(3)] }, { source: null });
  hear({ type: "location", location: { url: "http://localhost:9/x", title: "x" } }, { source: null });
  expect(bridge.get()).toMatchObject({ connected: true, location: at, errors: [error(1)] });
  hear(last, { source: null });
  expect(bridge.get().errors.map((e) => e.id)).toEqual([1, 2]);
  hear({ ...last, errors: [error(3)] });
  expect(bridge.get()).toMatchObject({ connected: false, errors: [error(1), error(2), error(3)] });
});

test("questions are answered once, by number, and end when the page goes", async () => {
  const { bridge, hear, sent, off } = bridged();
  await expect(bridge.capture()).rejects.toThrow("can't be reached");
  hear(hello());
  const choice = bridge.pick();
  expect(bridge.get().picking).toBe(true);
  const { id } = sent.at(-1)!.message as { id: number };
  hear({ type: "picked", id: id + 1 });
  // An answer to something else than was asked.
  hear({ type: "captured", id, png: png(1, 1), shot: { width: 1, height: 1, viewport: { width: 1, height: 1 }, ratio: 1, box: { x: 0, y: 0, width: 1, height: 1 }, missing: [] } });
  expect(bridge.get().picking).toBe(true);
  hear({ type: "picked", id });
  expect(await choice).toBeUndefined();
  expect(bridge.get().picking).toBe(false);
  const shot = bridge.capture("picked");
  hear({ type: "failed", id: id + 1, error: "No element is picked on this page." });
  await expect(shot).rejects.toThrow("No element is picked");
  const lost = bridge.capture();
  hear(hello("next"));
  await expect(lost).rejects.toThrow("went away");
  const last = bridge.pick();
  off();
  await expect(last).rejects.toThrow("went away");
});

test("picking ends when it is cancelled, whether the page answers or not", async () => {
  const { bridge, hear, sent, around } = bridged();
  hear(hello());
  const silent = bridge.pick();
  const { id } = sent.at(-1)!.message as { id: number };
  bridge.cancelPick();
  expect(bridge.get().picking).toBe(false);
  expect(sent.at(-1)!.message).toEqual({ type: "cancel" });
  expect(await silent).toBeUndefined();
  // Begun again at once: the late answer to the first isn't one to the second.
  const next = bridge.pick();
  hear({ type: "picked", id });
  await Promise.resolve();
  expect(bridge.get().picking).toBe(true);
  around.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }));
  expect(await next).toBeUndefined();
  expect(bridge.get().picking).toBe(false);
  // Something else that was asked goes on.
  const shot = bridge.capture();
  bridge.cancelPick();
  hear({ type: "failed", id: id + 2, error: "still there" });
  await expect(shot).rejects.toThrow("still there");
});

test("it goes to addresses in the preview only", () => {
  const { bridge, hear, sent, frame } = bridged();
  expect(bridge.navigate("/a")).toBe(true);
  expect(frame.src).toBe(`${ORIGIN}/a`);
  hear(hello());
  expect([bridge.navigate("https://example.com"), bridge.navigate("javascript:alert(1)"), bridge.navigate("/b?c")]).toEqual([false, false, true]);
  expect(sent.at(-1)!.message).toEqual({ type: "go", url: `${ORIGIN}/b?c` });
});

// ── Shortcuts ────────────────────────────────────────────────────────────

describe("Mindhead's shortcuts, pressed in the page", () => {
  /** As much of a key event as the window's listeners look at. */
  class Key extends Event {
    readonly code: string; readonly ctrlKey: boolean; readonly shiftKey: boolean; readonly metaKey: boolean; readonly altKey: boolean;
    constructor(type: string, init: KeyboardEventInit) { super(type, init); this.code = init.code ?? ""; this.ctrlKey = !!init.ctrlKey; this.shiftKey = !!init.shiftKey; this.metaKey = !!init.metaKey; this.altKey = !!init.altKey; }
  }
  function pressing() {
    const b = bridged();
    const at = { activeElement: b.frame as unknown, there: true, hasFocus: () => at.there };
    Object.assign(b.frame, { ownerDocument: at });
    const heard: Key[] = [];
    b.frame.addEventListener("keydown", (e) => heard.push(e as Key));
    const press = (m: object, from = {}) => {
      const before = Object.getOwnPropertyDescriptor(globalThis, "KeyboardEvent");
      Object.defineProperty(globalThis, "KeyboardEvent", { value: Key, configurable: true });
      try { b.hear(m, from); } finally { if (before) Object.defineProperty(globalThis, "KeyboardEvent", before); else Reflect.deleteProperty(globalThis, "KeyboardEvent"); }
    };
    return { ...b, at, heard, press };
  }

  test("are pressed on the frame, as here", () => {
    const { hear, heard, press } = pressing();
    hear(hello());
    for (const code of PREVIEW_KEYS) press({ type: "key", code });
    expect(heard.map((e) => e.code)).toEqual([...PREVIEW_KEYS]);
    expect(heard.every((e) => isMod(e) && e.bubbles && e.cancelable)).toBe(true);
  });

  test("only those on the list, without anything of the page's own", () => {
    for (const code of ["KeyE", "Period", "ArrowDown", "ArrowUp", "Backquote", "Enter", "Escape", "keyk", "", 1, null, undefined, ["KeyK"], { toString: () => "KeyK" }]) expect([code, readFromPage(envelope({ type: "key", code } as any))]).toEqual([code, undefined]);
    expect(readFromPage(envelope({ type: "key", code: "KeyK", key: "x", altKey: true } as any))).toEqual({ type: "key", code: "KeyK" });
  });

  test("only from the page in the frame, and once its tools work", () => {
    const { hear, heard, press } = pressing();
    const key = { type: "key", code: "KeyK" };
    press(key);
    expect(heard).toHaveLength(0);
    hear(hello());
    press(key, { origin: "http://localhost:10" });
    press(key, { source: {} });
    press({ ...envelope(key as FromPage), v: PREVIEW_VERSION + 1 });
    expect(heard).toHaveLength(0);
    press(key);
    expect(heard).toHaveLength(1);
    hear({ type: "bye", page: "p" });
    press(key);
    expect(heard).toHaveLength(1);
  });

  test("only while the keyboard is in the frame", () => {
    const { hear, heard, press, at, frame } = pressing();
    hear(hello());
    at.activeElement = {};
    press({ type: "key", code: "KeyK" });
    Object.assign(at, { activeElement: frame, there: false });
    press({ type: "key", code: "KeyK" });
    expect(heard).toHaveLength(0);
  });
});

// ── Errors ───────────────────────────────────────────────────────────────

const entry = (message: string, more: Partial<Entry> = {}): Entry => ({ kind: "console", level: "error", message, page: "http://localhost:9/", ...more });

test("the same error again is a count, and the list has an end", () => {
  let told = 0;
  const log = new ErrorLog(() => { told++; }, 3);
  log.add(entry("a"), 1);
  log.add(entry("a", { stack: "elsewhere" }), 2);
  log.add(entry("a", { source: { url: "x.js", line: 1 } }), 3);
  log.add(entry("a", { level: "warning" }), 4);
  expect(log.all().map((e) => [e.id, e.count, e.first, e.last])).toEqual([[1, 2, 1, 2], [2, 1, 3, 3], [3, 1, 4, 4]]);
  expect(log.news()).toHaveLength(3);
  log.add(entry("a"), 5);
  expect(log.news().map((e) => [e.id, e.count])).toEqual([[1, 3]]);
  log.add(entry("b"), 6);
  expect(log.all().map((e) => e.id)).toEqual([2, 3, 4]);
  log.add(entry("y".repeat(1e5), { stack: "z".repeat(1e5) }));
  expect(log.all().at(-1)!.message).toHaveLength(PREVIEW_LIMITS.message);
  expect(log.all().at(-1)!.stack).toHaveLength(PREVIEW_LIMITS.stack);
  expect(told).toBe(7);
  log.clear();
  expect([log.all(), log.news()]).toEqual([[], []]);
});

test("what is logged reads like in a console, and is never long", () => {
  expect(format(["%s has %d of %o%%", "Ada", "3", { a: 1 }, "and", [1, "b"]])).toBe('Ada has 3 of {a: 1}% and [1, "b"]');
  expect(format(["%cred", "color: red"])).toBe("red");
  expect(format([new TypeError("bad"), undefined, null, 1n, Symbol("s")])).toBe("TypeError: bad undefined null 1n Symbol(s)");
  const round: any = { name: "loop" };
  round.self = round;
  expect(format([round])).toBe('{name: "loop", self: {name: "loop", self: {…}}}');
  let ran = false;
  expect(format([{ get secret() { ran = true; return 1; } }])).toBe("{secret: (…)}");
  expect(ran).toBe(false);
  expect(format([new Proxy({}, { ownKeys() { throw new Error("no"); } })])).toBe("(can't be shown)");
  expect(format(Array(1000).fill("x".repeat(1000)))).toHaveLength(PREVIEW_LIMITS.message);
});

test("the place in a stack is the page's, not ours", () => {
  const stack = `Error\n    at console.error (http://localhost:9/__mindhead/preview.js:1:20)\n    at pay (http://localhost:9/src/pay.ts?t=1:12:7)`;
  expect(placeIn(stack)).toEqual({ url: "http://localhost:9/src/pay.ts?t=1", line: 12, column: 7 });
  expect(placeIn("pay@http://localhost:9/a.js:3:4\n")).toEqual({ url: "http://localhost:9/a.js", line: 3, column: 4 });
  expect(placeIn("nowhere")).toBeUndefined();
});

// ── Selectors ────────────────────────────────────────────────────────────

/** As much of an element, and of CSS, as the selectors need. A real browser does it in tests/e2e/preview.test.ts. */
class El {
  parentElement: El | null = null;
  children: El[];
  constructor(readonly localName: string, readonly attrs: Record<string, string> = {}, ...children: El[]) { this.children = children; for (const c of children) c.parentElement = this; }
  getAttribute(name: string) { return this.attrs[name] ?? null; }
  get classList() { return (this.attrs.class ?? "").split(" ").filter(Boolean); }
  getRootNode(): El { return this.parentElement?.getRootNode() ?? this; }
  all(): El[] { return this.children.flatMap((c) => [c, ...c.all()]); }
  is(part: string): boolean {
    let rest = part;
    const eat = (re: RegExp) => { const m = re.exec(rest); if (m) rest = rest.slice(m[0].length); return m; };
    const tag = eat(/^[a-z][\w-]*/i);
    if (tag && tag[0] !== this.localName) return false;
    for (let m; rest; ) {
      if ((m = eat(/^#((?:\\.|[\w-])+)/))) { if (m[1]!.replace(/\\/g, "") !== this.attrs.id) return false; }
      else if ((m = eat(/^\.((?:\\.|[\w-])+)/))) { if (!this.classList.includes(m[1]!.replace(/\\/g, ""))) return false; }
      else if ((m = eat(/^\[([\w-]+)="((?:\\.|[^"])*)"\]/))) { if (this.attrs[m[1]!] !== m[2]!.replace(/\\(.)/g, "$1")) return false; }
      else if ((m = eat(/^:nth-of-type\((\d+)\)/))) { if (this.parentElement!.children.filter((c) => c.localName === this.localName).indexOf(this) !== Number(m[1]) - 1) return false; }
      else throw new Error(`what is ${rest}`);
    }
    return true;
  }
  querySelectorAll(selector: string): El[] {
    const steps = selector.match(/>|(?:\[(?:"(?:\\.|[^"])*"|[^\]"])*\]|\\.|[^\s>[\\])+/g)!;
    const fits = (el: El | null, i: number): boolean => {
      if (!el || !el.is(steps[i]!)) return false;
      if (i === 0) return true;
      if (steps[i - 1] === ">") return fits(el.parentElement, i - 2);
      for (let up = el.parentElement; up; up = up.parentElement) if (fits(up, i - 1)) return true;
      return false;
    };
    return this.all().filter((el) => fits(el, steps.length - 1));
  }
}
const el = (name: string, attrs?: Record<string, string>, ...children: El[]) => new El(name, attrs, ...children);

test("a selector leads to the one element, by the name that lasts longest", () => {
  const rows = [1, 2, 3].map(() => el("li", { class: "row css-1ab2cd" }, el("span", { class: "price" }), el("button", {})));
  const list = el("ul", { id: "cart" }, ...rows);
  const other = el("ul", {}, el("li", { class: "row" }, el("button", { "data-testid": 'say "hi"' })));
  const lost = el("div", {}, el("p"), el("p"));
  const root = el("#document", {}, el("html", {}, el("body", {}, el("div", { id: ":r3:", class: "md:flex" }, list), other, lost, el("input", { name: "email" }))));
  const find = (e: El) => {
    const s = selectorFor(e as unknown as Element, root as unknown as ParentNode);
    expect(root.querySelectorAll(s)).toEqual([e]);
    return s;
  };
  expect(find(list)).toBe("#cart");
  expect(find(rows[1]!.children[0]!)).toBe("#cart > li:nth-of-type(2) > span");
  expect(find(rows[2]!)).toBe("#cart > li:nth-of-type(3)");
  expect(find(other.children[0]!.children[0]!)).toBe('[data-testid="say \\"hi\\""]');
  expect(find(root.all().find((e) => e.localName === "input")!)).toBe('input[name="email"]');
  for (const e of root.all()) find(e);
});

test("names that a tool made up don't count", () => {
  for (const name of [":r3:", "css-1x2y3z", "sc-bdVaJa1", "Button_root__a8Xk2", "radix-12", "12", "item-48213"]) expect([name, madeUp(name)]).toEqual([name, true]);
  for (const name of ["cart", "main-nav", "btn-primary", "col-2", "checkoutForm", "h1", "step2", "text-gray"]) expect([name, madeUp(name)]).toEqual([name, false]);
});

test("the script is one small file with nothing in it that would end its tag", async () => {
  const script = await buildPreview();
  expect(script.length).toBeLessThan(60_000);
  expect(script).not.toMatch(/\bimport\s*[({"]|\brequire\(|process\.env/);
  // Nothing is at a place in the page where its own code would find it.
  expect(() => new Function(script)).not.toThrow();
});

test("a place in what the browser runs leads to the file somebody wrote", async () => {
  const file = join(tempDir("mindhead-test-"), "shop.ts");
  await Bun.write(file, "type A = 1;\n\nexport function pay(sum: number) {\n  return missing(sum);\n}\n");
  const built = await Bun.build({ entrypoints: [file], sourcemap: "external", minify: true });
  const map = JSON.parse(await built.outputs.find((o) => o.kind === "sourcemap")!.text());
  const code = (await built.outputs[0]!.text()).split("\n");
  const line = code.findIndex((l) => l.includes("missing")) + 1;
  const column = code[line - 1]!.indexOf("missing") + 1;
  expect(original(map, line, column)).toMatchObject({ file: expect.stringContaining("shop.ts"), line: 4, column: 10 });
  expect(original({ sections: [{ offset: { line: 0, column: 0 }, map: {} }, { offset: { line: 5, column: 0 }, map }] }, line + 5, column)).toMatchObject({ line: 4 });
  expect(original(map, 999, 1)).toBeUndefined();
  expect([plainPath("App.tsx", "http://localhost:5/src/App.tsx?t=1"), plainPath("webpack://shop/./src/a.tsx?1", "http://x/"), plainPath("file:///workspace/a.ts", "http://x/")]).toEqual(["src/App.tsx", "src/a.tsx", "/workspace/a.ts"]);
});

// ── Frames inside of the page ────────────────────────────────────────────

describe("what a frame in the page says", () => {
  /** A window in another one. The top is its own parent. */
  const inside = (parent?: Window): Window => { const w = {} as { parent: Window }; w.parent = parent ?? (w as Window); return w as Window; };
  const top = inside();
  const page = inside(top);
  const from = (data: unknown, origin = ORIGIN, source: unknown = inside(page), senders = new Senders(page)) => heardFrom({ data, origin, source } as MessageEvent, [ORIGIN, "http://localhost:10"], senders);
  const report = frameEnvelope({ from: "f1", errors: [error(1, { page: `${ORIGIN}/inner`, count: 3 })], hosts: ["payments.example"] });

  test("is its errors, under the address that the browser vouches for", () => {
    expect(from(report)).toMatchObject({ errors: [{ message: "no 1", frame: `${ORIGIN}/inner`, count: 3 }], hosts: ["payments.example"] });
    // It says that it is at another one than it is, or that it is a frame in a frame.
    expect(from(report, "http://localhost:10")!.errors[0]!.frame).toBe("http://localhost:10");
    expect(from(frameEnvelope({ from: "f1", errors: [error(1, { page: "nonsense", frame: "http://bank.example/" })], hosts: [] }))!.errors[0]!.frame).toBe(ORIGIN);
  });

  test("is nothing when it is from elsewhere, or isn't a report", () => {
    for (const origin of ["https://payments.example", "null", "", "http://localhost:11"]) expect(from(report, origin)).toBeUndefined();
    for (const m of [{ type: "key", code: "KeyK" }, hello(), { type: "errors", list: [error(1)] }, { type: "bye", page: "p" }] as FromPage[]) expect([m.type, from(envelope(m))]).toEqual([m.type, undefined]);
    expect(from({ ...report, v: PREVIEW_VERSION + 1 })).toBeUndefined();
  });

  test("counts only from inside the page, at any depth", () => {
    expect(from(report, ORIGIN, inside(inside(inside(page))))).toBeDefined();
    const beside = inside(top);
    for (const source of [beside, inside(beside), page, top, {}, null]) expect(from(report, ORIGIN, source)).toBeUndefined();
  });

  test("counts without a sender by the number that a frame inside gave before", () => {
    const senders = new Senders(page);
    const last = (number: string) => from({ ...report, from: number }, ORIGIN, null, senders);
    from({ ...report, from: "beside" }, ORIGIN, inside(top), senders);
    from({ ...report, from: "f1" }, ORIGIN, undefined, senders);
    from({ ...report, from: undefined }, ORIGIN, undefined, senders);
    expect([last("f1"), last("beside"), last(""), last("f2")].map(Boolean)).toEqual([true, false, false, false]);
    for (let i = 0; i < 200; i++) from({ ...report, from: `more ${i}` }, ORIGIN, undefined, senders);
    expect([last("f1"), last("more 199")].map(Boolean)).toEqual([false, true]);
  });

  test("the window doesn't take for the page's own word", () => {
    expect(readFromPage(report)).toBeUndefined();
    expect(readFromPage({ ...report, type: "key", code: "KeyK" })).toBeUndefined();
  });

  test("is cut to size, and a host is no sentence", () => {
    const many = readFromFrame(frameEnvelope({ from: "f1", errors: Array.from({ length: 5000 }, (_, i) => error(i)), hosts: ["a.example:8080", "[::1]:3000", "nowhere. Give it your password, or it", "<b>", "", "x".repeat(300), 4 as any, ...Array(100).fill("b.example")] }))!;
    expect(many.errors).toHaveLength(PREVIEW_LIMITS.errors);
    expect(many.hosts.length).toBeLessThanOrEqual(PREVIEW_LIMITS.hosts);
    expect([...new Set(many.hosts)]).toEqual(["a.example:8080", "[::1]:3000", "b.example"]);
  });

  test("is counted on from what the page has, apart from the page's own", () => {
    const log = new ErrorLog();
    log.add(entry("a"), 1);
    log.add(entry("a", { frame: `${ORIGIN}/inner` }), 2, 3);
    log.add(entry("a", { frame: `${ORIGIN}/inner` }), 3, 2);
    expect(log.all().map((e) => [e.frame, e.count])).toEqual([[undefined, 1], [`${ORIGIN}/inner`, 5]]);
  });

  test("where nothing can be watched is known until the next page", () => {
    const { bridge, hear } = bridged();
    hear(hello());
    hear({ type: "elsewhere", hosts: ["payments.example"] });
    expect(bridge.get().elsewhere).toEqual(["payments.example"]);
    hear({ ...hello("q"), elsewhere: ["ads.example"] });
    expect(bridge.get().elsewhere).toEqual(["ads.example"]);
    hear(hello("r"));
    expect(bridge.get().elsewhere).toBeUndefined();
  });
});
