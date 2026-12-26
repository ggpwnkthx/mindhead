/** Every workspace, with what matters about it now. */

import { ChevronDown, ChevronRight, CirclePlay, CircleStop, Ellipsis, FolderPlus, GitPullRequest, Pencil, Pin, Plus, RefreshCw, Search, Server, Settings, Trash2, House } from "lucide-react";
import { useState } from "react";
import { newest, type AppState, type Workspace } from "../shared/types.ts";
import { useCommits } from "./repo-view.tsx";
import { Counts } from "./changes.tsx";
import { inProject, pinnedFirst } from "./organize.ts";
import { Archived, organizeItems } from "./organize.tsx";
import { projectPath } from "./route.ts";
import { workspaceLook } from "./status.ts";
import { attempt, go, rpc, type Status, statusOf, summary, titleOf, useApp, useClock, useSeen, useStored, plural, useNarrow } from "./store.ts";
import { Button, Count, Dialog, Field, IconButton, type Item, keyName, MenuList, PullIcon, StatusDot } from "./ui.tsx";
import { CacheTimer, TurnTimer } from "./timers.tsx";
import { PublishDialog, RemoveDialog, UpdateDialog } from "./dialogs.tsx";
import { UsageFoot } from "./usage.tsx";
import "./sidebar.css";

export function Sidebar({ here, project, onNew, onFind }: { here?: string; /** Whose page is open. */ project?: string; onNew(project?: string): void; onFind(): void }) {
  const app = useApp();
  const seen = useSeen();
  useClock();
  const narrow = useNarrow();
  const [folded, setFolded] = useStored<Record<string, boolean>>("folded", {});
  const [menu, setMenu] = useState<{ x: number; y: number; w: Workspace }>();
  const [dialog, setDialog] = useState<{ kind: "rename" | "remove" | "publish" | "update"; w: Workspace }>();
  const publishing = dialog?.kind === "publish" ? app.workspaces.find((w) => w.id === dialog.w.id) : undefined;
  const { commits } = useCommits(publishing);
  const status = (w: Workspace) => statusOf(w, seen[w.id]);
  const needs = app.workspaces.filter((w) => !w.archivedAt && ["waiting", "failed"].includes(status(w)));
  const pinned = pinnedFirst(app.workspaces);
  const row = (w: Workspace, depth = 0) => <Row key={w.id} w={w} status={status(w)} here={here === w.id} depth={depth} onMenu={(x, y) => setMenu({ x, y, w })} />;
  const offline = app.hosts.filter((h) => h.state === "offline");

  return (
    <nav className="sidebar" aria-label="Workspaces">
      <div className="side-top">
        <button type="button" className="find" onClick={onFind}><Search /><span>Search or run a command</span><kbd>{keyName("K")}</kbd></button>
        <button type="button" className="new" onClick={() => onNew()} disabled={!app.projects.length}><Plus /><span>New agent</span><kbd>{keyName("J")}</kbd></button>
        {needs.length > 0 && <button type="button" className="needs" data-tip={`Go to the next one  ${keyName(".")}`} onClick={() => go(`/w/${needs[(needs.findIndex((w) => w.id === here) + 1) % needs.length]!.id}`)}><StatusDot look={workspaceLook("waiting")} quiet /><span>{needs.length === 1 ? "1 agent needs you" : `${needs.length} agents need you`}</span><ChevronRight /></button>}
      </div>
      <div className="side-list">
        {pinned.length > 0 && <section className="pinned"><h2><Pin />Pinned</h2>{pinned.map((w) => row(w))}</section>}
        {app.projects.map((p) => {
          const list = inProject(app.workspaces, p.id);
          return (
            <section key={p.id}>
              <h2 className="of-project"><button type="button" className="fold" aria-expanded={!folded[p.id]} aria-label={`Agents of ${p.name}`} onClick={() => setFolded({ ...folded, [p.id]: !folded[p.id] })}>{folded[p.id] ? <ChevronRight /> : <ChevronDown />}</button><a href={`#${projectPath(p.id)}`} aria-current={project === p.id ? "page" : undefined} data-tip="Board, graph and more">{p.name}{folded[p.id] && list.length > 0 && <span>{list.length}</span>}</a><IconButton icon={Settings} label="Project settings" className="on-hover" onClick={() => go(`/settings/projects/${p.id}`)} /><IconButton icon={Plus} label={`New agent in ${p.name}`} onClick={() => onNew(p.id)} /></h2>
              {folded[p.id] ? list.filter((w) => needs.includes(w)).map((w) => row(w)) : (list.length ? tree(list).map(({ w, depth }) => row(w, depth)) : <p className="muted none">No agents here</p>)}
            </section>
          );
        })}
        <Archived app={app} here={here} onMenu={(w, x, y) => setMenu({ x, y, w })} />
      </div>
      <div className="side-bottom">
        <UsageFoot />
        {offline.map((h) => <button key={h.id} type="button" className="host-off" title={h.error} onClick={() => go("/settings/hosts")}><Server /><span>{h.id === "local" ? "No container engine here" : `${h.name} is offline`}</span></button>)}
        <div className="row">{!narrow && <Button kind="ghost" icon={House} onClick={() => go("/")}>Home</Button>}<Button kind="ghost" icon={Settings} onClick={() => go("/settings/general")}>Settings</Button><span className="grow" /><IconButton icon={FolderPlus} label="Add a project" onClick={() => go("/settings/projects/new")} /></div>
      </div>
      {menu && <MenuList at={menu} onClose={() => setMenu(undefined)} items={workspaceMenu(app, menu.w, (kind) => setDialog({ kind, w: menu.w }))} />}
      {dialog?.kind === "rename" && <RenameDialog w={dialog.w} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "update" && <UpdateDialog w={dialog.w} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "remove" && <RemoveDialog w={dialog.w} onClose={() => setDialog(undefined)} />}
      {publishing && <PublishDialog w={publishing} commits={commits} onClose={() => setDialog(undefined)} />}
    </nav>
  );
}

/** Those an agent started come right after it, a step further in. */
export function tree(list: Workspace[]): { w: Workspace; depth: number }[] {
  const out: { w: Workspace; depth: number }[] = [];
  const add = (parent: string | undefined, depth: number) => {
    // The one that leads the others is on top.
    for (const w of list.toSorted((a, b) => Number(!!b.role) - Number(!!a.role))) if (parent ? w.parentId === parent : !w.parentId || !list.some((x) => x.id === w.parentId)) { out.push({ w, depth }); add(w.id, depth + 1); }
  };
  add(undefined, 0);
  return out;
}

function Row({ w, status, here, depth, onMenu }: { w: Workspace; status: Status; here: boolean; depth: number; onMenu(x: number, y: number): void }) {
  const app = useApp();
  const host = app.hosts.find((h) => h.id === w.hostId);
  const harness = app.harnesses.find((h) => h.id === w.harness)?.name ?? w.harness;
  const queued = app.queued[w.id];
  return (
    <div className={`ws ${here ? "here" : ""} ${status}`} style={{ paddingLeft: 10 + depth * 14 }} onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
      <a href={`#/w/${w.id}`} aria-current={here ? "page" : undefined} title={`${w.role ? `${w.name}\n` : ""}${harness} on ${host?.name}\n${summary(w, status)}`}>
        <StatusDot look={workspaceLook(status)} />
        <span className="ws-name">{titleOf(w)}</span>
        <span className="ws-where">{host && host.id !== "local" && <span>{host.name}</span>}<TurnTimer w={w} /></span>
        <span className="ws-line">{summary(w, status)}</span>
        <span className="ws-meta"><CacheTimer w={w} />{w.pinnedAt && <Pin aria-label="Pinned" />}{!!queued?.items.length && <Count n={queued.items.length} label={`${queued.items.length} queued`} hollow={queued.paused} tip={`${plural(queued.items.length, "message")} ${queued.paused ? "waiting, on hold" : "waiting to be sent"}`} />}{w.pr && <PullIcon pr={w.pr} />}{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}</span>
      </a>
      <IconButton icon={Ellipsis} label="More" className="on-hover" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onMenu(b.left, b.bottom + 2); }} />
    </div>
  );
}

export function workspaceMenu(app: AppState, w: Workspace, ask: (kind: "rename" | "remove" | "publish" | "update") => void): Item[] {
  const running = w.state === "running";
  const h = app.harnesses.find((x) => x.id === w.harness);
  const now = newest(h, w.hostId);
  // Put away, there is nothing to do with it until it is back.
  if (w.archivedAt) return [...organizeItems(w), "line", { label: "Remove", icon: Trash2, danger: true, run: () => ask("remove") }];
  return [
    { label: "Publish", icon: GitPullRequest, disabled: !running, run: () => ask("publish") },
    ...(w.role ? [] : [{ label: "Rename", icon: Pencil, run: () => ask("rename") }]),
    running ? { label: "Stop", icon: CircleStop, run: () => void attempt(() => rpc("workspace.stop", { id: w.id })) } : { label: "Start", icon: CirclePlay, disabled: w.state === "creating", run: () => void attempt(() => rpc("workspace.start", { id: w.id })) },
    ...(running && now && w.version !== now ? [{ label: `Update to ${h!.name} ${now}`, icon: RefreshCw, note: w.version && `It has ${w.version}`, run: () => ask("update") }] : []),
    ...organizeItems(w),
    "line",
    { label: "Remove", icon: Trash2, danger: true, disabled: w.state === "creating", run: () => ask("remove") },
  ];
}

export function RenameDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  const [name, setName] = useState(w.name);
  const save = async () => { if ((await attempt(() => rpc("workspace.rename", { id: w.id, name }))).ok) onClose(); };
  return (
    <Dialog title="Rename" onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!name.trim()} onClick={() => void save()}>Rename</Button></>}>
      <Field label="Name" hint="Its branch keeps the name it has."><input autoFocus onFocus={(e) => e.target.select()} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void save()} /></Field>
    </Dialog>
  );
}

