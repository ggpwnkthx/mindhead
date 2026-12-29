import { Bookmark, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Eye, FilePen, Globe, ListChecks, MessageSquare, Play, RotateCw, Search, Send, Square, Terminal, Undo2, Users, type LucideIcon } from "lucide-react";
import { memo, useRef, useState } from "react";
import type { ActivityEvent, ToolKind } from "../../../shared/activity.ts";
import { activityLook } from "../../status.ts";
import { Button, Hint, StatusIcon } from "../../ui.tsx";
import { commandText, duration, isRestart, type Entry } from "./model.ts";

const toolLabels: Record<ToolKind, [string, LucideIcon]> = {
  command: ["Command", Terminal], read: ["Read", Eye], edit: ["Edit", FilePen],
  search: ["Search", Search], web: ["Web search", Globe], helper: ["Helper", Users],
  plan: ["Plan", ListChecks], other: ["Tool", Terminal],
};

function labelOf(entry: Entry): [string, LucideIcon] {
  const { event } = entry;
  if (event.kind === "tool") return entry.kind === "tests" ? ["Test run", ListChecks] : toolLabels[event.tool];
  if (isRestart(event)) return ["Restarted", RotateCw];
  switch (event.kind) {
    case "person": return ["Your message", MessageSquare];
    case "agent": return ["Agent message", MessageSquare];
    case "message": return [event.by === "mindhead" ? "Mindhead message" : "Message from another agent", MessageSquare];
    case "thinking": return ["Thinking", MessageSquare];
    case "question": return ["Question", CircleHelp];
    case "answer": return ["Answer", MessageSquare];
    case "report": return ["Report", ClipboardList];
    case "publish-request": return ["Request to publish", Send];
    case "note": return ["File note", FilePen];
    case "checkpoint": return ["Checkpoint", Bookmark];
    case "restore": return ["Restored checkpoint", Undo2];
    case "publish": return ["Published branch", Send];
    case "task": return ["Task", ClipboardList];
    case "start": return ["Agent started", Play];
    case "exit": return ["Agent exited", Square];
    case "signed-out": return ["Agent signed out", Square];
    case "turn-start": return ["Turn started", Play];
    case "turn-end": return ["Turn ended", Square];
  }
}

function titleOf(e: ActivityEvent): string {
  switch (e.kind) {
    case "tool": return e.tool === "command" ? commandText(e).slice(0, 300) : e.title.slice(0, 300);
    case "checkpoint": case "restore": return e.text ? `#${e.n} · ${e.text.slice(0, 300)}` : `#${e.n}`;
    case "task": return e.name.slice(0, 250);
    case "publish": return e.branch.slice(0, 250);
    case "note": return `${e.path.slice(0, 500)}, line ${e.line}`;
    // Its label has the first word.
    case "message": return (isRestart(e) ? e.text.replace(/^restarted /, "") : e.text).slice(0, 300);
    default: return "text" in e ? e.text.slice(0, 300) : "";
  }
}

export function Time({ at, seconds = false }: { at: number; seconds?: boolean }) {
  const date = new Date(at);
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>
    {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined })}
  </time>;
}

function Diff({ text }: { text: string }) {
  const lines = text.slice(0, 4000).split("\n");
  return <pre className="tl-code" aria-label="Diff">{lines.slice(0, 160).map((line, i) => (
    <span key={i} data-change={line.startsWith("+") ? "add" : line.startsWith("-") ? "remove" : undefined}>{line}{"\n"}</span>
  ))}{lines.length > 160 && "…"}</pre>;
}

interface EventActions { openFile(path: string): void; restore(n: number): void }

export function EventRow({ entry, active = false, openFile, restore }: { entry: Entry; active?: boolean } & EventActions) {
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const { event } = entry;
  const [label, Icon] = labelOf(entry);
  const look = activityLook(event, active, entry.kind === "tests");
  const title = titleOf(event);
  const details = event.kind === "tool" || "text" in event && !!event.text || "n" in event || event.kind === "publish" || entry.paths.length > 0;
  const head = <>
    <span className="tl-event-icon">{look ? <StatusIcon look={look} size={16} /> : <Icon aria-hidden="true" />}</span>
    <span className="tl-event-label"><b>{label}</b>{title && <span className="tl-event-title">{title}</span>}</span>
    {look && <span className="tl-outcome" aria-hidden="true" data-tone={look.tone}>{look.label}</span>}
    <span className="tl-event-time"><Time at={event.at} seconds />{"ms" in event && event.ms !== undefined && <small>{duration(event.ms)}</small>}</span>
  </>;
  return (
    <li ref={row} className="tl-event" onKeyDown={e => {
      if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); row.current?.querySelector("button")?.focus(); }
    }}>
      {details ? <Button kind="ghost" className="tl-event-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {head}{open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      </Button> : <div className="tl-event-head">{head}</div>}
      {open && <div className="tl-event-detail">
        {entry.paths.map(path => <Button key={path} kind="ghost" className="tl-file-link" onClick={() => openFile(path)}><code>{path}</code></Button>)}
        {"text" in event && event.text && <p className="tl-text">{event.text.slice(0, 12000)}</p>}
        {event.kind === "tool" && <>
          {event.diff && <><h4>Diff</h4><Diff text={event.diff} /></>}
          {event.input && !event.diff && <><h4>{event.tool === "command" ? "Command" : "Input"}</h4><pre className="tl-code">{event.tool === "command" ? commandText(event) : event.input.slice(0, 8000)}</pre></>}
          {event.output && <><h4>Output</h4><pre className="tl-code">{event.output.slice(0, 8000)}</pre></>}
          {event.output === undefined && <Hint>No output recorded.</Hint>}
        </>}
        {event.kind === "publish" && <code>{event.head.slice(0, 64)}</code>}
        {event.kind === "checkpoint" && <Button icon={Undo2} onClick={() => restore(event.n)}>Go back to here</Button>}
      </div>}
    </li>
  );
}

export const TimelineEvent = memo(EventRow);
