/** The conversation with an agent, as a conversation: what its terminal has, to read and to answer. */

import { ArrowDown, MessageCircleQuestionMark, SquareTerminal } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Workspace } from "../../shared/types.ts";
import { answersInChat } from "../answers.tsx";
import { MessageBox } from "../queue.tsx";
import { ConversationSearch } from "../search.tsx";
import { message, rpc, since, useApp, useNarrow, usePrefs } from "../store.ts";
import { TurnTimer } from "../timers.tsx";
import { Banner, Button, Dialog, Empty, Loading, Notice, Spinner, StatusDot } from "../ui.tsx";
import { Conversation, conversationOf } from "./chat/conversation.ts";
import { type Talk, RowView, TalkContext } from "./chat/rows.tsx";
import { anchorAt, isAtEnd, offsets, topFor, visible, wantsOlder } from "./chat/scroll.ts";
import { groupTurns, type Row, rowsOf, withoutTwins } from "./chat/turns.ts";
import { openTab, usePolled, useStatus } from "./kit.ts";
import { workspaceLook } from "../status.ts";
import "./chat.css";

export { insertIntoComposer } from "./chat/composer.ts";

/** How often to look: often enough to follow along, and seldom when nothing should happen. */
const AT_WORK = 1500;
const AT_REST = 6000;

export function Chat({ w }: { w: Workspace }) {
  const app = useApp();
  const narrow = useNarrow();
  const running = w.state === "running";
  const working = running && (w.agent.state === "working" || w.agent.state === "starting");
  const talk = useMemo(() => conversationOf(w.id, () => new Conversation((q) => rpc("activity.list", { id: w.id, ...q }))), [w.id]);
  const { data = talk.snapshot, error, reload } = usePolled(w.id, () => talk.poll(), working ? AT_WORK : AT_REST);
  // The state arrives by itself, and tells that there is something new to read.
  const asked = app.inbox.filter((i) => i.workspaceId === w.id || i.by === w.id || i.to === w.id);
  const news = `${w.state} ${w.agent.state} ${w.agent.since} ${asked.map((i) => i.id + (i.answeredAt ?? "")).join()} ${app.queued[w.id]?.items.length}`;
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else reload(); }, [news]);

  const [finding, setFinding] = useState(false);
  // The browser's own search only sees the rows that are drawn.
  const keys = (e: KeyboardEvent) => { if (e.code === "KeyF" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) { e.preventDefault(); setFinding(true); } };
  const rows = useMemo(() => rowsOf(groupTurns(withoutTwins(data.events)), working), [data.events, working]);
  return (
    <div className="chat" data-workspace={w.id} onKeyDown={keys}>
      {data.coverage === "messages" && rows.length > 0 && <Partly w={w} />}
      {rows.length ? <Rows w={w} talk={talk} rows={rows} more={data.more} end={<Now w={w} asks={asked.some((i) => i.to === "user" && i.kind !== "report" && i.answeredAt === undefined)} error={error} />} />
        : error ? <Empty title="The conversation can't be read" action={<Button onClick={reload}>Try again</Button>}>{error}</Empty>
        : talk.asked ? <Empty title="Nothing was said yet">{running ? "What you tell the agent and what it answers shows up here." : "What was said to the agent shows up here."}</Empty>
        : <Loading>Reading the conversation</Loading>}
      {/* On a wide screen the box is below the tabs already, for all of them. */}
      {narrow && running && <MessageBox w={w} />}
      {finding && <Dialog size="top" onClose={() => setFinding(false)}><div className="palette"><ConversationSearch workspaceId={w.id} onClose={() => setFinding(false)} /></div></Dialog>}
    </div>
  );
}

/** Why there is less here than one would think, and where the rest is. */
function Partly({ w }: { w: Workspace }) {
  if (w.state !== "running") return <Banner icon={SquareTerminal}><p>{w.state === "unreachable" ? "It can't be reached right now" : "It isn't running"}, so this is only what Mindhead itself knows: what was said to it, and its last words of each turn.</p></Banner>;
  return <Banner icon={SquareTerminal} actions={<Button onClick={() => openTab(w.id, { tab: "agent" })}>Open the terminal</Button>}><p>What it does step by step can't be read here. This is what was said to it, and its last words of each turn.</p></Banner>;
}

/** Below the newest row: what is going on right now. */
function Now({ w, asks, error }: { w: Workspace; asks: boolean; error?: string }) {
  const { turnTimer } = usePrefs();
  const { status } = useStatus()(w);
  if (error) return <Notice tone="failed">What is new can't be read. {error}</Notice>;
  // Also with a question open: it may go on with something else until it has the answer.
  if (w.state === "running" && !w.agent.signedOut && (w.agent.state === "working" || w.agent.state === "starting")) return <p className="chat-now" role="status"><StatusDot look={workspaceLook("working")} quiet />{turnTimer && w.agent.turn ? <TurnTimer w={w} /> : since("working", w.agent.since)}</p>;
  // A permission or a menu, which only its own program can show. A question that came the proper way is a row above.
  if (status === "waiting" && w.agent.state === "waiting" && !asks) return <Banner tone="needs" icon={MessageCircleQuestionMark} actions={<Button kind="primary" onClick={() => openTab(w.id, { tab: "agent" })}>Open the terminal</Button>}><p>It waits in its terminal.{w.agent.message && <span>{w.agent.message}</span>}</p></Banner>;
  return null;
}

/** The rows that are near what can be seen, and room for the others. Stays at the end, or where somebody scrolled to. */
function Rows({ w, talk, rows, more, end }: { w: Workspace; talk: Conversation; rows: Row[]; more: boolean; end: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const heights = useRef(new Map<string, number>()).current;
  const [, again] = useReducer((n: number) => n + 1, 0);
  const [height, setHeight] = useState(900);
  const [older, setOlder] = useState<{ busy?: boolean; error?: string }>({});

  const tops = offsets(rows, heights);
  // Where the view will be among these rows, which isn't where it was among the last ones when older rows came in above.
  const [from, to] = visible(tops, (talk.anchor && topFor(talk.anchor, rows, tops)) ?? Infinity, height);
  const now = useRef({ rows, tops });
  now.current = { rows, tops };

  const load = useCallback(async () => {
    setOlder({ busy: true });
    try { await talk.older(); setOlder({}); } catch (err) { setOlder({ error: message(err) }); }
  }, [talk]);
  const maybeOlder = () => { if (box.current && wantsOlder(box.current.scrollTop, more, !!older.busy || !!older.error)) void load(); };

  /** True if a row has another height than was thought. */
  const measure = () => {
    let changed = false;
    for (const el of list.current!.children as Iterable<HTMLElement> & HTMLCollection) {
      const key = (el as HTMLElement).dataset.row!;
      const height = el.getBoundingClientRect().height;
      if (Math.abs((heights.get(key) ?? -1) - height) > 0.5) { heights.set(key, height); changed = true; }
    }
    return changed;
  };
  /** The rows as they were when somebody last scrolled or something was put in its place, and how far down that was. */
  const placed = useRef({ rows, tops, top: 0 });
  const place = () => {
    const el = box.current!;
    const { rows, tops } = now.current;
    // Scrolled, but the browser hasn't said so yet. Going by the old place would undo it.
    if (Math.abs(el.scrollTop - placed.current.top) > 1) talk.anchor = isAtEnd(el.scrollTop, el.clientHeight, el.scrollHeight) ? undefined : anchorAt(placed.current.rows, placed.current.tops, el.scrollTop - list.current!.offsetTop);
    const y = talk.anchor && topFor(talk.anchor, rows, tops);
    if (y === undefined) { talk.anchor = undefined; el.scrollTop = el.scrollHeight; }
    else if (Math.abs(y + list.current!.offsetTop - el.scrollTop) > 1) el.scrollTop = y + list.current!.offsetTop;
    placed.current = { rows, tops, top: el.scrollTop };
  };
  useLayoutEffect(() => { if (measure()) again(); else { place(); maybeOlder(); } });

  // Something was unfolded, or the tab got another size.
  useEffect(() => {
    let width = box.current!.clientWidth;
    const observer = new ResizeObserver(() => {
      const el = box.current;
      if (!el) return;
      if (el.clientWidth !== width) { width = el.clientWidth; heights.clear(); }
      if (measure()) again();
      if (!talk.anchor) { el.scrollTop = el.scrollHeight; placed.current.top = el.scrollTop; }
      setHeight(el.clientHeight);
    });
    observer.observe(box.current!);
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, [talk]);

  const onScroll = () => {
    const el = box.current!;
    const top = el.scrollTop - list.current!.offsetTop;
    talk.anchor = isAtEnd(el.scrollTop, el.clientHeight, el.scrollHeight) ? undefined : anchorAt(now.current.rows, now.current.tops, top);
    placed.current = { ...now.current, top: el.scrollTop };
    again();
  };
  // What waits for an answer is answered here. A row that isn't drawn comes into view first.
  const app = useApp();
  const asked = rows.flatMap((r) => (r.type === "asked" && r.event.kind !== "report" && app.inbox.some((i) => i.id === r.event.inboxId && i.to === "user" && i.answeredAt === undefined) ? [r.event.inboxId] : []));
  const goTo = (id: string) => {
    const row = now.current.rows.find((r) => r.type === "asked" && r.event.inboxId === id);
    if (!row) return;
    const drawn = () => box.current?.querySelector(`[data-row="${CSS.escape(row.key)}"]`);
    if (!drawn()) { talk.anchor = { id: row.ids.at(-1)!, by: 60 }; again(); }
    setTimeout(() => {
      drawn()?.scrollIntoView({ block: "nearest" });
      drawn()?.querySelector<HTMLElement>("[data-next]")?.focus({ preventScroll: true });
    });
  };
  const latest = useRef(goTo);
  latest.current = goTo;
  // Before it is painted, or there would be two forms for a moment.
  useLayoutEffect(() => (asked.length ? answersInChat({ workspaceId: w.id, items: new Set(asked), show: (id) => latest.current(id) }) : undefined), [w.id, asked.join()]);

  const toEnd = () => { talk.anchor = undefined; placed.current.top = box.current!.scrollTop; again(); box.current!.focus({ preventScroll: true }); };

  const [opened, bump] = useReducer((n: number) => n + 1, 0);
  const context = useMemo((): Talk => ({
    w,
    isOpen: (id) => talk.open.has(id),
    setOpen: (ids, on) => { for (const id of ids) if (on) talk.open.add(id); else talk.open.delete(id); bump(); },
  }), [w, talk, opened]);

  return (
    <TalkContext value={context}>
      <div className="chat-frame">
        <div className="chat-scroll" ref={box} onScroll={onScroll} tabIndex={0} role="region" aria-label="Conversation">
          <div className="chat-older">
            {older.error ? <Notice tone="failed">Older messages can't be read. {older.error} <Button onClick={() => void load()}>Try again</Button></Notice> : more && <Spinner>Reading older messages</Spinner>}
          </div>
          <div className="chat-rows" ref={list} style={{ paddingTop: tops[from], paddingBottom: tops.at(-1)! - tops[to]! }}>
            {rows.slice(from, to).map((row) => <div key={row.key} data-row={row.key} className={row.type === "said" && row.first ? "chat-row first" : "chat-row"}><RowView row={row} /></div>)}
          </div>
          <div className="chat-end">{end}</div>
        </div>
        {talk.anchor && <Button className="chat-jump" icon={ArrowDown} onClick={toEnd}>Jump to newest</Button>}
      </div>
    </TalkContext>
  );
}
