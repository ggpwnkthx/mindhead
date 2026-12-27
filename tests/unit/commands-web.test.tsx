/** Saved commands where they are run: the menu of the Shell tab and the search, with and without a shell in front. Keeping them is in snippets.test.ts. */

import { beforeEach, expect, mock, test } from "bun:test";
import { demoState, terminal } from "../../src/demo/state.ts";
import type { SavedCommand, TerminalInfo } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let did: unknown[] = [];
standIn({
  useApp: () => state, go: (to: string) => { did.push(to); location.hash = `#${to}`; },
  rpc: async (method: string, p: { terminal?: string }) => { did.push([method, p]); return { terminal: { id: p.terminal ?? "shell-new" } }; },
});
/** A terminal that takes everything and shows nothing. The next file's stand-in takes its place again. */
const silent: object = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : silent), apply: () => silent, construct: () => silent });
for (const [file, name] of [["xterm", "Terminal"], ["addon-fit", "FitAddon"], ["addon-search", "SearchAddon"], ["addon-webgl", "WebglAddon"], ["addon-web-links", "WebLinksAddon"]]) mock.module(`@xterm/${file}`, () => ({ [name!]: silent }));
const page = openPage();
page.give("WebSocket", class { readyState = 0; close() {} send() {} });

const { commandItems, shellInFront, Snippets } = await import("../../src/web/snippets.tsx");
const { AgentShell } = await import("../../src/web/agent/shell.tsx");
const { Palette } = await import("../../src/web/palette.tsx");

const command = (name: string, text: string, projects: SavedCommand["projects"] = "all"): SavedCommand => ({ id: `c_${name}`, name, command: text, projects, at: 1 });
const TEST = command("test", "bun test");
const LINT = command("lint", "bun run lint", ["p_shop"]);
const FRESH = ["# In a new shell", "Run test: bun test", "Run lint: bun run lint"];
const TYPED = ["# Into this shell, without Enter", "Type test: bun test", "Type lint: bun run lint"];
const shell = (over: Partial<TerminalInfo> = {}): TerminalInfo => ({ ...terminal("w_dark", "shell"), ...over });
const w = () => state.workspaces.find((x) => x.id === "w_dark")!;
beforeEach(() => { state = demoState(); state.commands = [TEST, LINT, command("vet", "go vet", ["p_atlas"])]; did = []; shellInFront.set(undefined); });

const tab = (rest: string[] = []) => <AgentShell w={w()} rest={rest} visit={0} repo={{} as never} blocked={{ list: [], look: () => {} }} />;
const menu = () => page.all(".menu .menu-items :is(h4, button)").map((e) => (e.localName === "h4" ? `# ${e.textContent}` : `${e.querySelector("b")!.textContent}: ${e.querySelector("small")!.textContent}`));

test("a menu of commands has each to run in a new shell, and to type into the one in front if there is one; a row says which", () => {
  const ran: string[] = [];
  const run = (c: SavedCommand, where: string) => ran.push(`${c.name} ${where}`);
  const said = (inFront: boolean) => commandItems([TEST, LINT], inFront, run).map((i) => (i === "line" ? i : "title" in i ? `# ${i.title}` : `${i.label}: ${i.note}`));
  expect(said(false)).toEqual(FRESH);
  expect(said(true)).toEqual([...FRESH, ...TYPED]);
  for (const i of commandItems([TEST, LINT], true, run)) if (i !== "line" && "run" in i) i.run();
  expect(ran).toEqual(["test new", "lint new", "test here", "lint here"]);
});

test("in the Shell tab a command is typed into the shell in front, or runs in a new one that then comes to the front", async () => {
  w().terminals.push(shell());
  await page.show(() => tab());
  await page.click(page.button("Saved commands"));
  expect(menu()).toEqual([...FRESH, ...TYPED]);
  await page.click(page.button("Type lint"));
  // It is there already, so nothing moves.
  expect(did).toEqual([["command.run", { id: "c_lint", workspaceId: "w_dark", terminal: "shell-w_dark" }]]);
  did = [];
  await page.click(page.button("Saved commands"));
  await page.click(page.button("Run lint"));
  expect(did).toEqual([["command.run", { id: "c_lint", workspaceId: "w_dark" }], "/w/w_dark/shell/shell-new"]);
});

test("without a shell that runs, a command only runs in a new one", async () => {
  await page.show(() => tab());
  expect(page.text()).toContain("No shell is open");
  await page.click(page.button("Saved commands"));
  expect(menu()).toEqual(FRESH);
  // One that has ended takes nothing any more, and neither does the terminal of the setup.
  for (const t of [shell({ running: false, exitCode: 0 }), terminal("w_dark", "setup")]) {
    w().terminals = [t];
    await page.show(() => tab([t.id]));
    await page.click(page.button("Saved commands"));
    expect(menu()).toEqual(FRESH);
    expect(shellInFront.get()).toBeUndefined();
  }
});

test("without a command for the project the menu says so, with or without a shell in front, and leads to where one is added", async () => {
  state.commands = [command("vet", "go vet", ["p_atlas"])];
  for (const terminals of [[], [shell()]]) {
    w().terminals = terminals;
    did = [];
    await page.show(() => tab());
    await page.click(page.button("Saved commands"));
    expect(page.all(".menu .menu-items :is(h4, button)").map((e) => e.textContent)).toEqual(["No saved commands for this project", "Add one"]);
    await page.click(page.button("Add one"));
    expect(did).toEqual(["/settings/snippets/commands"]);
  }
});

test("Settings says where the commands are", async () => {
  await page.show(() => <Snippets />);
  expect(page.text()).toContain("They are under “Saved commands” in an agent's Shell tab, and in the search (");
});

test("the search knows the shell in front for as long as it is in front", async () => {
  w().terminals.push(shell(), shell({ id: "shell-w_dark-2", n: 2 }));
  let rest = ["shell-w_dark"];
  await page.show(() => tab(rest));
  expect(shellInFront.get()).toBe("shell-w_dark");
  rest = ["shell-w_dark-2"];
  await page.redraw();
  expect(shellInFront.get()).toBe("shell-w_dark-2");
  await page.close();
  expect(shellInFront.get()).toBeUndefined();
});

/** The search over the agent's page, and which commands it has for a word. */
const find = async (word: string) => {
  await page.show(() => <Palette here={w()} projectId="p_shop" onClose={() => {}} onNew={() => {}} />);
  await page.type(page.get(".palette input"), word);
  return page.all("#palette-list [role=option]").map((e) => `${e.querySelector("b")!.textContent}: ${e.querySelector("small")?.textContent}`).filter((t) => /^(Run|Type) /.test(t));
};

test("the search runs a command in a new shell, whose tab opens for it", async () => {
  expect(await find("bun")).toEqual(["Run test: bun test", "Run lint: bun run lint"]);
  await page.click(page.button("Run lint"));
  await page.pass(0);
  // The tab does it as soon as it is there.
  expect(did).toEqual(["/w/w_dark/shell"]);
  await page.show(() => tab());
  expect(did.slice(1)).toEqual([["command.run", { id: "c_lint", workspaceId: "w_dark" }], "/w/w_dark/shell/shell-new"]);
});

test("with a shell in front the search can type a command into it as well", async () => {
  w().terminals.push(shell());
  shellInFront.set("shell-w_dark");
  expect(await find("lint")).toEqual(["Run lint: bun run lint", "Type lint in the shell in front: Without pressing Enter"]);
  await page.click(page.button("Type lint in the shell in front"));
  await page.pass(0);
  // The tab takes it with the shell it was for, whatever is in front by then.
  await page.show(() => tab());
  expect(did).toEqual(["/w/w_dark/shell/shell-w_dark", ["command.run", { id: "c_lint", workspaceId: "w_dark", terminal: "shell-w_dark" }]]);
});
