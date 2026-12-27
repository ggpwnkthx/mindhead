/** A project's open issues: to find one, to read it, and to have it worked on. What they say is other people's words. */

import { Bot, ExternalLink, Play, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Issue, Workspace } from "../../shared/types.ts";
import { typeInto } from "../at-prompt.tsx";
import { findIssues, useIssues, type Workers, workersOf } from "../issues.ts";
import { openWorkspace } from "../nav.ts";
import { projectPath, workspacePath } from "../route.ts";
import { ago, attempt, go, plural, rpc, sentWords, toast, useApp, useAtLeast, useClock, useNarrow, useRoute } from "../store.ts";
import { type Column, Table } from "../ui/table.tsx";
import { Act, Badge, Button, Empty, IconButton, Loading, Notice, StatusDot } from "../ui.tsx";
import { useStatus, useTaskLook } from "../views/kit.ts";
import { safeHref } from "../views/chat/markdown.ts";
import { Markdown } from "../views/chat/text.tsx";
import "../views/chat.css";
import "./project-issues.css";

/** As many as the core takes as one goal. */
const AT_ONCE = 10;
/** Somebody else decides how long these are and how many there are. */
const LABELS = 2;
const cut = (text: string, max = 300) => (text.length > max ? `${text.slice(0, max)}…` : text);

const updated = (i: Issue) => (i.updatedAt ? Date.parse(i.updatedAt) : 0);
const when = (i: Issue) => i.updatedAt && <time dateTime={i.updatedAt} title={new Date(i.updatedAt).toLocaleString()}>{ago(updated(i))}</time>;

function Labels({ labels, all }: { labels: string[]; all?: boolean }) {
  const shown = all ? labels.slice(0, 40) : labels.slice(0, LABELS);
  if (!labels.length) return null;
  return <span className={`issue-labels ${all ? "all" : ""}`} title={all ? undefined : cut(labels.join(", "))}>
    {shown.map((l, i) => <Badge key={i}>{cut(l, 60)}</Badge>)}
    {labels.length > shown.length && <span className="muted">+{labels.length - shown.length}</span>}
  </span>;
}

/** Who is at it: agents that were started on it, and tasks of the orchestrator that name it. */
function Working({ who, lead, all }: { who: Workers; lead?: Workspace; all?: boolean }) {
  const status = useStatus();
  const taskLook = useTaskLook();
  const list = [
    ...who.agents.map((w) => ({ key: w.id, name: w.name, look: status(w).look, href: `#${workspacePath(w.id)}` })),
    ...who.tasks.map((t) => ({ key: t.id, name: `Task ${t.name}`, look: taskLook(t), href: lead ? `#${workspacePath(lead.id, "tasks")}` : `#${projectPath(t.projectId, "board")}` })),
  ];
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 1);
  return <span className={`issue-working ${all ? "all" : ""}`}>
    {shown.map((x) => <a key={x.key} href={x.href} title={`${x.name}: ${x.look.label}`}><StatusDot look={x.look} /><span>{x.name}</span></a>)}
    {list.length > shown.length && <span className="muted" title={list.slice(1).map((x) => x.name).join(", ")}>+{list.length - shown.length}</span>}
  </span>;
}

/** The two things to do with issues. Each says where the work went, and leaves the list where it is. */
function useActs(projectId: string, lead: Workspace | undefined) {
  const went = (text: string, w: Workspace) => toast(text, { action: { label: "Open it", run: () => openWorkspace(w.id) } });
  return {
    give: async (numbers: number[]) => {
      const what = numbers.length === 1 ? `#${numbers[0]}` : plural(numbers.length, "issue");
      const r = await typeInto(lead?.id ?? "", (force) => rpc("orchestrator.issues", { projectId, numbers, force }));
      if (r.ok) went(sentWords(lead ? `Gave ${what} to the orchestrator` : `Started an orchestrator on ${what}`)(r.value.how ?? "sent"), r.value);
      return r.ok;
    },
    start: async (number: number) => {
      const r = await attempt(() => rpc("workspace.fromIssue", { projectId, number }));
      if (r.ok) went(`Started an agent on #${number}`, r.value);
    },
    words: lead ? "Give to the orchestrator" : "Start an orchestrator on it",
  };
}

export function ProjectIssues({ projectId }: { projectId: string }) {
  const app = useApp();
  const route = useRoute();
  const narrow = useNarrow();
  const roomy = useAtLeast(1400);
  const wide = useAtLeast(1100);
  const { list, error, reading, reload } = useIssues(projectId);
  const [query, setQuery] = useState("");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [select, setSelect] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const lead = app.workspaces.find((w) => w.projectId === projectId && w.role && !w.archivedAt);
  const acts = useActs(projectId, lead);
  useClock();
  useEffect(() => {
    const find = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("input, textarea, dialog, [contenteditable], [role=menu]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, []);

  const chosen = route.page === "project" && route.rest[0] ? Number(route.rest[0]) : undefined;
  const close = () => {
    go(projectPath(projectId, "issues"));
    // Back to the row it was opened from, so that the keyboard goes on from there.
    setTimeout(() => document.querySelector<HTMLElement>(`.project-issues tr[data-key="${chosen}"] a.table-open`)?.focus());
  };

  if (!list) {
    if (error) return <CantRead error={error} reading={reading} reload={reload} />;
    return <Loading>Reading the issues</Loading>;
  }

  const found = findIssues(list, query);
  // Only what is in sight: nothing is given that Find hides.
  const picked = found.filter((i) => ticked.has(String(i.number))).map((i) => i.number);
  const selecting = !narrow || select || ticked.size > 0;
  const open = chosen !== undefined;
  const who = (i: Issue) => workersOf(app, projectId, i.number);
  const acting = (i: Issue) => <div className="issue-acts">
    {roomy && !open
      ? <Act icon={Bot} aria-label={`${acts.words}: #${i.number}`} run={() => acts.give([i.number])}>{acts.words}</Act>
      : <Act kind="ghost" icon={Bot} aria-label={`${acts.words}: #${i.number}`} data-tip={acts.words} run={() => acts.give([i.number])} />}
    {!narrow && <Act kind="ghost" icon={Play} aria-label={`Start an agent on #${i.number}`} data-tip="Start an agent" run={() => acts.start(i.number)} />}
  </div>;

  const columns: Column<Issue>[] = [
    { id: "issue", label: "Issue", phone: "title", sort: (a, b) => a.number - b.number, cell: (i) => <span className={i.number === chosen ? "issue-name issue-chosen" : "issue-name"} aria-current={i.number === chosen || undefined} title={cut(i.title)}><span className="muted">#{i.number}</span> {cut(i.title)}</span> },
    ...(narrow ? [{ id: "detail", label: "", phone: "note" as const, cell: (i: Issue) => <div className="issue-detail-line">
      <span>{[i.author, i.comments ? plural(i.comments, "comment") : "", i.updatedAt ? ago(updated(i)) : ""].filter(Boolean).join(" · ")}</span>
      <Labels labels={i.labels} />
      <Working who={who(i)} lead={lead} />
    </div> }] : [
      // Beside an open issue there is room for the names and no more, and in a narrow window not for everything.
      ...(open ? [] : [
        { id: "labels", label: "Labels", width: roomy ? "170px" : "130px", sort: (a: Issue, b: Issue) => a.labels.join().localeCompare(b.labels.join()), cell: (i: Issue) => <Labels labels={i.labels} /> },
        ...(wide ? [
          { id: "author", label: "Author", width: "100px", sort: (a: Issue, b: Issue) => (a.author ?? "").localeCompare(b.author ?? ""), cell: (i: Issue) => <span title={i.author}>{i.author}</span> },
          { id: "comments", label: "Comments", width: "90px", sort: (a: Issue, b: Issue) => (b.comments ?? 0) - (a.comments ?? 0), cell: (i: Issue) => i.comments },
        ] : []),
      ]),
      { id: "updated", label: "Updated", width: "76px", sort: (a: Issue, b: Issue) => updated(b) - updated(a), cell: when },
      { id: "working", label: "Working on it", width: open ? "115px" : "150px", sort: (a: Issue, b: Issue) => who(b).agents.length + who(b).tasks.length - who(a).agents.length - who(a).tasks.length, cell: (i: Issue) => <Working who={who(i)} lead={lead} /> },
    ]),
    { id: "acts", label: "", width: narrow ? undefined : roomy && !open ? (lead ? "236px" : "252px") : "80px", phone: "side", cell: acting },
  ];

  const tooMany = picked.length > AT_ONCE;
  const issue = open ? list.find((i) => i.number === chosen) : undefined;
  return (
    <div className={`project-issues ${open ? "open" : ""}`}>
      <div className="issues-list">
        <div className="issues-find">
          <input ref={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find" aria-label="Find an issue" />
          <IconButton icon={RotateCw} label={reading ? "Reading the issues" : "Reload"} disabled={reading} className={reading ? "reading" : ""} onClick={reload} />
          <span className="muted" role="status">{query ? `${found.length} of ${list.length}` : `${list.length} open`}</span>
          <span className="grow" />
          {narrow && list.length > 0 && <Button onClick={() => { setSelect(!selecting); setTicked(new Set()); }}>{selecting ? "Cancel" : "Select"}</Button>}
          {picked.length > 0 && (tooMany
            ? <span className="issues-many">{picked.length} ticked, at most {AT_ONCE} at once</span>
            : <Act kind="primary" icon={Bot} run={async () => { if (await acts.give(picked)) { setTicked(new Set()); setSelect(false); } }}>{lead ? `Give ${picked.length} to the orchestrator` : `Start an orchestrator on ${picked.length}`}</Act>)}
        </div>
        {error && <div className="issues-stale"><Notice tone="failed">Not read again: {error}</Notice></div>}
        <Table label="Open issues" rows={found} columns={columns} keyOf={(i) => String(i.number)} href={(i) => `#${projectPath(projectId, "issues")}/${i.number}`} stored="issues" picked={selecting ? ticked : undefined} onPick={setTicked}
          empty={list.length
            ? <Empty title="Nothing found" action={<Button onClick={() => setQuery("")}>Clear</Button>}>{`Find hides ${plural(list.length, "issue")}.`}</Empty>
            : <Empty title="No open issues">What is opened on the git host shows up here. Reload to look again.</Empty>} />
      </div>
      {open && (issue
        ? <Detail key={issue.number} issue={issue} host={app.forges[projectId]?.name} who={who(issue)} lead={lead} acts={acts} narrow={narrow} close={close} />
        : <aside className="issues-detail" aria-label="The issue">
          <Empty title={`#${route.page === "project" ? cut(route.rest[0]!, 20) : ""} isn't among the open issues`} action={<Button onClick={close}>Back to the list</Button>}>It may have been closed. Only the newest are read.</Empty>
        </aside>)}
    </div>
  );
}

function Detail({ issue: i, host, who, lead, acts, narrow, close }: { narrow: boolean; issue: Issue; host?: string; who: Workers; lead?: Workspace; acts: ReturnType<typeof useActs>; close(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Whoever chose it is taken to it: beside the list, or below it on a phone.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (narrow) heading.current?.closest("aside")?.scrollIntoView({ block: "start" });
  }, []);
  const url = safeHref(i.url);
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); close(); } };
  return (
    <aside className="issues-detail" aria-label={`Issue #${i.number}`} onKeyDown={onKeyDown}>
      <header>
        <h2 ref={heading} tabIndex={-1}><span className="muted">#{i.number}</span> {cut(i.title, 1000)}</h2>
        <IconButton icon={X} label="Close the issue" onClick={close} />
      </header>
      <div className="issue-facts">
        {i.author && <span>by {cut(i.author, 60)}</span>}
        {i.updatedAt && <span>updated {when(i)}</span>}
        {i.comments !== undefined && <span>{plural(i.comments, "comment")}</span>}
        {!!i.assignees?.length && <span>assigned to {cut(i.assignees.join(", "))}</span>}
        {url && <a href={url} title={url} target="_blank" rel="noopener noreferrer">Open on {host ?? "the git host"} <ExternalLink aria-hidden="true" /></a>}
      </div>
      <Labels labels={i.labels} all />
      <Working who={who} lead={lead} all />
      <div className="issue-do">
        <Act kind="primary" icon={Bot} run={() => acts.give([i.number])}>{acts.words}</Act>
        <Act icon={Play} run={() => acts.start(i.number)}>Start an agent</Act>
      </div>
      <div className="issue-body">{i.body.trim() ? <Markdown text={i.body} /> : <p className="muted">No description.</p>}</div>
    </aside>
  );
}

function CantRead({ error, reading, reload }: { error: string; reading: boolean; reload(): void }) {
  return (
    <div className="project-issues"><Empty title="The issues can't be read" action={<div className="issue-do">
      <a className="btn" href="#/settings/logins/git">Logins and keys</a>
      <Button icon={RotateCw} busy={reading} onClick={reload}>Try again</Button>
    </div>}>
      <p className="issue-error">{cut(error, 600)}</p>
      <p>If nobody is signed in to the git host, or the login has run out, sign in under Logins and keys.</p>
    </Empty></div>
  );
}
