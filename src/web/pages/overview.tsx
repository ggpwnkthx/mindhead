/** What is going on, each count a way into its list, the box for the next task, and then who is at it. What needs somebody isn't said a second time here: that is the Inbox. */

import { Plus } from "lucide-react";
import { tally } from "../attention.ts";
import { filterOf, inboxOf } from "../inbox.ts";
import { newAgent } from "../nav.ts";
import { type AgentFilter, pathOf, projectPath } from "../route.ts";
import { StartBox } from "../start.tsx";
import { hostLook, type Tone } from "../status.ts";
import { plural, progress, statusOf, useApp, useClock, useNarrow, useSeen } from "../store.ts";
import { Button, Header, Hint, Level, List, ListRow, Page, StatusBadge, StatusSign } from "../ui.tsx";
import { UsageWatch } from "../usage.tsx";
import { AgentsTable } from "./agents.tsx";
import { Welcome } from "./welcome.tsx";
import "./overview.css";

export function Overview() {
  const app = useApp();
  const seen = useSeen();
  const narrow = useNarrow();
  useClock();
  if (!app.projects.length) return <Welcome />;
  const all = app.workspaces.filter((w) => !w.archivedAt).map((w) => ({ w, status: statusOf(w, seen[w.id]) }));
  const under = (filter: AgentFilter) => all.filter((x) => filterOf(x.w, x.status) === filter).map((x) => x.w);
  const { needs } = inboxOf(app, seen);
  const waiting = needs.length;
  const working = under("working");
  const agents = (filter: AgentFilter) => `#${pathOf({ page: "agents", filter })}`;
  const counts: { n: number; label: string; tone: Tone; href: string }[] = [
    { n: waiting, label: waiting === 1 ? "needs you" : "need you", tone: waiting ? "needs" : "ready", href: "#/inbox" },
    { n: working.length, label: "at work", tone: "working", href: agents("working") },
    { n: under("finished").length, label: "finished", tone: "done", href: agents("finished") },
    { n: under("idle").length, label: "idle", tone: "ready", href: agents("idle") },
  ];
  // A host that agents are on is in the Inbox already.
  const inInbox = new Set(needs.flatMap((e) => (e.kind === "host" ? [e.host.id] : [])));
  const hosts = app.hosts.filter((h) => h.state !== "online" && !inInbox.has(h.id));
  return (
    <Level header={<Header title="Overview"><Button icon={Plus} className="can-shrink" aria-label="New agent" onClick={() => newAgent()}><span>New agent</span></Button></Header>}>
      <Page wide>
        {/* A part of its own, so that the keyboard comes here first. */}
        <nav className="tiles" aria-label="How things stand" data-part="counts">{counts.map((c) => <a key={c.label} href={c.href}><StatusSign tone={c.tone} /><b>{c.n}</b> {c.label}</a>)}</nav>
        <StartBox autoFocus={!waiting && !narrow} />
        <section>
          <div className="overview-title"><h2>At work</h2><a href="#/agents">All agents</a></div>
          <AgentsTable agents={working} hide={["harness", "host"]} empty={<Hint>{all.length ? "Nobody is at work right now." : "Give an agent its first task."}</Hint>} />
        </section>
        <section className="overview-projects"><h2>Projects</h2>
          <List>{app.projects.map((p) => {
            const mine = all.filter((x) => x.w.projectId === p.id);
            const stand = tally(mine.map((x) => x.status));
            const done = progress(p.id);
            return <ListRow key={p.id} href={`#${projectPath(p.id)}`} title={p.name} note={<>
              <span className="overview-tally">{stand.map((t) => <span key={t.tone} data-tip={t.label}><StatusBadge look={t}>{t.n}<span className="visually-hidden">{t.label.slice(String(t.n).length)}</span></StatusBadge></span>)}</span>
              <span className="overview-goal">{done ? `Orchestrator: ${done}` : stand.length ? "" : plural(mine.length, "agent")}</span>
            </>} />;
          })}</List>
        </section>
        <section className="watching"><h2>Worth watching</h2>
          <List>
            <UsageWatch />
            {hosts.map((h) => <ListRow key={h.id} href="#/hosts" look={hostLook(h)} title={h.name} note={h.error ?? hostLook(h).label} />)}
          </List>
        </section>
      </Page>
    </Level>
  );
}
