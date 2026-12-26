/** Groups of tabs, split and sized as one likes. */

import { ArrowLeft, Bot, Columns2, Copy, ExternalLink, FileDiff as DiffIcon, FileText, Globe, Hammer, Play, Plus, RotateCw, Rows2, Search, SquareTerminal, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { forProject } from "../shared/snippets.ts";
import type { SavedCommand, TerminalInfo, Workspace } from "../shared/types.ts";
import { ChangesTab, type Diff, type useViewed } from "./changes.tsx";
import { FileTab } from "./files.tsx";
import { activate, close, type Edge, type Group, type Layout, move, type Node, open, changesTab, resize, splitOff, type Tab, terminalTab } from "./layout.ts";
import { AWAY, isHere } from "./ports.tsx";
import { commandItems, shellInFront } from "./snippets.tsx";
import { PassageTab } from "./search.tsx";
import { attempt, rpc, useApp } from "./store.ts";
import { TerminalPane } from "./terminal.tsx";
import { Button, copy, IconButton, type Item, keyName, Menu, MenuList, Resizer } from "./ui.tsx";
import "./workbench.css";
import "./views/preview.css";

export interface BenchProps {
  w: Workspace;
  layout: Layout;
  setLayout(change: (l: Layout) => Layout): void;
  diff?: Diff;
  diffError?: string;
  reloadDiff(): void;
  reveal?: { path: string; n: number };
  viewed: ReturnType<typeof useViewed>;
  openFile(path: string): void;
  newShell(edge?: Edge): void;
}

/** What is being dragged; the browser only lets one look at it on drop. */
let dragged: string | undefined;

export function Workbench(props: BenchProps) {
  return <div className="bench"><NodeView node={props.layout.root} {...props} /></div>;
}

function NodeView({ node, ...props }: BenchProps & { node: Node }) {
  const ref = useRef<HTMLDivElement>(null);
  if (node.type === "group") return <GroupView group={node} {...props} />;
  const { a, b, dir, ratio, id } = node;
  const size = () => (dir === "row" ? ref.current!.offsetWidth : ref.current!.offsetHeight);
  return (
    <div ref={ref} className={`split by-${dir}`} style={{ [dir === "row" ? "gridTemplateColumns" : "gridTemplateRows"]: `minmax(0, ${ratio}fr) 1px minmax(0, ${1 - ratio}fr)` }}>
      <NodeView key={keyOf(a)} node={a} {...props} />
      <Resizer dir={dir} label="Resize" onDrag={(px) => props.setLayout((l) => resize(l, id, (ratioOf(l.root, id) ?? 0.5) + px / size()))} />
      <NodeView key={keyOf(b)} node={b} {...props} />
    </div>
  );
}

const keyOf = (n: Node) => n.id;
function ratioOf(node: Node, id: string): number | undefined {
  return node.type === "group" ? undefined : node.id === id ? node.ratio : (ratioOf(node.a, id) ?? ratioOf(node.b, id));
}

export function tabLook(t: Tab, w: Workspace, harness: string | undefined): { icon: LucideIcon; title: string; info?: TerminalInfo } {
  switch (t.kind) {
    case "changes": return { icon: DiffIcon, title: "Changes" };
    case "file": return { icon: FileText, title: t.path.split("/").at(-1)! };
    case "port": return { icon: Globe, title: `:${t.port}` };
    case "passage": return { icon: Search, title: "Passage" };
  }
  const info = w.terminals.find((x) => x.id === t.terminal);
  return { icon: info?.kind === "agent" ? Bot : info?.kind === "setup" ? Hammer : SquareTerminal, title: info?.kind === "agent" ? (harness ?? info.title) : (info?.title ?? "Terminal"), info };
}

function GroupView({ group, ...p }: BenchProps & { group: Group }) {
  const { w, layout, setLayout } = p;
  const app = useApp();
  const harness = app.harnesses.find((h) => h.id === w.harness)?.name;
  const mine = forProject(app.commands, w.projectId);
  const [edge, setEdge] = useState<Edge | "middle">();
  const [slot, setSlot] = useState<number>();
  const [menu, setMenu] = useState<{ x: number; y: number; tab: Tab }>();
  const isFocused = layout.focus === group.id;
  // The shell that is in front in this group, if typing into it would work.
  const front = w.terminals.find((t) => t.kind === "shell" && t.running && group.tabs.some((x) => x.id === group.active && x.kind === "terminal" && x.terminal === t.id));
  // The search, which isn't in the tabs, types into the shell in front of the whole workspace.
  const inFront = isFocused ? front?.id : undefined;
  useEffect(() => {
    if (inFront === undefined) return;
    shellInFront.set(inFront);
    return () => shellInFront.set(undefined);
  }, [inFront, w.id]);

  /** Closing a tab closes a shell; the agent only leaves the screen. */
  const shut = (t: Tab) => {
    if (t.kind === "terminal") {
      const info = w.terminals.find((x) => x.id === t.terminal);
      if (info?.kind === "agent" && info.running) return;
      void attempt(() => rpc("terminal.close", { id: w.id, terminal: t.terminal }));
    }
    setLayout((l) => close(l, t.id));
  };
  const drop = (at: number | Edge) => {
    const id = dragged;
    dragged = undefined;
    setEdge(undefined);
    setSlot(undefined);
    if (id) setLayout((l) => move(l, id, group.id, at));
  };
  const overBody = (e: DragEvent<HTMLElement>) => {
    if (!dragged) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    const near = Math.min(x, 1 - x, y, 1 - y);
    setEdge(near > 0.28 ? "middle" : near === x ? "left" : near === 1 - x ? "right" : near === y ? "top" : "bottom");
  };

  return (
    <section className={`group ${isFocused ? "focused" : ""}`} onPointerDownCapture={() => { if (!isFocused) setLayout((l) => activate(l, group.id)); }}>
      <div className="tabs" role="tablist" onDragOver={(e) => { if (dragged) { e.preventDefault(); if ((e.target as Element).classList.contains("tabs")) setSlot(group.tabs.length); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node)) setSlot(undefined); }} onDrop={() => drop(slot ?? group.tabs.length)}>
        {group.tabs.map((t, i) => {
          const { icon: Icon, title, info } = tabLook(t, w, harness);
          const canClose = !(info?.kind === "agent" && info.running);
          return (
            <div
              key={t.id} className={`tab ${t.id === group.active ? "on" : ""} ${slot === i ? "slot" : ""} ${slot === i + 1 && i === group.tabs.length - 1 ? "slot-after" : ""}`}
              draggable onDragStart={(e) => { dragged = t.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", title); }} onDragEnd={() => { dragged = undefined; setSlot(undefined); }}
              onDragOver={(e) => { if (!dragged) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setSlot(e.clientX < b.left + b.width / 2 ? i : i + 1); }}
              onAuxClick={(e) => { if (e.button === 1 && canClose) shut(t); }}
              onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, tab: t }); }}
            >
              <button type="button" role="tab" aria-selected={t.id === group.active} title={t.kind === "file" ? t.path : undefined} onClick={() => setLayout((l) => activate(l, group.id, t.id))}>
                <Icon /><span>{title}</span>
                {t.kind === "changes" && !!w.changes?.files && <small>{w.changes.files}</small>}
                {info && !info.running && <small className={info.exitCode ? "bad" : ""}>{info.exitCode ? `exit ${info.exitCode}` : "ended"}</small>}
              </button>
              {canClose && <button type="button" className="x" aria-label={`Close ${title}`} onClick={() => shut(t)}><X /></button>}
            </div>
          );
        })}
        <Menu trigger={(m) => <IconButton icon={Plus} label="New tab" {...m} />} items={[
          { label: "Shell", note: "A terminal in the workspace", icon: SquareTerminal, keys: "Ctrl+`", run: () => { setLayout((l) => activate(l, group.id)); p.newShell(); } },
          { label: "Changes", note: "What the agent changed", icon: DiffIcon, run: () => setLayout((l) => open(activate(l, group.id), changesTab)) },
          ...(w.ports.length ? (["line", ...w.ports.map(({ port }): Item => ({ label: `Port ${port}`, note: "Preview what's running there", icon: Globe, run: () => setLayout((l) => open(activate(l, group.id), { id: `p:${port}`, kind: "port", port })) }))] satisfies Item[]) : []),
        ]} />
        <span className="grow" />
        {mine.length > 0 && <Menu align="end" trigger={(m) => <IconButton icon={Play} label="Saved commands" {...m} />} items={commandItems(mine, !!front, (c, where) => void runCommand(w, setLayout, c, where, { shell: front?.id }))} />}
        <IconButton icon={Columns2} label="Shell to the right" keys={keyName("D")} onClick={() => { setLayout((l) => activate(l, group.id)); p.newShell("right"); }} />
      </div>
      <div className="group-body" onDragOver={overBody} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node)) setEdge(undefined); }} onDrop={(e) => { if (dragged) { e.preventDefault(); drop(edge && edge !== "middle" ? edge : group.tabs.length); } }}>
        {group.tabs.map((t) => {
          const shown = t.id === group.active;
          if (t.kind === "terminal") return <TerminalPane key={t.id} workspace={w.id} terminal={t.terminal} shown={shown} focus={isFocused} onFocus={() => { if (!isFocused) setLayout((l) => activate(l, group.id)); }} />;
          if (t.kind === "file") return <FileTab key={t.id} w={w} path={t.path} shown={shown} />;
          if (t.kind === "port") return shown && <PortTab key={t.id} w={w} port={t.port} />;
          if (t.kind === "passage") return shown && <PassageTab key={t.id} hit={t.hit} />;
          return shown && <ChangesTab key={t.id} w={w} diff={p.diff} error={p.diffError} reload={p.reloadDiff} reveal={p.reveal} viewed={p.viewed} openFile={p.openFile} />;
        })}
        {!group.tabs.length && <div className="fill center"><Button icon={SquareTerminal} onClick={() => p.newShell()}>Open a shell</Button></div>}
        {edge && <div className={`drop-zone ${edge}`} />}
      </div>
      {menu && <MenuList at={menu} onClose={() => setMenu(undefined)} items={tabMenu(menu.tab, group, p, shut)} />}
    </section>
  );
}

function tabMenu(t: Tab, group: Group, p: BenchProps, shut: (t: Tab) => void): Item[] {
  const agent = t.kind === "terminal" && p.w.terminals.some((x) => x.id === t.terminal && x.kind === "agent" && x.running);
  const split = (edge: Edge) => p.setLayout((l) => (group.tabs.length > 1 ? move(l, t.id, group.id, edge) : l));
  return [
    { label: "New shell to the right", icon: SquareTerminal, run: () => { p.setLayout((l) => activate(l, group.id, t.id)); p.newShell("right"); } },
    { label: "New shell below", icon: SquareTerminal, run: () => { p.setLayout((l) => activate(l, group.id, t.id)); p.newShell("bottom"); } },
    "line",
    { label: "Move to the right", icon: Columns2, disabled: group.tabs.length < 2, run: () => split("right") },
    { label: "Move below", icon: Rows2, disabled: group.tabs.length < 2, run: () => split("bottom") },
    ...(t.kind === "file" ? [{ label: "Copy path", icon: Copy, run: () => void copy(t.path) }] : []),
    "line",
    { label: agent ? "Close (stop the agent first)" : "Close", icon: X, disabled: agent, run: () => shut(t) },
  ];
}

/** Something that listens in the workspace, seen through its link. */
export function PortTab({ w, port }: { w: Workspace; port: number }) {
  const forward = useApp().forwards.find((f) => f.workspaceId === w.id && f.port === port);
  const [turn, setTurn] = useState(0);
  const [path, setPath] = useState("/");
  const [error, setError] = useState<string>();
  useEffect(() => { if (!forward && isHere()) rpc("port.open", { id: w.id, port }).catch((e) => setError(String(e.message))); }, [w.id, port, forward]);
  // Another host name than Mindhead's own, so that it can't get at Mindhead's storage.
  const url = forward && `http://localhost:${forward.localPort}${path}`;
  if (error) return <div className="fill center"><p className="muted">{error}</p></div>;
  if (!isHere()) return <div className="fill center"><div className="nothing"><h3>Not from this computer</h3><p>{AWAY} Run Mindhead on this one as well and add the same host. It finds the agents that are there.</p></div></div>;
  return (
    <div className="port-tab">
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); const typed = String(new FormData(e.currentTarget).get("path")); setPath(typed.startsWith("/") ? typed : `/${typed}`); setTurn(turn + 1); }}>
        <IconButton icon={ArrowLeft} label="To the start" onClick={() => { setPath("/"); setTurn(turn + 1); }} />
        <IconButton icon={RotateCw} label="Reload" onClick={() => setTurn(turn + 1)} />
        <label className="address"><span>localhost:{forward?.localPort ?? port}</span><input key={path} name="path" defaultValue={path} aria-label="Path" /></label>
        {url && <a className="icon-btn" href={url} target="_blank" rel="noreferrer" aria-label="Open in a browser tab" data-tip="Open in a browser tab"><ExternalLink /></a>}
      </form>
      {url && <iframe key={turn} src={url} title={`Port ${port}`} sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals" />}
    </div>
  );
}

/** A new shell, next to what is there when an edge is given. `make` is what opens it, for a shell that starts with something. */
export async function startShell(w: Workspace, setLayout: BenchProps["setLayout"], edge?: Edge, make: () => Promise<{ id: string }> = () => rpc("terminal.shell", { id: w.id })): Promise<void> {
  const r = await attempt(make);
  if (!r.ok) return;
  const tab = terminalTab(r.value.id);
  setLayout((l) => (edge ? (l.root.type === "group" && !l.root.tabs.length ? open(l, tab) : splitOff(close(l, tab.id), l.focus, tab, edge)) : open(l, tab)));
}

/** A saved command: in a shell of its own, or typed into the one in front without pressing Enter. */
export async function runCommand(w: Workspace, setLayout: BenchProps["setLayout"], c: SavedCommand, where: "new" | "here", opts: { shell?: string; edge?: Edge } = {}): Promise<void> {
  const shell = where === "here" ? opts.shell ?? shellInFront.get() : undefined;
  if (shell) return void (await attempt(() => rpc("command.run", { id: c.id, workspaceId: w.id, terminal: shell })));
  await startShell(w, setLayout, opts.edge, async () => (await rpc("command.run", { id: c.id, workspaceId: w.id })).terminal!);
}
