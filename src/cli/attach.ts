/** A workspace's terminal in this one. */

import type { ServerInfo } from "../server/server.ts";

const LEAVE = 0x1c; // Ctrl-\

/** Until the person leaves, or `over` comes true. */
export function attach(server: ServerInfo, workspace: string, terminal: string, over?: Promise<unknown>): Promise<void> {
  const url = `${server.url.replace(/^http/, "ws")}/ws/terminal?workspace=${workspace}&terminal=${terminal}`;
  const socket = new WebSocket(url, ["mindhead", server.token]);
  socket.binaryType = "arraybuffer";
  const { stdin, stdout } = process;
  const size = () => socket.readyState === 1 && socket.send(JSON.stringify({ cols: stdout.columns, rows: stdout.rows }));

  return new Promise((done, fail) => {
    const restore = () => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      // Whatever the program turned on: alternate screen, mouse, bracketed paste, hidden cursor.
      stdout.write("\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?25h\x1b[0m\n");
    };
    socket.onopen = () => {
      if (stdin.isTTY) stdin.setRawMode(true);
      stdin.resume();
      size();
      stdout.on("resize", size);
    };
    stdin.on("data", (data: Buffer) => {
      if (data.includes(LEAVE)) return socket.close(1000);
      if (socket.readyState === 1) socket.send(new Uint8Array(data));
    });
    socket.onmessage = ({ data }) => {
      if (typeof data === "string") stdout.write(`\x1b[2J\x1b[H${JSON.parse(data).snapshot}`);
      else stdout.write(new Uint8Array(data));
    };
    void over?.then(() => socket.close(1000));
    socket.onclose = ({ code, reason }) => {
      restore();
      if (code === 1000) done();
      else fail(new Error(reason || "the connection ended"));
    };
  });
}
