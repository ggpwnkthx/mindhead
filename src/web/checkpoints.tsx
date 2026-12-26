/** Checkpoints in the side panel: what the code was at each moment, and the way back. */

import { BookmarkPlus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Checkpoint, Workspace } from "../shared/types.ts";
import type { ApiResult } from "../server/api.ts";
import { ChangesTab, type Diff, useViewed } from "./changes.tsx";
import { parseDiff } from "./diff.ts";
import { revOf } from "./repo.ts";
import { ago, attempt, message, plural, rpc, toast, useClock } from "./store.ts";
import { Act, Button, Choice, Dialog, IconButton, Row, Spinner, Switch } from "./ui.tsx";
import "./checkpoints.css";

type Plan = ApiResult<"checkpoint.plan">;

const WHY = { before: "Before turn", after: "After turn", hand: "By hand" } as const;
/** This many show until somebody asks for the rest. */
const FEW = 6;

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
/** The time, with the day when it wasn't today. */
function when(at: number): string {
  return new Date(at).toDateString() === new Date().toDateString() ? clock(at) : new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
/** What a checkpoint was taken for, in a few words. */
const about = (c: Checkpoint) => `${when(c.at)}, ${WHY[c.why].toLowerCase()}${c.label ? `: ${c.label}` : c.prompt ? `: ${c.prompt}` : ""}`;

export function Checkpoints({ w, openFile }: { w: Workspace; openFile(path: string): void }) {
  const [list, setList] = useState<Checkpoint[]>();
  const [looking, setLooking] = useState<Checkpoint>();
  const [restoring, setRestoring] = useState<Checkpoint>();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [all, setAll] = useState(false);
  useClock();
  const turn = useRef(0);
  const load = useCallback(() => {
    const mine = ++turn.current;
    rpc("checkpoint.list", { id: w.id }).then((next) => { if (mine === turn.current) setList(next); }, () => {});
  }, [w.id]);
  // A turn begins or ends, or files change: there may be another one.
  const mark = `${w.agent.state} ${w.agent.since} ${revOf(w)}`;
  useEffect(() => { load(); }, [load, mark]);
  const take = async () => {
    if ((await attempt(() => rpc("checkpoint.take", { id: w.id, label: label.trim() || undefined }), (c) => `Checkpoint ${c.n} taken`)).ok) { setLabel(""); setAdding(false); load(); }
  };
  if (!list) return <div className="pad"><Spinner /></div>;
  return (
    <>
      {adding ? (
        <form className="inline-add" onSubmit={(e) => { e.preventDefault(); void take(); }}>
          <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setAdding(false); }} placeholder="What for? (optional)" aria-label="What the checkpoint is for" />
          <Act icon={BookmarkPlus} kind="primary" run={take}>Take</Act>
        </form>
      ) : (
        <div className="checkpoint-now"><Button kind="ghost" icon={BookmarkPlus} onClick={() => setAdding(true)}>Checkpoint now</Button></div>
      )}
      {!list.length && <p className="muted pad">None yet. One is taken before and after each turn, when something has changed.</p>}
      <ol className="checkpoints">
        {(all ? list : list.slice(0, FEW)).map((c) => (
          <li key={c.n} className={c.why}>
            <button type="button" className="checkpoint" onClick={() => setLooking(c)} data-tip={`See what changed since then\n${new Date(c.at).toLocaleString()}${ago(c.at) === "now" ? "" : `, ${ago(c.at)} ago`}`}>
              <time dateTime={new Date(c.at).toISOString()}>{when(c.at)}</time>
              <span><b>{WHY[c.why]}</b>{c.label && ` · ${c.label}`}{c.prompt && <small>{c.prompt}</small>}</span>
            </button>
            <IconButton icon={Undo2} label={`Restore to checkpoint ${c.n}`} onClick={() => setRestoring(c)} />
          </li>
        ))}
      </ol>
      {list.length > FEW && <div className="checkpoint-now"><Button kind="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</Button></div>}
      {looking && <LookDialog w={w} at={looking} all={list} openFile={openFile} onClose={() => setLooking(undefined)} />}
      {restoring && <RestoreDialog w={w} at={restoring} onClose={() => setRestoring(undefined)} onDone={load} />}
    </>
  );
}

/** The changes since a checkpoint, or between two of them, in the view the changes tab uses. */
function LookDialog({ w, at, all, openFile, onClose }: { w: Workspace; at: Checkpoint; all: Checkpoint[]; openFile(path: string): void; onClose(): void }) {
  const [to, setTo] = useState("now");
  const [got, setGot] = useState<{ text: string; truncated: boolean }>();
  const [error, setError] = useState<string>();
  const [again, setAgain] = useState(0);
  useEffect(() => {
    setGot(undefined);
    setError(undefined);
    rpc("checkpoint.diff", { id: w.id, n: at.n, ...(to === "now" ? {} : { to: Number(to) }) }).then(setGot, (e) => setError(message(e)));
  }, [w.id, at.n, to, again]);
  const diff: Diff | undefined = useMemo(() => got && { files: parseDiff(got.text), truncated: got.truncated }, [got]);
  // Not the same "viewed" as the changes tab: what was read here isn't what is there now.
  const viewed = useViewed(`${w.id}/checkpoint`);
  const options = [{ value: "now", label: "Now" }, ...all.filter((c) => c.n !== at.n).map((c) => ({ value: String(c.n), label: `#${c.n} · ${about(c)}` }))];
  return (
    <Dialog size="wide" title={to === "now" ? `What changed since checkpoint ${at.n}` : `What changed between checkpoints ${at.n} and ${to}`} onClose={onClose}>
      <div className="checkpoint-look">
        <div className="toolbar">
          <span className="muted grow">From <b>#{at.n}</b>, {about(at)}</span>
          <span className="muted">to</span>
          <Choice label="Compare with" value={to} options={options} onChange={setTo} />
        </div>
        {diff ? <ChangesTab showBranch={false} w={w} diff={diff} error={error} reload={() => setAgain(again + 1)} viewed={viewed} openFile={openFile} /> : error ? <p className="muted pad">{error}</p> : <div className="pad"><Spinner>Reading the changes</Spinner></div>}
      </div>
    </Dialog>
  );
}

function RestoreDialog({ w, at, onClose, onDone }: { w: Workspace; at: Checkpoint; onClose(): void; onDone(): void }) {
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState<string>();
  const [branch, setBranch] = useState(false);
  const [tell, setTell] = useState(true);
  const [anyway, setAnyway] = useState(false);
  const busy = w.agent.state === "working" || w.agent.state === "waiting";
  useEffect(() => { rpc("checkpoint.plan", { id: w.id, n: at.n }).then(setPlan, (e) => setError(message(e))); }, [w.id, at.n]);
  const commits = plan?.commits.length ?? 0;
  const run = async () => {
    const done = await attempt(() => rpc("checkpoint.restore", { id: w.id, n: at.n, branch, tell, anyway }));
    if (!done.ok) return;
    toast(`Restored to checkpoint ${at.n}.${done.value.undo ? ` Checkpoint ${done.value.undo} holds how it was just before.` : ""}`);
    onDone();
    onClose();
  };
  return (
    <Dialog title={`Restore to checkpoint ${at.n}?`} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!plan || (busy && !anyway)} run={run}>Restore</Act></>}>
      <p><b>{about(at)}</b></p>
      <p>The files and what git has staged go back to how they were then. A checkpoint of now is taken first, so this can be undone.</p>
      {!plan && !error && <Spinner>Looking at the branch</Spinner>}
      {error && <p className="notice">{error}</p>}
      {plan && (commits ? (
        <p>{branch ? <>The branch goes back to where it was then, and the {plural(commits, "commit")} made since {commits === 1 ? "is" : "are"} kept in the checkpoint of now.</> : <>The branch stays where it is. The {plural(commits, "commit")} made since {commits === 1 ? "is" : "are"} kept, and what {commits === 1 ? "it" : "they"} changed shows as changes to commit.</>}</p>
      ) : <p>No commits were made on the branch since then.</p>)}
      {plan && commits > 0 && (
        <Row label="Also move the branch back" note={plan.move.ok ? "Takes those commits off the branch" : plan.move.why}>
          <Switch on={branch && plan.move.ok} disabled={!plan.move.ok} onChange={setBranch} label="Also move the branch back" />
        </Row>
      )}
      <Row label="Tell the agent" note="One line, so that it doesn't go on from a stale picture"><Switch on={tell} onChange={setTell} label="Tell the agent that files were put back" /></Row>
      {busy && <Row label="The agent is in the middle of a turn" note="Its files would change under it"><Switch on={anyway} onChange={setAnyway} label="Restore anyway" /></Row>}
    </Dialog>
  );
}
