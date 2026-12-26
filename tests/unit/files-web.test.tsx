import { standIn } from "./fake-store.ts";
import { expect, test } from "bun:test";
import type { Workspace } from "../../src/shared/types.ts";

// The state and the server are stand-ins. The editor wants a browser, so what is drawn here is all but the text of a file.
let narrow = false;
standIn({ useApp: () => ({ forwards: [], projects: [], workspaces: [], commands: [] }), useNarrow: () => narrow });

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { keepUnsaved, changedOnDisk } = await import("../../src/web/files.tsx");
const { AgentFiles } = await import("../../src/web/agent/files.tsx");
const { AgentShell } = await import("../../src/web/agent/shell.tsx");
const { AgentPreview } = await import("../../src/web/agent/preview.tsx");

const w = (over: object = {}) => ({ id: "w1", projectId: "p1", name: "api", state: "running", terminals: [], ports: [], ...over }) as unknown as Workspace;
const tab = (over: object = {}) => ({ w: w(), rest: [] as string[], visit: 0, repo: {} as never, blocked: { list: [], look: () => {} }, ...over });
const plain = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "");

test("a file with something unsaved offers to save it, until it is saved", () => {
  const show = () => plain(renderToStaticMarkup(<AgentFiles {...tab({ rest: ["src/a.ts:12"] })} />));
  expect(show()).not.toContain(">Save</button>");
  keepUnsaved("w1", "src/a.ts", { text: "typed", base: "original" });
  expect(show()).toContain(">Save</button>");
  expect(show()).toContain(">Discard</button>");
  // Another workspace's file of the same name has nothing to do with it.
  expect(plain(renderToStaticMarkup(<AgentFiles {...tab({ w: w({ id: "w2" }), rest: ["src/a.ts"] })} />))).not.toContain(">Save</button>");
  keepUnsaved("w1", "src/a.ts", undefined);
  expect(show()).not.toContain(">Save</button>");
});

test("without a file there is the tree, and with one the way back to all of them", () => {
  expect(renderToStaticMarkup(<AgentFiles {...tab()} />)).toContain("No file is open");
  expect(renderToStaticMarkup(<AgentFiles {...tab({ rest: ["README.md"] })} />)).toContain('href="#/w/w1/files"');
});

const setup = { id: "setup-w1", kind: "setup", title: "Setup", running: false, exitCode: 1 };
const shell = { id: "shell-w1", kind: "shell", title: "Shell", running: true };
const agent = { id: "agent-w1", kind: "agent", title: "Agent", running: true };

test("a setup that failed is a tab of the shells, with its sign, and the agent's own terminal is not", () => {
  const html = renderToStaticMarkup(<AgentShell {...tab({ w: w({ terminals: [agent, setup, shell] }), rest: ["setup-w1"] })} />);
  expect(html).toContain('href="#/w/w1/shell/setup-w1"');
  expect(html).toContain('aria-label="Failed"');
  expect(html).toContain("Exit 1");
  expect(html).not.toContain("shell/agent-w1");
});

test("on a phone the shells are picked from a menu", () => {
  narrow = true;
  const html = renderToStaticMarkup(<AgentShell {...tab({ w: w({ terminals: [shell] }) })} />);
  narrow = false;
  expect(html).toContain('aria-label="Terminal: Shell"');
});

test("with nothing listening the preview says what will show up, and a database has Connect", () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { hostname: "localhost" }, configurable: true });
  try {
    expect(renderToStaticMarkup(<AgentPreview {...tab()} />)).toContain("shows up here");
    const db = renderToStaticMarkup(<AgentPreview {...tab({ w: w({ ports: [{ port: 5432, loopback: false, by: "postgres" }] }), rest: ["5432"] })} />);
    expect(db).toContain(">Connect</button>");
    expect(db).not.toContain("<iframe");
  } finally {
    if (before) Object.defineProperty(globalThis, "location", before);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

test("only a third version on disk needs a decision", () => {
  const draft = { base: "original", text: "mine" };
  expect(changedOnDisk(draft, "original")).toBe(false);
  expect(changedOnDisk(draft, "mine")).toBe(false);
  expect(changedOnDisk(draft, "")).toBe(true);
  expect(changedOnDisk(draft, null)).toBe(true);
  expect(changedOnDisk({ ...draft, text: "still editing" }, "theirs")).toBe(true);
});
