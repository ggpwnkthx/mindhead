/**
 * The link between the controller and the supervisor inside a workspace.
 *
 * It runs over the stdio of `<engine> exec -i`, so it needs no listening
 * port, no published port and no agent on the host: anything that can run
 * the container CLI (locally or through SSH) can carry it.
 *
 * Frame:  u32 length | u8 kind | u32 channel | payload
 * The length counts everything after itself. JSON frames use channel 0.
 */

export const enum Kind {
  Json = 0,
  /** Terminal output, guest to controller. Channel is the terminal's number. */
  TermOut = 1,
  /** Terminal input, controller to guest. */
  TermIn = 2,
  /** Bytes of a forwarded TCP connection, both ways. */
  Tcp = 3,
  /** One side of a forwarded TCP connection is finished sending. With a byte in it, the connection broke off. */
  TcpEnd = 4,
  /** How many bytes of a forwarded TCP connection the other side has got rid of. */
  TcpGot = 5,
}

/** Connections that begin in the workspace have channels from here on, so that both sides can number their own. */
export const FROM_THERE = 0x80000000;

export const PROTOCOL_VERSION = 1;

/** Guest data is untrusted, so a frame can't make the controller buffer without limit. */
export const MAX_FRAME = 32 * 1024 * 1024;

const HEADER = 9;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface Frame {
  kind: Kind;
  channel: number;
  payload: Uint8Array;
}

export function encodeFrame(kind: Kind, channel: number, payload: Uint8Array): Uint8Array {
  // The other end drops the link on a length it can't trust, so say it here instead of sending it.
  if (5 + payload.length > MAX_FRAME) throw new ProtocolError(`a frame of ${5 + payload.length} bytes is over the ${MAX_FRAME} byte limit; send less in one request`);
  const out = new Uint8Array(HEADER + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, 5 + payload.length);
  view.setUint8(4, kind);
  view.setUint32(5, channel);
  out.set(payload, HEADER);
  return out;
}

/** Turns a byte stream that is cut at arbitrary places back into frames. */
export class FrameDecoder {
  private chunks: Uint8Array[] = [];
  private size = 0;

  *push(chunk: Uint8Array): Generator<Frame> {
    if (chunk.length) {
      this.chunks.push(chunk);
      this.size += chunk.length;
    }
    while (this.size >= 4) {
      const head = this.peek(4);
      const length = new DataView(head.buffer, head.byteOffset, 4).getUint32(0);
      if (length < 5 || length > MAX_FRAME) throw new ProtocolError(`bad frame length ${length}`);
      if (this.size < 4 + length) return;
      const frame = this.take(4 + length);
      const view = new DataView(frame.buffer, frame.byteOffset, frame.length);
      yield { kind: view.getUint8(4), channel: view.getUint32(5), payload: frame.subarray(HEADER) };
    }
  }

  private peek(n: number): Uint8Array {
    const first = this.chunks[0]!;
    if (first.length >= n) return first.subarray(0, n);
    this.compact();
    return this.chunks[0]!.subarray(0, n);
  }

  private take(n: number): Uint8Array {
    if (this.chunks[0]!.length < n) this.compact();
    const first = this.chunks[0]!;
    const out = first.slice(0, n);
    if (first.length === n) this.chunks.shift();
    else this.chunks[0] = first.subarray(n);
    this.size -= n;
    return out;
  }

  private compact(): void {
    const all = new Uint8Array(this.size);
    let at = 0;
    for (const chunk of this.chunks) {
      all.set(chunk, at);
      at += chunk.length;
    }
    this.chunks = [all];
  }
}

export class ProtocolError extends Error {}

/** An error the other side reported on purpose; its message is meant to be read. */
export class RemoteError extends Error {}

/** It was asked, and no answer came: what was to be done there may be done all the same, now or later. */
export class Unanswered extends Error {}

type Message =
  | { t: "req"; id: number; m: string; p: unknown }
  | { t: "res"; id: number; ok: true; r: unknown }
  | { t: "res"; id: number; ok: false; e: string }
  | { t: "evt"; e: string; d: unknown };

export interface PeerHandlers {
  onRequest?(method: string, params: any): unknown | Promise<unknown>;
  onEvent?(event: string, data: any): void;
  onBinary?(frame: Frame): void;
}

/** One end of a link: requests and events both ways, plus raw binary frames. */
export class Peer {
  private nextId = 1;
  private readonly pending = new Map<number, { resolve(v: any): void; reject(e: Error): void; timer?: Timer }>();
  private readonly frames = new FrameDecoder();
  private closed = false;

  constructor(
    private readonly write: (data: Uint8Array) => void,
    private readonly handlers: PeerHandlers,
  ) {}

  /** Throws ProtocolError when the stream is not one of ours; the caller drops the link. */
  feed(chunk: Uint8Array): void {
    for (const frame of this.frames.push(chunk)) {
      if (frame.kind === Kind.Json) this.message(frame.payload);
      else this.handlers.onBinary?.(frame);
    }
  }

  call<T = unknown>(method: string, params: unknown = {}, timeoutMs = 60_000): Promise<T> {
    if (this.closed) return Promise.reject(new Error("the workspace link is closed"));
    const id = this.nextId++;
    const { promise, resolve, reject } = Promise.withResolvers<T>();
    const entry: { resolve(v: any): void; reject(e: Error): void; timer?: Timer } = { resolve, reject };
    if (timeoutMs > 0) {
      entry.timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Unanswered(`${method} timed out after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
    }
    this.pending.set(id, entry);
    try { this.json({ t: "req", id, m: method, p: params }); }
    catch (err) {
      this.pending.delete(id);
      clearTimeout(entry.timer);
      reject(err);
    }
    return promise;
  }

  event(name: string, data: unknown = {}): void {
    if (!this.closed) this.json({ t: "evt", e: name, d: data });
  }

  binary(kind: Kind, channel: number, payload: Uint8Array): void {
    if (!this.closed) this.write(encodeFrame(kind, channel, payload));
  }

  close(reason = "the workspace link closed"): void {
    if (this.closed) return;
    this.closed = true;
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Unanswered(reason));
    }
    this.pending.clear();
  }

  private json(message: Message): void {
    this.write(encodeFrame(Kind.Json, 0, encoder.encode(JSON.stringify(message))));
  }

  private message(payload: Uint8Array): void {
    let msg: Message;
    try {
      msg = JSON.parse(decoder.decode(payload));
    } catch {
      throw new ProtocolError("a JSON frame did not parse");
    }
    if (msg.t === "evt") {
      this.handlers.onEvent?.(String(msg.e), msg.d);
    } else if (msg.t === "res") {
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.ok) entry.resolve(msg.r);
      else entry.reject(new RemoteError(String(msg.e)));
    } else if (msg.t === "req") {
      void this.answer(msg.id, String(msg.m), msg.p);
    }
  }

  private async answer(id: number, method: string, params: unknown): Promise<void> {
    try {
      if (!this.handlers.onRequest) throw new Error(`nothing answers ${method} here`);
      const r = await this.handlers.onRequest(method, params ?? {});
      if (!this.closed) this.json({ t: "res", id, ok: true, r: r ?? null });
    } catch (err) {
      if (!this.closed) this.json({ t: "res", id, ok: false, e: err instanceof Error ? err.message : String(err) });
    }
  }
}
