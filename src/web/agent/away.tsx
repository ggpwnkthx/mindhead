/** An agent that doesn't run: why, and what was said to it. What to do about it is the button in the header, and only there. */

import { useEffect, useRef } from "react";
import type { Step, Workspace } from "../../shared/types.ts";
import { canOnlyRead } from "../attention.ts";
import { order } from "../orders.ts";
import { stepLook, workspaceLook } from "../status.ts";
import { useClock } from "../store.ts";
import { Banner, Button, copy, Loading, Notice, StatusDot } from "../ui.tsx";
import { Chat } from "../views/chat.tsx";
import "./away.css";

/** In place of its conversation. Where Mindhead kept what was said, that is below. */
export function NotRunning({ w }: { w: Workspace }) {
  if (w.state === "removing") return <Loading>Removing</Loading>;
  if (!canOnlyRead(w)) return <Making w={w} />;
  return <div className="ws-away"><WhyNot w={w} /><div><Chat w={w} /></div></div>;
}

/** What another tab says instead, when there is nothing in it without the workspace. */
export function whenBack(w: Pick<Workspace, "state" | "archivedAt">): string {
  if (w.archivedAt) return "Bring it back and start it to see this.";
  switch (w.state) {
    case "creating": return "This shows up once it runs.";
    case "removing": return "It is being removed.";
    case "unreachable": return "This shows up once its host answers again.";
    case "error": return "It couldn't be started, so there is nothing to see here. The conversation says why.";
    default: return "Start it to see this.";
  }
}

function WhyNot({ w }: { w: Workspace }) {
  if (w.archivedAt) return <Banner look={{ tone: "stopped", label: "Archived" }}><p><b>Archived</b><span>Its files and its branch are safe. Bring it back, and it can be started again.</span></p></Banner>;
  if (w.state === "unreachable") return <Banner look={workspaceLook("lost")}><p><b>{w.detail || "Its host can't be reached"}</b><span>Mindhead keeps trying. The agent goes on working in the meantime, and there is nothing to do here unless its host stays away.</span></p></Banner>;
  return <Banner look={workspaceLook("stopped")}><p><b>Stopped</b><span>Its files and its branch are safe. Start it, and the agent picks up its last conversation.</span></p></Banner>;
}

/** It is being made, or that went wrong: what is wrong, how far it got, and the log. */
function Making({ w }: { w: Workspace }) {
  useClock(1000);
  const log = useRef<HTMLPreElement>(null);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [w.progress?.log]);
  const failed = w.state === "error";
  const building = w.progress?.steps.some((s) => s.id === "images" && s.state === "doing" && s.startedAt && Date.now() - s.startedAt > 5000);
  return (
    <div className="making">
      <div className="making-in">
        {w.prompt && <blockquote>{w.prompt}</blockquote>}
        {failed && <Notice tone="failed"><p><b>It couldn't be started</b></p><p>{w.detail}</p><div className="row"><Button onClick={() => void copy(`${w.detail}\n\n${w.progress?.log ?? ""}`)}>Copy details</Button><Button kind="ghost" onClick={() => order(w.id, { do: "remove" })}>Remove</Button></div></Notice>}
        <ol className="steps">{w.progress?.steps.map((s) => <StepRow key={s.id} step={s} />)}</ol>
        {building && <p className="muted">The first agent on a host waits for its images. After that this takes a second or two.</p>}
        {w.progress?.log && <details open={failed || building}><summary>Log</summary><pre ref={log}>{w.progress.log}</pre></details>}
      </div>
    </div>
  );
}

function StepRow({ step: s }: { step: Step }) {
  const took = s.ms ?? (s.state === "doing" && s.startedAt ? Date.now() - s.startedAt : undefined);
  return <li className={s.state}><StatusDot look={stepLook(s)} /><span>{s.label}</span>{took !== undefined && took > 900 && <time>{took < 60_000 ? `${(took / 1000).toFixed(took < 10_000 ? 1 : 0)} s` : `${Math.floor(took / 60_000)} min ${Math.round((took % 60_000) / 1000)} s`}</time>}</li>;
}
