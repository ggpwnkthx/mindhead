/** One row of the chat for each kind of thing that happens. */

import { Bot, ChevronDown, ChevronRight, CircleCheck, Copy, FileText, Globe, ListChecks, type LucideIcon, Quote, Search, Sparkles, SquarePen, SquareTerminal, Users, Wrench } from "lucide-react";
import { createContext, Fragment, memo, useContext, useMemo, useState, type ReactNode } from "react";
import type { ToolKind } from "../../../shared/activity.ts";
import { span } from "../../../shared/timers.ts";
import type { AppState, Workspace } from "../../../shared/types.ts";
import { stepLook, taskLook, testLook, workspaceLook, type Look } from "../../status.ts";
import { publishWords, type Wish, wishOf } from "../../attention.ts";
import { ago, titleOf, useApp, useClock } from "../../store.ts";
import { Banner, IconButton, StatusDot } from "../../ui.tsx";
import { insertIntoComposer, quoted } from "./composer.ts";
import { commandOf, editOf, fileOf, inputOf, isCut, outputOf } from "./steps.ts";
import { Change, Code, copyText, FileLink, Markdown } from "./text.tsx";
import { type Asked, type Mark, type Row, sameRow, type Said, sender, shownSteps, type Step, summarize } from "./turns.ts";

/** What rows need besides their events. Rows come and go while one scrolls, so what a person did to them is kept outside. */
export interface Talk {
  w: Workspace;
  isOpen(id: string): boolean;
  setOpen(ids: string[], on: boolean): void;
  /** The event that an address leads to. All of it shows. */
  sought?: string;
}
export const TalkContext = createContext<Talk>(undefined!);

export const RowView = memo(function RowView({ row }: { row: Row }) {
  switch (row.type) {
    case "said": return <SaidRow event={row.event} />;
    case "text": return <div className="chat-text"><AgentText text={row.event.text} at={row.event.at} /></div>;
    case "steps": return <Steps steps={row.steps} live={row.live} />;
    case "asked": return <AskedRow event={row.event} answer={row.answer} />;
    case "answer": return <div className="chat-answer"><Answer by={row.event.by} text={row.event.text} at={row.event.at} /></div>;
    case "marks": return <p className="chat-marks">{row.events.map((e, i) => <Fragment key={e.id}>{i > 0 && <i aria-hidden="true">·</i>}<MarkView e={e} /></Fragment>)}</p>;
  }
}, (a, b) => sameRow(a.row, b.row));

function When({ at }: { at: number }) {
  useClock();
  return <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>{ago(at)}</time>;
}

// ── What was said ────────────────────────────────────────────────────────

/** Quoting takes what is selected in a message, and all of it otherwise. */
function selectedIn(el: Element | null): string {
  const s = getSelection();
  return s && el && !s.isCollapsed && el.contains(s.anchorNode) && el.contains(s.focusNode) ? s.toString() : "";
}

function Tools({ text, at }: { text: string; at: number }) {
  const { w } = useContext(TalkContext);
  return (
    <span className="chat-tools">
      <When at={at} />
      <IconButton icon={Copy} label="Copy" onClick={() => copyText(text)} />
      {w.state === "running" && <IconButton icon={Quote} label="Quote in your message" onPointerDown={(e) => e.preventDefault()} onClick={(e) => insertIntoComposer(w.id, quoted(selectedIn(e.currentTarget.closest("[data-row]")) || text))} />}
    </span>
  );
}

function AgentText({ text, at }: { text: string; at: number }) {
  const { w } = useContext(TalkContext);
  return <><Markdown id={w.id} text={text} /><Tools text={text} at={at} /></>;
}

/** The person's own words are theirs as they typed them. Others write Markdown. */
function SaidRow({ event: e }: { event: Said }) {
  const { w } = useContext(TalkContext);
  const parent = useApp().workspaces.find((x) => x.id === w.parentId);
  const by = sender(e);
  const who = by === "person" ? "You" : by === "mindhead" ? "Mindhead" : parent ? titleOf(parent) : "Another agent";
  const Icon = by === "mindhead" ? Sparkles : Bot;
  return (
    <article className="chat-said" data-by={by} aria-label={who}>
      {by !== "person" && <header><Icon /><b>{who}</b></header>}
      <Long id={e.id} text={e.text}>{by === "person" ? <p>{e.text}</p> : <Markdown id={w.id} text={by === "mindhead" ? e.text.replace(/^\[Mindhead\] /gm, "") : e.text} />}</Long>
      <Tools text={e.text} at={e.at} />
    </article>
  );
}

const LONG = 1500;
/** A long task or a pasted log would push everything else away. */
function Long({ id, text, children }: { id: string; text: string; children: ReactNode }) {
  const [picked, setOpen] = useState<boolean>();
  const { sought } = useContext(TalkContext);
  const open = picked ?? sought === id;
  if (text.length < LONG && text.split("\n").length < 18) return children;
  return <><div className={open ? undefined : "chat-long"}>{children}</div><button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all of it"}</button></>;
}

// ── What the agent did ───────────────────────────────────────────────────

const STEP: Record<ToolKind, { icon: LucideIcon; did: string }> = {
  command: { icon: SquareTerminal, did: "Ran" },
  read: { icon: FileText, did: "Read" },
  edit: { icon: SquarePen, did: "Edited" },
  search: { icon: Search, did: "Searched" },
  web: { icon: Globe, did: "Looked up" },
  helper: { icon: Users, did: "Started a helper" },
  plan: { icon: ListChecks, did: "Updated its plan" },
  other: { icon: Wrench, did: "Used" },
};

/** Nothing for one that went well: that is what is expected of it. */
export function stateOf(step: Step, live: boolean): Look | undefined {
  if (step.ok === true) return undefined;
  if (step.ok === false) return stepLook({ state: "failed" });
  return live ? stepLook({ state: "doing" }) : testLook(undefined);
}

function Steps({ steps, live }: { steps: Step[]; live: boolean }) {
  const { isOpen, setOpen } = useContext(TalkContext);
  const names = steps.map((s) => `steps ${s.id}`);
  const open = names.some(isOpen);
  const { steps: shown, folded } = shownSteps(steps, live, open);
  const failed = steps.filter((s) => s.ok === false).length;
  return (
    <div className="chat-steps">
      {(folded || open) && (
        <button type="button" className="chat-step-sum" aria-expanded={open} onClick={() => setOpen(names, !open)}>
          {open ? <ChevronDown /> : <ChevronRight />}<span>{summarize(steps)}</span>{failed > 0 && <span className="chat-failed"><StatusDot look={stepLook({ state: "failed" })} quiet />{failed} failed</span>}
        </button>
      )}
      {shown.length > 0 && <ol>{shown.map((s) => <StepRow key={s.id} step={s} live={live} />)}</ol>}
    </div>
  );
}

function StepRow({ step: s, live }: { step: Step; live: boolean }) {
  const { w, isOpen, setOpen } = useContext(TalkContext);
  const open = isOpen(s.id);
  const { icon: Icon, did } = STEP[s.tool];
  const file = fileOf(s);
  const look = stateOf(s, live);
  // Not every call has more to say than its name.
  const what = s.tool === "other" ? (s.title === s.name ? s.name : `${s.name}: ${s.title}`) : s.title === s.name ? "" : s.title;
  return (
    <li className="chat-step">
      <div className="chat-step-line">
        <button type="button" aria-expanded={open} onClick={() => setOpen([s.id], !open)}>
          {open ? <ChevronDown /> : <ChevronRight />}<Icon /><span>{did}</span>{!file && what && <code title={s.title}>{what}</code>}
        </button>
        {file && <FileLink id={w.id} path={file} />}
        {(!!s.added || !!s.removed) && <span className="counts">{!!s.added && <ins>+{s.added}</ins>}{!!s.removed && <del>−{s.removed}</del>}</span>}
        {look && <StatusDot look={look} />}
        {!!s.ms && s.ms >= 1000 && <time>{span(s.ms)}</time>}
      </div>
      {open && <StepBody step={s} live={live} />}
    </li>
  );
}

function StepBody({ step: s, live }: { step: Step; live: boolean }) {
  const files = useMemo(() => editOf(s), [s]);
  const output = outputOf(s);
  const input = s.tool === "command" ? commandOf(s) : files.length ? "" : inputOf(s);
  return (
    <div className="chat-step-body">
      {input && <Code text={input} lang={s.tool === "command" ? "sh" : ""} label={s.tool === "command" ? "Command" : "Input"} />}
      {files.map((f, i) => <Fragment key={i}>{files.length > 1 && <p className="muted">{f.path}</p>}<Change file={f} /></Fragment>)}
      {/* "The file was changed" is what the change says already. */}
      {output && !(files.length && s.ok) && <Code text={output} label="Output" />}
      {s.ok === undefined ? <p className="muted">{live ? "Still at it." : "How it ended wasn't recorded."}</p> : !output && !files.length && <p className="muted">It said nothing.</p>}
      {(isCut(s.input) || isCut(s.output) || isCut(s.diff, true)) && <p className="muted">Only the first part is shown. The rest is in the workspace.</p>}
    </div>
  );
}

// ── What somebody has to answer ──────────────────────────────────────────

/** Who a question is for, seen from this chat. */
function whom(app: AppState, w: Workspace, to: string | undefined): string {
  const other = app.workspaces.find((x) => x.id === to);
  return other?.id === w.id ? "this agent" : other?.role ? "the orchestrator" : "another agent";
}

function Answer({ by, to, text, at }: { by: "person" | "agent"; /** Whom the question was for. */ to?: string; text: string; at: number }) {
  const { w } = useContext(TalkContext);
  const who = by === "person" ? "you" : whom(useApp(), w, to);
  return <div className="chat-reply"><b>{who.charAt(0).toUpperCase() + who.slice(1)} answered</b><When at={at} /><Markdown id={w.id} text={text} /></div>;
}

/** What was asked, as it was said. That it waits for somebody is in its sign; the answer is given in the bar above, where there is one box for it. */
function AskedRow({ event: e, answer }: { event: Asked; answer?: { by: "person" | "agent"; text: string; at: number } }) {
  const { w } = useContext(TalkContext);
  const app = useApp();
  const item = app.inbox.find((i) => i.id === e.inboxId);
  // It may be from one of this agent's own agents, or about one of them.
  const other = item && item.workspaceId !== w.id ? app.workspaces.find((x) => x.id === item.workspaceId) : undefined;
  const mine = !item || !other || item.by === w.id;
  const who = mine ? "The agent" : titleOf(other);
  const open = item !== undefined && item.answeredAt === undefined;
  const yours = open && item.to === "user";
  // The state is there before the next look at the conversation.
  const said = answer ?? (item?.answeredAt !== undefined && item.answer ? { by: item.answeredBy ?? (item.to === "user" ? "person" as const : "agent" as const), text: item.answer, at: item.answeredAt } : undefined);

  if (e.kind === "report") {
    return (
      <section className="chat-asked" aria-label={`Report of ${who.toLowerCase()}`}>
        <Banner icon={CircleCheck}>
          <p className="chat-asked-who"><b>{mine ? "Report" : `Report of ${who}`}</b><When at={e.at} /></p><Markdown id={w.id} text={e.text} />
        </Banner>
      </section>
    );
  }
  const declined = said?.text.startsWith("Not approved.");
  const look = yours ? workspaceLook("waiting") : open ? workspaceLook("held") : declined ? taskLook({ state: "dropped" }) : stepLook({ state: "done" });
  // What it wrote may make no sense, or be gone from the inbox. The record has its title.
  const wish = e.kind === "publish-request" ? { title: e.text, ...(item && Object.fromEntries(Object.entries(wishOf(item)).filter(([, v]) => v))) } as Wish : undefined;
  const wants = wish && publishWords(wish, mine && other ? titleOf(other) : undefined).replace(/^Wants/, open ? "wants" : "wanted");
  return (
    <section className="chat-asked" aria-label={wish ? "Asks to publish" : "Question"}>
      <Banner look={look}>
        <p className="chat-asked-who"><b>{`${who} ${wants ?? (open ? "asks" : "asked")}`}</b><When at={e.at} /></p>
        {!wish && <Markdown id={w.id} text={e.text} />}
        {wish?.branch && <p><span>As <code>{wish.branch}</code></span></p>}
        {wish?.body && <Markdown id={w.id} text={wish.body} />}
        {open && !yours && <p><span>It is for {whom(app, w, item.to)} to answer.</span></p>}
        {said && (wish ? <p><span>{said.text}</span></p> : <Answer by={said.by} to={item?.to} text={said.text} at={said.at} />)}
      </Banner>
    </section>
  );
}

// ── What gets a word ─────────────────────────────────────────────────────

function MarkView({ e }: { e: Mark }) {
  const { w } = useContext(TalkContext);
  switch (e.kind) {
    case "turn-end": return <span>Worked {span(e.ms ?? 0)}</span>;
    case "checkpoint": return <span title={e.text || undefined}>Checkpoint {e.n}</span>;
    case "restore": return <span>Went back to checkpoint {e.n}</span>;
    case "publish": return <span>Published as <code>{e.branch}</code></span>;
    case "note": return <span>Review note on <FileLink id={w.id} path={e.path} line={e.line}>{e.path}:{e.line}</FileLink></span>;
    case "task": { const look = taskLook({ state: e.state }); return <span className="chat-task"><StatusDot look={look} quiet />{e.name}: {look.label.toLowerCase()}</span>; }
    case "start": return <span>The agent started</span>;
    case "exit": return <span>The agent ended</span>;
    case "signed-out": return <span>It isn't signed in</span>;
  }
}
