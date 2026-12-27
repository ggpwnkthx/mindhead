/** {{branch}} and {{workspace}} in the task of a new agent: filled in once it has both, before its harness gets the task. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { tempDir } from "../home.ts";
import type { ProjectConfig } from "../../src/shared/types.ts";
import { fillKeeping } from "../../src/shared/snippets.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";

const { Controller } = await import("../../src/core/controller.ts");
const { createApi } = await import("../../src/server/api.ts");

const source = tempDir("mindhead-fill-");
const git = (...args: string[]) => { const r = Bun.spawnSync(["git", "-C", source, "-c", "user.name=a", "-c", "user.email=a@b", ...args]); if (r.exitCode) throw new Error(r.stderr.toString()); };
git("init", "-q", "-b", "main");
git("commit", "-q", "--allow-empty", "-m", "first");
const project: ProjectConfig = { id: "pfill0", name: "shop", source, defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const TASK = "Fix the login on {{branch}}. Say so in {{workspace}}.md, and leave {{ other }} alone.";

let app: ControllerType;
let api: ReturnType<typeof createApi>;
/** What each harness was started with, last its task. */
let started: string[][];
let said: string[];

beforeEach(() => {
  app = new Controller();
  api = createApi(app);
  started = [];
  said = [];
  app.changed = () => {};
  app.store.projects.put(project);
  const engine = new Proxy({}, { get: (_t, name) => (name === "then" ? undefined : async () => ({ code: 0, stdout: "" })) });
  (app.hosts as any).engine = () => engine;
  // No containers: what is left of a start is that its agent is launched with its task.
  (app.workspaces as any).bringUp = async ({ id }: { id: string }) => {
    const live = (app.workspaces as any).live.get(id);
    live.link = { hello: {}, close() {}, call: async (method: string, p: { argv: string[] }) => { if (method === "term.open") started.push(p.argv); return { id: "t" }; } };
    await app.workspaces.launch(id, { prompt: app.workspaces.config(id).prompt });
  };
  app.queue.say = async (_id, text) => { said.push(text); return "sent"; };
});
afterEach(() => {
  for (const c of [app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});
const launched = async (n: number) => { for (let i = 0; started.length < n && i < 200; i++) await Bun.sleep(5); return started.map((argv) => argv.at(-1)); };

test("the harness gets the task with the agent's own branch and name in it, and the blanks don't name the agent", async () => {
  const w = await api["workspace.create"]({ projectId: project.id, prompt: TASK, fillIn: true });
  expect([w.name, w.branch]).toEqual(["fix-login-say-md", "mindhead/fix-login-say-md"]);
  const filled = "Fix the login on mindhead/fix-login-say-md. Say so in fix-login-say-md.md, and leave {{ other }} alone.";
  expect(await launched(1)).toEqual([filled]);
  expect([w.prompt, w.asked]).toEqual([filled, TASK]);
});

test("agents at the same task each get their own, also with a name that was taken", async () => {
  const make = () => api["workspace.create"]({ projectId: project.id, name: "login", prompt: "Look at {{branch}}", fillIn: true });
  const both = [await make(), await make()];
  expect(both.map((w) => w.prompt)).toEqual(["Look at mindhead/login", "Look at mindhead/login-2"]);
  expect(await launched(2)).toEqual(both.map((w) => w.prompt));
});

test("only the blanks that are named are filled in, and what somebody wrote with braces in it stays", async () => {
  const { text, at } = fillKeeping("{{what}}: test {{what}} on {{branch}}", { what: "  literal {{branch}}" });
  const w = await api["workspace.create"]({ projectId: project.id, name: "a", prompt: `${text}\n\nQuote {{workspace}}`, fillIn: at });
  expect(w.prompt).toBe("literal {{branch}}: test   literal {{branch}} on mindhead/a\n\nQuote {{workspace}}");
  // None of them is none, and not all.
  expect(await api["workspace.create"]({ projectId: project.id, name: "b", prompt: "See {{branch}}", fillIn: [] })).toMatchObject({ prompt: "See {{branch}}" });
});

test("a text that isn't from a template stays as somebody wrote it", async () => {
  const w = await api["workspace.create"]({ projectId: project.id, prompt: TASK });
  expect([w.prompt, w.asked]).toEqual([TASK, undefined]);
  expect(await launched(1)).toEqual([TASK]);
});

test("an orchestrator's goal is filled in for a new one, and for one that is there", async () => {
  const goal = { projectId: project.id, goal: "Plan it on {{branch}}", fillIn: true };
  const lead = await api["orchestrator.begin"](goal);
  expect(lead).toMatchObject({ prompt: "Plan it on mindhead/shop-orchestrator", role: "orchestrator" });
  await launched(1);
  (app.workspaces as any).live.get(lead.id).state = "running";
  await api["orchestrator.begin"]({ ...goal, goal: "Go on with {{workspace}}" });
  expect(said).toEqual(["Go on with shop-orchestrator"]);
});
