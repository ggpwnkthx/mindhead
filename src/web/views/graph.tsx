/** What waits for what and what came from what, on a project's page. */

import { ArchiveRestore, ArrowRight, Bot, ListTree, Maximize, Minus, Plus, Workflow, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { becauseOf, cameFrom, ledTo } from "../../shared/origin.ts";
import { withoutControls } from "../../shared/plain.ts";
import { indexOf, nameList, type Wait, waitOf, whyOf } from "../../shared/waiting.ts";
import { signalLines, signalsOf } from "../../shared/signals.ts";
import type { Task, Workspace } from "../../shared/types.ts";
import { Counts } from "../changes.tsx";
import { entryLabel, entryOf, inboxOf } from "../inbox.ts";
import { unarchive } from "../organize.tsx";
import { wordsOn } from "../removal.ts";
import { pathOf } from "../route.ts";
import type { Look } from "../status.ts";
import { ago, attempt, message, plural, rpc, useApp, useClock, useNarrow, useSeen, useStore, useStored } from "../store.ts";
import { TurnTimer } from "../timers.tsx";
import { Act, Badge, Banner, Button, Dialog, Empty, Hint, IconButton, Kbd, List, ListRow, Loading, Notice, StatusBadge, Toolbar } from "../ui.tsx";
import { SignalBadge, SignalList } from "../ui/task-signals.tsx";
import { openWorkspace, useProject, useTaskLook } from "./kit.ts";
import { resetCamera, useCanvas } from "./graph/canvas.ts";
import { drawing, svgPath } from "./graph/drawing.ts";
import { around, criticalChain, layoutPlan, type Plan, type PlanTask, relatives } from "./graph/layout.ts";
import "./graph.css";

const text = (value: string, max = 160) => withoutControls(value.slice(0, max + 1)).slice(0, max) + (value.length > max ? "…" : "");
const finished = (task: Task) => task.state === "done" || task.state === "dropped";

interface Row {
  task: Task;
  agent?: Workspace;
  look: Look;
  /** What keeps a planned task from starting. */
  wait?: Wait;
  note: string;
  after: string;
  /** What it came from and why, or nothing. */
  origin: string;
  /** The same as `after`, and `origin` beside it. */
  before: string;
  summary: string;
  critical: boolean;
  signals: string[];
}

export function Graph({ projectId }: { projectId: string }) {
  const { state } = useStore();
  return <div className="graph">
    {state ? <ProjectGraph key={projectId} projectId={projectId} /> : <Loading>Reading the task plan</Loading>}
  </div>;
}

function ProjectGraph({ projectId }: { projectId: string }) {
  const project = useProject(projectId);
  const { workspaces } = useApp();
  if (!project) return <Empty icon={Workflow} title="Project unavailable">Open an existing project to see its task plan.</Empty>;
  const archived = !project.lead && workspaces.find((w) => w.projectId === projectId && w.role && w.archivedAt);
  const action = project.lead ? undefined : archived
    ? <Act kind="primary" icon={ArchiveRestore} run={() => unarchive(archived)}>Bring back the orchestrator</Act>
    : <Act kind="primary" icon={Bot} run={async () => {
      const r = await attempt(() => rpc("orchestrator.begin", { projectId }));
      if (r.ok) openWorkspace(r.value.id);
    }}>Start an orchestrator</Act>;
  if (!project.tasks.length) return <Empty icon={Workflow} title="No tasks planned" action={action}>
    The graph shows the tasks the orchestrator plans and what each task waits for.
  </Empty>;
  return <>
    {!project.lead && <Banner icon={Bot} actions={action}><p>{archived ? "The orchestrator is archived. Bring it back to continue the plan." : "This plan has no orchestrator. Nothing starts until one takes it over."}</p></Banner>}
    <TaskPlan projectId={projectId} tasks={project.tasks} hasLead={!!project.lead} />
  </>;
}

interface GraphPrefs { outline?: boolean; foldIndependent?: boolean; foldFinished?: boolean; /** The one task that is shown with its relatives, by ID. */ only?: string }

function TaskPlan({ projectId, tasks, hasLead }: { projectId: string; tasks: Task[]; hasLead: boolean }) {
  useClock();
  const app = useApp();
  const taskLook = useTaskLook();
  const narrow = useNarrow();
  const [prefs, setPrefs] = useStored<GraphPrefs>(`graph.${projectId}`, {});
  const { outline = narrow, foldIndependent = false, foldFinished = false } = prefs;
  const pick = (patch: GraphPrefs) => {
    if (patch.foldFinished !== undefined || patch.foldIndependent !== undefined || "only" in patch) resetCamera(projectId);
    setPrefs({ ...prefs, ...patch });
  };
  const [selected, setSelected] = useState<string>();
  // The window gets whole snapshots. Only changes to the plan should redo its geometry.
  const topology = JSON.stringify(tasks.map(({ id, name, after, because }) => ({ id, name, after, because })));
  const plan = useMemo(() => layoutPlan(JSON.parse(topology) as PlanTask[]), [topology]);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const byName = indexOf(tasks, projectId);
  const byAgent = new Map(app.workspaces.map((agent) => [agent.id, agent]));
  const chain = criticalChain(plan, new Set(tasks.filter((task) => !finished(task)).map((task) => task.id)));
  const critical = new Set(chain);
  const rows = new Map([...plan.layers.flat(), ...plan.alone].map((id): [string, Row] => {
    const task = byId.get(id)!;
    const agent = task.workspaceId ? byAgent.get(task.workspaceId) : undefined;
    const dependencies = plan.upstream.get(id)!.map((before) => byId.get(before)!);
    const missing = plan.missing.get(id) ?? [];
    const wait = task.state === "waiting" ? waitOf(task, app, byName) : undefined;
    const after = [...dependencies.map((before) => text(before.name)), ...missing.map((name) => `${text(name)} (missing)`)];
    const note = (limit: number) => wait ? whyOf(wait, limit) : plan.cyclic.has(id) ? "Dependency loop" : "";
    const dependenciesText = (limit: number) => after.length ? `After ${nameList(after, limit)}` : "No dependencies";
    const origin = (limit: number) => text(cameFrom(task, limit), 2000);
    const before = (limit: number) => [after.length || !origin(limit) ? dependenciesText(limit) : "", origin(limit)].filter(Boolean).join(" · ");
    return [id, {
      task, agent, look: taskLook(task), wait, signals: signalLines(signalsOf(task, agent, tasks)),
      note: note(200), after: dependenciesText(200), origin: origin(200), before: before(200), summary: note(8) || before(8), critical: critical.has(id),
    }];
  }));
  const independent = (task: Task) => !task.after.length && !becauseOf(task).length;
  // One that was dropped from the plan since doesn't leave an empty graph behind.
  const only = prefs.only ? rows.get(prefs.only) : undefined;
  const family = only && around(plan, only.task.id);
  // Its relatives are all there, also those that are folded away otherwise.
  const visible = new Set([...rows.keys()].filter((id) => family ? family.has(id) :
    !(foldIndependent && independent(byId.get(id)!)) && !(foldFinished && finished(byId.get(id)!)),
  ));
  // What was pressed is gone then, so the keyboard goes on with what took its place.
  const filters = useRef<HTMLDivElement>(null);
  const shown = useRef(only?.task.id);
  useEffect(() => {
    if (shown.current === only?.task.id) return;
    shown.current = only?.task.id;
    filters.current?.querySelector("button")?.focus();
  }, [only?.task.id]);
  const told = family ? chain.filter((id) => family.has(id)) : chain;
  const blocked = [...rows.values()].filter(({ wait }) => wait && wait.on !== "room").length;
  const detail = selected ? rows.get(selected) : undefined;

  return <>
    <Toolbar>
      <span className="graph-total">{only ? <>Only <b>{text(only.task.name)}</b> and what it is tied to · {visible.size} of {plural(tasks.length, "task")}</> :
        <>{plural(tasks.length, "task")}{blocked > 0 && ` · ${blocked} blocked`}</>}</span>
      <div className="graph-filters" ref={filters}>
        {only ? <Button icon={X} onClick={() => pick({ only: undefined })}>Show all tasks</Button> : <>
          <Button aria-pressed={foldIndependent} onClick={() => pick({ foldIndependent: !foldIndependent })}>Fold tasks without dependencies</Button>
          <Button aria-pressed={foldFinished} onClick={() => pick({ foldFinished: !foldFinished })}>Fold finished</Button>
        </>}
      </div>
      <Button icon={outline ? Workflow : ListTree} onClick={() => pick({ outline: !outline })}>{outline ? "Show graph" : "Show outline"}</Button>
    </Toolbar>
    {(plan.cyclic.size > 0 || plan.missing.size > 0) && <Banner tone="needs"><p>
      {plan.cyclic.size > 0 && plan.missing.size > 0 ? "The plan has dependency loops and missing tasks." :
        plan.cyclic.size > 0 ? "The plan has a dependency loop." : "The plan names tasks that are missing."} Open a task to see what it waits for.
    </p></Banner>}
    {!visible.size && <Empty title="All tasks are folded away" action={<Button onClick={() => pick({ foldIndependent: false, foldFinished: false })}>Show all tasks</Button>}>
      Show all tasks to see the full plan.
    </Empty>}
    <div className="graph-diagram" hidden={outline || !visible.size}>
      <Diagram key={`${foldIndependent} ${foldFinished} ${only?.task.id}`} {...{ projectId, plan, rows, visible, chain }} onOpen={setSelected} />
    </div>
    {outline && visible.size > 0 && <div className="graph-outline">
      <h2>Task outline</h2>
      {told.length > 0 && <Hint>Critical chain · {nameList(told.map((id) => text(rows.get(id)!.task.name)), 200)}</Hint>}
      <List>{[...rows].filter(([id]) => visible.has(id)).map(([id, row]) => <ListRow key={id} title={text(row.task.name)} look={row.look}
        note={<span>{row.look.label} · {row.before}{row.note && <> · {row.note}</>}{row.critical && " · Critical chain"}
          {row.task.state === "running" && row.agent && <> · <TurnTimer w={row.agent} /></>}{" "}
          <SignalBadge lines={row.signals} /></span>} onClick={() => setSelected(id)} />)}</List>
    </div>}
    {detail && <TaskDetail key={detail.task.id} row={detail} cycle={plan.cyclic.has(detail.task.id)} hasLead={hasLead}
      ledTo={ledTo(detail.task.name, tasks)} onClose={() => setSelected(undefined)}
      onOnly={only !== detail && around(plan, detail.task.id).size > 1 ? () => { setSelected(undefined); pick({ only: detail.task.id }); } : undefined} />}
  </>;
}

function Diagram({ projectId, plan, rows, visible, chain, onOpen }: {
  projectId: string; plan: Plan; rows: Map<string, Row>; visible: Set<string>; chain: string[]; onOpen(id: string): void;
}) {
  const shown = JSON.stringify([...visible]);
  const { positions, lines, heading, width, height } = useMemo(() => drawing(plan, new Set(JSON.parse(shown) as string[])), [plan, shown]);
  const [hover, setHover] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const pointed = hover && visible.has(hover) ? hover : focus && visible.has(focus) ? focus : undefined;
  const related = useMemo(() => pointed ? relatives(plan, pointed) : undefined, [plan, pointed]);
  const family = (id: string) => id === pointed || related?.upstream.has(id) || related?.downstream.has(id);
  const predecessor = new Map(chain.slice(1).map((id, index) => [id, chain[index]]));
  const { ref, camera, zoom, fitView, grabbing, reveal, events } = useCanvas(projectId, { x: 0, y: 0, width, height });
  const label = useId();
  const marker = useId();

  return <>
    <div className="graph-frame">
      <div className="graph-canvas" ref={ref} tabIndex={0} role="region" aria-label="Task dependency graph" aria-describedby={label} aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown = - 0"
        data-grabbing={grabbing} {...events}>
        <div className="graph-drawing" style={{ width, height, transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
          <svg className="graph-edges" width={width} height={height} aria-hidden="true">
            <defs><marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M0 0L8 4L0 8Z" fill="context-stroke" />
            </marker></defs>
            {lines.map((line) => {
              const { from, to, kind } = line.edge;
              const holding = kind === "after" && rows.get(to)!.task.state === "waiting" && rows.get(from)!.task.state !== "done";
              return { line, from, to, kind, holding, critical: kind === "after" && predecessor.get(to) === from };
              // Where lines of one task share a way, what still blocks is on top.
            }).sort((a, b) => Number(a.holding) - Number(b.holding) || Number(a.critical) - Number(b.critical)).map(({ line, from, to, kind, holding, critical }) =>
              <path key={JSON.stringify([from, to])} className="graph-edge" data-kind={kind} data-tone={holding ? "held" : undefined}
                data-critical={critical} data-dim={!!related && !(family(from) && family(to))}
                d={svgPath(line)} markerEnd={`url(#${marker})`} />)}
          </svg>
          {heading && <h2 className="graph-alone" style={{ left: heading.x, top: heading.y }}>{plural(heading.count, "task")} on {heading.count === 1 ? "its" : "their"} own</h2>}
          {[...rows].filter(([id]) => visible.has(id)).map(([id, row]) => {
            const { x, y, width, height } = positions.get(id)!;
            const name = text(row.task.name);
            return <Button key={id} className="graph-node" style={{ left: x, top: y, width, height }} data-tone={row.look.tone}
              data-critical={row.critical} data-related={!!related && !!family(id)} aria-haspopup="dialog"
              data-tip={[name, row.summary, row.wait && row.origin].filter(Boolean).join(" · ")}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(id); }} onPointerLeave={() => setHover(undefined)}
              onFocus={(e) => { setFocus(id); if (e.currentTarget.matches(":focus-visible")) reveal(positions.get(id)!); }}
              onBlur={() => setFocus(undefined)} onClick={() => onOpen(id)}>
              {row.wait && row.wait.on !== "tasks" && row.wait.on !== "room" && <i className="graph-mark" aria-hidden="true" />}
              <span className="graph-node-title"><strong>{name}</strong><SignalBadge lines={row.signals} /></span>
              <span className="graph-node-status"><StatusBadge look={row.look} /></span>
              {row.task.state === "running" && row.agent ? <TurnTimer w={row.agent} /> :
                <span className="graph-node-note">{row.summary}</span>}
              {row.critical && <span className="graph-sr">Critical chain</span>}
            </Button>;
          })}
        </div>
      </div>
      <div className="graph-zoom" aria-label="Graph zoom" role="group">
        <IconButton icon={Minus} label="Zoom out" onClick={() => zoom(0.8)} />
        <span>{Math.round(camera.scale * 100)}%</span>
        <IconButton icon={Plus} label="Zoom in" onClick={() => zoom(1.25)} />
        <IconButton icon={Maximize} label="Fit to view" onClick={fitView} />
      </div>
    </div>
    <div className="graph-caption">
      <ul aria-label="Legend" className="graph-legend">
        <li><i data-tone="held" />Still blocks</li>
        <li><i />Doesn’t block</li>
        <li><i data-kind="because" />Came from</li>
        <li><i className="graph-mark" />Waits for something else</li>
        <li><i className="graph-chain-key" data-tone="held" />Critical chain</li>
      </ul>
      <p id={label} className="graph-sr">Use the arrow keys to pan, plus or minus to zoom, and zero to fit the graph.</p>
      <p className="graph-keys" aria-hidden="true"><Kbd>↑↓←→</Kbd> Pan <Kbd>+</Kbd><Kbd>−</Kbd> Zoom <Kbd>0</Kbd> Fit</p>
    </div>
  </>;
}

function TaskDetail({ row, cycle, hasLead, ledTo, onOnly, onClose }: {
  row: Row; cycle: boolean; hasLead: boolean; /** What came from it, by name. */ ledTo: string[]; /** Not for a task that nothing is tied to. */ onOnly?(): void; onClose(): void;
}) {
  const app = useApp();
  const { harnesses, hosts } = app;
  const { task, agent } = row;
  const { note, removal, starts } = wordsOn(task, app);
  const { needs } = inboxOf(app, useSeen());
  const approval = hasLead && row.wait?.on === "approval" ? entryOf(needs, { task }) : undefined;
  const [confirmDrop, setConfirm] = useState(false);
  const canDrop = !finished(task);
  const confirm = confirmDrop && canDrop;
  const [error, setError] = useState("");
  const harnessId = agent?.harness ?? task.harness;
  const hostId = agent?.hostId ?? task.hostId;
  const model = agent?.model ?? task.model;
  const changes = task.changes ?? agent?.changes;
  const drop = async () => {
    setError("");
    try {
      await rpc("task.drop", { id: task.id });
      onClose();
    } catch (err) {
      setError(`Couldn’t drop the task. ${text(message(err), 240).replace(/[.]+$/, "")}. Try again.`);
    }
  };

  return <Dialog title={text(task.name)} onClose={onClose} footer={confirm ? <>
    <Button kind="ghost" autoFocus onClick={() => { setConfirm(false); setError(""); }}>Cancel</Button>
    <Act kind="danger" run={drop}>Drop task</Act>
  </> : <>
    {onOnly && <Button onClick={onOnly}>Show only this</Button>}
    {canDrop && <Button onClick={() => setConfirm(true)}>Drop task</Button>}
    {approval && <a className="btn primary" href={`#${pathOf({ page: "inbox", item: approval.key })}`}>{entryLabel(approval)}</a>}
    {agent && <Button kind="primary" icon={ArrowRight} onClick={() => { onClose(); openWorkspace(agent.id); }}>Open agent</Button>}
  </>}>
    {error && <Notice tone="failed">{error}</Notice>}
    {confirm ? <p>Drop this task? {agent && !agent.archivedAt && "Its agent will be removed. "}Tasks that wait for it can’t start until the orchestrator changes the plan.</p> : <>
      <div className="graph-detail-status"><StatusBadge look={row.look} />{row.critical && <Badge>Critical chain</Badge>}{task.state === "running" && agent && <TurnTimer w={agent} />}</div>
      <SignalList lines={row.signals} />
      {row.note && <p>{row.note}.</p>}
      {cycle && <Notice>This task is part of a dependency loop.{hasLead && " Ask the orchestrator to check the plan."}</Notice>}
      <dl className="graph-detail-meta">
        <dt>Dependencies</dt><dd>{row.after}</dd>
        {row.origin && <><dt>Origin</dt><dd>{row.origin}</dd></>}
        {ledTo.length > 0 && <><dt>Led to</dt><dd>{nameList(ledTo.map((name) => text(name)), 200)}</dd></>}
        <dt>Harness</dt><dd>{text(harnesses.find((h) => h.id === harnessId)?.name ?? harnessId)}</dd>
        <dt>Model</dt><dd>{model ? text(model) : "Harness default"}</dd>
        <dt>Host</dt><dd>{hostId ? text(hosts.find((h) => h.id === hostId)?.name ?? hostId) : "Any host with room"}</dd>
        {changes && <><dt>Changes</dt><dd>{plural(changes.files, "file")} <Counts add={changes.additions} del={changes.deletions} /></dd></>}
        {task.startedAt && <><dt>Started</dt><dd>{ago(task.startedAt)} ago</dd></>}
      </dl>
      <div><h3>Brief</h3><pre>{text(task.brief, 6000)}</pre></div>
      {task.report && <div><h3>Report</h3><pre>{text(task.report, 6000)}</pre></div>}
      {note && <div><h3>{task.state === "failed" ? "What went wrong" : "Why it was dropped"}</h3><pre>{text(note, 2000)}</pre></div>}
      {starts && <div><h3>Starts</h3><pre>{text(starts, 4000)}</pre></div>}
      {removal && <div><h3>Its workspace</h3><pre>{removal}</pre></div>}
    </>}
  </Dialog>;
}
