/** The proxy that puts a script into previewed pages, in front of servers that behave in all kinds of ways. */

import { afterEach, expect, test } from "bun:test";
import { connect, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { brotliCompressSync, deflateSync, gzipSync, zstdCompressSync } from "node:zlib";
import { tempDir } from "../home.ts";
import { loosened, Previews, relay, withTag } from "../../src/core/preview.ts";
import { Forwards } from "../../src/core/forwards.ts";
import { Store } from "../../src/core/store.ts";
import { PREVIEW_SCRIPT } from "../../src/shared/preview.ts";

const closing: (() => void)[] = [];
afterEach(() => { for (const close of closing.splice(0)) close(); });

const MINE = "http://127.0.0.1:4310";
const PAGE = `<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><title>Größe</title></head><body><p>Hallo</p></body></html>`;

const listen = (server: Server): Promise<number> => new Promise((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

/** A server and the proxy in front of it. */
async function inFront(server: { port: number }, windows = [MINE]) {
  const seen: Socket[] = [];
  const proxy = createServer({ pauseOnConnect: true, allowHalfOpen: true }, (socket) => { seen.push(socket); void relay(socket, { port: server.port, also: [3000], windows }); });
  const port = await listen(proxy);
  closing.push(() => { proxy.close(); for (const s of seen) s.destroy(); });
  return { port, at: `http://localhost:${port}` };
}

/** One that sends exactly these bytes for every request, piece by piece. */
async function raw(...pieces: (string | Uint8Array)[]) {
  const got: string[] = [];
  const server = createServer((socket) => {
    socket.setNoDelay(true);
    socket.on("error", () => {});
    socket.on("data", async (d) => { got.push(String(d)); for (const p of pieces) { socket.write(p); await Bun.sleep(1); } socket.end(); });
  });
  const port = await listen(server);
  closing.push(() => server.close());
  return { port, got };
}

function web(fetch: (req: Request) => Response | Promise<Response>) {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 0, fetch });
  closing.push(() => void server.stop(true));
  return server as { port: number };
}

const html = (body: BodyInit, headers: Record<string, string> = {}) => new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8", ...headers } });
const times = (text: string) => text.split(`src="${PREVIEW_SCRIPT}"`).length - 1;
const without = (text: string) => text.replace(/<script src="\/__mindhead\/preview\.js"[^>]*><\/script>/, "");

test("a page gets the script once, first in its head, and is otherwise what it was", async () => {
  const { at } = await inFront(web(() => html(PAGE, { ETag: '"1"', "Last-Modified": "now", "Cache-Control": "max-age=999" })));
  const r = await fetch(at);
  const text = await r.text();
  expect(times(text)).toBe(1);
  expect(without(text)).toBe(PAGE);
  expect(text).toMatch(/<head><script src="\/__mindhead\/preview\.js" nonce="[^"]+" data-parents="http:\/\/127\.0\.0\.1:4310"><\/script><meta/);
  // A copy in the browser's cache would have the script of an older Mindhead.
  expect([r.headers.get("etag"), r.headers.get("last-modified"), r.headers.get("cache-control")]).toEqual([null, null, "no-store"]);
  const script = await fetch(at + PREVIEW_SCRIPT);
  expect(script.headers.get("content-type")).toContain("javascript");
  expect(await script.text()).toContain("mindhead");
});

test("compressed pages are read, whatever they are compressed with", async () => {
  for (const [name, pack] of [["gzip", gzipSync], ["br", brotliCompressSync], ["deflate", deflateSync], ["zstd", zstdCompressSync]] as const) {
    const { at } = await inFront(web(() => html(new Uint8Array(pack(PAGE)), { "Content-Encoding": name })));
    const r = await fetch(at, { decompress: false } as RequestInit);
    expect(r.headers.get("content-encoding")).toBeNull();
    const text = await r.text();
    expect([name, times(text), without(text)]).toEqual([name, 1, PAGE]);
  }
  // One that nobody knows stays as it is.
  const odd = await inFront(await raw("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Encoding: odd\r\nContent-Length: 4\r\n\r\nabcd"));
  expect(await (await fetch(odd.at, { decompress: false } as RequestInit)).text()).toBe("abcd");
});

test("a page in chunks that are cut anywhere, one that ends with the connection, and one from an old server", async () => {
  const chunk = (s: string) => `${Buffer.byteLength(s).toString(16)};x=y\r\n${s}\r\n`;
  const pieces = PAGE.match(/[^]{1,7}/g)!.map(chunk).join("").match(/[^]{1,11}/g)!;
  const chunked = await inFront(await raw("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nTransfer-Encoding: chunked\r\n\r\n", ...pieces, "0\r\nX-Late: 1\r\n\r\n"));
  expect(without(await (await fetch(chunked.at)).text())).toBe(PAGE);
  const closed = await inFront(await raw("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n", PAGE));
  expect(without(await (await fetch(closed.at)).text())).toBe(PAGE);
  const old = await inFront(await raw(`HTTP/1.0 200 OK\r\nContent-Type: text/html\r\nContent-Length: ${Buffer.byteLength(PAGE)}\r\n\r\n`, PAGE));
  const text = await (await fetch(old.at)).text();
  expect([times(text), without(text)]).toEqual([1, PAGE]);
});

test("a page that comes slowly is passed on as it comes", async () => {
  let more = () => {};
  const { at } = await inFront(web(() => html(new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode("<html><head></head><body>one")); await new Promise<void>((done) => { more = done; }); c.enqueue(new TextEncoder().encode("two")); c.close(); } }))));
  const reader = (await fetch(at)).body!.getReader();
  let text = "";
  while (!text.includes("one")) text += new TextDecoder().decode((await reader.read()).value);
  expect(times(text)).toBe(1);
  more();
  for (let r; !(r = await reader.read()).done; ) text += new TextDecoder().decode(r.value);
  expect(text).toEndWith("onetwo");
});

test("what a script fetches, and what isn't HTML, goes through byte by byte", async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(300_000));
  const server = web((req) => {
    const path = new URL(req.url).pathname;
    if (path === "/part") return html("<li>one</li>");
    if (path === "/file") return html(PAGE, { "Content-Disposition": "attachment" });
    if (path === "/zip") return new Response(gzipSync(bytes), { headers: { "Content-Type": "application/json", "Content-Encoding": "gzip", ETag: '"z"' } });
    return new Response(bytes, { headers: { "Content-Type": "image/png", ETag: '"p"', "Cache-Control": "max-age=5" } });
  });
  const { at } = await inFront(server);
  expect(await (await fetch(`${at}/part`, { headers: { "Sec-Fetch-Dest": "empty" } })).text()).toBe("<li>one</li>");
  expect(times(await (await fetch(`${at}/part`, { headers: { "Sec-Fetch-Dest": "iframe" } })).text())).toBe(1);
  expect(await (await fetch(`${at}/file`)).text()).toBe(PAGE);
  const png = await fetch(`${at}/x`);
  expect(Buffer.from(await png.arrayBuffer()).equals(bytes)).toBe(true);
  expect([png.headers.get("etag"), png.headers.get("cache-control")]).toEqual(['"p"', "max-age=5"]);
  const zip = await fetch(`${at}/zip`, { decompress: false } as RequestInit);
  expect(zip.headers.get("content-encoding")).toBe("gzip");
  expect(Buffer.from(await zip.arrayBuffer()).equals(gzipSync(bytes))).toBe(true);
});

test("the whole answer is the same to the byte, and so is the question", async () => {
  const answer = "HTTP/1.1 206 Partial Content\r\ncontent-TYPE: text/html\r\nX-Odd:   spaces \r\nContent-Range: bytes 0-3/9\r\nSet-Cookie: a=1\r\nSet-Cookie: b=2\r\nContent-Length: 4\r\n\r\nabcd";
  const server = await raw(answer);
  const { port } = await inFront(server);
  const ask = "POST /a?b HTTP/1.1\r\nhost: localhost\r\nRANGE: bytes=0-3\r\nContent-Length: 5\r\n\r\nhello";
  const got = await new Promise<string>((done) => { let all = ""; const s = connect(port, "127.0.0.1", () => s.write(ask)); s.on("data", (d) => { all += d; }); s.on("close", () => done(all)); });
  expect(got).toBe(answer);
  expect(server.got.join("")).toBe(ask);
});

test("many requests on one connection, with bodies both ways", async () => {
  const { port } = await inFront(web(async (req) => (req.method === "GET" ? html(PAGE) : new Response(`${(await req.arrayBuffer()).byteLength}`))));
  const s = connect(port, "127.0.0.1");
  closing.push(() => s.destroy());
  let all = "";
  s.on("data", (d) => { all += d; });
  // All at once: the answers have to come in turn.
  s.write(`GET / HTTP/1.1\r\nHost: x\r\n\r\nPOST / HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n0\r\n\r\nGET ${PREVIEW_SCRIPT} HTTP/1.1\r\nHost: x\r\n\r\nHEAD / HTTP/1.1\r\nHost: x\r\n\r\nPOST / HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Length: 2\r\n\r\nab`);
  // The last one ends the connection, so what has come by then is all there is.
  await new Promise((done) => s.on("close", done));
  const answers = all.split("HTTP/1.1 200").slice(1);
  expect(answers).toHaveLength(5);
  expect(times(answers[0]!)).toBe(1);
  expect(answers[1]).toEndWith("\r\n\r\n3");
  expect(answers[2]).toContain("text/javascript");
  expect(answers[4]).toEndWith("\r\n\r\n2");
});

test("a large answer waits for who reads it, and isn't kept in memory", async () => {
  // 40 MB in all. While nobody reads, what is under way is in the system's buffers and ours.
  const all = 160;
  let sent = 0;
  const block = Buffer.alloc(256 * 1024, 7);
  const server = createServer((socket) => {
    socket.on("error", () => {});
    socket.once("data", () => {
      socket.write("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nTransfer-Encoding: chunked\r\n\r\n");
      const go = () => { while (sent < all) { sent++; if (!socket.write(Buffer.concat([Buffer.from(`${block.length.toString(16)}\r\n`), block, Buffer.from("\r\n")]))) return void socket.once("drain", go); } socket.write("0\r\n\r\n"); };
      go();
    });
  });
  const { port } = await inFront({ port: await listen(server) });
  closing.push(() => server.close());
  const s = connect(port, "127.0.0.1", () => s.write("GET /big HTTP/1.1\r\nHost: x\r\n\r\n"));
  s.pause();
  closing.push(() => s.destroy());
  // Until the server got to send something, and then nothing more for a while.
  for (let quiet = 0, before = 0; quiet < 50; before = sent) { await Bun.sleep(1); quiet = sent && sent === before ? quiet + 1 : 0; }
  expect(sent).toBeLessThan(120);
  let size = 0;
  await new Promise<void>((done) => {
    s.on("data", (d: Buffer) => { size += d.length; if (d.subarray(-5).equals(Buffer.from("0\r\n\r\n"))) done(); });
    s.resume();
  });
  expect(size).toBeGreaterThan(all * block.length);
}, 20_000);

test("events come one by one, and the server hears when nobody listens any more", async () => {
  let gone = false;
  let say = (_: string) => {};
  const { at } = await inFront(web((req) => { req.signal.addEventListener("abort", () => { gone = true; }); return new Response(new ReadableStream({ start(c) { say = (x) => c.enqueue(new TextEncoder().encode(x)); say("data: 1\n\n"); } }), { headers: { "Content-Type": "text/event-stream" } }); }));
  const stop = new AbortController();
  const reader = (await fetch(at, { signal: stop.signal })).body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe("data: 1\n\n");
  say("data: 2\n\n");
  expect(new TextDecoder().decode((await reader.read()).value)).toBe("data: 2\n\n");
  stop.abort();
  for (let i = 0; i < 400 && !gone; i++) await Bun.sleep(5);
  expect(gone).toBe(true);
});

test("a WebSocket for hot reload goes through", async () => {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req, s) => (s.upgrade(req, { headers: { "Sec-WebSocket-Protocol": "vite-hmr" } }) ? undefined : new Response("no")), websocket: { open: (ws) => void ws.send("connected"), message: (ws, m) => void ws.send(`echo ${m}`) } });
  closing.push(() => void server.stop(true));
  const { port } = await inFront(server as { port: number });
  const ws = new WebSocket(`ws://localhost:${port}/`, "vite-hmr");
  const heard: string[] = [];
  ws.onmessage = (e) => { heard.push(e.data); if (heard.length === 1) ws.send("hi"); };
  for (let i = 0; i < 400 && heard.length < 2; i++) await Bun.sleep(5);
  expect([ws.protocol, ...heard]).toEqual(["vite-hmr", "connected", "echo hi"]);
  const closed = new Promise((done) => { ws.onclose = done; });
  ws.close();
  await closed;
});

test("what breaks off arrives broken, and what isn't HTTP goes through", async () => {
  const short = await inFront(await raw("HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: 100\r\n\r\nhalf"));
  await expect(fetch(short.at).then((r) => r.arrayBuffer())).rejects.toThrow();
  const nobody = await inFront({ port: 1 });
  await expect(fetch(nobody.at)).rejects.toThrow();
  const other = await inFront(await raw("\x01pong"));
  const heard = await new Promise((done) => { const s = connect(other.port, "127.0.0.1", () => s.write("\x16\x03ping")); s.once("data", (d) => { done(String(d)); s.destroy(); }); });
  expect(heard).toBe("\x01pong");
});

test("a server that sends the browser to its own port keeps it in the preview", async () => {
  const to = async (where: string) => { const { at } = await inFront(web(() => new Response(null, { status: 302, headers: { Location: where } }))); return (await fetch(at, { redirect: "manual" })).headers.get("location")!.replace(at, "PREVIEW"); };
  expect(await to("http://localhost:3000/login?a=1")).toBe("PREVIEW/login?a=1");
  expect(await to("http://localhost:3001/login")).toBe("http://localhost:3001/login");
  expect(await to("https://example.com/")).toBe("https://example.com/");
  expect(await to("/here")).toBe("/here");
});

// ── Policies ─────────────────────────────────────────────────────────────

const allow = { script: "http://localhost:9/s.js", nonce: "N", windows: [MINE] };

test("a policy gets exceptions for the script, its picture and the window, and no others", () => {
  expect(loosened("default-src 'self'; connect-src 'none'", allow)).toBe("default-src 'self'; connect-src 'none'; script-src 'self' http://localhost:9/s.js; img-src 'self' data:");
  expect(loosened("script-src 'none'; frame-ancestors 'none'", allow)).toBe(`script-src http://localhost:9/s.js; frame-ancestors ${MINE}`);
  // The more exact rule is the one that counts.
  expect(loosened("script-src 'self'; script-src-elem 'self'; img-src *", allow)).toBe("script-src 'self'; script-src-elem 'self' http://localhost:9/s.js; img-src * data:");
  // An address doesn't count here, and a nonce would switch "unsafe-inline" off there.
  expect(loosened("script-src 'nonce-a' 'strict-dynamic'", allow)).toBe("script-src 'nonce-a' 'strict-dynamic' 'nonce-N'");
  expect(loosened("script-src 'unsafe-inline'", allow)).not.toContain("nonce");
  // Each of several has to agree.
  expect(loosened("script-src 'self', script-src a.com;", allow)).toBe("script-src 'self' http://localhost:9/s.js, script-src a.com http://localhost:9/s.js");
  expect(loosened("upgrade-insecure-requests", allow)).toBe("upgrade-insecure-requests");
});

test("policies in the header and in the page both get them, and so does who allows no frames", async () => {
  const page = `<!doctype html><html><head><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="script-src &#x27;self&#x27;"><title><meta></title></head><body><meta http-equiv="Content-Security-Policy" content="x"></body></html>`;
  const { at, port } = await inFront(web(() => html(page, { "Content-Security-Policy": "default-src 'none'", "X-Frame-Options": "DENY" })));
  const r = await fetch(at);
  const text = await r.text();
  expect(times(text)).toBe(1);
  expect(text).toContain(`content="script-src 'self' http://localhost:${port}${PREVIEW_SCRIPT}"><title>`);
  expect(text).toContain(`<body><meta http-equiv="Content-Security-Policy" content="x">`);
  expect(r.headers.get("x-frame-options")).toBeNull();
  const policy = r.headers.get("content-security-policy")!;
  expect(policy).toContain(`script-src http://localhost:${port}${PREVIEW_SCRIPT}`);
  expect(policy).toContain(`frame-ancestors ${MINE}`);
});

test("the script finds its place in pages of all shapes", () => {
  const put = (html: string, all = true) => withTag(html, all, "[S]", (p) => p);
  expect(put("<!-- <head> --><!DOCTYPE html>\n<html a='>'>\n<head x>\n<title>a</title>")).toBe("<!-- <head> --><!DOCTYPE html>\n<html a='>'>\n<head x>[S]\n<title>a</title>");
  expect(put("<!doctype html><p>no head")).toBe("<!doctype html>[S]<p>no head");
  expect(put("just words")).toBe("[S]just words");
  expect(put("")).toBe("[S]");
  expect(put("\xef\xbb\xbf<html><body>")).toBe("\xef\xbb\xbf<html>[S]<body>");
  expect(put("\xff\xfe<\0")).toBe("\xff\xfe<\0");
  expect(put("<header>x</header>")).toBe("[S]<header>x</header>");
  expect(put("<head><script>'<head>'")).toBe("<head>[S]<script>'<head>'");
  // It waits until it knows, and no longer.
  for (const part of ["", "<", "<!-", "<!doctype ht", "<html><hea", "<head><meta ", "<head><style>x"]) expect(put(part, false)).toBeUndefined();
  expect(put("<html><head></head>", false)).toBe("<html><head>[S]</head>");
  expect(put("<html><head><link><body>", false)).toBe("<html><head>[S]<link><body>");
});

// ── Opening and closing ──────────────────────────────────────────────────

test("a preview follows its forward, and has the same address again", async () => {
  const file = join(tempDir("mindhead-test-"), "mindhead.db");
  const server = web(() => html(PAGE));
  const start = () => {
    const store = new Store(file);
    store.workspaces.put({ id: "api", projectId: "p" } as any);
    let tell = () => {};
    let forwards: { workspaceId: string; port: number; localPort: number }[] = [];
    const app = {
      store, changed: () => queueMicrotask(() => tell()), on: (_: string, f: () => void) => { tell = f; return () => {}; },
      forwards: { all: () => forwards, to: async (workspaceId: string, port: number) => { app.set([{ workspaceId, port, localPort: server.port }]); store.forwards.put({ id: `${workspaceId}:${port}`, workspaceId, port, localPort: server.port }); return server.port; } },
      set: (f: typeof forwards) => { forwards = f; app.changed(); },
    };
    const previews = new Previews(app as any);
    previews.shownIn(MINE);
    previews.shownIn("nonsense; script-src *");
    previews.shownIn(null);
    previews.start();
    let on = true;
    const stop = () => { if (on) { on = false; previews.stop(); store.close(); } };
    closing.push(stop);
    return { app, store, previews, stop };
  };
  const until = async (what: () => unknown) => { for (let i = 0; i < 1000 && !what(); i++) await Bun.sleep(1); expect(what()).toBeTruthy(); };

  const a = start();
  await expect(a.previews.to("nobody", 3000)).rejects.toThrow("no such workspace");
  const { url, origin } = await a.previews.to("api", 3000);
  expect(a.previews.all()).toEqual([{ workspaceId: "api", port: 3000, url, origin }]);
  expect(url).toBe(`${origin}/`);
  expect(await (await fetch(url)).text()).toContain(`data-parents="${MINE}"`);
  expect(await a.previews.to("api", 3000)).toEqual({ url, origin });
  // The workspace stops, and is started again.
  a.app.set([]);
  await until(() => !a.previews.all().length);
  await expect(fetch(url)).rejects.toThrow();
  a.app.set([{ workspaceId: "api", port: 3000, localPort: server.port }]);
  await until(() => a.previews.all().length);
  expect(a.previews.all()[0]!.url).toBe(url);
  a.stop();

  const b = start();
  await b.app.forwards.to("api", 3000);
  await until(() => b.previews.all().length);
  expect(b.previews.all()[0]!.url).toBe(url);
  // A person closes the port: it isn't remembered any more.
  b.store.forwards.delete("api:3000");
  b.app.set([]);
  await until(() => !b.previews.all().length);
  expect(b.store.previews.all()).toEqual([]);
  await b.previews.to("api", 3000);
  await b.previews.close("api", 3000);
  expect(b.previews.all()).toEqual([]);
  expect(b.app.forwards.all()).toHaveLength(1);
});

test("with real forwards: opening a preview opens the port, and closing the port closes both", async () => {
  const server = web(() => html(PAGE));
  const store = new Store(join(tempDir("mindhead-test-"), "mindhead.db"));
  store.projects.put({ id: "p", name: "shop" } as any);
  store.workspaces.put({ id: "api", projectId: "p" } as any);
  const listeners = new Set<() => void>();
  let state = "running";
  const app: any = {
    store, changed: () => queueMicrotask(() => { for (const l of listeners) l(); }), on: (_: string, f: () => void) => { listeners.add(f); return () => listeners.delete(f); },
    workspaces: { all: () => [{ id: "api", projectId: "p", state, ports: [] }] },
    link: () => {
      if (state !== "running") throw new Error("api isn't running");
      return { tunnel: async (socket: Socket) => { const there = connect({ host: "127.0.0.1", port: server.port, allowHalfOpen: true }); there.on("error", () => socket.destroy()); socket.on("close", () => there.destroy()); socket.pipe(there).pipe(socket); } };
    },
  };
  app.forwards = new Forwards(app);
  app.previews = new Previews(app);
  app.previews.shownIn(MINE);
  app.forwards.start();
  app.previews.start();
  closing.push(() => { app.previews.stop(); app.forwards.stop(); store.close(); });
  const until = async (what: () => unknown) => { for (let i = 0; i < 1000 && !what(); i++) await Bun.sleep(1); expect(what()).toBeTruthy(); };

  const { url } = await app.previews.to("api", 38123);
  const [{ localPort }] = app.forwards.all();
  expect(times(await (await fetch(url)).text())).toBe(1);
  // The forward itself has nothing of it.
  expect(await (await fetch(`http://localhost:${localPort}/`)).text()).toBe(PAGE);
  // It is put on another number, and the preview goes along.
  await app.forwards.to("api", 38123, localPort + 7);
  await until(() => app.previews.all()[0]?.url === url);
  expect(times(await (await fetch(url)).text())).toBe(1);
  state = "stopped";
  app.changed();
  await until(() => !app.previews.all().length && !app.forwards.all().length);
  await expect(app.previews.to("api", 38123)).rejects.toThrow("isn't running");
  state = "running";
  app.changed();
  await until(() => app.previews.all().length);
  expect(app.previews.all()[0].url).toBe(url);
  await app.forwards.close("api", 38123);
  await until(() => !app.previews.all().length);
  expect(store.previews.all()).toEqual([]);
});

test("the script knows the other previews of its workspace, and none of another", async () => {
  const store = new Store(join(tempDir("mindhead-test-"), "mindhead.db"));
  for (const id of ["api", "web"]) store.workspaces.put({ id, projectId: "p" } as any);
  const server = web(() => html(PAGE));
  const forwards: { workspaceId: string; port: number; localPort: number }[] = [];
  const app = { store, changed: () => {}, on: () => () => {}, forwards: { all: () => forwards, to: async (workspaceId: string, port: number) => { forwards.push({ workspaceId, port, localPort: server.port }); store.forwards.put({ id: `${workspaceId}:${port}`, workspaceId, port, localPort: server.port }); } } };
  const previews = new Previews(app as any);
  previews.shownIn(MINE);
  closing.push(() => { previews.stop(); store.close(); });
  const tag = async (url: string) => /data-parents="[^"]*"(.*?)>/.exec(await (await fetch(url, { keepalive: false })).text())![1];
  const shop = await previews.to("api", 3000);
  await previews.to("web", 3000);
  expect(await tag(shop.url)).toBe("");
  const pay = await previews.to("api", 4000);
  expect(await tag(shop.url)).toBe(` data-beside="${pay.origin}"`);
  expect(await tag(pay.url)).toBe(` data-beside="${shop.origin}"`);
});
