/** The conversation with an agent, as a conversation: what its terminal has, to read and to answer. */

import { ArrowDown, MessageCircleQuestionMark } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import type { AppState, Workspace } from "../../shared/types.ts";
import { useVisit } from "../nav.ts";
import { order } from "../orders.ts";
import { type Said, saidIn } from "../route.ts";
import { message, rpc, since, useApp, usePrefs, useRoute } from "../store.ts";
import { TurnTimer } from "../timers.tsx";
import { Banner, Button, Empty, Loading, Notice, Spinner, StatusDot } from "../ui.tsx";
import { ActivityNote } from "./chat/coverage.tsx";
import { Conversation, conversationOf, type Snapshot } from "./chat/conversation.ts";
import { eventOf, highlight, NEAR, rangesIn } from "./chat/found.ts";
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

/** How long a message is marked that an address led to. Its words stay marked. */
const MARKED = 3000;

/** The event an address leads to. `n` goes up each time somebody is led there. */
interface Sought { id: string; words: string; n: number; takeFocus(): boolean }

/** Why what was said isn't in the chat, though all of the chat that is needed was read. */
function whyMissing(app: AppState, w: Workspace, { coverage, why }: Snapshot): string {
  if (coverage === "full") return "The chat doesn't have this.";
  if (w.state !== "running" || why === "not-running") return "The agent isn't running, so its chat has only what Mindhead itself knows.";
  if (why === "harness") return `Mindhead can't read what ${app.harnesses.find((h) => h.id === w.harness)?.name ?? w.harness} writes down, so the chat doesn't have this.`;
  return "What the agent wrote down can't be read right now, so the chat doesn't have this.";
}

/** Goes to what the address says, if it is one of this chat: loads up to there, and says what to show. */
function useSought(w: Workspace, talk: Conversation) {
  const app = useApp();
  const route = useRoute();
  const visit = useVisit();
  const said: Said | undefined = route.page === "workspace" && route.id === w.id && route.reading === "chat" ? saidIn(route.rest) : undefined;
  const [sought, setSought] = useState<Sought>();
  const [batch, resume] = useReducer((n: number) => n + 1, 0);
  const [paused, setPaused] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const latest = useRef({ app, w });
  latest.current = { app, w };
  const focus = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    if (!said) return;
    // Closing search can return focus to the draft. Only what happens after the lookup starts counts.
    // Pressing Keep looking starts a new batch and asks to go to the message again.
    let free = !document.activeElement?.closest(".talk-find");
    const keep = () => { free = false; };
    const pointed = (e: Event) => {
      const active = document.activeElement;
      if (active !== document.body && active?.contains(e.target as Node)) keep();
    };
    document.addEventListener("focusin", keep);
    document.addEventListener("pointerdown", pointed);
    document.addEventListener("input", keep);
    const stop = () => {
      document.removeEventListener("focusin", keep);
      document.removeEventListener("pointerdown", pointed);
      document.removeEventListener("input", keep);
    };
    focus.current = () => { stop(); return free; };
    return stop;
  }, [talk, batch, said?.at, said?.words, said && visit]);
  useEffect(() => {
    setPaused(false);
    setSought(undefined);
    if (!said) return;
    let wanted = true;
    const takeFocus = focus.current;
    setSeeking(true);
    const missing = (why: string) => order(w.id, { do: "unshown", at: said.at, why });
    void talk.reach(said.at - NEAR, () => wanted).then(result => {
      if (!wanted) return;
      if (result === "more") {
        talk.awaitingContinuation = true;
        return setPaused(true);
      }
      const found = eventOf(withoutTwins(talk.snapshot.events), said);
      if (found === "cut") return missing("The chat has only the beginning of this message, and the words come later in it.");
      if (!found) return missing(whyMissing(latest.current.app, latest.current.w, talk.snapshot));
      talk.anchor = { id: found.id, by: 0 };
      setSought({ id: found.id, words: said.words, n: visit, takeFocus });
    }).catch((err) => { if (wanted) missing(`The chat can't be read up to there. ${message(err)}`); }).finally(() => { if (wanted) setSeeking(false); });
    return () => { wanted = false; talk.awaitingContinuation = false; setSeeking(false); };
  }, [talk, batch, said?.at, said?.words, said && visit]);
  const stop = () => { talk.awaitingContinuation = false; setPaused(false); };
  return { sought, seeking, paused, resume, stop };
}

/** `onTerminal` brings up its terminal where the chat is. Without it, that is another page. */
export function Chat({ w, onTerminal = () => openTab(w.id, { tab: "agent" }) }: { w: Workspace; onTerminal?(): void }) {
  const app = useApp();
  const running = w.state === "running";
  const working = running && (w.agent.state === "working" || w.agent.state === "starting");
  const talk = useMemo(() => conversationOf(w.id, () => new Conversation((q) => rpc("activity.list", { id: w.id, ...q }))), [w.id]);
  const { sought, seeking, paused, resume, stop } = useSought(w, talk);
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const { error, reload } = usePolled(w.id, () => talk.poll(), working ? AT_WORK : AT_REST);
  // Older parts come in between two looks, so this is newer than what the last one gave.
  const data = talk.snapshot;
  // The state arrives by itself, and tells that there is something new to read.
  const asked = app.inbox.filter((i) => i.workspaceId === w.id || i.by === w.id || i.to === w.id);
  const news = `${w.state} ${w.agent.state} ${w.agent.since} ${asked.map((i) => i.id + (i.answeredAt ?? "")).join()} ${app.queued[w.id]?.items.length}`;
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else reload(); }, [news]);

  const rows = useMemo(() => rowsOf(groupTurns(withoutTwins(data.events)), working), [data.events, working]);
  return (
    <div className="chat" data-workspace={w.id}>
      {!error && data.why && <ActivityNote w={w} why={data.why} retry={reload} chat />}
      {rows.length ? <Rows w={w} talk={talk} rows={rows} more={data.more && !seeking && !paused} sought={sought} onOlder={draw} end={<Now w={w} onTerminal={onTerminal} asks={asked.some((i) => i.to === "user" && i.kind !== "report" && i.answeredAt === undefined)} error={error} retry={reload} />} />
        : error ? <Empty title="The conversation can't be read" action={<Button onClick={reload}>Try again</Button>}>{error}</Empty>
        : talk.asked ? <Empty title="Nothing was said yet">{running ? "What you tell the agent and what it answers shows up here." : "What was said to the agent shows up here."}</Empty>
        : <Loading>Reading the conversation</Loading>}
      {paused && <div className="chat-seeking"><Button onClick={resume}>Keep looking in older messages</Button><Button kind="ghost" onClick={stop}>Stop looking</Button></div>}
      {seeking && rows.length > 0 && <p className="chat-seeking" role="status"><Spinner>Looking for the message</Spinner></p>}
    </div>
  );
}

/** Below the newest row: what is going on right now. */
function Now({ w, onTerminal, asks, error, retry }: { w: Workspace; onTerminal(): void; asks: boolean; error?: string; retry(): void }) {
  const { turnTimer } = usePrefs();
  const { status } = useStatus()(w);
  if (error) return <Notice tone="failed">What is new can't be read. {error} <Button onClick={retry}>Try again</Button></Notice>;
  // Also with a question open: it may go on with something else until it has the answer.
  if (w.state === "running" && !w.agent.signedOut && (w.agent.state === "working" || w.agent.state === "starting")) return <p className="chat-now" role="status"><StatusDot look={workspaceLook("working")} quiet />{turnTimer && w.agent.turn ? <TurnTimer w={w} /> : since("working", w.agent.since)}</p>;
  // A permission or a menu, which only its own program can show, or a turn that failed. A question that came the proper way is a row above.
  if (status === "waiting" && w.agent.state === "waiting" && !asks) return <Banner tone="needs" icon={MessageCircleQuestionMark} actions={<Button kind="primary" onClick={onTerminal}>Open the terminal</Button>}><p>{w.agent.failed ? "Its last turn failed." : "It waits in its terminal."}{w.agent.message && <span>{w.agent.message}</span>}</p></Banner>;
  return null;
}

/** The rows that are near what can be seen, and room for the others. Stays at the end, or where somebody scrolled to. */
function Rows({ w, talk, rows, more, sought, onOlder, end }: { w: Workspace; talk: Conversation; rows: Row[]; more: boolean; sought?: Sought; /** Older ones are there. */ onOlder(): void; end: ReactNode }) {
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
    try { await talk.older(); setOlder({}); onOlder(); } catch (err) { setOlder({ error: message(err) }); }
  }, [talk, onOlder]);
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
  /** What somebody was led to and hasn't been put in view yet. */
  const aim = useRef<Sought>(undefined);
  const [marked, setMarked] = useState(false);
  useLayoutEffect(() => {
    aim.current = sought;
    setMarked(!!sought);
    if (!sought) return;
    const timer = setTimeout(() => setMarked(false), MARKED);
    return () => clearTimeout(timer);
  }, [sought]);
  const isSought = (row: Row) => !!sought && row.ids.includes(sought.id);
  /** Names it by what was said in it. A name made from all that is in it would stop at whose it is. */
  const name = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    el.setAttribute("aria-label", [...el.querySelectorAll('.chat-md > *, .chat-said[data-by="person"] p')].map((p) => p.textContent).join(" ") || el.textContent!);
    return () => el.removeAttribute("aria-label");
  }, []);
  /** What makes the message that was led to one that can have the keyboard, and be read. */
  const found = { ref: name, tabIndex: -1, role: "group", "aria-current": true } as const;
  /** Marks the words, and once brings the first of them into view and gives the message the keyboard, so that a screen reader is there too. A message that fits is shown whole. */
  const seek = () => {
    const row = sought && now.current.rows.find(isSought);
    const el = row && [...list.current!.children].find((e) => (e as HTMLElement).dataset.row === row.key);
    const words = el ? rangesIn(el, sought!.words) : [];
    highlight(words);
    if (!aim.current || !row) return;
    if (!el) { talk.anchor = { id: aim.current.id, by: 0 }; placed.current.top = box.current!.scrollTop; again(); return; }
    const { id, takeFocus } = aim.current;
    aim.current = undefined;
    if (takeFocus()) (el as HTMLElement).focus({ preventScroll: true });
    const view = box.current!.clientHeight;
    // Long code scrolls in a box of its own.
    for (let up = words[0]?.startContainer.parentElement; up && up !== el; up = up.parentElement) {
      if (up.scrollHeight > up.clientHeight + 1 && getComputedStyle(up).overflowY === "auto") up.scrollTop += words[0]!.getBoundingClientRect().top - up.getBoundingClientRect().top - up.clientHeight / 2;
    }
    const { top, height: high } = el.getBoundingClientRect();
    const down = high < view * 0.6 || !words[0] ? 0 : words[0].getBoundingClientRect().top - top;
    // A third of what is left goes above it.
    talk.anchor = { id, by: down ? view / 3 - down : Math.max(0, view - high) / 3 };
    placed.current.top = box.current!.scrollTop;
  };
  useEffect(() => () => highlight([]), []);
  useLayoutEffect(() => { if (measure()) again(); else { seek(); place(); maybeOlder(); } });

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
  const toEnd = () => { talk.anchor = undefined; placed.current.top = box.current!.scrollTop; again(); box.current!.focus({ preventScroll: true }); };

  const [opened, bump] = useReducer((n: number) => n + 1, 0);
  const context = useMemo((): Talk => ({
    w,
    sought: sought?.id,
    isOpen: (id) => talk.open.has(id),
    setOpen: (ids, on) => { for (const id of ids) if (on) talk.open.add(id); else talk.open.delete(id); bump(); },
  }), [w, talk, opened, sought?.id]);

  return (
    <TalkContext value={context}>
      <div className="chat-frame">
        <div className="chat-scroll" ref={box} onScroll={onScroll} tabIndex={0} role="region" aria-label="Conversation">
          <div className="chat-older">
            {older.error ? <Notice tone="failed">Older messages can't be read. {older.error} <Button onClick={() => void load()}>Try again</Button></Notice> : more && <Spinner>Reading older messages</Spinner>}
          </div>
          <div className="chat-rows" ref={list} style={{ paddingTop: tops[from], paddingBottom: tops.at(-1)! - tops[to]! }}>
            {rows.slice(from, to).map((row) => <div key={row.key} data-row={row.key} {...(isSought(row) ? found : {})} className={`chat-row${row.type === "said" && row.first ? " first" : ""}${marked && isSought(row) ? " found" : ""}`}><RowView row={row} /></div>)}
          </div>
          <div className="chat-end">{end}</div>
        </div>
        {talk.anchor && <Button className="chat-jump" icon={ArrowDown} onClick={toEnd}>Jump to newest</Button>}
      </div>
    </TalkContext>
  );
}
