/** How a workspace's tabs are arranged: groups of tabs, split as often as wanted. Plain data, so it can be stored and tested. */

import type { SearchHit, TerminalInfo } from "../shared/types.ts";

export const VIEW_KINDS = ["chat", "timeline", "tests"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

export type Tab =
  | { id: string; kind: "terminal"; terminal: string }
  | { id: "changes"; kind: "changes" }
  /** The views of the agent's own work. There is one of each. */
  | { id: ViewKind; kind: ViewKind }
  | { id: string; kind: "file"; path: string }
  | { id: string; kind: "port"; port: number }
  | { id: string; kind: "passage"; hit: SearchHit };

export interface Group { type: "group"; id: string; tabs: Tab[]; active?: string }
export interface Split { type: "split"; id: string; dir: "row" | "column"; ratio: number; a: Node; b: Node }
export type Node = Group | Split;
export interface Layout { root: Node; focus: string }
export type Edge = "left" | "right" | "top" | "bottom";

let counter = 0;
const newId = (kind: string) => `${kind}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const terminalTab = (id: string): Tab => ({ id: `t:${id}`, kind: "terminal", terminal: id });
export const changesTab: Tab = { id: "changes", kind: "changes" };
export const viewTab = (kind: ViewKind): Tab => ({ id: kind, kind });
export const fileTab = (path: string): Tab => ({ id: `f:${path}`, kind: "file", path });
export const portTab = (port: number): Tab => ({ id: `p:${port}`, kind: "port", port });

/** Short and steady, so that the same hit is the same tab. */
function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Something that was found in a conversation, shown next to the agent. */
export const passageTab = (hit: SearchHit): Tab => ({ id: `q:${hit.workspaceId}:${hit.at ?? 0}:${hash(hit.snippet.map((p) => p.text).join(""))}`, kind: "passage", hit });

export function empty(): Layout {
  const group: Group = { type: "group", id: newId("g"), tabs: [] };
  return { root: group, focus: group.id };
}

export function groups(node: Node): Group[] {
  return node.type === "group" ? [node] : [...groups(node.a), ...groups(node.b)];
}

export const groupOf = (layout: Layout, tabId: string) => groups(layout.root).find((g) => g.tabs.some((t) => t.id === tabId));
export const focused = (layout: Layout) => groups(layout.root).find((g) => g.id === layout.focus) ?? groups(layout.root)[0]!;

function mapGroup(node: Node, id: string, change: (g: Group) => Node | undefined): Node | undefined {
  if (node.type === "group") return node.id === id ? change(node) : node;
  const a = mapGroup(node.a, id, change);
  const b = mapGroup(node.b, id, change);
  // A side that is gone leaves its room to the other.
  if (!a) return b;
  if (!b) return a;
  return a === node.a && b === node.b ? node : { ...node, a, b };
}

function withRoot(layout: Layout, root: Node | undefined): Layout {
  if (!root) return empty();
  return { root, focus: groups(root).some((g) => g.id === layout.focus) ? layout.focus : groups(root)[0]!.id };
}

export function activate(layout: Layout, groupId: string, tabId?: string): Layout {
  return { root: mapGroup(layout.root, groupId, (g) => (tabId && g.active !== tabId ? { ...g, active: tabId } : g))!, focus: groupId };
}

function insert(layout: Layout, groupId: string, tab: Tab, index?: number): Layout {
  const root = mapGroup(layout.root, groupId, (g) => ({ ...g, tabs: g.tabs.toSpliced(index ?? g.tabs.length, 0, tab), active: tab.id }))!;
  return { root, focus: groupId };
}

/** Put a tab into a new group at a side of an existing one. */
export function splitOff(layout: Layout, groupId: string, tab: Tab, edge: Edge, ratio = 0.5): Layout {
  const fresh: Group = { type: "group", id: newId("g"), tabs: [tab], active: tab.id };
  const dir = edge === "left" || edge === "right" ? "row" : "column";
  const first = edge === "left" || edge === "top";
  const root = mapGroup(layout.root, groupId, (g) => ({ type: "split", id: newId("s"), dir, ratio, a: first ? fresh : g, b: first ? g : fresh }))!;
  return { root, focus: fresh.id };
}

/**
 * Show a tab. One that is open already is only brought forward. "beside"
 * means not on top of the terminal that is being watched: in a group next to
 * it, made if there is none.
 */
export function open(layout: Layout, tab: Tab, where: "here" | "beside" = "here"): Layout {
  const there = groupOf(layout, tab.id);
  if (there) return activate(layout, there.id, tab.id);
  const here = focused(layout);
  if (where === "here" || !here.tabs.length) return insert(layout, here.id, tab);
  const all = groups(layout.root);
  // The chat is the same conversation as the terminal, so it is watched just the same.
  const watched = (g: Group) => ["terminal", "chat"].includes(g.tabs.find((t) => t.id === g.active)?.kind ?? "");
  // One split is usually enough; a third column only comes when it's asked for.
  const beside = all.find((g) => !watched(g)) ?? all.find((g) => !g.tabs.some((t) => t.id.startsWith("t:agent-")));
  return beside ? insert(layout, beside.id, tab) : splitOff(layout, here.id, tab, "right", 0.46);
}

/** Show one of the agent's views: the chat in the place of the agent's terminal, the others beside it. `agent` is that terminal's id. */
export function openView(layout: Layout, kind: ViewKind, agent?: string): Layout {
  const home = kind === "chat" && agent && !groupOf(layout, kind) ? groupOf(layout, `t:${agent}`) : undefined;
  return open(home ? activate(layout, home.id) : layout, viewTab(kind), kind === "chat" ? "here" : "beside");
}

export function close(layout: Layout, tabId: string): Layout {
  const group = groupOf(layout, tabId);
  if (!group) return layout;
  const at = group.tabs.findIndex((t) => t.id === tabId);
  const tabs = group.tabs.toSpliced(at, 1);
  const active = group.active === tabId ? (tabs[at] ?? tabs[at - 1])?.id : group.active;
  return withRoot(layout, mapGroup(layout.root, group.id, (g) => (tabs.length || layout.root === group ? { ...g, tabs, active } : undefined)));
}

export function move(layout: Layout, tabId: string, to: string, at: number | Edge): Layout {
  const from = groupOf(layout, tabId);
  const tab = from?.tabs.find((t) => t.id === tabId);
  if (!from || !tab) return layout;
  if (typeof at !== "number") {
    // Splitting a group by its only tab changes nothing.
    if (from.id === to && from.tabs.length === 1) return layout;
    const split = splitOff(close(layout, tabId), to, tab, at);
    return split;
  }
  const old = from.tabs.indexOf(tab);
  const index = from.id === to && old < at ? at - 1 : at;
  if (from.id === to) return { root: mapGroup(layout.root, to, (g) => ({ ...g, tabs: g.tabs.toSpliced(old, 1).toSpliced(index, 0, tab), active: tabId }))!, focus: to };
  return insert(close(layout, tabId), to, tab, index);
}

export function resize(layout: Layout, splitId: string, ratio: number): Layout {
  const change = (node: Node): Node => (node.type === "group" ? node : node.id === splitId ? { ...node, ratio: Math.min(0.85, Math.max(0.15, ratio)) } : { ...node, a: change(node.a), b: change(node.b) });
  return { ...layout, root: change(layout.root) };
}

/** Make the tabs match the terminals there are: new ones appear, ended ones go. */
export function reconcile(layout: Layout, terminals: TerminalInfo[]): Layout {
  let next = layout;
  const alive = new Set(terminals.map((t) => `t:${t.id}`));
  const agent = terminals.findLast((t) => t.kind === "agent");
  for (const g of groups(layout.root)) {
    for (const t of g.tabs) {
      if (t.kind !== "terminal" || alive.has(t.id)) continue;
      // An agent that was started anew takes the place of the old one.
      if (t.terminal.startsWith("agent-") && agent && !groupOf(next, `t:${agent.id}`)) {
        const fresh = terminalTab(agent.id);
        next = { ...next, root: mapGroup(next.root, g.id, (x) => ({ ...x, tabs: x.tabs.map((y) => (y.id === t.id ? fresh : y)), active: x.active === t.id ? fresh.id : x.active }))! };
      } else next = close(next, t.id);
    }
  }
  for (const t of terminals) {
    if (groupOf(next, `t:${t.id}`)) continue;
    const focus = next.focus;
    const home = groups(next.root).find((g) => g.tabs.some((x) => x.kind === "terminal")) ?? focused(next);
    const before = home.active;
    next = insert(next, home.id, terminalTab(t.id), t.kind === "agent" ? 0 : undefined);
    // Somebody else's new shell shouldn't take the screen from the agent.
    if (t.kind !== "agent" && before) next = { ...activate(next, home.id, before), focus };
  }
  return next;
}

/**
 * A layout as it was stored, by this version or another one. A tab of a kind
 * that isn't known here is left out, and what isn't a layout at all is a new one.
 */
export function restore(stored: unknown): Layout {
  const layout = stored as Partial<Layout> | null | undefined;
  if (!layout?.root) return empty();
  const known = new Set<string>(["terminal", "changes", "file", "port", "passage", ...VIEW_KINDS]);
  try {
    const clean = (node: Node): Node | undefined => {
      if (node.type === "group") {
        const tabs = node.tabs.filter((t) => known.has(t.kind));
        if (tabs.length === node.tabs.length) return node;
        return tabs.length ? { ...node, tabs, active: tabs.some((t) => t.id === node.active) ? node.active : tabs[0]!.id } : undefined;
      }
      const [a, b] = [clean(node.a), clean(node.b)];
      return a && b ? { ...node, a, b } : (a ?? b);
    };
    return withRoot({ root: layout.root, focus: layout.focus ?? "" }, clean(layout.root));
  } catch {
    return empty();
  }
}
