/** Compare up to four attempts without changing any of their branches. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { canArchive } from "../../shared/organizing.ts";
import { askedOf } from "../../shared/snippets.ts";
import { span, turnState } from "../../shared/timers.ts";
import type { Task, Workspace } from "../../shared/types.ts";
import { Counts } from "../changes.tsx";
import { parseDiff } from "../diff.ts";
import { shownPath } from "../nav.ts";
import { turnsCut } from "../dialogs.tsx";
import { order } from "../orders.ts";
import { archive, archivedNotice, archiveQuietly, unarchiveAll } from "../organize.tsx";
import { revOf } from "../repo.ts";
import { useRepoRead } from "../repo-view.tsx";
import { pathOf, type Route, workspacePath } from "../route.ts";
import { testLook } from "../status.ts";
import { bytes, go, plural, replace, rpc, useApp, useClock, useNarrow, useRoute } from "../store.ts";
import { Act, Banner, Button, Choice, Confirm, Dialog, Empty, Hint, Loading, Notice, PullIcon, StatusBadge, Tabs } from "../ui.tsx";
import { newAgent, openTab, openWorkspace, usePolled, useProject, useStatus } from "./kit.ts";
import { ActivityNote } from "./chat/coverage.tsx";
import { against, lines, match, patches, renamed, suggestions, union, type Edit, type Patch } from "./compare/data.ts";
import "./compare.css";

const readLog = (id: string) => rpc("repo.log", { id });
async function readFiles(id: string) {
  const { text, truncated } = await rpc("repo.diff", { id });
  return { files: patches(text, truncated), truncated };
}

function useColumn(w?: Workspace) {
  const diff = useRepoRead(w, readFiles);
  const log = useRepoRead(w, readLog);
  if (!w) return;
  const running = w.state === "running";
  const data = running && !diff.error && diff.result?.mark === revOf(w) ? diff.result?.data : undefined;
  const commits = running && !log.error && log.result?.mark === revOf(w) ? log.result?.data : undefined;
  return { w, running, data, commits, diff, log };
}
type Column = NonNullable<ReturnType<typeof useColumn>>;

function Resources({ w }: { w: Workspace }) {
  const usage = usePolled(w.id, () => rpc("workspace.usage", { id: w.id }), 15000);
  if (usage.error) return <Notice tone="failed">Couldn't read usage. <Button onClick={usage.reload}>Try again</Button></Notice>;
  if (!usage.data) return <Loading>Reading usage</Loading>;
  if (!usage.data.length) return "—";
  return <>{Math.round(usage.data.reduce((n, u) => n + u.cpu, 0))}% CPU · {bytes(usage.data.reduce((n, u) => n + u.memoryBytes, 0))}</>;
}

// A long run can span many pages of tool output. Bound the reads, and
// make it clear when the controller has only part of the conversation.
async function countTurns(id: string) {
  let before: string | undefined;
  const starts = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const page = await rpc("activity.list", { id, limit: 100, before });
    for (const event of page.events) if (event.kind === "turn-start") starts.add(event.id);
    if (!page.more || page.coverage === "messages") return { count: starts.size, partial: page.more || page.coverage === "messages", why: page.why };
    const next = page.events[0]?.id;
    if (!next || next === before) break;
    before = next;
  }
  return { count: starts.size, partial: true };
}

function Turns({ w }: { w: Workspace }) {
  const { data, error, reload } = usePolled(w.id + w.agent.since, () => countTurns(w.id), 120000);
  useEffect(() => {
    if (data?.why !== "nothing-yet") return;
    const timer = setTimeout(reload, 3000);
    return () => clearTimeout(timer);
  }, [data, reload]);
  const turn = turnState(w.agent, Date.now());
  return <>
    {turn && <div>{turn.running ? "Current" : "Last"} turn · {span(turn.ms)}</div>}
    {error ? <Notice tone="failed">Couldn't count turns. <Button onClick={reload}>Try again</Button></Notice>
      : !data ? <Loading>Reading turns</Loading>
      : data.count ? <>{data.partial && "At least "}{plural(data.count, "turn")}</> : "Turn count unknown"}
    {!error && data?.why && <ActivityNote w={w} why={data.why} retry={reload} />}
  </>;
}

/** Keeps the first of these and archives the others. */
type Keep = (kept: Workspace, others: Workspace[]) => Promise<void>;

function Actions({ column: { w, running }, others, keep }: { column: Column; others: Workspace[]; keep: Keep }) {
  const [dialog, set] = useState<"keep" | "archive">();
  const close = () => set(undefined);
  const targets = dialog === "keep" ? others : [w];
  const cut = turnsCut(targets, dialog === "keep");
  return <div className="compare-options">
    <Button onClick={() => openWorkspace(w.id)}>Open</Button>
    {running && <Button onClick={() => openTab(w.id, { tab: "changes" })}>Changes</Button>}
    <Button disabled={!canArchive(w)} onClick={() => set("archive")}>Archive</Button>
    <Button disabled={!others.every(canArchive)} onClick={() => set("keep")}>Keep this one</Button>
    {(dialog === "keep" || dialog === "archive") && <Confirm title={dialog === "keep" ? "Keep " + w.name + "?" : "Archive " + w.name + "?"}
      action={"Archive " + plural(targets.length, "agent")} onClose={close} run={async () => {
        await (dialog === "keep" ? keep(w, others) : archive(w));
        return true;
      }}>
      {cut && <p>{cut}</p>}
      <p>This stops and archives {targets.map(t => t.name).join(", ")}. You can bring them back later. No changes are merged.</p>
    </Confirm>}
  </div>;
}

function Summary({ columns, agents, keep }: { agents: Workspace[]; columns: Column[]; keep: Keep }) {
  const app = useApp();
  const status = useStatus();
  useClock();
  function row(label: string, cell: (w: Workspace, c: Column) => ReactNode) {
    return <tr><th scope="row">{label}</th>{columns.map(c => <td key={c.w.id}>{cell(c.w, c)}</td>)}</tr>;
  }
  return <table aria-label="Agent summary">
    <thead><tr><th>Agent</th>{columns.map(({ w }) => <th key={w.id} scope="col">{w.name}</th>)}</tr></thead>
    <tbody>
      {row("Status", w => <><StatusBadge look={status(w).look} /> {w.pr && <PullIcon pr={w.pr} />}</>)}
      {row("Changes", (w, c) => <>
        {w.changes && <a href={`#${shownPath(w.id, { tab: "changes" })}`}>{plural(w.changes.files, "file")} <Counts add={w.changes.additions} del={w.changes.deletions} /></a>}
        {!c.running ? <Hint>Open the agent to check its workspace. Live changes are unavailable.</Hint>
          : c.diff.error ? <Notice tone="failed">{c.diff.error.slice(0, 200)} <Button onClick={c.diff.reload}>Try again</Button></Notice>
          : !c.data ? <Loading>Reading changes</Loading> : c.data.truncated && <Notice>Only part of the changes arrived. Review this agent separately.</Notice>}
      </>)}
      {columns.some(c => c.w.tests) && row("Tests", ({ id, tests: t }) => <a href={`#${shownPath(id, { tab: "tests" })}`}>{!t ? "None" : <>
        <StatusBadge look={testLook(t.state)} /> {t.countsKnown !== false && <div>{t.totals.passed} passed · {t.totals.failed} failed · {t.totals.skipped} skipped</div>}
      </>}</a>)}
      {row("Actions", (w, c) => <Actions column={c} others={agents.filter(x => x.id !== w.id)} keep={keep} />)}
      {row("Harness", w => <>{app.harnesses.find(h => h.id === w.harness)?.name ?? w.harness}<div className="muted">{(w.model || w.agent.cache?.model || "Default model").slice(0, 160)}</div></>)}
      {row("Host", w => app.hosts.find(h => h.id === w.hostId)?.name ?? w.hostId)}
      {row("Usage", (w, c) => c.running ? <Resources w={w} /> : "—")}
      {row("Elapsed", w => {
        const end = ["idle", "exited"].includes(w.agent.state) ? w.agent.since : w.state === "running" ? Date.now() : undefined;
        return end && end >= w.createdAt ? span(end - w.createdAt) : "—";
      })}
      {row("Turns", w => <Turns w={w} />)}
      {row("Commits", (w, c) => <>
        {w.changes?.ahead ?? c.commits?.length ?? "—"}
        {c.running && (c.log.error ? <Notice tone="failed">Couldn't read commits. <Button onClick={c.log.reload}>Try again</Button></Notice>
          : !c.commits ? <Loading>Reading commits</Loading> : c.commits.slice(0, 3).map(m => <div key={m.id} className="muted">{m.subject.slice(0, 160)}</div>))}
      </>)}
      {row("Base", w => <><code title={w.base}>{w.base?.slice(0, 10) || "Unknown"}</code>
        {w.changes?.base && w.changes.base !== w.base && <div>Diff from <code>{w.changes.base.slice(0, 10)}</code></div>}</>)}
      {row("Last message", w => w.agent.message ? <div className="compare-words">{w.agent.message.slice(0, 4000)}{w.agent.message.length > 4000 && "…"}</div> : "—")}
    </tbody>
  </table>;
}

function Code({ edits }: { edits: Edit[] }) {
  return <pre>{edits.slice(0, 1500).map(({ sign, text }, i) =>
    <span key={i} data-sign={sign}>{sign === "@" ? "" : sign}{text.slice(0, 2000)}{text.length > 2000 && "…"}{"\n"}</span>)}
    {edits.length > 1500 && "Only the first 1500 lines are shown."}</pre>;
}

/** Both versions as they are now, read whole. They are read again when one of the two changes something. */
function Versions({ a, b, path }: { a: Column; b: Column; path: string }) {
  const { data, error, reload } = usePolled([a.w.id, b.w.id, path, revOf(a.w), revOf(b.w)].join("\n"), () => rpc("repo.against", { id: a.w.id, other: b.w.id, path }), 10 * 60_000);
  const file = useMemo(() => data?.text ? parseDiff(data.text)[0] : undefined, [data]);
  if (error) return <Notice tone="failed">Couldn't read the two versions: {error.slice(0, 200)} <Button onClick={reload}>Try again</Button></Notice>;
  if (!data) return <Loading>Reading both versions</Loading>;
  if (data.tooLarge) {
    const find = (c: Column) => c.data?.files.find(f => f.path === path);
    const edits = against(find(a), find(b));
    return <><Notice>This file is too large to be read whole, so it can only be compared where both changed the same lines.</Notice>
      {typeof edits === "string" ? <Notice>{edits}</Notice> : <Lines edits={edits} />}</>;
  }
  if (file?.binary) return <Notice>One of the two versions is a binary file, which has no lines to compare.</Notice>;
  return <>{data.truncated && <Notice>Only part of the comparison arrived.</Notice>}<Lines edits={file ? lines(file) : []} /></>;
}

const Lines = ({ edits }: { edits: Edit[] }) => edits.length ? <Code edits={edits} /> : <Hint>Both versions have the same text.</Hint>;

function Direct({ a, b, path }: { a: Column; b: Column; path: string }) {
  const found = useMemo(() => {
    if (!a.data || !b.data) return;
    const sameBase = !!a.w.base && a.w.base === b.w.base && !!a.w.changes?.base && a.w.changes.base === b.w.changes?.base;
    return match(path, { name: a.w.name, ...a.data }, { name: b.w.name, ...b.data }, sameBase);
  }, [a, b, path]);
  const away = [a, b].find(c => !c.running);
  if (away) return <Notice>{away.w.name} isn't running, so its files can't be read. Start it to compare them.</Notice>;
  const failed = [a, b].find(c => c.diff.error);
  if (failed) return <Notice tone="failed">Couldn't read the changes of {failed.w.name}. <Button onClick={failed.diff.reload}>Try again</Button></Notice>;
  if (!found) return <Loading>Reading changes</Loading>;
  return <>{found.words && <Hint>{found.words}</Hint>}{found.read ? <Versions a={a} b={b} path={path} /> : found.edits && <Lines edits={found.edits} />}</>;
}

function FileView({ columns, files, path, close, initial }: { initial: number; columns: Column[]; files: (Patch | undefined)[]; path: string; close(): void }) {
  const narrow = useNarrow();
  const [visible, setVisible] = useState(initial);
  const [mode, setMode] = useState("side");
  const [a, setA] = useState(initial);
  const [b, setB] = useState(initial === 0 ? 1 : 0);
  function pick(label: string, value: number, other: number, set: (i: number) => void) {
    return <span className="compare-pick">{label} <Choice label={label} value={String(value)} onChange={v => set(Number(v))}
      options={columns.map(({ w }, i) => ({ value: String(i), label: w.name, disabled: i === other }))} /></span>;
  }
  return <Dialog title={path.slice(0, 300)} size="wide" onClose={close}>
    <div className="compare-options">
      <Tabs label="Compare changes" value={mode} onChange={setMode} items={[{ value: "side", label: "Side by side" }, { value: "direct", label: "A against B" }]} />
      {mode === "side" && narrow && pick("Agent", visible, -1, setVisible)}
      {mode === "direct" && <>{pick("A −", a, b, setA)}{pick("B +", b, a, setB)}</>}
    </div>
    {mode === "side" ? <div className="compare-sides" tabIndex={0} aria-label="Changes side by side">
      {columns.map(({ w, data }, i) => {
        if (narrow && i !== visible) return null;
        const f = files[i];
        const to = data && renamed(data.files, path);
        return <section key={w.id}><h3>{w.name}</h3>
          {to ? <Hint>Renamed to {to.slice(0, 300)}</Hint> : !f ? <Hint>{!data || data.truncated ? "Changes unavailable" : "Unchanged"}</Hint>
            : f.binary ? <Hint>Binary file</Hint> : !f.hunks.length ? <Hint>{f.oldPath ? "Renamed from " + f.oldPath.slice(0, 300) : "No text changes"}</Hint>
            : <Code edits={lines(f)} />}</section>;
      })}
    </div> : <Direct a={columns[a]!} b={columns[b]!} path={path} />}
  </Dialog>;
}

/** What an agent was asked, three lines of it. */
function TaskText({ text }: { text: string }) {
  const words = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(true);
  // How many lines it takes depends on the width.
  useLayoutEffect(() => {
    const el = words.current;
    if (!el || open) return;
    const measure = () => setMore(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, open]);
  return <>
    <div ref={words} className={open ? "compare-words" : "compare-words compare-short"}>{text.slice(0, 50_000)}{text.length > 50_000 && "…"}</div>
    {(more || open) && <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all"}</button>}
  </>;
}

function Tasks({ agents }: { agents: Workspace[] }) {
  const [open, setOpen] = useState(false);
  const asked = [...Map.groupBy(agents, w => askedOf(w) ?? "")];
  return <section className="compare-task" aria-label="Task">
    {asked.length === 1 ? <><h2>Task</h2>{asked[0]![0] ? <TaskText text={asked[0]![0]} /> : <Hint>These agents were started without a task.</Hint>}</>
      : <><h2>Tasks</h2>
        <p>These agents were given different tasks. <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide the tasks" : "Show the tasks"}</button></p>
        {open && asked.map(([text, given]) => <div key={given[0]!.id}><h3>{named(given)}</h3>{text ? <TaskText text={text} /> : <Hint>Started without a task.</Hint>}</div>)}
      </>}
  </section>;
}

function Comparison({ agents, options, replace, keep }: { agents: Workspace[]; options: Workspace[]; replace(index: number, id: string): void; keep: Keep }) {
  // Fixed slots keep reads independent as the selection changes.
  const columns = [useColumn(agents[0]), useColumn(agents[1]), useColumn(agents[2]), useColumn(agents[3])].filter((c): c is Column => !!c);
  const narrow = useNarrow();
  const [visible, setVisible] = useState(0);
  const shown = narrow ? columns.slice(visible, visible + 2) : columns;
  const [path, setPath] = useState<string>();
  const rows = union(columns.map(c => c.data?.files));
  const file = rows.find(r => r.path === path);
  const different = new Set(agents.map(w => w.base)).size > 1 || new Set(agents.map(w => w.changes?.base).filter(Boolean)).size > 1;
  return <>
    <Tasks agents={agents} />
    {different && <Notice>These agents have different bases. Their changes can't be compared line by line.</Notice>}
    {narrow && <div className="compare-which">
      {shown.map(({ w }, i) => <Choice key={w.id} label={`Agent ${i + 1}`} value={w.id}
        options={options.map(agent => ({ value: agent.id, label: agent.name, disabled: agent.id !== w.id && agents.includes(agent) }))}
        onChange={id => replace(visible + i, id)} />)}
      {agents.length > 2 && <Choice label="Agents in view" value={String(visible)} onChange={v => setVisible(Number(v))}
        options={agents.slice(1).map((_, i) => ({ value: String(i), label: `${i + 1}–${i + 2} of ${agents.length}` }))} />}
    </div>}
    <div className="compare-sheet" role="region" aria-label="Comparison" tabIndex={0}>
      <Summary agents={agents} columns={shown} keep={keep} />
      <h2>Files</h2>
      {rows.length ? <table className="compare-files" aria-label="Changed files"><thead><tr><th>Path</th>{shown.map(({ w }) => <th key={w.id}>{w.name}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 500).map(r => <tr key={r.path}>
          <th scope="row"><Button kind="ghost" onClick={() => setPath(r.path)}>{r.path.slice(0, 500)}</Button></th>
          {r.files.map((f, i) => narrow && (i < visible || i > visible + 1) ? null : <td key={agents[i]!.id}>{f ? f.binary ? "Binary" : f.additions || f.deletions ? <Counts add={f.additions} del={f.deletions} /> : "Touched"
            : renamed(columns[i]!.data?.files ?? [], r.path) ? "Renamed" : !columns[i]!.data || columns[i]!.data?.truncated ? "Unknown" : "Unchanged"}</td>)}
        </tr>)}</tbody></table>
        : columns.some(c => c.running && !c.data && !c.diff.error) ? <Loading>Reading files</Loading>
        : <Hint>{columns.every(c => c.data) ? "Files show up here when an agent makes changes." : "No files to show. Check the agents above."}</Hint>}
      {rows.length > 500 && <Hint>Showing the first 500 files. Review each agent for the rest.</Hint>}
    </div>
    {file && <FileView initial={visible} columns={columns} {...file} close={() => setPath(undefined)} />}
  </>;
}

/** Picking an agent beyond the first four trades places with it. */
export function replaceAgent(ids: string[], index: number, id: string) {
  const at = ids.indexOf(id);
  const next = ids.with(index, id);
  if (at >= 0) next[at] = ids[index]!;
  return next;
}

/** "a, b and c" */
const named = (agents: Workspace[]) => agents.map(w => w.name).join(", ").replace(/, ([^,]*)$/, " and $1");

/** Once one agent of the group is left: what was done, how to take it back, and what comes next. */
function Kept({ w, archived }: { w: Workspace; archived: Workspace[] }) {
  return <div className="compare-kept">
    <Banner look={{ tone: "done", label: "Kept" }} actions={<Act run={() => unarchiveAll(archived)}>Undo</Act>}>
      <p>{`Kept ${w.name}. Archived ${named(archived)}.`}</p>
      <p className="muted">Nothing was merged. The work of archived agents is kept, and you can bring them back.</p>
    </Banner>
    <div className="compare-options">
      <a className="btn primary" href={`#${shownPath(w.id, { tab: "changes" })}`}>Open its changes</a>
      <Button onClick={() => order(w.id, { do: "publish" })}>Publish</Button>
      <a className="btn" href={`#${workspacePath(w.id)}`}>Open agent</a>
    </div>
  </div>;
}

/** `best`: the first agents at the same task. Those of an orchestrator each have their own, so they are compared only when somebody asks for it. */
export function groupsOf(agents: Workspace[], tasks: Task[]) {
  const groups = suggestions(agents, tasks);
  const prompts = new Map(agents.map(w => [w.id, askedOf(w)]));
  return { groups, best: groups.find(g => g.ids.every(id => prompts.get(id) && prompts.get(id) === prompts.get(g.ids[0]!))) };
}

/**
 * Where the tab goes when it is opened without agents. The group is settled
 * once and for all: when agents are archived or started later, the page must
 * not go over to others.
 */
export function openingAt(route: Route, projectId: string, best?: string[]): string | undefined {
  if (route.page !== "project" || route.id !== projectId || route.tab !== "compare" || route.rest.length) return;
  return best && pathOf({ ...route, rest: best });
}

export function Compare({ projectId }: { projectId: string }) {
  const { agents = [], tasks = [] } = useProject(projectId) ?? {};
  const route = useRoute();
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [group, setGroup] = useState<string[]>();
  const narrow = useNarrow();
  const { workspaces } = useApp();
  const here = route.page === "project" && route.id === projectId && route.tab === "compare";
  const linked = here ? route.rest : [];
  const { groups, best } = groupsOf(agents, tasks);
  const requested = [...new Set(linked)];
  // While the others are being archived, one after the other, the comparison stays as it is.
  const [keeping, setKeeping] = useState(false);
  const valid = requested.filter(id => (keeping ? workspaces.filter(w => w.projectId === projectId) : agents).some(w => w.id === id));
  const missing = requested.filter(id => !valid.includes(id));
  const all = linked.length ? valid : best?.ids ?? [];
  const ids = all.slice(0, 4);
  const address = (rest: string[]) => pathOf({ page: "project", id: projectId, tab: "compare", rest });
  const opening = openingAt(route, projectId, best?.ids);
  useEffect(() => { if (opening) replace(opening); }, [opening]);
  const archived = missing.flatMap(id => workspaces.find(w => w.projectId === projectId && w.id === id && w.archivedAt) ?? []);
  const kept = valid.length === 1 && archived.length ? agents.find(w => w.id === valid[0]) : undefined;
  const selected = ids.map(id => workspaces.find(w => w.id === id)!);
  async function keep(w: Workspace, others: Workspace[]) {
    // What was compared, and no more: an agent that was left out for want of room is no part of this.
    replace(address(selected.map(s => s.id)));
    setKeeping(true);
    try {
      const gone = await archiveQuietly(others);
      // With all of them gone, the page says so and has the Undo. Otherwise those that went still need theirs.
      if (gone.length < others.length) archivedNotice(gone);
    } finally { setKeeping(false); }
  }
  function choose(next: string[]) {
    setGroup(next.length > 4 ? next : undefined);
    setDraft(next.length > 4 ? [] : next);
    setChoosing(true);
  }
  function show(next: string[]) {
    go(address(next));
    setChoosing(false);
  }
  return <div className="compare">
    {missing.map(id => {
      const w = archived.find(w => w.id === id);
      if (w && kept) return null;
      return <Notice key={id}>{w ? w.name + " (" + id.slice(0, 100) + ") is archived." : id.slice(0, 100) + " is no longer in this project."}</Notice>;
    })}
    {kept && <Kept w={kept} archived={archived} />}
    {all.length > 4 && <Notice>{plural(all.length - 4, "agent")} left out. Use an agent picker to swap in another agent.</Notice>}
    {linked.length > 0 && !kept && selected.length < 2 && <Hint>{selected.length ? selected[0]!.name + " remains. Choose another agent." : "Choose two agents to compare."}</Hint>}
    {agents.length >= 2 && <>
      <div className="compare-options">{!narrow && !kept && selected.map((agent, i) =>
          <Choice key={agent.id} label={`Agent ${i + 1}`} value={agent.id}
            options={agents.map(w => ({ value: w.id, label: w.name, disabled: agent !== w && ids.includes(w.id) }))}
            onChange={id => show(replaceAgent(all, i, id))} />)}
        {(linked.length > 0 || best) && <Button onClick={() => choose(kept ? [] : ids)}>{kept ? "Compare others" : "Choose agents"}</Button>}
        {!!groups.length && (!linked.length || selected.length >= 2) && <Choice label="Suggestions" value={groups.findIndex(g => g.ids.join() === all.join()).toString()}
          options={groups.map((g, i) => ({ value: String(i), label: g.label.slice(0, 100) + ` (${g.ids.length})` })).concat({ value: "-1", label: linked.length || best ? "Other agents" : "Pick a group" })}
          onChange={value => {
            const group = groups[Number(value)];
            if (!group) choose(ids);
            else if (group.ids.length > 4) choose(group.ids);
            else show(group.ids);
          }} />}
      </div>
      {selected.length >= 2 && <Comparison key={ids.join()} agents={selected} options={agents} replace={(i, id) => show(replaceAgent(all, i, id))} keep={keep} />}
      {choosing && <Dialog title="Choose two to four agents" onClose={() => setChoosing(false)}
        footer={<Button kind="primary" disabled={draft.length < 2 || !draft.every(id => agents.some(w => w.id === id))} onClick={() => show(draft)}>Compare</Button>}>
        {agents.filter(w => !group || group.includes(w.id)).map(w => <label key={w.id} className="compare-options"><input type="checkbox" checked={draft.includes(w.id)}
          disabled={!draft.includes(w.id) && draft.length >= 4} onChange={e => setDraft(e.target.checked ? [...draft, w.id] : draft.filter(id => id !== w.id))} />
          {w.name} · {w.harness}</label>)}
      </Dialog>}
    </>}
    {!kept && (agents.length < 2 || !linked.length && !best) && <Empty title="Nothing to compare yet" action={<div className="compare-options">
      {agents.length >= 2 && <Button onClick={() => choose([])}>Choose agents</Button>}
      <Button kind="primary" onClick={() => newAgent(projectId, true)}>Several to compare</Button>
    </div>}>{agents.length < 2 ? "Start several agents at the same task to compare what they do." : "No two agents here have the same task. Give one to several, or choose any two to four agents."}</Empty>}
  </div>;
}
