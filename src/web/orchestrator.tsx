/** A project's orchestrator: what it may use, and the tasks it has its agents at. */

import { ArrowRight, Pause, Play, Settings, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { crewOf, type Commit, type Crew, type Task, type Workspace } from "../shared/types.ts";
import { assessedBy, verdictWords } from "../shared/assessments.ts";
import { expectLine } from "../shared/expect.ts";
import { awaited, skillIds, skillOrigin, unassessed } from "../shared/skills.ts";
import { signalLines, signalsOf } from "../shared/signals.ts";
import { clockAt } from "../shared/usage.ts";
import { Counts } from "./changes.tsx";
import { ResetLeadButton } from "./dialogs.tsx";
import { wordsOn } from "./removal.ts";
import { pathOf, projectPath } from "./route.ts";
import { settingPath } from "./settings-index.ts";
import { taskLook } from "./status.ts";
import { ago, attempt, firstLine, go, plural, rpc, useApp, useClock, useSeen, statusOf, summary } from "./store.ts";
import { Act, Badge, Hint, IconButton, type Item, Menu, Pick, Section, StatusDot, Toolbar } from "./ui.tsx";
import { RightNow } from "./ui/right-now.tsx";
import { TaskHistory } from "./ui/task-history.tsx";
import { SignalBadge, SignalList } from "./ui/task-signals.tsx";
import { PROJECT_TAB } from "./views.ts";
import "./orchestrator.css";

/** Picks any number of things, but at least one. The first one picked comes first. */
export function Several({ label, prefix = "", icon: Icon, value, options, onChange }: { label: string; prefix?: string; icon?: LucideIcon; value: string[]; options: { value: string; label: string; note?: string }[]; onChange(value: string[]): void }) {
  const names = value.map((v) => options.find((o) => o.value === v)?.label ?? v);
  return (
    <Menu sticky trigger={(p) => <Pick icon={Icon} aria-label={`${label}: ${names.join(", ")}`} data-tip={label} {...p}>{prefix}{names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]}</Pick>} items={[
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

// ── Its tasks ────────────────────────────────────────────────────────────

export function TasksPanel({ w }: { w: Workspace; commits?: Commit[]; reloadRepo(): void }) {
  useClock();
  const app = useApp();
  const { crew } = useCrew(w.projectId);
  const tasks = app.tasks.filter((t) => t.projectId === w.projectId);
  const by = (...states: Task["state"][]) => tasks.filter((t) => states.includes(t.state));
  const now = by("running", "review", "failed");
  const next = by("waiting");
  const past = by("done", "dropped").toSorted((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const untold = app.untold[w.id] ?? 0;
  const paused = !!crew.paused;
  return (
    <>
      <div className="orchestrator-toolbar">
        <Toolbar>
          {(["board", "graph"] as const).map((v) => { const { icon: Icon, label, note } = PROJECT_TAB[v]; return <a key={v} className="btn ghost" href={`#${projectPath(w.projectId, v)}`} data-tip={note}><Icon />{label}</a>; })}
          <span className="grow" />
          <Act kind="ghost" icon={paused ? Play : Pause} data-tip={paused ? "Let it start agents again" : "Nothing new starts until you let it go on"} run={() => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: !paused }))}>{paused ? "Go on" : "Pause"}</Act>
          <ResetLeadButton w={w} />
          <IconButton icon={Settings} label={`What it may use: ${plural(crew.atOnce, "agent")} at once, and which ones`} onClick={() => go(settingPath(w.projectId, "orchestrator").slice(1))} />
        </Toolbar>
      </div>
      {!tasks.length && <Hint>No tasks yet. Tell it what you want to get done, in the box below its conversation. It splits that into tasks, and they show up here.</Hint>}
      {now.length > 0 && <Section title="At work" side={<span className="muted">{now.length}</span>}><ul className="tasks">{now.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {next.length > 0 && <Section title="Next" side={<span className="muted">{next.length}</span>}><ul className="tasks">{next.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {past.length > 0 && <Section title="Finished" side={<span className="muted">{past.length}</span>} folded={past.length > 8}><ul className="tasks past">{past.map((t) => <TaskRow key={t.id} task={t} all={tasks} paused={paused} />)}</ul></Section>}
      {untold > 0 && !paused && <Hint small>{plural(untold, "message")} for it. It gets them when it has finished its turn and nobody is typing in its terminal.</Hint>}
    </>
  );
}

function TaskRow({ task: t, all, paused }: { task: Task; all: Task[]; paused: boolean }) {
  const app = useApp();
  const seen = useSeen();
  const [open, setOpen] = useState(false);
  const w = app.workspaces.find((x) => x.id === t.workspaceId);
  const signals = signalLines(signalsOf(t, w, all));
  const status = w && statusOf(w, seen[w.id]);
  const { note, removal, adopted, starts } = wordsOn(t, app);
  const before = t.after.filter((name) => all.find((x) => x.name === name)?.state !== "done");
  const asked = awaited(t, app.inbox);
  const project = app.projects.find((p) => p.id === t.projectId);
  const looked = unassessed(t, project && crewOf(project), app.assessments);
  const assessed = (t.publicSkills ?? []).flatMap((s) => app.assessments.filter((a) => a.id === s.rev).map((a) => ({ s, a })));
  const line = t.state === "waiting" ? (before.length ? `After ${before.join(" and ")}` : asked.length ? `Waits for you to approve ${asked.join(" and ")}` : paused ? "Paused" : looked.length ? `Waits for the assessment of ${looked.join(" and ")}` : t.hostId && app.hosts.find((h) => h.id === t.hostId)?.state !== "online" ? `Waits for ${app.hosts.find((h) => h.id === t.hostId)?.name ?? "its host"}` : t.held ? `Waits for ${t.held.provider} until ${clockAt(t.held.until)}` : "Waits for room")
    : t.state === "running" ? (!w || !status ? "Starting" : status === "working" ? `Working on ${app.hosts.find((h) => h.id === w.hostId)?.name ?? "its host"}` : summary(w, status))
    : t.state === "review" ? `To be checked: ${firstLine(t.report)}`
    : t.state === "done" ? firstLine(t.report) || "Done"
    : firstLine(t.note) || removal || "Dropped";
  const harness = app.harnesses.find((h) => h.id === t.harness)?.name ?? t.harness;
  const changes = t.changes ?? w?.changes;
  return (
    <li className={`task ${t.state} ${status ?? ""}`}>
      <div className="task-row">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <StatusDot look={taskLook(t, status)} />
          <b>{t.name.slice(0, 200)}</b>
          <span className="task-meta"><SignalBadge lines={signals} />{adopted && <Badge tip={adopted}>Adopted</Badge>}{!!changes?.files && <Counts add={changes.additions} del={changes.deletions} />}<time>{t.state === "waiting" ? "" : ago(t.endedAt ?? t.startedAt ?? t.at)}</time></span>
          <span className="task-line">{line.slice(0, 500)}</span>
        </button>
        {w && <IconButton icon={ArrowRight} label={`Open ${t.name}`} onClick={() => go(`/w/${w.id}`)} />}
      </div>
      {open && (
        <div className="task-more">
          <p className="muted">{[`${harness}${t.model ? ` (${t.model})` : ""}`, w && `on ${app.hosts.find((h) => h.id === w.hostId)?.name}`, t.after.length > 0 && `after ${t.after.join(", ")}`, expectLine(t)].filter(Boolean).join(", ")}</p>
          {skillIds(t).length > 0 && <p className="muted">Skills for this task: {[...(t.skills ?? []), ...(t.publicSkills ?? []).map(skillOrigin)].join(", ")}</p>}
          {assessed.map(({ s, a }) => <p key={s.rev} className={a.verdict === "nothing" ? "muted" : "warn"}>{s.id} was assessed: {verdictWords(a)}, by {assessedBy(a, app.harnesses.find((h) => h.id === a.harness)?.name ?? a.harness)}.</p>)}
          {asked.length > 0 && <p>It waits for you to approve {asked.join(" and ")}. <a href={`#${pathOf({ page: "inbox", item: app.inbox.find((i) => i.skill && i.answeredAt === undefined && i.skill.projectId === t.projectId && i.skill.id === asked[0])?.id })}`}>Look at it</a></p>}
          {Object.entries(t.lacking ?? {}).map(([id, why]) => <p key={id} className="warn">Its agent hasn't got {id}: {why}</p>)}
          {adopted && <p className="muted">{adopted}</p>}
          {t.state === "running" && <RightNow w={w} />}
          {signals.length > 0 && <><h4>Signals</h4><SignalList lines={signals} /></>}
          <h4>Task</h4><pre>{t.brief.slice(0, 8000)}</pre>
          {t.report && <><h4>Report</h4><pre>{t.report.slice(0, 8000)}</pre></>}
          {note && <><h4>{t.state === "failed" ? "What went wrong" : "Why"}</h4><pre>{note.slice(0, 8000)}</pre></>}
          {starts && <><h4>Starts</h4><pre>{starts}</pre></>}
          {removal && <><h4>Its workspace</h4><pre>{removal}</pre></>}
          <TaskHistory task={t} />
          {t.state !== "done" && t.state !== "dropped" && <div className="row"><Act run={() => attempt(() => rpc("task.drop", { id: t.id }), `Dropped ${t.name}`)}>Drop this task</Act></div>}
        </div>
      )}
    </li>
  );
}
