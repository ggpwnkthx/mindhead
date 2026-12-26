/**
 * The HTTP server.
 *
 * Whoever can call it can start containers and read your secrets' effects,
 * so every request carries a token. It travels in a header, never in a
 * cookie: a cookie would also go to the ports that workspaces have
 * forwarded to this machine, since browsers don't tell ports apart there.
 */

import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import type { ServerWebSocket } from "bun";
import { Controller, type Announcement } from "../core/controller.ts";
import type { Link, TerminalClient } from "../core/link.ts";
import { paths } from "../core/paths.ts";
import { VERSION } from "../version.ts";
import { createApi } from "./api.ts";
import { type Asset, webAssets } from "./web.ts";

export const DEFAULT_PORT = 4310;

export interface ServerInfo {
  url: string;
  token: string;
  pid: number;
  version: string;
}

/** What the server needs of the controller, and what demo mode stands in for it. */
export type Backend = Pick<Controller, "state" | "on" | "start" | "stop"> & { link(workspaceId: string): Pick<Link, "call" | "input" | "attach" | "detach"> };

/** Everything demo mode brings instead of a controller, see src/demo. */
export interface Demo {
  app: Backend;
  api: object;
  /** Changes the window's files before they are served. */
  assets(files: Record<string, Asset>): Record<string, Asset>;
  stop(): void;
}

type Socket =
  | { kind: "events"; off?: () => void }
  | { kind: "terminal"; workspace: string; terminal: string; client?: TerminalClient };

// Previews are framed from localhost: the ports as they are, and the ones with our script in the pages (core/preview.ts).
const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-src http://localhost:*; manifest-src 'self'; object-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

/** Stays the same between runs, so that an open tab survives a restart. */
function token(): string {
  const file = `${paths.config()}/token`;
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  const made = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  writeFileSync(file, made, { mode: 0o600 });
  chmodSync(file, 0o600);
  return made;
}

export async function serve(opts: { port?: number; hostname?: string; dev?: boolean; demo?: Demo } = {}) {
  const { demo } = opts;
  // In demo mode there is no controller, and nothing of the real configuration is read or written.
  const controller = demo ? undefined : new Controller();
  const app: Backend = demo?.app ?? controller!;
  const api = (demo?.api ?? createApi(controller!)) as Record<string, (p: unknown) => unknown>;
  const secret = demo ? "demo" : token();
  const expected = Buffer.from(secret);
  const valid = (given: string | null | undefined) => {
    // There is nothing to protect in made-up state.
    if (demo) return true;
    const got = Buffer.from(given ?? "");
    return got.length === expected.length && timingSafeEqual(got, expected);
  };
  // Without a token, it is for this machine alone.
  const hostname = demo ? "127.0.0.1" : (opts.hostname ?? "127.0.0.1");

  // A link that signs a browser in carries a code that works once, not the
  // token: command lines can be read by everybody on the machine, and links
  // end up in histories.
  const codes = new Map<string, number>();
  const makeCode = () => {
    const now = Date.now();
    for (const [code, expires] of codes) if (expires < now) codes.delete(code);
    const code = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64url");
    codes.set(code, now + 10 * 60_000);
    return { code };
  };

  const server = Bun.serve<Socket>({
    port: opts.port ?? DEFAULT_PORT,
    hostname,
    idleTimeout: 255,
    maxRequestBodySize: 64 * 1024 * 1024,
    async fetch(req, server) {
      const url = new URL(req.url);
      if (url.pathname === "/health") return new Response("mindhead");

      if (url.pathname === "/login" && req.method === "POST") {
        const { code } = (await req.json().catch(() => ({}))) as { code?: unknown };
        const expires = typeof code === "string" ? codes.get(code) : undefined;
        codes.delete(String(code));
        return expires && expires > Date.now() ? Response.json({ token: secret }) : Response.json({ error: "That link was used already, or is too old." }, { status: 401 });
      }

      if (url.pathname.startsWith("/ws/")) {
        // Browsers can't set headers on a WebSocket, but they can name protocols.
        const [name, given] = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
        if (name !== "mindhead" || !valid(given)) return new Response("not allowed", { status: 401 });
        controller?.previews.shownIn(req.headers.get("origin"));
        const data: Socket =
          url.pathname === "/ws/events"
            ? { kind: "events" }
            : { kind: "terminal", workspace: url.searchParams.get("workspace") ?? "", terminal: url.searchParams.get("terminal") ?? "" };
        return server.upgrade(req, { data, headers: { "Sec-WebSocket-Protocol": "mindhead" } }) ? undefined : new Response("expected a WebSocket", { status: 400 });
      }

      if (url.pathname.startsWith("/api/")) {
        if (!valid(req.headers.get("authorization")?.replace(/^Bearer /, ""))) return Response.json({ error: "not allowed" }, { status: 401 });
        if (req.method !== "POST") return Response.json({ error: "use POST" }, { status: 405 });
        controller?.previews.shownIn(req.headers.get("origin"));
        if (url.pathname === "/api/login.code") return Response.json({ result: makeCode() });
        const method = url.pathname.slice(5);
        if (!Object.hasOwn(api, method)) return Response.json({ error: `there is no method ${method}` }, { status: 404 });
        // Building images and moving repositories can take longer than any fixed limit.
        server.timeout(req, 0);
        try {
          const params = req.headers.get("content-length") === "0" ? {} : await req.json();
          const result = await api[method]!(params ?? {});
          return Response.json({ result: result ?? null });
        } catch (err) {
          return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
        }
      }

      const built = await webAssets(opts.dev ?? false);
      const assets = demo ? demo.assets(built) : built;
      const asset = assets[url.pathname === "/" ? "/index.html" : url.pathname];
      if (!asset) return new Response("not found", { status: 404 });
      const cache = /-[a-z0-9]{8}\.\w+$/.test(url.pathname) ? "public, max-age=31536000, immutable" : "no-cache";
      return new Response(asset.body, { headers: { "Content-Type": asset.type, "Cache-Control": cache, ...HEADERS } });
    },
    websocket: {
      maxPayloadLength: 4 * 1024 * 1024,
      backpressureLimit: 32 * 1024 * 1024,
      open(socket) {
        if (socket.data.kind === "events") openEvents(socket);
        else openTerminal(socket);
      },
      message(socket, message) {
        if (socket.data.kind !== "terminal") return;
        const { workspace, terminal } = socket.data;
        try {
          const link = app.link(workspace);
          if (typeof message === "string") {
            const { cols, rows } = JSON.parse(message);
            if (cols && rows) link.call("term.resize", { id: terminal, cols, rows }).catch(() => {});
          } else link.input(terminal, message);
        } catch { /* it went away; the client hears of that by itself */ }
      },
      close(socket) {
        if (socket.data.kind === "events") socket.data.off?.();
        else if (socket.data.client) {
          try { app.link(socket.data.workspace).detach(socket.data.terminal, socket.data.client); } catch { /* stopped */ }
        }
      },
    },
  });

  function openEvents(socket: ServerWebSocket<Socket>) {
    if (socket.data.kind !== "events") return;
    const send = () => socket.send(JSON.stringify({ type: "state", state: app.state() }));
    const offState = app.on("state", send);
    const offAnnounce = app.on("announce", (a: Announcement) => socket.send(JSON.stringify({ type: "announce", ...a })));
    socket.data.off = () => { offState(); offAnnounce(); };
    send();
  }

  function openTerminal(socket: ServerWebSocket<Socket>) {
    if (socket.data.kind !== "terminal") return;
    const { workspace, terminal } = socket.data;
    const client: TerminalClient = {
      data: (chunk) => void socket.sendBinary(chunk as Uint8Array<ArrayBuffer>),
      reset: (snapshot, cols, rows) => void socket.send(JSON.stringify({ type: "reset", snapshot, cols, rows })),
      closed: (reason) => socket.close(4000, reason.slice(0, 100)),
    };
    socket.data.client = client;
    try {
      void app.link(workspace).attach(terminal, client);
    } catch (err) {
      client.closed(err instanceof Error ? err.message : String(err));
    }
  }

  const url = `http://${hostname === "0.0.0.0" || hostname === "::" ? "127.0.0.1" : hostname}:${server.port}`;
  const info: ServerInfo = { url, token: secret, pid: process.pid, version: VERSION };
  // The command line looks here for a server to talk to. A demo isn't one.
  if (!demo) {
    writeFileSync(paths.serverFile(), JSON.stringify(info), { mode: 0o600 });
    chmodSync(paths.serverFile(), 0o600);
  }
  // A window that is open since before a restart shows its previews again before it calls.
  for (const name of [hostname, "127.0.0.1", "localhost", "[::1]"]) controller?.previews.shownIn(`http://${name}:${server.port}`);
  app.start();

  return {
    app,
    info,
    link: () => (demo ? url : `${url}/#code=${makeCode().code}`),
    stop() {
      server.stop(true);
      app.stop();
      if (demo) demo.stop();
      else rmSync(paths.serverFile(), { force: true });
    },
  };
}
