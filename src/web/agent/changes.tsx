/** What the agent changed, and the branch it can publish from here. */

import { Check, ChevronDown, GitPullRequest } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChangesTab, Counts, FileName } from "../changes.tsx";
import { Checkpoints } from "../checkpoints.tsx";
import { PublishDialog } from "../dialogs.tsx";
import { clearDraft, useDraft } from "../drafts.ts";
import { inboxOf } from "../inbox.ts";
import { openTab } from "../nav.ts";
import { EntryView } from "../needs.tsx";
import { useOrders } from "../orders.ts";
import { branchStatus } from "../repo.ts";
import { BranchLine } from "../repo-view.tsx";
import { placeIn } from "../route.ts";
import { ago, attempt, plural, rpc, useApp, useNarrow, useSeen } from "../store.ts";
import { Act, Button, Hint, Section, Spinner } from "../ui.tsx";
import type { TabProps } from "./kit.ts";
import "./changes.css";

export function AgentChanges({ w, rest, visit, repo }: TabProps) {
  const app = useApp();
  const seen = useSeen();
  const narrow = useNarrow();
  const root = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const compact = narrow || small;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSmall(entry.contentRect.width < 580);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const path = placeIn(rest)?.path;
  const found = repo.diff?.files.some((f) => f.path === path);
  // Wait for the named file to arrive, then reveal it on every visit to its address.
  const reveal = useMemo(() => path && found ? { path, n: visit } : undefined, [path, found, visit]);
  const requests = useMemo(() => inboxOf(app, seen).needs.filter((entry) =>
    entry.kind === "need" && entry.need.kind === "publish" && entry.need.item.workspaceId === w.id
  ), [app, seen, w.id]);
  const openFile = (file: string) => openTab(w.id, { tab: "file", path: file });
  const open = w.pr?.state === "OPEN";
  const line = branchStatus(w, repo.commits);
  // An already-pushed branch can still be used to open a pull request.
  const canOpen = !open && !w.origin?.published?.merged && app.forges[w.projectId]?.api;
  const canPublish = w.state === "running" && !!w.changes?.ahead && (line.unpublished !== 0 || canOpen);

  // Only once the commits are read is it known whether there is something to publish. A request that waits is on the page already.
  useOrders(w.id, (o) => {
    if (o.do !== "publish" || !(canPublish || requests.length)) return false;
    if (!requests.length) setPublishing(true);
    return true;
  });

  return (
    <div className="agent-changes" ref={root}>
      <BranchLine w={w} commits={repo.commits} reload={repo.reload} actions={canPublish && !requests.length &&
        <Button kind="primary" icon={GitPullRequest} onClick={() => setPublishing(true)}>{open ? "Push" : "Publish"}</Button>
      } />
      {!!requests.length && <div className="changes-requests" data-part="answer">{requests.map((entry) => <EntryView key={entry.key} entry={entry} whose={false} />)}</div>}
      <ChangesTab w={w} diff={repo.diff} error={repo.error} reload={repo.reload} reveal={reveal} viewed={repo.viewed} openFile={openFile} showBranch={false}
        compact={compact}
        index={(controls) => <FileIndex w={w} repo={repo} compact={compact} path={path} visit={visit} controls={controls} />}
        history={<History w={w} repo={repo} compact={compact} />}
      />
      {publishing && <PublishDialog w={w} commits={repo.commits} onClose={() => setPublishing(false)} onPublished={repo.reload} />}
    </div>
  );
}

function FileIndex({ w, repo: { diff, error, viewed, reload }, compact, path, visit, controls }: Pick<TabProps, "w" | "repo" | "visit"> & { compact: boolean; path?: string; controls?: ReactNode }) {
  const notes = useApp().notes;
  const pending = new Set(notes.filter((n) => n.workspaceId === w.id && !n.sentAt).map((n) => n.path));
  const files = diff?.files ?? [];
  const seen = files.filter(viewed.has).length;
  const [picker, setPicker] = useState<number>();
  const button = useRef<HTMLButtonElement>(null);
  const open = picker === visit;
  return (
    <section className="changes-index" aria-label="Changed files" onKeyDown={(e) => {
      if (e.key === "Escape" && compact && open) { e.stopPropagation(); setPicker(undefined); button.current?.focus(); }
    }}>
      {compact
        ? <header className="changes-index-bar">
            <button type="button" ref={button} className="btn plain changes-picker" aria-expanded={open} onClick={() => setPicker(open ? undefined : visit)}>
              <ChevronDown aria-hidden="true" />{plural(files.length, "file")}, {seen} viewed
            </button>
            {controls}
          </header>
        : <header><h2>Files</h2></header>}
      <div hidden={compact && !open}>
        {!diff && !error && <div className="pad"><Spinner>Reading the files</Spinner></div>}
        {diff && !files.length && <Hint>Files show up here as the agent edits them.</Hint>}
        <ul className="rows">
          {files.map((file) => (
            <li key={file.path}>
              <button type="button" className="changes-file" aria-current={path === file.path ? "location" : undefined} onClick={() => {
                setPicker(undefined);
                if (compact) button.current?.focus();
                openTab(w.id, { tab: "changes", path: file.path });
              }}>
                <span className="changes-file-mark" aria-hidden="true">{viewed.has(file) && <Check />}</span>
                <span className="changes-file-state">{viewed.has(file) ? "Viewed " : ""}</span>
                <FileName path={file.path} old={file.oldPath} />
                {pending.has(file.path) && <span className="changes-noted" aria-label="Unsent notes" data-tip="Unsent notes" />}
                <Counts add={file.additions} del={file.deletions} />
              </button>
            </li>
          ))}
        </ul>
        {w.changes?.dirty && <CommitBox id={w.id} reload={reload} />}
      </div>
    </section>
  );
}

function CommitBox({ id, reload }: { id: string; reload(): void }) {
  const draft = `commit ${id}`;
  const [text, setText] = useDraft(draft);
  const commit = async () => {
    if (!(await attempt(() => rpc("repo.commit", { id, message: text.trim() }), "Committed")).ok) return;
    clearDraft(draft, text);
    reload();
  };
  return (
    <div className="changes-commit">
      <textarea rows={text.includes("\n") ? 4 : 1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Commit message" aria-label="Commit message" />
      <Act icon={Check} disabled={!text.trim()} run={commit}>Commit all</Act>
    </div>
  );
}

function History({ w, repo: { commits }, compact }: Pick<TabProps, "w" | "repo"> & { compact: boolean }) {
  const { publishedIndex } = branchStatus(w, commits);
  return (
    <div className="changes-history">
      <Section folded={compact} title={commits?.length ? `Commits ${commits.length}` : "Commits"}>
        {commits ? !commits.length && <Hint>None on this branch yet.</Hint> : <Hint>Waiting for the commit log.</Hint>}
        <ul className="rows">{commits?.map((c, i) => (
          <li key={c.id}>
            {publishedIndex === i && <div className="changes-published">Published</div>}
            <div className="changes-commit-row"><span title={c.subject}>{c.subject}</span><code>{c.id.slice(0, 7)}</code><time>{ago(c.at)}</time></div>
          </li>
        ))}</ul>
      </Section>
      <Checkpoints w={w} folded={compact} openFile={(path) => openTab(w.id, { tab: "file", path })} />
    </div>
  );
}
