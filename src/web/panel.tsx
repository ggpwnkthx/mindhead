/** The panel on the right: the branch's changes, the files, and the environment the agent lives in. */

import { Ban, Box, Check, ChevronDown, ChevronRight, CircleAlert, Copy, ExternalLink, Plus, RefreshCw, ShieldCheck, ShieldX, X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Blocked, Commit, ContainerUsage, Host, Workspace } from "../shared/types.ts";
import { Checkpoints } from "./checkpoints.tsx";
import { Counts, type Diff, FileName, type useViewed } from "./changes.tsx";
import { Hardware } from "./devices.tsx";
import { AgentModel } from "./models.tsx";
import { TasksPanel } from "./orchestrator.tsx";
import { FileTree } from "./files.tsx";
import { branchOf, branchStatus } from "./repo.ts";
import { BranchLine } from "./repo-view.tsx";
import { Ports } from "./ports.tsx";
import { ago, attempt, bytes, plural, type Prefs, rpc, setPrefs, useApp, useClock, useNarrow, usePrefs } from "./store.ts";
import { Act, Button, copy, IconButton, Spinner } from "./ui.tsx";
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

export function Panel(p: PanelProps) {
  const { panelTab: tab, leadTab } = usePrefs();
  const lead = !!p.w.role;
  const panelTab: PanelTab = lead ? leadTab : tab;
  const open = useApp().tasks.filter((t) => t.projectId === p.w.projectId && t.state !== "done" && t.state !== "dropped").length;
  const pick = (id: PanelTab) => setPrefs(lead ? { leadTab: id } : { panelTab: id as Prefs["panelTab"] });
  return (
    <aside className="panel">
      <div className="panel-tabs" role="tablist">
        {TABS.filter(([id]) => lead || id !== "tasks").map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={panelTab === id} onClick={() => pick(id)}>
            {label}
            {id === "tasks" && open > 0 && <small>{open}</small>}
            {id === "changes" && !!p.w.changes?.files && <small>{p.w.changes.files}</small>}
            {id === "environment" && p.blocked.length > 0 && <small className="warn">{p.blocked.length}</small>}
          </button>
        ))}
      </div>
      <PanelBody {...p} tab={panelTab} />
    </aside>
  );
}

export function PanelBody({ tab, ...p }: PanelProps & { tab: PanelTab }) {
  if (tab === "tasks") return <div className="panel-body"><TasksPanel w={p.w} commits={p.commits} reloadRepo={p.reloadRepo} /></div>;
  if (p.w.state !== "running") return <p className="muted pad">This shows up once the workspace runs.</p>;
  if (tab === "files") return <div className="panel-body"><FileTree w={p.w} open={p.openFile} current={p.currentFile} /></div>;
  if (tab === "environment") return <div className="panel-body"><Environment {...p} /></div>;
  return <div className="panel-body"><ChangesPanel {...p} /></div>;
}

export function Section({ title, side, children, folded }: { title: string; side?: ReactNode; children: ReactNode; folded?: boolean }) {
  const [open, setOpen] = useState(!folded);
  return (
    <section className="section">
      <div className="section-title"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDown /> : <ChevronRight />}{title}</button>{side}</div>
      {open && children}
    </section>
  );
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
      <Section title={diff?.files.length ? plural(diff.files.length, "changed file") : "Changes"} side={seen > 0 ? <span className="muted">{seen} viewed</span> : undefined}>
        {!diff && <div className="pad"><Spinner /></div>}
        {diff?.files.length === 0 && <p className="muted pad">Nothing has changed since the branch started.</p>}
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
      <Section title={commits?.length ? plural(commits.length, "commit") : "Commits"}>
        {commits && !commits.length && <p className="muted pad">None on this branch yet.</p>}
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

const ROLE = { workspace: ["Agent", "The harness, the terminals and the code"], engine: ["Container engine", "Rootless Podman, for this workspace only"], egress: ["Network gate", "The only way out"] } as const;
export const NETWORK = { open: "Open network", public: "Public internet only", allowlist: "Allowlist" } as const;

function Environment({ w, host, blocked, look, openPort }: PanelProps) {
  useClock();
  const usage = useUsage(w, true);
  const branch = branchOf(w);
  const branchRef = branch || w.changes?.head;
  const roles = (["workspace", "engine", "egress"] as const).filter((r) => r === "workspace" || (r === "engine" ? w.nested : w.egress.mode !== "open"));
  const checks = w.audit?.containers.flatMap((c) => c.checks) ?? [];
  const failed = checks.filter((c) => !c.ok);
  const narrow = useNarrow();
  const app = useApp();
  return (
    <>
      {narrow && app.harnesses.find((h) => h.id === w.harness)?.switches && <Section title="Model"><div className="pad"><AgentModel w={w} trigger={(model, p) => <button type="button" className="pick" {...p}><span>{model}</span><ChevronDown className="chev" /></button>} /></div></Section>}
      <Section title="Ports"><Ports w={w} preview={openPort} /></Section>
      {app.devices.length > 0 && <Section title="Hardware" side={<span className="muted">On your machine</span>}><Hardware w={w} /></Section>}

      <Section title={plural(roles.length, "container")} side={<span className="muted">{host?.name}</span>}>
        <ul className="rows">
          {roles.map((r) => {
            const u = usage?.find((x) => x.role === r);
            return <li key={r} className="box-row" data-tip={ROLE[r][1]}><Box /><span>{ROLE[r][0]}</span><span className="muted num">{u?.memoryBytes ? `${u.cpu.toFixed(0)}%` : ""}</span><span className="muted num wide">{u?.memoryBytes ? bytes(u.memoryBytes) : ""}</span></li>;
          })}
        </ul>
      </Section>

      <Section title="Isolation" side={<Act kind="ghost" icon={RefreshCw} aria-label="Check again" data-tip="Check again" run={() => attempt(() => rpc("workspace.audit", { id: w.id }))} />}>
        {!w.audit ? <p className="muted pad">Not checked yet.</p> : (
          <details className="audit" open={failed.length > 0}>
            <summary className={failed.length ? "bad" : "good"}>{failed.length ? <ShieldX /> : <ShieldCheck />}<span>{failed.length ? `${plural(failed.length, "check")} failed` : `All ${checks.length} checks pass`}</span><time>{ago(w.audit.at)}</time><ChevronRight className="chev" /></summary>
            {w.audit.containers.map((c) => (
              <div key={c.name}><h4>{ROLE[c.role][0]}</h4><ul>{c.checks.map((k) => <li key={k.id} className={k.ok ? "" : "bad"} title={k.found}>{k.ok ? <Check /> : <CircleAlert />}{k.label}</li>)}</ul></div>
            ))}
          </details>
        )}
      </Section>

      <Section title="Network" side={<span className="muted">{NETWORK[w.egress.mode]}</span>}>
        {w.egress.mode === "open" && <p className="muted pad">It reaches the internet and whatever {host?.name ?? "the host"} can reach, but no other workspace.</p>}
        {w.egress.mode === "public" && <p className="muted pad">Private addresses, the host's network and cloud metadata are closed.</p>}
        {w.egress.mode === "allowlist" && <Allowlist w={w} />}
        {blocked.length > 0 && <>
          <h4 className="pad-x">Blocked</h4>
          <ul className="rows">{blocked.map((b) => (
            <li key={`${b.host}:${b.port}`} className="net-row"><Ban /><span title={b.why}>{b.host}{b.port !== 443 && b.port !== 80 ? `:${b.port}` : ""}</span>
              {w.egress.mode === "allowlist" && b.why === "not on the list" && <Act run={async () => { await attempt(() => rpc("workspace.allow", { id: w.id, allow: [...w.egress.allow, ruleFor(b)] }), `${b.host} is allowed now`); look(); }}>Allow</Act>}</li>
          ))}</ul>
        </>}
      </Section>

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

const ruleFor = (b: Blocked) => (b.port === 443 || b.port === 80 ? b.host : `${b.host}:${b.port}`);

function Allowlist({ w }: { w: Workspace }) {
  const [text, setText] = useState("");
  const put = (allow: string[]) => attempt(() => rpc("workspace.allow", { id: w.id, allow }));
  return (
    <>
      <ul className="rows">
        {w.egress.allow.map((a) => <li key={a} className="net-row"><Check /><span>{a}</span><IconButton icon={X} label={`Remove ${a}`} onClick={() => void put(w.egress.allow.filter((x) => x !== a))} /></li>)}
      </ul>
      <form className="inline-add" onSubmit={async (e) => { e.preventDefault(); const rule = text.trim(); if (rule && (await put([...w.egress.allow, rule])).ok) setText(""); }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a host: api.example.com" aria-label="Add a host" /><IconButton icon={Plus} label="Add" type="submit" /></form>
      <p className="muted pad small">The harness's own hosts and the common package registries are always allowed.</p>
    </>
  );
}

