/** An agent that doesn't run: why, what to do about it, and what was said to it. */

import { ArchiveRestore, CirclePlay, RefreshCw } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Step, Workspace } from "../../shared/types.ts";
import { canOnlyRead } from "../attention.ts";
import { order } from "../orders.ts";
import { unarchive } from "../organize.tsx";
import { stepLook } from "../status.ts";
import { attempt, rpc, useClock } from "../store.ts";
import { Act, Button, copy, Empty, Loading, Notice, Spinner, StatusDot } from "../ui.tsx";
import { Chat } from "../views/chat.tsx";
import "./away.css";

/** In place of its conversation. Where Mindhead kept what was said, that is below. */
export function NotRunning({ w }: { w: Workspace }) {
  if (!canOnlyRead(w)) return <WhyNot w={w} />;
  return <div className="ws-away"><WhyNot w={w} /><div><Chat w={w} /></div></div>;
}

function WhyNot({ w }: { w: Workspace }) {
  useClock(1000);
  const log = useRef<HTMLPreElement>(null);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [w.progress?.log]);
  if (w.archivedAt) return <Empty title="Archived" action={<Act icon={ArchiveRestore} run={() => unarchive(w)}>Bring back</Act>}>Its files and branch are safe. Bring it back, and it can be started again.</Empty>;
  if (w.state === "unreachable") return <Empty title={<Spinner>Reconnecting</Spinner>}><p>{w.detail}</p><p className="muted">The agent goes on working in the meantime. There is nothing to do here unless its host stays away.</p></Empty>;
  if (w.state === "stopped") return <Empty title="Stopped" action={<Act icon={CirclePlay} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Start</Act>}>Its files and branch are safe. Start it, and the agent picks up its last conversation.</Empty>;
  if (w.state === "removing") return <Loading>Removing</Loading>;
  const building = w.progress?.steps.some((s) => s.id === "images" && s.state === "doing" && s.startedAt && Date.now() - s.startedAt > 5000);
  return (
    <div className="fill making">
      <div className="making-in">
        {w.prompt && <blockquote>{w.prompt}</blockquote>}
        <ol className="steps">{w.progress?.steps.map((s) => <StepRow key={s.id} step={s} />)}</ol>
        {building && <p className="muted">The first agent on a host waits for its images. After that this takes a second or two.</p>}
        {w.state === "error" && <Notice tone="failed"><p>{w.detail}</p><div className="row"><Act icon={RefreshCw} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Try again</Act><Button onClick={() => void copy(`${w.detail}\n\n${w.progress?.log ?? ""}`)}>Copy details</Button><Button kind="ghost" onClick={() => order(w.id, { do: "remove" })}>Remove</Button></div></Notice>}
        {w.progress?.log && <details open={w.state === "error" || building}><summary>Log</summary><pre ref={log}>{w.progress.log}</pre></details>}
      </div>
    </div>
  );
}

function StepRow({ step: s }: { step: Step }) {
  const took = s.ms ?? (s.state === "doing" && s.startedAt ? Date.now() - s.startedAt : undefined);
  return <li className={s.state}><StatusDot look={stepLook(s)} /><span>{s.label}</span>{took !== undefined && took > 900 && <time>{took < 60_000 ? `${(took / 1000).toFixed(took < 10_000 ? 1 : 0)} s` : `${Math.floor(took / 60_000)} min ${Math.round((took % 60_000) / 1000)} s`}</time>}</li>;
}
