/** A project's orchestrator: what it may use, and the tasks it has its agents at. */

import { ArrowRight, Check, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleDashed, CircleSlash, Eye, Pause, Play, Settings, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { crewOf, type Commit, type Crew, type Task, type Workspace } from "../shared/types.ts";
import { clockAt } from "../shared/usage.ts";
import { Counts } from "./changes.tsx";
import { BranchLine } from "./repo-view.tsx";
import { Section } from "./panel.tsx";
import { ago, attempt, firstLine, go, plural, rpc, statusOf, summary, useApp, useClock, useSeen } from "./store.ts";
import { Act, Button, Choice, IconButton, type Item, Menu, StatusDot } from "./ui.tsx";
import "./orchestrator.css";

/** Picks any number of things, but at least one. The first one picked comes first. */
export function Several({ label, prefix = "", icon: Icon, value, options, onChange }: { label: string; prefix?: string; icon?: LucideIcon; value: string[]; options: { value: string; label: string; note?: string }[]; onChange(value: string[]): void }) {
  const names = value.map((v) => options.find((o) => o.value === v)?.label ?? v);
  return (
    <Menu sticky trigger={(p) => <button type="button" className="pick" aria-label={`${label}: ${names.join(", ")}`} data-tip={label} {...p}>{Icon && <Icon />}<span>{prefix}{names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]}</span><ChevronDown className="chev" /></button>} items={[
      { title: label },
      ...options.map((o): Item => ({ label: o.label, note: o.note, checked: value.includes(o.value), run: () => onChange(value.includes(o.value) ? (value.length > 1 ? value.filter((v) => v !== o.value) : value) : [...value, o.value]) })),
    ]} />
  );
}

export const AT_ONCE = [1, 2, 3, 4, 6, 8, 12, 16].map((n) => ({ value: String(n), label: `${n} at once` }));

export function useCrew(projectId: string): { crew: Crew; harnesses: { value: string; label: string }[]; hosts: { value: string; label: string; note?: string }[]; save(patch: Partial<Crew>): Promise<unknown> } {
  const app = useApp();
  return {
    crew: crewOf(app.projects.find((p) => p.id === projectId)!),
    harnesses: app.harnesses.filter((h) => h.id !== "shell").map((h) => ({ value: h.id, label: h.name })),
    hosts: app.hosts.map((h) => ({ value: h.id, label: h.name, note: h.state === "online" ? `${h.facts!.cpus} CPUs` : "Offline" })),
    save: (crew) => attempt(() => rpc("orchestrator.update", { projectId, crew })),
  };
}

// ── The list beside its terminal ─────────────────────────────────────────

export function TasksPanel({ w, commits, reloadRepo }: { w: Workspace; commits?: Commit[]; reloadRepo(): void }) {
  useClock();
  const app = useApp();
  const { crew, save } = useCrew(w.projectId);
  const tasks = app.tasks.filter((t) => t.projectId === w.projectId);
  const by = (...states: Task["state"][]) => tasks.filter((t) => states.includes(t.state));
  const now = by("running", "review", "failed");
  const next = by("waiting");
  const past = by("done", "dropped").toSorted((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const untold = app.untold[w.id] ?? 0;
  const paused = !!crew.paused;
  return (
    <>
      <BranchLine w={w} commits={commits} reload={reloadRepo} />
      <div className="crew">
        <Choice label="Agents at the same time" value={String(crew.atOnce)} onChange={(v) => void save({ atOnce: Number(v) })} options={AT_ONCE} />
        <span className="grow" />
        <Act kind="ghost" icon={paused ? Play : Pause} run={() => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: !paused }))}>{paused ? "Go on" : "Pause"}</Act>
        <IconButton icon={Settings} label="What it may use" onClick={() => go(`/settings/projects/${w.projectId}`)} />
      </div>
      {!tasks.length && <p className="muted pad">What it plans shows up here. Tell it what you want in its terminal.</p>}
      {now.length > 0 && <Section title="At work"><ul className="tasks">{now.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {next.length > 0 && <Section title="Next"><ul className="tasks">{next.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {past.length > 0 && <Section title={`Finished, ${past.length}`} folded={past.length > 8}><ul className="tasks past">{past.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {untold > 0 && !paused && <p className="muted pad small">{plural(untold, "message")} for it. It gets them when it has finished its turn and nobody is typing in its terminal.</p>}
    </>
  );
}

const ICONS: Partial<Record<Task["state"], [LucideIcon, string]>> = { waiting: [CircleDashed, ""], review: [Eye, "blue"], failed: [CircleAlert, "red"], done: [CircleCheck, "green"], dropped: [CircleSlash, ""], running: [CircleDashed, "blue"] };

function TaskRow({ task: t, all, paused }: { task: Task; all: Task[]; paused: boolean }) {
  const app = useApp();
  const seen = useSeen();
  const [open, setOpen] = useState(false);
  const w = app.workspaces.find((x) => x.id === t.workspaceId);
  const status = w && statusOf(w, seen[w.id]);
  const [Icon, tone] = ICONS[t.state]!;
  const before = t.after.filter((name) => all.find((x) => x.name === name)?.state !== "done");
  const line = t.state === "waiting" ? (before.length ? `After ${before.join(" and ")}` : paused ? "Paused" : t.hostId && app.hosts.find((h) => h.id === t.hostId)?.state !== "online" ? `Waits for ${app.hosts.find((h) => h.id === t.hostId)?.name ?? "its host"}` : t.held ? `Waits for ${t.held.provider} until ${clockAt(t.held.until)}` : "Waits for room")
    : t.state === "running" ? (!w || !status ? "Starting" : status === "working" ? `Working on ${app.hosts.find((h) => h.id === w.hostId)?.name ?? "its host"}` : summary(w, status))
    : t.state === "review" ? `To be checked: ${firstLine(t.report)}`
    : t.state === "done" ? firstLine(t.report) || "Done"
    : firstLine(t.note) || "Dropped";
  const harness = app.harnesses.find((h) => h.id === t.harness)?.name ?? t.harness;
  const changes = t.changes ?? w?.changes;
  return (
    <li className={`task ${t.state} ${status ?? ""}`}>
      <div className="task-row">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t.state === "running" && status ? <StatusDot status={status} /> : <Icon className={`task-icon ${tone}`} />}
          <b>{t.name}</b>
          <span className="task-meta">{!!changes?.files && <Counts add={changes.additions} del={changes.deletions} />}<time>{t.state === "waiting" ? "" : ago(t.endedAt ?? t.startedAt ?? t.at)}</time></span>
          <span className="task-line">{line}</span>
        </button>
        {w && <IconButton icon={ArrowRight} label={`Open ${t.name}`} onClick={() => go(`/w/${w.id}`)} />}
      </div>
      {open && (
        <div className="task-more">
          <p className="muted">{[`${harness}${t.model ? ` (${t.model})` : ""}`, w && `on ${app.hosts.find((h) => h.id === w.hostId)?.name}`, t.after.length > 0 && `after ${t.after.join(", ")}`].filter(Boolean).join(", ")}</p>
          <h4>Task</h4><pre>{t.brief}</pre>
          {t.report && <><h4>Report</h4><pre>{t.report}</pre></>}
          {t.note && <><h4>{t.state === "failed" ? "What went wrong" : "Why"}</h4><pre>{t.note}</pre></>}
          {t.state !== "done" && t.state !== "dropped" && <div className="row"><Act run={() => attempt(() => rpc("task.drop", { id: t.id }), `Dropped ${t.name}`)}>Drop this task</Act></div>}
        </div>
      )}
    </li>
  );
}

// ── In its own window, above the terminal ────────────────────────────────

export function PausedBanner({ w }: { w: Workspace }) {
  const { crew } = useCrew(w.projectId);
  if (!w.role || !crew.paused) return null;
  const limit = crew.paused === "limit";
  return (
    <div className={`banner ${limit ? "wait" : ""}`}><Pause />
      <p>{limit ? <><b>Mindhead paused it after 30 new agents.</b><span>Have a look at what it's doing, then let it go on. The count starts again from there.</span></> : <>Paused. Agents that are at work finish; nothing new starts, and it isn't told anything until you let it go on.</>}</p>
      <Act kind={limit ? "primary" : "plain"} icon={Play} run={() => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: false }))}>Go on</Act>
    </div>
  );
}

/** In an agent's window: what it asked the orchestrator. A person may be quicker. */
export function AskedOrchestrator({ w }: { w: Workspace }) {
  const app = useApp();
  const [answering, setAnswering] = useState(false);
  const [text, setText] = useState("");
  const item = app.inbox.find((i) => i.workspaceId === w.id && i.kind === "ask" && i.to !== "user" && i.answeredAt === undefined);
  if (!item) return null;
  const who = app.workspaces.find((x) => x.id === item.to);
  const send = async () => { if ((await attempt(() => rpc("inbox.answer", { id: item.id, answer: text }), "Answered")).ok) { setAnswering(false); setText(""); } };
  return (
    <div className="banner"><ChevronRight />
      <div className="grow"><p><b>It asked {who?.role ? "the orchestrator" : (who?.name ?? "another agent")}</b><span>{item.body}</span></p>
        {answering && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void send(); }}><input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label="Your answer" /><Act kind="primary" icon={Check} disabled={!text.trim()} run={send}>Answer</Act></form>}
      </div>
      {!answering && <Button onClick={() => setAnswering(true)}>Answer it yourself</Button>}
    </div>
  );
}
