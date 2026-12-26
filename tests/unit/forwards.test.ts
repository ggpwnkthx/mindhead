/** Where ports of workspaces end up on this machine. The other end of the tunnel is made up. */

import { afterEach, expect, test } from "bun:test";
import { connect, createServer, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { tempDir } from "../home.ts";
import { Forwards } from "../../src/core/forwards.ts";
import { Store } from "../../src/core/store.ts";

const closing: (() => void)[] = [];
afterEach(() => { for (const close of closing.splice(0)) close(); });

/** A Mindhead with these workspaces, and what it listens to. `file` is its database. */
function mindhead(file: string, names: string[], listening: Record<string, number[]> = {}) {
  const store = new Store(file);
  if (!store.projects.get("p")) store.projects.put({ id: "p", name: "shop" } as any);
  for (const id of names) if (!store.workspaces.get(id)) store.workspaces.put({ id, projectId: "p" } as any);
  const state: Record<string, string> = Object.fromEntries(names.map((id) => [id, "running"]));
  let tell = () => {};
  const visits: string[] = [];
  const app = {
    store,
    changed: () => queueMicrotask(() => tell()),
    on: (_: string, f: () => void) => { tell = f; return () => { tell = () => {}; }; },
    workspaces: { all: () => names.map((id) => ({ id, projectId: "p", state: state[id], ports: (listening[id] ?? []).map((port) => ({ port })) })) },
    link: (id: string) => {
      if (state[id] !== "running" && id !== "room") throw new Error(`${id} isn't running`);
      return { tunnel: async (socket: Socket, port: number) => { visits.push(`${id}:${port}`); socket.resume().write(`${id}:${port}`); } };
    },
  };
  const forwards = new Forwards(app as any);
  forwards.start();
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; forwards.stop(); store.close(); };
  closing.push(stop);
  /** A change, and the wait for what it leads to. `what` says what that is, and a wait without one is for what must not happen. */
  const settled = async (what?: () => unknown) => {
    app.changed();
    // Without a thing to wait for, the wait is for what must not happen.
    if (!what) { await Bun.sleep(20); return; }
    for (let i = 0; i < 3000 && !(await what()); i++) await Bun.sleep(1);
    expect(await what()).toBe(true);
  };
  return { visits, forwards, store, state, listening, settled, stop, set: async (id: string, s: string, what?: () => unknown) => { state[id] = s; await settled(what); } };
}

const file = () => join(tempDir("mindhead-test-"), "mindhead.db");

const hear = (port: number): Promise<string> => new Promise((done) => {
  const s = connect({ host: "127.0.0.1", port });
  s.once("data", (d) => { done(String(d)); s.destroy(); });
  s.once("error", () => done("refused"));
});

const occupy = (port: number, host = "127.0.0.1"): Promise<number> => new Promise((done) => {
  const server: Server = createServer((s) => s.end("somebody else")).listen(port, host, () => done((server.address() as { port: number }).port));
  closing.push(() => server.close());
});

/** One that is free, and the one 10000 above it as well. */
const free = async (): Promise<number> => { const p = 11000 + Math.floor(Math.random() * 9000); return (await hear(p)) === "refused" && (await hear(p + 10_000)) === "refused" ? p : free(); };

test("the same number for the first, a readable one for the next", async () => {
  const port = await free();
  const { forwards, visits } = mindhead(file(), ["api", "web"]);
  expect(await forwards.to("api", port)).toBe(port);
  expect(await forwards.to("api", port)).toBe(port);
  expect(await forwards.to("web", port)).toBe(port + 10_000);
  // Looking for a free number doesn't disturb whoever has it.
  await Bun.sleep(10);
  expect(visits).toEqual([]);
  expect([await hear(port), await hear(port + 10_000)]).toEqual([`api:${port}`, `web:${port}`]);
});

test("a number that something else has is left alone", async () => {
  const port = await free();
  await occupy(port, "0.0.0.0");
  const { forwards } = mindhead(file(), ["api"]);
  expect(await forwards.to("api", port)).toBe(port + 10_000);
  expect(await hear(port)).toBe("somebody else");
  await expect(forwards.to("api", port, port)).rejects.toThrow("is taken on this machine");
  // It is still where it was.
  expect(await hear(port + 10_000)).toBe(`api:${port}`);
  expect(() => forwards.to("api", 70_000)).toThrow("isn't a port");
});

test("a number moves to whom it is wanted for, and takes no old connections along", async () => {
  const port = await free();
  const { forwards } = mindhead(file(), ["api", "web"]);
  await forwards.to("api", port);
  await forwards.to("web", port);
  const held = connect({ host: "127.0.0.1", port });
  held.on("error", () => {});
  await new Promise((done) => held.once("data", done));
  const gone = new Promise((done) => held.once("close", done));
  expect(await forwards.to("web", port, port)).toBe(port);
  await gone;
  expect([await hear(port), await hear(port + 10_000)]).toEqual([`web:${port}`, `api:${port}`]);
  expect(forwards.all()).toHaveLength(2);
});

test("addresses last, and are closed while nothing runs", async () => {
  const [port, db] = [await free(), file()];
  const first = mindhead(db, ["api", "web"]);
  await first.forwards.to("api", port);
  await first.forwards.to("web", port);
  await first.set("api", "stopped", async () => (await hear(port)) === "refused");
  expect(await hear(port)).toBe("refused");
  // The link is down for a moment: a client gets to wait for it, and nothing is closed for that.
  await first.set("web", "unreachable");
  expect(first.forwards.all()).toHaveLength(1);
  await first.set("api", "running", async () => (await hear(port)) === `api:${port}`);
  expect(await hear(port)).toBe(`api:${port}`);
  first.stop();
  expect(await hear(port)).toBe("refused");

  const second = mindhead(db, ["web", "api"]);
  await second.settled(async () => (await hear(port)) === `api:${port}` && (await hear(port + 10_000)) === `web:${port}`);
  expect([await hear(port), await hear(port + 10_000)]).toEqual([`api:${port}`, `web:${port}`]);
  second.forwards.forget("api");
  await second.settled(async () => (await hear(port)) === "refused");
  expect(await hear(port)).toBe("refused");
});

test("a project's ports open by themselves, unless a person closed one", async () => {
  const [port, other] = [await free(), await free()];
  const b = mindhead(file(), ["api"]);
  b.store.projects.put({ ...b.store.projects.get("p")!, ports: [port] });
  await b.settled();
  expect(b.forwards.all()).toEqual([]);
  // The agent starts two servers. Nobody asked for the second.
  b.listening.api = [port, other];
  await b.settled(() => b.forwards.all().length === 1);
  expect(b.forwards.all()).toEqual([{ workspaceId: "api", port, localPort: port }]);
  await b.forwards.close("api", port);
  // It stays closed, although the project wants it.
  await b.settled();
  expect(b.forwards.all()).toEqual([]);
  await b.forwards.to("api", port);
  await b.set("api", "stopped", () => b.forwards.all().length === 0);
  await b.set("api", "running", () => b.forwards.all().length === 1);
  expect(b.forwards.all()).toHaveLength(1);
});

test("a room's port doesn't come back", async () => {
  const port = await free();
  const { forwards, store } = mindhead(file(), []);
  expect(await forwards.to("room", port, port)).toBe(port);
  expect(store.forwards.all()).toEqual([]);
  forwards.forget("room");
  expect(await hear(port)).toBe("refused");
});
