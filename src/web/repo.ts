/** The window's view of a workspace's repository. */

import type { Commit, Workspace } from "../shared/types.ts";
import { plural } from "./format.ts";

export const revOf = (w: Pick<Workspace, "changes">) => w.changes?.rev ?? JSON.stringify(w.changes);
export const branchOf = (w: Pick<Workspace, "changes" | "branch">) => w.changes?.branch ?? w.branch;

export function branchStatus(w: Pick<Workspace, "branch" | "changes" | "origin" | "role">, commits?: readonly Pick<Commit, "id">[]) {
  const { changes, origin } = w;
  const branch = branchOf(w);
  const head = changes?.head;
  const ahead = changes?.ahead;
  const published = origin?.published;
  const index = published ? commits?.findIndex((c) => c.id === published.head) ?? -1 : -1;
  const publishedIndex = index >= 0 ? index : undefined;
  const atPublished = !!published && head === published.head;
  let unpublished: number | undefined;
  let publication: string | undefined;
  if (origin && !published) {
    unpublished = ahead;
    publication = "Not published";
  } else if (published) {
    if (atPublished || ahead === 0) unpublished = 0;
    else if (publishedIndex !== undefined) unpublished = publishedIndex;
    else if (published.head === changes?.base) unpublished = ahead;

    if (unpublished) publication = `${plural(unpublished, "commit")} not published yet`;
    else if (published.merged && unpublished === 0) publication = "Merged";
    else if (atPublished) publication = `Published as ${published.branch}`;
    else publication = `Last published as ${published.branch}`;
  }

  const behind = origin && origin.behind > 0 ? `Behind by ${origin.behind}` : undefined;
  return {
    branch: branch || (head ? `detached at ${head.slice(0, 7)}` : "detached"),
    ahead: ahead === undefined ? undefined : plural(ahead, "commit"),
    behind,
    behindTip: behind ? `${w.role ? "The orchestrator" : "The agent"} brings in those commits with mindhead sync or a merge.` : undefined,
    publication,
    unpublished,
    publishedIndex,
    stale: origin?.stale ? { at: origin.at, reason: origin.stale, text: "Origin couldn't be reached" } : undefined,
  };
}
