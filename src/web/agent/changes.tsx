/** What the agent did to the code, and getting that out: the files, their diff, commits, checkpoints and publishing. */

import { Check, GitPullRequest } from "lucide-react";
import { useMemo, useState } from "react";
import { ChangesTab, Counts, FileName } from "../changes.tsx";
import { Checkpoints } from "../checkpoints.tsx";
import { openTab } from "../nav.ts";
import { order } from "../orders.ts";
import { branchStatus } from "../repo.ts";
import { BranchLine } from "../repo-view.tsx";
import { placeIn } from "../route.ts";
import { ago, attempt, rpc, useApp, useNarrow } from "../store.ts";
import { Act, Button, Hint, Section, Spinner, Tabs } from "../ui.tsx";
import type { TabProps } from "./kit.ts";
import "./changes.css";

/** On a phone there is room for one of the two: the files with everything about the branch, or their diff. */
export function AgentChanges({ w, rest, visit, repo }: TabProps) {
  const narrow = useNarrow();
  const [side, setSide] = useState(false);
  const path = placeIn(rest)?.path;
  // Somebody can be sent to the same file again. Until it was read there is nothing to go to.
  const read = !!repo.diff;
  const reveal = useMemo(() => (path && read ? { path, n: visit } : undefined), [path, visit, read]);
  // Picked in the list, it shows in the diff.
  const [seenVisit, setSeenVisit] = useState(visit);
  if (seenVisit !== visit) { setSeenVisit(visit); if (path) setSide(false); }
  const diff = <ChangesTab w={w} diff={repo.diff} error={repo.error} reload={repo.reload} reveal={reveal} viewed={repo.viewed} openFile={(file) => openTab(w.id, { tab: "file", path: file })} showBranch={false} />;
  if (!narrow) return <div className="agent-changes"><Side w={w} repo={repo} />{diff}</div>;
  return (
    <div className="agent-changes">
      <Tabs label="Of the changes" value={side ? "side" : "diff"} onChange={(v) => setSide(v === "side")} items={[{ value: "diff", label: "Diff" }, { value: "side", label: "Files, commits, checkpoints" }]} />
      {side ? <Side w={w} repo={repo} /> : diff}
    </div>
  );
}

const LETTER = { added: "A", modified: "M", deleted: "D", renamed: "R" } as const;

function Side({ w, repo: { diff, commits, viewed, reload } }: Pick<TabProps, "w" | "repo">) {
  const notes = useApp().notes.filter((n) => n.workspaceId === w.id && !n.sentAt);
  const [text, setText] = useState("");
  const line = branchStatus(w, commits);
  const seen = diff?.files.filter(viewed.has).length ?? 0;
  return (
    <div className="panel-body">
      <BranchLine w={w} commits={commits} reload={reload} />
      {!!w.changes?.ahead && <div className="pad-x"><Button icon={GitPullRequest} onClick={() => order(w.id, { do: "publish" })}>{w.pr?.state === "OPEN" ? "Push" : "Publish"}</Button></div>}
      {w.changes?.dirty && (
        <div className="commit">
          <textarea rows={text.includes("\n") ? 4 : 1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Commit message" aria-label="Commit message" />
          <Act icon={Check} disabled={!text.trim()} run={async () => { if ((await attempt(() => rpc("repo.commit", { id: w.id, message: text }), "Committed")).ok) setText(""); }}>Commit all</Act>
        </div>
      )}
      <Section title={diff?.files.length ? "Changed files" : "Changes"} side={!!diff?.files.length && <span className="muted">{seen > 0 ? `${seen} of ${diff.files.length} viewed` : diff.files.length}</span>}>
        {!diff && <div className="pad"><Spinner /></div>}
        {diff?.files.length === 0 && <Hint>Nothing has changed since the branch started. What the agent edits shows up here while it works.</Hint>}
        <ul className="rows">
          {diff?.files.map((f) => (
            <li key={f.path}><button type="button" className={`file-row ${viewed.has(f) ? "seen" : ""}`} onClick={() => openTab(w.id, { tab: "changes", path: f.path })}>
              <FileName path={f.path} old={f.oldPath} />
              {notes.some((n) => n.path === f.path) && <i className="noted" data-tip="Has notes that aren't sent" />}
              <Counts add={f.additions} del={f.deletions} />
              <b className={`letter ${f.status}`} title={f.status}>{LETTER[f.status]}</b>
            </button></li>
          ))}
        </ul>
      </Section>
      <Section title="Commits" side={!!commits?.length && <span className="muted">{commits.length}</span>}>
        {commits && !commits.length && <Hint>None on this branch yet.</Hint>}
        <ul className="rows">{commits?.map((c, i) => (
          <li key={c.id}>
            {line.publishedIndex === i && <div className="published-divider">Published</div>}
            <div className="commit-row"><span title={c.subject}>{c.subject}</span><code>{c.id.slice(0, 7)}</code><time>{ago(c.at)}</time></div>
          </li>
        ))}</ul>
      </Section>
      <Section title="Checkpoints"><Checkpoints w={w} openFile={(path) => openTab(w.id, { tab: "file", path })} /></Section>
    </div>
  );
}
