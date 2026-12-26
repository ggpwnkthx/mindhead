/** The machines agents run on, and how full each plan is. */

import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Host } from "../../shared/types.ts";
import { Rare } from "../agent-settings.tsx";
import { checkLook, hostLook } from "../status.ts";
import { attempt, bytes, plural, rpc, toast, useApp } from "../store.ts";
import { Act, Button, Card, Confirm, Field, Header, IconButton, Level, Notice, Page, PageHead, Row, StatusDot, Switch, Tabs } from "../ui.tsx";
import { Usage } from "../usage.tsx";

/** Two tabs, each with an address of its own. */
export function HostsAndUsage({ tab }: { tab: "hosts" | "usage" }) {
  return (
    <Level header={<Header title="Hosts and usage" />}>
      <Tabs label="Hosts and usage" value={tab} items={[{ value: "hosts", label: "Hosts", href: "#/hosts" }, { value: "usage", label: "Usage", href: "#/usage" }]} />
      <Page>{tab === "usage" ? <Usage /> : <Hosts />}</Page>
    </Level>
  );
}

function Hosts() {
  const { hosts } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title="Hosts" actions={!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a host</Button>}>Machines agents run on. One needs an SSH server and Podman or Docker; Mindhead installs nothing else there and opens no port.</PageHead>
      {adding && <NewHost onDone={() => setAdding(false)} />}
      {hosts.map((h) => <HostCard key={h.id} host={h} />)}
    </>
  );
}

function NewHost({ onDone }: { onDone(): void }) {
  const [v, setV] = useState({ target: "", name: "", port: "", identityFile: "", engine: "" });
  const [failed, setFailed] = useState<Host>();
  const set = (patch: Partial<typeof v>) => setV((now) => ({ ...now, ...patch }));
  const add = async () => {
    const r = await attempt(() => rpc("host.add", { target: v.target, name: v.name || undefined, port: Number(v.port) || undefined, identityFile: v.identityFile || undefined, engine: (v.engine || undefined) as Host["engine"] }));
    if (!r.ok) return;
    if (r.value.state === "online") { toast(`${r.value.name} is ready`); onDone(); } else setFailed(r.value);
  };
  if (failed) return <section className="card"><h2>{failed.name} was added, but can't be used yet</h2><Notice tone="failed">{failed.error}</Notice><div className="row"><Act kind="primary" run={async () => { await rpc("host.probe", { id: failed.id }); onDone(); }}>Try again</Act><Button kind="ghost" onClick={onDone}>Close</Button></div></section>;
  return (
    <section className="card">
      <Field label="SSH target" hint="What you'd write after ssh. Names from your ssh config work, and its keys are used."><input autoFocus value={v.target} onChange={(e) => set({ target: e.target.value })} placeholder="you@build-server" onKeyDown={(e) => e.key === "Enter" && v.target.trim() && void add()} /></Field>
      <Rare title="Name, port, key, engine"><div className="grid">
        <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="build-server" /></Field>
        <Field label="Port"><input inputMode="numeric" value={v.port} onChange={(e) => set({ port: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Key file"><input value={v.identityFile} onChange={(e) => set({ identityFile: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Engine"><select value={v.engine} onChange={(e) => set({ engine: e.target.value })}><option value="">Whichever is there</option><option value="podman">Podman</option><option value="docker">Docker</option></select></Field>
      </div></Rare>
      <div className="row"><Act kind="primary" disabled={!v.target.trim()} run={add}>Connect</Act><Button kind="ghost" onClick={onDone}>Cancel</Button></div>
    </section>
  );
}

function HostCard({ host: h }: { host: Host }) {
  const f = h.facts;
  const [removing, setRemoving] = useState(false);
  const checks: [boolean, string][] = f ? [
    [f.seccomp, f.seccomp ? "System calls are filtered" : "This engine can't filter system calls"],
    [true, f.userns ? "A container's user ids aren't the host's" : "Containers share the host's user ids; agents run as one nobody has, never as root"],
    [f.nesting.ok, f.nesting.ok ? "Agents can run containers of their own" : `Agents can't run containers of their own: ${f.nesting.reason}`],
  ] : [];
  return (
    <Card look={hostLook(h)} title={h.name} note={h.ssh ? `${h.ssh.target}${h.ssh.port ? `:${h.ssh.port}` : ""}` : "Where Mindhead runs"} actions={<>
      <Act kind="ghost" icon={RefreshCw} run={() => attempt(() => rpc("host.probe", { id: h.id }))}>Check</Act>
      {h.ssh && <IconButton icon={Trash2} label="Remove this host" onClick={() => setRemoving(true)} />}
    </>}>
      {h.state === "offline" && h.error && <Notice tone="failed">{h.error}</Notice>}
      {f && <>
        <p>{f.engine === "podman" ? "Podman" : "Docker"} {f.engineVersion}{f.rootless ? ", rootless" : ""}. {f.os}, {f.cpus} CPUs, {bytes(f.memoryBytes)}.</p>
        <Row label="Logins may be used here" note={h.ssh ? "Agents here get the logins they need. Whoever is root on this machine could read them" : "Agents here get the logins they need"}><Switch label="Logins may be used here" on={h.logins !== false} onChange={(logins) => void attempt(() => rpc("host.update", { id: h.id, logins }), logins ? "Its agents get their logins" : "Taken away from its agents")} /></Row>
        <Rare title="Isolation and images" note={checks.every(([ok]) => ok) ? "all checks pass" : plural(checks.filter(([ok]) => !ok).length, "thing") + " it can't do"}>
          <ul className="checks">{checks.map(([ok, text]) => <li key={text}><StatusDot look={checkLook(ok)} />{text}</li>)}</ul>
          <Row label="Outdated images" note={<>Try the host for real with <code>mindhead doctor --deep "{h.name}"</code></>}><Act run={() => attempt(() => rpc("host.prune", { id: h.id }), (gone) => (gone.length ? `Removed ${gone.length} outdated images` : "No outdated images"))}>Clean up</Act></Row>
        </Rare>
      </>}
      {removing && <Confirm title={`Remove ${h.name}?`} action="Remove" onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("host.remove", { id: h.id }))).ok}><p>Mindhead forgets it. Nothing on the machine changes.</p></Confirm>}
    </Card>
  );
}
