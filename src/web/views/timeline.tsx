import { ActivityNote } from "./chat/coverage.tsx";
import { ChevronDown, ChevronRight, Files, Filter, History, X } from "lucide-react";
import { Fragment, memo, useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Workspace } from "../../shared/types.ts";
import { RestoreDialog } from "../checkpoints.tsx";
import { openTab } from "../nav.ts";
import { testLook, workspaceLook, type Look } from "../status.ts";
import { useClock } from "../store.ts";
import { ago, plural } from "../format.ts";
import { Banner, Button, Dialog, Empty, Hint, List, ListRow, Loading, Menu, Notice, StatusBadge, StatusDot, Toolbar } from "../ui.tsx";
import { Time, TimelineEvent } from "./timeline/event.tsx";
import { duration, filesTouched, filterEntries, groupTurns, kinds, summarise, turnTitle, type Entry, type Filters, type Kind, type TouchedFile, type Turn } from "./timeline/model.ts";
import { useActivity } from "./timeline/use-activity.ts";
import "./timeline.css";

const FILTERS: Record<Kind, string> = {
  messages: "Messages", commands: "Commands", edits: "Edits", reads: "Reads and searches",
  tests: "Tests", mindhead: "Mindhead’s events",
};
const ALL: Filters = { kinds: [], text: "", errors: false };
const SHOWN = 60;
const NO_EVENTS = [] as const;

interface ShownTurn {
  turn: Turn;
  entries: readonly Entry[];
  summary: ReturnType<typeof summarise>;
  current: boolean;
}

function TurnSummary({ summary: s, full }: { summary: ShownTurn["summary"]; full: boolean }) {
  if (!full) return s.questions > 0 && <span>{plural(s.questions, "question")}</span>;
  return <>
    <span>{plural(s.commands, "command")}</span>
    <span>{plural(s.edited, "file")} edited{(s.added > 0 || s.removed > 0) && <> <span className="counts"><ins>+{s.added}</ins><del>−{s.removed}</del></span></>}</span>
    <span>{plural(s.tests, "test run")}</span>
    <span>{plural(s.questions, "question")}</span>
  </>;
}

const TurnRow = memo(function TurnRow({ item, open, full, look, toggle, openFile, restore }: {
  item: ShownTurn; open: boolean; full: boolean; look: Look;
  toggle(id: string, open: boolean): void; openFile(path: string): void; restore(n: number): void;
}) {
  const { turn, entries, summary, current } = item;
  const [limit, setLimit] = useState(SHOWN);
  const fromEnd = useRef(current).current;
  const row = useRef<HTMLLIElement>(null);
  const prompt = turn.prompt?.event;
  const hasWork = turn.entries.some(entry => entry.event.kind === "tool");
  const title = turnTitle(turn);
  const reveal = () => setLimit(limit + SHOWN);
  return <li className="tl-turn" ref={row} data-turn={turn.id} onKeyDown={e => {
    if (open && e.key === "Escape") {
      e.stopPropagation();
      toggle(turn.id, false);
      row.current?.querySelector("button")?.focus();
    }
  }}>
    <h3><Button kind="ghost" className="tl-turn-head" aria-expanded={open} onClick={() => toggle(turn.id, !open)}>
      {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      <span className="tl-turn-description">
        <span className="tl-turn-title">{title}</span>
        {(prompt || turn.trigger || turn.startAt !== undefined || hasWork) && <span className="tl-turn-summary"><TurnSummary summary={summary} full={full} /></span>}
      </span>
      <span className="tl-turn-meta">
        <span><Time at={turn.at} />{turn.ms !== undefined ? <> · {duration(turn.ms)}</> : current && <LiveDuration at={turn.startAt ?? turn.at} />}</span>
        {summary.failed > 0 && <StatusBadge look={testLook("failed")}>{plural(summary.failed, "failure")}</StatusBadge>}
        {current && <StatusBadge look={look} />}
      </span>
    </Button></h3>
    {open && <>
      {fromEnd && entries.length > limit && <div className="tl-more-events"><Button kind="ghost" onClick={reveal}>Show earlier events</Button></div>}
      <ol className="tl-events" aria-label="Events">
        {(fromEnd ? entries.slice(-limit) : entries.slice(0, limit)).map(entry => <TimelineEvent key={entry.event.id} entry={entry} active={current} openFile={openFile} restore={restore} />)}
      </ol>
      {!entries.length && <Hint>Events show here as the agent works.</Hint>}
      {!fromEnd && entries.length > limit && <div className="tl-more-events"><Button kind="ghost" onClick={reveal}>Show more events</Button></div>}
    </>}
  </li>;
});

function LiveDuration({ at }: { at: number }) {
  useClock(5000);
  return <> · {duration(Math.max(0, Date.now() - at))}</>;
}

function Density({ items, look, jump }: { items: ShownTurn[]; look: Look; jump(id: string): void }) {
  const size = Math.ceil(items.length / 16);
  const blocks: ShownTurn[][] = [];
  for (let i = 0; i < items.length; i += size) blocks.push(items.slice(i, i + size));
  const start = items[0]!.turn, end = items.at(-1)!.turn;
  return <nav className="tl-density" aria-label="Jump to activity by time">
    <div className="tl-density-caption"><h2>Activity by time</h2><span><Time at={start.at} /> – <Time at={end.lastAt} /></span></div>
    <div className="tl-bars">
      {blocks.map((block, index) => {
        const { turn } = block[0]!;
        const last = block.at(-1)!.turn;
        const count = block.reduce((n, item) => n + item.summary.failed, 0);
        const active = block.some(item => item.current);
        const label = [plural(block.length, "turn"), new Date(turn.at).toLocaleString(), count ? plural(count, "failure") : "", active ? look.label : ""].filter(Boolean).join(", ");
        const span = Math.max(1000, last.lastAt - turn.at);
        const previous = blocks[index - 1]?.at(-1)?.turn;
        const gap = previous ? Math.max(0, turn.at - previous.lastAt) : 0;
        return <Fragment key={turn.id}>
          {gap > 30_000 && <span className="tl-bar-gap" aria-hidden="true" style={{ flexGrow: Math.min(2, gap / 180_000) }} />}
          <Button kind="ghost" className="tl-bar" style={{ flexGrow: Math.min(6, Math.sqrt(span / 15000)) }}
            aria-label={label} data-tip={label} onClick={() => jump((block.find(item => item.summary.failed > 0) ?? block[0]!).turn.id)}>
            {count > 0 ? <StatusDot look={testLook("failed")} quiet /> : active ? <StatusDot look={look} quiet /> : null}
          </Button>
        </Fragment>;
      })}
    </div>
  </nav>;
}

function FilesTouched({ files, remaining, choose, close }: {
  files: TouchedFile[];
  remaining?: { turns: number; busy: boolean; error: boolean; load(): void };
  choose(path: string): void;
  close(): void;
}) {
  const [count, setCount] = useState(SHOWN);
  return <Dialog title="Files touched" onClose={close}>
    <div className="tl-files">
      {remaining && <>
        <Hint>From the last {plural(remaining.turns, "turn")}. Older activity isn't loaded.</Hint>
        {remaining.error && <Notice tone="failed">Couldn't read older activity. Try loading it again.</Notice>}
        <Button onClick={remaining.load} busy={remaining.busy}>Load all</Button>
      </>}
      {files.length ? <List>{files.slice(0, count).map(file => (
        <ListRow key={file.path} title={file.path} tip={file.path} note={plural(file.count, "change")}
          side={<time dateTime={new Date(file.at).toISOString()} title={new Date(file.at).toLocaleString()}>{ago(file.at)}</time>}
          onClick={() => choose(file.path)} />
      ))}</List> : <Hint>Files show here after an edit is recorded.</Hint>}
      {files.length > count && <Button kind="ghost" onClick={() => setCount(count + SHOWN)}>Show more files</Button>}
    </div>
  </Dialog>;
}

export function Timeline({ w }: { w: Workspace }) {
  return <AgentTimeline key={w.id} w={w} />;
}

function AgentTimeline({ w }: { w: Workspace }) {
  const { history, error, olderError, olderBusy, reload, older } = useActivity(w.id);
  const [filters, setFilters] = useState<Filters>(ALL);
  const text = useDeferredValue(filters.text);
  const [filesOpen, setFilesOpen] = useState(false);
  const [checkpoint, setCheckpoint] = useState<number>();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const firstPaint = useRef(true);
  const filterInput = useRef<HTMLInputElement>(null);
  const toggle = useCallback((id: string, open: boolean) => setExpanded(old => ({ ...old, [id]: open })), []);
  const openFile = useCallback((path: string) => openTab(w.id, { tab: "file", path }), [w.id]);
  const clear = () => setFilters(ALL);

  const events = history?.events ?? NO_EVENTS;
  const turns = useMemo(() => groupTurns(events), [events]);
  const files = useMemo(() => filesTouched(turns), [turns]);
  const summaries = useMemo(() => turns.map(turn => summarise(turn.entries)), [turns]);
  const working = w.agent.state === "working" || w.agent.state === "waiting";
  const latest = turns.at(-1);
  const current = working && latest && !latest.ended && (latest.startAt !== undefined || latest.prompt || latest.trigger) ? latest.id : undefined;
  const look = workspaceLook(w.agent.state === "waiting" ? "waiting" : "working");
  const filtering = !!(filters.kinds.length || text.trim() || filters.file || filters.errors);
  const shown = useMemo(() => {
    const result: ShownTurn[] = [];
    turns.forEach((turn, i) => {
      const entries = filterEntries(turn.entries, { ...filters, text });
      if (entries.length || !filtering) result.push({ turn, entries, summary: summaries[i]!, current: turn.id === current });
    });
    return result;
  }, [current, filtering, filters.kinds, filters.file, filters.errors, summaries, text, turns]);

  const turnElement = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-turn="${CSS.escape(id)}"]`);
  const jump = (id: string) => {
    toggle(id, true);
    const row = turnElement(id);
    row?.querySelector("button")?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  useLayoutEffect(() => {
    if (!firstPaint.current || !history) return;
    firstPaint.current = false;
    // Keep nearby history in view when returning to a turn in progress.
    if (current) turnElement(current)?.querySelector("button")?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [current, history]);

  const retry = (fn: () => void) => <Button onClick={fn}>Try again</Button>;
  const full = history?.coverage === "full";
  let content: ReactNode;
  if (!history) {
    content = error ? <Empty title="Couldn’t read activity" action={retry(reload)}>Try again to read the agent’s timeline.</Empty> : <Loading>Reading activity</Loading>;
  } else {
    content = <>
      <div className="tl-controls">
        <Toolbar>
          <input ref={filterInput} className="tl-search grow" type="search" aria-label="Filter activity by text" placeholder="Filter activity" maxLength={200}
            value={filters.text} onChange={e => { const value = e.target.value; setFilters(f => ({ ...f, text: value })); }} />
          <Menu sticky items={[
            ...kinds.map(kind => ({
              label: FILTERS[kind], checked: filters.kinds.includes(kind),
              run: () => setFilters(f => ({ ...f, kinds: f.kinds.includes(kind) ? f.kinds.filter(k => k !== kind) : [...f.kinds, kind] })),
            })),
            "line", { label: "Errors only", checked: filters.errors, run: () => setFilters(f => ({ ...f, errors: !f.errors })) },
          ]} trigger={props => <Button icon={Filter} {...props}>Filters{(filters.kinds.length + Number(filters.errors)) > 0 && ` (${filters.kinds.length + Number(filters.errors)})`}</Button>} />
          <Button icon={Files} onClick={() => setFilesOpen(true)}>Files touched</Button>
        </Toolbar>
        {filters.file && <div className="tl-file-filter">
          <Button icon={X} kind="ghost" aria-label={`Clear file filter for ${filters.file}`} onClick={() => { setFilters(f => ({ ...f, file: undefined })); filterInput.current?.focus(); }}><code>{filters.file}</code></Button>
        </div>}
        {shown.length > 0 && <Density items={shown} look={look} jump={jump} />}
      </div>
      <div className="tl-scroll" ref={scroller}>
        <div className="tl-history">
          {!error && history.why && <ActivityNote w={w} why={history.why} retry={reload} />}
          {error && <Banner tone="failed" actions={retry(reload)}><p>Couldn’t update activity. Try again to see new events.</p></Banner>}
          {olderError && <Notice tone="failed">Couldn’t read older activity. Try loading it again.</Notice>}
          {history.more && <div className="tl-load"><Button onClick={() => older()} busy={olderBusy}>{olderBusy ? "Reading older activity" : "Load older activity"}</Button></div>}
          {shown.length ? <ol className="tl-turns" aria-label="Turns">
            {shown.map(item => <TurnRow key={item.turn.id} item={item} open={expanded[item.turn.id] ?? (item.current || filtering)}
              full={full} look={look} toggle={toggle} openFile={openFile} restore={setCheckpoint} />)}
          </ol> : filtering ? <Empty title="No matching activity" action={<Button onClick={clear}>Clear filters</Button>}>
            {history.more ? "Try other filters or load older activity." : "Try other filters to see more events."}
          </Empty> : <Empty icon={History} title="No activity yet">The agent’s turns show here after it starts working.</Empty>}
        </div>
      </div>
    </>;
  }

  return <section className="timeline" aria-label="Activity timeline">
    {content}
    {filesOpen && <FilesTouched files={files}
      remaining={history?.more ? { turns: turns.length, busy: olderBusy, error: olderError, load: () => older(true) } : undefined}
      choose={file => { setFilters(f => ({ ...f, file })); setFilesOpen(false); }} close={() => setFilesOpen(false)} />}
    {checkpoint !== undefined && <RestoreDialog w={w} n={checkpoint} onClose={() => setCheckpoint(undefined)} onDone={reload} />}
  </section>;
}
