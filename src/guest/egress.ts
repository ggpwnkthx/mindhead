/**
 * The egress gate: the only way out for a workspace whose network isn't open.
 *
 * It runs in a container of its own that is on two networks: the
 * workspace's internal one, which has no route anywhere, and an ordinary
 * one. The workspace gets it as its HTTP(S) proxy. A program that ignores
 * the proxy settings doesn't get around it, it gets nowhere.
 *
 * "public"    any host, but only public addresses: not the host's network,
 *             not other containers, not a cloud's metadata service. The usual
 *             ports, and what is listed with a port of its own.
 * "allowlist" the listed names, and still only public addresses.
 *
 * TLS is passed through as it is, never opened.
 */

import { connect, createServer, isIP, type Socket } from "node:net";
import { lookup } from "node:dns/promises";
import type { EgressPolicy } from "../shared/types.ts";

export const GATE_PORT = 3128;
const HEAD_LIMIT = 32 * 1024;

/** Why a name was turned away, when the list is the reason. */
export const NOT_LISTED = "not on the list";

export function allowed(policy: EgressPolicy, host: string, port: number): boolean {
  const name = host.toLowerCase().replace(/\.$/, "");
  if (policy.mode === "public" && (port === 80 || port === 443 || port === 22 || port >= 1024)) return true;
  return policy.allow.some((rule) => {
    const [, pattern, own] = /^(.*?)(?::(\d+))?$/.exec(rule.trim().toLowerCase())!;
    if (!pattern || (own ? Number(own) !== port : port !== 80 && port !== 443)) return false;
    return pattern.startsWith("*.") ? name.endsWith(pattern.slice(1)) && name.length > pattern.length - 1 : name === pattern;
  });
}

/** Is this an address on the open internet? */
export function isPublic(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split(".").map(Number) as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b < 128) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b < 32) return false;
    if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (isIP(address) === 6) {
    const lower = address.toLowerCase();
    // IPv4 in IPv6's clothes counts as what it is.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isPublic(mapped[1]!);
    // Only global unicast, without the ranges that wrap an IPv4 address.
    return /^[23]/.test(lower) && !lower.startsWith("2002:") && !lower.startsWith("2001:0:") && !lower.startsWith("2001::") && !lower.startsWith("2001:db8");
  }
  return false;
}

export interface GateOptions {
  policy: EgressPolicy;
  bind: string;
  port?: number;
  log?: (entry: Record<string, unknown>) => void;
  resolve?: (host: string) => Promise<string[]>;
  /** For tests. */
  acceptAddress?: (address: string) => boolean;
}

export function startGate(options: GateOptions) {
  const log = options.log ?? ((entry) => console.log(JSON.stringify({ at: new Date().toISOString(), ...entry })));
  const resolve = options.resolve ?? (async (host) => (await lookup(host, { all: true })).map((a) => a.address));
  const accept = options.acceptAddress ?? isPublic;

  const server = createServer((client) => {
    let head = Buffer.alloc(0);
    client.on("error", () => client.destroy());
    client.setTimeout(30_000, () => client.destroy());
    const onData = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf("\r\n\r\n");
      if (end < 0) {
        if (head.length > HEAD_LIMIT) refuse(client, 431, "the request's headers are too large");
        return;
      }
      client.off("data", onData);
      client.pause();
      client.setTimeout(0);
      void handle(client, head.subarray(0, end).toString("latin1"), head.subarray(end + 4)).catch((err) => refuse(client, 502, String(err?.message ?? err)));
    };
    client.on("data", onData);
  });

  async function handle(client: Socket, headText: string, rest: Buffer): Promise<void> {
    const lines = headText.split("\r\n");
    const [method = "", target = "", version = "HTTP/1.1"] = lines[0]!.split(" ");
    const tunnel = method === "CONNECT";
    let url: URL;
    try {
      url = new URL(tunnel ? `http://${target}` : target);
    } catch {
      return refuse(client, 400, "this is a proxy; ask it for a full address");
    }
    if (!tunnel && url.protocol !== "http:") return refuse(client, 400, "only http:// can be fetched without CONNECT");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // URL drops the default port, and for CONNECT the default would be wrong anyway.
    const port = Number(tunnel ? /:(\d+)$/.exec(target)?.[1] : url.port || 80);
    if (!port) return refuse(client, 400, "CONNECT needs a port");

    if (!allowed(options.policy, host, port)) {
      log({ event: "blocked", host, port, why: NOT_LISTED });
      return refuse(client, 403, `Mindhead: this workspace may not reach ${host}:${port}`);
    }
    // The name is looked up once and the address that was checked is the
    // address that is used, so the answer can't change in between.
    const addresses = isIP(host) ? [host] : await resolve(host);
    const address = addresses.find(accept);
    if (!address) {
      log({ event: "blocked", host, port, why: `not a public address (${addresses.join(", ")})` });
      return refuse(client, 403, `Mindhead: ${host} is not a public address`);
    }

    const upstream = connect({ host: address, port });
    upstream.setTimeout(20_000, () => upstream.destroy(new Error("timed out")));
    upstream.once("error", (err) => refuse(client, 502, `${host}: ${err.message}`));
    upstream.once("connect", () => {
      upstream.setTimeout(0);
      upstream.removeAllListeners("error");
      upstream.on("error", () => client.destroy());
      if (tunnel) client.write("HTTP/1.1 200 Connection established\r\n\r\n");
      else {
        // One request per connection: a second one could name another host.
        const headers = lines.slice(1).filter((l) => !/^(proxy-[a-z-]+|connection|keep-alive|host):/i.test(l));
        upstream.write(`${method} ${url.pathname}${url.search} ${version}\r\nHost: ${url.host}\r\n${headers.length ? `${headers.join("\r\n")}\r\n` : ""}Connection: close\r\n\r\n`);
      }
      if (rest.length) upstream.write(rest);
      client.pipe(upstream);
      upstream.pipe(client);
      client.on("close", () => upstream.destroy());
      upstream.on("close", () => client.end());
    });
  }

  function refuse(client: Socket, code: number, message: string): void {
    if (client.destroyed) return;
    client.end(`HTTP/1.1 ${code} ${code === 403 ? "Forbidden" : "Error"}\r\nContent-Type: text/plain\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(message) + 1}\r\n\r\n${message}\n`);
  }

  server.listen(options.port ?? GATE_PORT, options.bind);
  return server;
}
