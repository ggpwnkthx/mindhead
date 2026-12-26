/** Where one starts: a box for the next task, what needs an answer, and what the others are up to. */

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { InboxItem } from "../shared/types.ts";
import { Counts } from "./changes.tsx";
import { SignInDialog } from "./logins.tsx";
import { hostLook, loginLook, loginTrouble, workspaceLook } from "./status.ts";
import { ago, attempt, bytes, fullTitle, go, plural, rpc, statusOf, summary, useApp, useClock, useSeen } from "./store.ts";
import { AddProject } from "./settings.tsx";
import { StartBox } from "./start.tsx";
import { Act, Banner, Button, List, ListRow, StatusIcon } from "./ui.tsx";
import { Ask } from "./workspace.tsx";
import "./home.css";

export function Home() {
  const app = useApp();
  const seen = useSeen();
  useClock();
  if (!app.projects.length) return <Welcome />;
  // A workspace that is put away is out of all of this, its open questions included.
  const shown = app.workspaces.filter((w) => !w.archivedAt);
  const open = app.inbox.filter((i) => i.to === "user" && i.answeredAt === undefined && shown.some((w) => w.id === i.workspaceId));
  const nameOf = (i: InboxItem) => { const w = app.workspaces.find((x) => x.id === (i.by ?? i.workspaceId)); return w ? fullTitle(w) : "An agent"; };
  const waiting = shown.filter((w) => statusOf(w, seen[w.id]) === "waiting" && !open.some((i) => (i.by ?? i.workspaceId) === w.id));
  const logins = app.logins.flatMap((l) => { const trouble = loginTrouble(l); return trouble ? [{ ...l, trouble }] : []; });
  const recent = shown.toSorted((a, b) => b.agent.since - a.agent.since).filter((w) => !waiting.includes(w) && !open.some((i) => (i.by ?? i.workspaceId) === w.id)).slice(0, 8);
  return (
    <main className="home">
      <div className="home-in">
        <StartBox />
        {(open.length > 0 || waiting.length > 0 || logins.length > 0) && (
          <section><h2>Needs you</h2>
            <div className="asks">
              {open.map((i) => <Ask key={i.id} item={i} name={nameOf(i)} showChange={() => go(`/w/${i.workspaceId}`)} />)}
              {logins.map((l) => <Banner key={l.id} tone="needs" look={loginLook(l)} href="#/settings/logins" actions={<ArrowRight />}><b>{l.name}'s login</b><p>{l.trouble}</p></Banner>)}
              {waiting.map((w) => <Banner key={w.id} tone="needs" look={workspaceLook("waiting")} href={`#/w/${w.id}`} actions={<ArrowRight />}><b>{fullTitle(w)}</b><p>{summary(w, "waiting")}</p></Banner>)}
            </div>
          </section>
        )}
        {recent.length > 0 && (
          <section><h2>Recent</h2>
            <List>{recent.map((w) => {
              const status = statusOf(w, seen[w.id]);
              return <ListRow key={w.id} href={`#/w/${w.id}`} look={workspaceLook(status)} title={fullTitle(w)} note={summary(w, status)} side={<>{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}<time>{w.state === "running" ? ago(w.agent.since) : ""}</time></>} />;
            })}</List>
          </section>
        )}
        <section><h2>Hosts</h2>
          <List>{app.hosts.map((h) => {
            const count = app.workspaces.filter((w) => w.hostId === h.id && w.state === "running").length;
            return <ListRow key={h.id} href="#/settings/hosts" look={hostLook(h)} title={h.name} note={h.state === "online" ? `${h.facts!.engine === "podman" ? "Podman" : "Docker"}, ${h.facts!.cpus} CPUs, ${bytes(h.facts!.memoryBytes)}` : hostLook(h).label} side={count > 0 && <span className="muted">{plural(count, "agent")}</span>} />;
          })}</List>
        </section>
      </div>
    </main>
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
      <div className="home-in welcome">
        <h1>Set up Mindhead</h1>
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
          <li><span className="n">4</span><div><h3>Give an agent a task</h3></div></li>
        </ol>
        {signIn && <SignInDialog provider={signIn} onClose={() => setSignIn(undefined)} />}
      </div>
    </main>
  );
}
