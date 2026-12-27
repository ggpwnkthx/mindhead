import { afterAll, expect, test } from "bun:test";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OFFLINE, tempDir } from "../home.ts";

const home = tempDir("mindhead-test-");
mkdirSync(join(home, "config"));
writeFileSync(join(home, "config/config.json"), OFFLINE);

// Without a PATH it finds no container engine, so it leaves the machine's alone.
function cli(home: string, ...args: string[]) {
  return Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), ...args], {
    env: { MINDHEAD_HOME: home, PATH: "/nowhere", HOME: "/nowhere" },
    stdout: "pipe",
    stderr: "pipe",
  });
}

const server = cli(home, "serve", "--port", "0");
afterAll(() => server.kill());

async function link(server: ReturnType<typeof cli>): Promise<URL> {
  let out = "";
  for await (const chunk of server.stdout) {
    const found = /http:\/\/\S+/.exec((out += new TextDecoder().decode(chunk)));
    if (found) return new URL(found[0]);
  }
  throw new Error(`it said: ${out}${await new Response(server.stderr).text()}`);
}

test("a link signs one browser in, once, and nothing works without", async () => {
  const { origin, hash } = await link(server);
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

test("the server starts with a broken config but usage bias reports the error without writing", async () => {
  const home = tempDir("mindhead-broken-config-");
  mkdirSync(join(home, "config"));
  const file = join(home, "config/config.json");
  const broken = '{"allow": ["a"], }';
  writeFileSync(file, broken);
  const server = cli(home, "serve", "--port", "0");
  try {
    const { origin } = await link(server);
    const { token } = JSON.parse(readFileSync(join(home, "state/server.json"), "utf8"));
    const state = await fetch(origin + "/api/state", { method: "POST", body: "{}", headers: { Authorization: `Bearer ${token}` } });
    expect(state.status).toBe(200);
    expect(await state.json()).toMatchObject({ result: { usage: [] } });

    const bias = cli(home, "usage", "bias", "anthropic", "more");
    const [status, error] = await Promise.all([bias.exited, new Response(bias.stderr).text()]);
    expect(status).toBe(1);
    expect(error).toContain(`${file} is not valid JSON`);
    expect(readFileSync(file, "utf8")).toBe(broken);
  } finally {
    server.kill();
    await server.exited;
    rmSync(home, { force: true, recursive: true });
  }
}, 30_000);
