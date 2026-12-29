/** One agent: what it is, what it needs, and its tabs, which are always in the same place. */

import { Archive, ArchiveRestore, CirclePlay, Ellipsis, GitBranch, PanelLeft, Play, RefreshCw, Server, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { signalLines, signalsOf } from "../../shared/signals.ts";
import type { PromptTemplate, SearchHit, Workspace } from "../../shared/types.ts";
import { NET_ICON, networkName } from "../agent-settings.tsx";
import { canOnlyRead, needsOf, type Next, nextStep, type Step } from "../attention.ts";
import { openTab, useVisit } from "../nav.ts";
import { type Order, useOrders } from "../orders.ts";
import { putAway, unarchive } from "../organize.tsx";
import { branchOf, branchStatus } from "../repo.ts";
import { RestartBar } from "../restart.tsx";
import { AGENT_TABS, type AgentTab, projectPath, type Route, saidIn, workspacePath } from "../route.ts";
import { ConversationSearch, type Left, PassageTab, placeOf, useLeft, whyNot } from "../search.tsx";
import { PhoneBar } from "../shell/nav.tsx";
import { SendTemplate } from "../snippets.tsx";
import { auditLook, pullLook, workspaceLook } from "../status.ts";
import { attempt, go, markSeen, progress, rpc, setPrefs, since, statusOf, titleOf, toast, useApp, useAtLeast, useClock, useNarrow, usePrefs, useSeen } from "../store.ts";
import { TurnFact } from "../timers.tsx";
import { Act, Button, copy, Dialog, Empty, Guard, Header, IconButton, isMod, keyName, Menu, PullIcon, Resizer, shortcut, StatusSign, Tabs } from "../ui.tsx";
import { RightNow } from "../ui/right-now.tsx";
import { SignalList } from "../ui/task-signals.tsx";
import { AGENT_TAB } from "../views.ts";
import { AskBar } from "./ask-bar.tsx";
import { whenBack } from "./away.tsx";
import { HarnessModel } from "./composer.tsx";
import { Conversation } from "./conversation.tsx";
import { useBlocked } from "./environment.tsx";
import { type TabProps, useRepo } from "./kit.ts";
import { startTip } from "./lined.tsx";
import { useAgentMenu } from "./menu.tsx";
import { startShell } from "./shell.tsx";
import "./page.css";

/** From this width on there is room for the conversation beside another tab, and from the second it is there at first. */
const ROOM = 1100;
const MUCH_ROOM = 1440;
/** As narrow as the conversation gets, and what the other tab keeps. */
const NARROWEST = 340;
const OTHER = 440;

export function AgentPage({ w, route }: { w: Workspace; route: Extract<Route, { page: "workspace" }> }) {
  const app = useApp();
  const narrow = useNarrow();
  const seen = useSeen();
  const prefs = usePrefs();
  const visit = useVisit();
  const repo = useRepo(w);
  const blocked = useBlocked(w);
  const menu = useAgentMenu();
  const page = useRef<HTMLElement>(null);
  const left = useRef<HTMLElement>(null);
  const status = statusOf(w, seen[w.id]);
  const running = w.state === "running";
  // Only an orchestrator has tasks. For another one that address is the first tab.
  const tabs = AGENT_TABS.filter((t) => t !== "tasks" || w.role);
  const tab: AgentTab = tabs.includes(route.tab) ? route.tab : "conversation";
  const room = useAtLeast(ROOM);
  const much = useAtLeast(MUCH_ROOM);
  const beside = prefs.beside ?? much;
  const both = room && beside && tab !== "conversation";

  // Looked at means looked at: with the window in front.
  useEffect(() => {
    const look = () => { if (document.hasFocus()) markSeen(w.id); };
    look();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [w.id, w.agent.since, w.agent.state]);

  const goesToMessage = route.reading === "chat" && !!saidIn(route.rest);
  // The keyboard goes to the answer, which takes it by itself, or else to the message, or to the terminal. So it does
  // when it was in something that is no longer there. A message link leaves focus to Chat.
  useEffect(() => {
    if (narrow || goesToMessage) return;
    const timer = setTimeout(() => {
      const now = document.activeElement;
      if (now && now !== document.body && !now.closest('[data-part="nav"]')) return;
      (page.current?.querySelector<HTMLElement>(".say textarea") ?? page.current?.querySelector<HTMLElement>(".xterm-helper-textarea") ?? page.current?.querySelector<HTMLElement>(".agent-tabs [aria-current]"))?.focus();
    });
    return () => clearTimeout(timer);
  }, [w.id, tab, both, running, goesToMessage]);

  const [finding, setFinding] = useState<true | Left>();
  useLeft(w.id, setFinding);
  const [sending, setSending] = useState<PromptTemplate>();
  /** What can't be shown in its place, and why. */
  const [passage, setPassage] = useState<{ hit: SearchHit; why: string }>();
  const led = useRef<SearchHit>(undefined);
  /** The address leads to its place. On a terminal its pane takes the order as soon as it can, and the chat says if it doesn't have it. */
  const show = (hit: SearchHit, words: string): boolean => {
    const there = placeOf(w, hit, words);
    setPassage(there ? undefined : { hit, why: whyNot(w, hit) });
    led.current = hit;
    return !(there && hit.find);
  };
  const unshown = (at: number, why: string) => {
    // A link that was kept has no hit to show instead.
    if (led.current?.at === at) setPassage({ hit: led.current, why });
    else toast(why, { bad: true });
  };
  const endFind = () => { setFinding(undefined); setPassage(undefined); };
  const screen = running && w.terminals.some((t) => t.kind === "agent") ? () => { endFind(); openTab(w.id, { tab: "agent" }); } : undefined;
  const shownPassage = passage && <PassageTab {...passage} onTerminal={screen} />;
  useOrders(w.id, (o: Order) => {
    switch (o.do) {
      case "rename": case "update": case "stop": case "remove": menu.ask(o.do, w); return true;
      case "find": setFinding(true); return true;
      case "template": setSending(app.templates.find((t) => t.id === o.template)); return true;
      case "show": return show(o.hit, o.words);
      case "unshown": unshown(o.at, o.why); return true;
      // The bar takes "answer", and the shells take "command".
      default: return false;
    }
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mine = (run: () => void) => shortcut(e, run);
      if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && e.code === "Backquote" && running) return mine(() => (w.terminals.some((t) => t.kind === "shell") ? go(workspacePath(w.id, "shell")) : void startShell(w)));
      if (!isMod(e)) return;
      if (e.code === "KeyG") mine(() => go(workspacePath(w.id, tab === "changes" ? "conversation" : "changes")));
      else if (e.code === "Backslash" && room) mine(() => setPrefs({ beside: !beside }));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const next = nextStep(app, w, status, { reviewed: !!repo.diff?.files.length && repo.diff.files.every(repo.viewed.has), unpublished: repo.unpublished });
  // What comes next may be the work's, which is under Changes. Then there is still its pull request to go to.
  const life: Next | undefined = next && LIFE[next.step] ? next : w.pr && running ? { step: "pull", label: `#${w.pr.number}`, quiet: true } : undefined;
  const props: TabProps = { w, rest: tab === route.tab ? route.rest : [], visit, repo, blocked };
  const about = AGENT_TAB[tab];
  const items = tabs.map((value) => { const { label, icon, count } = AGENT_TAB[value]; const c = count?.(props); return { value, label, icon, count: c?.n, tone: c?.tone, href: `#${workspacePath(w.id, value)}` }; });
  const { View } = about;
  return (
    <main className="level agent" ref={page}>
      <Header
        back={narrow ? { href: "#/agents", label: "All agents" } : undefined} up={{ href: "#/agents", label: "Agents" }}
        look={w.archivedAt ? { tone: "stopped", label: "Archived" } : workspaceLook(status)} title={titleOf(w)} tip={w.prompt}
        note={w.archivedAt ? "Archived" : running && w.role && progress(w.projectId) && status !== "waiting" ? progress(w.projectId) : running && w.agent.state !== "none" ? since(status, w.agent.since) : workspaceLook(status).label}
      >
        {life && <NextButton w={w} next={life} icon={LIFE[life.step]!} />}
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="Everything else" {...p} />} items={menu.items(w)} />
      </Header>
      {!narrow && <Facts w={w} blocked={blocked.list.length} />}
      <RightNow w={w} waitingForAnswer={needsOf(app, w).some((need) => need.kind === "question")} />
      {running && <TaskSignals w={w} />}
      <RestartBar w={w} again={() => menu.ask("restart", w)} />
      <AskBar w={w} talking={tab === "conversation"} />
      {!narrow && (
        <div className="agent-tabs">
          <Tabs label={`Of ${titleOf(w)}`} value={tab} items={items.map(({ icon: _, ...t }) => t)} />
          {room && <Button kind="ghost" icon={PanelLeft} aria-pressed={beside} data-tip={`Keep the conversation beside the other tabs  ${keyName("\\")}`} onClick={() => setPrefs({ beside: !beside })}>Beside</Button>}
        </div>
      )}
      <div className="agent-body" style={both ? { gridTemplateColumns: `clamp(${NARROWEST}px, ${prefs.besideWidth}px, 100% - ${OTHER}px) 1px minmax(0, 1fr)` } : undefined}>
        {/* The same one, whether it has the page for itself or not, so that it stays as it was read. */}
        {(both || tab === "conversation") && <section key="conversation" ref={left} aria-label="Conversation"><Guard><Conversation w={w} /></Guard></section>}
        {both && <Resizer key="line" dir="row" label="Resize the conversation" onDrag={(px) => setPrefs({ besideWidth: Math.max(NARROWEST, (left.current?.offsetWidth ?? prefs.besideWidth) + px) })} />}
        {tab !== "conversation" && <section key={tab} aria-label={about.label} data-part="content">
          {running || (about.away && (canOnlyRead(w) || tab === "tasks")) ? <Guard><View {...props} /></Guard> : <Empty icon={about.icon} title={about.label}>{whenBack(w)}</Empty>}
        </section>}
      </div>
      {narrow && <PhoneBar label="Of this agent" here={tab} items={items} />}
      {menu.dialog}
      {sending && <SendTemplate w={w} template={sending} onClose={() => setSending(undefined)} />}
      {passage && !finding && <Dialog title="What was said" onClose={() => setPassage(undefined)}>{shownPassage}</Dialog>}
      {finding && <Dialog size="top" label="Search conversations" onClose={endFind}><div className="palette"><ConversationSearch workspaceId={w.id} left={finding === true ? undefined : finding} onClose={endFind}>{shownPassage}</ConversationSearch></div></Dialog>}
    </main>
  );
}

function TaskSignals({ w }: { w: Workspace }) {
  useClock();
  const { tasks } = useApp();
  const task = tasks.find((t) => t.workspaceId === w.id && t.state === "running");
  const lines = task ? signalLines(signalsOf(task, w, tasks)) : [];
  return lines.length > 0 ? <div className="agent-signals"><SignalList lines={lines} /></div> : null;
}

/** What the header offers: only what comes next in the life of the agent itself. Answering is in the bar, and the work is under Changes. */
const LIFE: Partial<Record<Step, LucideIcon>> = { bringBack: ArchiveRestore, start: CirclePlay, retry: RefreshCw, resume: Play, host: Server, pull: GitBranch, archive: Archive };

function NextButton({ w, next: { step, label, quiet }, icon }: { w: Workspace; next: Next; icon: LucideIcon }) {
  const { forges, queued } = useApp();
  const forge = forges[w.projectId];
  if (step === "pull" && w.pr) return <Button onClick={() => window.open(w.pr!.url, "_blank", "noreferrer")} data-tip={`Open the ${forge?.pr ?? "pull request"} on ${forge?.name ?? "its page"}. It is ${pullLook(w.pr).label.toLowerCase()}`}><PullIcon pr={w.pr} />{label}</Button>;
  if (step === "host") return <a className="btn" href="#/settings/hosts"><Server />{label}</a>;
  const run = () => step === "bringBack" ? unarchive(w) : step === "archive" ? putAway([w]) : step === "resume" ? attempt(() => rpc("agent.launch", { id: w.id, resume: true })) : attempt(() => rpc("workspace.start", { id: w.id }));
  const tip = step === "start" || step === "retry" ? startTip(queued[w.id]) : undefined;
  return <Act kind={quiet ? "plain" : "primary"} icon={icon} run={run} {...(tip ? { "data-tip": tip, "aria-description": tip } : {})}>{label}</Act>;
}

/** Where it runs and with what, in one line. Each leads to where it can be changed. */
function Facts({ w, blocked }: { w: Workspace; blocked: number }) {
  const app = useApp();
  const host = app.hosts.find((h) => h.id === w.hostId);
  const project = app.projects.find((p) => p.id === w.projectId);
  const env = `#${workspacePath(w.id, "environment")}`;
  const branch = branchOf(w);
  const ref = branch || w.changes?.head;
  const NetIcon = NET_ICON[w.egress.mode];
  return (
    <div className="fact-line">
      {project && <a href={`#${projectPath(project.id)}`}>{project.name}</a>}
      <a href={env} data-tip={host?.facts ? `${host.facts.engine === "podman" ? "Podman" : "Docker"} ${host.facts.engineVersion}` : undefined}><Server />{host?.name}</a>
      <button type="button" disabled={!ref} onClick={() => { if (ref) { void copy(ref); toast(branch ? "Copied the branch's name" : "Copied the commit"); } }} data-tip={branch ? "Copy the branch's name" : "Copy the commit"}><GitBranch /><span>{branchStatus(w).branch}</span></button>
      <a href={env}><NetIcon />{networkName(w.egress.mode)}{blocked > 0 && <b className="warn">{blocked} blocked</b>}</a>
      {w.audit && <a href={env} className={w.audit.ok ? "" : "bad"}><StatusSign tone={auditLook(w.audit).tone} size={12} />{auditLook(w.audit).label}</a>}
      {/* While it runs that is beside its message box. The box of one that doesn't only lines up messages. */}
      {w.state !== "running" && <HarnessModel w={w} />}
      <TurnFact w={w} />
    </div>
  );
}
