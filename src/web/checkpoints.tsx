/** Checkpoints in Changes: what the code was at each moment, and the way back. */

import { BookmarkPlus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { inTurn } from "../shared/organizing.ts";
import { type Checkpoint, STAGES_ALL, type Workspace } from "../shared/types.ts";
import type { ApiResult } from "../server/api.ts";
import { ChangesTab, type Diff, useViewed } from "./changes.tsx";
import { parseDiff } from "./diff.ts";
import { revOf } from "./repo.ts";
import { ago, attempt, message, plural, rpc, toast, useClock } from "./store.ts";
import { Act, Button, Choice, Dialog, Hint, IconButton, Notice, Row, Section, Spinner, Switch, Toolbar } from "./ui.tsx";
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

export function Checkpoints({ w, openFile, folded }: { w: Workspace; openFile(path: string): void; folded?: boolean }) {
  const [list, setList] = useState<Checkpoint[]>();
  const [error, setError] = useState<string>();
  const [looking, setLooking] = useState<Checkpoint>();
  const [restoring, setRestoring] = useState<Checkpoint>();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [all, setAll] = useState(false);
  useClock();
  const turn = useRef(0);
  const load = useCallback(() => {
    const mine = ++turn.current;
    rpc("checkpoint.list", { id: w.id }).then(
      (next) => { if (mine === turn.current) { setList(next); setError(undefined); } },
      (err) => { if (mine === turn.current) setError(message(err)); },
    );
  }, [w.id]);
  // A turn begins or ends, or files change: there may be another one.
  const mark = `${w.agent.state} ${w.agent.since} ${revOf(w)}`;
  useEffect(() => { load(); return () => { turn.current++; }; }, [load, mark]);
  const take = async () => {
    if ((await attempt(() => rpc("checkpoint.take", { id: w.id, label: label.trim() || undefined }), (c) => `Checkpoint ${c.n} taken`)).ok) { setLabel(""); setAdding(false); load(); }
  };
  return (
    <Section folded={folded} title={list?.length ? `Checkpoints ${list.length}` : "Checkpoints"}>
      {error && <div className="pad"><Notice tone="failed">{error} <Button onClick={load}>Try again</Button></Notice></div>}
      {!list && !error && <div className="pad"><Spinner>Reading checkpoints</Spinner></div>}
      {list && <>
        {adding ? (
          <form className="inline-add" onSubmit={(e) => { e.preventDefault(); void take(); }}>
            <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setAdding(false); }} placeholder="What for? (optional)" aria-label="What the checkpoint is for" />
            <Act icon={BookmarkPlus} kind="primary" run={take}>Take</Act>
          </form>
        ) : (
          <div className="checkpoint-now"><Button kind="ghost" icon={BookmarkPlus} onClick={() => setAdding(true)}>Checkpoint now</Button></div>
        )}
        {!list.length && <Hint>None yet. One is taken before and after each turn, when something has changed.</Hint>}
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
        {restoring && <RestoreDialog w={w} n={restoring.n} onClose={() => setRestoring(undefined)} onDone={load} />}
      </>}
    </Section>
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
    let current = true;
    rpc("checkpoint.diff", { id: w.id, n: at.n, ...(to === "now" ? {} : { to: Number(to) }) }).then(
      (next) => { if (current) setGot(next); },
      (err) => { if (current) setError(message(err)); },
    );
    return () => { current = false; };
  }, [w.id, at.n, to, again]);
  const diff: Diff | undefined = useMemo(() => got && { files: parseDiff(got.text), truncated: got.truncated }, [got]);
  // Not the same "viewed" as the changes tab: what was read here isn't what is there now.
  const viewed = useViewed(`${w.id}/checkpoint`);
  const options = [{ value: "now", label: "Now" }, ...all.filter((c) => c.n !== at.n).map((c) => ({ value: String(c.n), label: `#${c.n} · ${about(c)}` }))];
  return (
    <Dialog size="wide" title={to === "now" ? `What changed since checkpoint ${at.n}` : `What changed between checkpoints ${at.n} and ${to}`} onClose={onClose}>
      <div className="checkpoint-look">
        <Toolbar>
          <span className="muted grow">From <b>#{at.n}</b>, {about(at)}</span>
          <span className="muted">to</span>
          <Choice label="Compare with" value={to} options={options} onChange={setTo} />
        </Toolbar>
        {diff ? <ChangesTab showBranch={false} readOnly w={w} diff={diff} error={error} reload={() => setAgain(again + 1)} viewed={viewed} openFile={(path) => { onClose(); openFile(path); }} /> : error ? <Hint>{error}</Hint> : <div className="pad"><Spinner>Reading the changes</Spinner></div>}
      </div>
    </Dialog>
  );
}

export function RestoreDialog({ w, n, onClose, onDone }: { w: Workspace; n: number; onClose(): void; onDone(): void }) {
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState<string>();
  const [branch, setBranch] = useState(false);
  const [tell, setTell] = useState(true);
  const [anyway, setAnyway] = useState(false);
  const busy = w.agent.state !== "starting" && inTurn(w.agent);
  useEffect(() => { rpc("checkpoint.plan", { id: w.id, n }).then(setPlan, (e) => setError(message(e))); }, [w.id, n]);
  const commits = plan?.commits.length ?? 0;
  const run = async () => {
    const done = await attempt(() => rpc("checkpoint.restore", { id: w.id, n, branch, tell, anyway }));
    if (!done.ok) return;
    toast(`Restored to checkpoint ${n}.${done.value.undo ? ` Checkpoint ${done.value.undo} holds how it was just before.` : ""}`);
    onDone();
    onClose();
  };
  return (
    <Dialog title={`Restore to checkpoint ${n}?`} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!plan || (busy && !anyway)} run={run}>Restore</Act></>}>
      {plan && <p><b>{about(plan.checkpoint)}</b></p>}
      <p>{plan?.checkpoint.stagesAll ? "The files go back to how they were then." : "The files and what git has staged go back to how they were then."} A checkpoint of now is taken first, so this can be undone.</p>
      {plan?.checkpoint.stagesAll && <Notice>{STAGES_ALL}</Notice>}
      {!plan && !error && <Spinner>Looking at the branch</Spinner>}
      {error && <Notice>{error}</Notice>}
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
