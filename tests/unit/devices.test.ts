/** Serial devices: the protocol, a line that is a pseudo terminal, and who may use what. */

import { dlopen, FFIType, ptr } from "bun:ffi";
import { afterEach, afterAll, expect, test } from "bun:test";
import { closeSync, mkdirSync, mkdtempSync, read as readFrom, rmSync, symlinkSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { Devices, plugged } from "../../src/core/devices.ts";
import { Rfc2217, type Port } from "../../src/core/rfc2217.ts";
import { CTS, DSR, DTR, RTS, SerialLine, USUAL } from "../../src/core/serial.ts";

const { Controller } = await import("../../src/core/controller.ts");
const IAC = 255, DONT = 254, DO = 253, WILL = 251, SB = 250, SE = 240, COM = 44;

/** Both ends of a line that is only software. */
function pair(): { board: number; path: string } {
  const { symbols } = dlopen(process.platform === "darwin" ? "/usr/lib/libSystem.B.dylib" : "libutil.so.1", { openpty: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 } });
  const a = new Int32Array(1), b = new Int32Array(1), name = new Uint8Array(128);
  expect(symbols.openpty(ptr(a), ptr(b), ptr(name), null, null)).toBe(0);
  closeSync(b[0]!);
  return { board: a[0]!, path: new TextDecoder().decode(name.subarray(0, name.indexOf(0))) };
}

/** Wait for what is looked for, in steps of a millisecond. Nothing here is timed, so a slow machine is only slower. */
async function until(what: () => boolean, steps = 5000): Promise<void> {
  for (let i = 0; i < steps && !what(); i++) await Bun.sleep(1);
  if (!what()) throw new Error("what was waited for didn't happen");
}

/** What the board is given, as it comes: reading it waits for the line to have written it. */
async function hear(board: number, n: number): Promise<number[]> {
  const out: number[] = [];
  const into = new Uint8Array(Math.min(n, 4096));
  while (out.length < n) {
    const got = await new Promise<number>((done, fail) => readFrom(board, into, 0, into.length, null, (err, read) => (err ? fail(err) : done(read))));
    if (!got) throw new Error("the board's end of the line is closed");
    out.push(...into.subarray(0, got));
  }
  return out;
}

/** How long the wires take. A board made of software has no need of the time a real one does. */
const wires = { bothMs: 20, loaderMs: 5 };

function desk() {
  const log: unknown[] = [];
  let sent: number[] = [];
  const port: Port = {
    settings: USUAL, set(s) { port.settings = s; }, wire: (bit, on) => void log.push([bit === DTR ? "DTR" : "RTS", on]), state: () => state, break: (on) => void log.push(["break", on]),
    write: async (d) => void log.push(...(d.length ? [[...d]] : [])),
  };
  let state = DTR | RTS;
  const rfc = new Rfc2217(port, (d) => void sent.push(...d));
  const say = async (...bytes: number[]) => { sent = []; await rfc.input(new Uint8Array(bytes)); return sent; };
  return { rfc, port, log, say, up: (n: number) => { state = n; }, take: () => sent.splice(0) };
}

test("bytes go through as they are, however they are cut", async () => {
  const { rfc, say, log, take } = desk();
  await say(1, 2, IAC, IAC, 3);
  expect(log.flat()).toEqual([1, 2, 255, 3]);
  log.length = 0;
  // In the middle of an escaped byte, and in the middle of a command.
  for (const b of [7, IAC, IAC, 8, IAC, SB, COM, 1, 0, 0, IAC, IAC, 0, IAC, SE, 9]) await rfc.input(new Uint8Array([b]));
  expect(log.flat()).toEqual([7, 255, 8, 9]);
  // The speed had such a byte in it as well: 0x0000ff00.
  expect(take()).toEqual([IAC, SB, COM, 101, 0, 0, IAC, IAC, 0, IAC, SE]);
  rfc.output(new Uint8Array([5, 255, 6]));
  expect(take()).toEqual([5, 255, 255, 6]);
});

test("what it agrees to, and that it says so once", async () => {
  const { rfc, say, take } = desk();
  rfc.start();
  expect(take().length).toBe(21);
  // Said already, so these are answers.
  expect(await say(IAC, WILL, COM, IAC, DO, COM, IAC, DO, 0, IAC, WILL, 0)).toEqual([]);
  // Terminal type and line mode are none of its business.
  expect(await say(IAC, DO, 24, IAC, WILL, 34)).toEqual([IAC, 252, 24, IAC, DONT, 34]);
});

test("speed, format and wires", async () => {
  const { say, port, log, rfc, up, take } = desk();
  const ask = async (command: number, ...data: number[]) => (await say(IAC, SB, COM, command, ...data, IAC, SE)).slice(3, -2);
  expect(await ask(1, 0, 0x0e, 0x10, 0)).toEqual([101, 0, 0x0e, 0x10, 0]);
  expect(port.settings.baud).toBe(921600);
  // Nonsense changes nothing, and gets what is.
  expect(await ask(1, 200, 200, 200, 200)).toEqual([101, 0, 0x0e, 0x10, 0]);
  expect(await ask(2, 7)).toEqual([102, 7]);
  expect(await ask(3, 3)).toEqual([103, 3]);
  expect(await ask(4, 2)).toEqual([104, 2]);
  expect(port.settings).toEqual({ baud: 921600, bits: 7, parity: "even", stop: 2, flow: false });
  expect(await ask(5, 3)).toEqual([105, 3]);
  await ask(5, 9);
  await ask(5, 11);
  await ask(5, 5);
  expect(log).toEqual([["DTR", false], ["RTS", true], ["break", true]]);
  expect(await ask(12, 3)).toEqual([112, 3]);
  // Without end, and without a sense: nothing of it is kept.
  expect(await say(IAC, SB, COM, 1, ...Array(5000).fill(1), IAC, SE)).toHaveLength(10);
  // News of the wires only for somebody who wants to know, and only when it's news.
  rfc.start(); take();
  up(DTR | CTS); rfc.modem();
  expect(take().slice(3, -2)).toEqual([107, 0x10]);
  rfc.modem();
  expect(take()).toEqual([]);
  up(DTR | DSR); rfc.modem();
  expect(take().slice(3, -2)).toEqual([107, 0x23]);
});

test("a line: raw both ways, more than it holds, and gone when the device is", async () => {
  const { board, path } = pair();
  const got: number[] = [];
  let gone = 0;
  const line = new SerialLine(path, { ...USUAL, baud: 921600 }, { data: (d) => void got.push(...d), gone: () => { gone++; } });
  // Nothing in here means something to a terminal.
  writeSync(board, new Uint8Array([3, 4, 10, 13, 17, 19, 26, 0, 255]));
  await until(() => got.length >= 9);
  expect(got).toEqual([3, 4, 10, 13, 17, 19, 26, 0, 255]);
  line.set({ ...USUAL, baud: 74880, parity: "even" });
  // There are none on such a line, and nobody trips over that.
  line.wires(DTR);
  expect(line.state()).toBeUndefined();

  // It waits for whoever reads slowly.
  let done = false;
  const all = line.write(new Uint8Array(20_000).fill(7)).then(() => { done = true; });
  // The reader has seen the first byte, but the rest cannot fit yet.
  expect(await hear(board, 1)).toEqual([7]);
  expect(done).toBe(false);
  expect(await hear(board, 19_999)).toHaveLength(19_999);
  await all;
  closeSync(board);
  await until(() => gone === 1);
  line.close();
  expect(() => new SerialLine("/dev/null", USUAL, { data() {}, gone() {} })).toThrow("isn't a serial device");
});

const dir = mkdtempSync(join(tmpdir(), "mindhead-test-"));
const at = join(dir, "board");
const link = (id: string) => ({ hello: { devices: true, started: 1 }, call: async (...a: unknown[]) => void told.push([id, ...a]) });
let told: unknown[] = [];
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let current: ControllerType | undefined;
function controller(): ControllerType {
  const app = current = new Controller();
  wires.bothMs = 20;
  wires.loaderMs = 5;
  (app as any).devices = new Devices(app, undefined, wires);
  told = [];
  const base = { projectId: "p1", hostId: "local", harness: "shell", nested: false, egress: { mode: "open", allow: [] }, limits: {}, image: "", createdAt: 1 };
  app.store.projects.put({ id: "p1", name: "blink", source: "/x", defaultBranch: "main", publish: "ask", defaults: { host: "local", harness: "shell", nested: false, egress: { mode: "open", allow: [] }, limits: {} } } as any);
  for (const id of ["w1", "w2"]) app.store.workspaces.put({ ...base, id, name: id, branch: `mindhead/${id}`, base: "0".repeat(40) } as any);
  (app.workspaces as any).link = link;
  (app.workspaces as any).get = (id: string) => ({ ...app.workspaces.config(id), state: "running" });
  (app.workspaces as any).all = () => ["w1", "w2"].map((id) => app.workspaces.get(id));
  return app;
}
afterEach(() => {
  if (!current) return;
  current.devices.stop();
  for (const c of [current.store.workspaces, current.store.projects, current.store.devices]) for (const x of c.all()) c.delete(x.id);
  current.store.close();
  current = undefined;
  rmSync(at, { force: true });
});

test("only who was given a device gets to it, and one at a time", async () => {
  const app = controller();
  const { devices } = app;
  await expect(devices.share({ id: at, workspaceId: "w1", on: true })).rejects.toThrow("no serial device");
  const { path, board } = pair();
  symlinkSync(path, at);
  await expect(devices.share({ id: at, on: true })).rejects.toThrow("name an agent or a project");
  const d = await devices.share({ id: at, workspaceId: "w1", on: true });
  expect(d).toMatchObject({ name: "board", port: 2217, workspaces: ["w1"], present: true });
  expect([devices.of("w1"), devices.of("w2")]).toEqual([[{ name: "board", url: "rfc2217://localhost:2217", state: "free" }], []]);
  expect(() => devices.open("w2", 2217)).toThrow("no such device");
  expect(() => devices.open("w1", 2218)).toThrow("no such device");

  const stream = devices.open("w1", 2217);
  const got: number[] = [];
  stream.on("data", (c) => got.push(...c));
  expect(devices.of("w1")[0]!.state).toBe("in use by a program of yours");
  await devices.share({ id: at, projectId: "p1", on: true });
  expect(devices.of("w2")[0]!.state).toBe("in use by the agent w1");
  expect(() => devices.open("w2", 2217)).toThrow("in use already");
  stream.write(new Uint8Array([65, 66]));
  expect(await hear(board, 2)).toEqual([65, 66]);
  const before = got.length;
  writeSync(board, "ok\n");
  await until(() => got.length >= before + 3);
  expect(got.slice(-3)).toEqual([111, 107, 10]);

  // The project has it as well, so nothing changes for the one that is connected.
  await devices.share({ id: at, workspaceId: "w1", on: false });
  expect(stream.destroyed).toBe(false);
  await devices.share({ id: at, projectId: "p1", on: false });
  expect(stream.destroyed).toBe(true);
  expect(app.store.devices.all()).toEqual([]);
  closeSync(board);
});

test("a board that starts over keeps its connection, and doesn't start its program on the way to the loader", async () => {
  const app = controller();
  const { devices } = app;
  let { path, board } = pair();
  symlinkSync(path, at);
  await devices.share({ id: at, workspaceId: "w1", on: true });
  const stream = devices.open("w1", 2217);
  const got: number[] = [];
  stream.on("data", (c) => got.push(...c));
  // What the wires do is seen on their way out.
  const s = (devices as any).sessions.get(at);
  let seen: number[] = [];
  const watch = () => { s.line.wires = (up: number) => void seen.push(up); };
  watch();
  const wire = (what: number) => new Promise<void>((done) => stream.write(new Uint8Array([IAC, SB, COM, 5, what, IAC, SE]), () => done()));
  // esptool's usual sequence: each change is a message of its own, and the second of a pair comes before the wait for "both" is over. Nothing is waited for here, so that wait is made long.
  wires.bothMs = 2000;
  for (const what of [9, 11, 8, 12, 9]) await wire(what);
  expect(seen).toEqual([RTS, RTS, DTR, 0]);
  // Both at once is a state that somebody may want, too. This time the wait for it is over, and that is what is waited for.
  wires.bothMs = 20;
  seen = [];
  for (const what of [11, 8]) await wire(what);
  await until(() => seen.length >= 2);
  expect(seen).toEqual([RTS, DTR | RTS]);
  // The port that is built into Espressif's newer chips wants it another way.
  s.at.espressif = true;
  await wire(9); await wire(12);
  seen = [];
  wires.bothMs = 2000;
  for (const what of [9, 11, 8, 12]) await wire(what);
  // It goes into the loader by itself: five changes of its own, and the last change is made once they are done.
  await until(() => seen.length >= 7);
  await wire(9);
  expect(seen.slice(0, 2)).toEqual([0, RTS]);
  expect(seen.slice(2).filter((x, i, all) => x !== all[i - 1])).toEqual([0, DTR, DTR | RTS, RTS, 0]);

  rmSync(at);
  closeSync(board);
  await until(() => s.line === undefined);
  stream.write(new Uint8Array([1, 2, 3]));
  expect(devices.of("w1")[0]!.state).toBe("in use by a program of yours");
  ({ path, board } = pair());
  symlinkSync(path, at);
  await until(() => s.line !== undefined);
  // What was said meanwhile was kept for it.
  expect(await hear(board, 3)).toEqual([1, 2, 3]);
  const before = got.length;
  writeSync(board, "back");
  await until(() => got.length >= before + 4);
  expect(new TextDecoder().decode(new Uint8Array(got.slice(-4)))).toBe("back");
  stream.destroy();
  await until(() => devices.of("w1")[0]!.state === "free");
  expect(devices.of("w1")[0]!.state).toBe("free");
  closeSync(board);
});

test("workspaces hear which ports to listen on, and forget them with the device", async () => {
  const app = controller();
  app.devices.start();
  const { path, board } = pair();
  symlinkSync(path, at);
  await app.devices.share({ id: at, projectId: "p1", on: true });
  await until(() => told.length >= 2);
  expect(told).toEqual([["w1", "devices.put", { ports: [2217] }, 20_000], ["w2", "devices.put", { ports: [2217] }, 20_000]]);
  app.devices.forget("w1");
  expect(app.store.devices.all()).toHaveLength(1);
  told = [];
  app.devices.forget("p1");
  app.changed();
  await until(() => told.length >= 1);
  expect(app.store.devices.all()).toEqual([]);
  expect(told).toContainEqual(["w2", "devices.put", { ports: [] }, 20_000]);
  closeSync(board);
});

/** A piece of /sys and /dev, as Linux lays them out. */
function plug(root: string, tty: string, socket: string, about: Record<string, string>): void {
  const usb = `${root}/sys/devices/pci0000:00/0000:00:14.0/usb1/${socket}`;
  const port = `${usb}/${socket}:1.0${tty.startsWith("ttyUSB") ? `/${tty}` : ""}`;
  for (const dir of [port, `${root}/sys/class/tty/${tty}`, `${root}/dev`]) mkdirSync(dir, { recursive: true });
  symlinkSync(port, `${root}/sys/class/tty/${tty}/device`);
  for (const [name, value] of Object.entries(about)) writeFileSync(`${usb}/${name}`, `${value}\n`);
  writeFileSync(`${root}/dev/${tty}`, "");
}

test("what is plugged in, and what it is", () => {
  const root = dir;
  expect(plugged(root)).toEqual([]);
  plug(root, "ttyACM0", "1-2", { idVendor: "303a", idProduct: "1001", serial: "F4:12:FA:00:11:22", manufacturer: "Espressif", product: "USB JTAG/serial debug unit" });
  plug(root, "ttyUSB0", "1-3.1", { idVendor: "10c4", idProduct: "ea60", serial: "0001", manufacturer: "Silicon Labs", product: "CP2102N USB to UART Bridge Controller" });
  plug(root, "ttyUSB1", "1-4", { idVendor: "1a86", idProduct: "7523", manufacturer: "1a86", product: "USB Serial" });
  plug(root, "ttyUSB2", "1-5", { idVendor: "1a86", idProduct: "7523", product: "USB Serial" });
  for (const n of ["ttyS0", "tty1", "sda"]) writeFileSync(`${root}/dev/${n}`, "");
  expect(plugged(root).map(({ path: _, ...f }) => f)).toEqual([
    { id: "usb:303a:1001:F4:12:FA:00:11:22:1.0", name: "Espressif USB JTAG/serial debug unit", socket: "1-2:1.0", shifty: true, espressif: true },
    { id: "usb:10c4:ea60:0001:1.0", name: "Silicon Labs CP2102N USB to UART Bridge Controller", socket: "1-3.1:1.0", shifty: false, espressif: false },
    // Two that say the same of themselves: where they are is all there is.
    { id: "usb:1a86:7523:at-1-4:1.0", name: "USB Serial (ttyUSB1)", socket: "1-4:1.0", shifty: false, espressif: false },
    { id: "usb:1a86:7523:at-1-5:1.0", name: "USB Serial (ttyUSB2)", socket: "1-5:1.0", shifty: false, espressif: false },
  ]);
});

test("a board that comes back as something else is still the same one, but not another one in its place", async () => {
  const app = controller();
  const board = (id: string, socket: string, path: string) => ({ id, name: id, path, socket, shifty: true });
  let list = [board("program", "1-2:1.0", "")];
  (app.devices as any).scan = () => list;
  let end = pair();
  list = [board("program", "1-2:1.0", end.path)];
  (app.devices as any).found = list;
  await app.devices.share({ id: "program", workspaceId: "w1", on: true });
  app.devices.open("w1", 2217);
  const other = pair();
  const now = async (...next: typeof list) => { list = next; closeSync(end.board); await until(() => (app.devices as any).sessions.get("program").line === undefined); };
  // Something else is there, in another socket. That isn't it.
  await now(board("somebody else's", "1-9:1.0", other.path));
  expect((app.devices as any).sessions.get("program").line).toBeUndefined();
  end = pair();
  list = [...list, board("loader", "1-2:1.0", end.path)];
  await until(() => (app.devices as any).sessions.get("program").line !== undefined);
  expect((app.devices as any).sessions.get("program").line).toBeDefined();
  expect(app.store.devices.get("program")).toMatchObject({ aliases: ["loader"] });
  // From now on it goes by either name, also after it has been unplugged.
  expect(app.devices.all().map((d) => [d.id, d.present, d.workspaces])).toContainEqual(["program", true, ["w1"]]);
  expect((await app.devices.share({ id: "loader", workspaceId: "w2", on: true })).workspaces).toEqual(["w1", "w2"]);
  app.devices.stop();
  for (const fd of [end.board, other.board]) closeSync(fd);
});
