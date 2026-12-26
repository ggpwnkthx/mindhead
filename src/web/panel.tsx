/** The panel on the right: the branch's changes, the files, and the environment the agent lives in. */

import { Ban, Bot, Box, Check, Copy, ExternalLink, Plus, RefreshCw, ShieldCheck, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Blocked, Commit, ContainerUsage, Host, Workspace } from "../shared/types.ts";
import { networkName } from "./agent-settings.tsx";
import { Checkpoints } from "./checkpoints.tsx";
import { Counts, type Diff, FileName, type useViewed } from "./changes.tsx";
import { Hardware } from "./devices.tsx";
import { AgentModel } from "./models.tsx";
import { TasksPanel } from "./orchestrator.tsx";
import { FileTree } from "./files.tsx";
import { branchOf, branchStatus } from "./repo.ts";
import { BranchLine } from "./repo-view.tsx";
import { Ports } from "./ports.tsx";
import { auditLook, checkLook } from "./status.ts";
import { ago, attempt, bytes, plural, type Prefs, rpc, setPrefs, useApp, useClock, useNarrow, usePrefs } from "./store.ts";
import { Act, copy, Hint, IconButton, List, ListRow, Pick, Section, Spinner, StatusBadge, StatusDot, Tabs } from "./ui.tsx";
import "./panel.css";


/** What the gate turned away, looked at every now and then while somebody is there. */
export function useBlocked(w: Workspace): { blocked: Blocked[]; look(): void } {
  const [blocked, setBlocked] = useState<Blocked[]>([]);
  const watched = w.egress.mode !== "open" && w.state === "running";
  const look = useCallback(() => { if (watched) rpc("workspace.blocked", { id: w.id }).then(setBlocked, () => {}); }, [w.id, watched]);
  useEffect(() => { setBlocked([]); look(); const t = setInterval(() => !document.hidden && look(), 15_000); return () => clearInterval(t); }, [look]);
  return { blocked, look };
}

export function useUsage(w: Workspace, on: boolean): ContainerUsage[] | undefined {
  const [usage, setUsage] = useState<ContainerUsage[]>();
  useEffect(() => {
    if (!on || w.state !== "running") return setUsage(undefined);
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const look = async () => {
      const got = document.hidden ? undefined : await rpc("workspace.usage", { id: w.id }).catch(() => undefined);
      if (gone) return;
      if (got) setUsage(got);
      timer = setTimeout(look, 5000);
    };
    void look();
    return () => { gone = true; clearTimeout(timer); };
  }, [w.id, w.state, on]);
  return usage;
}

export interface PanelProps {
  w: Workspace;
  host?: Host;
  diff?: Diff;
  commits?: Commit[];
  reloadRepo(): void;
  viewed: ReturnType<typeof useViewed>;
  blocked: Blocked[];
  look(): void;
  showChange(path: string): void;
  openFile(path: string): void;
  openPort(port: number): void;
  currentFile?: string;
}

type PanelTab = Prefs["leadTab"];
const TABS: [PanelTab, string][] = [["tasks", "Tasks"], ["changes", "Changes"], ["files", "Files"], ["environment", "Environment"]];

/** An orchestrator's panel has one more tab, so which one is in front is kept apart from the others'. */
export const tabInPanel = (w: Workspace, tab: Prefs["panelTab"]): Partial<Prefs> => (w.role ? { leadTab: tab } : { panelTab: tab });

export function Panel(p: PanelProps) {
  const { panelTab: tab, leadTab } = usePrefs();
  const lead = !!p.w.role;
  const panelTab: PanelTab = lead ? leadTab : tab;
  const open = useApp().tasks.filter((t) => t.projectId === p.w.projectId && t.state !== "done" && t.state !== "dropped").length;
  const pick = (id: PanelTab) => setPrefs(id === "tasks" ? { leadTab: id } : tabInPanel(p.w, id));
  return (
    <aside className="panel">
      <Tabs label="Beside the agent" value={panelTab} onChange={pick} items={TABS.filter(([id]) => lead || id !== "tasks").map(([value, label]) => ({
        value, label,
        count: value === "tasks" ? open : value === "changes" ? p.w.changes?.files : value === "environment" ? p.blocked.length : undefined,
        tone: value === "environment" ? "needs" : undefined,
      }))} />
      <PanelBody {...p} tab={panelTab} />
    </aside>
  );
}

export function PanelBody({ tab, ...p }: PanelProps & { tab: PanelTab }) {
  if (tab === "tasks") return <div className="panel-body"><TasksPanel w={p.w} commits={p.commits} reloadRepo={p.reloadRepo} /></div>;
  if (p.w.state !== "running") return <Hint>{p.w.state === "stopped" ? "Start it, and this shows up here." : "This shows up once it runs."}</Hint>;
  if (tab === "files") return <div className="panel-body"><FileTree w={p.w} open={p.openFile} current={p.currentFile} /></div>;
  if (tab === "environment") return <div className="panel-body"><Environment {...p} /></div>;
  return <div className="panel-body"><ChangesPanel {...p} /></div>;
}

// ── Changes ──────────────────────────────────────────────────────────────

const LETTER = { added: "A", modified: "M", deleted: "D", renamed: "R" } as const;

function ChangesPanel({ w, diff, commits, reloadRepo, viewed, showChange, openFile }: PanelProps) {
  const notes = useApp().notes.filter((n) => n.workspaceId === w.id && !n.sentAt);
  const [text, setText] = useState("");
  const line = branchStatus(w, commits);
  const seen = diff?.files.filter(viewed.has).length ?? 0;
  return (
    <>
      <BranchLine w={w} commits={commits} reload={reloadRepo} />
      {w.changes?.dirty && (
        <div className="commit">
          <textarea rows={text.includes("\n") ? 4 : 1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Commit message" aria-label="Commit message" />
          <Act icon={Check} disabled={!text.trim()} run={async () => { if ((await attempt(() => rpc("repo.commit", { id: w.id, message: text }), "Committed")).ok) setText(""); }}>Commit all</Act>
        </div>
      )}
      <Section title={diff?.files.length ? "Changed files" : "Changes"} side={!!diff?.files.length && <span className="muted">{seen > 0 ? `${seen} of ${diff.files.length} viewed` : diff.files.length}</span>}>
        {!diff && <div className="pad"><Spinner /></div>}
        {diff?.files.length === 0 && <Hint>Nothing has changed since the branch started. What the agent edits shows up here while it works.</Hint>}
        <ul className="rows">
          {diff?.files.map((f) => (
            <li key={f.path}><button type="button" className={`file-row ${viewed.has(f) ? "seen" : ""}`} onClick={() => showChange(f.path)}>
              <FileName path={f.path} old={f.oldPath} />
              {notes.some((n) => n.path === f.path) && <i className="noted" data-tip="Has notes that aren't sent" />}
              <Counts add={f.additions} del={f.deletions} />
              <b className={`letter ${f.status}`} title={f.status}>{LETTER[f.status]}</b>
            </button></li>
          ))}
        </ul>
      </Section>
      <Section title="Commits" side={!!commits?.length && <span className="muted">{commits.length}</span>}>
        {commits && !commits.length && <Hint>None on this branch yet.</Hint>}
        <ul className="rows">{commits?.map((c, i) => (
          <li key={c.id}>
            {line.publishedIndex === i && <div className="published-divider">Published</div>}
            <div className="commit-row"><span title={c.subject}>{c.subject}</span><code>{c.id.slice(0, 7)}</code><time>{ago(c.at)}</time></div>
          </li>
        ))}</ul>
      </Section>
      <Section title="Checkpoints"><Checkpoints w={w} openFile={openFile} /></Section>
    </>
  );
}

// ── Environment ──────────────────────────────────────────────────────────

const ROLE: Record<ContainerUsage["role"], { name: string; note: string; icon: LucideIcon }> = {
  workspace: { name: "The agent", note: "The harness, its terminals and the code", icon: Bot },
  engine: { name: "Container engine", note: "Runs the containers the agent starts. It is this agent's own", icon: Box },
  egress: { name: "Network gate", note: "The only way out. It lets through what is allowed", icon: ShieldCheck },
};

/** Each part says at its right how things stand, and in a sentence what it is about. What is rarely wanted starts out folded. */
function Environment({ w, host, blocked, look, openPort }: PanelProps) {
  useClock();
  const usage = useUsage(w, true);
  const branch = branchOf(w);
  const branchRef = branch || w.changes?.head;
  const roles = (["workspace", "engine", "egress"] as const).filter((r) => r === "workspace" || (r === "engine" ? w.nested : w.egress.mode !== "open"));
  const narrow = useNarrow();
  const app = useApp();
  const mine = app.devices.filter((d) => d.workspaces.includes(w.id) || d.projects.includes(w.projectId)).length;
  return (
    <>
      {narrow && app.harnesses.find((h) => h.id === w.harness)?.switches && <Section title="Model"><div className="pad"><AgentModel w={w} trigger={(model, p) => <Pick {...p}>{model}</Pick>} /></div></Section>}

      <Section title="Ports" side={<span className="muted">{w.ports.length ? `${w.ports.length} in use` : "None in use"}</span>}>
        {w.ports.length > 0 && <Hint small>Servers that run in there. Open one, and it is on your machine.</Hint>}
        <Ports w={w} preview={openPort} />
      </Section>

      <Section title="Network" side={blocked.length ? <StatusBadge look={{ tone: "needs", label: `${blocked.length} blocked` }} /> : <span className="muted">{networkName(w.egress.mode)}</span>}>
        <Hint small>{{ open: `It reaches the internet and whatever ${host?.name ?? "its host"} can reach, but no other agent.`, public: "It reaches the internet. Private addresses, its host's network and cloud metadata are closed.", allowlist: "It only reaches the hosts listed here, those its harness needs, and the common package registries." }[w.egress.mode]}</Hint>
        {blocked.length > 0 && <>
          <h4 className="pad-x">Turned away</h4>
          <List>{blocked.map((b) => (
            <ListRow key={`${b.host}:${b.port}`} icon={Ban} title={`${b.host}${b.port !== 443 && b.port !== 80 ? `:${b.port}` : ""}`} tip={b.host} note={b.why}
              side={w.egress.mode === "allowlist" && b.why === "not on the list" && <Act run={async () => { await attempt(() => rpc("workspace.allow", { id: w.id, allow: [...w.egress.allow, ruleFor(b)] }), `${b.host} is allowed now`); look(); }}>Allow</Act>} />
          ))}</List>
        </>}
        {w.egress.mode === "allowlist" && <Allowlist w={w} />}
      </Section>

      <Isolation w={w} />

      <Section title="Containers" side={<span className="muted">{host?.name}</span>}>
        <List>{roles.map((r) => {
          const u = usage?.find((x) => x.role === r);
          return <ListRow key={r} icon={ROLE[r].icon} title={ROLE[r].name} note={ROLE[r].note} side={!!u?.memoryBytes && <span className="muted num">{u.cpu.toFixed(0)}% CPU, {bytes(u.memoryBytes)}</span>} />;
        })}</List>
      </Section>

      {app.devices.length > 0 && <Section title="Hardware" side={<span className="muted">{mine ? `${mine} given to it` : "None given to it"}</span>} folded={!mine}>
        <Hint small>Boards that are plugged into your machine. The agent can use the ones you switch on.</Hint>
        <Hardware w={w} />
      </Section>}

      <Section title="Details" folded>
        <dl className="facts">
          <dt>Branch</dt><dd><code>{branchStatus(w).branch}</code>{branchRef && <IconButton icon={Copy} label="Copy branch or commit" onClick={() => void copy(branchRef)} />}</dd>
          {branch !== w.branch && <><dt>Configured branch</dt><dd><code>{w.branch}</code><IconButton icon={Copy} label="Copy configured branch" onClick={() => void copy(w.branch)} /></dd></>}
          <dt>Started from</dt><dd><code>{w.base.slice(0, 10)}</code></dd>
          <dt>Image</dt><dd>{w.image || "Mindhead's own"}</dd>
          <dt>Limits</dt><dd>{[w.limits.memoryMb && `${w.limits.memoryMb} MB`, w.limits.cpus && `${w.limits.cpus} CPUs`, `${w.limits.pids} processes`].filter(Boolean).join(", ")}</dd>
          <dt>Host</dt><dd>{host?.name}{host?.facts && `, ${host.facts.engine === "podman" ? "Podman" : "Docker"} ${host.facts.engineVersion}`}</dd>
          {w.issue && <><dt>Issue</dt><dd><a href={w.issue.url} target="_blank" rel="noreferrer">#{w.issue.number} {w.issue.title}<ExternalLink /></a></dd></>}
        </dl>
      </Section>
    </>
  );
}

/** What keeps the agent in: all of it in one line, and each check for whoever wants to know. */
function Isolation({ w }: { w: Workspace }) {
  const checks = w.audit?.containers.flatMap((c) => c.checks) ?? [];
  const failed = checks.filter((c) => !c.ok);
  return (
    <Section title="Isolation" side={<StatusBadge look={auditLook(w.audit)} />}>
      <Hint small>The agent works in containers of its own, away from your files and from other agents. Mindhead checks that from the outside.</Hint>
      {failed.length > 0 && w.audit && <List>{w.audit.containers.flatMap((c) => c.checks.filter((k) => !k.ok).map((k) => <ListRow key={`${c.name} ${k.id}`} look={checkLook(false)} title={k.label} note={`${ROLE[c.role].name}. Found: ${k.found}`} />))}</List>}
      {w.audit && (
        <details className="audit">
          <summary>{failed.length ? `${failed.length} of ${plural(checks.length, "check")} failed` : `All ${plural(checks.length, "check")} passed`}, {ago(w.audit.at) === "now" ? "just now" : `${ago(w.audit.at)} ago`}</summary>
          {w.audit.containers.map((c) => (
            <div key={c.name}><h4>{ROLE[c.role].name}</h4><ul>{c.checks.map((k) => <li key={k.id} title={k.found}><StatusDot look={checkLook(k.ok)} />{k.label}</li>)}</ul></div>
          ))}
        </details>
      )}
      <div className="pad-x"><Act kind="ghost" icon={RefreshCw} run={() => attempt(() => rpc("workspace.audit", { id: w.id }))}>{w.audit ? "Check again" : "Check now"}</Act></div>
    </Section>
  );
}

const ruleFor = (b: Blocked) => (b.port === 443 || b.port === 80 ? b.host : `${b.host}:${b.port}`);

function Allowlist({ w }: { w: Workspace }) {
  const [text, setText] = useState("");
  const put = (allow: string[]) => attempt(() => rpc("workspace.allow", { id: w.id, allow }));
  return (
    <>
      <h4 className="pad-x">Allowed</h4>
      {!w.egress.allow.length && <Hint small>Nothing beyond that yet.</Hint>}
      <List>{w.egress.allow.map((a) => <ListRow key={a} icon={Check} title={a} side={<IconButton icon={X} label={`Remove ${a}`} onClick={() => void put(w.egress.allow.filter((x) => x !== a))} />} />)}</List>
      <form className="inline-add" onSubmit={async (e) => { e.preventDefault(); const rule = text.trim(); if (rule && (await put([...w.egress.allow, rule])).ok) setText(""); }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a host: api.example.com" aria-label="Add a host" /><IconButton icon={Plus} label="Add" type="submit" /></form>
    </>
  );
}

