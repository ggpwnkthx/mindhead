/**
 * One TCP connection on the link, as either end of it sees it.
 *
 * Both ends have a socket: on the controller's machine the program that
 * connected, in the workspace the server it wanted. What one socket reads,
 * the other writes. Each direction ends by itself, as in TCP: a client may be
 * done sending and still wait for its answer.
 *
 * All connections and terminals of a workspace share one link. So all of them
 * together only send so much ahead of what the other end has got rid of.
 * Otherwise a download that nobody reads would pile up in memory, and typing
 * would wait behind it.
 */

import type { Socket } from "node:net";
import type { Duplex } from "node:stream";
import { Kind, type Frame, type Peer } from "./protocol.ts";

/** Sent on one link, but not confirmed yet. Enough for 20 MB/s at 50 ms to a host. */
export const WINDOW = 1024 * 1024;
/** What each connection may have of that, however many there are. */
const LEAST = 32 * 1024;
/** Confirmed at a time. Little enough that the other end never waits for it. */
const STEP = LEAST / 2;
/** Of one connection at a time, so that others get their turn. */
const FRAME = 64 * 1024;

/** One end of a link shares its window between the connections that send much right now. */
export class Share {
  private readonly busy = new Set<Tunnel>();

  each(): number {
    return Math.max(LEAST, Math.floor(WINDOW / Math.max(1, this.busy.size)));
  }

  note(tunnel: Tunnel, onItsWay: number): void {
    if (onItsWay > STEP) this.busy.add(tunnel);
    else this.busy.delete(tunnel);
  }
}

const NOTHING = new Uint8Array();
/** An end with a byte in it: not finished, but broken off. */
const BROKEN = new Uint8Array([1]);

/** A socket, or something in this process that acts like one. */
type End = Duplex & Partial<Pick<Socket, "setNoDelay" | "resetAndDestroy">>;

export class Tunnel {
  private socket?: End;
  /** What came before the socket was there. */
  private early: Uint8Array[] = [];
  /** Read from the socket, but there is no room for it on the link yet. */
  private rest: Uint8Array[] = [];
  private onItsWay = 0;
  private waiting = 0;
  private unconfirmed = 0;
  private endedHere = false;
  /** The other end knows. */
  private said = false;
  private endedThere = false;
  private over = false;

  constructor(
    private readonly peer: Pick<Peer, "binary">,
    private readonly channel: number,
    /** Whether the other end confirms what it gets. One from before 0.6 doesn't, and can't end one direction only. */
    private readonly confirms: boolean,
    private readonly share: Share,
    private readonly done: () => void,
  ) {}

  /** From here on the socket belongs to the tunnel. It has to allow half-open connections. */
  use(socket: End): void {
    if (this.over || socket.destroyed) {
      socket.destroy();
      return this.finish(true);
    }
    this.socket = socket;
    socket.setNoDelay?.(true);
    socket.on("data", (data: Uint8Array) => {
      this.rest.push(data);
      this.send();
    });
    socket.on("end", () => {
      this.endedHere = true;
      this.send();
      if (!this.confirms) socket.end();
    });
    socket.on("error", () => socket.destroy());
    // The socket may be done before the link has taken all that came from it.
    socket.on("close", () => { if (!this.endedHere || !this.endedThere) this.finish(true); else if (this.said) this.finish(false); });
    for (const chunk of this.early.splice(0)) this.pass(chunk);
    if (this.endedThere) socket.end();
    socket.resume();
  }

  frame({ kind, payload }: Frame): void {
    if (this.over) return;
    switch (kind) {
      case Kind.Tcp:
        if (this.endedThere) return;
        this.waiting += payload.length;
        // It doesn't keep to the window, so it isn't Mindhead on the other side.
        if (this.confirms && this.waiting > 4 * WINDOW) return this.close();
        if (this.socket) this.pass(payload);
        else this.early.push(payload);
        return;
      case Kind.TcpGot:
        if (payload.length < 4) return;
        this.sent(-Math.min(this.onItsWay, new DataView(payload.buffer, payload.byteOffset).getUint32(0)));
        if (this.onItsWay <= this.share.each() / 2) this.send();
        return;
      case Kind.TcpEnd:
        if (payload.length) return this.finish(false);
        this.endedThere = true;
        this.socket?.end();
    }
  }

  /** Breaks it off, for both sides. */
  close(): void {
    this.finish(true);
  }

  /** As much as there is room for. Until the rest is gone, too, nothing more is read. */
  private send(): void {
    while (this.rest.length) {
      const room = this.confirms ? this.share.each() - this.onItsWay : Infinity;
      if (room <= 0) return void this.socket!.pause();
      const [next] = this.rest as [Uint8Array];
      const part = next.subarray(0, Math.min(room, FRAME));
      if (part.length < next.length) this.rest[0] = next.subarray(part.length);
      else this.rest.shift();
      this.peer.binary(Kind.Tcp, this.channel, part);
      if (this.confirms) this.sent(part.length);
    }
    if (!this.endedHere) this.socket?.resume();
    else if (!this.said) {
      this.said = true;
      this.peer.binary(Kind.TcpEnd, this.channel, NOTHING);
      if (this.endedThere && this.socket!.destroyed) this.finish(false);
    }
  }

  private sent(bytes: number): void {
    this.onItsWay += bytes;
    this.share.note(this, this.onItsWay);
  }

  private pass(chunk: Uint8Array): void {
    this.socket!.write(chunk, () => {
      this.waiting -= chunk.length;
      this.unconfirmed += chunk.length;
      if (!this.confirms || this.over || this.unconfirmed < STEP) return;
      const got = new Uint8Array(4);
      new DataView(got.buffer).setUint32(0, this.unconfirmed);
      this.unconfirmed = 0;
      this.peer.binary(Kind.TcpGot, this.channel, got);
    });
  }

  private finish(tell: boolean): void {
    if (this.over) return;
    this.over = true;
    this.early = this.rest = [];
    this.share.note(this, 0);
    if (tell) this.peer.binary(Kind.TcpEnd, this.channel, BROKEN);
    this.done();
    const socket = this.socket;
    if (!socket || socket.destroyed) return;
    // A reset, so that half a download doesn't look like a whole one.
    if (this.confirms && typeof socket.resetAndDestroy === "function") socket.resetAndDestroy();
    else socket.destroy();
  }
}
