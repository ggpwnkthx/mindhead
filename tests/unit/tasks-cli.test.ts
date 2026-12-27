/** The person's command line, run as it is against a stand-in for the server. */

import { afterAll, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, SentHow } from "../../src/shared/types.ts";

const home = mkdtempSync(join(tmpdir(), "mindhead-cli-"));
let state: AppState;
let how: SentHow = "sent";
let made: unknown[] = [];
const server = Bun.serve({
  port: 0, hostname: "127.0.0.1",
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/workspace.create") { made.push(await req.json()); return Response.json({ result: state.workspaces.find((w) => w.state === "running") }); }
    if (pathname === "/health") return new Response("mindhead");
    return Response.json({ result: pathname === "/api/state" ? state : pathname === "/api/agent.say" ? how : undefined });
  },
});
mkdirSync(join(home, "state"), { recursive: true });
writeFileSync(join(home, "state/server.json"), JSON.stringify({ url: `http://127.0.0.1:${server.port}`, token: "t" }));
afterAll(() => { server.stop(true); rmSync(home, { recursive: true, force: true }); });
beforeEach(() => { state = demoState(); });

async function run(...args: string[]): Promise<string> {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), ...args], { env: { ...process.env, MINDHEAD_HOME: home }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  expect(err).toBe("");
  return out.trimEnd();
}

test("new --template leaves the branch to the controller, and only asks for the other blanks", async () => {
  made = [];
  await run("new", "--project", "storefront", "--template", "fix-issue", "--set", "what=the cart", "Be quick.");
  await run("new", "--project", "storefront", "--template", "fix-issue", "--set", "what=the cart", "--set", "branch=main");
  await run("new", "--project", "storefront", "Explain {{branch}}");
  expect(made).toMatchObject([
    { prompt: "Fix the cart on {{branch}}. Write a test that fails first.\n\nBe quick.", fillIn: true },
    { prompt: "Fix the cart on main. Write a test that fails first.", fillIn: true },
    { prompt: "Explain {{branch}}", fillIn: false },
  ]);
});

test("send and say answer with how it was delivered", async () => {
  for (const [is, answer] of [["sent", "Sent."], ["later", "It is still starting; it gets this after its task."], ["started", "It wasn't running; started it with this."]] as const) {
    how = is;
    expect(await Promise.all([run("send", "payments", "Go on"), run("say", "payments", "Go on")])).toEqual([answer, answer]);
  }
});

test("tasks --wide has a line below each task, and tasks alone hasn't", async () => {
  const [plain, wide] = await Promise.all([run("tasks", "--project", "storefront"), run("tasks", "--project", "storefront", "--wide")]);
  expect(plain).not.toContain("w_email");
  const lines = wide.split("\n");
  expect(lines[lines.findIndex((l) => l.startsWith("email-receipts")) + 1]).toBe("    workspace email-receipts (w_email) · 2 attempts · on this machine");
  expect(lines[lines.findIndex((l) => l.startsWith("load-test")) + 1]).toBe("    no workspace · 0 attempts · for build-server");
});

test("tasks says what a planned one waits for, in the words of the board", async () => {
  const lines = (await run("tasks", "--project", "storefront")).split("\n");
  const row = (name: string) => lines.find((l) => l.startsWith(name))!;
  for (const [name, stands, why] of [["load-test", "waiting", "Waits for e2e-tests"], ["admin-orders", "blocked", "Waits for build-server"], ["a11y-check", "waiting", "Waits for you to approve example/agent-skills/accessibility"]] as const) {
    expect(row(name)).toMatch(new RegExp(`^${name}\\s+${stands}\\s`));
    expect(row(name)).toEndWith(why);
  }
  expect(row("translations")).toMatch(/\sblocked\s.*Waits for OpenAI's limit until .*\d\d:\d\d$/);
  expect(row("payments")).toMatch(/\srunning\s/);
});

test("tasks --problems lists what doesn't add up, or says that nothing does", async () => {
  expect(await run("tasks", "--project", "storefront", "--problems")).toBe("Nothing stands out.");
  state.tasks = state.tasks.filter((t) => t.name !== "payments");
  expect(await run("tasks", "--project", "storefront", "--problems")).toBe("No task points at workspace payments (w_payments), which is the orchestrator's (running).");
});
