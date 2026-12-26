/** Compare up to four attempts without changing any of their branches. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { span, turnState } from "../../shared/timers.ts";
import type { Workspace } from "../../shared/types.ts";
import { Counts } from "../changes.tsx";
import { archive } from "../organize.tsx";
import { revOf } from "../repo.ts";
import { useRepoRead } from "../repo-view.tsx";
import { pathOf } from "../route.ts";
import { testLook } from "../status.ts";
import { bytes, go, plural, rpc, useApp, useClock, useNarrow, useRoute } from "../store.ts";
import { Button, Choice, Confirm, Dialog, Empty, Hint, Loading, Notice, PullIcon, StatusBadge, Tabs } from "../ui.tsx";
import { newAgent, openTab, openWorkspace, usePolled, useProject, useStatus } from "./kit.ts";
import { ActivityNote } from "./chat/coverage.tsx";
import { against, patches, suggestions, union, type Edit, type Patch } from "./compare/data.ts";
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

function canArchive(w: Workspace) {
  return w.state !== "creating" && w.state !== "removing";
}

function Actions({ column: { w, running }, others }: { column: Column; others: Workspace[] }) {
  const [dialog, set] = useState<"keep" | "archive">();
  const close = () => set(undefined);
  const targets = dialog === "keep" ? others : [w];
  return <div className="compare-options">
    <Button onClick={() => openWorkspace(w.id)}>Open</Button>
    {running && <Button onClick={() => openTab(w.id, { tab: "changes" })}>Changes</Button>}
    <Button disabled={!canArchive(w)} onClick={() => set("archive")}>Archive</Button>
    <Button disabled={!others.every(canArchive)} onClick={() => set("keep")}>Keep this one</Button>
    {(dialog === "keep" || dialog === "archive") && <Confirm title={dialog === "keep" ? "Keep " + w.name + "?" : "Archive " + w.name + "?"}
      action={"Archive " + plural(targets.length, "agent")} onClose={close} run={async () => {
        await Promise.all(targets.map(archive));
        return true;
      }}>
      <p>This stops and archives {targets.map(t => t.name).join(", ")}. You can bring them back later. No changes are merged.</p>
    </Confirm>}
  </div>;
}

function Summary({ columns, agents }: { agents: Workspace[]; columns: Column[] }) {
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
        {w.changes && <>{plural(w.changes.files, "file")} <Counts add={w.changes.additions} del={w.changes.deletions} /></>}
        {!c.running ? <Hint>Open the agent to check its workspace. Live changes are unavailable.</Hint>
          : c.diff.error ? <Notice tone="failed">{c.diff.error.slice(0, 200)} <Button onClick={c.diff.reload}>Try again</Button></Notice>
          : !c.data ? <Loading>Reading changes</Loading> : c.data.truncated && <Notice>Only part of the changes arrived. Review this agent separately.</Notice>}
      </>)}
      {columns.some(c => c.w.tests) && row("Tests", ({ tests: t }) => !t ? "None" : <>
        <StatusBadge look={testLook(t.state)} /> {t.countsKnown !== false && <div>{t.totals.passed} passed · {t.totals.failed} failed · {t.totals.skipped} skipped</div>}
      </>)}
      {row("Actions", (w, c) => <Actions column={c} others={agents.filter(x => x.id !== w.id)} />)}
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

function lines(file: Patch): Edit[] {
  return file.hunks.flatMap(h => [
    { sign: "@" as const, text: "@@ -" + (h.lines.find(l => l.old)?.old ?? 0) + " +" + (h.lines.find(l => l.new)?.new ?? 0) + " @@ " + h.header },
    ...h.lines.map((l): Edit => ({ sign: l.kind === "add" ? "+" : l.kind === "del" ? "-" : " ", text: l.text })),
  ]);
}

function Code({ edits }: { edits: Edit[] }) {
  return <pre>{edits.slice(0, 1500).map(({ sign, text }, i) =>
    <span key={i} data-sign={sign}>{sign === "@" ? "" : sign}{text.slice(0, 2000)}{text.length > 2000 && "…"}{"\n"}</span>)}
    {edits.length > 1500 && "More lines in Review"}</pre>;
}

function FileView({ columns, files, path, close, initial }: { initial: number; columns: Column[]; files: (Patch | undefined)[]; path: string; close(): void }) {
  const narrow = useNarrow();
  const [visible, setVisible] = useState(initial);
  const [mode, setMode] = useState("side");
  const [a, setA] = useState(initial);
  const [b, setB] = useState(initial === 0 ? 1 : 0);
  const first = columns[a]!.w, second = columns[b]!.w;
  const direct = useMemo(() => mode === "direct" && against(files[a], files[b],
    !!first.base && first.base === second.base && !!first.changes?.base && first.changes.base === second.changes?.base),
    [mode, files, a, b, first, second]);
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
    {direct === false ? <div className="compare-sides" tabIndex={0} aria-label="Changes side by side">
      {columns.map(({ w, data }, i) => {
        if (narrow && i !== visible) return null;
        const f = files[i];
        return <section key={w.id}><h3>{w.name}</h3>
          {!f ? <Hint>{!data || data.truncated ? "Changes unavailable" : "Unchanged"}</Hint>
            : f.binary ? <Hint>Binary file</Hint> : !f.hunks.length ? <Hint>{f.oldPath ? "Renamed from " + f.oldPath.slice(0, 300) : "No text changes"}</Hint>
            : <Code edits={lines(f)} />}</section>;
      })}
    </div> : typeof direct === "string" ? <Notice>{direct}</Notice> : direct.length ? <Code edits={direct} /> : <Hint>Both results have the same text.</Hint>}
  </Dialog>;
}

function Comparison({ agents, options, replace }: { agents: Workspace[]; options: Workspace[]; replace(index: number, id: string): void }) {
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
    {different && <Notice>These agents have different bases. Their changes can't be compared line by line.</Notice>}
    {narrow && <div className="compare-which">
      {shown.map(({ w }, i) => <Choice key={w.id} label={`Agent ${i + 1}`} value={w.id}
        options={options.map(agent => ({ value: agent.id, label: agent.name, disabled: agent.id !== w.id && agents.includes(agent) }))}
        onChange={id => replace(visible + i, id)} />)}
      {agents.length > 2 && <Choice label="Agents in view" value={String(visible)} onChange={v => setVisible(Number(v))}
        options={agents.slice(1).map((_, i) => ({ value: String(i), label: `${i + 1}–${i + 2} of ${agents.length}` }))} />}
    </div>}
    <div className="compare-sheet" role="region" aria-label="Comparison" tabIndex={0}>
      <Summary agents={agents} columns={shown} />
      <h2>Files</h2>
      {rows.length ? <table className="compare-files" aria-label="Changed files"><thead><tr><th>Path</th>{shown.map(({ w }) => <th key={w.id}>{w.name}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 500).map(r => <tr key={r.path}>
          <th scope="row"><Button kind="ghost" onClick={() => setPath(r.path)}>{r.path.slice(0, 500)}</Button></th>
          {r.files.map((f, i) => narrow && (i < visible || i > visible + 1) ? null : <td key={agents[i]!.id}>{f ? f.binary ? "Binary" : f.additions || f.deletions ? <Counts add={f.additions} del={f.deletions} /> : "Touched"
            : !columns[i]!.data || columns[i]!.data?.truncated ? "Unknown" : "Unchanged"}</td>)}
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

export function Compare({ projectId }: { projectId: string }) {
  const { agents = [], tasks = [] } = useProject(projectId) ?? {};
  const route = useRoute();
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [group, setGroup] = useState<string[]>();
  const narrow = useNarrow();
  const { workspaces } = useApp();
  const linked = route.page === "project" ? route.rest : [];
  const groups = linked.length ? [] : suggestions(agents, tasks);
  const requested = [...new Set(linked)];
  const valid = requested.filter(id => agents.some(w => w.id === id));
  const missing = requested.filter(id => !valid.includes(id));
  const prompts = new Map(agents.map(w => [w.id, w.prompt?.trim()]));
  const best = groups.find(g => g.ids.every(id => prompts.get(id) && prompts.get(id) === prompts.get(g.ids[0]!))) ?? groups[0];
  const all = linked.length ? valid : best?.ids ?? agents.slice(0, 2).map(w => w.id);
  const ids = all.slice(0, 4);
  function replace(index: number, id: string) {
    show(replaceAgent(all, index, id));
  }
  const selected = ids.map(id => agents.find(w => w.id === id)!);
  function choose(next: string[]) {
    setGroup(next.length > 4 ? next : undefined);
    setDraft(next.length > 4 ? [] : next);
    setChoosing(true);
  }
  function show(next: string[]) {
    go(pathOf({ page: "project", id: projectId, tab: "compare", rest: next }));
    setChoosing(false);
  }
  return <div className="compare">
    {missing.map(id => {
      const archived = workspaces.find(w => w.projectId === projectId && w.id === id && w.archivedAt);
      return <Notice key={id}>{archived ? archived.name + " (" + id.slice(0, 100) + ") is archived." : id.slice(0, 100) + " is no longer in this project."}</Notice>;
    })}
    {all.length > 4 && <Notice>{plural(all.length - 4, "agent")} left out. Use an agent picker to swap in another agent.</Notice>}
    {linked.length > 0 && selected.length < 2 && <Hint>{selected.length ? selected[0]!.name + " remains. Choose another agent." : "Choose two agents to compare."}</Hint>}
    {agents.length < 2 ? <Empty title="Two agents needed" action={<Button onClick={() => newAgent(projectId)}>New agent</Button>}>Start another agent to compare their work.</Empty> : <>
      <div className="compare-options">{!narrow && selected.map((agent, i) =>
          <Choice key={agent.id} label={`Agent ${i + 1}`} value={agent.id}
            options={agents.map(w => ({ value: w.id, label: w.name, disabled: agent !== w && ids.includes(w.id) }))}
            onChange={id => replace(i, id)} />)}
        <Button onClick={() => choose(ids)}>Choose agents</Button>
        {!!groups.length && <Choice label="Suggestions" value={groups.findIndex(g => g.ids.join() === ids.join()).toString()}
          options={groups.map((g, i) => ({ value: String(i), label: g.label.slice(0, 100) + ` (${g.ids.length})` })).concat({ value: "-1", label: "Other agents" })}
          onChange={value => {
            const group = groups[Number(value)];
            if (!group) choose(ids);
            else if (group.ids.length > 4) choose(group.ids);
            else show(group.ids);
          }} />}
      </div>
      {selected.length >= 2 && <Comparison key={ids.join()} agents={selected} options={agents} replace={replace} />}
      {choosing && <Dialog title="Choose two to four agents" onClose={() => setChoosing(false)}
        footer={<Button kind="primary" disabled={draft.length < 2 || !draft.every(id => agents.some(w => w.id === id))} onClick={() => show(draft)}>Compare</Button>}>
        {agents.filter(w => !group || group.includes(w.id)).map(w => <label key={w.id} className="compare-options"><input type="checkbox" checked={draft.includes(w.id)}
          disabled={!draft.includes(w.id) && draft.length >= 4} onChange={e => setDraft(e.target.checked ? [...draft, w.id] : draft.filter(id => id !== w.id))} />
          {w.name} · {w.harness}</label>)}
      </Dialog>}
    </>}
  </div>;
}
