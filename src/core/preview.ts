/**
 * A forwarded port once more, for the window's preview: with our script in its pages.
 *
 * The window shows what an agent built in a frame of another origin, so it can't
 * see into it. To let a person pick an element, take a picture or read the
 * page's errors, a script of ours has to run in there (src/preview/inject.ts).
 * This is an HTTP proxy in front of the forward that adds one script tag to HTML
 * documents. Everything else goes through byte by byte as it comes, and the forward
 * itself stays what it was, for psql, curl and browser tabs.
 *
 * What the page can do with it. It is code that an agent wrote, or that somebody
 * talked an agent into writing, and nothing here trusts it:
 *
 * - Our script runs in the page's own world. The page can change it, listen to
 *   it, or talk to the window in its place. So it can lie about its errors, its
 *   elements and its pictures, and show a picture of something else. The window
 *   takes what comes as claims: checked, cut to size and shown as text
 *   (src/shared/preview.ts). It can also write instructions into them, for the
 *   agent they are sent to. That is no more than an agent can read in its own
 *   workspace anyway, but a person should see what they pass on.
 * - It can't make the window do anything. There is no message that asks for
 *   something, only answers and news.
 * - It is on another origin than Mindhead, as before: another port, so the
 *   browser keeps it from Mindhead's page, its storage and the token in it. The
 *   token never comes by here either, since it travels in a header that only the
 *   window sets. Nothing in the script or its tag is a secret.
 * - It gets nothing out of the workspace, or off this machine, that it couldn't
 *   get through the forward: the proxy leads to that one port and nowhere else.
 * - Other websites can put this address in a frame, too, as they can with the
 *   forward. The script answers only to a parent whose origin is a window of
 *   Mindhead: one that has shown the token. These origins are in the tag.
 * - The script is also in frames inside of the page that come through here, from this
 *   port or from another one of the same workspace that is shown (`beside`). There it
 *   only hands errors to the page's script. The window listens to the page alone.
 * - The page's Content-Security-Policy stays, with exceptions for our script, for
 *   "data:" images (pictures are drawn from one), and for being framed by Mindhead.
 *   That doesn't open it to anybody else.
 *
 * Like forwards, only a person opens one, and it has the same address again
 * afterwards. It is open while the forward is.
 */

import { connect, type Server, type Socket } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate, createZstdDecompress, constants } from "node:zlib";
import type { Transform } from "node:stream";
import { PREVIEW_SCRIPT } from "../shared/preview.ts";
import { previewScript } from "../preview-bundle.ts";
import type { Controller } from "./controller.ts";
import { claim } from "./forwards.ts";

/** One that a person opened. */
export interface RememberedPreview {
  /** "<workspace>:<port>" */
  id: string;
  workspaceId: string;
  port: number;
  localPort: number;
}

interface Open extends RememberedPreview {
  servers: Server[];
  sockets: Set<Socket>;
}

const idOf = (workspaceId: string, port: number) => `${workspaceId}:${port}`;
const addressOf = (localPort: number) => ({ url: `http://localhost:${localPort}/`, origin: `http://localhost:${localPort}` });

export class Previews {
  private readonly open = new Map<string, Open>();
  /** Where windows of Mindhead are shown from. */
  private readonly windows = new Set<string>();
  private queue: Promise<unknown> = Promise.resolve();
  private off?: () => void;

  constructor(private readonly app: Controller) {}

  start(): void {
    let asked = false;
    const look = () => {
      if (asked) return;
      asked = true;
      void this.inTurn(async () => { asked = false; await this.settle(); }).catch(() => {});
    };
    this.off = this.app.on("state", look);
    look();
  }

  /** Closes them all here. They are back with the next start. */
  stop(): void {
    this.off?.();
    for (const id of [...this.open.keys()]) this.shut(id);
  }

  all(): { workspaceId: string; port: number; url: string; origin: string }[] {
    return [...this.open.values()].map(({ workspaceId, port, localPort }) => ({ workspaceId, port, ...addressOf(localPort) }));
  }

  /** A window that has the token is at this address, so pages may talk to it. It may be another than the server thinks, behind a tunnel for one. */
  shownIn(origin: string | null): void {
    if (!origin || this.windows.has(origin)) return;
    try {
      const url = new URL(origin);
      if (/^https?:$/.test(url.protocol) && url.origin === origin && this.windows.size < 50) this.windows.add(origin);
    } catch { /* not an address */ }
  }

  async to(workspaceId: string, port: number): Promise<{ url: string; origin: string }> {
    if (!this.app.store.workspaces.get(workspaceId)) throw new Error("there is no such workspace");
    await this.app.forwards.to(workspaceId, port);
    return this.inTurn(async () => {
      const id = idOf(workspaceId, port);
      if (!this.open.has(id)) await this.listen(workspaceId, port, this.app.store.previews.get(id)?.localPort);
      return addressOf(this.open.get(id)!.localPort);
    });
  }

  /** A person closes it. The forward stays. */
  close(workspaceId: string, port: number): Promise<void> {
    return this.inTurn(async () => {
      this.app.store.previews.delete(idOf(workspaceId, port));
      this.shut(idOf(workspaceId, port));
    });
  }

  /** Opens what should be open now, and closes what leads nowhere. */
  private async settle(): Promise<void> {
    const { previews, forwards, workspaces } = this.app.store;
    for (const p of previews.all()) {
      // Forwards are remembered while a workspace is stopped. One that isn't was closed by a person.
      const forward = forwards.get(p.id);
      if (!workspaces.get(p.workspaceId) || !forward || forward.off) previews.delete(p.id);
      else if (!this.open.has(p.id) && this.behind(p.workspaceId, p.port)) await this.listen(p.workspaceId, p.port, p.localPort);
    }
    for (const [id, p] of [...this.open]) if (!previews.get(id) || !this.behind(p.workspaceId, p.port)) this.shut(id);
  }

  /** Where the forward is right now; it can move. */
  private behind(workspaceId: string, port: number): number | undefined {
    return this.app.forwards.all().find((f) => f.workspaceId === workspaceId && f.port === port)?.localPort;
  }

  private async listen(workspaceId: string, port: number, before?: number): Promise<void> {
    let servers: Server[] | undefined;
    // Any free number: it is only for the window, nobody types it.
    for (const n of [...(before ? [before] : []), 0, 0, 0]) if ((servers = await claim(n))) break;
    if (!servers) throw new Error("no port is free on this machine");
    const id = idOf(workspaceId, port);
    const { port: localPort } = servers[0]!.address() as { port: number };
    const sockets = new Set<Socket>();
    for (const server of servers) {
      server.on("connection", (socket) => {
        sockets.add(socket);
        socket.on("close", () => sockets.delete(socket));
        const forward = this.behind(workspaceId, port);
        if (!forward) return void socket.destroy();
        const beside = this.all().filter((p) => p.workspaceId === workspaceId && p.port !== port).map((p) => p.origin);
        void relay(socket, { port: forward, also: [port], windows: [...this.windows], beside });
      });
    }
    this.open.set(id, { id, workspaceId, port, localPort, servers, sockets });
    this.app.store.previews.put({ id, workspaceId, port, localPort });
    this.app.changed();
  }

  private shut(id: string): void {
    const p = this.open.get(id);
    if (!p) return;
    this.open.delete(id);
    for (const server of p.servers) server.close();
    for (const socket of p.sockets) socket.destroy();
    this.app.changed();
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }
}

// ── One connection ───────────────────────────────────────────────────────

export interface Behind {
  /** Of 127.0.0.1, where requests go. */
  port: number;
  /** Other numbers the page's server may know itself by. */
  also?: number[];
  /** Origins that may frame the page and talk to it. */
  windows: string[];
  /** Origins of other previews that may be in a frame in the page, or the other way round. */
  beside?: string[];
}

/**
 * One connection of a browser, joined with one of its own to the forward. So
 * keeping it open, ending it and breaking it off all stay between those two,
 * and only the beginning and end of each message has to be found. What isn't
 * HTTP, or is no longer after an upgrade, goes through unread.
 */
export async function relay(client: Socket, to: Behind): Promise<void> {
  const from = new Source(client);
  let up: Socket | undefined;
  let back: Source | undefined;
  /** Nothing of a request is on its way. */
  let idle = true;
  let sent = true;
  const reach = () => {
    if (up && back) return { up, back };
    up = connect({ host: "127.0.0.1", port: to.port, allowHalfOpen: true });
    up.setNoDelay(true);
    back = new Source(up);
    // The server doesn't want to keep it open any longer, and the browser should know before it asks for something here.
    back.ended(() => { if (idle) client.end(); });
    up.on("close", () => { if (idle) client.end(); });
    return { up, back };
  };
  client.setNoDelay(true);
  client.on("close", () => up?.destroy());
  // It hung up, or is only done sending: that is for the server to judge, as it would without us.
  from.ended(() => { if (!idle && sent && from.empty) up?.end(); });

  try {
    for (;;) {
      idle = true;
      if (back?.isOver) break;
      const raw = await from.head();
      if (!raw) break;
      idle = false;
      const ask = raw === "other" ? undefined : readHead(raw);
      const [method, target] = ask?.first.split(" ") ?? [];
      if (!ask || raw === "other" || !/^[A-Z-]+ \S+ HTTP\/1\.[01]$/.test(ask.first)) {
        if (raw !== "other") from.putBack(raw);
        const behind = reach();
        await Promise.all([pump(from, behind.up), pump(behind.back, client)]);
        return;
      }
      if (target!.split("?")[0] === PREVIEW_SCRIPT) {
        for await (const _ of body(from, askFraming(ask))) { /* there is none */ }
        const script = Buffer.from(await previewScript());
        await write(client, `HTTP/1.1 200 OK\r\nContent-Type: text/javascript; charset=utf-8\r\nContent-Length: ${script.length}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nCross-Origin-Resource-Policy: same-origin\r\n\r\n`);
        if (method !== "HEAD") await write(client, script);
        continue;
      }

      const there = reach();
      await write(there.up, raw);
      // An answer can begin, or be complete, while the question is still being sent.
      sent = false;
      const sending = copy(body(from, askFraming(ask)), there.up).then(() => { sent = true; if (from.isOver && from.empty) there.up.end(); });
      sending.catch(() => {});

      let said: Buffer;
      let answer: Head;
      let status: number;
      for (;;) {
        const head = await there.back.head();
        // Something that isn't HTTP, or nothing. The browser says it best itself.
        if (!head || head === "other") throw new Error("no answer");
        said = head;
        answer = readHead(said);
        status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(answer.first)?.[1]);
        if (!status) throw new Error("no answer");
        if (status >= 200 || status === 101) break;
        await write(client, said);
      }
      if (status === 101 || (method === "CONNECT" && status < 300)) {
        await write(client, said);
        await Promise.all([pump(from, there.up), pump(there.back, client)]);
        return;
      }

      const framing: Framing = method === "HEAD" || status === 204 || status === 304 ? { kind: "none" } : framingOf(answer, { kind: "close" });
      const decoder = decoderFor(get(answer, "content-encoding"));
      if (framing.kind !== "none" && status !== 206 && decoder && to.windows.length && isDocument(ask, answer)) {
        const chunked = answer.first.startsWith("HTTP/1.1") && ask.first.endsWith("1.1");
        const { head, tag, loosen } = dressHead(answer, get(ask, "host"), to, chunked);
        await write(client, head);
        for await (const part of dressed(decoder(body(there.back, framing, true)), tag, loosen)) await write(client, chunked ? Buffer.concat([Buffer.from(`${part.length.toString(16)}\r\n`), part, Buffer.from("\r\n")]) : part);
        if (chunked) await write(client, "0\r\n\r\n");
        else { client.end(); there.up.end(); return; }
      } else {
        await write(client, redirected(answer, get(ask, "host"), [to.port, ...(to.also ?? [])]) ?? said);
        await copy(body(there.back, framing), client);
        if (framing.kind === "close") break;
      }
      await sending;
    }
    client.end();
    up?.end();
  } catch {
    // Broken off, so that half a page doesn't look like a whole one.
    up?.destroy();
    if (!client.destroyed) client.resetAndDestroy();
  }
}

/** Whether this is a page that goes into a window or frame. A script that fetches a piece of HTML wants it as it is. */
function isDocument(ask: Head, answer: Head): boolean {
  if (!/^\s*text\/html\s*(;|$)/i.test(get(answer, "content-type") ?? "") || /^\s*attachment/i.test(get(answer, "content-disposition") ?? "")) return false;
  const dest = get(ask, "sec-fetch-dest");
  return dest === undefined || ["document", "iframe", "frame"].includes(dest.toLowerCase());
}

/** What a socket sends, to be asked for. It is read ahead only a little, but always enough to notice that it ended. */
class Source {
  private chunks: Buffer[] = [];
  private size = 0;
  private over = false;
  private broken = false;
  private wake?: () => void;
  private readonly onEnd: (() => void)[] = [];

  constructor(private readonly socket: Socket) {
    const wake = () => { const w = this.wake; this.wake = undefined; w?.(); };
    socket.on("data", (chunk: Buffer) => {
      this.chunks.push(chunk);
      this.size += chunk.length;
      if (this.size > 256 * 1024) socket.pause();
      wake();
    });
    socket.on("end", () => { this.over = true; for (const f of this.onEnd) f(); wake(); });
    socket.on("error", () => { this.broken = true; socket.destroy(); wake(); });
    socket.on("close", () => { if (!this.over) this.broken = true; wake(); });
    socket.resume();
  }

  get empty(): boolean { return !this.size; }
  get isOver(): boolean { return this.over || this.broken; }
  ended(f: () => void): void { this.onEnd.push(f); }

  putBack(chunk: Buffer): void {
    if (!chunk.length) return;
    this.chunks.unshift(chunk);
    this.size += chunk.length;
  }

  /** The next piece, `max` bytes at most. Nothing at the end. */
  async next(max = Infinity): Promise<Buffer | undefined> {
    while (!this.chunks.length) {
      if (this.over) return undefined;
      if (this.broken) throw new Error("broken off");
      this.socket.resume();
      await new Promise<void>((done) => { this.wake = done; });
    }
    let chunk = this.chunks.shift()!;
    this.size -= chunk.length;
    if (chunk.length > max) {
      this.putBack(chunk.subarray(max));
      chunk = chunk.subarray(0, max);
    }
    return chunk;
  }

  /** Up to and with the mark. Nothing when it ended before. */
  async until(mark: string, max: number, fine: (start: Buffer) => boolean = () => true): Promise<Buffer | undefined> {
    let got: Buffer = Buffer.alloc(0);
    for (;;) {
      const chunk = await this.next();
      if (!chunk) { this.putBack(got); return undefined; }
      const looked = Math.max(0, got.length - mark.length + 1);
      got = got.length ? Buffer.concat([got, chunk]) : chunk;
      const at = got.indexOf(mark, looked, "latin1");
      if (at >= 0) {
        this.putBack(got.subarray(at + mark.length));
        return got.subarray(0, at + mark.length);
      }
      if (got.length > max || !fine(got)) { this.putBack(got); return undefined; }
    }
  }

  /** The head of a message, or "other" if what comes is none. Nothing at the end. */
  async head(): Promise<Buffer | "other" | undefined> {
    // Something else than HTTP may wait for an answer long before there is an empty line.
    const head = await this.until("\r\n\r\n", 256 * 1024, (start) => /^[A-Z]/.test(start.toString("latin1", 0, 1)));
    return head ?? (this.empty ? undefined : "other");
  }
}

async function write(socket: Socket, data: Uint8Array | string): Promise<void> {
  if (socket.destroyed || socket.writableEnded) throw new Error("closed");
  if (!data.length || socket.write(data)) return;
  await new Promise<void>((done, fail) => {
    const off = () => { socket.off("drain", ok); socket.off("close", no); };
    const ok = () => { off(); done(); };
    const no = () => { off(); fail(new Error("closed")); };
    socket.on("drain", ok);
    socket.on("close", no);
  });
}

async function copy(parts: AsyncIterable<Uint8Array>, to: Socket): Promise<void> {
  for await (const part of parts) await write(to, part);
}

async function pump(from: Source, to: Socket): Promise<void> {
  for (let part; (part = await from.next()); ) await write(to, part);
  to.end();
}

// ── HTTP, as little of it as it takes ────────────────────────────────────

interface Head {
  first: string;
  lines: { name: string; value: string }[];
}

/** One byte is one character, so that what isn't touched goes out as it came. */
function readHead(raw: Buffer): Head {
  const [first = "", ...rest] = raw.toString("latin1").replace(/\r\n\r\n$/, "").split("\r\n");
  return { first, lines: rest.map((line) => { const at = line.indexOf(":"); return { name: line.slice(0, at).trim(), value: line.slice(at + 1).trim() }; }) };
}

const writeHead = (head: Head) => Buffer.from(`${[head.first, ...head.lines.map((l) => `${l.name}: ${l.value}`)].join("\r\n")}\r\n\r\n`, "latin1");
const get = (head: Head, name: string): string | undefined => head.lines.find((l) => l.name.toLowerCase() === name)?.value;

type Framing = { kind: "none" } | { kind: "length"; length: number } | { kind: "chunked" } | { kind: "close" };

function framingOf(head: Head, otherwise: Framing): Framing {
  const coding = get(head, "transfer-encoding");
  if (coding !== undefined) return /(^|,)\s*chunked\s*$/i.test(coding) ? { kind: "chunked" } : { kind: "close" };
  const length = get(head, "content-length");
  if (length === undefined) return otherwise;
  if (!/^\d+$/.test(length)) throw new Error("bad length");
  return { kind: "length", length: Number(length) };
}
const askFraming = (head: Head) => framingOf(head, { kind: "none" });

/** The body of a message as it is on the wire, or only what it says when it comes in chunks. */
async function* body(from: Source, framing: Framing, content = false): AsyncGenerator<Uint8Array> {
  if (framing.kind === "none") return;
  if (framing.kind === "close") {
    for (let part; (part = await from.next()); ) yield part;
    return;
  }
  const exactly = async function* (length: number) {
    for (let left = length; left > 0; ) {
      const part = await from.next(left);
      if (!part) throw new Error("ended early");
      left -= part.length;
      yield part;
    }
  };
  if (framing.kind === "length") return yield* exactly(framing.length);

  const line = async () => {
    const found = await from.until("\r\n", 16 * 1024);
    if (!found) throw new Error("bad chunk");
    return found;
  };
  // Small pieces that are here already go out together.
  let held: Uint8Array[] = [];
  let size = 0;
  const hold = (part: Uint8Array) => { held.push(part); size += part.length; };
  const due = () => size > 0 && (from.empty || size > 64 * 1024);
  const all = () => { const out = held.length === 1 ? held[0]! : Buffer.concat(held); held = []; size = 0; return out; };
  for (;;) {
    const head = await line();
    const digits = /^[0-9a-f]{1,12}(?=\s*(;|\r))/i.exec(head.toString("latin1"))?.[0];
    if (!digits) throw new Error("bad chunk");
    if (!content) hold(head);
    const length = parseInt(digits, 16);
    if (!length) break;
    for await (const part of exactly(length)) { hold(part); if (due()) yield all(); }
    const end = await line();
    if (end.length !== 2) throw new Error("bad chunk");
    if (!content) hold(end);
    if (due()) yield all();
  }
  for (;;) {
    const trailer = await line();
    if (!content) hold(trailer);
    if (trailer.length === 2) break;
  }
  if (size) yield all();
}

type Decoder = (parts: AsyncIterable<Uint8Array>) => AsyncIterable<Uint8Array>;

/** How to read what is compressed like this. Nothing for what isn't known, and that goes through as it is. */
function decoderFor(coding = "identity"): Decoder | undefined {
  const through = (make: () => Transform): Decoder => async function* (parts) {
    const z = make();
    const feeding = (async () => {
      for await (const part of parts) if (!z.write(part)) await new Promise<void>((done, fail) => { z.once("drain", done); z.once("close", () => fail(new Error("closed"))); });
      z.end();
    })();
    feeding.catch((err) => z.destroy(err));
    try {
      for await (const part of z) yield part as Buffer;
      await feeding;
    } finally { z.destroy(); }
  };
  switch (coding.trim().toLowerCase()) {
    case "": case "identity": return (parts) => parts;
    // A server that flushes and never finishes properly is still readable.
    case "gzip": case "x-gzip": return through(() => createGunzip({ finishFlush: constants.Z_SYNC_FLUSH }));
    case "deflate": return through(() => createInflate({ finishFlush: constants.Z_SYNC_FLUSH }));
    case "br": return through(() => createBrotliDecompress());
    case "zstd": return through(() => createZstdDecompress());
    default: return undefined;
  }
}

/** A server that knows itself by the number of its own port sends the browser there. It should stay in the preview. */
function redirected(answer: Head, host: string | undefined, own: number[]): Buffer | undefined {
  const at = answer.lines.findIndex((l) => l.name.toLowerCase() === "location");
  const [, port, rest] = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):(\d+)(?=[/?#]|$)(.*)$/i.exec(answer.lines[at]?.value ?? "") ?? [];
  if (!host || !port || !own.includes(Number(port))) return undefined;
  return writeHead({ ...answer, lines: answer.lines.map((l, i) => (i === at ? { ...l, value: `http://${host}${rest}` } : l)) });
}

// ── The page ─────────────────────────────────────────────────────────────

type Loosen = (policy: string) => string;

/** The head of an answer whose page gets the script, and the script's tag. */
function dressHead(answer: Head, host: string | undefined, { windows, beside }: Behind, chunked: boolean): { head: Buffer; tag: string; loosen: Loosen } {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const script = `http://${host && /^[\w.\-[\]:]+$/.test(host) ? host : "localhost"}${PREVIEW_SCRIPT}`;
  const loosen: Loosen = (policy) => loosened(policy, { script, nonce, windows });
  // The page is another one now, so what identified or measured it is wrong. And a browser that
  // kept a copy would show one with the script of an older Mindhead.
  const gone = new Set(["content-length", "transfer-encoding", "content-encoding", "etag", "last-modified", "cache-control", "expires", "pragma", "age", "accept-ranges", "content-md5", "digest", "content-digest", "repr-digest", "trailer", "x-frame-options", ...(chunked ? [] : ["connection", "keep-alive"])]);
  const lines = answer.lines.filter((l) => !gone.has(l.name.toLowerCase())).map((l) => (/^content-security-policy(-report-only)?$/i.test(l.name) ? { ...l, value: loosen(l.value) } : l));
  // Who said no to all frames says no to all but ours. Browsers only look at this header when no policy names frames.
  const frames = get(answer, "x-frame-options");
  if (frames !== undefined && !answer.lines.some((l) => /^content-security-policy$/i.test(l.name) && /(^|[;,])\s*frame-ancestors(\s|;|,|$)/i.test(l.value))) {
    lines.push({ name: "Content-Security-Policy", value: `frame-ancestors ${/sameorigin/i.test(frames) ? "'self' " : ""}${windows.join(" ")}` });
  }
  lines.push({ name: "Cache-Control", value: "no-store" }, chunked ? { name: "Transfer-Encoding", value: "chunked" } : { name: "Connection", value: "close" });
  return { head: writeHead({ first: answer.first, lines }), loosen, tag: `<script src="${PREVIEW_SCRIPT}" nonce="${nonce}" data-parents="${windows.join(" ")}"${beside?.length ? ` data-beside="${beside.join(" ")}"` : ""}></script>` };
}

/**
 * A Content-Security-Policy that also allows our script, the picture it draws a
 * screenshot from, and Mindhead as the parent. Each of a list of policies has to.
 */
export function loosened(policies: string, allow: { script: string; nonce: string; windows: string[] }): string {
  return policies.split(",").map((policy) => {
    const rules = policy.split(";").map((rule) => rule.trim().split(/\s+/)).filter((rule) => rule[0]);
    const find = (name: string) => rules.find((rule) => rule[0]!.toLowerCase() === name);
    const add = (rule: string[] | undefined, source: string) => {
      if (!rule) return;
      const kept = rule.slice(1).filter((s) => s.toLowerCase() !== "'none'" && s !== source);
      rule.splice(1, Infinity, ...kept, source);
    };
    /** The rule for one kind of thing, which may be the one for everything so far. */
    const own = (name: string, ...before: string[]) => {
      const found = [name, ...before].map(find).find(Boolean);
      if (found) return found;
      const all = find("default-src");
      if (!all) return undefined;
      const rule = [before.at(-1) ?? name, ...all.slice(1)];
      rules.push(rule);
      return rule;
    };
    const scripts = own("script-src-elem", "script-src");
    // With "strict-dynamic" addresses don't count. Without it a nonce would turn "unsafe-inline" off, which the page may live by.
    add(scripts, scripts?.some((s) => s.toLowerCase() === "'strict-dynamic'") ? `'nonce-${allow.nonce}'` : allow.script);
    add(own("img-src"), "data:");
    for (const origin of allow.windows) add(find("frame-ancestors"), origin);
    return rules.map((rule) => rule.join(" ")).join("; ");
  }).join(", ");
}

/** So much of a page is held back at most, to find where the script goes and whether there is a policy. */
const START = 128 * 1024;

/** The page with the script's tag in it. Everything after its <head> goes on as it comes. */
async function* dressed(parts: AsyncIterable<Uint8Array>, tag: string, loosen: Loosen): AsyncGenerator<Buffer> {
  let start: Buffer | undefined = Buffer.alloc(0);
  for await (const part of parts) {
    if (!start) { if (part.length) yield Buffer.from(part.buffer, part.byteOffset, part.length); continue; }
    start = Buffer.concat([start, part]);
    const done = withTag(start.toString("latin1"), start.length > START, tag, loosen);
    if (done === undefined) continue;
    yield Buffer.from(done, "latin1");
    start = undefined;
  }
  if (start) yield Buffer.from(withTag(start.toString("latin1"), true, tag, loosen)!, "latin1");
}

/** What can stand in a <head>, or before it. */
const IN_HEAD = new Set(["meta", "link", "base", "title", "style", "script", "noscript", "template"]);

/**
 * Puts the tag in front of everything in the <head>, so that it sees the first
 * error, and loosens the policies that <meta> tags there set. Answers nothing
 * while there isn't enough of the page yet, unless this is all there is.
 */
export function withTag(html: string, all: boolean, tag: string, loosen: Loosen): string | undefined {
  // UTF-16, which nobody uses, and our tag would be garbage in it.
  if (/^(\xff\xfe|\xfe\xff)/.test(html)) return html;
  let i = html.startsWith("\xef\xbb\xbf") ? 3 : 0;
  let at = i;
  const edits: { from: number; to: number; text: string }[] = [];
  const missing = (rest: string) => !all && ["<!--", "<"].some((s) => s.startsWith(rest));
  for (;;) {
    while (/\s/.test(html[i] ?? "")) i++;
    if (missing(html.slice(i, i + 4))) return undefined;
    if (html[i] !== "<") break;
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      if (end < 0) { if (all) break; return undefined; }
      i = end + 3;
      continue;
    }
    if (html[i + 1] === "!" || html[i + 1] === "?") {
      const end = html.indexOf(">", i);
      if (end < 0) { if (all) break; return undefined; }
      if (/^<!doctype/i.test(html.slice(i, i + 9))) at = end + 1;
      i = end + 1;
      continue;
    }
    const element = /<(\/?)([a-z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/iy;
    element.lastIndex = i;
    const found = element.exec(html);
    if (!found) { if (all) break; return undefined; }
    const [whole, closing, given, attributes] = found as unknown as [string, string, string, string];
    const name = given.toLowerCase();
    if (!closing && (name === "html" || name === "head")) { at = i += whole.length; continue; }
    if (!IN_HEAD.has(name)) break;
    if (name === "meta" && /\shttp-equiv\s*=\s*["']?\s*content-security-policy\s*(["'\s/]|$)/i.test(attributes)) {
      const content = /(\scontent\s*=\s*)("[^"]*"|'[^']*'|[^\s"'>]+)/i.exec(attributes);
      if (content) {
        const from = i + 1 + given.length + content.index + content[1]!.length;
        const policy = unescape(content[2]!.replace(/^(["'])(.*)\1$/s, "$2"));
        edits.push({ from, to: from + content[2]!.length, text: `"${loosen(policy).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` });
      }
    }
    i += whole.length;
    if (closing || !["title", "style", "script"].includes(name)) continue;
    const end = new RegExp(`</${name}[^>]*>`, "ig");
    end.lastIndex = i;
    if (!end.exec(html)) { if (all) break; return undefined; }
    i = end.lastIndex;
  }
  let out = html;
  for (const e of edits.reverse()) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out.slice(0, at) + tag + out.slice(at);
}

/** What frameworks write into attributes. */
function unescape(text: string): string {
  const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
  return text.replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|(amp|quot|apos|lt|gt));/gi, (_, dec, hex, name) => (name ? named[name.toLowerCase()]! : String.fromCodePoint(Math.min(0x10ffff, dec ? Number(dec) : parseInt(hex, 16)))));
}
