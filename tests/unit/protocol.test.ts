import { expect, test } from "bun:test";
import { encodeFrame, FrameDecoder, Kind, MAX_FRAME, Peer, ProtocolError, RemoteError } from "../../src/shared/protocol.ts";

test("frames survive being cut anywhere", () => {
  const frames = [
    { kind: Kind.TermOut, channel: 7, payload: Uint8Array.of(1, 2, 3) },
    { kind: Kind.Tcp, channel: 70000, payload: Uint8Array.of(9, 8, 7, 6) },
    { kind: Kind.TcpEnd, channel: 1, payload: new Uint8Array() },
  ];
  const stream = Buffer.concat(frames.map(({ kind, channel, payload }) => encodeFrame(kind, channel, payload)));
  for (const size of [1, 7, stream.length]) {
    const decoder = new FrameDecoder();
    const got = [];
    for (let i = 0; i < stream.length; i += size) for (const f of decoder.push(stream.subarray(i, i + size))) got.push(f);
    expect(got).toEqual(frames);
  }
});

test("a length out of bounds ends the stream instead of filling memory", () => {
  const evil = new Uint8Array(4);
  new DataView(evil.buffer).setUint32(0, MAX_FRAME + 1);
  expect(() => [...new FrameDecoder().push(evil)]).toThrow("bad frame length");
});

test("a frame over the limit is refused before it is written", () => {
  expect(encodeFrame(Kind.Tcp, 1, new Uint8Array(MAX_FRAME - 5)).length).toBe(MAX_FRAME + 4);
  expect(() => encodeFrame(Kind.Tcp, 1, new Uint8Array(MAX_FRAME - 4))).toThrow("send less in one request");
});

function pair(answer: (m: string, p: any) => unknown) {
  let a!: Peer;
  const b: Peer = new Peer((d) => a.feed(d), { onRequest: answer });
  a = new Peer((d) => b.feed(d), {});
  return { a, b };
}

test("requests, errors and timeouts", async () => {
  const { a } = pair((m, p) => {
    if (m === "add") return p.x + p.y;
    if (m === "never") return new Promise(() => {});
    throw new Error("no such thing");
  });
  expect(await a.call<number>("add", { x: 2, y: 3 })).toBe(5);
  await expect(a.call("other")).rejects.toThrow(RemoteError);
  await expect(a.call("never", {}, 1)).rejects.toThrow("timed out");
});

test("a request too big for a frame is refused, and nothing is left waiting for an answer", async () => {
  const { a } = pair(() => "fine");
  const open = (a as unknown as { pending: Map<number, unknown> }).pending;
  await expect(a.call("big", { data: "x".repeat(MAX_FRAME) })).rejects.toThrow(ProtocolError);
  expect(open.size).toBe(0);
  expect(await a.call("small")).toBe("fine");
});

test("closing fails what is still open", async () => {
  const { a } = pair(() => new Promise(() => {}));
  const open = a.call("x");
  a.close("gone");
  await expect(open).rejects.toThrow("gone");
  await expect(a.call("y")).rejects.toThrow("closed");
});
