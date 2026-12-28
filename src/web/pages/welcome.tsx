/** Setting up, for as long as there is no project. */

import { useState } from "react";
import { SignInDialog } from "../logins.tsx";
import { hostLook, loginLook } from "../status.ts";
import { attempt, rpc, useApp } from "../store.ts";
import { Act, Button, Page, PageHead, StatusIcon } from "../ui.tsx";
import { hostKvmWords } from "../vms.ts";
import { AddProject } from "./add-project.tsx";
import "./welcome.css";

export function Welcome() {
  const app = useApp();
  const [signIn, setSignIn] = useState<string>();
  const signedIn = app.logins.filter((l) => l.signedIn || l.key);
  const online = app.hosts.find((h) => h.state === "online");
  const trying = app.hosts.some((h) => h.state === "connecting");
  const trouble = app.hosts.find((h) => h.error);
  return (
    <main className="fill" data-part="content">
      <Page><div className="welcome">
        <PageHead title="Set up Mindhead">Four steps, and the first agent is at work. Every agent gets a container of its own.</PageHead>
        <ol>
          <li>
            <StatusIcon look={online ? hostLook(online) : trying ? hostLook({ state: "connecting" }) : hostLook({ state: "offline" })} />
            <div><h3>{online ? `${online.facts!.engine === "podman" ? "Podman" : "Docker"} is ready` : trying ? "Looking for Podman or Docker" : "No container engine answers"}</h3>
              {online ? <><p>{online.facts!.nesting.ok ? "Agents can run containers of their own, too." : `Agents can't run containers of their own here: ${online.facts!.nesting.reason}`}</p><p>{hostKvmWords(online.facts!.kvm)}.</p></> : !trying && <><p>{trouble?.error}</p><div className="row"><Act run={() => attempt(() => rpc("host.probe", { id: "local" }))}>Look again</Act><a className="btn ghost" href="#/settings/hosts">Use another machine</a></div></>}</div>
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
