/** One workspace: what it says, what it runs, what it changed. */

import { ArchiveRestore, Bot, Box, ListChecks, CircleAlert, CirclePlay, CircleStop, Ellipsis, Files, GitBranch, GitPullRequest, Globe, IdCard, Lock, MessageCircleQuestionMark, PanelRight, RefreshCw, Search, Server, ShieldCheck, ShieldHalf, SquareTerminal, FileDiff, type LucideIcon, ChevronLeft, CornerLeftUp, CircleCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { InboxItem, PromptTemplate, SearchHit, Step, Workspace } from "../shared/types.ts";
import { ChangesTab, Counts, useDiff, useViewed } from "./changes.tsx";
import { PublishDialog, RemoveDialog, UpdateDialog } from "./dialogs.tsx";
import { FileTab, FileTree } from "./files.tsx";
import { activate, changesTab, fileTab, focused, groupOf, type Layout, open, passageTab, portTab, reconcile, openView, restore, VIEW_KINDS, type ViewKind } from "./layout.ts";
import { KeyDialog, loginsOf, SignInDialog } from "./logins.tsx";
import { AgentModel } from "./models.tsx";
import { type Shown, useShown } from "./nav.ts";
import { unarchive } from "./organize.tsx";
import { NETWORK, Panel, PanelBody, useBlocked, useUsage } from "./panel.tsx";
import { OpenButton } from "./ports.tsx";
import { branchOf, branchStatus } from "./repo.ts";
import { useCommits } from "./repo-view.tsx";
import { MessageBox } from "./queue.tsx";
import { ConversationSearch, PassageTab, useWanted } from "./search.tsx";
import { AskedOrchestrator, PausedBanner } from "./orchestrator.tsx";
import { RenameDialog, workspaceMenu } from "./sidebar.tsx";
import { SendTemplate } from "./snippets.tsx";
import { projectPath } from "./route.ts";
import { auditLook, stepLook, workspaceLook } from "./status.ts";
import { attempt, bytes, loadStored, markSeen, progress, rpc, saveStored, setPrefs, since, statusOf, titleOf, toast, useApp, useClock, useNarrow, usePrefs, useSeen } from "./store.ts";
import { TerminalPane } from "./terminal.tsx";
import { Timers } from "./timers.tsx";
import { Act, Banner, Button, copy, Dialog, Empty, Guard, Header, IconButton, isMod, type Item, keyName, Loading, Menu, PullIcon, Resizer, Spinner, StatusDot, StatusSign } from "./ui.tsx";
import { AGENT_VIEWS } from "./views.ts";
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
  const [dialog, setDialog] = useState<"rename" | "remove" | "publish" | "update">();
  const [finding, setFinding] = useState(false);
  const running = w.state === "running";
  const parent = app.workspaces.find((x) => x.id === w.parentId);
  const project = app.projects.find((p) => p.id === w.projectId);
  // Its own request is right below, with the same button.
  const asked = app.inbox.some((i) => (i.by ?? i.workspaceId) === w.id && i.kind === "publish" && i.answeredAt === undefined);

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
  const openFile = (path: string) => setLayout((l) => open(l, fileTab(path), "beside"));
  const agent = w.terminals.findLast((t) => t.kind === "agent");
  const showView = (kind: ViewKind) => setLayout((l) => openView(l, kind, agent?.id));

  // From a card, a graph or the palette: a tab of this agent. A phone shows one thing at a time and has no tabs.
  const [wantedTab, setWantedTab] = useState<Shown>();
  useShown(w.id, running && (narrow || laidOut), (shown) => {
    if (narrow) return setWantedTab({ ...shown });
    switch (shown.tab) {
      case "agent": { const id = `t:${agent?.id}`; return setLayout((l) => { const g = groupOf(l, id); return g ? activate(l, g.id, id) : l; }); }
      case "changes": return showChange(shown.path);
      case "file": return openFile(shown.path);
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
    const onAsk = (e: Event) => setDialog((e as CustomEvent<"publish" | "remove">).detail);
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

  const panelProps = { w, host, diff, commits, reloadRepo, viewed, blocked, look, showChange, openFile, openPort: (port: number) => setLayout((l) => open(l, portTab(port), "beside")), currentFile: active?.kind === "file" ? active.path : undefined };
  return (
    <main className="level">
      <Header
        back={narrow ? { href: "#/", label: "All agents" } : undefined} up={project && { href: `#${projectPath(project.id)}`, label: project.name }}
        look={workspaceLook(status)} title={titleOf(w)} tip={w.prompt}
        note={running && w.role && progress(w.projectId) && status !== "waiting" ? progress(w.projectId) : running && w.agent.state !== "none" ? since(status, w.agent.since) : workspaceLook(status).label}
      >
        {parent && !narrow && <a className="btn ghost" href={`#/w/${parent.id}`} data-tip={parent.role ? "The orchestrator started it and checks its work" : `${parent.name} started it`}><CornerLeftUp />{titleOf(parent)}</a>}
        {running && !narrow && VIEW_KINDS.map((kind) => { const { icon, label, note } = AGENT_VIEWS[kind]; return <Button key={kind} kind="ghost" icon={icon} className="can-shrink" aria-label={label} data-tip={note} onClick={() => showView(kind)}><span>{label}</span></Button>; })}
        {running && !narrow && <OpenButton w={w} />}
        {!!w.changes?.files && !narrow && <button type="button" className="btn ghost" data-tip={`Review the changes  ${keyName("G")}`} onClick={() => showChange()}><FileDiff />Review <Counts add={w.changes.additions} del={w.changes.deletions} /></button>}
        {w.pr && <PullRequest w={w} unpublished={unpublished} />}
        {running && w.pr?.state !== "OPEN" && !narrow && !asked && <Button icon={GitPullRequest} onClick={() => setDialog("publish")}>Publish</Button>}
        {w.state === "stopped" && (w.archivedAt ? <Act icon={ArchiveRestore} run={() => unarchive(w)}>Bring back</Act> : <Act kind="primary" icon={CirclePlay} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Start</Act>)}
        <IconButton icon={Search} label="Search this conversation" onClick={() => setFinding(true)} />
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="More" {...p} />} items={workspaceMenu(app, w, setDialog)} />
        {!narrow && <IconButton icon={PanelRight} label={panel ? "Hide the side panel" : "Show the side panel"} keys={keyName("\\")} active={panel} onClick={() => setPrefs({ panel: !panel })} />}
      </Header>
      <Banners w={w} showChange={() => showChange()} />
      {!running ? <NotRunning w={w} onRemove={() => setDialog("remove")} /> : narrow ? (
        <Phone w={w} diff={diff} error={error} reload={reload} viewed={viewed} panelProps={panelProps} asked={wantedTab} reveal={reveal} />
      ) : (
        <div className="ws-body" style={panel ? { gridTemplateColumns: `minmax(0, 1fr) 1px ${panelWidth}px` } : undefined}>
          <div className="ws-main">
            <Workbench {...{ w, layout, setLayout, diff, reveal, viewed, openFile, newShell }} diffError={error} reloadDiff={reload} />
            <MessageBox w={w} />
          </div>
          {panel && <><Resizer dir="row" label="Resize the side panel" onDrag={(px) => setPrefs({ panelWidth: Math.min(640, Math.max(260, panelWidth - px)) })} /><Panel {...panelProps} /></>}
        </div>
      )}
      {!narrow && <StatusBar w={w} blocked={blocked.length} />}
      {dialog === "rename" && <RenameDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "update" && <UpdateDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "remove" && <RemoveDialog w={w} onClose={() => setDialog(undefined)} />}
      {dialog === "publish" && <PublishDialog w={w} commits={commits} onClose={() => setDialog(undefined)} />}
      {sending && <SendTemplate w={w} template={sending} onClose={() => setSending(undefined)} />}
      {passage && <Dialog title="What was said" onClose={() => setPassage(undefined)}><PassageTab hit={passage} /></Dialog>}
      {finding && <Dialog size="top" onClose={() => setFinding(false)}><div className="palette"><ConversationSearch workspaceId={w.id} onClose={() => setFinding(false)} /></div></Dialog>}
    </main>
  );
}

function PullRequest({ w, unpublished }: { w: Workspace; unpublished?: number }) {
  const pr = w.pr!;
  const forge = useApp().forges[w.projectId];
  return (
    <Menu align="end" trigger={(p) => <button type="button" className="btn" data-tip={`${forge?.pr ?? "Pull request"} #${pr.number} · ${pr.state.toLowerCase()}`} {...p}><PullIcon pr={pr} />#{pr.number}</button>} items={[
      { label: `Open on ${forge?.name ?? "its page"}`, run: () => window.open(pr.url, "_blank", "noreferrer") },
      { label: "Push new commits", disabled: !w.changes?.ahead || unpublished === 0, run: () => void attempt(() => rpc("workspace.publish", { id: w.id, branch: w.role ? undefined : w.origin?.published?.branch }), (r) => r.message) },
      { label: "Send the feedback to the agent", note: "Failing checks and review comments", run: () => void attempt(async () => {
        const { feedback, status } = await rpc("workspace.pr", { id: w.id });
        if (feedback) await rpc("agent.say", { id: w.id, text: feedback });
        toast(feedback ? "Sent to the agent" : `Nothing to fix. The ${forge?.pr ?? "pull request"} is ${status.state.toLowerCase()}.`);
      }) },
    ]} />
  );
}

// ── What needs an answer ─────────────────────────────────────────────────

function Banners({ w, showChange }: { w: Workspace; showChange(): void }) {
  const app = useApp();
  const open = app.inbox.filter((i) => (i.workspaceId === w.id || i.by === w.id) && i.to === "user" && i.answeredAt === undefined);
  const setup = w.terminals.find((t) => t.kind === "setup" && t.exitCode);
  const harness = app.harnesses.find((h) => h.id === w.harness)?.name;
  const ended = w.state === "running" && !w.progress && ["exited", "none"].includes(w.agent.state) && !w.terminals.some((t) => t.kind === "agent" && t.running);
  return (
    <>
      {w.state === "running" && <SignIn w={w} />}
      {w.state === "running" && w.agent.ownLogin && !w.agent.signedOut && <OwnLogin w={w} />}
      {ended && <Banner icon={CircleStop} actions={<><Act run={() => attempt(() => rpc("agent.launch", { id: w.id }))}>Start fresh</Act><Act kind="primary" run={() => attempt(() => rpc("agent.launch", { id: w.id, resume: true }))}>Continue its conversation</Act></>}><p>{harness} {w.terminals.some((t) => t.kind === "agent" && t.exitCode) ? "ended with an error" : "isn't running"}.</p></Banner>}
      {setup && <Banner tone="failed" icon={CircleAlert} actions={<Button kind="ghost" onClick={() => void attempt(() => rpc("terminal.close", { id: w.id, terminal: setup.id }))}>Dismiss</Button>}><p>The setup command failed with exit code {setup.exitCode}. Its terminal shows why; the agent was started anyway.</p></Banner>}
      <PausedBanner w={w} />
      <AskedOrchestrator w={w} />
      {open.map((i) => <Ask key={i.id} item={i} showChange={showChange} />)}
    </>
  );
}

export function Ask({ item, showChange, name }: { item: InboxItem; showChange(): void; /** Shown where it isn't clear whose it is. */ name?: string }) {
  const [answer, setAnswer] = useState("");
  const narrow = useNarrow();
  const wish = useMemo(() => (item.kind === "publish" ? (JSON.parse(item.body) as { title?: string; body?: string; branch?: string }) : undefined), [item]);
  // An orchestrator may ask for one of its agents.
  const whose = useApp().workspaces.find((x) => item.by && x.id === item.workspaceId)?.name;
  const send = async () => { if (answer.trim()) await attempt(() => rpc("inbox.answer", { id: item.id, answer })); };
  const who = name ? <a href={`#/w/${item.workspaceId}`}>{name}</a> : null;
  if (item.kind === "ask") {
    return (
      <Banner tone="needs" icon={MessageCircleQuestionMark}>{who}<p>{item.body}</p>
        <form onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" aria-label="Your answer" autoFocus={!name && !narrow} /><Act kind="primary" disabled={!answer.trim()} run={send}>Answer</Act></form>
      </Banner>
    );
  }
  return (
    <Banner tone={item.kind === "publish" ? "needs" : undefined} icon={item.kind === "publish" ? GitPullRequest : CircleCheck} actions={<>
      {item.kind === "publish" && <Button kind="ghost" onClick={whose ? () => { location.hash = `#/w/${item.workspaceId}`; } : showChange}>Review</Button>}
      {wish ? <>
        <Act run={() => attempt(() => rpc("inbox.publish", { id: item.id, approve: false }), "Declined")}>Decline</Act>
        <Act kind="primary" run={() => attempt(() => rpc("inbox.publish", { id: item.id, approve: true }), (m) => m)}>Publish</Act>
      </> : <Act run={() => attempt(() => rpc("inbox.answer", { id: item.id, answer: "read" }))}>Done</Act>}
    </>}>
      {who}<p>{wish ? <><b>Wants to publish{whose ? ` ${whose}` : ""}{wish.title ? `: ${wish.title}` : whose ? "" : " its branch"}</b>{wish.branch && <span>As <code>{wish.branch}</code></span>}{wish.body && <span>{wish.body}</span>}</> : item.body}</p>
    </Banner>
  );
}

function SignIn({ w }: { w: Workspace }) {
  const app = useApp();
  const h = app.harnesses.find((x) => x.id === w.harness)!;
  const host = app.hosts.find((x) => x.id === w.hostId);
  const all = loginsOf(app, w.harness);
  const accounts = all.filter((l) => l.ways.length && l.harnesses.some((x) => x.id === w.harness && x.account));
  const keys = all.filter((l) => l.keyName);
  const again = accounts.some((l) => l.signedIn && l.use === "login");
  const [dialog, setDialog] = useState<{ sign?: string; key?: string }>({});
  const refused = host?.logins === false;
  // Another service's model needs that service's key, and nothing else will do.
  const service = w.model && all.find((l) => l.harnesses.some((x) => x.id === w.harness && x.model) && `${w.model}/`.startsWith(`${l.id}/`));
  return (
    <>
      {w.agent.signedOut && service && <Banner tone="needs" icon={IdCard} actions={<Button kind="primary" onClick={() => setDialog({ key: service.id })}>{service.key ? "Change the key" : "Add the key"}</Button>}>
        <p><b>There is no key for {service.name}{service.key ? " that works" : ""}.</b> <span>Store one, and this agent starts by itself. Or switch its model.</span></p>
      </Banner>}
      {w.agent.signedOut && !service && <Banner tone="needs" icon={IdCard} actions={refused ? <a className="btn" href="#/settings/hosts">Hosts</a> : <>
          {keys.length === 1 ? <Button kind={accounts.length ? "ghost" : "primary"} onClick={() => setDialog({ key: keys[0]!.id })}>Use an API key</Button>
            : keys.length > 1 && <Menu align="end" items={keys.map((l) => ({ label: l.name, run: () => setDialog({ key: l.id }) }))} trigger={(p) => <Button kind={accounts.length ? "ghost" : "primary"} {...p}>Use an API key</Button>} />}
          {accounts.map((l) => <Button key={l.id} kind="primary" onClick={() => setDialog({ sign: l.id })}>Sign in to {l.name}</Button>)}
        </>}>
        <p><b>{h.name} {again && !refused ? "needs a new sign-in" : "isn't signed in"}.</b> <span>{refused ? `Logins aren't used on ${host.name}. ${h.signIn?.how} Or let them be used there.` : accounts.length ? "Once is enough for every agent on every host. This one then starts by itself." : keys.length ? "It works with an API key." : h.signIn?.how}</span></p>
      </Banner>}
      {/* Outside of that: signing in ends what it's about, but the dialog still has something to say. */}
      {dialog.sign && <SignInDialog provider={dialog.sign} onClose={() => setDialog({})} />}
      {dialog.key && <KeyDialog provider={dialog.key} onClose={() => setDialog({})} onStored={() => {
        // For a service that isn't the harness's own, that means its model as well.
        const model = all.find((l) => l.id === dialog.key)?.harnesses.find((x) => x.id === w.harness)?.model;
        if (model) void attempt(() => rpc("workspace.model", { id: w.id, model }));
      }} />}
    </>
  );
}

/** Signed in by hand, in here. It's a waste to do that again for the next one. */
function OwnLogin({ w }: { w: Workspace }) {
  const l = useApp().logins.find((x) => x.own.includes(w.id));
  const { ownLogins = [] } = usePrefs();
  if (!l || ownLogins.includes(w.id)) return null;
  return (
    <Banner icon={IdCard} actions={<>
      <Button kind="ghost" onClick={() => setPrefs({ ownLogins: [...ownLogins, w.id].slice(-50) })}>Leave it so</Button>
      <Act run={() => attempt(() => rpc("login.adopt", { workspaceId: w.id }), "Every agent that can use it has it now, on every host")}>Use it for all agents</Act>
    </>}><p>Somebody signed in to {l.name} in here. No other agent has that login.</p></Banner>
  );
}

// ── While it doesn't run ─────────────────────────────────────────────────

function NotRunning({ w, onRemove }: { w: Workspace; onRemove(): void }) {
  useClock(1000);
  const log = useRef<HTMLPreElement>(null);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [w.progress?.log]);
  if (w.archivedAt) return <Empty title="Archived" action={<Act icon={ArchiveRestore} run={() => unarchive(w)}>Bring back</Act>}>Its files and branch are safe. Bring it back, and it can be started again.</Empty>;
  if (w.state === "unreachable") return <Empty title={<Spinner>Reconnecting</Spinner>}><p>{w.detail}</p><p className="muted">The agent goes on working in the meantime.</p></Empty>;
  if (w.state === "stopped") return <Empty title="Stopped" action={<Act kind="primary" icon={CirclePlay} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Start</Act>}>Its files and branch are safe. Start it, and the agent picks up its last conversation.</Empty>;
  if (w.state === "removing") return <Loading>Removing</Loading>;
  const building = w.progress?.steps.some((s) => s.id === "images" && s.state === "doing" && s.startedAt && Date.now() - s.startedAt > 5000);
  return (
    <div className="fill making">
      <div className="making-in">
        {w.prompt && <blockquote>{w.prompt}</blockquote>}
        <ol className="steps">{w.progress?.steps.map((s) => <StepRow key={s.id} step={s} />)}</ol>
        {building && <p className="muted">The first agent on a host waits for its images. After that this takes a second or two.</p>}
        {w.state === "error" && <div className="failure"><pre>{w.detail}</pre><div className="row"><Act kind="primary" icon={RefreshCw} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Try again</Act><Button onClick={() => void copy(`${w.detail}\n\n${w.progress?.log ?? ""}`)}>Copy details</Button><Button kind="ghost" onClick={onRemove}>Remove</Button></div></div>}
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
  const env = () => setPrefs({ panel: true, panelTab: "environment" });
  const branch = branchOf(w);
  const branchRef = branch || w.changes?.head;
  const NetIcon = { open: Globe, public: ShieldHalf, allowlist: Lock }[w.egress.mode];
  return (
    <footer className="statusbar">
      <button type="button" onClick={env} data-tip={host?.facts ? `${host.facts.engine === "podman" ? "Podman" : "Docker"} ${host.facts.engineVersion}` : undefined}><Server />{host?.name}</button>
      <button type="button" disabled={!branchRef} onClick={() => { if (branchRef) { void copy(branchRef); toast(branch ? "Copied the branch's name" : "Copied the commit"); } }} data-tip={branch ? "Copy the branch's name" : "Copy the commit"}><GitBranch />{branchStatus(w).branch}</button>
      <AgentModel w={w} trigger={(model, p) => <button type="button" data-tip={`${w.version ? `${app.harnesses.find((h) => h.id === w.harness)?.name} ${w.version}. ` : ""}Started with this model. Click to switch`} {...p}><Bot />{app.harnesses.find((h) => h.id === w.harness)?.name}, {model === "Default model" ? "default model" : model}</button>} />
      {w.audit && <button type="button" className={w.audit.ok ? "" : "bad"} onClick={env}><StatusSign tone={auditLook(w.audit).tone} />{auditLook(w.audit).label}</button>}
      <button type="button" onClick={env}><NetIcon />{NETWORK[w.egress.mode]}{blocked > 0 && <b className="warn">{blocked} blocked</b>}</button>
      {w.nested && <button type="button" onClick={env}><Box />Containers</button>}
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
  const [file, setFile] = useState<string>();
  const [port, setPort] = useState<number>();
  const [reveal, setReveal] = useState(revealed);
  useEffect(() => {
    if (!asked) return;
    if (asked.tab === "file") { setFile(asked.path); setView("files"); }
    else if (asked.tab === "port") { setPort(asked.port); setView("environment"); }
    else if (asked.tab === "changes") { if (asked.path) setReveal({ path: asked.path, n: Date.now() }); setView("changes"); }
    // There is only one terminal here.
    else setView(asked.tab === "terminal" ? "agent" : asked.tab);
  }, [asked]);
  const agent = w.terminals.findLast((t) => t.kind === "agent") ?? w.terminals.at(-1);
  const bar: View[] = ["agent", "chat", ...(w.role ? ["tasks" as const] : []), "changes"];
  const inRest = REST.includes(view);
  const More = inRest ? PHONE[view].icon : Ellipsis;
  const Rest = AGENT_VIEWS[view as ViewKind]?.View;
  return (
    <div className="phone">
      <div className="phone-body">
        {view === "agent" && (agent ? <TerminalPane key={agent.id} workspace={w.id} terminal={agent.id} shown focus={false} onFocus={() => {}} /> : <Empty action={<Act kind="primary" run={() => attempt(() => rpc("agent.launch", { id: w.id, resume: true }))}>Start the agent</Act>} />)}
        {Rest && <Guard key={view}><Rest w={w} /></Guard>}
        {view === "tasks" && <PanelBody {...panelProps} tab="tasks" />}
        {view === "changes" && <ChangesTab w={w} diff={diff} error={error} reload={reload} reveal={reveal} viewed={viewed} openFile={(p) => { setFile(p); setView("files"); }} />}
        {view === "files" && (file ? <><Button kind="ghost" icon={ChevronLeft} onClick={() => setFile(undefined)}>All files</Button><FileTab key={file} w={w} path={file} shown /></> : <div className="panel-body"><FileTree w={w} open={setFile} /></div>)}
        {view === "environment" && (port ? <><Button kind="ghost" icon={ChevronLeft} onClick={() => setPort(undefined)}>Environment</Button><Guard><Preview w={w} port={port} /></Guard></> : <PanelBody {...panelProps} tab="environment" openPort={setPort} />)}
      </div>
      {view === "agent" && <MessageBox w={w} />}
      <nav className="phone-nav" aria-label="Of this agent">
        {bar.map((id) => { const { label, icon: Icon } = PHONE[id]; return <button key={id} type="button" aria-current={view === id} onClick={() => setView(id)}><Icon />{id === "changes" && w.changes?.files ? `${label} ${w.changes.files}` : label}</button>; })}
        <Menu align="end" trigger={(p) => <button type="button" aria-current={inRest} {...p}><More />{inRest ? PHONE[view].label : "More"}</button>} items={REST.map((id): Item => ({ label: PHONE[id].label, icon: PHONE[id].icon, checked: view === id, run: () => setView(id) }))} />
      </nav>
    </div>
  );
}
