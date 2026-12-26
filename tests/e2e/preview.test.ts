/** A page in the preview, in a real browser: the proxy, the script in the page and the window's hook together. Skipped without a browser, see browser.ts. */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { join } from "node:path";
import { relay } from "../../src/core/preview.ts";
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
  import { createRoot } from "react-dom/client";
  import { usePreviewBridge } from ${JSON.stringify(join(import.meta.dir, "../../src/web/preview-bridge.ts"))};
  const url = new URLSearchParams(location.search).get("url");
  function App() {
    const frame = useRef(null);
    const [turn, setTurn] = useState(0);
    window.page = usePreviewBridge(frame, new URL(url).origin);
    window.again = () => setTurn(turn + 1);
    return <iframe key={turn} ref={frame} src={url} style={{ position: "absolute", left: 100, top: 50, width: 600, height: 500, border: 0 }} sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals" />;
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

describe.skipIf(!hasBrowser)("the preview in a browser", () => {
  const closing: (() => void)[] = [];
  let browser: Awaited<ReturnType<typeof startBrowser>>;
  let page: Page;
  let preview = "";

  beforeAll(async () => {
    const app = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === "/font.woff2") return new Response(FONT);
      const file = FILES[pathname];
      return file ? new Response(file[1], { headers: { "Content-Type": file[0], ...(file[0] === "text/html" ? { "X-Frame-Options": "DENY" } : {}) } }) : new Response("no", { status: 404 });
    } });
    const entry = join(import.meta.dir, "window.tsx");
    const built = await Bun.build({ entrypoints: [entry], files: { [entry]: WINDOW }, target: "browser", define: { "process.env.NODE_ENV": '"production"' } });
    const script = await built.outputs[0]!.text();
    const host = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => (new URL(req.url).pathname === "/w.js" ? new Response(script, { headers: { "Content-Type": "text/javascript" } }) : new Response(`<!doctype html><div id="root"></div><script src="/w.js"></script>`, { headers: { "Content-Type": "text/html", "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-src http://localhost:*; frame-ancestors 'none'" } })) });
    const sockets = new Set<Socket>();
    const proxy = createServer({ pauseOnConnect: true, allowHalfOpen: true }, (s) => { sockets.add(s); void relay(s, { port: app.port!, windows: [`http://127.0.0.1:${host.port}`] }); });
    await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
    preview = `http://localhost:${(proxy.address() as AddressInfo).port}`;
    browser = await startBrowser();
    page = await browser.open(`http://127.0.0.1:${host.port}/?url=${encodeURIComponent(`${preview}/`)}`);
    closing.push(() => browser.stop(), () => void app.stop(true), () => void host.stop(true), () => { proxy.close(); for (const s of sockets) s.destroy(); });
    await page.until("window.page?.connected");
  }, 60_000);
  afterAll(async () => { await page?.close(); for (const close of closing) close(); });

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
    await Bun.sleep(500);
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
    await Bun.sleep(500);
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
    expect(await page.run("page.navigate('https://example.com/')")).toBe(false);
    expect(await page.run("page.navigate('javascript:alert(1)')")).toBe(false);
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
});
