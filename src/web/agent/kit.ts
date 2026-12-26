/** What the tabs of one agent share. Its page reads it once, so that going from one tab to another reads nothing again. */

import type { Blocked, Commit, Workspace } from "../../shared/types.ts";
import { type Diff, useDiff, useViewed } from "../changes.tsx";
import { branchStatus } from "../repo.ts";
import { useCommits } from "../repo-view.tsx";

export interface Repo {
  diff?: Diff;
  /** Why the changes can't be read. */
  error?: string;
  commits?: Commit[];
  /** How many commits the origin doesn't have, where that is known. */
  unpublished?: number;
  viewed: ReturnType<typeof useViewed>;
  reload(): void;
}

/** What every tab gets. `rest` is what its address has after the tab, and `visit` goes up each time somebody is sent there. */
export interface TabProps { w: Workspace; rest: string[]; visit: number; repo: Repo; blocked: { list: Blocked[]; look(): void } }

export function useRepo(w: Workspace): Repo {
  const { diff, error, reload: reloadDiff } = useDiff(w);
  const { commits, reload: reloadCommits } = useCommits(w);
  const viewed = useViewed(w.id);
  return { diff, error, commits, unpublished: branchStatus(w, commits).unpublished, viewed, reload: () => { reloadDiff(); reloadCommits(); } };
}
