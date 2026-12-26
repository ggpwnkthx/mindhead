/** One workspace: what it says, what it runs, what it changed. */

import { Archive, ArchiveRestore, Bot, ListChecks, CirclePlay, CornerDownLeft, Ellipsis, ExternalLink, Files, FileDiff, GitBranch, GitPullRequest, Globe, IdCard, MessageSquareReply, PanelRight, PencilLine, Play, RefreshCw, Search, Server, ShieldCheck, SquareTerminal, Upload, type LucideIcon, ChevronLeft, CornerLeftUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, PromptTemplate, SearchHit, Step, Workspace } from "../shared/types.ts";
import { NET_ICON, networkName } from "./agent-settings.tsx";
import { useInChat } from "./answers.tsx";
import { canOnlyRead, type Next, nextStep, needsOf, type Step as NextStep } from "./attention.ts";
import { ChangesTab, Counts, useDiff, useViewed } from "./changes.tsx";
import { PublishDialog, RemoveDialog, StopDialog, UpdateDialog } from "./dialogs.tsx";
import { FileTab, FileTree, type Place } from "./files.tsx";
import { activate, changesTab, fileTab, focused, groupOf, type Layout, open, passageTab, portTab, reconcile, openView, restore, VIEW_KINDS, type ViewKind } from "./layout.ts";
import { AgentModel } from "./models.tsx";
import { openTab, openWorkspace, type Shown, useShown } from "./nav.ts";
import { Waiting } from "./needs.tsx";
import { archive, unarchive } from "./organize.tsx";
import { Panel, PanelBody, tabInPanel, useBlocked, useUsage } from "./panel.tsx";
import { openItems } from "./ports.tsx";
import { branchOf, branchStatus } from "./repo.ts";
import { useCommits } from "./repo-view.tsx";
import { MessageBox } from "./queue.tsx";
import { ConversationSearch, PassageTab, useWanted } from "./search.tsx";
import { type AskKind, RenameDialog, workspaceMenu } from "./sidebar.tsx";
import { SendTemplate } from "./snippets.tsx";
import { PROJECT_VIEWS, projectPath } from "./route.ts";
import { auditLook, pullLook, stepLook, testLook, workspaceLook } from "./status.ts";
import { attempt, bytes, loadStored, markSeen, plural, progress, rpc, saveStored, setPrefs, since, statusOf, titleOf, toast, useApp, useClock, useNarrow, usePrefs, useSeen } from "./store.ts";
import { TerminalPane } from "./terminal.tsx";
import { Timers } from "./timers.tsx";
import { Act, Button, copy, Dialog, Empty, Guard, Header, IconButton, isMod, type Item, keyName, Loading, Menu, Notice, PullIcon, Resizer, Spinner, StatusDot, StatusSign, Tabs } from "./ui.tsx";
import { AGENT_VIEWS, PROJECT_PAGES } from "./views.ts";
import { Preview } from "./views/preview.tsx";
import { runCommand, startShell, Workbench } from "./workbench.tsx";
import "./workspace.css";

export function WorkspaceView({ w }: { w: Workspace }) {
  const app = useApp();
  const narrow = useNarrow();
  const { panel, panelWidth } = usePrefs();
  const seen = useSeen();
  const status = statusOf(w, seen[w.id]);
  const host = app.hosts.find((h) => h.id === w.hostId);
  const [dialog, setDialog] = useState<AskKind>();
  const [finding, setFinding] = useState(false);
  const running = w.state === "running";
  const project = app.projects.find((p) => p.id === w.projectId);

  // Looked at means looked at: with the window in front.
  useEffect(() => {
    const look = () => { if (document.hasFocus()) markSeen(w.id); };
    look();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [w.id, w.agent.since, w.agent.state]);

  const key = `layout.${w.id}`;
  const [layout, setLayoutNow] = useState<Layout>(() => restore(loadStored<unknown>(key, undefined)));
  const setLayout = useCallback((change: (l: Layout) => Layout) => setLayoutNow((l) => { const next = change(l); saveStored(key, next); return next; }), [key]);

  // A hit that was picked in a search: on the agent's terminal if it is open, next to it otherwise.
  const layoutNow = useRef(layout);
  layoutNow.current = layout;
  const [passage, setPassage] = useState<SearchHit>();
  // Without the tabs of a running workspace, there is only a dialog to show it in.
  const show = (hit: SearchHit) => { if (narrow || !running) setPassage(hit); else setLayout((l) => open(l, passageTab(hit), "beside")); };
  const act = (hit: SearchHit) => {
    const tab = hit.find && running && !narrow ? groupOf(layoutNow.current, `t:${hit.find.terminal}`) : undefined;
    if (!tab) return show(hit);
    setLayout((l) => activate(l, tab.id, `t:${hit.find!.terminal}`));
    window.dispatchEvent(new CustomEvent("mindhead:find", { detail: hit }));
  };
  // A hit for a workspace that isn't open yet comes before its tabs are laid out, which happens after the first render. It waits for them, or the agent would be put in front of it.
  const [wanted, setWanted] = useState<SearchHit>();
  useWanted(w.id, setWanted);
  useEffect(() => {
    // The terminal couldn't show it after all.
    const onPassage = (e: Event) => show((e as CustomEvent<SearchHit>).detail);
    window.addEventListener("mindhead:passage", onPassage);
    return () => window.removeEventListener("mindhead:passage", onPassage);
  });
  const terminals = w.terminals.map((t) => t.id + t.kind).join();
  useEffect(() => { if (running) setLayout((l) => reconcile(l, w.terminals)); }, [terminals, running]);
  const laidOut = w.terminals.every((t) => groupOf(layout, `t:${t.id}`));
  useEffect(() => { if (wanted && laidOut) { setWanted(undefined); act(wanted); } }, [wanted, laidOut]);

  const { diff, error, reload } = useDiff(w);
  const { commits, reload: reloadCommits } = useCommits(w);
  const reloadRepo = () => { reload(); reloadCommits(); };
  const { unpublished } = branchStatus(w, commits);
  const viewed = useViewed(w.id);
  const { blocked, look } = useBlocked(w);
  const [reveal, setReveal] = useState<{ path: string; n: number }>();
  const showChange = (path?: string) => { setLayout((l) => open(l, changesTab, "beside")); if (path) setReveal({ path, n: Date.now() }); };
  // Without a line it stays where it was read, or starts at the top when it is opened anew.
  const [places, setPlaces] = useState<Record<string, Place>>({});
  const openFile = (path: string, line?: number) => { setPlaces((all) => ({ ...all, [path]: { path, line } })); setLayout((l) => open(l, fileTab(path), "beside")); };
  const agent = w.terminals.findLast((t) => t.kind === "agent");
  const showView = (kind: ViewKind) => setLayout((l) => openView(l, kind, agent?.id));

  // From a card, a graph or the palette: a tab of this agent. A phone shows one thing at a time and has no tabs.
  const [wantedTab, setWantedTab] = useState<Shown>();
  // One that doesn't run has no tabs, but its conversation and its test results can be read.
  const [reading, setReading] = useState<Readable>();
  useEffect(() => { if (running) setReading(undefined); }, [running]);
  useShown(w.id, running ? narrow || laidOut : canOnlyRead(w), (shown) => {
    if (!running) return isReadable(shown.tab) ? setReading(shown.tab) : undefined;
    if (narrow) return setWantedTab({ ...shown });
    switch (shown.tab) {
      case "agent": { const id = `t:${agent?.id}`; return setLayout((l) => { const g = groupOf(l, id); return g ? activate(l, g.id, id) : l; }); }
      case "changes": return showChange(shown.path);
      case "file": return openFile(shown.path, shown.line);
      case "port": return setLayout((l) => open(l, portTab(shown.port), "beside"));
      case "terminal": return setLayout((l) => { const id = `t:${shown.terminal}`; const g = groupOf(l, id); return g ? activate(l, g.id, id) : l; });
      default: return showView(shown.tab);
    }
  });
  const newShell = (edge?: "left" | "right" | "top" | "bottom") => void startShell(w, setLayout, edge);
  const active = focused(layout).tabs.find((t) => t.id === focused(layout).active);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!running) return;
      const mine = (run: () => void) => { e.preventDefault(); (e as KeyboardEvent & { mindhead?: boolean }).mindhead = true; run(); };
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "Backquote") return mine(() => newShell());
      if (!isMod(e)) return;
      if (e.code === "KeyD") mine(() => newShell("right"));
      else if (e.code === "Backslash") mine(() => setPrefs({ panel: !panel }));
      else if (e.code === "KeyG") mine(() => showChange());
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  // The palette asks for these, since the dialogs are here.
  useEffect(() => {
    const onAsk = (e: Event) => setDialog((e as CustomEvent<"publish" | "remove" | "stop">).detail);
    window.addEventListener("mindhead", onAsk);
    return () => window.removeEventListener("mindhead", onAsk);
  }, []);

  // The search asks for these, since the tabs and the box for a template are here.
  const [sending, setSending] = useState<PromptTemplate>();
  useEffect(() => {
    const onSnippet = (e: Event) => {
      const { template, command, here } = (e as CustomEvent<{ template?: string; command?: string; here?: boolean }>).detail;
      const c = command && app.commands.find((x) => x.id === command);
      if (c) void runCommand(w, setLayout, c, here ? "here" : "new");
      const t = template && app.templates.find((x) => x.id === template);
      if (t) setSending(t);
    };
    window.addEventListener("mindhead-snippet", onSnippet);
    return () => window.removeEventListener("mindhead-snippet", onSnippet);
  });

  // What the header offers. What waits is right below it, with everything there is to do about it, so for that it goes there.
  const page = useRef<HTMLElement>(null);
  const inChat = useInChat(w.id);
  const next = nextStep(app, w, status, { reviewed: !!diff?.files.length && diff.files.every(viewed.has), unpublished });
  const take = async (step: NextStep): Promise<unknown> => {
    switch (step) {
      case "answer": case "signIn": case "goOn": {
        const asked = needsOf(app, w, true).find((n) => n.kind === "question");
        if (step === "answer" && asked && inChat?.items.has(asked.item.id)) return inChat.show(asked.item.id);
        const there = page.current?.querySelector<HTMLElement>(".needs-strip > :not([hidden]) [data-next]");
        there?.focus();
        return there?.matches("input") ? undefined : there?.click();
      }
      // The keyboard goes where it is wanted, also when that tab is in front already.
      case "terminal": openTab(w.id, { tab: "agent" }); return void requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(".term-pane:not([hidden]) .xterm-helper-textarea")?.focus());
      case "setup": { const setup = w.terminals.find((t) => t.kind === "setup" && t.exitCode); return setup && openTab(w.id, { tab: "terminal", terminal: setup.id }); }
      case "review": { const asked = needsOf(app, w, true).find((n) => n.kind === "publish"); return openTab(asked?.item.workspaceId ?? w.id, { tab: "changes" }); }
      case "tell": return page.current?.querySelector<HTMLElement>(".say textarea")?.focus();
      case "bringBack": return unarchive(w);
      case "start": case "retry": return attempt(() => rpc("workspace.start", { id: w.id }));
      case "resume": return attempt(() => rpc("agent.launch", { id: w.id, resume: true }));
      case "host": return void (location.hash = "#/settings/hosts");
      case "publish": return setDialog("publish");
      case "push": return push(w);
      case "pull": return window.open(w.pr!.url, "_blank", "noreferrer");
      case "archive": return archive(w);
    }
  };

  const panelProps = { w, host, diff, commits, reloadRepo, viewed, blocked, look, showChange, openFile, openPort: (port: number) => setLayout((l) => open(l, portTab(port), "beside")), currentFile: active?.kind === "file" ? active.path : undefined };
  return (
    <main className="level" ref={page}>
      <Header
        back={narrow ? { href: "#/", label: "All agents" } : undefined} up={project && { href: `#${projectPath(project.id)}`, label: project.name }}
        look={w.archivedAt ? { tone: "stopped", label: "Archived" } : workspaceLook(status)} title={titleOf(w)} tip={w.prompt}
        note={w.archivedAt ? "Archived" : running && w.role && progress(w.projectId) && status !== "waiting" ? progress(w.projectId) : running && w.agent.state !== "none" ? since(status, w.agent.since) : workspaceLook(status).label}
      >
        <TestsSign w={w} />
        {next && <NextButton w={w} next={next} run={() => take(next.step)} />}
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="Everything else" {...p} />} items={agentMenu(app, w, { narrow, unpublished, ask: setDialog, find: () => setFinding(true), review: () => showChange(), view: (kind) => { if (running) showView(kind); else if (isReadable(kind)) setReading(kind); } })} />
        {!narrow && running && <IconButton icon={PanelRight} label={panel ? "Hide the side panel" : "Show the side panel"} keys={keyName("\\")} active={panel} onClick={() => setPrefs({ panel: !panel })} />}
      </Header>
      <Waiting w={w} />
      {!running ? <NotRunning w={w} reading={reading} onRead={setReading} onRemove={() => setDialog("remove")} /> : narrow ? (
        <Phone w={w} diff={diff} error={error} reload={reload} viewed={viewed} panelProps={panelProps} asked={wantedTab} reveal={reveal} />
      ) : (
        <div className="ws-body" style={panel ? { gridTemplateColumns: `minmax(0, 1fr) 1px ${panelWidth}px` } : undefined}>
          <div className="ws-main">
            <Workbench {...{ w, layout, setLayout, diff, reveal, places, viewed, openFile, newShell }} diffError={error} reloadDiff={reload} />
            <MessageBox w={w} />
          </div>
          {panel && <><Resizer dir="row" label="Resize the side panel" onDrag={(px) => setPrefs({ panelWidth: Math.min(640, Math.max(260, panelWidth - px)) })} /><Panel {...panelProps} /></>}
        </div>
      )}
      {!narrow && <StatusBar w={w} blocked={blocked.length} />}
      {dialog === "rename" && <RenameDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "update" && <UpdateDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "stop" && <StopDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "remove" && <RemoveDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "publish" && <PublishDialog w={w} commits={commits} onClose={() => setDialog(undefined)} />}
      {sending && <SendTemplate w={w} template={sending} onClose={() => setSending(undefined)} />}
      {passage && <Dialog title="What was said" onClose={() => setPassage(undefined)}><PassageTab hit={passage} /></Dialog>}
      {finding && <Dialog size="top" onClose={() => setFinding(false)}><div className="palette"><ConversationSearch workspaceId={w.id} onClose={() => setFinding(false)} /></div></Dialog>}
    </main>
  );
}

// ── The header: what to do next, and everything else ─────────────────────

const STEP_ICON: Record<NextStep, LucideIcon> = {
  answer: MessageSquareReply, terminal: MessageSquareReply, signIn: IdCard, goOn: Play, setup: SquareTerminal, bringBack: ArchiveRestore, start: CirclePlay, retry: RefreshCw, resume: Play,
  host: Server, review: FileDiff, publish: GitPullRequest, push: Upload, pull: GitPullRequest, archive: Archive, tell: PencilLine,
};
const STEP_TIP: Partial<Record<NextStep, string>> = {
  review: `Go through what it changed  ${keyName("G")}`, publish: "Push its branch and open a pull request", push: "Commits that the origin doesn't have yet", resume: "Start it again, in its last conversation",
  archive: "Its work is merged. This stops it and puts it out of the way", tell: "Write to it, in the box below",
};

/** The last test run, while there is something about it to know. Quiet, since it isn't what to do next, and it leads to the results. */
function TestsSign({ w }: { w: Workspace }) {
  const run = w.tests;
  const running = w.state === "running";
  if (!run || !(running || canOnlyRead(w))) return null;
  const look = testLook(run.state);
  // One that was cut off by a stop isn't running any more.
  if (look.tone !== "failed" && !(look.tone === "working" && running)) return null;
  const failed = run.state === "failed" && run.countsKnown !== false ? run.totals.failed : 0;
  const words = failed ? `${plural(failed, "test")} failed` : `Tests: ${look.label.toLowerCase()}`;
  return <button type="button" className="btn ghost can-shrink tests-sign" aria-label={words} data-tip={words} onClick={() => openTab(w.id, { tab: "tests" })}><StatusSign tone={look.tone} />{failed || null}<span>{failed ? (failed === 1 ? "test failed" : "tests failed") : words}</span></button>;
}

function NextButton({ w, next, run }: { w: Workspace; next: Next; run(): Promise<unknown> }) {
  const { step, label, quiet } = next;
  const forge = useApp().forges[w.projectId];
  const kind = quiet ? "plain" : "primary";
  if (step === "pull" && w.pr) return <Button className="next" onClick={() => void run()} data-tip={`Open the ${forge?.pr ?? "pull request"} on ${forge?.name ?? "its page"}. It is ${pullLook(w.pr).label.toLowerCase()}`}><PullIcon pr={w.pr} />{label}</Button>;
  return <Act className="next" kind={kind} icon={STEP_ICON[step]} data-tip={STEP_TIP[step]} run={run}>{label}{step === "review" && quiet && w.changes && <Counts add={w.changes.additions} del={w.changes.deletions} />}</Act>;
}

const push = (w: Workspace) => attempt(() => rpc("workspace.publish", { id: w.id, branch: w.role ? undefined : w.origin?.published?.branch }), (r) => r.message);

/** Everything that can be done with an agent, in the order one looks for it: to see, to go to, its pull request, and the agent itself. */
function agentMenu(app: AppState, w: Workspace, on: { narrow: boolean; unpublished?: number; ask: Parameters<typeof workspaceMenu>[2]; find(): void; review(): void; view(kind: ViewKind): void }): Item[] {
  const running = w.state === "running";
  const parent = app.workspaces.find((x) => x.id === w.parentId);
  const forge = app.forges[w.projectId];
  const { pr } = w;
  // On a phone the views are in the bar at the bottom.
  const views: Item[] = running && !on.narrow ? [
    ...VIEW_KINDS.map((kind): Item => ({ label: AGENT_VIEWS[kind].label, icon: AGENT_VIEWS[kind].icon, run: () => on.view(kind) })),
    { label: "Changes", icon: FileDiff, keys: keyName("G"), run: on.review },
  ] : canOnlyRead(w) ? READABLE.map((kind): Item => ({ label: AGENT_VIEWS[kind].label, icon: AGENT_VIEWS[kind].icon, run: () => on.view(kind) })) : [];
  const pages: Item[] = w.role ? PROJECT_VIEWS.filter((v) => v !== "agents").map((v) => ({ label: `${PROJECT_PAGES[v].label} of the project`, icon: PROJECT_PAGES[v].icon, run: () => { location.hash = `#${projectPath(w.projectId, v)}`; } })) : [];
  return [
    ...views,
    { label: "Search this conversation", icon: Search, run: on.find },
    ...(running ? openItems(w) : []),
    ...pages,
    ...(parent ? [{ label: parent.role ? "Go to the orchestrator" : `Go to ${parent.name}`, icon: CornerLeftUp, run: () => openWorkspace(parent.id) }] : []),
    ...(pr ? [{ title: `${forge?.pr === "merge request" ? "Merge request" : "Pull request"} #${pr.number}, ${pullLook(pr).label.toLowerCase()}` },
      { label: `Open on ${forge?.name ?? "its page"}`, icon: ExternalLink, run: () => window.open(pr.url, "_blank", "noreferrer") },
      { label: "Push new commits", icon: Upload, disabled: !running || !w.changes?.ahead || on.unpublished === 0, run: () => void push(w) },
      { label: "Send its feedback to the agent", icon: CornerDownLeft, note: "Failing checks and review comments", disabled: !running, run: () => void attempt(async () => {
        const { feedback, status } = await rpc("workspace.pr", { id: w.id });
        if (feedback) await rpc("agent.say", { id: w.id, text: feedback });
        toast(feedback ? "Sent to the agent" : `Nothing to fix. The ${forge?.pr ?? "pull request"} is ${status.state.toLowerCase()}.`);
      }) }] satisfies Item[] : []),
    "line",
    ...workspaceMenu(app, w, on.ask),
  ];
}

// ── While it doesn't run ─────────────────────────────────────────────────

/** The views that show what Mindhead kept, which needs nobody at the other end. */
const READABLE = ["chat", "tests"] as const satisfies ViewKind[];
type Readable = (typeof READABLE)[number];
const isReadable = (tab: string): tab is Readable => READABLE.some((r) => r === tab);

/** What there is to know and to do about it, and next to that its conversation and test results, where there can be any. */
function NotRunning({ reading, onRead, ...p }: { w: Workspace; reading?: Readable; onRead(view?: Readable): void; onRemove(): void }) {
  const { w } = p;
  if (!canOnlyRead(w)) return <WhyNot {...p} />;
  const View = reading && AGENT_VIEWS[reading].View;
  return (
    <div className="ws-away">
      <Tabs label="Of this agent" value={reading ?? "state"} onChange={(v) => onRead(isReadable(v) ? v : undefined)} items={[{ value: "state", label: w.archivedAt ? "Archived" : workspaceLook(w.state === "stopped" ? "stopped" : "lost").label }, ...READABLE.map((value) => ({ value, label: AGENT_VIEWS[value].label, icon: AGENT_VIEWS[value].icon }))]} />
      <div>{View ? <Guard key={reading}><View w={w} /></Guard> : <WhyNot {...p} />}</div>
    </div>
  );
}

function WhyNot({ w, onRemove }: { w: Workspace; onRemove(): void }) {
  useClock(1000);
  const log = useRef<HTMLPreElement>(null);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [w.progress?.log]);
  if (w.archivedAt) return <Empty title="Archived" action={<Act icon={ArchiveRestore} run={() => unarchive(w)}>Bring back</Act>}>Its files and branch are safe. Bring it back, and it can be started again.</Empty>;
  if (w.state === "unreachable") return <Empty title={<Spinner>Reconnecting</Spinner>}><p>{w.detail}</p><p className="muted">The agent goes on working in the meantime. There is nothing to do here unless its host stays away.</p></Empty>;
  if (w.state === "stopped") return <Empty title="Stopped" action={<Act icon={CirclePlay} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Start</Act>}>Its files and branch are safe. Start it, and the agent picks up its last conversation.</Empty>;
  if (w.state === "removing") return <Loading>Removing</Loading>;
  const building = w.progress?.steps.some((s) => s.id === "images" && s.state === "doing" && s.startedAt && Date.now() - s.startedAt > 5000);
  return (
    <div className="fill making">
      <div className="making-in">
        {w.prompt && <blockquote>{w.prompt}</blockquote>}
        <ol className="steps">{w.progress?.steps.map((s) => <StepRow key={s.id} step={s} />)}</ol>
        {building && <p className="muted">The first agent on a host waits for its images. After that this takes a second or two.</p>}
        {w.state === "error" && <Notice tone="failed"><p>{w.detail}</p><div className="row"><Act icon={RefreshCw} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Try again</Act><Button onClick={() => void copy(`${w.detail}\n\n${w.progress?.log ?? ""}`)}>Copy details</Button><Button kind="ghost" onClick={onRemove}>Remove</Button></div></Notice>}
        {w.progress?.log && <details open={w.state === "error" || building}><summary>Log</summary><pre ref={log}>{w.progress.log}</pre></details>}
      </div>
    </div>
  );
}

function StepRow({ step: s }: { step: Step }) {
  const took = s.ms ?? (s.state === "doing" && s.startedAt ? Date.now() - s.startedAt : undefined);
  return <li className={s.state}><StatusDot look={stepLook(s)} /><span>{s.label}</span>{took !== undefined && took > 900 && <time>{took < 60_000 ? `${(took / 1000).toFixed(took < 10_000 ? 1 : 0)} s` : `${Math.floor(took / 60_000)} min ${Math.round((took % 60_000) / 1000)} s`}</time>}</li>;
}

// ── The line at the bottom ───────────────────────────────────────────────

function StatusBar({ w, blocked }: { w: Workspace; blocked: number }) {
  useClock();
  const app = useApp();
  const host = app.hosts.find((h) => h.id === w.hostId);
  const usage = useUsage(w, w.state === "running");
  const total = usage?.reduce((n, u) => ({ cpu: n.cpu + u.cpu, memory: n.memory + u.memoryBytes }), { cpu: 0, memory: 0 });
  const env = () => setPrefs({ panel: true, ...tabInPanel(w, "environment") });
  const branch = branchOf(w);
  const branchRef = branch || w.changes?.head;
  const NetIcon = NET_ICON[w.egress.mode];
  return (
    <footer className="statusbar">
      <button type="button" onClick={env} data-tip={host?.facts ? `${host.facts.engine === "podman" ? "Podman" : "Docker"} ${host.facts.engineVersion}` : undefined}><Server />{host?.name}</button>
      <button type="button" disabled={!branchRef} onClick={() => { if (branchRef) { void copy(branchRef); toast(branch ? "Copied the branch's name" : "Copied the commit"); } }} data-tip={branch ? "Copy the branch's name" : "Copy the commit"}><GitBranch />{branchStatus(w).branch}</button>
      <AgentModel w={w} trigger={(model, p) => <button type="button" data-tip={`${w.version ? `${app.harnesses.find((h) => h.id === w.harness)?.name} ${w.version}. ` : ""}Started with this model. Click to switch`} {...p}><Bot />{app.harnesses.find((h) => h.id === w.harness)?.name}, {model === "Default model" ? "default model" : model}</button>} />
      {w.audit && <button type="button" className={w.audit.ok ? "" : "bad"} onClick={env}><StatusSign tone={auditLook(w.audit).tone} />{auditLook(w.audit).label}</button>}
      <button type="button" onClick={env}><NetIcon />{networkName(w.egress.mode)}{blocked > 0 && <b className="warn">{blocked} blocked</b>}</button>
      <Timers w={w} />
      <span className="grow" />
      {total && total.memory > 0 && <button type="button" onClick={env} data-tip="All its containers together">{total.cpu.toFixed(0)}% CPU, {bytes(total.memory)}</button>}
    </footer>
  );
}

// ── On a phone ───────────────────────────────────────────────────────────

type View = "agent" | ViewKind | "tasks" | "changes" | "files" | "environment";

/** What is needed often is in the bar at the bottom; the rest is one step further, under More. */
const REST: View[] = ["timeline", "tests", "files", "environment"];
const PHONE: Record<View, { label: string; icon: LucideIcon }> = { ...AGENT_VIEWS, agent: { label: "Agent", icon: SquareTerminal }, tasks: { label: "Tasks", icon: ListChecks }, changes: { label: "Changes", icon: FileDiff }, files: { label: "Files", icon: Files }, environment: { label: "Environment", icon: ShieldCheck } };

function Phone({ w, diff, error, reload, viewed, panelProps, asked, reveal: revealed }: { w: Workspace; /** What was asked for from elsewhere. A new object each time. */ asked?: Shown } & Pick<Parameters<typeof ChangesTab>[0], "diff" | "error" | "reload" | "viewed" | "reveal"> & { panelProps: Parameters<typeof Panel>[0] }) {
  const [view, setView] = useState<View>("agent");
  const [file, setFile] = useState<Place>();
  const [port, setPort] = useState<number>();
  /** Another terminal than the agent's, because somebody was sent there. */
  const [other, setOther] = useState<string>();
  const [reveal, setReveal] = useState(revealed);
  useEffect(() => {
    if (!asked) return;
    if (asked.tab === "file") { setFile({ path: asked.path, line: asked.line }); setView("files"); }
    else if (asked.tab === "port") { setPort(asked.port); setView("environment"); }
    else if (asked.tab === "changes") { if (asked.path) setReveal({ path: asked.path, n: Date.now() }); setView("changes"); }
    // There is room for one terminal: the agent's, or the one that was asked for until the agent is wanted again.
    else { setOther(asked.tab === "terminal" ? asked.terminal : undefined); setView(asked.tab === "terminal" ? "agent" : asked.tab); }
  }, [asked]);
  const agent = w.terminals.find((t) => t.id === other) ?? w.terminals.findLast((t) => t.kind === "agent") ?? w.terminals.at(-1);
  const bar: View[] = ["agent", "chat", ...(w.role ? ["tasks" as const] : []), "changes"];
  const inRest = REST.includes(view);
  const More = inRest ? PHONE[view].icon : Ellipsis;
  const Rest = AGENT_VIEWS[view as ViewKind]?.View;
  return (
    <div className="phone">
      <div className="phone-body">
        {view === "agent" && (agent ? <TerminalPane key={agent.id} workspace={w.id} terminal={agent.id} shown focus={false} onFocus={() => {}} /> : <Empty title="The agent isn't running" action={<Act run={() => attempt(() => rpc("agent.launch", { id: w.id, resume: true }))}>Continue its conversation</Act>}>Start it here, and it goes on where it was.</Empty>)}
        {Rest && <Guard key={view}><Rest w={w} /></Guard>}
        {view === "tasks" && <PanelBody {...panelProps} tab="tasks" />}
        {view === "changes" && <ChangesTab w={w} diff={diff} error={error} reload={reload} reveal={reveal} viewed={viewed} openFile={(path) => { setFile({ path }); setView("files"); }} />}
        {view === "files" && (file ? <><Button kind="ghost" icon={ChevronLeft} onClick={() => setFile(undefined)}>All files</Button><FileTab key={file.path} w={w} path={file.path} place={file} shown /></> : <div className="panel-body"><FileTree w={w} open={(path) => setFile({ path })} /></div>)}
        {view === "environment" && (port ? <><Button kind="ghost" icon={ChevronLeft} onClick={() => setPort(undefined)}>Environment</Button><Guard><Preview w={w} port={port} /></Guard></> : <PanelBody {...panelProps} tab="environment" openPort={setPort} />)}
      </div>
      {view === "agent" && <MessageBox w={w} />}
      <nav className="phone-nav" aria-label="Of this agent">
        {bar.map((id) => { const { label, icon: Icon } = PHONE[id]; return <button key={id} type="button" aria-current={view === id} onClick={() => { setOther(undefined); setView(id); }}><Icon />{id === "changes" && w.changes?.files ? `${label} ${w.changes.files}` : label}</button>; })}
        <Menu align="end" trigger={(p) => <button type="button" aria-current={inRest} {...p}><More />{inRest ? PHONE[view].label : "More"}</button>} items={REST.map((id): Item => ({ label: PHONE[id].label, icon: PHONE[id].icon, checked: view === id, run: () => setView(id) }))} />
      </nav>
    </div>
  );
}
