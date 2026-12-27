/** The preview and screenshot editor in a real browser. */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { join } from "node:path";
import { relay } from "../../src/core/preview.ts";
import { createDemo } from "../../src/demo/index.ts";
import { serve } from "../../src/server/server.ts";
import { hasBrowser, startBrowser, type Page } from "./browser.ts";

const FONT = Bun.file(new URL("../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2", import.meta.url));

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>Shop</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'">
<style>
  @font-face { font-family: Plex; font-weight: 600; src: url(/font.woff2) }
  :root { --brand: rgb(200, 0, 100) }
  body { margin: 0; font: 16px sans-serif; background: rgb(240, 240, 255) }
  nav { position: fixed; top: 0; left: 0; right: 0; height: 40px; background: rgb(0, 100, 0); color: white; z-index: 2 }
  main { padding: 60px 20px; height: 2000px }
  h1 { font: 600 32px Plex; margin: 0 0 20px }
  .buy { background: var(--brand); color: white; border: 0; padding: 12px 24px; border-radius: 8px }
  .buy::before { content: "→ " }
  .row { display: flex; gap: 10px; margin: 20px 0 }
  .tile { width: 80px; height: 80px; background: rgb(255, 160, 0) }
  .list { height: 60px; width: 200px; overflow: auto; background: white }
  .list div { height: 30px }
  .sticky { position: sticky; top: 40px; height: 20px; background: rgb(0, 0, 200) }
</style>
<script src="/early.js"></script></head>
<body><nav id="top">Shop</nav><main>
  <h1>Fine things</h1>
  <button class="buy" data-testid="buy" data-source="src/buy.tsx:12:5">Buy <b>now</b></button>
  <button id="off" disabled>Sold out</button>
  <div class="row"><div class="tile"></div><img src="/red.svg" width="80" height="80" alt="A red square"><canvas id="c" width="80" height="80"></canvas>
  <svg width="80" height="80"><rect width="80" height="80" fill="rgb(0,200,200)"/></svg></div>
  <div class="list"><div style="background:rgb(1,1,1)"></div><div style="background:rgb(250,250,0)"></div><div style="background:rgb(0,250,0)"></div></div>
  <section><div><p style="margin: 25px 0">A margin that reaches out</p></div></section>
  <input value="typed" @odd=":x">
  <div class="sticky"></div>
</main><script src="/late.js"></script></body></html>`;

const FILES: Record<string, [type: string, body: string]> = {
  "/": ["text/html", PAGE],
  "/two": ["text/html", "<title>Two</title><p>Second"],
  "/secret": ["text/html", `<!doctype html><style>
    body { margin: 0; background: rgb(240, 240, 255) }
    div { position: fixed; top: 238px; left: 282px; width: 36px; height: 24px; background: rgb(236, 17, 93) }
    aside { position: fixed; top: 220px; left: 260px; width: 12px; height: 12px; background: rgb(7, 188, 91) }
    </style><div></div><aside></aside>`],
  "/keys": ["text/html", `<!doctype html><title>Keys</title><button style="position:fixed;inset:0">Press</button><script src="/keys.js"></script>`],
  // It tells what it got to see. And it says that a shortcut was pressed when nobody did.
  "/keys.js": ["text/javascript", `
    const seen = [];
    for (const type of ["keydown", "keyup"]) addEventListener(type, (e) => { seen.push(type + " " + e.code); document.title = seen.join(", "); }, true);
    setInterval(() => parent.postMessage({ mindhead: "preview", v: 1, type: "key", code: "KeyG" }, "*"), 50);`],
  // It is gone at once, before anything would have been told by itself.
  "/leaves": ["text/html", `<!doctype html><title>Leaves</title><script src="/leaves.js"></script>`],
  "/leaves.js": ["text/javascript", `setTimeout(() => { location.href = "/two"; throw new Error("right before it left"); }, 300);`],
  // Parts of a page: at the same port, a frame in a frame at another port that is shown, and somewhere else.
  "/frames": ["text/html", `<!doctype html><title>Frames</title><style>body { margin: 0 } iframe { display: block; border: 0; width: 100%; height: 100px }</style>
    <iframe src="/inner"></iframe><iframe src="$BESIDE/nest"></iframe><iframe src="$ELSEWHERE/forge"></iframe>`],
  "/nest": ["text/html", `<!doctype html><title>Nest</title><iframe src="/inner?deep"></iframe><script src="/forge.js"></script>`],
  "/inner": ["text/html", `<!doctype html><title>Inner</title><script src="/inner.js"></script><script src="/forge.js"></script>`],
  "/inner.js": ["text/javascript", `for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error("in the frame"); }, i * 200);`],
  "/forge": ["text/html", `<!doctype html><title>Forge</title><script src="/forge.js"></script>`],
  // It tries to speak for the page, to the window and to the page's script, and to be a frame at the page's address.
  "/forge.js": ["text/javascript", `
    const ours = { mindhead: "preview", v: 1 }, page = "forged", at = { url: "$PREVIEW/forged", title: "Forged" };
    const error = { id: 1, kind: "error", level: "error", message: "forged by " + self.origin, page: "$PREVIEW/forged", count: 1, first: 1, last: 1 };
    setInterval(() => { for (const to of [parent, parent.parent, top]) for (const m of [{ ...ours, type: "key", code: "KeyG" }, { ...ours, type: "location", location: at }, { ...ours, type: "errors", list: [error] }, { ...ours, type: "hello", page, location: at, errors: [error] }, { ...ours, type: "elsewhere", hosts: ["forged.example"] }, ...(self.origin === "$ELSEWHERE" ? [{ ...ours, mindhead: "preview-frame", errors: [error], hosts: ["forged.example"] }] : [])]) to.postMessage(m, "*"); }, 50);`],
  // Beside the page instead of in it. It says so to the page's script, also as it goes, and then to the page.
  "/sibling": ["text/html", `<!doctype html><title>Sibling</title><script src="/sibling.js"></script>`],
  "/sibling.js": ["text/javascript", `
    const tell = (message) => { for (const m of [{ mindhead: "preview-frame", v: 1, from: "me", errors: [{ kind: "console", message, page: location.href }], hosts: ["sibling.example"] }, message]) parent.frames[0].postMessage(m, "*"); };
    tell("sibling"); addEventListener("pagehide", () => tell("sibling that left"));`],
  "/hears": ["text/html", `<!doctype html><title>Hears</title><script src="/hears.js"></script>`],
  "/hears.js": ["text/javascript", `addEventListener("message", (e) => { if (typeof e.data === "string") document.title += ", " + e.data; });`],
  // A frame that does what its address says, in a page that does what the frame says.
  "/with": ["text/html", `<!doctype html><title>With</title><script src="/with.js"></script><body>`],
  "/with.js": ["text/javascript", `
    addEventListener("message", (e) => {
      if (e.data === "move") setTimeout(() => location.replace("/two"), 0);
      if (e.data === "route") history.pushState({}, "", "/after");
    });
    addEventListener("DOMContentLoaded", () => document.body.append(Object.assign(document.createElement("iframe"), { src: (location.search === "?near" ? "" : "$BESIDE") + "/does" + location.hash })));`],
  "/does": ["text/html", `<!doctype html><title>Does</title><script src="/does.js"></script>`],
  "/does.js": ["text/javascript", `
    const what = location.hash.slice(1);
    if (what === "leaves") addEventListener("beforeunload", () => console.error("as it left"));
    if (what === "goes") addEventListener("pagehide", () => console.error("as the frame went"));
    setTimeout(() => {
      if (what === "goes") return location.replace("/two-framed");
      if (what !== "leaves") for (let i = 0; i < (what === "many" ? 60 : 1); i++) console.error("before it moved " + "abcdefgh"[i >> 3] + "abcdefgh"[i & 7]);
      if (what === "pushes") return parent.history.pushState({}, "", "/after");
      parent.postMessage(what === "routes" || what === "many" ? "route" : "move", "*");
    }, 250);`],
  "/two-framed": ["text/html", "<title>Two in a frame</title>"],
  "/data": ["application/json", "{}"],
  "/red.svg": ["image/svg+xml", `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="rgb(255,0,0)"/></svg>`],
  "/early.js": ["text/javascript", `throw new TypeError("too early")`],
  "/late.js": ["text/javascript", `
    const x = document.getElementById("c").getContext("2d"); x.fillStyle = "rgb(120,0,255)"; x.fillRect(0, 0, 80, 80);
    window.clicks = 0; addEventListener("click", () => { clicks++; document.title = "clicked"; });
    for (let i = 0; i < 5; i++) console.error("row %d is bad", 7, { a: [1, "b"] });
    console.warn("careful");
    fetch("/missing?x=1"); fetch("http://127.0.0.1:1/").catch(() => {});
    const q = new XMLHttpRequest(); q.open("POST", "/missing"); q.send();
    Promise.reject(new Error("nobody cares"));
    document.body.append(Object.assign(new Image(), { src: "/gone.png", width: 1 }));
    document.querySelector(".list").scrollTop = 30;
    addEventListener("message", (e) => { if (e.data?.mindhead) console.error("the page heard it"); });`],
};

/** A window as the real one, as far as this goes: React, the hook, and Mindhead's own policy. */
const WINDOW = `
  import { useRef, useState } from "react";
  import { flushSync } from "react-dom";
  import { createRoot } from "react-dom/client";
  import { usePreviewBridge } from ${JSON.stringify(join(import.meta.dir, "../../src/web/preview-bridge.ts"))};
  import ${JSON.stringify(join(import.meta.dir, "../../src/web/theme.css"))};
  import { ShotEditor } from ${JSON.stringify(join(import.meta.dir, "../../src/web/views/preview/shot-editor.tsx"))};
  import { emptyHistory } from ${JSON.stringify(join(import.meta.dir, "../../src/web/views/preview/shot-model.ts"))};
  const url = new URLSearchParams(location.search).get("url");
  function App() {
    const frame = useRef(null);
    const [turn, setTurn] = useState(0);
    const [shot, setShot] = useState();
    window.page = usePreviewBridge(frame, new URL(url).origin);
    window.again = () => setTurn(turn + 1);
    (window.shown ??= []).push(page.load?.url + " " + page.errors.map((e) => e.message).join());
    const history = () => ({ ...emptyHistory(), now: { shapes: [], crop: { x: 520, y: 440, width: 160, height: 120 } } });
    window.editCapture = async () => {
      const picture = await page.capture("view");
      setShot({ id: "secret", picture, src: URL.createObjectURL(picture.png), url, method: "page", at: Date.now(), history: history(), note: "" });
    };
    window.resetDrawing = () => flushSync(() => setShot((shot) => ({ ...shot, history: history() })));
    window.clickNow = (button) => flushSync(() => button.click());
    return <>
      <iframe key={turn} ref={frame} src={url} style={{ position: "absolute", left: 100, top: 50, width: 600, height: 500, border: 0 }} sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals" />
      {shot && <ShotEditor shot={shot} update={setShot} workspace="test" say={{ now: true, label: "Send" }} onClose={() => { URL.revokeObjectURL(shot.src); setShot(undefined); }} onTray={() => {}} canRetry={false} />}
    </>;
  }
  window.shoot = async (of) => {
    const { png, ...shot } = await page.capture(of);
    const c = new OffscreenCanvas(shot.width, shot.height).getContext("2d");
    c.drawImage(await createImageBitmap(png), 0, 0);
    window.at = (x, y) => [...c.getImageData(x * shot.ratio, y * shot.ratio, 1, 1).data].slice(0, 3).join();
    window.png = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(png); });
    return shot;
  };
  createRoot(document.getElementById("root")).render(<App />);
`;

if (!hasBrowser) {
  const missing = "The preview browser tests need Chrome or Chromium on PATH, or MINDHEAD_E2E_BROWSER.";
  if (process.env.MINDHEAD_E2E_REQUIRE_BROWSER === "1") {
    test("the preview needs a browser", () => { throw new Error(missing); });
  } else {
    console.warn(`Skipping the preview browser tests. ${missing}`);
  }
}

/** Pages that may be in a frame of another page. */
const FRAMED = ["/nest", "/inner", "/forge", "/does", "/two-framed"];

/** With Ctrl and Shift, unless it says otherwise. */
const press = async (page: Page, code: string, modifiers = 2 | 8) => {
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, code, key: code.replace("Key", ""), modifiers });
};

describe.skipIf(!hasBrowser)("the preview in a browser", () => {
  const closing: (() => void)[] = [];
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  let page: Page;
  let preview = "";
  /** Another port of the same workspace, and an address without the script. */
  let beside = "";
  let elsewhere = "";

  beforeAll(async () => {
    const app = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === "/font.woff2") return new Response(FONT);
      const file = FILES[pathname];
      const body = file?.[1].replaceAll("$PREVIEW", preview).replaceAll("$BESIDE", beside).replaceAll("$ELSEWHERE", elsewhere);
      return file ? new Response(body, { headers: { "Content-Type": file[0], ...(file[0] === "text/html" && !FRAMED.includes(pathname) ? { "X-Frame-Options": "DENY" } : {}) } }) : new Response("no", { status: 404 });
    } });
    closing.push(() => void app.stop(true));
    const entry = join(import.meta.dir, "window.tsx");
    const built = await Bun.build({ entrypoints: [entry], files: { [entry]: WINDOW }, target: "browser", define: { "process.env.NODE_ENV": '"production"' } });
    const script = await built.outputs[0]!.text();
    const styles = await built.outputs.find((output) => output.path.endsWith(".css"))!.text();
    const host = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
      switch (new URL(req.url).pathname) {
        case "/w.js": return new Response(script, { headers: { "Content-Type": "text/javascript" } });
        case "/w.css": return new Response(styles, { headers: { "Content-Type": "text/css" } });
        default: return new Response(`<!doctype html><link rel="stylesheet" href="/w.css"><div id="root"></div><script src="/w.js"></script>`, { headers: { "Content-Type": "text/html", "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob:; frame-src http://localhost:*; frame-ancestors 'none'" } });
      }
    } });
    closing.push(() => void host.stop(true));
    const sockets = new Set<Socket>();
    const shown = async (others: () => string[]) => {
      const proxy = createServer({ pauseOnConnect: true, allowHalfOpen: true }, (s) => { sockets.add(s); void relay(s, { port: app.port!, windows: [`http://127.0.0.1:${host.port}`], beside: others() }); });
      await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
      closing.push(() => { proxy.close(); for (const s of sockets) s.destroy(); });
      return `http://localhost:${(proxy.address() as AddressInfo).port}`;
    };
    preview = await shown(() => [beside]);
    beside = await shown(() => [preview]);
    elsewhere = `http://127.0.0.1:${app.port}`;
    browser = await startBrowser();
    closing.push(() => browser.stop());
    page = await browser.open(`http://127.0.0.1:${host.port}/?url=${encodeURIComponent(`${preview}/`)}`);
    await page.until("window.page?.connected");
  }, 60_000);
  afterAll(async () => {
    try { await page?.close(); }
    finally { for (const close of closing.reverse()) close(); }
  });

  test("the page's errors, from the very first", async () => {
    await page.until("window.page.errors.length >= 9");
    await Bun.sleep(300);
    const errors: any[] = await page.run("page.errors");
    const of = (kind: string) => errors.filter((e) => e.kind === kind);
    expect(of("error")[0]).toMatchObject({ message: "TypeError: too early", source: { url: `${preview}/early.js`, line: 1 }, count: 1 });
    expect(of("rejection")[0].message).toBe("Error: nobody cares");
    expect(of("console").map((e) => [e.level, e.message, e.count])).toEqual([["error", 'row 7 is bad {a: [1, "b"]}', 5], ["warning", "careful", 1]]);
    expect(of("console")[0].source.url).toBe(`${preview}/late.js`);
    expect(of("network").map((e) => [e.request.method, e.request.url.replace(preview, ""), e.request.status])).toContainAllValues([["GET", "/missing?x=1", 404], ["POST", "/missing", 404], ["GET", "http://127.0.0.1:1/", undefined]] as any);
    expect(of("resource")[0].request.url).toBe(`${preview}/gone.png`);
    expect(of("csp")[0].message).toContain("connect-src");
    await page.run("page.clearErrors()");
    await Bun.sleep(200);
    expect(await page.run("page.errors")).toEqual([]);
  });

  /** How much of the last picture isn't as the browser itself draws it. */
  const differs = async (): Promise<number> => {
    const real = await page.send("Page.captureScreenshot", { clip: { x: 100, y: 50, width: 600, height: 500, scale: 1 } });
    return page.run<number>(`(async () => {
      const load = async (u) => { const b = await createImageBitmap(await (await fetchData(u))); const c = new OffscreenCanvas(1200, 1000).getContext("2d"); c.drawImage(b, 0, 0); return c.getImageData(0, 0, 1200, 1000).data; };
      const fetchData = async (u) => { const s = atob(u.split(",")[1]); return new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type: "image/png" }); };
      const [a, b] = [await load(png), await load("data:image/png;base64,${real.data}")];
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
      return n / (a.length / 4);
    })()`);
  };

  test("a picture of what is visible, and of one element", async () => {
    const shot = await page.run("shoot('view')");
    if (process.env.MINDHEAD_E2E_SHOTS) {
      writeFileSync(join(process.env.MINDHEAD_E2E_SHOTS, "ours.png"), Buffer.from((await page.run<string>("png")).split(",")[1]!, "base64"));
      writeFileSync(join(process.env.MINDHEAD_E2E_SHOTS, "real.png"), Buffer.from((await page.send("Page.captureScreenshot", { clip: { x: 100, y: 50, width: 600, height: 500, scale: 1 } })).data, "base64"));
    }
    expect(shot).toMatchObject({ width: 1200, height: 1000, ratio: 2, viewport: { width: 600, height: 500 }, box: { x: 0, y: 0, width: 600, height: 500 } });
    expect(shot.missing).toEqual([]);
    const at = async (x: number, y: number) => page.run<string>(`at(${x}, ${y})`);
    expect(await at(300, 20)).toBe("0,100,0");
    expect(await at(590, 490)).toBe("240,240,255");
    expect(await differs()).toBeLessThan(0.01);
    const one = await page.run(`shoot({ selector: ".buy" })`);
    expect(one.box.width).toBeLessThan(200);
    expect(await at(12, 4)).toBe("200,0,100");
    await expect(page.run(`shoot({ selector: ".nothing" })`)).rejects.toThrow("no such element");
  });

  const pick = () => page.run("void (window.choice = page.pick())");

  test("an element is picked with the mouse, and the page doesn't notice", async () => {
    await pick();
    await page.until("window.page.picking");
    const { x, y } = { x: 100 + 60, y: 50 + 130 };
    await page.click(x, y);
    const el = await page.run("choice");
    expect(el).toMatchObject({ selector: '[data-testid="buy"]', tag: "button", classes: ["buy"], role: "button", name: "Buy now", text: "Buy now", url: `${preview}/`, source: { file: "src/buy.tsx", line: 12, column: 5, by: "data-source" } });
    expect(el.html).toStartWith("<button class");
    expect(el.styles).toMatchObject({ display: "inline-block", "background-color": "rgb(200, 0, 100)" });
    expect(el.box.width).toBeGreaterThan(50);
    await Bun.sleep(200);
    expect(await page.run("page.location.title")).toBe("Shop");
    expect(await page.run("page.picking")).toBe(false);
    // The picture of what was picked, without the frame around it.
    await page.run("shoot('picked')");
    expect(await page.run("at(12, 4)")).toBe("200,0,100");
  });

  test("with the keys: up, down, and Escape", async () => {
    await pick();
    await page.until("window.page.picking");
    await page.move(160, 180);
    await Bun.sleep(100);
    await page.key("ArrowUp");
    await page.key("Enter");
    expect((await page.run("choice")).tag).toBe("main");
    await pick();
    await page.until("window.page.picking");
    await Bun.sleep(100);
    await page.key("Escape");
    expect(await page.run("choice.then((e) => e === undefined)")).toBe(true);
  });

  test("a scrolled page looks scrolled", async () => {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 400, y: 400, deltaX: 0, deltaY: 600 });
    await Bun.sleep(600);
    await page.run("shoot('view')");
    expect(await differs()).toBeLessThan(0.01);
    // What is fixed stayed, and what sticks is right below it.
    expect(await page.run("at(300, 20)")).toBe("0,100,0");
    expect(await page.run("at(300, 50)")).toBe("0,0,200");
    expect(await page.run("at(300, 100)")).toBe("240,240,255");
  });

  test("where it is, and going elsewhere", async () => {
    expect(await page.run("page.navigate('#part')")).toBe(true);
    await page.until(`page.location.url.endsWith("/#part")`);
    expect(await page.run("page.navigate('/two')")).toBe(true);
    await page.until(`page.connected && page.location.title === "Two"`);
    expect(await page.run("page.location")).toMatchObject({ url: `${preview}/two`, canGoBack: true });
    expect(await page.run("page.errors")).toEqual([]);
    await page.run("page.back()");
    await page.until(`page.connected && page.location.title !== "Two"`);
    await page.run("page.navigate('/data')");
    await page.until("!page.connected");
    await Bun.sleep(300);
    expect(await page.run("page.connected")).toBe(false);
    await expect(page.run("page.capture()")).rejects.toThrow("can't be reached");
    // Without the script in there, the window can still show another page.
    await page.run("page.navigate('/two')");
    await page.until(`page.connected && page.location.title === "Two"`);
    await page.run("page.reload()");
    await page.until(`page.connected && page.location.title === "Two"`);
    await page.run("again()");
    await page.until(`page.connected && page.location.title === "Shop"`);
  });

  test("an error right before the page goes elsewhere is still told", async () => {
    await page.run("page.navigate('/leaves')");
    await page.until(`page.connected && page.location.title === "Two"`);
    expect(await page.run("shown")).toContain(`${preview}/leaves Error: right before it left`);
    expect(await page.run("page.load.url")).toBe(`${preview}/two`);
  });

  test("errors in frames are found, with the frame's address, and a frame can't speak for the page", async () => {
    await page.run(`(() => { window.pressed = []; addEventListener("keydown", (e) => pressed.push(e.code), true); })()`);
    await page.run("page.navigate('/frames')");
    await page.until(`page.connected && page.errors.filter((e) => e.count === 3).length === 2 && !!page.elsewhere`);
    // The keyboard is in the first frame, where a key that was pressed would come from.
    await page.click(400, 100);
    await Bun.sleep(500);
    const errors: any[] = await page.run("page.errors");
    expect(errors.map((e) => [e.message, e.frame, e.page, e.count]).sort()).toEqual([["Error: in the frame", `${beside}/inner?deep`, `${preview}/frames`, 3], ["Error: in the frame", `${preview}/inner`, `${preview}/frames`, 3]].sort());
    expect(errors[0].source.url).toEndWith("/inner.js");
    expect(await page.run("page.elsewhere")).toEqual([new URL(elsewhere).host]);
    expect(await page.run("page.location")).toMatchObject({ url: `${preview}/frames`, title: "Frames" });
    expect(await page.run("page.load.url")).toBe(`${preview}/frames`);
    expect(await page.run("document.activeElement.localName")).toBe("iframe");
    expect(await page.run("pressed")).toEqual([]);
    // They are the page's now, so they go with it.
    await page.run("page.navigate('/two')");
    await page.until(`page.connected && page.location.title === "Two"`);
    expect(await page.run("[page.errors, page.elsewhere ?? null]")).toEqual([[], null]);
  });

  test("a page beside this one can't report errors to it", async () => {
    await page.run("page.navigate('/hears')");
    await page.until(`page.connected && page.location.title === "Hears"`);
    await page.run(`void document.body.append(Object.assign(document.createElement("iframe"), { id: "sibling", src: "${beside}/sibling" }))`);
    // What it said last has arrived, so what it said before that has, too.
    await page.until(`page.location.title === "Hears, sibling"`);
    // Once it goes elsewhere, the browser doesn't say any more who sent its last words.
    await page.run(`void (document.getElementById("sibling").src = "${beside}/two-framed")`);
    await page.until(`page.location.title === "Hears, sibling, sibling that left"`);
    await Bun.sleep(300);
    expect(await page.run("[page.errors, page.elsewhere ?? null]")).toEqual([[], null]);
    await page.run(`document.getElementById("sibling").remove()`);
  });

  /** Opens the page with the frame, at its own port or beside it. */
  const withFrame = async (where: "near" | "beside", what: string) => {
    await page.run("page.navigate('/two')");
    await page.until(`page.connected && page.location.title === "Two"`);
    await page.run(`(() => { shown.length = 0; page.navigate("/with?${where}#${what}"); })()`);
    await page.until(`shown.some((s) => s.startsWith("${preview}/with"))`);
  };

  for (const where of ["near", "beside"] as const) {
    const port = where === "near" ? "its own port" : "another port";

    test(`an error in a frame of ${port} right before the page goes elsewhere is still told`, async () => {
      for (const what of ["moves", ...(where === "near" ? ["leaves"] : [])]) {
        await withFrame(where, what);
        await page.until(`page.connected && page.location.title === "Two"`);
        expect(await page.run("shown")).toContain(`${preview}/with?${where}#${what} ${what === "leaves" ? "as it left" : "before it moved aa"}`);
        expect(await page.run("page.errors")).toEqual([]);
      }
    });

    test(`an error in a frame of ${port} belongs to the address the page had at the time`, async () => {
      for (const [what, count] of [[where === "near" ? "pushes" : "routes", 1], ["many", 60]] as const) {
        await withFrame(where, what);
        await page.until(`page.location.url === "${preview}/after"`);
        await page.until(`page.errors.length === ${count}`);
        const errors: any[] = await page.run("page.errors");
        expect([...new Set(errors.map((e) => e.page))]).toEqual([`${preview}/with?${where}#${what}`]);
        expect(new Set(errors.map((e) => e.message)).size).toBe(count);
      }
    });

    test(`an error of a frame of ${port} that goes elsewhere by itself is told`, async () => {
      await withFrame(where, "goes");
      await page.until("page.errors.length === 1");
      expect(await page.run("page.errors")).toMatchObject([{ message: "as the frame went", frame: `${where === "near" ? preview : beside}/does#goes` }]);
    });
  }

  test("the page keeps its keys but for Mindhead's, and can only claim one while it has the keyboard", async () => {
    await page.run(`(() => { window.heard = []; addEventListener("keydown", (e) => heard.push(e.code + " " + e.target.localName), true); document.activeElement.blur(); })()`);
    await page.run("page.navigate('/keys')");
    await page.until(`page.connected && page.location.url.endsWith("/keys")`);
    await Bun.sleep(500);
    expect(await page.run("heard")).toEqual([]);
    await page.click(400, 300);
    await page.until(`heard.includes("KeyG iframe")`);
    await press(page, "KeyK");
    await page.until(`heard.includes("KeyK iframe")`);
    await press(page, "KeyE");
    await press(page, "KeyK", 0);
    await page.until(`page.location.title === "keydown KeyE, keyup KeyE, keydown KeyK, keyup KeyK"`);
    expect(await page.run(`heard.filter((k) => k !== "KeyG iframe")`)).toEqual(["KeyK iframe"]);
  });

  test("the page doesn't get the end of a shortcut that another key overlaps", async () => {
    await page.run("page.navigate('/two')");
    await page.until(`page.connected && page.location.title === "Two"`);
    await page.run("page.navigate('/keys')");
    await page.until(`page.connected && page.location.url.endsWith("/keys")`);
    await page.click(400, 300);
    const send = (type: string, code: string, modifiers = 2 | 8, more = {}) => page.send("Input.dispatchKeyEvent", { type, code, key: code.replace("Key", ""), modifiers, ...more });
    for (const [type, code] of [["rawKeyDown", "KeyK"], ["rawKeyDown", "KeyE"], ["keyUp", "KeyK"], ["keyUp", "KeyE"]] as const) await send(type, code);
    await page.until(`page.location.title.endsWith("keyup KeyE")`);
    expect(await page.run("page.location.title")).toBe("keydown KeyE, keyup KeyE");
    // The modifiers go up first: what repeats now is still the shortcut, not a letter.
    await send("rawKeyDown", "KeyK");
    await send("rawKeyDown", "KeyK", 0, { autoRepeat: true });
    await send("keyUp", "KeyK", 0);
    // Its end can stay unseen, as with ⌘ on a Mac. Then the next press is the page's, all of it.
    await send("rawKeyDown", "KeyK");
    await press(page, "KeyK", 0);
    await press(page, "KeyA", 0);
    await page.until(`page.location.title.endsWith("keyup KeyA")`);
    expect(await page.run("page.location.title")).toBe("keydown KeyE, keyup KeyE, keydown KeyK, keyup KeyK, keydown KeyA, keyup KeyA");
  });

  test("the cropped PNG blacks out the capture at every editor zoom", async () => {
    await page.run("page.navigate('/secret')");
    await page.until(`page.connected && page.location.url.endsWith("/secret")`);
    await page.run("editCapture()");
    await page.until(`(() => {
      const picture = document.querySelector(".shot-picture");
      if (!picture) return false;
      const surface = picture.parentElement;
      const fit = Math.min(1, surface.clientWidth / 1200, surface.clientHeight / 1000);
      return Math.abs(picture.getBoundingClientRect().height - 1000 * fit) < 1;
    })()`);

    const download = () => page.run<{
      width: number; height: number; secret: number; unmasked: number; corner: string; outside: string; bytes: string;
    }>(`(async () => {
      const button = [...document.querySelectorAll("dialog footer button")].find(b => b.textContent === "Download");
      const blob = await new Promise((resolve, reject) => {
        // Read the file handed to the browser, without saving a copy to its downloads folder.
        const click = HTMLAnchorElement.prototype.click;
        const timer = setTimeout(() => {
          HTMLAnchorElement.prototype.click = click;
          reject(new Error("The editor did not download a PNG."));
        }, 2000);
        HTMLAnchorElement.prototype.click = function () {
          HTMLAnchorElement.prototype.click = click;
          clearTimeout(timer);
          fetch(this.href).then(response => response.blob()).then(resolve, reject);
        };
        button.click();
      });
      const image = await createImageBitmap(blob);
      const { width, height } = image;
      const ctx = new OffscreenCanvas(width, height).getContext("2d");
      ctx.drawImage(image, 0, 0);
      image.close();
      const pixels = ctx.getImageData(0, 0, width, height).data;
      const at = (x, y) => pixels.slice(4 * (y * width + x), 4 * (y * width + x + 1)).join();
      const [start, end] = window.maskPoints ?? [];
      const masked = start && end && {
        left: Math.floor(start.x) - 520, top: Math.floor(start.y) - 440,
        right: Math.ceil(end.x) - 520, bottom: Math.ceil(end.y) - 440,
      };
      let secret = 0, unmasked = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x);
        const [r, g, b, a] = pixels.subarray(i, i + 4);
        if (r === 236 && g === 17 && b === 93) secret++;
        if (masked && x >= masked.left && x < masked.right && y >= masked.top && y < masked.bottom
          && (r > 17 || r !== g || g !== b || a !== 255)) unmasked++;
      }
      return { width, height, secret, unmasked, corner: at(0, 0), outside: at(12, 60),
        bytes: new Uint8Array(await blob.arrayBuffer()).join() };
    })()`);

    const cropped = { width: 160, height: 120, corner: "7,188,91,255", outside: "240,240,255,255" };
    expect(await download()).toMatchObject({ ...cropped, secret: 72 * 48 });

    // Reversing direction after rounding or reaching a limit can expose other zooms.
    const paths = new Map<number, string[]>([[100, []]]);
    for (const [zoom, path] of paths) {
      const { next, start, end } = await page.run<{
        next: Record<string, number>; start: number[]; end: number[];
      }>(`(async () => {
        const zoomButton = document.querySelector(".shot-zoom");
        const level = () => Number(zoomButton.getAttribute("aria-label").match(/\\d+/)[0]);
        const go = (steps) => {
          clickNow(zoomButton);
          for (const step of steps) clickNow(document.querySelector('[aria-label="' + step + '"]'));
        };
        resetDrawing();
        const path = ${JSON.stringify(path)};
        const next = {};
        for (const step of ["Zoom out", "Zoom in"]) {
          go([...path, step]);
          next[step] = level();
        }
        go(path);
        if (level() !== ${zoom}) throw new Error("Unexpected editor zoom " + level());
        clickNow(document.querySelector('[aria-keyshortcuts="B"]'));
        const picture = document.querySelector(".shot-picture");
        const surface = picture.parentElement;
        surface.scrollLeft = (surface.scrollWidth - surface.clientWidth) / 2;
        surface.scrollTop = (surface.scrollHeight - surface.clientHeight) / 2;
        // Give the browser a frame to apply the scroll before dispatching a mouse event.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = picture.getBoundingClientRect();
        window.maskPoints = [];
        for (const type of ["pointerdown", "pointerup"]) {
          picture.addEventListener(type, e => {
            const bounds = picture.getBoundingClientRect();
            maskPoints.push({ x: (e.clientX - bounds.left) * 1200 / bounds.width, y: (e.clientY - bounds.top) * 1000 / bounds.height });
          }, { once: true });
        }
        const point = (x, y) => [rect.left + x * rect.width / 1200, rect.top + y * rect.height / 1000];
        return { next, start: point(550, 465), end: point(650, 535) };
      })()`);
      for (const [step, level] of Object.entries(next)) if (!paths.has(level)) paths.set(level, [...path, step]);
      const mouse = (type: string, [x, y]: number[], buttons: number) =>
        page.send("Input.dispatchMouseEvent", { type, x, y, buttons, ...(type === "mouseMoved" ? {} : { button: "left", clickCount: 1 }) });
      await mouse("mousePressed", start, 1);
      await mouse("mouseMoved", end, 1);
      await mouse("mouseReleased", end, 0);
      expect(await page.run("maskPoints.length"), `at ${zoom}% of fit`).toBe(2);
      const { bytes, ...pixels } = await download();
      expect(pixels, `at ${zoom}% of fit`).toEqual({ ...cropped, secret: 0, unmasked: 0 });
      await page.run('clickNow(document.querySelector(".shot-zoom"))');
      expect((await download()).bytes === bytes, `same drawing at ${zoom}% and fit`).toBe(true);
    }
    expect(Math.min(...paths.keys())).toBe(50);
    expect(Math.max(...paths.keys())).toBe(400);
  }, 120_000);
});

describe.skipIf(!hasBrowser)("Mindhead's window, with the keyboard in the previewed page", () => {
  const closing: (() => unknown)[] = [];
  let page: Page;
  beforeAll(async () => {
    const server = await serve({ port: 0, demo: createDemo() });
    closing.push(() => server.stop());
    const browser = await startBrowser();
    closing.push(() => browser.stop());
    page = await browser.open(`${server.info.url}/#/w/w_checkout/preview/5173`);
    closing.push(() => page.close());
    await page.until(`document.querySelector('[aria-label="Pick an element"]:not(:disabled)') !== null`);
  }, 60_000);
  afterAll(async () => { for (const close of closing.reverse()) await close(); });

  /** On the page's own ground, away from what does something. */
  const clickIn = async () => {
    const { x, y } = await page.run(`(() => { const b = document.querySelector("iframe").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.bottom - 10 }; })()`);
    await page.click(x, y);
    await page.until(`document.activeElement.localName === "iframe"`);
  };

  test("picking starts and stops", async () => {
    await clickIn();
    await press(page, "KeyB");
    await page.until(`document.querySelector('[aria-label="Stop picking"]') !== null`);
    await press(page, "KeyB");
    await page.until(`document.querySelector('[aria-label="Pick an element"]') !== null`);
    // The rest of a click that chose something is kept from the page for a moment, so one right now would be too.
    await Bun.sleep(300);
  });

  test("the search opens, and has the keyboard", async () => {
    await clickIn();
    await press(page, "KeyK");
    await page.until(`document.activeElement.matches('dialog[open] [aria-label="Search agents and commands"]')`);
    // The browser closes a dialog itself, and goes by the number of the key.
    await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await page.until(`!document.querySelector("dialog[open]")`);
  });

  test("a screenshot is taken", async () => {
    await clickIn();
    await press(page, "KeyY");
    await page.until(`document.querySelector("dialog[open] .shot-picture") !== null`);
  });

  test("an error is still there after a link was followed", async () => {
    // Wide enough for the link to be at the right of the page's own header.
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.run(`document.querySelector("dialog[open]")?.close()`);
    const said = `document.querySelector('[aria-label^="Errors of the page"]').getAttribute("data-tip")`;
    await page.until(`/^[1-9].* errors?/.test(${said})`);
    expect(await page.run(said)).not.toContain("earlier");
    const { x, y } = await page.run(`(() => { const b = document.querySelector("iframe").getBoundingClientRect(); return { x: b.right - 70, y: b.y + 32 }; })()`);
    await page.click(x, y);
    await page.until(`document.querySelector('[aria-label="Path"]').value === "/checkout"`);
    await page.until(`/from earlier loads$/.test(${said})`);
    await page.run(`document.querySelector('[aria-label^="Errors of the page"]').click()`);
    await page.until(`document.querySelectorAll(".preview-load-head").length === 2`);
    await page.run(`document.querySelectorAll(".preview-load-head")[1].click()`);
    await page.until(`document.querySelectorAll(".preview-load")[1].querySelectorAll(".preview-error").length > 0`);
    const [now, before] = await page.run(`[...document.querySelectorAll(".preview-load")].map((l) => l.textContent)`);
    expect(now).toStartWith("http://localhost:5173/checkout");
    expect(before).toMatch(/^http:\/\/localhost:5173\/\d/);
    // The picture that only the first page has.
    expect(before).toContain("BAG-02.svg");
    expect(now).not.toContain("BAG-02.svg");
  });
});
