import { afterEach, expect, test } from "bun:test";
import type { Controller } from "../../src/core/controller.ts";
import { Snippets } from "../../src/core/snippets.ts";
import { Store } from "../../src/core/store.ts";
import { blanks, checkBody, checkCommand, checkName, checkScope, EXAMPLE_COMMANDS, EXAMPLE_TEMPLATES, fill, forProject, knownFor, nextBlank } from "../../src/shared/snippets.ts";
import type { TerminalInfo } from "../../src/shared/types.ts";

const store = new Store(":memory:");
const shell = (id: string, kind: TerminalInfo["kind"] = "shell"): TerminalInfo => ({ id, n: 1, title: "Shell", kind, cols: 80, rows: 24, running: true });
let terminals: TerminalInfo[] = [];
let state: "running" | "stopped" = "running";
/** What the supervisor in a workspace answers. */
let answer: (method: string, p: any) => unknown = () => undefined;
const calls: { method: string; p: any }[] = [];
const ws = {
  config: (id: string) => {
    const w = store.workspaces.get(id);
    if (!w) throw new Error("that workspace doesn't exist (any more)");
    return w;
  },
  get: (id: string) => ({ ...ws.config(id), terminals, state }),
  link: () => ({ call: async (method: string, p: any) => { calls.push({ method, p }); return answer(method, p); } }),
  openShell: async (id: string, opts: { title?: string; command?: string } = {}) => {
    calls.push({ method: "openShell", p: opts });
    const opened = shell(`shell-${calls.length}`);
    terminals = [...terminals, opened];
    return opened;
  },
};
/** What opening a shell does, if a test wants it to fail. */
const realOpen = ws.openShell;
const app = {
  store, changed() {},
  project(id: string) { if (!["shop", "blog"].includes(id)) throw new Error("that project doesn't exist"); return { id }; },
  workspaces: ws,
} as unknown as Controller;
/** Without the examples, which a start would put back. */
function empty(): Snippets {
  const snippets = new Snippets(app);
  store.templates.deleteWhere(() => true);
  store.commands.deleteWhere(() => true);
  return snippets;
}
const workspace = (id: string, projectId: string) => store.workspaces.put({ id, projectId } as any);

afterEach(() => {
  for (const list of [store.templates, store.commands, store.workspaces]) list.deleteWhere(() => true);
  store.settings.delete("snippets.examples");
  calls.length = 0;
  terminals = [];
  state = "running";
  answer = () => undefined;
});

test("blanks are found, filled where there is a value, and left where there isn't", () => {
  expect(blanks("a {{x}} b {{ y }} {{x}}")).toEqual([{ name: "x", start: 2, end: 7 }, { name: "y", start: 10, end: 17 }, { name: "x", start: 18, end: 23 }]);
  expect(fill("{{project}} on {{branch}}: {{what}} and {{what}}", { project: "shop", branch: "mindhead/x" })).toEqual({ text: "shop on mindhead/x: {{what}} and {{what}}", left: ["what"] });
  expect(fill("{{ unknown-name }}", {})).toEqual({ text: "{{ unknown-name }}", left: ["unknown-name"] });
  // A value that is there, even an empty one, is a value.
  expect(fill("{{a}}", { a: "" })).toEqual({ text: "", left: [] });
  expect(fill("nothing here", {})).toEqual({ text: "nothing here", left: [] });
  expect(knownFor({ name: "amber-heron", branch: "mindhead/amber-heron", base: "abc123" }, "shop")).toEqual({ project: "shop", branch: "mindhead/amber-heron", workspace: "amber-heron", base: "abc123" });
});

test("Tab goes to the next blank, back goes to the one before, and around the end it starts over", () => {
  const text = "a {{one}} b {{two}} c";
  const at = (from: number, back?: boolean) => { const b = nextBlank(text, from, back); return b && text.slice(b.start, b.end); };
  // From the start, from just after the first blank, from just after the last, and from the end.
  expect([at(0), at(9), at(19), at(30)]).toEqual(["{{one}}", "{{two}}", "{{one}}", "{{one}}"]);
  expect([at(9, true), at(19, true), at(0, true)]).toEqual(["{{one}}", "{{two}}", "{{two}}"]);
  expect(nextBlank("no blanks here", 0)).toBeUndefined();
});

test("what is for every project, some or none is picked for a project", () => {
  const items = [{ projects: "all" }, { projects: ["shop"] }, { projects: ["blog"] }, { projects: [] }] satisfies { projects: "all" | string[] }[];
  expect(forProject(items, "shop")).toEqual([{ projects: "all" }, { projects: ["shop"] }]);
  expect(forProject(items, "other")).toEqual([{ projects: "all" }]);
  expect(forProject(items, "blog")).toEqual([{ projects: "all" }, { projects: ["blog"] }]);
});

test("names, texts and commands are checked before they are kept", () => {
  for (const bad of ["", "  ", "two\nlines", "x".repeat(61), 7, undefined]) expect(() => checkName(bad)).toThrow();
  expect(checkName("  Review my changes ")).toBe("Review my changes");
  for (const bad of ["", "   ", "x".repeat(20_001), null]) expect(() => checkBody(bad)).toThrow();
  expect(checkCommand(" bun run test ")).toBe("bun run test");
  expect(() => checkCommand("bun run test\nrm -rf /")).toThrow("one line");
  expect(checkScope("all")).toBe("all");
  expect(checkScope(["shop", "shop", "blog"])).toEqual(["shop", "blog"]);
  for (const bad of ["", 1, [1], undefined]) expect(() => checkScope(bad)).toThrow();
});

test("a new Mindhead starts with examples, which come once and can be deleted", () => {
  const first = new Snippets(app);
  expect(first.templates()).toEqual([]);
  first.start();
  expect(first.templates().map((t) => t.name)).toEqual(EXAMPLE_TEMPLATES.map((t) => t.name).toSorted((a, b) => a.localeCompare(b)));
  expect(first.commands().map((c) => c.command)).toEqual(EXAMPLE_COMMANDS.map((c) => c.command));
  expect(first.templates().every((t) => t.projects === "all")).toBe(true);
  first.deleteTemplate(first.templates().find((t) => t.name === "Fix failing CI")!.id);
  first.deleteCommand(first.commands()[0]!.id);
  const again = new Snippets(app);
  again.start();
  expect(again.templates().map((t) => t.name)).not.toContain("Fix failing CI");
  expect(again.commands()).toEqual([]);
});

test("a template is kept, changed and removed, and names don't collide", () => {
  const snippets = empty();
  const t = snippets.putTemplate({ name: " Review ", body: "Look at {{what}}", projects: ["shop"] });
  expect(t).toMatchObject({ name: "Review", body: "Look at {{what}}", projects: ["shop"] });
  expect(snippets.templates()).toEqual([t]);
  // Left out, who has it stays as it is.
  expect(snippets.putTemplate({ id: t.id, name: "Review", body: "Look at {{what}} again" })).toMatchObject({ id: t.id, body: "Look at {{what}} again", projects: ["shop"] });
  expect(() => snippets.putTemplate({ name: "review", body: "x" })).toThrow("already");
  expect(() => snippets.putTemplate({ id: "nope", name: "Other", body: "x" })).toThrow("doesn't exist");
  expect(() => snippets.putTemplate({ name: "Other", body: "x", projects: ["gone"] })).toThrow("project");
  expect(() => snippets.putTemplate({ name: "", body: "x" })).toThrow("name");
  expect(() => snippets.putTemplate({ name: "Other", body: " " })).toThrow("template");
  snippets.deleteTemplate(t.id);
  expect(snippets.templates()).toEqual([]);
  expect(snippets.putTemplate({ name: "review", body: "x" }).projects).toBe("all");
});

test("a command is kept with what it is for and whether it runs by itself", () => {
  const snippets = empty();
  const c = snippets.putCommand({ name: "Up", command: " docker compose up ", projects: ["shop", "blog"], onStart: true });
  expect(c).toMatchObject({ name: "Up", command: "docker compose up", projects: ["shop", "blog"], onStart: true });
  // Left out, whether it runs by itself stays as it is; said, it is that.
  expect(snippets.putCommand({ id: c.id, name: "Up", command: "docker compose up -d", projects: ["shop", "blog"] }).onStart).toBe(true);
  expect(snippets.putCommand({ id: c.id, name: "Up", command: "docker compose up -d", projects: ["blog"], onStart: false }).onStart).toBeUndefined();
  expect(() => snippets.putCommand({ name: "up", command: "x" })).toThrow("already");
  expect(() => snippets.putCommand({ name: "Two", command: "a\nb" })).toThrow("one line");
  snippets.deleteCommand(c.id);
  expect(snippets.commands()).toEqual([]);
});

test("a command runs in a shell of its own, in the shell named, or to its end", async () => {
  const snippets = empty();
  const c = snippets.putCommand({ name: "Tests", command: "bun run test" });
  workspace("w1", "shop");
  terminals = [shell("shell-1"), shell("agent-1", "agent")];
  answer = (method) => (method === "term.open" ? shell("run-1") : method === "term.state" ? { running: false, exitCode: 3 } : method === "term.read" ? "3 fail" : undefined);

  const fresh = await snippets.run({ id: c.id, workspaceId: "w1" });
  expect(calls).toEqual([{ method: "openShell", p: { title: "Tests", command: "bun run test" } }]);
  expect(fresh.terminal?.id).toBe("shell-1");

  // In a shell that is there, it is typed without Enter; and only into a shell.
  await snippets.run({ id: c.id, workspaceId: "w1", terminal: "shell-1" });
  expect(calls.at(-1)).toEqual({ method: "term.type", p: { id: "shell-1", text: "bun run test", submit: false } });
  await expect(snippets.run({ id: c.id, workspaceId: "w1", terminal: "agent-1" })).rejects.toThrow("shell");
  await expect(snippets.run({ id: c.id, workspaceId: "w1", terminal: "gone" })).rejects.toThrow("shell");

  calls.length = 0;
  expect(await snippets.run({ id: c.id, workspaceId: "w1", wait: true })).toEqual({ output: "3 fail", exitCode: 3 });
  expect(calls.map((x) => x.method)).toEqual(["term.open", "term.state", "term.read", "term.close"]);
  expect(calls[0]!.p).toMatchObject({ kind: "shell", title: "Tests", argv: ["bash", "-lc", "bun run test"] });

  await expect(snippets.run({ id: c.id, workspaceId: "w2" })).rejects.toThrow("doesn't exist");
  await expect(snippets.run({ id: "gone", workspaceId: "w1" })).rejects.toThrow("doesn't exist");
  const other = snippets.putCommand({ name: "Blog", command: "ls", projects: ["blog"] });
  await expect(snippets.run({ id: other.id, workspaceId: "w1" })).rejects.toThrow("isn't for");
});

test("what a command printed is plain when it is handed back", async () => {
  const snippets = empty();
  const c = snippets.putCommand({ name: "Tests", command: "bun run test" });
  workspace("w1", "shop");
  answer = (method) => (method === "term.open" ? shell("run-1") : method === "term.state" ? { running: false, exitCode: 0 } : method === "term.read" ? "3 fail\x1b[31m\u0007\u202e" : undefined);
  expect(await snippets.run({ id: c.id, workspaceId: "w1", wait: true })).toEqual({ output: "3 fail[31m", exitCode: 0 });
});

test("commands marked to run by themselves do so when a workspace of their project starts", async () => {
  const snippets = empty();
  snippets.putCommand({ name: "Up", command: "docker compose up", projects: ["shop"], onStart: true });
  snippets.putCommand({ name: "All", command: "echo all", onStart: true });
  snippets.putCommand({ name: "Blog", command: "echo blog", projects: ["blog"], onStart: true });
  snippets.putCommand({ name: "By hand", command: "echo no" });
  workspace("w1", "shop");
  await snippets.onStart("w1");
  expect(calls).toEqual([{ method: "openShell", p: { title: "All", command: "echo all" } }, { method: "openShell", p: { title: "Up", command: "docker compose up" } }]);
  // One that can't be opened doesn't keep the others from starting.
  calls.length = 0;
  const said = console.error;
  console.error = () => {};
  try {
    let tries = 0;
    ws.openShell = async (id: string, opts: { title?: string; command?: string } = {}) => {
      if (tries++ === 0) { calls.push({ method: "openShell", p: opts }); throw new Error("the workspace can't be reached right now"); }
      return realOpen(id, opts);
    };
    await snippets.onStart("w1");
    expect(calls.map((x) => x.p.title)).toEqual(["All", "Up"]);
    // A workspace that was torn down again doesn't need to hear about it.
    calls.length = 0;
    tries = 0;
    state = "stopped";
    await snippets.onStart("w1");
    expect(calls.map((x) => x.p.title)).toEqual(["All"]);
  } finally { ws.openShell = realOpen; console.error = said; }
});

test("a project that is gone is in nothing any more", () => {
  const snippets = empty();
  snippets.putTemplate({ name: "A", body: "x", projects: ["shop", "blog"] });
  snippets.putTemplate({ name: "C", body: "x" });
  snippets.putCommand({ name: "B", command: "x", projects: ["shop"] });
  snippets.forgetProject("shop");
  expect(snippets.templates().map((t) => [t.name, t.projects])).toEqual([["A", ["blog"]], ["C", "all"]]);
  expect(snippets.commands().map((c) => c.projects)).toEqual([[]]);
});
