/** Every agent, as a table: to find one, to see how they stand side by side, and to do something with several at once. */

import { Archive, CircleStop, Ellipsis, GitCompare, Plus } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { Workspace } from "../../shared/types.ts";
import { useAgentMenu } from "../agent/menu.tsx";
import { Counts } from "../changes.tsx";
import { filterOf } from "../inbox.ts";
import { newAgent } from "../nav.ts";
import { archived } from "../organize.ts";
import { archive } from "../organize.tsx";
import { AGENT_FILTERS, type AgentFilter, pathOf, workspacePath } from "../route.ts";
import { testLook } from "../status.ts";
import { ago, attempt, fullTitle, go, plural, rpc, statusOf, summary, titleOf, useApp, useAtLeast, useClock, useSeen } from "../store.ts";
import { CacheTimer } from "../timers.tsx";
import { type Column, Table } from "../ui/table.tsx";
import { Button, Confirm, Count, Empty, Header, IconButton, Level, Menu, PullIcon, StatusDot, Tabs } from "../ui.tsx";
import { useStatus } from "../views/kit.ts";
import "./agents.css";

export function AgentsTable({ agents, hide = [], stored, picked, onPick, empty }: { agents: Workspace[]; hide?: ("project" | "harness" | "host")[]; stored?: string; picked?: ReadonlySet<string>; onPick?(ids: Set<string>): void; empty: ReactNode }): ReactNode {
  const app = useApp();
  const status = useStatus();
  const menu = useAgentMenu();
  const room = useAtLeast(1300);
  useClock();
  const project = (w: Workspace) => app.projects.find((p) => p.id === w.projectId)?.name ?? "";
  const harness = (w: Workspace) => app.harnesses.find((h) => h.id === w.harness)?.name ?? w.harness;
  const host = (w: Workspace) => app.hosts.find((h) => h.id === w.hostId)?.name ?? "";
  const lines = (w: Workspace) => (w.changes?.files ? w.changes.additions + w.changes.deletions : 0);
  const when = (w: Workspace) => w.archivedAt ?? w.agent.since;
  const by = (of: (w: Workspace) => string) => (a: Workspace, b: Workspace) => of(a).localeCompare(of(b));
  const columns: Column<Workspace>[] = [
    { id: "name", label: "Name", cell: titleOf, sort: by(titleOf), width: "20%", phone: "title" },
    { id: "doing", label: "Doing", cell: (w) => <span title={summary(w, status(w).status)}>{summary(w, status(w).status)}</span>, phone: "note" },
    ...(hide.includes("project") ? [] : [{ id: "project", label: "Project", cell: project, sort: by(project), width: "12%" }]),
    ...(room && !hide.includes("harness") ? [{ id: "harness", label: "Harness", cell: harness, sort: by(harness), width: "10%" }] : []),
    ...(room && !hide.includes("host") ? [{ id: "host", label: "Host", cell: host, sort: by(host), width: "9%" }] : []),
    { id: "changes", label: "Changes", cell: (w) => !!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />, sort: (a, b) => lines(b) - lines(a), width: "90px" },
    { id: "tests", label: "Tests", cell: (w) => w.tests && <StatusDot look={testLook(w.tests.state)} />, width: "56px" },
    { id: "more", label: "Also", cell: (w) => {
      const queued = app.queued[w.id];
      return <span className="agent-also">{w.pr && <PullIcon pr={w.pr} />}{!!queued?.items.length && <Count n={queued.items.length} label={`${queued.items.length} queued`} hollow={queued.paused} tip={`${plural(queued.items.length, "message")} ${queued.paused ? "waiting, on hold" : "waiting to be sent"}`} />}<CacheTimer w={w} /></span>;
    }, width: "84px" },
    { id: "time", label: "Time", cell: (w) => <time dateTime={new Date(when(w)).toISOString()}>{w.archivedAt || w.state === "running" ? ago(when(w)) : ""}</time>, sort: (a, b) => when(b) - when(a), width: "56px", phone: "side" },
    { id: "menu", label: "", cell: (w) => <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label={`More for ${titleOf(w)}`} {...p} />} items={menu.items(w)} />, width: "44px", phone: "side" },
  ];
  return <>
    <Table label="Agents" rows={agents} columns={columns} keyOf={(w) => w.id} href={(w) => `#${workspacePath(w.id)}`} look={(w) => (w.archivedAt ? { tone: "stopped", label: "Archived" } : status(w).look)} stored={stored} picked={picked} onPick={onPick} empty={empty} />
    {menu.dialog}
  </>;
}

const LABEL: Record<AgentFilter, string> = { all: "All", needs: "Needs you", working: "At work", finished: "Finished", idle: "Idle", archived: "Archived" };
/** As many as Compare can show next to each other. */
const SIDE_BY_SIDE = 4;

export function AgentsPage({ filter }: { filter: AgentFilter }) {
  const app = useApp();
  const seen = useSeen();
  const [query, setQuery] = useState("");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [stopping, setStopping] = useState(false);
  const under = useMemo(() => {
    const lists: Record<AgentFilter, Workspace[]> = { all: [], needs: [], working: [], finished: [], idle: [], archived: archived(app.workspaces, app.projects) };
    for (const w of app.workspaces) if (!w.archivedAt) { lists.all.push(w); lists[filterOf(w, statusOf(w, seen[w.id]))].push(w); }
    return lists;
  }, [app, seen]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const nameOf = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? "";
  const agents = under[filter].filter((w) => { const text = `${fullTitle(w)} ${nameOf(app.projects, w.projectId)} ${nameOf(app.harnesses, w.harness)} ${nameOf(app.hosts, w.hostId)} ${w.branch}`.toLowerCase(); return words.every((x) => text.includes(x)); });
  // Only what is in sight: nothing is done to one that a filter hides.
  const picked = agents.filter((w) => ticked.has(w.id));
  const running = picked.filter((w) => w.state === "running");
  const compare = picked.length >= 2 && picked.length <= SIDE_BY_SIDE && picked.every((w) => w.projectId === picked[0]!.projectId && !w.archivedAt);
  const toPut = picked.filter((w) => !w.archivedAt && w.state !== "creating" && w.state !== "removing");
  return (
    <Level header={<Header title="Agents" note={plural(under.all.length, "agent")}><Button icon={Plus} onClick={() => newAgent()}>New agent</Button></Header>}>
      <Tabs label="Which agents" value={filter} items={AGENT_FILTERS.map((value) => ({ value, label: LABEL[value], count: under[value].length, tone: value === "needs" ? "needs" : undefined, href: `#${pathOf({ page: "agents", filter: value })}` }))} />
      <div className="agents-page">
        <div className="agents-find">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find by name, project, harness, host or branch" aria-label="Find an agent" />
          {picked.length > 0 && <><span className="muted">{picked.length} ticked</span>
            {compare && <Button icon={GitCompare} onClick={() => go(pathOf({ page: "project", id: picked[0]!.projectId, tab: "compare", rest: picked.map((w) => w.id) }))}>Compare</Button>}
            {running.length > 0 && <Button icon={CircleStop} onClick={() => setStopping(true)}>Stop</Button>}
            {toPut.length > 0 && <Button icon={Archive} onClick={() => { for (const w of toPut) void archive(w); setTicked(new Set()); }}>Archive</Button>}
          </>}
        </div>
        <AgentsTable agents={agents} stored="agents" picked={ticked} onPick={setTicked} empty={<Empty title={query ? "Nothing found" : "No agents here"} action={!query && filter === "all" && <Button kind="primary" icon={Plus} onClick={() => newAgent()}>New agent</Button>}>{query ? "No agent here has all of these words." : filter === "all" ? "Give one a task. It works on a copy of the project, on a branch of its own." : "The other tabs have the rest."}</Empty>} />
      </div>
      {stopping && <Confirm title={`Stop ${plural(running.length, "agent")}?`} action="Stop" danger onClose={() => setStopping(false)} run={async () => {
        const all = await Promise.all(running.map((w) => attempt(() => rpc("workspace.stop", { id: w.id }))));
        setTicked(new Set());
        return all.every((r) => r.ok);
      }}><p>A turn that is under way is cut short. Their files and branches are safe. Started again, each picks up its last conversation.</p></Confirm>}
    </Level>
  );
}
