import { afterAll, expect, test } from "bun:test";
import { connect, createServer, type AddressInfo, type Server } from "node:net";
import { allowed, isPublic, startGate } from "../../src/guest/egress.ts";

test("only addresses on the open internet are public", () => {
  for (const a of ["1.1.1.1", "8.8.8.8", "172.15.0.1", "172.32.0.1", "100.63.0.1", "192.167.1.1", "2606:4700::1111"]) expect([a, isPublic(a)]).toEqual([a, true]);
  for (const a of ["0.0.0.0", "10.1.2.3", "127.0.0.1", "127.8.8.8", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "100.64.0.1", "100.127.0.1", "198.18.0.1", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "2002:7f00:1::", "64:ff9b::a9fe:a9fe", "2001:db8::1", "not-an-ip"]) expect([a, isPublic(a)]).toEqual([a, false]);
});

test("the list means what it says", () => {
  const policy = { mode: "allowlist" as const, allow: ["api.test", "*.wild.test", "db.test:5432"] };
  const cases: [string, number, boolean][] = [
    ["api.test", 443, true], ["API.TEST.", 443, true], ["api.test", 22, false], ["x.api.test", 443, false], ["evilapi.test", 443, false],
    ["a.wild.test", 443, true], ["a.b.wild.test", 80, true], ["wild.test", 443, false], ["evilwild.test", 443, false],
    ["db.test", 5432, true], ["db.test", 443, false],
  ];
  for (const [host, port, ok] of cases) expect([host, port, allowed(policy, host, port)]).toEqual([host, port, ok]);
  expect(allowed({ mode: "allowlist", allow: [] }, "x.test", 443)).toBe(false);
});

const open: Server[] = [];
afterAll(() => open.forEach((s) => s.close()));
const listening = (s: Server) => new Promise<number>((r) => { open.push(s); if (s.listening) r((s.address() as AddressInfo).port); else s.once("listening", () => r((s.address() as AddressInfo).port)); });

function talk(port: number, text: string): Promise<string> {
  return new Promise((done, fail) => {
    const socket = connect(port, "127.0.0.1", () => socket.write(text));
    let got = "";
    socket.on("data", (d) => (got += d));
    socket.on("close", () => done(got));
    socket.on("error", fail);
  });
}

test("the gate tunnels, forwards and refuses", async () => {
  const seen: string[] = [];
  const upstream = createServer((s) => s.once("data", (d) => { seen.push(String(d)); s.end("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nhello"); })).listen(0, "127.0.0.1");
  const up = await listening(upstream);
  const blocked: any[] = [];
  const looked: string[] = [];
  const resolve = async (h: string) => { looked.push(h); return h === "inside.test" ? ["10.0.0.8"] : ["127.0.0.1"]; };
  const gate = startGate({ policy: { mode: "allowlist", allow: [`ok.test:${up}`, "inside.test"] }, bind: "127.0.0.1", port: 0, log: (e) => blocked.push(e), resolve, acceptAddress: (a) => a === "127.0.0.1" });
  const port = await listening(gate);

  expect(await talk(port, `CONNECT ok.test:${up} HTTP/1.1\r\nHost: ok.test\r\n\r\nPING\r\n\r\n`)).toBe("HTTP/1.1 200 Connection established\r\n\r\nHTTP/1.1 200 OK\r\nConnection: close\r\n\r\nhello");
  expect(seen.pop()).toBe("PING\r\n\r\n");

  expect(await talk(port, `GET http://ok.test:${up}/a?b=1 HTTP/1.1\r\nHost: other.test\r\nProxy-Authorization: x\r\nX-Mine: 1\r\n\r\n`)).toContain("hello");
  const forwarded = seen.pop()!;
  // The Host header has to be the host that was checked.
  expect(forwarded).toStartWith(`GET /a?b=1 HTTP/1.1\r\nHost: ok.test:${up}\r\n`);
  expect(forwarded).toContain("X-Mine: 1");
  expect(forwarded).not.toMatch(/Proxy-|other\.test/);

  looked.length = 0;
  expect(await talk(port, "CONNECT nope.test:443 HTTP/1.1\r\n\r\n")).toStartWith("HTTP/1.1 403");
  // Not even a lookup, which would already carry something out.
  expect(looked).toEqual([]);
  expect(await talk(port, "CONNECT inside.test:443 HTTP/1.1\r\n\r\n")).toContain("not a public address");
  expect(blocked.map((b) => b.host)).toEqual(["nope.test", "inside.test"]);
  expect(await talk(port, "GET / HTTP/1.1\r\n\r\n")).toStartWith("HTTP/1.1 400");
});
