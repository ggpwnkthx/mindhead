/** What is going on, each count a way into its list, and the box for the next task. */

import { Plus } from "lucide-react";
import { filterOf, inboxOf } from "../inbox.ts";
import { tally } from "../attention.ts";
import { newAgent } from "../nav.ts";
import { type AgentFilter, pathOf, projectPath } from "../route.ts";
import { StartBox } from "../start.tsx";
import { hostLook, loginLook, loginTrouble, type Tone } from "../status.ts";
import { plural, progress, statusOf, useApp, useClock, useSeen } from "../store.ts";
import { Button, Header, Hint, Level, List, ListRow, Page, StatusBadge, StatusSign } from "../ui.tsx";
import { UsageWatch } from "../usage.tsx";
import { AgentsTable } from "./agents.tsx";
import { Welcome } from "./welcome.tsx";
import "./overview.css";

export function Overview() {
  const app = useApp();
  const seen = useSeen();
  useClock();
  if (!app.projects.length) return <Welcome />;
  const all = app.workspaces.filter((w) => !w.archivedAt).map((w) => ({ w, status: statusOf(w, seen[w.id]) }));
  const under = (filter: AgentFilter) => all.filter((x) => filterOf(x.w, x.status) === filter).map((x) => x.w);
  const waiting = inboxOf(app, seen).needs.length;
  const working = under("working");
  const counts: { n: number; label: string; tone: Tone; href: string }[] = [
    { n: waiting, label: waiting === 1 ? "needs you" : "need you", tone: waiting ? "needs" : "ready", href: "#/inbox" },
    { n: working.length, label: "at work", tone: "working", href: `#${pathOf({ page: "agents", filter: "working" })}` },
    { n: under("finished").length, label: "finished", tone: "done", href: `#${pathOf({ page: "agents", filter: "finished" })}` },
    { n: under("idle").length, label: "idle", tone: "ready", href: `#${pathOf({ page: "agents", filter: "idle" })}` },
  ];
  const hosts = app.hosts.filter((h) => h.state !== "online");
  const logins = app.logins.filter(loginTrouble);
  return (
    <Level header={<Header title="Overview"><Button icon={Plus} onClick={() => newAgent()}>New agent</Button></Header>}>
      <Page wide>
        <nav className="tiles" aria-label="How things stand">{counts.map((c) => <a key={c.label} href={c.href}><StatusSign tone={c.tone} /><b>{c.n}</b> {c.label}</a>)}</nav>
        <StartBox autoFocus={!waiting} />
        <section><h2>At work</h2>
          <AgentsTable agents={working} empty={<Hint>{all.length ? "Nobody is at work right now." : "Give an agent its first task."}</Hint>} />
        </section>
        <section><h2>Projects</h2>
          <List>{app.projects.map((p) => {
            const mine = all.filter((x) => x.w.projectId === p.id);
            return <ListRow key={p.id} href={`#${projectPath(p.id)}`} title={p.name} note={progress(p.id) || plural(mine.length, "agent")} side={tally(mine.map((x) => x.status)).map((t) => <StatusBadge key={t.tone} look={t} />)} />;
          })}</List>
        </section>
        <section className="watching"><h2>Worth watching</h2>
          <List>
            <UsageWatch />
            {logins.map((l) => <ListRow key={l.id} href="#/settings/logins" look={loginLook(l)} title={l.name} note={loginTrouble(l)} />)}
            {hosts.map((h) => <ListRow key={h.id} href="#/hosts" look={hostLook(h)} title={h.name} note={h.error ?? hostLook(h).label} />)}
          </List>
        </section>
      </Page>
    </Level>
  );
}
