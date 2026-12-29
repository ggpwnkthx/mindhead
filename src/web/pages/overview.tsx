/** What is going on, at a glance: the counts, a card for each project, the room that is left, and the box for the next task. What needs somebody is only pointed at here; it is answered in the Inbox. What is counted and in which order is in ../overview.ts. */

import { Plus } from "lucide-react";
import { useId } from "react";
import { plain } from "../../core/untrusted.ts";
import { Counts } from "../changes.tsx";
import { newAgent } from "../nav.ts";
import { type AgentTile, countsOf, type Holdup, moreWords, type PlanBar, type ProjectCard, projectsOf, roomOf } from "../overview.ts";
import { restartChanges } from "../restart.tsx";
import { projectPath, workspacePath } from "../route.ts";
import { StartBox } from "../start.tsx";
import { failedStarts, hostLook, testLook, workspaceLook } from "../status.ts";
import { ago, plural, titleOf, useApp, useClock, useSeen } from "../store.ts";
import { Badge, Button, Header, Hint, Level, List, ListRow, Page, StatusBadge, StatusDot, StatusSign } from "../ui.tsx";
import { SignalBadge } from "../ui/task-signals.tsx";
import { PlanRoom } from "../usage.tsx";
import { Welcome } from "./welcome.tsx";
import "./overview.css";

export function Overview() {
  const app = useApp();
  const seen = useSeen();
  useClock();
  if (!app.projects.length) return <Welcome />;
  const { cards, quiet } = projectsOf(app, seen);
  const room = roomOf(app);
  return (
    <Level className="overview" header={<Header title="Overview"><Button icon={Plus} className="can-shrink" aria-label="New agent" onClick={() => newAgent()}><span>New agent</span></Button></Header>}>
      <Page wide>
        {/* A part of its own, so that the keyboard comes here first. */}
        <nav className="tiles" aria-label="How things stand" data-part="counts">{countsOf(app, seen).map((c) => <a key={c.href} href={c.href}><StatusSign tone={c.tone} /><b>{c.n}</b> {c.label}</a>)}</nav>
        <section className="overview-projects" aria-label="Projects" data-part="projects">
          {cards.map((c) => <CardOf key={c.project.id} card={c} />)}
          {!cards.length && <Hint>{app.workspaces.some((w) => !w.archivedAt) ? "Nobody is at work right now." : "Give an agent its first task."}</Hint>}
          {quiet.length > 0 && <List>{quiet.map(({ project: p, words }) => <ListRow key={p.id} href={`#${projectPath(p.id)}`} title={p.name} note={words} />)}</List>}
        </section>
        <section className="overview-room" aria-label="Room" data-part="room"><h2>Room</h2>
          <ul>
            {room.plans.map((u) => <li key={u.provider}><PlanRoom u={u} /></li>)}
            {room.hosts.map(({ host: h, agents }) => {
              const look = hostLook(h);
              const failed = failedStarts(h);
              const name = plain(h.name, 120);
              return <li key={h.id}><a className="room-cell" href="#/settings/hosts" data-tone={h.state === "offline" ? look.tone : undefined}>
                <span className="room-name"><StatusDot look={look} quiet /><b title={name}>{name}</b><span className="room-value">{look.label}</span></span>
                <small>{plural(agents, "agent")}</small>
                {failed && <small title={failed}>{failed}</small>}
              </a></li>;
            })}
          </ul>
        </section>
        <div data-part="task"><StartBox folded autoFocus={false} /></div>
      </Page>
    </Level>
  );
}

function CardOf({ card: c }: { card: ProjectCard }) {
  const id = useId();
  const { project: p, lead, plan } = c;
  // Without a plan to measure there is no bar, and the orchestrator needs no row of its own.
  const tiles = lead && !plan?.total ? [lead, ...c.agents] : c.agents;
  const needs = c.tally.some((t) => t.tone === "needs");
  return (
    <article className="overview-card" aria-labelledby={id} data-tone={needs ? "needs" : undefined}>
      <header>
        <h2 id={id}><a href={`#${projectPath(p.id, "board")}`} title={p.name}>{p.name}</a></h2>
        <span className="overview-tally">{c.tally.map((t) => <StatusBadge key={t.tone} look={t} />)}</span>
        {plan && !plan.total && <span className="muted small">{plan.words}</span>}
      </header>
      {!!plan?.total && <div className="overview-goal">
        {lead && <Tile tile={lead} />}
        <Plan plan={plan} projectId={p.id} />
      </div>}
      {tiles.length > 0 && <ul className="overview-agents" aria-label={`Agents of ${p.name}`}>{tiles.map((t) => <li key={t.w.id}><Tile tile={t} /></li>)}</ul>}
      {(c.holdups.length > 0 || c.more.n > 0) && <footer>
        {c.holdups.length > 0 && <Holdups holdups={c.holdups} more={c.moreHoldups} projectId={p.id} />}
        {c.more.n > 0 && <a className="overview-more" href={`#${projectPath(p.id)}`} aria-label={`${moreWords(c.more, !tiles.length)} in ${p.name}`}>{moreWords(c.more, !tiles.length)}</a>}
      </footer>}
    </article>
  );
}

/** One agent. All of it is the link to the agent, but for the way to the Inbox. */
function Tile({ tile: { w, status, doing, signals, entry } }: { tile: AgentTile }) {
  const app = useApp();
  const tests = w.tests && testLook(w.tests.state);
  return (
    <div className={`agent-tile ${w.role ? "plans" : ""}`}>
      <a href={`#${workspacePath(w.id)}`} title={doing}>
        <span className="agent-tile-name">
          <StatusDot look={workspaceLook(status)} /><b>{titleOf(w)}</b>
          <SignalBadge lines={signals} />
          {w.state === "running" && <time dateTime={new Date(w.agent.since).toISOString()}>{ago(w.agent.since)}</time>}
        </span>
        <span className="agent-tile-doing">
          <span>{doing}</span>
          {w.restartPending && <Badge tip={restartChanges(app, w)}>Restarts after this turn</Badge>}
          {!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}
          {tests && <span className="agent-tile-tests">Tests <StatusDot look={tests} /></span>}
        </span>
      </a>
      {entry && <a className="btn" href={entry.href} aria-label={`${entry.label}: ${titleOf(w)}`}>{entry.label}</a>}
    </div>
  );
}

/** How far the plan is. Each part of the bar has its sign and a pattern, so nobody needs the colours. */
function Plan({ plan, projectId }: { plan: PlanBar; projectId: string }) {
  return (
    <a className="overview-plan" href={`#${projectPath(projectId, "graph")}`}>
      <span className="plan-bar" role="img" aria-label={plan.words}>{plan.segments.map((s) => <i key={s.state} data-tone={s.tone} style={{ flexGrow: s.n }}><StatusSign tone={s.tone} size={12} /></i>)}</span>
      <span className="plan-words" aria-hidden="true"><b>{plan.done} of {plural(plan.total, "task")} done</b>{plan.segments.filter((s) => s.state !== "done").map((s) => <span key={s.state}><StatusSign tone={s.tone} size={12} />{s.n} {s.label}</span>)}</span>
    </a>
  );
}

function Holdups({ holdups, more, projectId }: { holdups: Holdup[]; more: number; projectId: string }) {
  return <ul className="overview-holdups" aria-label="What holds it up">
    {holdups.map((h) => <li key={h.key}><a href={h.href} title={h.text}><StatusSign tone={h.tone} size={12} /><span>{h.text}</span></a></li>)}
    {more > 0 && <li><a href={`#${projectPath(projectId, "graph")}`}>and {more} more</a></li>}
  </ul>;
}
