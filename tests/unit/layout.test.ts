import { expect, test } from "bun:test";
import type { TerminalInfo } from "../../src/shared/types.ts";
import { activate, changesTab, close, empty, fileTab, focused, groups, type Layout, type Node, move, open, openView, reconcile, resize, restore } from "../../src/web/layout.ts";

const term = (id: string, kind: TerminalInfo["kind"] = "shell"): TerminalInfo => ({ id, n: 1, title: id, kind, cols: 80, rows: 24, running: true });
/** "[a* b | c*]" : groups in order, the active tab with a star. */
const show = (n: Node): string => (n.type === "group" ? n.tabs.map((t) => t.id.replace(/^t:/, "") + (t.id === n.active ? "*" : "")).join(" ") : `[${show(n.a)} ${n.dir === "row" ? "|" : "/"} ${show(n.b)}]`);
const start = () => reconcile(empty(), [term("agent-1", "agent"), term("sh")]);

test("terminals become tabs, the agent first and in front", () => {
  expect(show(start().root)).toBe("agent-1* sh");
  expect(show(reconcile(empty(), [term("sh"), term("agent-1", "agent")]).root)).toBe("agent-1* sh");
});

test("changes open beside the agent, and files next to the changes", () => {
  let l = open(start(), changesTab, "beside");
  expect(show(l.root)).toBe("[agent-1* sh | changes*]");
  l = activate(l, groups(l.root)[0]!.id);
  l = open(l, fileTab("a.ts"), "beside");
  expect(show(l.root)).toBe("[agent-1* sh | changes f:a.ts*]");
  l = open(l, changesTab, "beside");
  expect(show(l.root)).toBe("[agent-1* sh | changes* f:a.ts]");
  expect(focused(l).active).toBe("changes");
});

test("with a shell beside the agent already, there's no third column", () => {
  let l = start();
  l = move(l, "t:sh", l.focus, "right");
  expect(show(open(l, fileTab("a.ts"), "beside").root)).toBe("[agent-1* | sh f:a.ts*]");
});

test("closing gives the room back, and never leaves nothing", () => {
  let l = open(start(), changesTab, "beside");
  l = close(l, "changes");
  expect(show(l.root)).toBe("agent-1* sh");
  l = close(close(l, "t:agent-1"), "t:sh");
  expect(l.root).toMatchObject({ type: "group", tabs: [] });
  expect(show(open(l, changesTab, "beside").root)).toBe("changes*");
});

test("closing the tab in front shows its neighbour", () => {
  let l = open(open(start(), fileTab("a")), fileTab("b"));
  l = activate(l, l.focus, "f:a");
  expect(show(close(l, "f:a").root)).toBe("agent-1 sh f:b*");
  expect(show(close(activate(l, l.focus, "f:b"), "f:b").root)).toBe("agent-1 sh f:a*");
});

test("moving: within a group, to another, and to an edge", () => {
  const l = start();
  const g = l.focus;
  expect(show(move(l, "t:agent-1", g, 2).root)).toBe("sh agent-1*");
  expect(show(move(l, "t:sh", g, 0).root)).toBe("sh* agent-1");
  const split = move(l, "t:sh", g, "bottom");
  expect(show(split.root)).toBe("[agent-1* / sh*]");
  const [top, bottom] = groups(split.root);
  expect(show(move(split, "t:sh", top!.id, 0).root)).toBe("sh* agent-1");
  // The only tab of a group, dropped on that group's edge.
  expect(move(split, "t:sh", bottom!.id, "left")).toBe(split);
  expect(show(move(split, "t:agent-1", bottom!.id, "left").root)).toBe("[agent-1* | sh*]");
});

test("a restarted agent keeps its place; a new shell doesn't take the screen", () => {
  let l: Layout = open(start(), changesTab, "beside");
  l = reconcile(l, [term("sh"), term("agent-2", "agent")]);
  expect(show(l.root)).toBe("[agent-2* sh | changes*]");
  l = reconcile(l, [term("sh"), term("agent-2", "agent"), term("sh2")]);
  expect(show(l.root)).toBe("[agent-2* sh sh2 | changes*]");
  expect(focused(l).active).toBe("changes");
  expect(reconcile(l, [term("sh"), term("agent-2", "agent"), term("sh2")])).toEqual(l);
});

test("sizes stay usable, and layouts survive storage", () => {
  const l = open(start(), changesTab, "beside");
  const id = (l.root as { id: string }).id;
  expect(resize(l, id, 0.01).root).toMatchObject({ ratio: 0.15 });
  expect(resize(l, id, 0.6).root).toMatchObject({ ratio: 0.6 });
  expect(JSON.parse(JSON.stringify(l))).toEqual(l);
});

test("the chat takes the place of the agent's terminal, and the other views go beside it", () => {
  let l = openView(start(), "timeline", "agent-1");
  expect(show(l.root)).toBe("[agent-1* sh | timeline*]");
  l = openView(l, "chat", "agent-1");
  expect(show(l.root)).toBe("[agent-1 sh chat* | timeline*]");
  // The chat is watched like a terminal, so nothing is put on top of it.
  l = openView(l, "tests", "agent-1");
  expect(show(l.root)).toBe("[agent-1 sh chat* | timeline tests*]");
});

test("there is one of each view: asked for again, it only comes forward", () => {
  let l = openView(openView(start(), "chat", "agent-1"), "tests", "agent-1");
  l = move(l, "chat", groups(l.root)[1]!.id, 0);
  expect(show(l.root)).toBe("[agent-1 sh* | chat* tests]");
  l = openView(openView(l, "tests", "agent-1"), "chat", "agent-1");
  expect(show(l.root)).toBe("[agent-1 sh* | chat* tests]");
});

test("views stay when the terminals change", () => {
  const l = reconcile(openView(start(), "chat", "agent-1"), [term("agent-2", "agent")]);
  expect(groups(l.root).flatMap((g) => g.tabs.map((t) => t.id))).toContain("chat");
});

const stored = (l: Layout): unknown => JSON.parse(JSON.stringify(l));

test("a stored layout comes back as it was, those from before the views included", () => {
  const old = open(open(start(), changesTab, "beside"), fileTab("a.ts"), "beside");
  expect(restore(stored(old))).toEqual(old);
  const now = openView(openView(old, "chat", "agent-1"), "tests", "agent-1");
  expect(restore(stored(now))).toEqual(now);
});

test("a tab of a kind that isn't known is left out, and its group with it if nothing else is there", () => {
  const l = open(start(), changesTab, "beside");
  const [left, right] = groups(l.root);
  const odd = { id: "map", kind: "map" };
  const mixed = stored(l) as Layout;
  (groups(mixed.root)[0]!.tabs as unknown[]).push(odd);
  groups(mixed.root)[0]!.active = "map";
  expect(show(restore(mixed).root)).toBe("[agent-1* sh | changes*]");
  const alone = stored(l) as Layout;
  Object.assign(groups(alone.root)[1]!, { tabs: [odd], active: "map" });
  const back = restore(alone);
  expect(show(back.root)).toBe("agent-1* sh");
  // It had the focus, which goes to one that is there.
  expect(right!.id).toBe(alone.focus);
  expect(back.focus).toBe(left!.id);
});

test("what isn't a layout is a new one", () => {
  for (const odd of [undefined, null, 1, "x", {}, { root: {} }, { root: { type: "group", id: "g" } }, { root: { type: "split", a: null, b: null } }]) {
    const l = restore(odd);
    expect(groups(l.root).flatMap((g) => g.tabs)).toEqual([]);
    expect(show(open(l, changesTab).root)).toBe("changes*");
  }
});
