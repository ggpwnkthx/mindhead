/** What waits for what, on a project's page. */

import { ArchiveRestore, ArrowRight, Bot, ListTree, Maximize, Minus, Plus, Workflow } from "lucide-react";
import { useId, useMemo, useState } from "react";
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
import { type Bounds, resetCamera, useCanvas } from "./graph/canvas.ts";
import { criticalChain, type Edge, layoutPlan, type Plan, type PlanTask, relatives } from "./graph/layout.ts";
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

interface GraphPrefs { outline?: boolean; foldIndependent?: boolean; foldFinished?: boolean }

function TaskPlan({ projectId, tasks, hasLead }: { projectId: string; tasks: Task[]; hasLead: boolean }) {
  useClock();
  const app = useApp();
  const taskLook = useTaskLook();
  const narrow = useNarrow();
  const [prefs, setPrefs] = useStored<GraphPrefs>(`graph.${projectId}`, {});
  const { outline = narrow, foldIndependent = false, foldFinished = false } = prefs;
  const pick = (patch: GraphPrefs) => {
    if (patch.foldFinished !== undefined || patch.foldIndependent !== undefined) resetCamera(projectId);
    setPrefs({ ...prefs, ...patch });
  };
  const [selected, setSelected] = useState<string>();
  // The window gets whole snapshots. Only changes to the plan should redo its geometry.
  const topology = JSON.stringify(tasks.map(({ id, name, after }) => ({ id, name, after })));
  const plan = useMemo(() => layoutPlan(JSON.parse(topology) as PlanTask[]), [topology]);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const byName = indexOf(tasks, projectId);
  const byAgent = new Map(app.workspaces.map((agent) => [agent.id, agent]));
  const chain = criticalChain(plan, new Set(tasks.filter((task) => !finished(task)).map((task) => task.id)));
  const critical = new Set(chain);
  const rows = new Map(plan.layers.flat().map((id): [string, Row] => {
    const task = byId.get(id)!;
    const agent = task.workspaceId ? byAgent.get(task.workspaceId) : undefined;
    const dependencies = plan.upstream.get(id)!.map((before) => byId.get(before)!);
    const missing = plan.missing.get(id) ?? [];
    const wait = task.state === "waiting" ? waitOf(task, app, byName) : undefined;
    const after = [...dependencies.map((before) => text(before.name)), ...missing.map((name) => `${text(name)} (missing)`)];
    const note = (limit: number) => wait ? whyOf(wait, limit) : plan.cyclic.has(id) ? "Dependency loop" : "";
    const dependenciesText = (limit: number) => after.length ? `After ${nameList(after, limit)}` : "No dependencies";
    return [id, {
      task, agent, look: taskLook(task), wait, signals: signalLines(signalsOf(task, agent, tasks)),
      note: note(200), after: dependenciesText(200), summary: note(8) || dependenciesText(8), critical: critical.has(id),
    }];
  }));
  const independent = (id: string) => !byId.get(id)!.after.length;
  const visible = new Set([...rows.keys()].filter((id) =>
    !(foldIndependent && independent(id)) && !(foldFinished && finished(byId.get(id)!)),
  ));
  const blocked = [...rows.values()].filter(({ wait }) => wait && wait.on !== "room").length;
  const detail = selected ? rows.get(selected) : undefined;

  return <>
    <Toolbar>
      <span className="graph-total">{plural(tasks.length, "task")}{blocked > 0 && ` · ${blocked} blocked`}</span>
      <div className="graph-filters">
        <Button aria-pressed={foldIndependent} onClick={() => pick({ foldIndependent: !foldIndependent })}>Fold tasks without dependencies</Button>
        <Button aria-pressed={foldFinished} onClick={() => pick({ foldFinished: !foldFinished })}>Fold finished</Button>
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
      <Diagram key={`${foldIndependent} ${foldFinished}`} {...{ projectId, plan, rows, visible, chain }} onOpen={setSelected} />
    </div>
    {outline && visible.size > 0 && <div className="graph-outline">
      <h2>Task outline</h2>
      {chain.length > 0 && <Hint>Critical chain · {nameList(chain.map((id) => text(rows.get(id)!.task.name)), 200)}</Hint>}
      <List>{[...rows].filter(([id]) => visible.has(id)).map(([id, row]) => <ListRow key={id} title={text(row.task.name)} look={row.look}
        note={<span>{row.look.label} · {row.after}{row.note && <> · {row.note}</>}{row.critical && " · Critical chain"}
          {row.task.state === "running" && row.agent && <> · <TurnTimer w={row.agent} /></>}{" "}
          <SignalBadge lines={row.signals} /></span>} onClick={() => setSelected(id)} />)}</List>
    </div>}
    {detail && <TaskDetail key={detail.task.id} row={detail} cycle={plan.cyclic.has(detail.task.id)} hasLead={hasLead} onClose={() => setSelected(undefined)} />}
  </>;
}

// A fixed drawing grid leaves room between cards for lines, even when text changes.
const card = { width: 180, height: 94 };
const columnGap = 54;
const rowGap = 24;
const rail = 24;

function drawing(plan: Plan) {
  const positions = new Map<string, Bounds>();
  const maxRows = Math.max(1, ...plan.layers.map((layer) => layer.length));
  plan.layers.forEach((layer, column) => layer.forEach((id, row) => positions.set(id, {
    x: column * (card.width + columnGap),
    y: rail + (row + (maxRows - layer.length) / 2) * (card.height + rowGap),
    ...card,
  })));
  return {
    positions,
    width: Math.max(1, plan.layers.length) * (card.width + columnGap) - columnGap + 24,
    height: rail + maxRows * (card.height + rowGap) - rowGap,
  };
}

function edgePath(edge: Edge, from: Bounds, to: Bounds) {
  const x = from.x + from.width;
  const y = from.y + from.height / 2;
  const end = to.y + to.height / 2;
  if (edge.cycle) {
    const bend = x + 20;
    const tip = edge.from === edge.to ? end - 20 : end;
    return `M${x},${y} C${bend},${y} ${bend},${tip} ${x},${tip}`;
  }
  if (to.x - x > columnGap) {
    // Lines that skip columns run above the cards so they stay visible.
    return `M${x},${y} H${x + 12} Q${x + 20},${y} ${x + 20},${y - 8} V16 Q${x + 20},8 ${x + 28},8 H${to.x - 26} Q${to.x - 18},8 ${to.x - 18},16 V${end - 8} Q${to.x - 18},${end} ${to.x - 10},${end} H${to.x}`;
  }
  const mid = (x + to.x) / 2;
  return `M${x},${y} C${mid},${y} ${mid},${end} ${to.x},${end}`;
}

function Diagram({ projectId, plan, rows, visible, chain, onOpen }: {
  projectId: string; plan: Plan; rows: Map<string, Row>; visible: Set<string>; chain: string[]; onOpen(id: string): void;
}) {
  const { positions, width, height } = useMemo(() => drawing(plan), [plan]);
  const [hover, setHover] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const pointed = hover && visible.has(hover) ? hover : focus && visible.has(focus) ? focus : undefined;
  const related = useMemo(() => pointed ? relatives(plan, pointed) : undefined, [plan, pointed]);
  const family = (id: string) => id === pointed || related?.upstream.has(id) || related?.downstream.has(id);
  const predecessor = new Map(chain.slice(1).map((id, index) => [id, chain[index]]));
  const nodes = [...visible].map((id) => positions.get(id)!);
  const left = Math.min(...nodes.map((node) => node.x));
  const right = Math.max(...nodes.map((node) => node.x + node.width));
  const all = { x: 0, y: 0, width, height };
  const view = nodes.length ? { x: left, y: 0, width: right - left + 24, height: Math.max(...nodes.map((node) => node.y + node.height)) } : all;
  const { ref, camera, zoom, fitView, grabbing, reveal, events } = useCanvas(projectId, view);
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
            {plan.edges.filter(({ from, to }) => visible.has(from) && visible.has(to)).map((edge) => {
              const { from, to } = edge;
              const holding = rows.get(to)!.task.state === "waiting" && rows.get(from)!.task.state !== "done";
              return <path key={JSON.stringify([from, to])} className="graph-edge" data-tone={holding ? "held" : undefined}
                data-critical={predecessor.get(to) === from} data-dim={!!related && !(family(from) && family(to))}
                d={edgePath(edge, positions.get(from)!, positions.get(to)!)} markerEnd={`url(#${marker})`} />;
            })}
          </svg>
          {[...rows].filter(([id]) => visible.has(id)).map(([id, row]) => {
            const { x, y, width, height } = positions.get(id)!;
            const name = text(row.task.name);
            return <Button key={id} className="graph-node" style={{ left: x, top: y, width, height }} data-tone={row.look.tone}
              data-critical={row.critical} data-related={!!related && !!family(id)} aria-haspopup="dialog"
              data-tip={`${name} · ${row.summary}`}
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
        <li><i className="graph-mark" />Waits for something else</li>
        <li><i className="graph-chain-key" data-tone="held" />Critical chain</li>
      </ul>
      <p id={label} className="graph-sr">Use the arrow keys to pan, plus or minus to zoom, and zero to fit the graph.</p>
      <p className="graph-keys" aria-hidden="true"><Kbd>↑↓←→</Kbd> Pan <Kbd>+</Kbd><Kbd>−</Kbd> Zoom <Kbd>0</Kbd> Fit</p>
    </div>
  </>;
}

function TaskDetail({ row, cycle, hasLead, onClose }: { row: Row; cycle: boolean; hasLead: boolean; onClose(): void }) {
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
