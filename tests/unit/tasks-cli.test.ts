/** The person's command line, run as it is against a stand-in for the server. */

import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoState } from "../../src/demo/state.ts";
import type { Back } from "../../src/shared/organizing.ts";
import { AtPrompt, failure } from "../../src/shared/prompt.ts";
import { sentLine } from "../../src/shared/sent.ts";
import type { AppState, SentHow } from "../../src/shared/types.ts";

const home = mkdtempSync(join(tmpdir(), "mindhead-cli-"));
let state: AppState;
let how: SentHow = "sent";
/** What became of a goal. */
let gave: SentHow | undefined;
let made: unknown[] = [];
let back: Back = {};
let restartCalls: [string, unknown][];
let restartOthers: string[];
let restartQueued: boolean;
/** What was to be typed at once, into an agent at a prompt. */
let atPrompt: [string, any][] | undefined;
const server = Bun.serve({
  port: 0, hostname: "127.0.0.1",
  async fetch(req) {
    if (gave && /orchestrator\.(begin|issues)/.test(req.url)) return Response.json({ result: { ...state.workspaces.find((w) => w.id === "w_lead"), how: gave } });
    const { pathname } = new URL(req.url);
    if (pathname.startsWith("/api/usage.")) {
      made.push([pathname, await req.json()]);
      return Response.json({});
    }
    if (pathname === "/api/workspace.create") { made.push(await req.json()); return Response.json({ result: state.workspaces.find((w) => w.state === "running") }); }
    if (/^\/api\/(workspace\.(restart(\.cancel)?|others|start|renew)|orchestrator\.(restart|reset))$/.test(pathname)) {
      const p = await req.json();
      restartCalls.push([pathname.slice(5), p]);
      const w = state.workspaces.find((w) => w.id === p.id || (w.projectId === p.projectId && w.role === "orchestrator"));
      if (pathname === "/api/workspace.others") return Response.json({ result: restartOthers });
      if (pathname.endsWith(".restart")) return Response.json({ result: { workspace: w, queued: restartQueued } });
      return Response.json({ result: w });
    }
    if (atPrompt && /agent\.say|queue\.send|orchestrator\.(begin|issues)/.test(pathname)) {
      const p = await req.json();
      atPrompt.push([pathname.slice(5), p]);
      if (p.force === "") return Response.json({ result: pathname.includes("orchestrator") ? { ...state.workspaces.find((w) => w.id === "w_lead"), how: "later" } : "later" });
      return p.force ? Response.json({ result: pathname.includes("orchestrator") ? state.workspaces.find((w) => w.id === "w_lead") : "sent" }) : Response.json(failure(new AtPrompt("Allow this?")), { status: 400 });
    }
    if (pathname === "/health") return new Response("mindhead");
    return Response.json({ result: pathname === "/api/state" ? state : pathname === "/api/agent.say" ? how : pathname === "/api/workspace.archive" ? back : undefined });
  },
});
mkdirSync(join(home, "state"), { recursive: true });
writeFileSync(join(home, "state/server.json"), JSON.stringify({ url: `http://127.0.0.1:${server.port}`, token: "t" }));
afterAll(() => { server.stop(true); rmSync(home, { recursive: true, force: true }); });
beforeEach(() => {
  state = demoState();
  restartCalls = [];
  restartOthers = [];
  restartQueued = false;
});

async function ran(...args: string[]): Promise<{ out: string; err: string; code: number }> {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), ...args], { env: { ...process.env, MINDHEAD_HOME: home }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  return { out: out.trimEnd(), err: err.trimEnd(), code: await child.exited };
}

async function run(...args: string[]): Promise<string> {
  const { out, err } = await ran(...args);
  expect(err).toBe("");
  return out;
}

test("new --template leaves the branch to the controller, and only asks for the other blanks", async () => {
  made = [];
  await run("new", "--project", "storefront", "--template", "fix-issue", "--set", "what=the cart", "Be quick.");
  await run("new", "--project", "storefront", "--template", "fix-issue", "--set", "what=the cart", "--set", "branch=main");
  await run("new", "--project", "storefront", "Explain {{branch}}");
  await run("new", "--project", "storefront", "--template", "fix-issue", "--set", "what=literal {{branch}}", "And {{workspace}}");
  // Where the template's own blanks are, and no others.
  expect(made).toMatchObject([
    { prompt: "Fix the cart on {{branch}}. Write a test that fails first.\n\nBe quick.", fillIn: [16] },
    { prompt: "Fix the cart on main. Write a test that fails first.", fillIn: [] },
    { prompt: "Explain {{branch}}", fillIn: false },
    { prompt: "Fix literal {{branch}} on {{branch}}. Write a test that fails first.\n\nAnd {{workspace}}", fillIn: [26] },
  ]);
});

test("restart checks what else would end, and --force also reaches the restart API", async () => {
  restartOthers = ["postgres", "a shell"];
  const args = ["restart", "checkout-ui"];
  expect(await ran(...args)).toEqual({ out: "", err: "mindhead: this would end with it: postgres, a shell. If that's fine, add --force", code: 1 });
  expect(await run(...args, "--force")).toBe("Restarted checkout-ui. Look with: mindhead attach checkout-ui");
  expect(restartCalls).toEqual([
    ["workspace.others", { id: "w_checkout" }],
    ["workspace.restart", { id: "w_checkout", force: true }],
  ]);
  state.workspaces.find((w) => w.id === "w_checkout")!.state = "stopped";
  expect(await run(...args)).toStartWith("Restarted checkout-ui.");
  expect(restartCalls.slice(2)).toEqual([
    ["workspace.restart", { id: "w_checkout" }],
    ["workspace.start", { id: "w_checkout" }],
  ]);
});

test("restart parses settings and a queued restart gives the command to cancel it", async () => {
  restartQueued = true;
  const queued = await run("restart", "w_checkout", "--model", "gpt-5", "--harness", "codex", "--skill", "forms, owner/repo/name", "--skill", "lint");
  expect(queued.split("\n")).toEqual([
    "The workspace, branch and work stay. The conversation doesn't carry over to another harness. The new one starts with a handover.",
    "checkout-ui restarts after this turn. Take it back with: mindhead restart checkout-ui --cancel",
  ]);
  expect(await run("restart", "checkout-ui", "--cancel")).toBe("Canceled the restart of checkout-ui.");
  restartQueued = false;
  expect(await run("restart", "checkout-ui", "--no-skills", "--model=default")).toStartWith("Restarted checkout-ui.");
  expect(restartCalls).toEqual([
    ["workspace.others", { id: "w_checkout" }],
    ["workspace.restart", { id: "w_checkout", model: "gpt-5", harness: "codex", skills: ["forms", "owner/repo/name", "lint"], publicSkills: [] }],
    ["workspace.restart.cancel", { id: "w_checkout" }],
    ["workspace.restart", { id: "w_checkout", model: "", skills: [], publicSkills: [] }],
  ]);
});

test("restart refuses host moves and conflicting skill or cancellation options", async () => {
  const host = ["--host", "other"];
  const cannotMove = "mindhead: a workspace can't be moved to another host yet";
  expect((await ran("restart", "api-docs", ...host)).err).toBe(cannotMove);
  for (const name of ["checkout-ui", "unknown"]) {
    expect((await ran("restart", name, ...host)).err).toBe(`${cannotMove}; "mindhead retry --host" starts it over there`);
  }
  expect((await ran("restart", "checkout-ui", "--skill", "forms", "--no-skills")).err).toBe("mindhead: use either --skill or --no-skills");
  expect((await ran("restart", "checkout-ui", "--skill", ",")).err).toContain("--skill needs the name of a skill");
  expect((await ran("restart", "checkout-ui", "--cancel", "--model", "opus")).err).toBe("mindhead: --cancel takes no settings or --force");
  expect(restartCalls).toEqual([]);
});

test("orchestrate --restart uses the selected project's orchestrator and never resets it", async () => {
  const args = ["orchestrate", "--restart", "--project", "storefront"];
  for (const flags of [["--skill", "forms"], ["--no-skills"]]) expect((await ran(...args, ...flags)).err).toContain("no skills");
  restartQueued = true;
  expect(await run(...args, "--model", "sonnet")).toBe("storefront-lead restarts after this turn. Take it back with: mindhead restart storefront-lead --cancel");
  restartQueued = false;
  const switched = await run(...args, "--force", "--harness", "codex");
  expect(switched).toContain("The new one starts with a handover.");
  expect(switched).toEndWith("Restarted storefront-lead. Look with: mindhead attach storefront-lead");
  expect((await ran(...args, "--reset")).err).toContain("--restart doesn't go with --reset");
  expect((await ran(...args, "a new goal")).err).toContain("--restart takes no goal");
  expect(restartCalls).toEqual([
    ["orchestrator.restart", { projectId: "p_shop", model: "sonnet" }],
    ["orchestrator.restart", { projectId: "p_shop", harness: "codex", force: true }],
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

test("tasks says what a task came from beside what it waits for, and --wide says why", async () => {
  for (const t of state.tasks) t.because = t.why = undefined;
  const tasks = (...more: string[]) => run("tasks", "--project", "storefront", ...more).then((out) => out.split("\n"));
  expect((await tasks())[0]).not.toContain("BECAUSE");
  Object.assign(state.tasks.find((t) => t.name === "load-test")!, { because: ["payments", "email-receipts"], why: "the queue filled up" });
  const [plain, wide] = await Promise.all([tasks(), tasks("--wide")]);
  expect(plain[0]).toMatch(/\sAFTER\s+BECAUSE$/);
  const row = plain.find((l) => l.startsWith("load-test"))!;
  expect(row.slice(plain[0]!.indexOf("BECAUSE"))).toMatch(/^payments,email-receipts\s+Waits for e2e-tests$/);
  expect(plain.join("\n")).not.toContain("the queue filled up");
  const at = wide.findIndex((l) => l.startsWith("load-test"));
  expect(wide.slice(at + 1, at + 3)).toEqual(["    no workspace · 0 attempts · for build-server", "    Came from payments and email-receipts: the queue filled up"]);
  expect(wide.filter((l) => l.includes("Came from"))).toHaveLength(1);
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

test("unarchive says what the window says, and how to start one that was stopped", async () => {
  expect(await run("unarchive", "sale-banner")).toBe("sale-banner is back\nIt is stopped. Start it with: mindhead start sale-banner");
  back = { started: true, cut: true };
  expect(await run("unarchive", "sale-banner")).toBe("sale-banner is back. The turn it was in was cut short.");
  expect(await run("unarchive", "metrics")).toBe("metrics isn't archived.");
});

test("ls has the pinned ones first, marked, in the order they were pinned", async () => {
  const names = (out: string) => out.split("\n").slice(1).map((l) => l.split(/\s+/)[0]);
  const out = await run("ls");
  expect(out.split("\n")[0]).toMatch(/^WORKSPACE\s+PINNED\s+STATE\s/);
  // Pinned three hours ago, and one.
  expect(names(out).slice(0, 3)).toEqual(["dark-mode", "metrics", "storefront-lead"]);
  const marked = out.split("\n").filter((l) => /^\S+\s+pinned\s/.test(l));
  expect(names(["", ...marked].join("\n"))).toEqual(["dark-mode", "metrics"]);
  // What each is doing stays below its own row.
  const now = (await run("ls", "--now")).split("\n");
  expect(now.slice(now.findIndex((l) => l.startsWith("metrics"))).slice(1, 4).join("\n")).toContain("Wiring up the handler");
  for (const w of state.workspaces) w.pinnedAt = undefined;
  expect((await run("ls")).split("\n")[0]).toMatch(/^WORKSPACE\s+STATE\s/);
});

test("a goal that didn't just go in isn't said to have been told", async () => {
  try {
    for (const [is, says] of [["sent", "Told storefront-lead."], ["unsure", sentLine("unsure")], ["later", sentLine("later")], ["maybe", sentLine("maybe")]] as const) {
      gave = is;
      expect(await Promise.all([run("orchestrate", "--project", "storefront", "Build the cart"), run("orchestrate", "--project", "storefront", "--issue", "12")])).toEqual([says, says]);
    }
  } finally { gave = undefined; }
});

test("the queue says why the next goal waits", async () => {
  const items = ["one", "two"].map((text, pos) => ({ id: text, workspaceId: "w_lead", text, pos, at: pos, first: true }));
  state.queued.w_lead = { ready: false, items, editing: ["one"], held: "A goal is being edited." };
  expect(await run("queue", state.workspaces.find((w) => w.id === "w_lead")!.name)).toContain("Holding: A goal is being edited.");
});

test("the queue says which message may not have arrived", async () => {
  state.queued.w_docs = { ready: false, items: [{ id: "q1", workspaceId: "w_docs", text: "use cents", pos: 0, at: 1, maybe: true }] };
  expect(await run("queue", state.workspaces.find((w) => w.id === "w_docs")!.name)).toContain("(may not have arrived) use cents");
});

describe("at a prompt in its terminal", () => {
  const ways: [string, string[], string][] = [["agent.say", ["send", "checkout-ui", "go on"], "Sent."], ["agent.say", ["say", "checkout-ui", "go on"], "Sent."], ["queue.send", ["queue", "now", "checkout-ui", "1"], "Sent to checkout-ui now."],
    ["orchestrator.begin", ["orchestrate", "--project", "storefront", "Build the cart"], "Told storefront-lead."], ["orchestrator.issues", ["orchestrate", "--project", "storefront", "--issue", "12"], "Told storefront-lead."]];

  test("an unnamed force sees no running terminal and says the text waits", async () => {
    for (const w of state.workspaces) w.terminals = [];
    atPrompt = [];
    try {
      const answers = await Promise.all(ways.map(([, args]) => run(...args, "--force")));
      expect(atPrompt.map(([, p]) => p.force)).toEqual(ways.map(() => ""));
      expect(answers).toEqual(ways.map(() => "It waits in the queue without force."));
    } finally { atPrompt = undefined; }
  });

  test("what is sent at once is refused with what the prompt says, and --force sends it", async () => {
    atPrompt = [];
    try {
      const refused = await Promise.all(ways.map(([, args]) => ran(...args)));
      for (const r of refused) expect(r).toEqual({ out: "", code: 1, err: 'mindhead: it waits at a prompt in its terminal ("Allow this?"), and Enter could answer that. Nothing was typed. Answer it there first, or add --force to type this there all the same' });
      expect(atPrompt.map(([m, p]) => [m, p.force]).sort()).toEqual([["agent.say", undefined], ["agent.say", undefined], ["orchestrator.begin", undefined], ["orchestrator.issues", undefined], ["queue.send", undefined]]);
      atPrompt = [];
      expect(await Promise.all(ways.map(([, args]) => run(...args, "--force")))).toEqual(ways.map(([, , answer]) => answer));
      // The yes is for the agent's terminal as the command saw it: one that is started later isn't typed into with it.
      expect(atPrompt.map(([m, p]) => [m, p.force]).sort()).toEqual([["agent.say", "agent-w_checkout"], ["agent.say", "agent-w_checkout"], ["orchestrator.begin", "agent-w_lead"], ["orchestrator.issues", "agent-w_lead"], ["queue.send", "agent-w_checkout"]]);
    } finally { atPrompt = undefined; }
  });
});

test("orchestrate --starts sets how many starts come before a pause, and tasks names the number", async () => {
  atPrompt = [];
  try {
    for (const starts of ["12", "none", "0"]) await run("orchestrate", "--project", "storefront", "--starts", starts, "--force", "Go on");
    expect(atPrompt.map(([, p]) => p.crew)).toEqual([{ startLimit: 12 }, { startLimit: 0 }, { startLimit: 0 }]);
  } finally { atPrompt = undefined; }
  const shop = state.projects.find((p) => p.name === "storefront")!;
  for (const [startLimit, n] of [[undefined, "30"], [12, "12"], [0, "many"]] as const) {
    shop.orchestrator = { ...shop.orchestrator, paused: "limit", startLimit };
    expect(await run("tasks", "--project", "storefront")).toStartWith(`Paused after ${n} new agents in a row.`);
  }
});

test("usage shows, sets and clears orchestrator preferences", async () => {
  made = [];
  state.usage[0]!.bias = "more";
  const out = await run("usage");
  expect(out).toContain("Use more");
  expect(out).toContain("No preference");
  for (const bias of ["less", "more", "none"]) await run("usage", "bias", "openai", bias);
  await run("usage", "bias", "--reset");
  expect((await ran("usage", "bias", "openai", "never")).code).toBe(1);
  expect((await ran("usage", "bias", "openai", "--reset")).code).toBe(1);
  expect(made).toEqual([
    ...["less", "more", "none"].map((bias) => ["/api/usage.bias", { provider: "openai", bias }]),
    ["/api/usage.resetBias", {}],
  ]);
});
