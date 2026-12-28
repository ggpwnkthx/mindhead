/** `mindhead ssh-proxy <host> <port>`: ssh's ProxyCommand where the gate is the only way out. The connection becomes this program's input and output. */

import { connect } from "node:net";

export function runSshProxy([host, port]: string[], proxy = process.env.HTTPS_PROXY || process.env.https_proxy): void {
  const fail = (why: string): never => {
    console.error(`mindhead ssh-proxy: ${why}`);
    process.exit(1);
  };
  if (!host || !/^\d+$/.test(port ?? "")) fail("name a host and a port");
  const at = proxy ? new URL(proxy) : undefined;
  const socket = connect(at ? { host: at.hostname, port: Number(at.port) || 80 } : { host: host!, port: Number(port) });
  const through = () => {
    // The gate ends a connection whose one side has ended, and an answer may still be on its way: so like nc, not at once.
    process.stdin.pipe(socket, { end: false });
    process.stdin.on("end", () => setTimeout(() => socket.end(), 2000).unref());
    socket.pipe(process.stdout, { end: false });
    // Only once the last of it is written out: ssh would miss the end otherwise.
    socket.on("close", () => process.stdout.end(() => process.exit(0)));
  };
  socket.on("error", (err) => fail(err.message));
  socket.once("connect", () => {
    if (!at) return through();
    const target = `${host!.includes(":") ? `[${host}]` : host}:${port}`;
    socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`);
    let head = Buffer.alloc(0);
    const ended = () => fail(head.toString("latin1").split("\r\n\r\n")[1]?.trim() || "the proxy closed the connection");
    socket.once("end", ended);
    const onData = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf("\r\n\r\n");
      // A refusal comes with its reason, and then the connection ends.
      if (end < 0 || !/^HTTP\/1\.\d 200 /.test(head.toString("latin1"))) return;
      socket.off("data", onData);
      socket.off("end", ended);
      if (head.length > end + 4) process.stdout.write(head.subarray(end + 4));
      through();
    };
    socket.on("data", onData);
  });
}
