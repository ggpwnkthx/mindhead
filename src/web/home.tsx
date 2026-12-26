/** Where one starts: a box for the next task, what needs an answer, and what the others are up to. */

import { ArrowRight, Check, CircleAlert, IdCard, LoaderCircle, Server } from "lucide-react";
import { useState } from "react";
import type { InboxItem } from "../shared/types.ts";
import { Counts } from "./changes.tsx";
import { loginTrouble, SignInDialog } from "./logins.tsx";
import { ago, attempt, bytes, fullTitle, go, plural, rpc, statusOf, summary, useApp, useClock, useSeen } from "./store.ts";
import { AddProject } from "./settings.tsx";
import { StartBox } from "./start.tsx";
import { Act, Button, StatusDot } from "./ui.tsx";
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
              {logins.map((l) => <a key={l.id} className="banner wait" href="#/settings/logins"><IdCard /><div className="grow"><b>{l.name}'s login</b><p>{l.trouble}</p></div><ArrowRight /></a>)}
              {waiting.map((w) => <a key={w.id} className="banner wait" href={`#/w/${w.id}`}><StatusDot status="waiting" /><div className="grow"><b>{fullTitle(w)}</b><p>{summary(w, "waiting")}</p></div><ArrowRight /></a>)}
            </div>
          </section>
        )}
        {recent.length > 0 && (
          <section><h2>Recent</h2>
            <ul className="recent">{recent.map((w) => {
              const status = statusOf(w, seen[w.id]);
              return <li key={w.id}><a href={`#/w/${w.id}`}><StatusDot status={status} /><b>{fullTitle(w)}</b><span className="line">{summary(w, status)}</span>{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}<time>{w.state === "running" ? ago(w.agent.since) : ""}</time></a></li>;
            })}</ul>
          </section>
        )}
        <section><h2>Hosts</h2>
          <ul className="host-strip">{app.hosts.map((h) => {
            const count = app.workspaces.filter((w) => w.hostId === h.id && w.state === "running").length;
            return <li key={h.id} className={h.state}><a href="#/settings/hosts"><Server /><b>{h.name}</b><span>{h.state === "online" ? `${h.facts!.engine === "podman" ? "Podman" : "Docker"}, ${h.facts!.cpus} CPUs, ${bytes(h.facts!.memoryBytes)}` : h.state === "connecting" ? "Connecting" : "Offline"}</span>{count > 0 && <em>{plural(count, "agent")}</em>}</a></li>;
          })}</ul>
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
          <li className={online ? "done" : trying ? "" : "bad"}>
            {online ? <Check /> : trying ? <LoaderCircle className="spin" /> : <CircleAlert />}
            <div><h3>{online ? `${online.facts!.engine === "podman" ? "Podman" : "Docker"} is ready` : trying ? "Looking for Podman or Docker" : "No container engine answers"}</h3>
              {online ? <p>{online.facts!.nesting.ok ? "Agents can run containers of their own, too." : `Agents can't run containers of their own here: ${online.facts!.nesting.reason}`}</p> : !trying && <><p>{trouble?.error}</p><div className="row"><Act run={() => attempt(() => rpc("host.probe", { id: "local" }))}>Look again</Act><a className="btn ghost" href="#/settings/hosts">Use another machine</a></div></>}</div>
          </li>
          <li className={signedIn.length ? "done" : ""}>
            {signedIn.length ? <Check /> : <span className="n">2</span>}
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
