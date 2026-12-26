/**
 * Boards and other serial devices that are plugged into this machine, for
 * agents in any container.
 *
 * No container gets a device. The controller opens it here, and an agent
 * talks to it over its workspace's link, on a port of its own localhost
 * (rfc2217.ts). So it makes no difference on which host the agent is, and the
 * container stays as closed as it was.
 *
 * Only a person says who gets one. It has one user at a time, like a cable.
 *
 * Boards with USB of their own disappear while they start over, and come back
 * as something else: once as the program on them, once as the loader that
 * takes a new one. For whoever is connected, the line stays open meanwhile.
 */

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname } from "node:path";
import { Duplex } from "node:stream";
import type { DeviceInfo } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { Rfc2217 } from "./rfc2217.ts";
import { DTR, RTS, SerialLine, type Settings, USUAL } from "./serial.ts";

/** One that a person gave to somebody. */
export interface Device {
  id: string;
  name: string;
  /** A person named it by its path. */
  path?: string;
  /** In every workspace that has it. */
  port: number;
  /** What it is called while it runs something else. */
  aliases: string[];
  workspaces: string[];
  projects: string[];
}

/** One that is plugged in. */
interface Found {
  id: string;
  name: string;
  path: string;
  /** Which of the machine's sockets it is in, if that can be told. */
  socket?: string;
  /** What is on it can make it another kind of USB device. */
  shifty: boolean;
  /** It is the USB port that Espressif's newer chips have built in, which takes DTR and RTS its own way. */
  espressif?: boolean;
}

/** RFC 2217 has no port of its own. This is what people use. */
const FIRST_PORT = 2217;
/** A board is back within a second or two. Somebody who has to press a button takes longer. */
const AWAY_MS = 20_000;

/** Somebody who changes both wires does so within this time, a slow network included. */
const BOTH_MS = 400;
/** How long each step into the loader is held, for the chip to see it. */
const LOADER_MS = 100;

/** How long the wires take. Only a test, which has a board made of software, has a reason to shorten them. */
export interface WireTimings {
  bothMs?: number;
  loaderMs?: number;
}

/** Chips that only turn USB into a serial line. Whatever is behind them can't be anything else to this machine. */
const ONLY_A_CABLE = new Set(["10c4", "1a86", "0403", "067b", "04e2"]);

export class Devices {
  private found: Found[] = [];
  private timer?: Timer;
  private off?: () => void;
  private readonly sessions = new Map<string, Session>();
  private readonly problems = new Map<string, string>();
  /** What each workspace was told last, and by which start of its supervisor it was heard. */
  private readonly told = new Map<string, string>();

  constructor(private readonly app: Controller, private readonly scan: () => Found[] = plugged, private readonly timings: WireTimings = {}) {}

  start(): void {
    this.found = this.scan();
    this.timer = setInterval(() => this.look(), 2000);
    this.off = this.app.on("state", () => this.tell());
  }

  stop(): void {
    clearInterval(this.timer);
    this.off?.();
    for (const s of this.sessions.values()) s.close();
  }

  private look(): void {
    const now = this.scan();
    if (JSON.stringify(now) === JSON.stringify(this.found)) return;
    this.found = now;
    this.app.changed();
  }

  // ── What there is ──────────────────────────────────────────────────────

  all(): DeviceInfo[] {
    const known = this.app.store.devices.all();
    const info = (f: Found | undefined, d: Device | undefined): DeviceInfo => {
      const id = d?.id ?? f!.id;
      const s = this.sessions.get(id);
      return {
        id, name: d?.name ?? f!.name, path: f?.path ?? d?.path, present: !!f || !!s, port: d?.port, workspaces: d?.workspaces ?? [], projects: d?.projects ?? [],
        user: s && { workspaceId: s.workspaceId, since: s.since }, shifty: f?.shifty ?? false, problem: this.problems.get(id),
      };
    };
    return [
      ...known.map((d) => info(this.at(d), d)),
      ...this.found.filter((f) => !known.some((d) => isIt(d, f))).map((f) => info(f, undefined)),
    ].sort((a, b) => a.name.localeCompare(b.name));
  }

  private at(d: Device, all = this.found): Found | undefined {
    return all.find((f) => isIt(d, f)) ?? (d.path && existsSync(d.path) ? { id: d.id, name: d.name, path: d.path, shifty: false } : undefined);
  }

  private has(d: Device, workspaceId: string): boolean {
    const w = this.app.store.workspaces.get(workspaceId);
    return !!w && (d.workspaces.includes(workspaceId) || d.projects.includes(w.projectId));
  }

  /** What an agent hears about its own. */
  of(workspaceId: string): { name: string; url: string; state: string }[] {
    return this.app.store.devices.all().filter((d) => this.has(d, workspaceId)).map((d) => {
      const s = this.sessions.get(d.id);
      const problem = this.problems.get(d.id);
      const user = s && this.app.store.workspaces.get(s.workspaceId)?.name;
      return {
        name: d.name, url: `rfc2217://localhost:${d.port}`,
        state: s ? (s.workspaceId === workspaceId ? "in use by a program of yours" : `in use by the agent ${user}`) : !this.at(d) ? "not plugged in" : problem ? `free, but the last try failed: ${problem}` : "free",
      };
    });
  }

  // ── Who gets it ────────────────────────────────────────────────────────

  /** By its id, or by a path on this machine for one that isn't found by itself. */
  async share(p: { id: string; workspaceId?: string; projectId?: string; on: boolean }): Promise<DeviceInfo> {
    const { store } = this.app;
    const known = store.devices.get(p.id) ?? store.devices.all().find((d) => d.aliases.includes(p.id));
    const w = p.workspaceId ? this.app.workspaces.config(p.workspaceId) : undefined;
    if (p.projectId) this.app.project(p.projectId);
    if (!w && !p.projectId) throw new Error("name an agent or a project");
    if (!known && !p.on) throw new Error("nobody has that device");
    if (w && p.on && this.app.workspaces.get(w.id).state === "running" && !this.app.workspaces.link(w.id).hello?.devices) throw new Error(`${w.name} was started by an older Mindhead. Stop it and start it again, then it can have devices`);
    const next: Device = known ?? this.make(p.id);
    const change = (list: string[], id: string | undefined) => (!id ? list : p.on ? [...new Set([...list, id])] : list.filter((x) => x !== id));
    const now = { ...next, workspaces: change(next.workspaces, w?.id), projects: change(next.projects, p.projectId) };
    if (now.workspaces.length || now.projects.length) store.devices.put(now);
    else store.devices.delete(now.id);
    const s = this.sessions.get(now.id);
    if (s && !this.has(now, s.workspaceId)) s.close();
    this.problems.delete(now.id);
    this.app.changed();
    return this.all().find((d) => d.id === now.id) ?? { ...now, present: true, shifty: false };
  }

  private make(id: string): Device {
    const f = this.found.find((x) => x.id === id || x.path === id);
    if (!f && !(id.startsWith("/") && existsSync(id))) throw new Error(`there is no serial device ${id} on this machine`);
    const taken = new Set(this.app.store.devices.all().map((d) => d.port));
    let port = FIRST_PORT;
    while (taken.has(port)) port++;
    return { id: f?.id ?? id, name: f?.name ?? basename(id), path: f ? undefined : id, port, aliases: [], workspaces: [], projects: [] };
  }

  forget(id: string): void {
    this.told.delete(id);
    for (const [, s] of this.sessions) if (s.workspaceId === id) s.close();
    for (const d of this.app.store.devices.all()) {
      const now = { ...d, workspaces: d.workspaces.filter((x) => x !== id), projects: d.projects.filter((x) => x !== id) };
      if (!now.workspaces.length && !now.projects.length) this.app.store.devices.delete(d.id);
      else this.app.store.devices.put(now);
    }
  }

  /** Workspaces listen for the ones they have. */
  private tell(): void {
    for (const w of this.app.workspaces.all()) {
      if (w.state !== "running") continue;
      let link;
      try { link = this.app.workspaces.link(w.id); } catch { continue; }
      if (!link.hello?.devices) continue;
      const ports = this.app.store.devices.all().filter((d) => this.has(d, w.id)).map((d) => d.port);
      const now = `${link.hello.started} ${ports}`;
      const before = this.told.get(w.id);
      if (before === now || (!before && !ports.length)) continue;
      this.told.set(w.id, now);
      void link.call("devices.put", { ports }, 20_000).catch(() => { if (this.told.get(w.id) === now) this.told.delete(w.id); });
    }
  }

  // ── Using it ───────────────────────────────────────────────────────────

  /** A program in a workspace connected to one. */
  open(workspaceId: string, port: number): Duplex {
    const d = this.app.store.devices.all().find((x) => x.port === port && this.has(x, workspaceId));
    if (!d) throw new Error("this workspace has no such device");
    if (this.sessions.has(d.id)) throw new Error(`${d.name} is in use already`);
    const f = this.at(d) ?? this.at(d, (this.found = this.scan()));
    if (!f) throw new Error(`${d.name} isn't plugged in`);
    try {
      const session = new Session(workspaceId, f, {
        find: (last) => this.again(d.id, last),
        over: () => {
          if (this.sessions.get(d.id) === session) this.sessions.delete(d.id);
          this.app.changed();
        },
      }, this.timings);
      this.sessions.set(d.id, session);
      this.problems.delete(d.id);
      this.app.changed();
      return session.stream;
    } catch (err) {
      const problem = explain(err, f.path);
      this.problems.set(d.id, problem);
      this.app.changed();
      throw new Error(problem);
    }
  }

  /** Where a device is now that was somewhere a moment ago. What appears in its place is the same board, whatever it says it is. */
  private again(id: string, last: Found): Found | undefined {
    const d = this.app.store.devices.get(id);
    if (!d) return undefined;
    const before = this.found;
    const now = this.scan();
    const same = this.at(d, now);
    if (same) return same;
    const other = now.filter((f) => (last.socket ? f.socket === last.socket : !before.some((b) => b.id === f.id)));
    if (other.length !== 1 || this.app.store.devices.all().some((x) => isIt(x, other[0]!))) return undefined;
    this.app.store.devices.put({ ...d, aliases: [...d.aliases.slice(-7), other[0]!.id] });
    return other[0];
  }
}

const isIt = (d: Device, f: Found) => d.id === f.id || d.aliases.includes(f.id);

function explain(err: unknown, path: string): string {
  switch ((err as NodeJS.ErrnoException).code) {
    case "EACCES": return process.platform === "linux" ? `you may not open ${path}. Add yourself to its group (often: sudo usermod -aG dialout $USER), and sign in to your desktop again` : `you may not open ${path}`;
    case "EBUSY": return `another program on this machine has ${path} open`;
    case "ENOENT": case "ENXIO": case "ENODEV": return `${path} is gone`;
  }
  return err instanceof Error ? err.message : String(err);
}

/** One program that is connected, and the line it's connected to. */
class Session {
  readonly since = Date.now();
  readonly stream: Duplex;
  private line?: SerialLine;
  private readonly rfc: Rfc2217;
  private settings: Settings = USUAL;
  /** The system raises both when a line is opened. */
  private up = DTR | RTS;
  private back = Promise.resolve();
  private room?: () => void;
  private readonly timer: Timer;
  private held?: Timer;
  private over = false;

  constructor(readonly workspaceId: string, private at: Found, private readonly devices: { find(last: Found): Found | undefined; over(): void }, private readonly timings: WireTimings = {}) {
    this.connect(at);
    const session = this;
    this.rfc = new Rfc2217({
      get settings() { return session.settings; },
      set: (settings) => { this.line?.set(settings); this.settings = settings; },
      wire: (bit, on) => this.wire(on ? this.up | bit : this.up & ~bit),
      state: () => ((this.line?.state() ?? 0) & ~(DTR | RTS)) | this.up,
      break: (on) => this.line?.break(on),
      write: async (data) => { await this.back; await this.line?.write(data); },
    }, (data) => { if (!this.over) this.stream.push(data); });
    this.stream = Object.assign(new Duplex({
      read: () => { this.room?.(); this.room = undefined; },
      write: (chunk: Uint8Array, _, done) => void this.rfc.input(chunk).then(() => done(), (err) => done(err)),
      // Whoever is done talking is done: a line has no end of its own that one could wait for.
      final: (done) => { this.stream.push(null); done(); },
      destroy: (err, done) => { this.close(); done(err); },
    }), { setNoDelay() {} });
    this.rfc.start();
    this.timer = setInterval(() => this.rfc.modem(), 1000);
  }

  private connect(at: Found): void {
    this.line = new SerialLine(at.path, this.settings, {
      data: (chunk) => {
        this.rfc.output(chunk);
        // Something that talks without end to somebody who doesn't listen.
        if (this.stream.readableLength > 1024 * 1024) return new Promise<void>((go) => { this.room = go; });
      },
      gone: () => { this.back = this.wait(); },
    });
    this.line.wires(this.up);
    this.at = at;
  }

  /**
   * On most boards, DTR and RTS lead to a circuit that resets the chip. RTS
   * alone holds it in reset, DTR alone has it start into its loader, and both
   * together mean nothing. So on the way from the one to the other both have
   * to change at the same moment, or the chip starts its program in between.
   * Here, each change comes in a message of its own, 50 ms after the last at
   * best. So "both" waits for what comes next.
   */
  private wire(up: number): void {
    const held = this.up === RTS && up === (DTR | RTS);
    const toLoader = this.held && up === DTR;
    clearTimeout(this.held);
    this.held = held ? setTimeout(() => { this.held = undefined; this.line?.wires(this.up); }, this.timings.bothMs ?? BOTH_MS) : undefined;
    this.up = up;
    if (held) return;
    if (toLoader && this.at.espressif) return void this.intoLoader();
    this.line?.wires(up);
  }

  /** esptool can't see what kind of port it has at the other end of a network, and takes the usual circuit for granted. */
  private async intoLoader(): Promise<void> {
    const ms = this.timings.loaderMs ?? LOADER_MS;
    for (const [up, wait] of [[0, ms], [DTR, ms], [DTR | RTS, 0], [RTS, ms]] as const) {
      this.line?.wires(up);
      await Bun.sleep(wait);
    }
    // By now it has let go of DTR as well.
    this.up = 0;
    this.line?.wires(0);
  }

  /** It starts over, or somebody pulled the plug. */
  private async wait(): Promise<void> {
    this.line = undefined;
    const end = Date.now() + AWAY_MS;
    while (!this.over && Date.now() < end) {
      await Bun.sleep(50);
      const now = this.devices.find(this.at);
      // The system needs a moment to let people in, and says no until then.
      if (now) try { return this.connect(now); } catch { /* the next time */ }
    }
    this.close();
  }

  close(): void {
    if (this.over) return;
    this.over = true;
    clearInterval(this.timer);
    clearTimeout(this.held);
    this.line?.close();
    this.room?.();
    this.stream.destroy();
    this.devices.over();
  }
}

// ── Looking for them ─────────────────────────────────────────────────────

const text = (path: string) => { try { return readFileSync(path, "utf8").trim(); } catch { return ""; } };
const names = (dir: string) => { try { return readdirSync(dir); } catch { return []; } };

export function plugged(root = ""): Found[] {
  const all = process.platform === "darwin" && !root ? mac() : linux(root);
  // Two of the same make are told apart by where they are.
  return all.map((f) => (all.some((o) => o !== f && o.name === f.name) ? { ...f, name: `${f.name} (${basename(f.path)})` } : f)).sort((a, b) => a.path.localeCompare(b.path));
}

function linux(root: string): Found[] {
  return names(`${root}/dev`).filter((n) => /^tty(USB|ACM)\d+$/.test(n)).map((n) => {
    const path = `/dev/${n}`;
    let dir = "";
    try { dir = realpathSync(`${root}/sys/class/tty/${n}/device`); } catch { /* a system that doesn't say */ }
    // From the interface up to the device it is one of.
    const part = /\/\d+-[\d.]+:(\d+\.\d+)(\/|$)/.exec(dir)?.[1] ?? "";
    while (dir.length > 1 && !existsSync(`${dir}/idVendor`)) dir = dirname(dir);
    if (dir.length <= 1) return { id: path, name: n, path, shifty: false };
    const [vid, pid, serial, maker, product] = ["idVendor", "idProduct", "serial", "manufacturer", "product"].map((f) => text(`${dir}/${f}`)) as [string, string, string, string, string];
    const socket = `${basename(dir)}:${part}`;
    return { id: `usb:${vid}:${pid}:${serial || `at-${basename(dir)}`}:${part}`, name: called(maker, product) || n, path, socket, shifty: !ONLY_A_CABLE.has(vid), espressif: vid === "303a" && pid === "1001" };
  });
}

/** "Espressif USB JTAG/serial debug unit" out of a maker and a product, of which one may contain the other. */
function called(maker: string, product: string): string {
  const clean = (s: string) => s.replace(/[_\s]+/g, " ").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 60);
  const [m, p] = [clean(maker), clean(product)];
  // Some only have a number for a name.
  return !m || /^[0-9a-f]{4}$/i.test(m) || p.toLowerCase().startsWith(m.toLowerCase().split(" ")[0]!) ? p : `${m} ${p}`.trim();
}

function mac(): Found[] {
  return names("/dev").filter((n) => n.startsWith("cu.") && !/Bluetooth|debug-console|wlan/i.test(n)).map((n) => ({ id: `/dev/${n}`, name: n.slice(3), path: `/dev/${n}`, shifty: /usbmodem/i.test(n) }));
}
