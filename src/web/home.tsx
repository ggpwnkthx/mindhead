/** Where a supervisor starts: what needs them, who is at work, what has finished, and the way into each project. */

import { ArrowRight, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Workspace } from "../shared/types.ts";
import { type Need, needsOf, openItems, statusIn, tally } from "./attention.ts";
import { Counts } from "./changes.tsx";
import { SignInDialog } from "./logins.tsx";
import { newAgent } from "./nav.ts";
import { keyOf, lineOf, NeedItem, Report, useSignIn } from "./needs.tsx";
import { PROJECT_VIEWS, projectPath, workspacePath } from "./route.ts";
import { hostLook, loginLook, loginTrouble, workspaceLook, type Status } from "./status.ts";
import { ago, attempt, bytes, fullTitle, plural, rpc, useApp, useClock, useSeen } from "./store.ts";
import { AddProject } from "./settings.tsx";
import { StartBox } from "./start.tsx";
import { Act, Banner, Button, Header, Hint, Level, List, ListRow, Page, PageHead, StatusBadge, StatusIcon } from "./ui.tsx";
import { PROJECT_PAGES } from "./views.ts";
import "./home.css";

/** As many as one takes in at a glance. The rest is one press away. */
const FEW = 6;

export function Home() {
  const app = useApp();
  const seen = useSeen();
  const [signIn, dialog] = useSignIn();
  useClock();
  if (!app.projects.length) return <Welcome />;
  // One that is put away is out of all of this, its open questions included.
  const all = app.workspaces.filter((w) => !w.archivedAt).map((w) => ({ w, status: statusIn(app, w, seen[w.id]) })).toSorted((a, b) => b.w.agent.since - a.w.agent.since);
  const which = (...of: Status[]) => all.filter((x) => of.includes(x.status));
  // Questions and the like before what went wrong: an answer is quick, and somebody goes on at once.
  const wrong = (n: Need) => Number(n.kind === "failed" || n.kind === "setup");
  const waiting = app.workspaces.flatMap((w) => needsOf(app, w).map((need) => ({ w, need }))).toSorted((a, b) => wrong(a.need) - wrong(b.need));
  const logins = app.logins.flatMap((l) => { const trouble = loginTrouble(l); return trouble ? [{ ...l, trouble }] : []; });
  const reports = all.flatMap(({ w }) => openItems(app, w).filter((i) => i.kind === "report").map((item) => ({ w, item })));
  const running = which("working", "building", "held", "lost");
  // News first, and then what was seen already.
  const finished = [...which("done"), ...which("ready")].filter(({ w }) => w.agent.message && !reports.some((r) => r.w === w));
  const calm = !waiting.length && !logins.length;
  return (
    <Level className="home" header={<Header title="Home" note={calm ? all.length ? "Nothing needs you" : "Give an agent its first task" : undefined}>
      {tally(all.map((x) => x.status)).map((t) => <StatusBadge key={t.tone} look={t} />)}
      <Button icon={Plus} onClick={() => newAgent()}>New agent</Button>
    </Header>}>
      <Page>
        {/* What waits goes first, and the box for the next task keeps its place in the page below it: something new above must not cost what is typed there. */}
        {!calm && (
          <section><h2>Needs you</h2>
            <div className="asks">
              {waiting.map(({ w, need }) => <NeedItem key={`${w.id} ${keyOf(need)}`} w={w} who={w} need={need} signIn={signIn} />)}
              {logins.map((l) => <Banner key={l.id} tone="needs" look={loginLook(l)} href="#/settings/logins" actions={<ArrowRight />}><p><span className="waits-who">{l.name}</span><b>{loginLook(l).label}</b><span>{l.trouble}</span></p></Banner>)}
            </div>
          </section>
        )}
        <StartBox autoFocus={calm} />
        <Agents title="At work" list={running} empty={all.length ? "Nobody is at work right now." : undefined} />
        {(finished.length > 0 || reports.length > 0) && <Agents title="Finished" list={finished}>
          {reports.length > 0 && <div className="asks">{reports.map(({ w, item }) => <Report key={item.id} item={item} who={w} />)}</div>}
        </Agents>}
        <section><h2>Projects</h2>
          <List>{app.projects.map((p) => {
            const mine = all.filter((x) => x.w.projectId === p.id);
            return <ListRow key={p.id} title={p.name} note={plural(mine.length, "agent")} side={<>
              {tally(mine.map((x) => x.status)).map((t) => <StatusBadge key={t.tone} look={t} />)}
              <nav className="project-links" aria-label={`Pages of ${p.name}`}>{PROJECT_VIEWS.map((v) => { const { icon: Icon, label, note } = PROJECT_PAGES[v]; return <a key={v} className="icon-btn" href={`#${projectPath(p.id, v)}`} aria-label={`${label} of ${p.name}`} data-tip={`${label}: ${note.charAt(0).toLowerCase()}${note.slice(1)}`}><Icon /></a>; })}</nav>
            </>} />;
          })}</List>
        </section>
        <section><h2>Hosts</h2>
          <List>{app.hosts.map((h) => {
            const count = app.workspaces.filter((w) => w.hostId === h.id && w.state === "running").length;
            return <ListRow key={h.id} href="#/settings/hosts" look={hostLook(h)} title={h.name} note={h.state === "online" ? `${h.facts!.engine === "podman" ? "Podman" : "Docker"}, ${h.facts!.cpus} CPUs, ${bytes(h.facts!.memoryBytes)}` : hostLook(h).label} side={count > 0 && <span className="muted">{plural(count, "agent")}</span>} />;
          })}</List>
        </section>
        {dialog}
      </Page>
    </Level>
  );
}

function Agents({ title, list, empty, children }: { title: string; list: { w: Workspace; status: Status }[]; empty?: string; children?: ReactNode }) {
  const app = useApp();
  const [whole, setWhole] = useState(false);
  if (!list.length && !children && !empty) return null;
  return (
    <section><h2>{title}</h2>
      {children}
      {!list.length && !children && <Hint>{empty}</Hint>}
      <List>{(whole ? list : list.slice(0, FEW)).map(({ w, status }) => {
        const project = app.projects.find((p) => p.id === w.projectId)?.name;
        return <ListRow key={w.id} href={`#${workspacePath(w.id)}`} look={workspaceLook(status)} title={fullTitle(w)} note={lineOf(app, w, status)} side={<>{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}<span className="of-project-name">{project}</span><time>{w.state === "running" ? ago(w.agent.since) : ""}</time></>} />;
      })}</List>
      {list.length > FEW && <Button kind="ghost" className="all" aria-expanded={whole} onClick={() => setWhole(!whole)}>{whole ? "Show fewer" : `Show all ${list.length}`}</Button>}
    </section>
  );
}

function Welcome() {
  const app = useApp();
  const [signIn, setSignIn] = useState<string>();
  const signedIn = app.logins.filter((l) => l.signedIn || l.key);
  const online = app.hosts.find((h) => h.state === "online");
  const trying = app.hosts.some((h) => h.state === "connecting");
  const trouble = app.hosts.find((h) => h.error);
  return (
    <main className="home">
      <Page><div className="welcome">
        <PageHead title="Set up Mindhead">Four steps, and the first agent is at work. Every agent gets a container of its own.</PageHead>
        <ol>
          <li>
            <StatusIcon look={online ? hostLook(online) : trying ? hostLook({ state: "connecting" }) : hostLook({ state: "offline" })} />
            <div><h3>{online ? `${online.facts!.engine === "podman" ? "Podman" : "Docker"} is ready` : trying ? "Looking for Podman or Docker" : "No container engine answers"}</h3>
              {online ? <p>{online.facts!.nesting.ok ? "Agents can run containers of their own, too." : `Agents can't run containers of their own here: ${online.facts!.nesting.reason}`}</p> : !trying && <><p>{trouble?.error}</p><div className="row"><Act run={() => attempt(() => rpc("host.probe", { id: "local" }))}>Look again</Act><a className="btn ghost" href="#/settings/hosts">Use another machine</a></div></>}</div>
          </li>
          <li>
            {signedIn.length ? <StatusIcon look={loginLook(signedIn[0]!)} /> : <span className="n">2</span>}
            <div><h3>{signedIn.length ? `Signed in to ${signedIn.map((l) => l.name).join(", ")}` : "Sign in"}</h3><p>Once each, for every agent on every host. Mindhead keeps the logins on this machine and hands out copies.</p>
              <div className="row">{app.logins.filter((l) => ["anthropic", "openai", "github"].includes(l.id) && !l.signedIn && l.ways.length).map((l) => <Button key={l.id} disabled={!online} onClick={() => setSignIn(l.id)}>{l.name}</Button>)}<a className="btn ghost" href="#/settings/logins">Others, or an API key</a></div></div>
          </li>
          <li>
            <span className="n">3</span>
            <div><h3>Add a project</h3><p>A git URL, or a folder on this machine. Agents work on copies; your folder isn't touched.</p>
              <AddProject /></div>
          </li>
          <li><span className="n">4</span><div><h3>Give an agent a task</h3><p>The box for it is here once there is a project.</p></div></li>
        </ol>
        {signIn && <SignInDialog provider={signIn} onClose={() => setSignIn(undefined)} />}
      </div></Page>
    </main>
  );
}
