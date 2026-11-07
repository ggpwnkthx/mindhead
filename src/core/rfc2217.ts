/**
 * A serial line over a network connection, as RFC 2217 has it.
 *
 * It is Telnet with an option for what a serial line has besides its bytes:
 * speed, format, and the wires. esptool, ESP-IDF, PlatformIO and everything
 * else that uses pyserial speak it: `rfc2217://localhost:2217`.
 *
 * What comes in is an agent's, so nothing in here grows with it.
 */

import { CTS, DCD, DSR, DTR, RI, RTS, type Settings } from "./serial.ts";

const IAC = 255, DONT = 254, DO = 253, WONT = 252, WILL = 251, SB = 250, SE = 240;
const BINARY = 0, ECHO = 1, SGA = 3, COM_PORT = 44;
/** What this side offers, and what it wants of the other. */
const OURS = [BINARY, ECHO, SGA, COM_PORT], THEIRS = [BINARY, SGA, COM_PORT];

/** The line behind it, as far as this has to know it. */
export interface Port {
  settings: Settings;
  set(settings: Settings): void;
  /** Raises or drops DTR or RTS. */
  wire(bit: number, on: boolean): void;
  /** Which wires are up. What this side drives is known also where the line can't tell. */
  state(): number;
  break(on: boolean): void;
  write(data: Uint8Array): Promise<void>;
}

const PARITY = ["none", "none", "odd", "even"] as const;

export class Rfc2217 {
  private mode: "data" | "command" | "option" | "sub" | "sub-command" = "data";
  private verb = 0;
  private sub: number[] = [];
  private readonly agreed = new Set<string>();
  private onBreak = false;
  private told?: number;

  constructor(private readonly port: Port, private readonly send: (data: Uint8Array) => void) {}

  /** Says what it can. Clients wait for that before anything else. */
  start(): void {
    for (const o of OURS) this.negotiate(WILL, o);
    for (const o of THEIRS) this.negotiate(DO, o);
  }

  /** From the line. A byte that would start a command goes twice. */
  output(data: Uint8Array): void {
    this.send(doubled(data));
  }

  /** From the network. Resolves once the line has taken the data in it. */
  async input(chunk: Uint8Array): Promise<void> {
    let from = 0;
    const pass = async (to: number) => { if (to > from) await this.port.write(chunk.subarray(from, to)); };
    for (let i = 0; i < chunk.length; i++) {
      const b = chunk[i]!;
      switch (this.mode) {
        case "data":
          if (b !== IAC) continue;
          await pass(i);
          from = chunk.length;
          this.mode = "command";
          break;
        case "command":
          if (b === IAC) {
            this.mode = "data";
            // This one, and what follows.
            from = i;
          } else if (b >= WILL && b <= DONT) {
            this.verb = b;
            this.mode = "option";
          } else if (b === SB) {
            this.sub = [];
            this.mode = "sub";
          } else {
            this.mode = "data";
            from = i + 1;
          }
          break;
        case "option":
          this.asked(this.verb, b);
          this.mode = "data";
          from = i + 1;
          break;
        case "sub":
          if (b === IAC) this.mode = "sub-command";
          else if (this.sub.length < 300) this.sub.push(b);
          break;
        case "sub-command":
          if (b === IAC) {
            if (this.sub.length < 300) this.sub.push(b);
            this.mode = "sub";
          } else {
            if (b === SE && this.sub[0] === COM_PORT) this.command(this.sub[1] ?? -1, this.sub.slice(2));
            this.mode = "data";
            from = i + 1;
          }
      }
    }
    if (this.mode === "data") await pass(chunk.length);
  }

  /** What the wires say, if that is news. */
  modem(): void {
    const now = this.port.state();
    const bits = (now & CTS ? 0x10 : 0) | (now & DSR ? 0x20 : 0) | (now & RI ? 0x40 : 0) | (now & DCD ? 0x80 : 0);
    const before = this.told;
    if (bits === before || !this.agreed.has(`${DO}${COM_PORT}`)) return;
    this.told = bits;
    const changed = before === undefined ? 0 : (before ^ bits) >> 4;
    this.answer(7, [bits | changed]);
  }

  // ── Telnet's options ───────────────────────────────────────────────────

  private negotiate(verb: number, option: number): void {
    this.agreed.add(`${verb}${option}`);
    this.send(new Uint8Array([IAC, verb, option]));
  }

  private asked(verb: number, option: number): void {
    // WILL is answered with DO, DO with WILL. What was said already isn't said again, or it would never end.
    const [say, refuse, known] = verb === WILL || verb === WONT ? [DO, DONT, THEIRS] : [WILL, WONT, OURS];
    const yes = verb === WILL || verb === DO;
    if (!yes) return void this.agreed.delete(`${say}${option}`);
    if (this.agreed.has(`${say}${option}`)) return;
    if (known.includes(option)) this.negotiate(say, option);
    else this.send(new Uint8Array([IAC, refuse, option]));
  }

  // ── The line's own ─────────────────────────────────────────────────────

  private answer(command: number, data: number[]): void {
    this.send(new Uint8Array([IAC, SB, COM_PORT, command + 100, ...doubled(new Uint8Array(data)), IAC, SE]));
  }

  private change(patch: Partial<Settings>): void {
    this.port.set({ ...this.port.settings, ...patch });
  }

  private command(what: number, [a = 0, b = 0, c = 0, d = 0]: number[]): void {
    const { port } = this;
    switch (what) {
      case 0: return this.answer(0, [...new TextEncoder().encode("Mindhead")]);
      case 1: {
        const baud = a * 2 ** 24 + b * 2 ** 16 + c * 2 ** 8 + d;
        if (baud >= 50 && baud <= 12_000_000) this.change({ baud });
        const now = port.settings.baud;
        return this.answer(1, [now >>> 24, (now >>> 16) & 255, (now >>> 8) & 255, now & 255]);
      }
      case 2:
        if (a >= 5 && a <= 8) this.change({ bits: a as 8 });
        return this.answer(2, [port.settings.bits]);
      case 3:
        if (a >= 1 && a <= 3) this.change({ parity: PARITY[a]! });
        return this.answer(3, [PARITY.lastIndexOf(port.settings.parity)]);
      case 4:
        if (a === 1 || a === 2) this.change({ stop: a });
        return this.answer(4, [port.settings.stop]);
      case 5: return this.answer(5, [this.control(a)]);
      // Which news of the line and the wires it wants. It gets the wires' either way.
      case 10: case 11: return this.answer(what, [a]);
      // Nothing is held back in here that could be thrown away.
      case 12: return this.answer(12, [a]);
    }
  }

  private control(a: number): number {
    const { port } = this;
    const up = (bit: number, on: number, off: number) => (port.state() & bit ? on : off);
    if (a === 1 || a === 3) this.change({ flow: a === 3 });
    if (a <= 3) return port.settings.flow ? 3 : 1;
    if (a === 5 || a === 6) port.break((this.onBreak = a === 5));
    if (a <= 6) return this.onBreak ? 5 : 6;
    if (a === 8 || a === 9) port.wire(DTR, a === 8);
    if (a <= 9) return up(DTR, 8, 9);
    if (a === 11 || a === 12) port.wire(RTS, a === 11);
    if (a <= 12) return up(RTS, 11, 12);
    return a;
  }
}

function doubled(data: Uint8Array): Uint8Array {
  let extra = 0;
  for (const b of data) if (b === IAC) extra++;
  if (!extra) return data;
  const out = new Uint8Array(data.length + extra);
  let at = 0;
  for (const b of data) {
    out[at++] = b;
    if (b === IAC) out[at++] = IAC;
  }
  return out;
}
