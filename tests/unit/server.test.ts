import { afterAll, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OFFLINE, tempDir } from "../home.ts";

const home = tempDir("mindhead-test-");
mkdirSync(join(home, "config"));
writeFileSync(join(home, "config/config.json"), OFFLINE);

// Without a PATH it finds no container engine, so it leaves the machine's alone.
const server = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), "serve", "--port", "0"], {
  env: { MINDHEAD_HOME: home, PATH: "/nowhere", HOME: "/nowhere" },
  stdout: "pipe",
  stderr: "inherit",
});
afterAll(() => server.kill());

async function link(): Promise<URL> {
  let out = "";
  for await (const chunk of server.stdout) {
    const found = /http:\/\/\S+/.exec((out += new TextDecoder().decode(chunk)));
    if (found) return new URL(found[0]);
  }
  throw new Error(`it said: ${out}`);
}

test("a link signs one browser in, once, and nothing works without", async () => {
  const { origin, hash } = await link();
  const post = (path: string, body: unknown, token?: string) => fetch(origin + path, { method: "POST", body: JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const code = hash.replace("#code=", "");

  expect((await post("/api/state", {})).status).toBe(401);
  expect((await post("/api/state", {}, code)).status).toBe(401);
  expect((await post("/login", { code: "guess" })).status).toBe(401);
  expect((await post("/login", {})).status).toBe(401);

  const { token } = (await (await post("/login", { code })).json()) as { token: string };
  expect((await post("/login", { code })).status).toBe(401);
  expect((await post("/api/state", {}, token)).status).toBe(200);
  expect((await post("/api/toString", {}, token)).status).toBe(404);

  const another = (await (await post("/api/login.code", {}, token)).json()) as { result: { code: string } };
  expect((await (await post("/login", { code: another.result.code })).json()) as unknown).toEqual({ token });

  const page = await fetch(origin);
  expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(await page.text()).not.toContain(token);
}, 30_000);
