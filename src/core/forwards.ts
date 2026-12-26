/**
 * Ports of workspaces, on this machine's own localhost.
 *
 * The bytes go through the workspace's link. Nothing is published on the
 * host, so on a remote machine nobody else can reach the port, and nothing
 * has to be opened there.
 *
 * What is open is remembered: a port has the same address again after its
 * workspace or Mindhead was started anew. Only a person opens one. An agent could
 * otherwise wait on a port that something on this machine expects a database
 * of its own on.
 */

import { connect, createServer, type Server, type Socket } from "node:net";
import type { Controller } from "./controller.ts";

/** One that a person opened, or said should open by itself in this project. */
export interface Remembered {
  /** "<workspace>:<port>" */
  id: string;
  workspaceId: string;
  port: number;
  localPort: number;
  /** Closed by a person, so that it doesn't open by itself again. */
  off?: boolean;
}

interface Open {
  workspaceId: string;
  port: number;
  localPort: number;
  servers: Server[];
  sockets: Set<Socket>;
}

const idOf = (workspaceId: string, port: number) => `${workspaceId}:${port}`;

export class Forwards {
  private readonly open = new Map<string, Open>();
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

  all(): { workspaceId: string; port: number; localPort: number }[] {
    return [...this.open.values()].map(({ workspaceId, port, localPort }) => ({ workspaceId, port, localPort }));
  }

  /** Opens a port, and says where. One that is open already stays where it is, unless another number is wanted. */
  to(workspaceId: string, port: number, wanted?: number): Promise<number> {
    for (const n of wanted === undefined ? [port] : [port, wanted]) if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error("that isn't a port; it's a number up to 65535");
    // Not one that isn't running.
    this.app.link(workspaceId);
    return this.inTurn(async () => {
      const id = idOf(workspaceId, port);
      const now = this.open.get(id);
      if (now && (wanted === undefined || wanted === now.localPort)) return now.localPort;
      if (wanted === undefined) return this.remember(await this.listen(workspaceId, port, this.app.store.forwards.get(id)?.localPort));

      // Another workspace has it. It is asked for here now, so that one moves.
      const other = [...this.open.entries()].find(([, f]) => f.localPort === wanted);
      if (other) this.shut(other[0]);
      const claimed = await claim(wanted);
      if (claimed) {
        if (now) this.shut(id);
        this.serve(workspaceId, port, claimed);
      }
      if (other) this.remember(await this.listen(other[1].workspaceId, other[1].port, claimed ? undefined : wanted));
      if (!claimed) throw new Error(wanted < 1024 ? `port ${wanted} is taken on this machine, or only for its administrator` : `port ${wanted} is taken on this machine`);
      return this.remember(id);
    });
  }

  /** A person closes it. */
  close(workspaceId: string, port: number): Promise<void> {
    return this.inTurn(async () => {
      const id = idOf(workspaceId, port);
      this.shut(id);
      const known = this.app.store.forwards.get(id);
      if (known && this.wants(workspaceId, port)) this.app.store.forwards.put({ ...known, off: true });
      else this.app.store.forwards.delete(id);
    });
  }

  /** The workspace, or the room, is gone for good. */
  forget(workspaceId: string): void {
    for (const [id, f] of [...this.open]) if (f.workspaceId === workspaceId) this.shut(id);
    this.app.store.forwards.deleteWhere((f) => f.workspaceId === workspaceId);
  }

  // ── Keeping up with the workspaces ─────────────────────────────────────

  /** Opens what should be open now, and closes what leads nowhere. */
  private async settle(): Promise<void> {
    const { forwards } = this.app.store;
    const all = new Map(this.app.workspaces.all().map((w) => [w.id, w]));
    // While the link is down, connections wait for it.
    const runs = (id: string) => { const w = all.get(id); return !!w && !w.archivedAt && ["running", "unreachable"].includes(w.state); };
    for (const [id, f] of [...this.open]) if (all.has(f.workspaceId) && !runs(f.workspaceId)) this.shut(id);
    for (const f of forwards.all()) {
      if (!f.off && runs(f.workspaceId) && !this.open.has(f.id)) this.remember(await this.listen(f.workspaceId, f.port, f.localPort));
    }
    for (const w of all.values()) {
      if (w.state !== "running") continue;
      for (const { port } of w.ports) {
        const id = idOf(w.id, port);
        if (this.wants(w.id, port) && !this.open.has(id) && !forwards.get(id)?.off) this.remember(await this.listen(w.id, port));
      }
    }
  }

  private wants(workspaceId: string, port: number): boolean {
    const projectId = this.app.store.workspaces.get(workspaceId)?.projectId;
    return !!projectId && !!this.app.store.projects.get(projectId)?.ports?.includes(port);
  }

  // ── One of them ────────────────────────────────────────────────────────

  private async listen(workspaceId: string, port: number, before?: number): Promise<string> {
    // The same number is nicest: links that a dev server prints just work. The
    // next agent's 3000 is 13000, which is easier to tell apart than a random one.
    const numbers = [port, port + 10_000, port + 20_000, port + 30_000, port + 40_000, port + 50_000].filter((n) => n < 65536);
    const mine = new Set([...this.open.values()].map((f) => f.localPort));
    let servers: Server[] | undefined;
    for (const n of [...(before ? [before] : []), ...numbers, 0, 0, 0]) if (!mine.has(n) && (servers = await claim(n))) break;
    if (!servers) throw new Error("no port is free on this machine");
    return this.serve(workspaceId, port, servers);
  }

  private serve(workspaceId: string, port: number, servers: Server[]): string {
    const id = idOf(workspaceId, port);
    const { port: localPort } = servers[0]!.address() as { port: number };
    const sockets = new Set<Socket>();
    for (const server of servers) {
      server.on("connection", (socket) => {
        sockets.add(socket);
        socket.on("close", () => sockets.delete(socket));
        socket.on("error", () => socket.destroy());
        void (async () => this.app.link(workspaceId).tunnel(socket, port))().catch(() => socket.destroy());
      });
    }
    this.open.set(id, { workspaceId, port, localPort, servers, sockets });
    this.app.changed();
    return id;
  }

  /** What's connected goes, too: a browser would hold on to it, and go on talking to this one after the number moved. */
  private shut(id: string): void {
    const f = this.open.get(id);
    if (!f) return;
    this.open.delete(id);
    for (const server of f.servers) server.close();
    for (const socket of f.sockets) socket.destroy();
    this.app.changed();
  }

  private remember(id: string): number {
    const f = this.open.get(id)!;
    const known = this.app.store.forwards.get(id);
    // A room where somebody signs in is no workspace, and doesn't come back.
    if (this.app.store.workspaces.get(f.workspaceId) && (known?.localPort !== f.localPort || known.off)) this.app.store.forwards.put({ id, workspaceId: f.workspaceId, port: f.port, localPort: f.localPort });
    return f.localPort;
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }
}

/**
 * Listens on a port of localhost, in both its forms. A browser that is told
 * "localhost" tries either, so if something else has one of the two, the port
 * isn't free.
 */
export async function claim(port: number): Promise<Server[] | undefined> {
  // On a Mac one can listen in front of a server that listens on every address.
  // Elsewhere nobody is bothered with a connection that says nothing.
  if (port && process.platform === "darwin" && (await Promise.all([answers("127.0.0.1", port), answers("::1", port)])).some(Boolean)) return undefined;
  const v4 = await listenOn("127.0.0.1", port);
  if (typeof v4 === "string") return undefined;
  const v6 = await listenOn("::1", (v4.address() as { port: number }).port);
  if (typeof v6 !== "string") return [v4, v6];
  // Not every machine has the second.
  if (v6 !== "EADDRINUSE" && v6 !== "EACCES") return [v4];
  v4.close();
  return undefined;
}

function listenOn(host: string, port: number): Promise<Server | string> {
  return new Promise((done) => {
    const server = createServer({ pauseOnConnect: true, allowHalfOpen: true });
    server.once("error", (err: NodeJS.ErrnoException) => done(err.code ?? "error"));
    server.listen(port, host, () => {
      server.removeAllListeners("error");
      server.on("error", () => {});
      done(server);
    });
  });
}

function answers(host: string, port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port });
    const end = (yes: boolean) => { socket.destroy(); done(yes); };
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
    socket.setTimeout(1000, () => end(false));
  });
}
