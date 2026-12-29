/** Every agent, as a table: to find one, to see how they stand side by side, and to do something with several at once. */

import { Archive, ArchiveRestore, CircleStop, Ellipsis, GitCompare, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { canArchive, pinned } from "../../shared/organizing.ts";
import type { Workspace } from "../../shared/types.ts";
import { useAgentMenu } from "../agent/menu.tsx";
import { Counts } from "../changes.tsx";
import { RemoveAgents } from "../dialogs.tsx";
import { filterOf } from "../inbox.ts";
import { newAgent } from "../nav.ts";
import { archived } from "../organize.ts";
import { putAway, unarchiveAll } from "../organize.tsx";
import { RestartNote } from "../restart.tsx";
import { AGENT_FILTERS, type AgentFilter, pathOf, workspacePath } from "../route.ts";
import { testLook } from "../status.ts";
import { ago, attempt, fullTitle, go, plural, rpc, statusOf, summary, titleOf, useApp, useAtLeast, useClock, useNarrow, useSeen, useStored } from "../store.ts";
import { CacheTimer } from "../timers.tsx";
import { type Column, Table } from "../ui/table.tsx";
import { Button, Choice, Confirm, Count, Empty, Header, IconButton, Level, Menu, PinMark, PullIcon, StatusDot, Tabs } from "../ui.tsx";
import { useStatus } from "../views/kit.ts";
import "./agents.css";

export function AgentsTable({ agents, hide = [], stored, picked, onPick, empty }: { agents: Workspace[]; hide?: ("project" | "harness" | "host")[]; stored?: string; picked?: ReadonlySet<string>; onPick?(ids: Set<string>): void; empty: ReactNode }): ReactNode {
  const app = useApp();
  const status = useStatus();
  const menu = useAgentMenu();
  const room = useAtLeast(1400);
  const narrow = useNarrow();
  const extra = useAtLeast(960);
  useClock();
  const project = (w: Workspace) => app.projects.find((p) => p.id === w.projectId)?.name ?? "";
  const harness = (w: Workspace) => app.harnesses.find((h) => h.id === w.harness)?.name ?? w.harness;
  const host = (w: Workspace) => app.hosts.find((h) => h.id === w.hostId)?.name ?? "";
  const lines = (w: Workspace) => (w.changes?.files ? w.changes.additions + w.changes.deletions : 0);
  const when = (w: Workspace) => w.archivedAt ?? w.agent.since;
  const by = (of: (w: Workspace) => string) => (a: Workspace, b: Workspace) => of(a).localeCompare(of(b));
  const doing = (w: Workspace) => summary(w, status(w).status).slice(0, 500);
  const expires = (w: Workspace) => (w.agent.cache?.at ?? 0) + (w.agent.cache?.ttlMs ?? 0);
  const queue = (w: Workspace) => app.queued[w.id]?.items.length ?? 0;
  const changes = (w: Workspace) => !!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />;
  const columns: Column<Workspace>[] = [
    { id: "name", label: "Name", cell: (w) => <span className="agent-name"><span>{titleOf(w)}</span>{w.pinnedAt && !w.archivedAt && <PinMark />}</span>, sort: by(titleOf), width: room ? "15%" : "20%", phone: "title" },
    ...(hide.includes("project") ? [] : [{ id: "project", label: "Project", cell: project, sort: by(project), width: room ? "10%" : "12%" }]),
    { id: "doing", label: "Doing", sort: by(doing), cell: (w) => w.restartPending ? <div className="agent-doing"><span title={doing(w)}>{doing(w)}</span><RestartNote w={w} /></div> : <span title={doing(w)}>{doing(w)}</span>, phone: "note" },
    ...(extra && !hide.includes("harness") ? [{ id: "harness", label: "Harness", cell: harness, sort: by(harness), width: "100px" }] : []),
    ...(room && !hide.includes("host") ? [{ id: "host", label: "Host", cell: host, sort: by(host), width: "105px" }] : []),
    { id: "changes", label: "Changes", cell: changes, sort: (a, b) => lines(b) - lines(a), width: "90px" },
    { id: "tests", label: "Tests", cell: (w) => w.tests && <StatusDot look={testLook(w.tests.state)} />, sort: by(w => w.tests?.state ?? ""), width: "62px" },
    ...(room ? [
      { id: "pr", label: "PR", cell: (w: Workspace) => w.pr && <span className="agent-pr"><PullIcon pr={w.pr} />{w.pr.number}</span>, sort: (a: Workspace, b: Workspace) => (a.pr?.number ?? 0) - (b.pr?.number ?? 0), width: "64px" },
      { id: "queue", label: "Queue", cell: (w: Workspace) => !!queue(w) && <Count n={queue(w)} label={`${queue(w)} queued`} hollow={app.queued[w.id]?.paused} />, sort: (a: Workspace, b: Workspace) => queue(b) - queue(a), width: "72px" },
      { id: "cache", label: "Cache", cell: (w: Workspace) => <CacheTimer w={w} />, sort: (a: Workspace, b: Workspace) => expires(b) - expires(a), width: "104px" },
    ] : []),
    ...(narrow ? [{ id: "detail", label: "", phone: "note" as const, cell: (w: Workspace) => <div className="agent-detail"><span>{!hide.includes("project") && project(w)}</span>{changes(w)}</div> }] : []),
    { id: "time", label: "Time", cell: (w) => <time dateTime={new Date(when(w)).toISOString()}>{w.archivedAt || w.state === "running" ? ago(when(w)) : ""}</time>, sort: (a, b) => when(b) - when(a), width: "66px", phone: "side" },
    { id: "menu", label: "", cell: (w) => <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label={`More for ${titleOf(w)}`} {...p} />} items={menu.items(w)} />, width: "44px", phone: "side" },
  ];
  return <>
    <Table label="Agents" rows={agents} columns={columns} keyOf={(w) => w.id} href={(w) => `#${workspacePath(w.id)}`} look={(w) => (w.archivedAt ? { tone: "stopped", label: "Archived" } : status(w).look)} stored={stored} picked={picked} onPick={onPick} empty={empty} />
    {menu.dialog}
  </>;
}

const LABEL: Record<AgentFilter, string> = { all: "All", needs: "Needs you", working: "At work", finished: "Finished", idle: "Idle", pinned: "Pinned", archived: "Archived" };
/** As many as Compare can show next to each other. */
const SIDE_BY_SIDE = 4;

export function matchesAgent(w: Workspace, words: string[], details: (string | undefined)[]) {
  const text = [w.name, w.prompt, ...details].join(" ").toLowerCase();
  return words.every(word => text.includes(word));
}

export function AgentsPage({ filter }: { filter: AgentFilter }) {
  const app = useApp();
  const seen = useSeen();
  const narrow = useNarrow();
  const [select, setSelect] = useState(false);
  const [query, setQuery] = useState("");
  const [{ project, harness, host }, setFilters] = useStored("agents.filters", { project: "", harness: "", host: "" });
  const filters = { project, harness, host };
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const find = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("input, textarea, dialog, [contenteditable], [role=menu]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, []);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [stopping, setStopping] = useState<Workspace[]>();
  const [removing, setRemoving] = useState<Workspace[]>();
  const under = useMemo(() => {
    const lists: Record<AgentFilter, Workspace[]> = { all: [], needs: [], working: [], finished: [], idle: [], pinned: pinned(app.workspaces), archived: archived(app.workspaces, app.projects) };
    for (const w of app.workspaces) if (!w.archivedAt) { lists.all.push(w); lists[filterOf(w, statusOf(w, seen[w.id]))].push(w); }
    return lists;
  }, [app, seen]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const nameOf = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? "";
  const agents = under[filter].filter((w) => {
    if ((project && project !== w.projectId) || (harness && harness !== w.harness) || (host && host !== w.hostId)) return false;
    if (!words.length) return true;
    return matchesAgent(w, words, [fullTitle(w), nameOf(app.projects, w.projectId), nameOf(app.harnesses, w.harness), nameOf(app.hosts, w.hostId), w.branch, summary(w, statusOf(w, seen[w.id]))]);
  });
  const choice = (key: "project" | "host" | "harness", label: string, list: { id: string; name: string }[]) =>
    <Choice label={label} value={filters[key]} onChange={value => setFilters({ ...filters, [key]: value })}
      options={[{ value: "", label }, ...list.map(x => ({ value: x.id, label: x.name }))]} />;
  const filtered = query || project || harness || host;
  const selecting = !narrow || select || ticked.size > 0;
  // Only what is in sight: nothing is done to one that a filter hides.
  const picked = agents.filter((w) => ticked.has(w.id));
  const running = picked.filter((w) => w.state === "running");
  const compare = picked.length >= 2 && picked.length <= SIDE_BY_SIDE && picked.every((w) => w.projectId === picked[0]!.projectId && !w.archivedAt);
  const away = picked.filter((w) => w.archivedAt);
  const toPut = picked.filter(canArchive);
  return (
    <Level header={<Header title="Agents"><Button icon={Plus} aria-label="New agent" onClick={() => newAgent()}>{!narrow && "New agent"}</Button></Header>}>
      {narrow ? <div className="agents-switch">
        <Choice label="Which agents" value={filter} options={AGENT_FILTERS.map(value => ({ value, label: `${LABEL[value]} ${under[value].length}` }))} onChange={value => go(pathOf({ page: "agents", filter: value }))} />
        <Button onClick={() => { setSelect(!selecting); setTicked(new Set()); }}>{selecting ? "Cancel" : "Select"}</Button>
      </div> : <Tabs label="Which agents" value={filter} items={AGENT_FILTERS.map((value) => ({ value, label: LABEL[value], count: under[value].length, tone: value === "needs" ? "needs" : undefined, href: `#${pathOf({ page: "agents", filter: value })}` }))} />}
      <div className="agents-page">
        <div className="agents-find">
          <input ref={input} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find" aria-label="Find an agent" />
          {choice("project", "Project", app.projects)}
          {choice("harness", "Harness", app.harnesses)}
          {choice("host", "Host", app.hosts)}
          {filtered && <Button kind="ghost" onClick={() => { setQuery(""); setFilters({ project: "", harness: "", host: "" }); }}>Clear</Button>}
        </div>
        <div className="agents-bulk">
          {picked.length > 0 && <><span className="muted">{picked.length} ticked</span>
            {compare && <Button icon={GitCompare} onClick={() => go(pathOf({ page: "project", id: picked[0]!.projectId, tab: "compare", rest: picked.map((w) => w.id) }))}>Compare</Button>}
            {running.length > 0 && <Button icon={CircleStop} onClick={() => setStopping(running)}>Stop</Button>}
            {toPut.length > 0 && <Button icon={Archive} onClick={() => void putAway(toPut, () => setTicked(new Set()))}>Archive</Button>}
            {away.length > 0 && <>
              <Button icon={ArchiveRestore} onClick={() => { void unarchiveAll(away); setTicked(new Set()); }}>Bring back</Button>
              <Button icon={Trash2} onClick={() => setRemoving(away)}>Remove</Button>
            </>}
          </>}
        </div>
        <AgentsTable agents={agents} stored="agents" picked={selecting ? ticked : undefined} onPick={setTicked} empty={<Empty title={filtered && under[filter].length ? "Nothing found" : "No agents here"} action={!filtered && filter === "all" && <Button kind="primary" icon={Plus} onClick={() => newAgent()}>New agent</Button>}>{filtered && under[filter].length ? `Filters hide ${plural(under[filter].length, "agent")}. Choose Clear to see them.` : filter === "all" ? "Give one a task. It works on a copy of the project, on a branch of its own." : filter === "pinned" ? "Pin one from its “…” menu, and it is here and at hand." : "The other tabs have the rest."}</Empty>} />
      </div>
      {removing && <RemoveAgents list={removing} onClose={() => setRemoving(undefined)} />}
      {stopping && <Confirm title={`Stop ${plural(stopping.length, "agent")}?`} action="Stop" danger onClose={() => setStopping(undefined)} run={async () => {
        const results = await Promise.all(stopping.map((w) => attempt(() => rpc("workspace.stop", { id: w.id }))));
        const failed = stopping.filter((_, i) => !results[i]!.ok);
        setTicked(new Set(failed.map(w => w.id)));
        if (failed.length) setStopping(failed);
        return !failed.length;
      }}><p>A turn that is under way is cut short. Their files and branches are safe. Started again, each picks up its last conversation.</p></Confirm>}
    </Level>
  );
}
