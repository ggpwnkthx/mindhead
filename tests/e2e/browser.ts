/**
 * A real browser for a test, over its debugging protocol, without anything to install for it.
 *
 *   MINDHEAD_E2E_BROWSER   the address of one that runs ("http://127.0.0.1:9222"), or a
 *                          program to start. Otherwise a Chrome or Chromium that is installed.
 *
 * In a workspace: docker run -d --network host docker.io/chromedp/headless-shell
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Page {
  /** Runs an expression in the page and answers with what it, or its promise, comes to. */
  run<T = any>(expression: string): Promise<T>;
  send(method: string, params?: object): Promise<any>;
  move(x: number, y: number): Promise<void>;
  click(x: number, y: number): Promise<void>;
  key(key: string): Promise<void>;
  /** Waits until an expression is true. */
  until(expression: string): Promise<void>;
  close(): Promise<void>;
}

const given = process.env.MINDHEAD_E2E_BROWSER;
const program = given && !given.startsWith("http") ? given : ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome", "headless-shell"].map((n) => Bun.which(n)).find(Boolean);
export const hasBrowser = !!(given || program);

export async function startBrowser(): Promise<{ open(url: string): Promise<Page>; stop(): void }> {
  let address = given?.startsWith("http") ? given : "";
  let stop = () => {};
  async function launch(noSandbox: boolean) {
    const dir = mkdtempSync(join(tmpdir(), "mindhead-browser-"));
    let said = "";
    try {
      const proc = Bun.spawn([program!, "--headless", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", ...(noSandbox ? ["--no-sandbox"] : []), "about:blank"], { stdout: "ignore", stderr: "pipe" });
      for await (const chunk of proc.stderr) {
        const port = /ws:\/\/127\.0\.0\.1:(\d+)/.exec((said += new TextDecoder().decode(chunk)))?.[1];
        if (port) {
          address = `http://127.0.0.1:${port}`;
          stop = () => { proc.kill(); void proc.exited.then(() => rmSync(dir, { recursive: true, force: true })); };
          return;
        }
      }
    } finally {
      if (!address) rmSync(dir, { recursive: true, force: true });
    }
    if (!noSandbox && /no usable sandbox|suid sandbox helper|failed to move to new namespace|sandbox.*operation not permitted/i.test(said)) {
      await launch(true);
    } else {
      throw new Error(`the browser didn't start: ${said}`);
    }
  }
  if (!address) await launch(process.getuid?.() === 0);

  return {
    stop,
    async open(url) {
      const target = (await (await fetch(`${address}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" })).json()) as { id: string; webSocketDebuggerUrl: string };
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((done, fail) => { ws.onopen = done; ws.onerror = () => fail(new Error("no connection to the browser")); });
      const waiting = new Map<number, { done(r: any): void; fail(e: Error): void }>();
      let last = 0;
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) w?.fail(new Error(m.error.message));
        else w?.done(m.result);
      };
      const send = (method: string, params: object = {}) => new Promise<any>((done, fail) => { waiting.set(++last, { done, fail }); ws.send(JSON.stringify({ id: last, method, params })); });
      const mouse = (type: string, x: number, y: number, more = {}) => send("Input.dispatchMouseEvent", { type, x, y, ...more });
      const page: Page = {
        send,
        async run(expression) {
          const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
          return r.result.value;
        },
        move: async (x, y) => void (await mouse("mouseMoved", x, y)),
        async click(x, y) {
          await mouse("mouseMoved", x, y);
          await mouse("mousePressed", x, y, { button: "left", clickCount: 1 });
          await mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
        },
        async key(key) { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key }); },
        async until(expression) {
          for (let i = 0; i < 200; i++) { if (await page.run(expression)) return; await Bun.sleep(50); }
          throw new Error(`never true: ${expression}`);
        },
        close: async () => { ws.close(); await fetch(`${address}/json/close/${target.id}`); },
      };
      await send("Page.enable");
      await send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 800, deviceScaleFactor: 2, mobile: false });
      await send("Page.navigate", { url });
      return page;
    },
  };
}
