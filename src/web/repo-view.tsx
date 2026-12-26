import { GitBranch, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Commit, Workspace } from "../shared/types.ts";
import { branchStatus, revOf } from "./repo.ts";
import { ago, attempt, message, rpc, useClock } from "./store.ts";
import { Act } from "./ui.tsx";
import "./repo-view.css";

/** Read again after a revision, a restart, or a return to the window. */
export function useRepoRead<T>(w: Workspace | undefined, read: (id: string) => Promise<T>) {
  const id = w?.id;
  const mark = w && revOf(w);
  const running = w?.state === "running";
  const { head, base } = w?.changes ?? {};
  const [result, setResult] = useState<{ id: string; mark?: string; head?: string; base?: string; data: T }>();
  const [fault, setFault] = useState<{ id: string; text: string }>();
  const load = useRef<() => void>(undefined);
  const reload = useCallback(() => load.current?.(), []);
  useEffect(() => {
    if (!id || !running) return;
    let turn = 0;
    const look = () => {
      const mine = ++turn;
      read(id).then(
        (data) => { if (mine === turn) { setResult({ id, mark, head, base, data }); setFault(undefined); } },
        (e) => { if (mine === turn) setFault({ id, text: message(e) }); },
      );
    };
    load.current = look;
    look();
    const visible = () => { if (!document.hidden) look(); };
    document.addEventListener("visibilitychange", visible);
    return () => { ++turn; load.current = undefined; document.removeEventListener("visibilitychange", visible); };
  }, [id, mark, head, base, running, read]);
  return { result: result?.id === id ? result : undefined, error: fault?.id === id ? fault?.text : undefined, reload };
}

const readCommits = (id: string) => rpc("repo.log", { id });

export function useCommits(w?: Workspace) {
  const { result, reload } = useRepoRead(w, readCommits);
  // An edit reloads the log too. Keep showing it while only the worktree is changing.
  const sameHistory = w?.changes?.head && w.changes.head === result?.head && w.changes.base === result.base;
  const commits = w && result && (sameHistory || result.mark === revOf(w)) ? result.data : undefined;
  return { commits, reload };
}

export function BranchLine({ w, commits, reload, actions }: { w: Workspace; commits?: Commit[]; reload(): void; actions?: ReactNode }) {
  const line = branchStatus(w, commits);
  return (
    <div className="branch-line">
      <GitBranch aria-hidden="true" />
      <div>
        <code title={line.branch}>{line.branch}</code>
        <div className="branch-state">
          {line.ahead && <span>{line.ahead}</span>}
          {line.publication && <span>{line.publication}</span>}
          {line.behind && <span data-tip={line.behindTip}>{line.behind}</span>}
        </div>
        {line.stale && <OriginStale {...line.stale} />}
      </div>
      <div className="branch-actions">{w.state === "running" && <Act kind="ghost" icon={RefreshCw} aria-label="Refresh repository" data-tip="Refresh changes, origin and pull request" run={async () => {
        if ((await attempt(() => rpc("repo.refresh", { id: w.id }))).ok) reload();
      }} />}{actions}</div>
    </div>
  );
}

function OriginStale({ at, reason, text }: { at: number; reason: string; text: string }) {
  useClock();
  const age = ago(at);
  return <small data-tip={reason}>{text} · Last checked <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>{age === "now" ? "just now" : `${age} ago`}</time></small>;
}
