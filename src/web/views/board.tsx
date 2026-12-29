/**
 * The work of a project by how far it is, on the project's page: every agent and
 * every planned task is a card, in the column that says what happens next.
 */

import { ArrowRight, Check, Columns3, Ellipsis, FileDiff, IdCard, MessageCircleQuestionMark, Plus, ShieldQuestionMark, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { cameFrom } from "../../shared/origin.ts";
import { signalLines, signalsOf } from "../../shared/signals.ts";
import type { Task, Workspace } from "../../shared/types.ts";
import { waitingFor } from "../../shared/skills.ts";
import { nameList, whyOf } from "../../shared/waiting.ts";
import { type Entry, entryLabel, entryOf, inboxOf, type NeedEntry } from "../inbox.ts";
import { Counts } from "../changes.tsx";
import { ArchiveDialog, RemoveDialog, stop, StopDialog, UpdateDialog } from "../dialogs.tsx";
import { archive, unarchive } from "../organize.tsx";
import { wordsOn } from "../removal.ts";
import { RestartDialog, RestartNote } from "../restart.tsx";
import { pathOf, workspacePath } from "../route.ts";
import { type AskKind, RenameDialog, workspaceMenu } from "../agent/menu.tsx";
import { workspaceLook } from "../status.ts";
import { needText } from "../attention.ts";
import { ago, attempt, firstLine, go, plural, rpc, summary, titleOf, toast, useApp, useClock, useNarrow, useSeen, useStored } from "../store.ts";
import { Badge, Button, Choice, Confirm, Count, Empty, IconButton, type Item, MenuList, PinMark, PullIcon, Section, StatusBadge, StatusDot, Tabs, Toolbar } from "../ui.tsx";
import { RightNow } from "../ui/right-now.tsx";
import { TaskHistory } from "../ui/task-history.tsx";
import { SignalBadge } from "../ui/task-signals.tsx";
import { type Card, cardsOf, COLUMN_NAMES, COLUMNS, type Column, isOpen, mergeRequest, type Move, movesOf, reviewKey, type Target, workOf } from "./board-model.ts";
import { newAgent, openTab, openWorkspace, useSay, useStatus, useTaskLook } from "./kit.ts";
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

type Dialogs = { kind: AskKind; id: string } | { kind: "drop" | "accept" | "archive"; card: Card };

export function Board({ projectId }: { projectId: string }) {
  const app = useApp();
  const narrow = useNarrow();
  const status = useStatus();
  const { needs } = inboxOf(app, useSeen());
  const [stored, setFilters] = useStored<Filters>(`board.${projectId}`, {});
  const [pending, setPending] = useStored<string[]>("board.accepting", []);
  const [tab, setTab] = useState<Column>();
  const trigger = useRef<HTMLElement | null>(null);
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; key: string }>();
  const [dialog, setDialog] = useState<Dialogs>();
  const [drag, setDrag] = useState<string>();
  const [over, setOver] = useState<Target>();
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
  const all = project ? cardsOf(app, ids, (w) => status(w).status, pending) : [];
  const accepted = (card: Card) => {
    const reviews = new Set(app.tasks.filter(t => t.state === "review").map(reviewKey));
    setPending([...pending.filter(key => reviews.has(key)), reviewKey(card.task!)]);
  };
  const moved = useMoved(all);
  const target = dialog && "id" in dialog ? app.workspaces.find((w) => w.id === dialog.id) : undefined;
  // The card as it is now: the orchestrator may have accepted the task, or gone, while the question was open.
  const accepting = dialog?.kind === "accept" ? all.find((c) => c.key === dialog.card.key && movesOf(c).done === "accept") : undefined;
  // As it is now: its turn may have ended, or begun, since it was dragged.
  const archiving = dialog?.kind === "archive" ? app.workspaces.find((w) => w.id === dialog.card.w!.id) : undefined;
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
  const columns = COLUMNS.filter(c => c === "idle" ? cards.some(card => card.column === c) : c !== "planned" || hasTasks);
  const inColumn = (column: Column) => cards.filter((c) => c.column === column);
  const front = tab && columns.includes(tab) ? tab : inColumn("needs").length ? "needs" : columns.find((c) => inColumn(c).length) ?? "working";

  const dragged = drag ? cards.find((c) => c.key === drag) : undefined;
  const moves = dragged ? movesOf(dragged) : {};
  const act = (card: Card, move: Move) => {
    if (move === "drop" || move === "accept" || move === "archive") setDialog({ kind: move, card });
    else if (move === "bringBack") void unarchive(card.w!);
    else if (move === "stop") stop(card.w!, () => setDialog({ kind: "stop", id: card.w!.id }));
    else void attempt(() => rpc("workspace.start", { id: card.w!.id }));
  };
  const drop = (target: Target) => {
    const move = moves[target];
    setDrag(undefined);
    setOver(undefined);
    if (dragged && move) act(dragged, move);
  };
  const takes = (target: Target) => ({
    onDragOver: (e: DragEvent) => { if (moves[target]) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(target); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(undefined); },
    onDrop: (e: DragEvent) => { e.preventDefault(); drop(target); },
  });

  const card = (c: Card) => (
    <CardView entry={entryFor(needs, c)} key={c.key} card={c} moved={moved.has(c.key)} showProject={everywhere} dragged={drag === c.key}
      onMenu={(x, y) => { trigger.current = document.activeElement as HTMLElement; setMenu({ at: { x, y }, key: c.key }); }}
      onDrag={narrow || !Object.keys(movesOf(c)).length ? undefined : (on) => { setDrag(on ? c.key : undefined); if (!on) setOver(undefined); }} />
  );
  const column = (name: Column) => {
    const here = inColumn(name);
    const shown = here.filter((c) => !c.folded);
    const folded = here.filter((c) => c.folded);
    return (
      <section key={name} className={`board-column ${dragged ? (moves[name] ? "takes" : "refuses") : ""} ${over === name ? "over" : ""}`} aria-label={`${COLUMN_NAMES[name]}, ${plural(here.length, "card")}`} data-column={name} {...takes(name)}>
        {!narrow && <h2>{COLUMN_NAMES[name]}<span>{here.length}</span></h2>}
        {dragged && moves[name] && <p className="board-takes">{MOVE_WORDS[moves[name] as keyof typeof MOVE_WORDS]}</p>}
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
      </Toolbar>
      {!all.length ? <Empty icon={Columns3} title="Nothing on the board yet" action={<Button kind="primary" icon={Plus} onClick={() => newAgent(projectId)}>New agent</Button>}>Every agent and every task the orchestrator plans shows up here, by how far it is.</Empty>
        : narrow ? <>
          <Tabs<Column> label="Columns" value={front} onChange={setTab} items={columns.map((c) => ({ value: c, label: COLUMN_NAMES[c], count: inColumn(c).length, tone: c === "needs" ? "needs" : undefined }))} />
          <div className="board-one">{column(front)}</div>
        </> : <div className="board-columns">{columns.map(column)}</div>}
      {moves.drop && <div className={`board-drop ${over === "drop" ? "over" : ""}`} data-tone="failed" data-drop {...takes("drop")}><Trash2 size={14} aria-hidden />Drop the task</div>}
      {menu && open && <MenuList at={menu.at} onClose={restore => { setMenu(undefined); if (restore) trigger.current?.focus(); }} items={menuOf(app, open, setDialog, act)} />}
      {dialog?.kind === "rename" && target && <RenameDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "update" && target && <UpdateDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "restart" && target && <RestartDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "stop" && target && <StopDialog w={target} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "remove" && target && <RemoveDialog w={target} onClose={() => setDialog(undefined)} />}
      {archiving && <ArchiveDialog list={[archiving]} onClose={() => setDialog(undefined)} run={() => archive(archiving)} />}
      {accepting && <AcceptTask card={accepting} accepted={accepted} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "drop" && <DropTask card={dialog.card} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

/** What a column says while a card that it takes is dragged. Dropping a task has a place of its own. */
const MOVE_WORDS: Record<Exclude<Move, "drop">, string> = { start: "Drop here to start it", stop: "Drop here to stop it", accept: "Drop here to accept it: the orchestrator merges it", archive: "Drop here to archive it", bringBack: "Drop here to bring it back" };

/** Only the orchestrator merges, so this is a message to it, sent the way every message box sends one. */
function AcceptTask({ card: c, accepted, onClose }: { card: Card; accepted(card: Card): void; onClose(): void }) {
  const say = useSay(c.lead!);
  const name = c.task!.name;
  const run = async () => {
    const sent = await say.send(mergeRequest(name));
    if (sent) accepted(c);
    // A message that had to be lined up says so by itself.
    if (sent && say.now) toast(`Told the orchestrator to merge ${name}`);
    return sent;
  };
  return (
    <Confirm title={`Accept ${name}?`} action="Accept" onClose={onClose} run={run}>
      <p>The orchestrator is told to merge it, and handles any conflict. The card stays in To check until it has.</p>
      {!say.now && <p>It gets the message when it can take one.{say.why ? ` ${say.why}` : ""}</p>}
    </Confirm>
  );
}

function DropTask({ card: c, onClose }: { card: Card; onClose(): void }) {
  const t = c.task!;
  return (
    <Confirm title={`Drop the task ${t.name}?`} action="Drop the task" danger onClose={onClose} run={async () => (await attempt(() => rpc("task.drop", { id: t.id }), `Dropped ${t.name}`)).ok}>
      <p>{!c.w ? "It won't be started. The orchestrator is told." : c.w.archivedAt ? "Its archived agent stays. The orchestrator is told." : "Its agent is removed, with what it did saved in the project's mirror first. The orchestrator is told."}</p>
    </Confirm>
  );
}

/** The Inbox entry a card leads to: its agent's, or the one that its task waits for. */
const entryFor = (needs: Entry[], { w, task, wait }: Card) => entryOf(needs, { w, task: wait?.on === "approval" ? task : undefined });

/** What a card's menu has: what goes with its state first, then what every agent's menu has. */
export function menuOf(app: ReturnType<typeof useApp>, c: Card, show: (dialog: Dialogs) => void, act: (c: Card, move: Move) => void): Item[] {
  const { w, task } = c;
  const items: Item[] = [];
  if (w && !w.archivedAt) {
    items.push({ label: "Open", icon: ArrowRight, run: () => openWorkspace(w.id) });
    if (c.needs.some((n) => n.kind === "question")) items.push({ label: "Answer", icon: MessageCircleQuestionMark, run: () => go(pathOf({ page: "inbox", item: c.needs.find(n => n.kind === "question")?.item.id })) });
    if (w.agent.signedOut && w.state === "running") items.push({ label: "Sign in", icon: IdCard, run: () => openWorkspace(w.id) });
    if (w.changes?.files) items.push({ label: w.state === "running" ? "Review and publish" : "Review changes", icon: FileDiff, run: () => openTab(w.id, { tab: "changes" }) });
  }
  if (movesOf(c).done === "accept") items.push({ label: "Accept", icon: Check, run: () => act(c, "accept") });
  const approval = c.wait?.on === "approval" && entryFor(inboxOf(app, {}).needs, c);
  if (approval) items.push({ label: entryLabel(approval), icon: ShieldQuestionMark, run: () => go(pathOf({ page: "inbox", item: approval.key })) });
  if (task && isOpen(task)) items.push({ label: "Drop the task", icon: Trash2, danger: true, run: () => act(c, "drop") });
  if (w) {
    if (items.length) items.push("line");
    items.push(...workspaceMenu(app, w, (kind) => show({ kind, id: w.id })));
  }
  return items;
}

/** The cards that changed column just now, which may say so by coming in softly. */
function useMoved(cards: Card[]): Set<string> {
  const before = useRef(new Map<string, Column>());
  const moved = new Set(cards.filter((c) => before.current.has(c.key) && before.current.get(c.key) !== c.column).map((c) => c.key));
  useEffect(() => { before.current = new Map(cards.map((c) => [c.key, c.column])); });
  return moved;
}

function CardView({ entry, card: c, moved, showProject, dragged, onMenu, onDrag }: { entry?: NeedEntry; card: Card; moved: boolean; showProject: boolean; dragged: boolean; onMenu(x: number, y: number): void; onDrag?(on: boolean): void }) {
  const app = useApp();
  const status = useStatus();
  const taskLook = useTaskLook();
  const [open, setOpen] = useState(false);
  const { w, task } = c;
  const signals = task ? signalLines(signalsOf(task, w, app.tasks)) : [];
  const name = cut(task?.name ?? titleOf(w!), 200);
  const archived = !!w?.archivedAt;
  // A task's badge speaks for its task, unless its agent is why the card is where it is.
  const agents = w && (!task || (c.column === "needs" && (c.status === "waiting" || c.status === "failed")) || (c.column === "working" && task.state === "done"));
  const look = archived ? workspaceLook("stopped") : agents ? status(w).look : taskLook(task!);
  const harnessId = w?.harness ?? task!.harness;
  const harness = app.harnesses.find((h) => h.id === harnessId)?.name ?? harnessId;
  const model = w?.model ?? task?.model;
  const host = app.hosts.find((h) => h.id === (w?.hostId ?? task?.hostId))?.name;
  const changes = w?.changes ?? task?.changes;
  const work = w && workOf(w);
  const queued = w ? app.queued[w.id] : undefined;
  const line = cut(lineOf(app, c));
  const who = waitsFor(app, c);
  const from = task ? cameFrom(task) : "";
  const shortFrom = task ? cameFrom({ because: task.because }, 1) : "";
  const adopted = task && wordsOn(task, app).adopted;
  const planned = c.column === "planned";
  const origin = from && <p className="board-who">{cut(from, 4000)}</p>;
  const details = <>
    {cut([harness, model, host].filter(Boolean).join(" · "))}
    <RightNow w={w} />
    {task && <TaskHistory task={task} />}
  </>;
  return (
    <li className={`board-card ${moved ? "moved" : ""} ${dragged ? "dragged" : ""}`} data-tone={look.tone} data-card={name}
      draggable={onDrag ? true : undefined}
      onDragStart={onDrag && ((e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); onDrag(true); })}
      onDragEnd={onDrag && (() => onDrag(false))}
      onContextMenu={w || (task && isOpen(task)) ? (e) => { e.preventDefault(); onMenu(e.clientX, e.clientY); } : undefined}>
      <div className="board-title">
        <StatusDot look={look} quiet />
        {/* The title covers the card, so that a click anywhere on it opens the agent. */}
        {w ? <a href={`#${workspacePath(w.id)}`} draggable={false}>{name}</a> : <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{name}</button>}
        {w?.pinnedAt && !archived && <PinMark />}
        {(w || (task && isOpen(task))) && <IconButton icon={Ellipsis} label={`More for ${name}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onMenu(b.left, b.bottom + 2); }} />}
      </div>
      {showProject && <p className="board-project">{app.projects.find((p) => p.id === c.projectId)?.name}</p>}
      {line && <p className="board-line">{line}</p>}
      {w && <RestartNote w={w} />}
      <div className="board-badges">
        <StatusBadge look={look}>{archived ? "Archived" : undefined}</StatusBadge>
        {c.accepting && <Badge>Acceptance pending</Badge>}
        <SignalBadge lines={signals} />
        {(work === "merged" || work === "published") && <Badge>{work === "merged" ? "Merged" : "Published"}</Badge>}
        {adopted && <Badge tip={adopted}>Adopted</Badge>}
        {w?.pr && <PullIcon pr={w.pr} />}
        {!!queued?.items.length && <Count n={queued.items.length} label={`${queued.items.length} queued`} hollow={queued.paused} tip={`${plural(queued.items.length, "message")} ${queued.paused ? "waiting, on hold" : "waiting to be sent"}`} />}
      </div>
      {who && <p className="board-who">{who}</p>}
      {shortFrom && <p className="board-origin">{cut(shortFrom, 100)}</p>}
      <div className="board-meta">
        {!!changes?.files && <Counts add={changes.additions} del={changes.deletions} />}
        <time>{ago(w ? w.archivedAt ?? w.agent.since : task!.endedAt ?? task!.at)}</time>
        {entry && <a className="btn board-acts" href={`#${pathOf({ page: "inbox", item: entry.key })}`}>{entryLabel(entry)}</a>}
      </div>
      {(!planned || w) && <details className="board-more">
        <summary>Details</summary>
        {!open && origin}
        {planned && task && <TaskText task={task} />}
        {details}
      </details>}
      {!w && open && task && <div className="board-more">
        {origin}
        <TaskText task={task} />
        {planned && details}
      </div>}
    </li>
  );
}

/** The one sentence of a card. */
function lineOf(app: ReturnType<typeof useApp>, c: Card): string {
  const { w, task, status } = c;
  if (w && c.needs[0]) return firstLine(needText(c.needs[0], w));
  if (w?.archivedAt) return firstLine(task?.report) || w.branch;
  if (c.wait) return whyOf(c.wait);
  if (task?.state === "dropped") return firstLine(task.note) || wordsOn(task, app).removal || "Dropped";
  if (task?.state === "done" && c.column === "done") return firstLine(task.report);
  if (task?.state === "review" && c.column === "check") return firstLine(task.report);
  // A workspace that failed says why itself, in the words the table has too.
  if (task?.state === "failed" && status !== "failed") return firstLine(task.note) || (w ? summary(w, status!) : "Its workspace couldn't be made");
  if (c.report && c.column === "check") return firstLine(c.report.body);
  if (w) return summary(w, status!);
  return task!.state === "running" ? "Starting" : firstLine(task!.brief);
}

/** Who it waits for, where that isn't the person and the badge doesn't say it. Or who waits for what it asks the person. */
function waitsFor(app: ReturnType<typeof useApp>, c: Card): string | undefined {
  const need = c.needs[0];
  if (need?.kind === "skill") {
    const names = waitingFor(need.item, app.tasks).map((t) => cut(t.name, 200));
    return names.length ? `For the ${names.length === 1 ? "task" : "tasks"} ${nameList(names, 3)}` : undefined;
  }
  if (c.w?.archivedAt || c.column === "needs") return undefined;
  if (c.task?.state === "review") return "The orchestrator checks it";
  if (c.status !== "held" || !c.askedAgent) return undefined;
  const to = app.workspaces.find((w) => w.id === c.askedAgent!.to);
  return `Asked ${to?.role ? "the orchestrator" : (to?.name ?? "another agent")}`;
}

/** A task that has no agent has no page, so what it says is read here. */
function TaskText({ task: t }: { task: Task }) {
  const { note, removal, starts } = wordsOn(t, useApp());
  return (
    <>
      <h4>Task</h4><pre>{cut(t.brief, 4000)}</pre>
      {t.report && <><h4>Report</h4><pre>{cut(t.report, 4000)}</pre></>}
      {note && <><h4>{t.state === "failed" ? "What went wrong" : "Why"}</h4><pre>{cut(note, 4000)}</pre></>}
      {starts && <><h4>Starts</h4><pre>{cut(starts, 4000)}</pre></>}
      {removal && <><h4>Its workspace</h4><pre>{removal}</pre></>}
    </>
  );
}
