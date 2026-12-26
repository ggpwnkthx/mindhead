import { GitBranch, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Commit, Workspace } from "../shared/types.ts";
import { branchStatus, revOf } from "./repo.ts";
import { ago, attempt, message, rpc, useClock } from "./store.ts";
import { Act } from "./ui.tsx";

/** Read again after a revision, a restart, or a return to the window. */
export function useRepoRead<T>(w: Workspace | undefined, read: (id: string) => Promise<T>) {
  const id = w?.id;
  const mark = w && revOf(w);
  const running = w?.state === "running";
  const { head, base } = w?.changes ?? {};
  const [result, setResult] = useState<{ id: string; mark?: string; head?: string; base?: string; data: T }>();
  const [error, setError] = useState<string>();
  const load = useRef<() => void>(undefined);
  const reload = useCallback(() => load.current?.(), []);
  useEffect(() => {
    if (!id || !running) return;
    let turn = 0;
    const look = () => {
      const mine = ++turn;
      read(id).then(
        (data) => { if (mine === turn) { setResult({ id, mark, head, base, data }); setError(undefined); } },
        (e) => { if (mine === turn) setError(message(e)); },
      );
    };
    load.current = look;
    look();
    const visible = () => { if (!document.hidden) look(); };
    document.addEventListener("visibilitychange", visible);
    return () => { ++turn; load.current = undefined; document.removeEventListener("visibilitychange", visible); };
  }, [id, mark, head, base, running, read]);
  return { result: result?.id === id ? result : undefined, error, reload };
}

const readCommits = (id: string) => rpc("repo.log", { id });

export function useCommits(w?: Workspace) {
  const { result, reload } = useRepoRead(w, readCommits);
  // An edit reloads the log too. Keep showing it while only the worktree is changing.
  const sameHistory = w?.changes?.head && w.changes.head === result?.head && w.changes.base === result.base;
  const commits = w && result && (sameHistory || result.mark === revOf(w)) ? result.data : undefined;
  return { commits, reload };
}

// The server's API types will include this when repo.refresh lands.
const refreshRepo = rpc as unknown as (method: "repo.refresh", params: { id: string }) => Promise<unknown>;

export function BranchLine({ w, commits, reload }: { w: Workspace; commits?: Commit[]; reload(): void }) {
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
      {w.state === "running" && <Act kind="ghost" icon={RefreshCw} aria-label="Refresh repository" data-tip="Refresh changes, origin and pull request" run={async () => {
        if ((await attempt(() => refreshRepo("repo.refresh", { id: w.id }))).ok) reload();
      }} />}
    </div>
  );
}

function OriginStale({ at, reason, text }: { at: number; reason: string; text: string }) {
  useClock();
  const age = ago(at);
  return <small data-tip={reason}>{text} · Last checked <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>{age === "now" ? "just now" : `${age} ago`}</time></small>;
}
