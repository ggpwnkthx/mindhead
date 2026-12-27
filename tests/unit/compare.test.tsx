import { standIn } from "./fake-store.ts";
import { afterEach, describe, expect, test } from "bun:test";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { comparisonFixture } from "../../src/demo/compare.ts";
import { unified } from "../../src/demo/diff.ts";
import { WORK } from "../../src/demo/code.ts";
import { against as versions, between } from "../../src/core/against.ts";
import { parseDiff } from "../../src/web/diff.ts";
import { against, lines, match, patches, suggestions, union, type Edit } from "../../src/web/views/compare/data.ts";
import { parseRoute } from "../../src/web/route.ts";
import { act } from "react";
import { withView } from "./view-dom.ts";

const { state, search } = comparisonFixture();
const agents = state.workspaces.filter(w => w.projectId === "p_shop" && !w.archivedAt);

test("prompt and orchestrator suggestions leave out one-offs and unassigned tasks", () => {
  const groups = suggestions(agents, state.tasks);
  expect(groups.find(g => g.label.startsWith("Same prompt"))?.ids).toEqual(search.map(w => w.id));
  const tasks = groups.find(g => g.label.startsWith("Tasks"))!;
  expect(tasks.ids).toContain("w_inventory");
  expect(tasks.ids).not.toContain("w_search_codex");
  expect(suggestions([search[0]!, { ...search[1]!, prompt: " " }], [])).toEqual([]);
});

test("common files first, then frequency and path, with gaps in place", () => {
  const files = (paths: string[]) => patches(unified(paths.map(path => ({ path, after: "ok\n" }))));
  const rows = union([files(["z", "b", "c"]), files(["z", "a", "b"]), files(["z"])]);
  expect(rows.map(r => r.path)).toEqual(["z", "b", "a", "c"]);
  expect(rows[2]!.files.map(f => f?.additions)).toEqual([undefined, 1, undefined]);
});

const patch = (after?: string, before?: string) => patches(unified([{ path: "a", before, after }]))[0]!;
test("direct edits transform A into B, including shared context and repeated lines", () => {
  for (const before of [undefined, "a\nb\nc\n"]) {
    const a = patch("a\na\nc\n", before), b = patch("a\nb\nb\nc\n", before);
    const result = against(a, b);
    if (typeof result === "string") throw Error(result);
    expect(result.filter(l => l.sign !== "@" && l.sign !== "+").map(l => l.text)).toEqual(["a", "a", "c"]);
    expect(result.filter(l => l.sign !== "@" && l.sign !== "-").map(l => l.text)).toEqual(["a", "b", "b", "c"]);
    expect(against(a, a)).toEqual([]);
  }
  const files = search.map(w => patches(unified(WORK[w.id]!.changes))[0]);
  expect(Array.isArray(against(files[0], files[1]))).toBe(true);
});

test("refuse unknown, binary, partial, deleted, renamed and differently based results", () => {
  const a = patch("a\n");
  for (const b of [undefined, { ...a, binary: true }, patch(undefined, "a\n"), { ...a, status: "renamed" as const },
    patches(unified([{ path: "a", after: "test\n" }]), true)[0],
    patches(unified([{ path: "a", after: "test\n" }]) + "\\ No newline at end of file\n")[0]]) {
    expect(typeof against(a, b)).toBe("string");
  }
  const incomplete = unified([{ path: "a", after: "a\nb\n" }]).replace("+b\n", "");
  expect(typeof against(a, patches(incomplete)[0])).toBe("string");
  expect(typeof against(a, patch("a".repeat(2100) + "\n"))).toBe("string");
  expect(typeof against(a, a, false)).toBe("string");
  expect(typeof against(patch("a\n", "old\n"), patch("b\n", "different\n"))).toBe("string");
});

let address = "";
let app = state;
let toasts: { text: string; action?: { label: string } }[] = [];
let archived: string[] = [];
/** One that the server won't archive. */
let refuses = "";
standIn({
  toast: (text: string, opts: { action?: { label: string } } = {}) => { toasts.push({ text, ...opts }); },
  attempt: async (job: () => Promise<unknown>) => { try { return { ok: true, value: await job() }; } catch { return { ok: false }; } },
  useApp: () => app, useRoute: () => parseRoute(address), replace: (to: string) => { address = "#" + to; },
  rpc: async (method: string, p: { id: string; archived?: boolean }) => {
    if (method === "workspace.archive" && p.id === refuses) throw new Error("busy");
    if (method === "workspace.archive") archived.push(p.id);
    if (method === "workspace.archive") app = { ...app, workspaces: app.workspaces.map(w => w.id === p.id ? { ...w, archivedAt: p.archived === false ? undefined : 1 } : w) };
    // What the page reads about the agents never arrives: nothing here looks at it.
    return method === "workspace.archive" ? {} : new Promise(() => {});
  },
});
const { Compare, groupsOf, openingAt, replaceAgent } = await import("../../src/web/views/compare.tsx");
const { Act } = await import("../../src/web/ui.tsx");

/** The page at an address with these agents in it. */
function linked(...ids: string[]) {
  address = ["#/p/p_shop/compare", ...ids].join("/");
  return renderToStaticMarkup(<Compare projectId="p_shop" />);
}

test("the linked comparison renders the demo, including only known tests and independent failures", () => {
  search[1]!.agent.message = "<img onerror=bad>" + "x".repeat(5000);
  search[2]!.base = "different";
  const html = linked(...search.map(w => w.id), "w_email");
  for (const w of search) expect(html).toContain(w.name);
  for (const text of ["8 passed", "different bases", "&lt;img onerror=bad&gt;", "Reading changes", "Live changes are unavailable", "Keep this one"]) expect(html).toContain(text);
  expect(html).not.toContain("x".repeat(4001));
});

test("agents at one task are compared though each has its own branch in it", () => {
  const each = search.slice(0, 2).map((w) => ({ ...w, asked: "Fix it on {{branch}}", prompt: `Fix it on ${w.branch}` }));
  expect(groupsOf(each, []).best?.ids).toEqual(each.map((w) => w.id));
});

test("Compare starts with attempts at the same prompt", () => {
  const html = linked();
  const heading = html.split("<thead>")[1]!.split("</thead>")[0]!;
  for (const w of search) expect(heading).toContain(w.name);
  expect(heading).not.toContain("checkout-ui");
});

test("an incomplete comparison keeps the survivor without offering actions on substitutes", () => {
  const html = linked("w_banner", "w_checkout", "w_gone");
  expect(html).toContain("sale-banner");
  expect(html).toContain("archived");
  expect(html).toContain("w_gone");
  expect(html).toContain("checkout-ui");
  expect(html).not.toContain("Keep this one");
  expect(html).not.toContain("Suggestions");
  expect(linked("w_gone")).not.toContain("Keep this one");
});

test("the first four are compared and the rest accounted for", () => {
  const html = linked("w_checkout", "w_payments", "w_inventory", "w_dark", "w_email");
  expect(html).toContain("1 agent left out");
  expect(html.match(/Keep this one/g)).toHaveLength(4);
  expect(html.split("<thead>")[1]!.split("</thead>")[0]).not.toContain("email-receipts");
});

test("an agent that is still being made can't be archived, so no other one can be kept over it", () => {
  app = comparisonFixture().state;
  app.workspaces = app.workspaces.map(w => w.id === search[1]!.id ? { ...w, state: "creating" as const } : w);
  const row = linked(...search.map(w => w.id)).split('<th scope="row">Actions</th>')[1]!.split("</tr>")[0]!;
  const off = [...row.matchAll(/<td>(.*?)<\/td>/g)].map(([, cell]) => [...cell!.matchAll(/<button[^>]*?disabled=""[^>]*>(?:<[^>]*>)*([^<]+)/g)].map(m => m[1]));
  expect(off).toEqual([["Keep this one"], ["Archive"], ["Keep this one"]]);
  app = state;
});

test("changing one phone slot keeps other pairs and can swap with an omitted agent", () => {
  expect(replaceAgent(["a", "b", "c"], 0, "d")).toEqual(["d", "b", "c"]);
  expect(replaceAgent(["a", "b", "c", "d", "e"], 2, "e")).toEqual(["a", "b", "e", "d", "c"]);
});

type Props = { children?: ReactNode; [name: string]: unknown };
function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as ReactElement<Props>;
  return [el, ...elements(el.props.children)];
}
/** What a component gives on its first drawing, with its handlers. */
function drawn(component: () => ReactNode): ReactElement<Props>[] {
  let all: ReactElement<Props>[] = [];
  const Probe = () => { const node = component(); all = elements(node); return node; };
  renderToStaticMarkup(<Probe />);
  return all;
}
const drawnPage = () => drawn(() => Compare({ projectId: "p_shop" }));
/** The page as it is now, at the address it is at. */
const now = () => renderToStaticMarkup(<Compare projectId="p_shop" />);
const ids = search.map(w => w.id);
afterEach(() => { app = state; refuses = ""; toasts = []; archived = []; });

describe("asked before Compare archives", () => {
  type Win = Window & typeof globalThis;
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  /** The button with these words, in the column of one of the three. */
  const press = (win: Win, words: string, column: number) => click([...win.document.querySelectorAll("table[aria-label='Agent summary'] button")].filter(b => b.textContent === words)[column]!);
  const question = (win: Win) => { const all = win.document.querySelectorAll("dialog"); expect(all).toHaveLength(1); return all[0]!; };
  const said = (win: Win) => [...question(win).querySelectorAll("p")].map(p => p.textContent);
  const confirm = (win: Win) => click([...question(win).querySelectorAll("button")].find(b => b.textContent!.startsWith("Archive "))!);
  const on = async (check: (win: Win) => Promise<void>) => {
    app = comparisonFixture().state;
    linked(...ids);
    await withView(<Compare projectId="p_shop" />, async (_, win) => check(win));
  };

  test("one that is in a turn: it is said that the turn is cut short", () => on(async win => {
    await press(win, "Archive", 1);
    expect(said(win)[0]).toBe("It is in the middle of a turn, which is cut short.");
    await confirm(win);
    expect(archived).toEqual(["w_search_codex"]);
    expect(win.document.querySelector("dialog")).toBeNull();
    expect(toasts.map(t => t.text)).toEqual(["search-codex is archived"]);
  }));

  test("one that isn't: nothing is said of a turn", () => on(async win => {
    await press(win, "Archive", 0);
    expect(said(win).join()).not.toContain("turn");
  }));

  test("keeping one names those whose turn is cut short, asks once, and gives one notice, on the page", () => on(async win => {
    await press(win, "Keep this one", 0);
    expect(said(win)[0]).toBe("search-codex is in the middle of a turn, which is cut short.");
    await confirm(win);
    expect(archived).toEqual(["w_search_codex", "w_search_opencode"]);
    expect(win.document.querySelector("dialog")).toBeNull();
    expect(toasts).toEqual([]);
    expect(win.document.body.textContent).toContain("Kept search-claude. Archived search-codex and search-opencode.");
  }));

  test("keeping the one that is in a turn cuts nothing short", () => on(async win => {
    await press(win, "Keep this one", 1);
    expect(said(win).join()).not.toContain("turn");
  }));

  test("when one of them can't be archived, those that went have a notice with Undo", () => on(async win => {
    refuses = "w_search_opencode";
    await press(win, "Keep this one", 0);
    await confirm(win);
    expect(toasts).toMatchObject([{ text: "search-codex is archived", action: { label: "Undo" } }]);
    expect(win.document.body.textContent).not.toContain("Kept search-claude");
  }));
});

describe("after keeping one", () => {
  async function keepFirst() {
    const { agents, keep } = drawnPage().find(e => e.props.keep)!.props as { agents: typeof search; keep(w: unknown, others: unknown[]): Promise<void> };
    await keep(agents[0], agents.slice(1));
  }

  for (const [name, start] of [["without agents in the address", []], ["with agents in the address", ids]] as const) test(name, async () => {
    app = comparisonFixture().state;
    linked(...start);
    await keepFirst();
    const html = now();
    expect(address).toBe("#/p/p_shop/compare/" + ids.join("/"));
    expect(html).toContain("Kept search-claude. Archived search-codex and search-opencode.");
    for (const next of ["Undo", "Open its changes", "Publish", "Open agent", "#/w/w_search_claude/changes"]) expect(html).toContain(next);
    for (const other of ["Keep this one", "checkout-ui", "payments", "inventory-sync", "email-receipts"]) expect(html).not.toContain(other);

    const kept = drawnPage().find(e => e.props.archived)!;
    const undo = drawn(() => (kept.type as (p: Props) => ReactNode)(kept.props)).flatMap(e => elements(e.props.actions as ReactNode)).find(e => e.type === Act)!;
    await (undo.props.run as () => Promise<unknown>)();
    const back = now();
    expect(back).not.toContain("Kept search-claude");
    expect(back.match(/Keep this one/g)).toHaveLength(3);
    for (const w of search) expect(back.split("<thead>")[1]!.split("</thead>")[0]).toContain(w.name);
  });

  test("an agent that was left out for want of room doesn't take the place of the others", async () => {
    app = comparisonFixture().state;
    linked(...ids, "w_checkout", "w_payments");
    await keepFirst();
    expect(now()).toContain("Kept search-claude. Archived search-codex, search-opencode and checkout-ui.");
    expect(now()).not.toContain("Keep this one");
  });

  test("the tab settles its group in the address when it opens, and only then", () => {
    const best = (list: typeof agents) => groupsOf(list, state.tasks).best?.ids;
    expect(openingAt(parseRoute("#/p/p_shop/compare"), "p_shop", best(agents))).toBe("/p/p_shop/compare/" + ids.join("/"));
    for (const at of ["#/p/p_shop/compare/w_checkout", "#/p/p_shop/board", "#/p/p_atlas/compare", "#/w/w_dark"]) expect(openingAt(parseRoute(at), "p_shop", best(agents))).toBeUndefined();
    expect(best(agents.filter(w => !ids.includes(w.id)))).toBeUndefined();
  });

  test("without a shared task nothing is compared, and the page says how to go on", () => {
    app = { ...state, workspaces: state.workspaces.filter(w => !ids.includes(w.id)) };
    const html = linked();
    for (const text of ["Nothing to compare yet", "Choose agents", "Several to compare"]) expect(html).toContain(text);
    expect(html).not.toContain("Keep this one");
    expect(html).not.toContain("<table");
  });
});

describe("A against B", () => {
  const side = (name: string, text: string, truncated = false) => ({ name, files: patches(text), truncated });
  const none = side("codex", "");
  test("an empty addition has only its notice", () => {
    const added = side("claude", "diff --git a/a b/a\nnew file mode 100644\nindex 0000000..e69de29\n");
    expect(match("a", added, none, true)).toEqual({ words: "Only claude added this file." });
  });
  const base = "one\ntwo\nthree\nfour\n";
  const edited = (name: string, after?: string, before: string | undefined = base) => side(name, unified([{ path: "a", before, after }]));
  const rename = (name: string) => side(name, "diff --git a/a b/b\nsimilarity index 100%\nrename from a\nrename to b\n");
  /** The text that is left without one kind of line. */
  const without = (sign: "+" | "-", edits: Edit[]) => edits.filter(l => l.sign !== "@" && l.sign !== sign).map(l => l.text + "\n").join("");

  test("edits one line apart are compared from the files", async () => {
    const files: Record<string, string> = { a: base.replace("one", "ONE"), b: base.replace("three", "THREE") };
    expect(match("a", edited("claude", files.a), edited("codex", files.b), true)).toEqual({ words: undefined, read: true });
    const { text, truncated } = await versions(async id => ({ data: Buffer.from(files[id]!).toString("base64") }), "a", "b");
    const edits = lines(parseDiff(text)[0]!);
    expect(truncated).toBe(false);
    expect(edits.filter(l => l.sign === "-").map(l => l.text)).toEqual(["ONE", "three"]);
    expect(edits.filter(l => l.sign === "+").map(l => l.text)).toEqual(["one", "THREE"]);
    expect(without("+", edits)).toBe(files.a!);
    expect(without("-", edits)).toBe(files.b!);
  });

  test("the same text has no diff, binary files say so, and what can't be read is an error or too large", async () => {
    const bytes = (text: string) => Buffer.from(text);
    expect(await between(bytes("a\n"), bytes("a\n"))).toEqual({ text: "", truncated: false });
    expect(parseDiff((await between(bytes("a\n"), bytes("a\0b"))).text)[0]!.binary).toBe(true);
    const failing = (why: string) => versions(async () => { throw new Error(why); }, "a", "b");
    expect(await failing("the file is too large to show (30 MB)")).toMatchObject({ tooLarge: true });
    await expect(failing("ENOENT: no such file")).rejects.toThrow("ENOENT");
  });

  test("a file that one agent changed is compared with the base, whichever side it is on", () => {
    const after = base.replace("two", "2");
    const claude = edited("claude", after);
    const left = match("a", claude, none, true), right = match("a", none, claude, true);
    for (const m of [left, right]) expect(m.words).toStartWith("Only claude changed this file.");
    expect([without("+", left.edits!), without("-", left.edits!)]).toEqual([after, base]);
    expect([without("+", right.edits!), without("-", right.edits!)]).toEqual([base, after]);
    // What is taken away comes first, as in every diff.
    expect(left.edits!.filter(l => "+-".includes(l.sign)).map(l => l.sign)).toEqual(["-", "+"]);
    expect(match("a", side("claude", unified([{ path: "a", after }])), none, true).words).toBe("Only claude added this file.");
  });

  test("deleted, renamed and binary files are said in words", () => {
    const words = (a: ReturnType<typeof side>, b: ReturnType<typeof side>, path = "a") => {
      const m = match(path, a, b, true);
      expect(m.read ?? m.edits).toBeUndefined();
      return m.words;
    };
    const codex = edited("codex", base.replace("two", "2"));
    expect(words(edited("claude"), codex)).toBe("claude deleted this file. codex changed this file.");
    expect(words(none, edited("claude"))).toBe("codex didn't change it. claude deleted this file.");
    expect(words(edited("claude"), edited("codex"))).toBe("Both agents deleted this file.");
    // The one that renamed it has no change under the old name.
    expect(words(rename("claude"), codex)).toBe("claude renamed this file to b. codex changed this file.");
    expect(words(rename("claude"), codex, "b")).toBe("claude renamed a to this name. codex still has it as a.");
    expect(words(side("claude", "diff --git a/a b/a\nindex 1..2 100644\nBinary files a/a and b/a differ\n"), codex)).toBe("claude's version is a binary file. codex changed this file.");
    expect(words(side("claude", "diff --git a/a b/a\nnew file mode 120000\n--- /dev/null\n+++ b/a\n@@ -0,0 +1 @@\n+to\n"), codex)).toContain("link");
  });

  test("another base and a part of the changes are refused with the reason", () => {
    const claude = edited("claude", "x\n");
    expect(match("a", claude, edited("codex", "y\n"), false)).toEqual({ words: "claude and codex didn't start from the same known commit, so their versions can't be compared directly." });
    expect(match("a", claude, { ...none, truncated: true }, true)).toEqual({ words: expect.stringContaining("Only part of the changes arrived") });
  });
});

describe("the task and the links", () => {
  test("the shared task is there in full, once", () => {
    app = comparisonFixture().state;
    const task = "Add search. " + "Match every word of the query. ".repeat(20) + "The end.";
    app.workspaces = app.workspaces.map(w => ids.includes(w.id) ? { ...w, prompt: task } : w);
    const html = linked(...ids);
    expect(html.split(task)).toHaveLength(2);
    expect(html).toContain("Show all");
    expect(html).not.toContain("different tasks");
  });

  test("different tasks are said to be different, and each is shown when asked for", () => {
    const html = linked("w_checkout", "w_payments");
    expect(html).toContain("These agents were given different tasks.");
    expect(html).toContain("Show the tasks");
    expect(html).not.toContain("Build the checkout form on top of the cart API.");
  });

  test("tests and changes lead to the agent's tabs", () => {
    app = comparisonFixture().state;
    const html = linked(...ids);
    const row = (label: string) => html.split(`<th scope="row">${label}</th>`)[1]!.split("</tr>")[0]!;
    for (const id of ids) {
      expect(row("Tests")).toContain(`href="#/w/${id}/tests"`);
      expect(row("Changes")).toContain(`href="#/w/${id}/changes"`);
    }
    expect(row("Tests")).toMatch(/<a href="#\/w\/w_search_claude\/tests">.*8 passed/);
  });
});
