/**
 * The work of a project by how far it is, on the project's page: every agent and
 * every planned task is a card, in the column that says what happens next.
 */

import { ArrowRight, Check, CirclePlay, Columns3, Ellipsis, FileDiff, GitPullRequest, IdCard, MessageCircleQuestionMark, Plus, Trash2, Workflow } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import type { Task, Workspace } from "../../shared/types.ts";
import { Counts } from "../changes.tsx";
import { PublishDialog, RemoveDialog, UpdateDialog } from "../dialogs.tsx";
import { archive, unarchive } from "../organize.tsx";
import { projectPath, workspacePath } from "../route.ts";
import { useCommits } from "../repo-view.tsx";
import { RenameDialog, workspaceMenu } from "../sidebar.tsx";
import { workspaceLook } from "../status.ts";
import { ago, attempt, firstLine, plural, rpc, summary, titleOf, useApp, useClock, useNarrow, useStored } from "../store.ts";
import { CacheTimer, TurnTimer } from "../timers.tsx";
import { Act, Badge, Button, Choice, Confirm, Count, Empty, IconButton, type Item, MenuList, PullIcon, Section, StatusBadge, StatusDot, Tabs, Toolbar } from "../ui.tsx";
import { type Card, cardsOf, COLUMN_NAMES, COLUMNS, type Column, type Move, movesOf, whyWaiting, workOf } from "./board-model.ts";
import { newAgent, openTab, openWorkspace, useStatus, useTaskLook } from "./kit.ts";
import "./board.css";

/** What an empty column would hold. */
const EMPTY: Record<Column, string> = {
  planned: "Tasks whose turn hasn't come.",
  working: "Agents that are at it.",
  needs: "Nothing waits for you.",
  check: "Finished work that hasn't been published.",
  idle: "Agents with nothing to do, or stopped.",
  done: "Work that is published, merged or finished.",
};

const EVERYTHING = "all";
interface Filters { everywhere?: boolean; kind?: string; harness?: string; host?: string }

/** Text of a workspace is shown cut off, and never more of it than this gets into the page. */
const cut = (text: string, length = 300) => (text.length > length ? `${text.slice(0, length)}…` : text);

type Dialogs = { kind: "rename" | "remove" | "publish" | "update"; id: string } | { kind: "drop" | "archive"; card: Card };

export function Board({ projectId }: { projectId: string }) {
  const app = useApp();
  const narrow = useNarrow();
  const status = useStatus();
  const [stored, setFilters] = useStored<Filters>(`board.${projectId}`, {});
  const [tab, setTab] = useState<Column>();
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; key: string }>();
  const [dialog, setDialog] = useState<Dialogs>();
  const [drag, setDrag] = useState<string>();
  const [over, setOver] = useState<Column>();
  useClock();
  // A card that changes column while it is dragged is made anew, and the old one never says that the drag is over. The pointer moving again does.
  useEffect(() => {
    if (!drag) return;
    const over = () => { setDrag(undefined); setOver(undefined); };
    window.addEventListener("pointermove", over);
    return () => window.removeEventListener("pointermove", over);
  }, [drag]);

  const project = app.projects.find((p) => p.id === projectId);
  const everywhere = !!stored.everywhere;
  const ids = new Set(everywhere ? app.projects.map((p) => p.id) : [projectId]);
  const all = project ? cardsOf(app, ids, (w) => status(w).status) : [];
  const moved = useMoved(all);
  const target = dialog && "id" in dialog ? app.workspaces.find((w) => w.id === dialog.id) : undefined;
  const { commits } = useCommits(dialog?.kind === "publish" ? target : undefined);
  if (!project) return <div className="board"><Empty title="That project is gone">It was removed from Mindhead.</Empty></div>;

  const harnessOf = (c: Card) => c.w?.harness ?? c.task!.harness;
  const hostOf = (c: Card) => c.w?.hostId ?? c.task?.hostId;
  const nameOfHarness = (id: string) => app.harnesses.find((h) => h.id === id)?.name ?? id;
  const nameOfHost = (id: string) => app.hosts.find((h) => h.id === id)?.name ?? id;
  const harnesses = [...new Set(all.map(harnessOf))];
  const hosts = [...new Set(all.map(hostOf).filter((h) => h !== undefined))];
  const hasTasks = all.some((c) => c.task);
  // A filter that nothing on the board has any more would hide everything with no way to tell why.
  const filters = {
    kind: hasTasks ? stored.kind : undefined,
    harness: stored.harness && harnesses.includes(stored.harness) ? stored.harness : undefined,
    host: stored.host && hosts.includes(stored.host) ? stored.host : undefined,
  };
  const cards = all.filter((c) => (!filters.kind || (filters.kind === "tasks") === !!c.task) && (!filters.harness || harnessOf(c) === filters.harness) && (!filters.host || hostOf(c) === filters.host));
  const pick = (patch: Filters) => setFilters({ ...stored, ...patch });

  // Without an orchestrator nothing is ever planned, so there is no column for it.
  const columns = COLUMNS.filter((c) => c !== "planned" || hasTasks);
  const inColumn = (column: Column) => cards.filter((c) => c.column === column);
  const front = tab && columns.includes(tab) ? tab : inColumn("needs").length ? "needs" : columns.find((c) => inColumn(c).length) ?? "working";

  const dragged = drag ? cards.find((c) => c.key === drag) : undefined;
  const moves = dragged ? movesOf(dragged) : {};
  const act = (card: Card, move: Move) => {
    if (move === "drop" || move === "archive") setDialog({ kind: move, card });
    else if (move === "bringBack") void unarchive(card.w!);
    else void attempt(() => rpc(move === "start" ? "workspace.start" : "workspace.stop", { id: card.w!.id }));
  };
  const drop = (column: Column) => {
    const move = moves[column];
    setDrag(undefined);
    setOver(undefined);
    if (dragged && move) act(dragged, move);
  };

  const card = (c: Card) => (
    <CardView key={c.key} card={c} moved={moved.has(c.key)} showProject={everywhere} dragged={drag === c.key}
      onMenu={(x, y) => setMenu({ at: { x, y }, key: c.key })}
      onDrag={narrow || !Object.keys(movesOf(c)).length ? undefined : (on) => { setDrag(on ? c.key : undefined); if (!on) setOver(undefined); }} />
  );
  const column = (name: Column) => {
    const here = inColumn(name);
    const shown = here.filter((c) => !c.folded);
    const folded = here.filter((c) => c.folded);
    return (
      <section key={name} className={`board-column ${dragged ? (moves[name] ? "takes" : "refuses") : ""} ${over === name ? "over" : ""}`} aria-label={`${COLUMN_NAMES[name]}, ${plural(here.length, "card")}`} data-column={name}
        onDragOver={(e: DragEvent) => { if (moves[name]) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(name); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(undefined); }}
        onDrop={(e) => { e.preventDefault(); drop(name); }}>
        {!narrow && <h2>{COLUMN_NAMES[name]}<span>{here.length}</span></h2>}
        {dragged && moves[name] && <p className="board-takes">{MOVE_WORDS[moves[name]]}</p>}
        <div className="board-cards">
          {shown.length > 0 && <ul>{shown.map(card)}</ul>}
          {!here.length && <p className="board-none">{EMPTY[name]}</p>}
          {folded.length > 0 && <Section title={`Dropped and archived, ${folded.length}`} folded><ul>{folded.map(card)}</ul></Section>}
        </div>
      </section>
    );
  };

  const open = menu ? cards.find((c) => c.key === menu.key) : undefined;
  return (
    <div className="board">
      <Toolbar>
        {app.projects.length > 1 && <Choice label="Which projects" value={everywhere ? "all" : "one"} onChange={(v) => pick({ everywhere: v === "all" })} options={[{ value: "one", label: "This project" }, { value: "all", label: "All projects" }]} />}
        {hasTasks && <Choice label="What kind of work" value={filters.kind ?? EVERYTHING} onChange={(v) => pick({ kind: v === EVERYTHING ? undefined : v })} options={[{ value: EVERYTHING, label: "All work" }, { value: "tasks", label: "Planned tasks" }, { value: "own", label: "Other agents" }]} />}
        {harnesses.length > 1 && <Choice label="Harness" value={filters.harness ?? EVERYTHING} onChange={(v) => pick({ harness: v === EVERYTHING ? undefined : v })} options={[{ value: EVERYTHING, label: "Every harness" }, ...harnesses.map((h) => ({ value: h, label: nameOfHarness(h) }))]} />}
        {hosts.length > 1 && <Choice label="Host" value={filters.host ?? EVERYTHING} onChange={(v) => pick({ host: v === EVERYTHING ? undefined : v })} options={[{ value: EVERYTHING, label: "Every host" }, ...hosts.map((h) => ({ value: h, label: nameOfHost(h) }))]} />}
        <span className="grow" />
        {hasTasks && <a className="btn ghost board-graph" href={`#${projectPath(projectId, "graph")}`} aria-label="Task graph"><Workflow /><span>Task graph</span></a>}
      </Toolbar>
      {!all.length ? <Empty icon={Columns3} title="Nothing on the board yet" action={<Button kind="primary" icon={Plus} onClick={() => newAgent(projectId)}>New agent</Button>}>Every agent and every task the orchestrator plans shows up here, by how far it is.</Empty>
        : narrow ? <>
          <Tabs<Column> label="Columns" value={front} onChange={setTab} items={columns.map((c) => ({ value: c, label: COLUMN_NAMES[c], count: inColumn(c).length, tone: c === "needs" ? "needs" : undefined }))} />
          <div className="board-one">{column(front)}</div>
        </> : <div className="board-columns">{columns.map(column)}</div>}
      {menu && open && <MenuList at={menu.at} onClose={() => setMenu(undefined)} items={menuOf(app, open, setDialog, act)} />}
      {dialog?.kind === "rename" && target && <RenameDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "update" && target && <UpdateDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "remove" && target && <RemoveDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "publish" && target && <PublishDialog w={target} commits={commits} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "archive" && (
        <Confirm title={`Archive ${titleOf(dialog.card.w!)}?`} action="Archive" onClose={() => setDialog(undefined)} run={async () => { await archive(dialog.card.w!); return true; }}>
          <p>It stops and is put out of the way. You can bring it back.</p>
        </Confirm>
      )}
      {dialog?.kind === "drop" && <DropTask card={dialog.card} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

const MOVE_WORDS: Record<Move, string> = { start: "Drop here to start it", stop: "Drop here to stop it", drop: "Drop here to drop the task", archive: "Drop here to archive it", bringBack: "Drop here to bring it back" };

function DropTask({ card: c, onClose }: { card: Card; onClose(): void }) {
  const t = c.task!;
  return (
    <Confirm title={`Drop the task ${t.name}?`} action="Drop the task" danger onClose={onClose} run={async () => (await attempt(() => rpc("task.drop", { id: t.id }), `Dropped ${t.name}`)).ok}>
      <p>{!c.w ? "It won't be started. The orchestrator is told." : c.w.archivedAt ? "Its archived agent stays. The orchestrator is told." : "Its agent is removed, with what it did saved in the project's mirror first. The orchestrator is told."}</p>
    </Confirm>
  );
}

/** What a card's menu has: what goes with its state first, then what every agent's menu has. */
export function menuOf(app: ReturnType<typeof useApp>, c: Card, show: (dialog: Dialogs) => void, act: (c: Card, move: Move) => void): Item[] {
  const { w, task, report } = c;
  const items: Item[] = [];
  if (w && !w.archivedAt) {
    items.push({ label: "Open", icon: ArrowRight, run: () => openWorkspace(w.id) });
    if (c.ask) items.push({ label: "Answer", icon: MessageCircleQuestionMark, run: () => focusAnswer(c.key) });
    if (w.agent.signedOut && w.state === "running") items.push({ label: "Sign in", icon: IdCard, run: () => openWorkspace(w.id) });
    if (w.changes?.files) items.push({ label: "Review changes", icon: FileDiff, run: () => openTab(w.id, { tab: "changes" }) });
    if (report) items.push({ label: "Mark its report as read", icon: Check, run: () => void attempt(() => rpc("inbox.answer", { id: report.id, answer: "read" })) });
  }
  if (task && task.state !== "done" && task.state !== "dropped") items.push({ label: "Drop the task", icon: Trash2, danger: true, run: () => act(c, "drop") });
  if (w) {
    if (items.length) items.push("line");
    items.push(...workspaceMenu(app, w, (kind) => show({ kind, id: w.id })));
  }
  return items;
}

const answerId = (key: string) => `board-answer-${key}`;
// Once the menu has closed and given the focus back to where it was opened.
const focusAnswer = (key: string) => void setTimeout(() => document.getElementById(answerId(key))?.focus(), 0);

/** The cards that changed column just now, which may say so by coming in softly. */
function useMoved(cards: Card[]): Set<string> {
  const before = useRef(new Map<string, Column>());
  const moved = new Set(cards.filter((c) => before.current.has(c.key) && before.current.get(c.key) !== c.column).map((c) => c.key));
  useEffect(() => { before.current = new Map(cards.map((c) => [c.key, c.column])); });
  return moved;
}

function CardView({ card: c, moved, showProject, dragged, onMenu, onDrag }: { card: Card; moved: boolean; showProject: boolean; dragged: boolean; onMenu(x: number, y: number): void; onDrag?(on: boolean): void }) {
  const app = useApp();
  const status = useStatus();
  const taskLook = useTaskLook();
  const [open, setOpen] = useState(false);
  // What is typed in can't be selected with the mouse while the card around it can be dragged.
  const [typing, setTyping] = useState(false);
  const { w, task } = c;
  const name = task?.name ?? titleOf(w!);
  const archived = !!w?.archivedAt;
  const asks = !!(c.ask || c.publish);
  // An agent that asked to publish is idle as far as its status goes, but it does wait for the person.
  // A task's badge speaks for its task, unless its agent is why the card is where it is.
  const agents = w && (!task || (c.column === "needs" && (c.status === "waiting" || c.status === "failed")) || (c.column === "working" && task.state === "done"));
  const look = archived ? workspaceLook("stopped") : asks ? workspaceLook("waiting") : agents ? status(w).look : taskLook(task!);
  const words = archived ? "Archived" : c.publish && !c.ask ? "Wants to publish" : undefined;
  const harnessId = w?.harness ?? task!.harness;
  const harness = app.harnesses.find((h) => h.id === harnessId)?.name ?? harnessId;
  const model = w?.model ?? task?.model;
  const host = app.hosts.find((h) => h.id === (w?.hostId ?? task?.hostId))?.name;
  const changes = w?.changes ?? task?.changes;
  const work = w && workOf(w);
  const queued = w ? app.queued[w.id] : undefined;
  const line = cut(lineOf(app, c));
  const who = waitsFor(app, c);
  return (
    <li className={`board-card ${moved ? "moved" : ""} ${dragged ? "dragged" : ""}`} data-tone={look.tone} data-card={name}
      draggable={onDrag && !typing ? true : undefined}
      onDragStart={onDrag && ((e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); onDrag(true); })}
      onDragEnd={onDrag && (() => onDrag(false))}
      onContextMenu={w || (task && task.state !== "done" && task.state !== "dropped") ? (e) => { if ((e.target as Element).closest("input")) return; e.preventDefault(); onMenu(e.clientX, e.clientY); } : undefined}>
      <div className="board-title">
        <StatusDot look={look} quiet />
        {/* The title covers the card, so that a click anywhere on it opens the agent. */}
        {w ? <a href={`#${workspacePath(w.id)}`} draggable={false}>{name}</a> : <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{name}</button>}
        {(w || (task && task.state !== "done" && task.state !== "dropped")) && <IconButton icon={Ellipsis} label={`More for ${name}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onMenu(b.left, b.bottom + 2); }} />}
      </div>
      {showProject && <p className="board-project">{app.projects.find((p) => p.id === c.projectId)?.name}</p>}
      {line && <p className="board-line">{line}</p>}
      <div className="board-badges">
        <StatusBadge look={look}>{words}</StatusBadge>
        {(work === "merged" || work === "published") && <Badge>{work === "merged" ? "Merged" : "Published"}</Badge>}
        {w?.pr && <PullIcon pr={w.pr} />}
        {!!queued?.items.length && <Count n={queued.items.length} label={`${queued.items.length} queued`} hollow={queued.paused} tip={`${plural(queued.items.length, "message")} ${queued.paused ? "waiting, on hold" : "waiting to be sent"}`} />}
      </div>
      {who && <p className="board-who">{who}</p>}
      <p className="board-meta">
        <span>{model ? `${harness}, ${model}` : harness}</span>
        {host && <span>{host}</span>}
        {!!changes?.files && <Counts add={changes.additions} del={changes.deletions} />}
        {w && !archived ? <><TurnTimer w={w} /><CacheTimer w={w} /></> : <time>{ago(w?.archivedAt ?? task!.endedAt ?? task!.at)}</time>}
      </p>
      {w && !archived && <div className="board-acts" onPointerEnter={() => setTyping(true)} onPointerLeave={(e) => setTyping(e.currentTarget.contains(document.activeElement))} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}><Asks card={c} w={w} /></div>}
      {!w && open && task && <TaskText task={task} />}
    </li>
  );
}

/** The one sentence of a card. */
function lineOf(app: ReturnType<typeof useApp>, c: Card): string {
  const { w, task, status } = c;
  // The question is shown in full below.
  if (c.ask) return "";
  if (w?.archivedAt) return firstLine(task?.report) || w.branch;
  if (task?.state === "waiting") return whyWaiting(task, app);
  if (task?.state === "dropped") return firstLine(task.note) || "Dropped";
  if (task?.state === "done" && c.column === "done") return firstLine(task.report);
  if (task?.state === "review" && c.column === "check") return firstLine(task.report);
  if (task?.state === "failed") return firstLine(task.note) || (w ? summary(w, status!) : "Its workspace couldn't be made");
  if (c.report && c.column === "check") return firstLine(c.report.body);
  if (w) return summary(w, status!);
  return task!.state === "running" ? "Starting" : firstLine(task!.brief);
}

/** Who it waits for, where that isn't the person and the badge doesn't say it. */
function waitsFor(app: ReturnType<typeof useApp>, c: Card): string | undefined {
  if (c.w?.archivedAt || c.column === "needs") return undefined;
  if (c.task?.state === "review") return "The orchestrator checks it";
  if (c.status !== "held" || !c.askedAgent) return undefined;
  const to = app.workspaces.find((w) => w.id === c.askedAgent!.to);
  return `Asked ${to?.role ? "the orchestrator" : (to?.name ?? "another agent")}`;
}

/** What waits for the person, to be dealt with right on the card. */
function Asks({ card: c, w }: { card: Card; w: Workspace }) {
  const [answer, setAnswer] = useState("");
  const send = async () => { if (answer.trim()) await attempt(() => rpc("inbox.answer", { id: c.ask!.id, answer }), "Answered"); };
  const wish = c.publish && wishOf(c.publish.body);
  return (
    <>
      {c.ask && (
        <form className="board-ask" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <p>{cut(c.ask.body, 1000)}</p>
          <input id={answerId(c.key)} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" aria-label={`Your answer to ${titleOf(w)}`} />
          <Act kind="primary" disabled={!answer.trim()} run={send}>Answer</Act>
        </form>
      )}
      {c.publish && (
        <div className="board-ask">
          {wish?.title && <p>{cut(wish.title)}</p>}
          {wish?.branch && <p className="board-branch">As <code>{cut(wish.branch, 100)}</code></p>}
          <div className="board-buttons">
            <Button kind="ghost" icon={GitPullRequest} onClick={() => openTab(w.id, { tab: "changes" })}>Review</Button>
            <Act run={() => attempt(() => rpc("inbox.publish", { id: c.publish!.id, approve: false }), "Declined")}>Decline</Act>
            <Act kind="primary" run={() => attempt(() => rpc("inbox.publish", { id: c.publish!.id, approve: true }), (m) => m)}>Publish</Act>
          </div>
        </div>
      )}
      {!c.ask && !c.publish && c.column === "needs" && w.state === "running" && <div className="board-buttons"><Button icon={w.agent.signedOut ? IdCard : ArrowRight} onClick={() => openWorkspace(w.id)}>{w.agent.signedOut ? "Sign in" : "Open to answer"}</Button></div>}
      {((w.state === "stopped" && c.column !== "done") || w.state === "error") && <div className="board-buttons"><Act icon={CirclePlay} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Start</Act></div>}
    </>
  );
}

/** The request as the agent worded it. What can't be read is left out; the request itself can still be answered. */
function wishOf(body: string): { title?: string; branch?: string } {
  try {
    const wish = JSON.parse(body) as { title?: unknown; branch?: unknown };
    return { title: typeof wish.title === "string" ? wish.title : undefined, branch: typeof wish.branch === "string" ? wish.branch : undefined };
  } catch {
    return {};
  }
}

/** A task that has no agent has no page, so what it says is read here. */
function TaskText({ task: t }: { task: Task }) {
  return (
    <div className="board-more">
      <h4>Task</h4><pre>{cut(t.brief, 4000)}</pre>
      {t.report && <><h4>Report</h4><pre>{cut(t.report, 4000)}</pre></>}
      {t.note && <><h4>{t.state === "failed" ? "What went wrong" : "Why"}</h4><pre>{cut(t.note, 4000)}</pre></>}
    </div>
  );
}
