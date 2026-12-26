/** Both ends of a tunnel, with real sockets, and between them a link that can be watched, or the real one. */

import { afterEach, expect, test } from "bun:test";
import { connect, createServer, type Server, type Socket } from "node:net";
import { Duplex } from "node:stream";
import { Link } from "../../src/core/link.ts";
import type { Engine } from "../../src/engine/engine.ts";
import { type Frame, Kind } from "../../src/shared/protocol.ts";
import { Share, Tunnel, WINDOW } from "../../src/shared/tunnel.ts";

const open: { close(): void }[] = [];
afterEach(() => { for (const x of open.splice(0)) x.close(); });

/** Wait for what is looked for, in steps of a millisecond. Nothing here is timed, so a slow machine is only slower. */
async function until(what: () => boolean, steps = 5000): Promise<void> {
  for (let i = 0; i < steps && !what(); i++) await Bun.sleep(1);
  if (!what()) throw new Error("what was waited for didn't happen");
}

const listen = (onSocket: (s: Socket) => void, options = {}): Promise<number> => new Promise((done) => {
  const server: Server = createServer(options, (s) => { s.on("error", () => {}); open.push({ close: () => s.destroy() }); onSocket(s); });
  open.push(server);
  server.listen(0, "127.0.0.1", () => done((server.address() as { port: number }).port));
});

const dial = (port: number, options = {}): Promise<Socket> => new Promise((done, fail) => {
  const s = connect({ host: "127.0.0.1", port, ...options });
  s.once("connect", () => done(s));
  s.once("error", fail);
  open.push({ close: () => s.destroy() });
});

/** A program here, a server there, and what goes over the link in between. */
async function joined(server: (s: Socket) => void, opts: { confirms?: boolean; late?: boolean } = {}) {
  const target = await listen(server, { allowHalfOpen: true });
  const link = { outstanding: 0, most: 0, over: 0 };
  const ended = Promise.withResolvers<void>();
  let there: Tunnel;
  const send = (to: () => Tunnel) => ({
    binary(kind: Kind, channel: number, payload: Uint8Array) {
      const frame: Frame = { kind, channel, payload: payload.slice() };
      if (kind === Kind.Tcp) link.most = Math.max(link.most, (link.outstanding += payload.length));
      if (kind === Kind.TcpGot) link.outstanding -= new DataView(frame.payload.buffer).getUint32(0);
      setImmediate(() => {
        to().frame(frame);
        if (kind === Kind.TcpEnd) ended.resolve();
      });
    },
  });
  const confirms = opts.confirms !== false;
  const local = await listen((socket) => {
    const here = new Tunnel(send(() => there), 1, confirms, new Share(), () => link.over++);
    there = new Tunnel(send(() => here), 1, confirms, new Share(), () => link.over++);
    here.use(socket);
    void (opts.late ? ended.promise : Promise.resolve()).then(() => dial(target, { allowHalfOpen: true })).then((s) => there.use(s));
  }, { pauseOnConnect: true, allowHalfOpen: true });
  return { client: await dial(local, { allowHalfOpen: true }), link };
}

const everything = (s: Socket): Promise<{ data: Buffer; reset: boolean }> => new Promise((done) => {
  const chunks: Buffer[] = [];
  let reset = false;
  s.on("data", (d: Buffer) => chunks.push(d));
  s.on("error", () => { reset = true; });
  s.on("close", () => done({ data: Buffer.concat(chunks), reset }));
  s.on("end", () => s.end());
});

test("a client may be done sending, and still get its answer", async () => {
  const { client, link } = await joined((s) => {
    let n = 0;
    s.on("data", (d) => (n += d.length));
    s.on("end", () => setImmediate(() => s.end(`got ${n}`)));
  }, { late: true });
  client.write("x".repeat(3000));
  client.end("y");
  expect((await everything(client)).data.toString()).toBe("got 3001");
  await until(() => link.over === 2);
});

test("a server that speaks first is heard", async () => {
  const { client } = await joined((s) => s.end("220 ready\r\n"));
  expect((await everything(client)).data.toString()).toBe("220 ready\r\n");
});

test("much data arrives whole, and little of it is on the way at a time", async () => {
  const data = Buffer.from(crypto.getRandomValues(new Uint8Array(65536)).buffer);
  const all = Buffer.concat(Array(3 * WINDOW / data.length).fill(data));
  const { client, link } = await joined((s) => s.pipe(s));
  client.end(all);
  const back = await everything(client);
  expect(Bun.hash(back.data)).toBe(Bun.hash(all));
  expect(link.most).toBeLessThanOrEqual(2 * WINDOW);
}, 30_000);

test("whoever doesn't read holds up only the sender", async () => {
  let sent = 0;
  const { client, link } = await joined((s) => {
    const more = () => { while (sent < 400 * 65536) { sent += 65536; if (!s.write(Buffer.alloc(65536))) return void s.once("drain", more); } };
    more();
  });
  client.pause();
  // It goes on until the window is full and the sender is held up: wait for it to have stopped.
  for (let i = 0, last = -1, quiet = 0; i < 5000 && !(link.outstanding > WINDOW / 2 && quiet >= 5); i++) {
    quiet = sent === last ? quiet + 1 : 0;
    last = sent;
    await Bun.sleep(1);
  }
  expect(link.outstanding).toBeLessThanOrEqual(WINDOW);
  expect(sent).toBeLessThan(400 * 65536);
  client.destroy();
  await until(() => link.over === 2);
});

/** What a workspace says at the other end of a link, run here as a program of its own. */
const WORKSPACE = `
  import { connect } from "node:net";
  import { Peer, PROTOCOL_VERSION } from "${new URL("../../src/shared/protocol.ts", import.meta.url).pathname}";
  import { Share, Tunnel } from "${new URL("../../src/shared/tunnel.ts", import.meta.url).pathname}";
  const tunnels = new Map(), share = new Share();
  const peer = new Peer((data) => process.stdout.write(data), {
    onRequest(method, p) {
      if (method === "hello") return { protocol: PROTOCOL_VERSION, confirms: true };
      const tunnel = new Tunnel(peer, p.channel, true, share, () => tunnels.delete(p.channel));
      tunnels.set(p.channel, tunnel);
      tunnel.use(connect({ host: "127.0.0.1", port: p.port, allowHalfOpen: true }));
    },
    onBinary: (frame) => tunnels.get(frame.channel)?.frame(frame),
  });
  process.stdin.on("data", (data) => peer.feed(data));
`;

test("a reader that stalls holds up no other connection on the link", async () => {
  const target = await listen((s) => s.once("data", (first) => void s.end(String(first) === "much" ? Buffer.alloc(3 * WINDOW) : `heard ${first}`)));
  const engine = { execArgv: () => [process.execPath, "-e", WORKSPACE] } as unknown as Engine;
  const link = new Link(engine, "none", { up() {}, down() {} } as any);
  open.push(link);
  // Asks for much and never gets rid of any of it. Behind a real socket, the kernel would take megabytes first.
  const stalled = new Duplex({ read() {}, write() {} });
  stalled.push("much");
  void link.tunnel(stalled as Socket, target);
  // All that may be on the way has arrived.
  await until(() => stalled.writableLength >= WINDOW);
  const local = await listen((s) => void link.tunnel(s, target), { pauseOnConnect: true, allowHalfOpen: true });
  const other = await dial(local);
  const answer = everything(other);
  other.write("hello");
  expect((await answer).data.toString()).toBe("heard hello");
});

test("a connection that breaks there breaks here, too", async () => {
  let broke = () => {};
  const { client, link } = await joined((s) => { s.write("half"); broke = () => s.resetAndDestroy(); });
  const all = everything(client);
  // It breaks once what it said has got here.
  client.once("data", () => broke());
  const got = await all;
  expect(got.data.toString()).toBe("half");
  expect(got.reset).toBe(true);
  expect(link.over).toBe(2);
});

test("another end that ignores the window is cut off", async () => {
  const port = await listen((s) => s.pause());
  const told: Uint8Array[] = [];
  let over = false;
  const t = new Tunnel({ binary: (_k, _c, p) => void told.push(p) }, 1, true, new Share(), () => { over = true; });
  const socket = await dial(port);
  t.use(socket);
  for (let i = 0; i < 400 && !over; i++) t.frame({ kind: Kind.Tcp, channel: 1, payload: new Uint8Array(65536) });
  expect(over).toBe(true);
  expect(told.at(-1)).toEqual(new Uint8Array([1]));
  expect(socket.destroyed).toBe(true);
});

test("a workspace from before that confirms nothing still works", async () => {
  const { client, link } = await joined((s) => s.once("data", (d) => s.end(`echo ${d}`)), { confirms: false });
  client.write("hi");
  expect((await everything(client)).data.toString()).toBe("echo hi");
  await until(() => link.over === 2);
});

test("many connections share what may be on the way", async () => {
  const port = await listen((s) => { const more = () => { while (s.write(Buffer.alloc(65536))); s.once("drain", more); }; more(); });
  const share = new Share();
  let onItsWay = 0;
  const tunnels: Tunnel[] = [];
  for (let i = 0; i < 12; i++) {
    const t = new Tunnel({ binary: (kind, _c, p) => { if (kind === Kind.Tcp) onItsWay += p.length; } }, i, true, share, () => {});
    t.use(await dial(port, { allowHalfOpen: true }));
    tunnels.push(t);
  }
  // Nothing is confirmed, so each sends what it may and stops. Wait for the last of it to have gone.
  for (let i = 0, last = -1, quiet = 0; i < 5000 && !(onItsWay > WINDOW && quiet >= 20); i++) {
    quiet = onItsWay === last ? quiet + 1 : 0;
    last = onItsWay;
    await Bun.sleep(1);
  }
  // The first had all of it for itself for a moment, the second half of it, and so on. Nothing was confirmed since.
  expect(onItsWay).toBeLessThan(3.2 * WINDOW);
  // Once it is, each keeps to its part.
  for (let turn = 0; turn < 100; turn++) {
    for (const [channel, t] of tunnels.entries()) { t.frame({ kind: Kind.TcpGot, channel, payload: new Uint8Array([0, 0, 0x80, 0]) }); }
    onItsWay -= tunnels.length * 0x8000;
    // What the sockets have for it comes in and goes out.
    await new Promise((go) => setImmediate(go));
  }
  expect(onItsWay).toBeLessThanOrEqual(WINDOW);
  expect(onItsWay).toBeGreaterThan(0);
  for (const t of tunnels) t.close();
});

test("what a socket said last is not lost when it is gone and the link is full", async () => {
  let sent = 0;
  let said = false;
  const { promise, resolve } = Promise.withResolvers<void>();
  const port = await listen((s) => { s.resume(); s.end(Buffer.alloc(3 * WINDOW, 1)); });
  const t = new Tunnel({ binary(kind, channel, payload) {
    if (kind === Kind.TcpEnd) {
      said = payload.length === 0;
      resolve();
    } else if (kind === Kind.Tcp) {
      const before = sent;
      sent += payload.length;
      // Let a whole window fill before acknowledging it.
      if (Math.floor(sent / WINDOW) > Math.floor(before / WINDOW)) {
        const got = Buffer.alloc(4);
        got.writeUInt32BE(WINDOW);
        setImmediate(() => t.frame({ kind: Kind.TcpGot, channel, payload: got }));
      }
    }
  } }, 1, true, new Share(), () => {});
  t.use(await dial(port, { allowHalfOpen: true }));
  t.frame({ kind: Kind.TcpEnd, channel: 1, payload: new Uint8Array() });
  await promise;
  expect(said).toBe(true);
  expect(sent).toBe(3 * WINDOW);
});
