/**
 * A serial line on this machine: opening it, its speed, and the two wires
 * that boards are reset with.
 *
 * Bun has files and sockets, but nothing for this, so the few calls it takes
 * go to the system's C library.
 */

import { dlopen, FFIType, ptr } from "bun:ffi";
import { closeSync, constants, openSync, writeSync } from "node:fs";

export interface Settings {
  baud: number;
  bits: 5 | 6 | 7 | 8;
  parity: "none" | "odd" | "even";
  stop: 1 | 2;
  /** Hardware flow control, with RTS and CTS. */
  flow: boolean;
}

/** What nearly every board starts with. */
export const USUAL: Settings = { baud: 115200, bits: 8, parity: "none", stop: 1, flow: false };

/** The wires of a modem, as bits. They have the same numbers everywhere. */
export const DTR = 0x002, RTS = 0x004, CTS = 0x020, DCD = 0x040, RI = 0x080, DSR = 0x100;

const mac = process.platform === "darwin";
const ASK = mac
  ? { get: 0x4004746a, all: 0x8004746d, breakOn: 0x2000747b, breakOff: 0x2000747a, only: 0x2000740d, speed: 0x80085402 }
  : { get: 0x5415, all: 0x5418, breakOn: 0x5427, breakOff: 0x5428, only: 0x540c, getLine: 0x802c542a, setLine: 0x402c542b };

type Ioctl = (fd: number, what: number, data: Uint8Array | null) => number;

interface Library {
  ioctl: Ioctl;
  getLine(fd: number, line: Uint8Array): number;
  setLine(fd: number, line: Uint8Array): number;
}

let library: Library | undefined;

/** The C library. Tests bring one of their own, with a board behind it. */
export function useLibrary(path = mac ? "/usr/lib/libSystem.B.dylib" : "libc.so.6"): Library {
  const { i32, u64, ptr: pointer } = FFIType;
  const at = (data: Uint8Array | null) => (data ? ptr(data) : null);
  if (!mac) {
    const { symbols } = dlopen(path, { ioctl: { args: [i32, u64, pointer], returns: i32 } });
    const ioctl: Ioctl = (fd, what, data) => symbols.ioctl(fd, what, at(data));
    return (library = { ioctl, getLine: (fd, line) => ioctl(fd, ASK.getLine!, line), setLine: (fd, line) => ioctl(fd, ASK.setLine!, line) });
  }
  // On Apple's own processors, what a function takes any number of goes on the
  // stack, behind the eight that go into registers.
  const spare = process.arch === "arm64" ? 6 : 0;
  const { symbols } = dlopen(path, {
    ioctl: { args: [i32, u64, ...Array<typeof u64>(spare).fill(u64), pointer], returns: i32 },
    tcgetattr: { args: [i32, pointer], returns: i32 },
    tcsetattr: { args: [i32, i32, pointer], returns: i32 },
  });
  const call = symbols.ioctl as (...args: unknown[]) => number;
  return (library = {
    ioctl: (fd, what, data) => call(fd, what, ...Array(spare).fill(0), at(data)),
    getLine: (fd, line) => symbols.tcgetattr(fd, ptr(line)),
    setLine: (fd, line) => symbols.tcsetattr(fd, 0, ptr(line)),
  });
}

/** Where things are in the system's own description of a line, and what its flags are. */
const LINUX = { size: 44, wide: false, speeds: [36, 40], min: 17 + 6, time: 17 + 5, bits: { 5: 0, 6: 0x10, 7: 0x20, 8: 0x30 }, two: 0x40, read: 0x80, parity: 0x100, odd: 0x200, local: 0x800, flow: 0x80000000, custom: 0x1000 };
const MACOS = { size: 72, wide: true, speeds: [56, 64], min: 32 + 16, time: 32 + 17, bits: { 5: 0, 6: 0x100, 7: 0x200, 8: 0x300 }, two: 0x400, read: 0x800, parity: 0x1000, odd: 0x2000, local: 0x8000, flow: 0x30000, custom: 0 };

export class SerialLine {
  private readonly fd: number;
  private readonly lib = library ?? useLibrary();
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private queue: { data: Uint8Array; done(): void }[] = [];
  private timer?: Timer;
  private closed = false;

  /** `gone` is called when the device is: unplugged, or a board with USB of its own that starts over. */
  constructor(path: string, settings: Settings, private readonly events: { data(chunk: Uint8Array): Promise<void> | void; gone(): void }) {
    // Without waiting for a modem to pick up, and without becoming our terminal.
    this.fd = openSync(path, constants.O_RDWR | constants.O_NOCTTY | constants.O_NONBLOCK);
    try {
      this.set(settings);
      // Two programs that read the same line get half each.
      this.lib.ioctl(this.fd, ASK.only, null);
    } catch (err) {
      closeSync(this.fd);
      throw err;
    }
    this.reader = Bun.file(this.fd).stream().getReader();
    void this.read();
  }

  set({ baud, bits, parity, stop, flow }: Settings): void {
    const of = mac ? MACOS : LINUX;
    const line = new Uint8Array(of.size);
    const view = new DataView(line.buffer);
    const put = (at: number, value: number) => (of.wide ? view.setBigUint64(at, BigInt(value), true) : view.setUint32(at, value >>> 0, true));
    if (this.lib.getLine(this.fd, line) !== 0) throw new Error("that isn't a serial device");
    const step = of.wide ? 8 : 4;
    // The bytes as they are: nothing is translated, echoed, or taken for a key.
    put(0, 0);
    put(step, 0);
    // Not hanging up at the end leaves the wires alone, so a board isn't reset because somebody is done.
    put(2 * step, of.bits[bits] | of.read | of.local | of.custom | (parity === "none" ? 0 : of.parity) | (parity === "odd" ? of.odd : 0) | (stop === 2 ? of.two : 0) | (flow ? of.flow : 0));
    put(3 * step, 0);
    line[of.min] = 1;
    line[of.time] = 0;
    // A Mac takes only the usual speeds here, and any at all in a call of its own.
    for (const at of of.speeds) put(at, mac ? 9600 : baud);
    if (this.lib.setLine(this.fd, line) !== 0) throw new Error(`the device doesn't take these settings (${baud} baud)`);
    if (mac) {
      const speed = new Uint8Array(8);
      new DataView(speed.buffer).setBigUint64(0, BigInt(baud), true);
      if (this.lib.ioctl(this.fd, ASK.speed!, speed) !== 0) throw new Error(`the device doesn't do ${baud} baud`);
    }
  }

  /** Sets DTR and RTS, both at the same moment. A line that is only software has neither, and doesn't mind. */
  wires(up: number): void {
    if (!this.closed) this.lib.ioctl(this.fd, ASK.all, int(up));
  }

  state(): number | undefined {
    const bits = new Uint8Array(4);
    return !this.closed && this.lib.ioctl(this.fd, ASK.get, bits) === 0 ? new DataView(bits.buffer).getInt32(0, true) : undefined;
  }

  break(on: boolean): void {
    if (!this.closed) this.lib.ioctl(this.fd, on ? ASK.breakOn : ASK.breakOff, null);
  }

  /** Resolves when the system has taken it. A line is slow, so whoever sends has to wait. */
  write(data: Uint8Array): Promise<void> {
    if (this.closed || !data.length) return Promise.resolve();
    return new Promise((done) => {
      this.queue.push({ data, done });
      this.flush();
    });
  }

  private flush(): void {
    clearTimeout(this.timer);
    while (this.queue.length && !this.closed) {
      const next = this.queue[0]!;
      try {
        const n = writeSync(this.fd, next.data);
        next.data = next.data.subarray(n);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "EAGAIN") return this.lost();
        // Its buffer is some 4000 bytes. That is 40 ms at the fastest a board goes.
        this.timer = setTimeout(() => this.flush(), 2);
        return;
      }
      if (next.data.length) continue;
      this.queue.shift();
      next.done();
    }
  }

  private async read(): Promise<void> {
    try {
      for (;;) {
        const { done, value } = await this.reader.read();
        if (done) break;
        await this.events.data(value);
      }
    } catch { /* the same as its end */ }
    this.lost();
  }

  private lost(): void {
    if (this.closed) return;
    this.close();
    this.events.gone();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    for (const { done } of this.queue.splice(0)) done();
    void this.reader.cancel().catch(() => {}).finally(() => { try { closeSync(this.fd); } catch { /* it went with the device */ } });
  }
}

function int(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setInt32(0, value, true);
  return out;
}
