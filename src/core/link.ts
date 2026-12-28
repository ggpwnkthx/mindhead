/**
 * The controller's end of a workspace.
 *
 * One `exec -i` per running workspace, kept alive and made again when it
 * breaks. Losing it never affects the agent: it only means nobody is
 * looking.
 */

import type { Socket } from "node:net";
import type { Duplex } from "node:stream";
import { FROM_THERE, Kind, Peer, PROTOCOL_VERSION, type Frame } from "../shared/protocol.ts";
import { Share, Tunnel } from "../shared/tunnel.ts";
import type { Vitals } from "../shared/signals.ts";
import { TEST_HISTORY, testRunFrom, type TestRun } from "../shared/tests.ts";
import type { ListeningPort, TerminalInfo, Workspace } from "../shared/types.ts";
import type { Engine } from "../engine/engine.ts";
import * as untrusted from "./untrusted.ts";

export interface Hello {
  protocol: number;
  name?: string;
  started: number;
  terminals: TerminalInfo[];
  agent: Workspace["agent"];
  ports: ListeningPort[];
  ready: boolean;
  changes?: Workspace["changes"];
  /** What it saw of its agent, on its own clock. An older supervisor has none. */
  vitals?: Vitals;
  testRuns?: TestRun[];
  kernel: Record<string, string>;
  /** Its end of a tunnel confirms what it gets. */
  confirms: boolean;
  /** It can hand devices of the controller's machine on to its programs. */
  devices: boolean;
  /** It serves the SSH keys it is given to its programs, and has the controller sign. */
  sshKeys: boolean;
  /** What Claude Code in there last told about its plan, unchecked: Usage takes only the numbers. */
  limits?: unknown;
  /** The last start of its agent whose task was typed, by its terminal. An older supervisor doesn't say. */
  toldTask?: string;
}

export interface LinkEvents {
  up(hello: Hello): void;
  down(reason: string): void;
  agent(status: Hello["agent"]): void;
  terminals(list: TerminalInfo[]): void;
  ports(list: ListeningPort[]): void;
  changes(summary: NonNullable<Workspace["changes"]>): void;
  vitals?(vitals: Vitals): void;
  tests?(run: TestRun): void;
  /** The agent ended a turn; these are its last words. */
  turn?(text: string): void;
  /** Claude Code told how much of its plan is used. Unchecked: Usage takes only the numbers. */
  limits?(told: unknown): void;
  /** The task of the agent in this terminal was typed. */
  told?(task: string): void;
  /** The agent used its `mindhead` command. */
  request(command: string, params: any): Promise<unknown>;
  /** A program in there connects to a device on this machine. */
  device(port: number): Duplex;
  /** A program in there uses an SSH key, and needs this signed. */
  sign?(params: { key?: unknown; data?: unknown }): { signature: string };
}

export interface TerminalClient {
  data(chunk: Uint8Array): void;
  reset(snapshot: string, cols: number, rows: number): void;
  closed(reason: string): void;
}

/** Links get numbers so that ssh connections can be shared out between them. */
const sessions = new Set<number>();
function takeSession(): number {
  let n = 0;
  while (sessions.has(n)) n++;
  sessions.add(n);
  return n;
}

export class Link {
  hello?: Hello;
  /** Why the last try to reach it ended. */
  problem?: string;
  private peer?: Peer;
  private proc?: Bun.Subprocess<"pipe", "pipe", "pipe">;
  private stopped = false;
  private attempts = 0;
  private readonly session = takeSession();
  private readonly clients = new Map<string, { n: number; clients: Set<TerminalClient> }>();
  private readonly tunnels = new Map<number, Tunnel>();
  private readonly share = new Share();
  private nextChannel = 1;
  private ready = Promise.withResolvers<void>();
  private retryTimer?: Timer;

  constructor(
    private readonly engine: Engine,
    private readonly container: string,
    private readonly events: LinkEvents,
  ) {
    this.ready.promise.catch(() => {});
    void this.run();
  }

  get up(): boolean {
    return this.peer !== undefined;
  }

  /** Resolves when the workspace answers. */
  waitUp(timeoutMs = 40_000): Promise<void> {
    if (this.up) return Promise.resolve();
    return Promise.race([
      this.ready.promise,
      Bun.sleep(timeoutMs).then(() => {
        throw new Error(`the workspace didn't answer within ${Math.round(timeoutMs / 1000)}s`);
      }),
    ]);
  }

  async call<T = any>(method: string, params: unknown = {}, timeoutMs?: number): Promise<T> {
    if (!this.peer) throw new Error("the workspace can't be reached right now");
    return this.peer.call<T>(method, params, timeoutMs);
  }

  close(): void {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    sessions.delete(this.session);
    this.proc?.kill();
    this.ready.reject(new Error("the workspace link was closed"));
  }

  /** Try again now instead of after the pause. */
  retry(): void {
    if (this.peer || this.stopped) return;
    this.attempts = 0;
    clearTimeout(this.retryTimer);
    if (!this.proc) void this.run();
  }

  // ── Terminals ──────────────────────────────────────────────────────────

  async attach(id: string, client: TerminalClient): Promise<void> {
    const entry = this.clients.get(id);
    if (entry) {
      entry.clients.add(client);
      // The new one needs the whole screen; attaching again gives it to
      // everybody, which is harmless and keeps the order right.
      return this.subscribe(id);
    }
    this.clients.set(id, { n: 0, clients: new Set([client]) });
    await this.subscribe(id);
  }

  detach(id: string, client: TerminalClient): void {
    const entry = this.clients.get(id);
    if (!entry?.clients.delete(client) || entry.clients.size) return;
    this.clients.delete(id);
    this.call("term.detach", { id }).catch(() => {});
  }

  input(id: string, data: Uint8Array): void {
    const entry = this.clients.get(id);
    if (entry?.n) this.peer?.binary(Kind.TermIn, entry.n, data);
  }

  private async subscribe(id: string): Promise<void> {
    const entry = this.clients.get(id);
    if (!entry) return;
    try {
      await this.call("term.attach", { id });
    } catch (err) {
      this.clients.delete(id);
      for (const client of entry.clients) client.closed(err instanceof Error ? err.message : String(err));
    }
  }

  // ── Forwarded connections ──────────────────────────────────────────────

  /** Joins a connection on this machine, paused until now, with a port in the workspace. */
  async tunnel(socket: Socket, port: number): Promise<void> {
    // The link may just be on its way back.
    await this.waitUp(10_000);
    const peer = this.peer!;
    const { confirms } = this.hello!;
    const channel = this.nextChannel++;
    const tunnel = new Tunnel(peer, channel, confirms, this.share, () => this.tunnels.delete(channel));
    this.tunnels.set(channel, tunnel);
    const opened = peer.call("tcp.open", { channel, port, confirms }, 15_000);
    try {
      // What the client says goes right behind the question, which saves a trip to the host and back.
      if (confirms) tunnel.use(socket);
      await opened;
      if (!confirms) tunnel.use(socket);
    } catch (err) {
      tunnel.close();
      throw err;
    }
  }

  /** The other way round: a program in the workspace connects to something here. */
  private device(peer: Peer, p: { channel?: unknown; port?: unknown }): void {
    const channel = Number(p?.channel);
    if (!(channel >= FROM_THERE && channel <= 0xffffffff) || this.tunnels.has(channel)) throw new Error("bad channel");
    const tunnel = new Tunnel(peer, channel, true, this.share, () => this.tunnels.delete(channel));
    this.tunnels.set(channel, tunnel);
    try {
      tunnel.use(this.events.device(Number(p.port)));
    } catch (err) {
      tunnel.close();
      throw err;
    }
  }

  // ── The connection itself ──────────────────────────────────────────────

  private async run(): Promise<void> {
    if (this.stopped) return;
    let errors = "";
    const argv = this.engine.execArgv(this.container, ["/opt/mindhead/bin/mindhead", "connect"], { session: this.session });
    const proc = Bun.spawn(argv, { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    this.proc = proc;
    const earlyTests: TestRun[] = [];
    const peer = new Peer(
      (data) => {
        // It may have ended just now, with somebody still in the middle of something.
        try {
          proc.stdin.write(data);
          void Promise.resolve(proc.stdin.flush()).catch(() => {});
        } catch { proc.kill(); }
      },
      {
        onRequest: (method, params) => {
          if (method === "device.open") return this.device(peer, params);
          if (method === "ssh.sign" && this.events.sign) return this.events.sign(params);
          if (!method.startsWith("agent.")) throw new Error(`unknown request ${method}`);
          return this.events.request(method.slice("agent.".length), params);
        },
        onEvent: (event, data) => {
          // A completion can share the stdio chunk containing the hello response.
          if (event === "tests" && this.peer !== peer) {
            const run = testRunFrom(data);
            if (run) {
              earlyTests.push(run);
              if (earlyTests.length > TEST_HISTORY) earlyTests.shift();
            }
          } else this.event(event, data);
        },
        onBinary: (frame) => this.binary(frame),
      },
    );
    void (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of proc.stderr) errors = (errors + decoder.decode(chunk, { stream: true })).slice(-2000);
    })().catch(() => {});

    const greeting = peer
      .call<Hello>("hello", {}, 30_000)
      .then((raw) => {
        if (raw.protocol !== PROTOCOL_VERSION) throw new Error("this workspace was made by a different version of Mindhead; restart it to update it");
        const hello: Hello = {
          protocol: raw.protocol,
          name: typeof raw.name === "string" ? raw.name.slice(0, 100) : undefined,
          started: Number(raw.started) || 0,
          ready: raw.ready === true,
          agent: untrusted.agentStatus(raw.agent),
          terminals: untrusted.terminals(raw.terminals),
          ports: untrusted.ports(raw.ports),
          changes: untrusted.changes(raw.changes),
          vitals: untrusted.vitals(raw.vitals),
          testRuns: untrusted.testRuns(raw.testRuns),
          kernel: untrusted.kernel(raw.kernel),
          confirms: raw.confirms === true,
          devices: raw.devices === true,
          sshKeys: raw.sshKeys === true,
          limits: raw.limits,
          toldTask: typeof raw.toldTask === "string" ? raw.toldTask.slice(0, 100) : undefined,
        };
        this.hello = hello;
        this.peer = peer;
        this.attempts = 0;
        this.ready.resolve();
        this.events.up(hello);
        for (const run of earlyTests.splice(0)) this.events.tests?.(run);
        for (const id of this.clients.keys()) void this.subscribe(id);
      })
      .catch((err) => {
        errors ||= err instanceof Error ? err.message : String(err);
        proc.kill();
      });
    // ssh notices a dead connection by itself; this is for an engine that hangs.
    const heartbeat = setInterval(() => {
      if (this.peer === peer) peer.call("ping", {}, 20_000).catch(() => proc.kill());
    }, 30_000);

    try {
      for await (const chunk of proc.stdout) peer.feed(chunk);
    } catch (err) {
      errors ||= err instanceof Error ? err.message : String(err);
      proc.kill();
    }
    clearInterval(heartbeat);
    peer.close();
    await greeting;
    await proc.exited;
    const wasUp = this.peer === peer;
    if (wasUp) {
      this.peer = undefined;
      this.ready = Promise.withResolvers();
      this.ready.promise.catch(() => {});
    }
    this.proc = undefined;
    for (const tunnel of [...this.tunnels.values()]) tunnel.close();
    if (this.stopped) {
      for (const { clients } of this.clients.values()) for (const client of clients) client.closed("the workspace was stopped");
      return;
    }
    this.problem = errors.trim().split("\n").at(-1) || "the connection ended";
    this.events.down(this.problem);
    const pause = Math.min(30_000, 500 * 2 ** this.attempts++);
    this.retryTimer = setTimeout(() => void this.run(), pause);
  }

  private event(event: string, data: any): void {
    switch (event) {
      case "agent": return this.events.agent(untrusted.agentStatus(data));
      case "terminals": return this.events.terminals(untrusted.terminals(data));
      case "ports": return this.events.ports(untrusted.ports(data));
      case "changes": {
        const summary = untrusted.changes(data);
        return summary && this.events.changes(summary);
      }
      case "vitals": {
        const vitals = untrusted.vitals(data);
        return vitals && this.events.vitals?.(vitals);
      }
      case "tests": {
        const run = testRunFrom(data);
        if (run) this.events.tests?.(run);
        return;
      }
      case "limits": return this.events.limits?.(data);
      case "told": return this.events.told?.(String(data?.task));
      case "turn": return this.events.turn?.(untrusted.plain(data?.text, 4000));
      case "terminal.screen": {
        // Output that comes after this frame belongs on top of this screen.
        const entry = this.clients.get(String(data?.id));
        if (!entry) return;
        entry.n = Number(data.n);
        for (const client of entry.clients) client.reset(String(data.snapshot), Number(data.cols), Number(data.rows));
        return;
      }
      case "terminal.lagged": return void this.subscribe(String(data?.id));
    }
  }

  private binary(frame: Frame): void {
    if (frame.kind === Kind.TermOut) {
      for (const entry of this.clients.values()) {
        if (entry.n !== frame.channel) continue;
        for (const client of entry.clients) client.data(frame.payload);
      }
    } else this.tunnels.get(frame.channel)?.frame(frame);
  }
}
