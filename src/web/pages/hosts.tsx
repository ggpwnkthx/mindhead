/** The machines agents run on, and how full each plan is. */

import { Ellipsis, Plus, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { plain } from "../../core/untrusted.ts";
import type { Host } from "../../shared/types.ts";
import { Rare } from "../agent-settings.tsx";
import { checkLook, failedStarts, hostLook } from "../status.ts";
import { attempt, bytes, go, plural, rpc, toast, useApp } from "../store.ts";
import { Act, Button, Card, Confirm, Field, Header, Hint, IconButton, Level, List, Menu, Notice, Page, Row, StatusDot, StatusSign, Switch, Tabs } from "../ui.tsx";
import { askUsage, Usage, useUsageWait } from "../usage.tsx";
import "./hosts.css";

/** Two tabs, each with an address of its own. */
export function HostsAndUsage({ tab }: { tab: "hosts" | "usage" }) {
  const [adding, setAdding] = useState(false);
  const action = useRef<HTMLDivElement>(null);
  const close = () => {
    setAdding(false);
    action.current?.querySelector("button")?.focus();
  };
  return <Level className="hosts-and-usage" header={<Header title="Hosts and usage">
    <div className="host-tabs" data-part="tabs"><Tabs label="Hosts and usage" value={tab} onChange={(next) => { setAdding(false); go(`/${next}`); }} items={[{ value: "hosts", label: "Hosts" }, { value: "usage", label: "Usage" }]} /></div>
    <div className="host-action" ref={action}>{tab === "usage"
      ? <AskAgain />
      : <Button icon={Plus} aria-label="Add a host" data-tip="Add a host" aria-expanded={adding} onClick={() => setAdding(!adding)} className="can-shrink"><span>Add a host</span></Button>}
    </div>
  </Header>}><Page>{tab === "usage" ? <Usage /> : <Hosts adding={adding} close={close} />}</Page></Level>;
}

export function AskAgain() {
  const wait = useUsageWait();
  return <span className="ask-again" data-tip={wait} tabIndex={wait ? 0 : undefined} aria-label={wait}>
    <Act icon={RefreshCw} disabled={!!wait} run={() => askUsage()}>Ask again</Act>
  </span>;
}

function Hosts({ adding, close }: { adding: boolean; close(): void }) {
  const { hosts, workspaces } = useApp();
  const counts = new Map<string, number>();
  for (const w of workspaces) if (!w.archivedAt) counts.set(w.hostId, (counts.get(w.hostId) ?? 0) + 1);
  return (
    <>
      {adding && <NewHost onDone={close} />}
      {hosts.length ? <List>{hosts.map((h) => <HostRow key={h.id} host={h} agents={counts.get(h.id) ?? 0} />)}</List> : <Hint>Hosts appear here when added.</Hint>}
    </>
  );
}

function NewHost({ onDone }: { onDone(): void }) {
  const [v, setV] = useState({ target: "", name: "", port: "", identityFile: "", engine: "" });
  const [failed, setFailed] = useState<Host>();
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof v>) => setV((now) => ({ ...now, ...patch }));
  const add = async () => {
    if (busy || !v.target.trim()) return;
    setBusy(true);
    const r = await attempt(() => rpc("host.add", { target: v.target, name: v.name || undefined, port: Number(v.port) || undefined, identityFile: v.identityFile || undefined, engine: (v.engine || undefined) as Host["engine"] }));
    setBusy(false);
    if (!r.ok) return;
    if (r.value.state === "online") { toast(`${r.value.name} is ready`); onDone(); } else setFailed(r.value);
  };
  if (failed) return <section className="card" onKeyDown={(e) => { if (e.key === "Escape") onDone(); }}><h2>{plain(failed.name, 120)} was added, but can't be used yet</h2><Notice tone="failed">{plain(failed.error, 500) || "The host is offline. Check its SSH target and try again."}</Notice><div className="row"><Act kind="primary" autoFocus run={async () => { if ((await attempt(() => rpc("host.probe", { id: failed.id }))).ok) onDone(); }}>Try again</Act><Button kind="ghost" onClick={onDone}>Close</Button></div></section>;
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void add(); }} onKeyDown={(e) => { if (e.key === "Escape" && !busy) onDone(); }}>
      <Field label="SSH target" hint="Use the target you pass to ssh. Mindhead also uses names and keys from your SSH config."><input autoFocus value={v.target} onChange={(e) => set({ target: e.target.value })} placeholder="you@build-server" /></Field>
      <p>The host needs an SSH server and Podman or Docker.</p>
      <Rare title="Name, port, key, engine"><div className="grid">
        <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="build-server" /></Field>
        <Field label="Port"><input inputMode="numeric" value={v.port} onChange={(e) => set({ port: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Key file"><input value={v.identityFile} onChange={(e) => set({ identityFile: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Engine"><select value={v.engine} onChange={(e) => set({ engine: e.target.value })}><option value="">Whichever is there</option><option value="podman">Podman</option><option value="docker">Docker</option></select></Field>
      </div></Rare>
      <div className="row"><Button type="submit" kind="primary" busy={busy} disabled={!v.target.trim()}>Connect</Button><Button kind="ghost" disabled={busy} onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

function HostRow({ host: h, agents }: { host: Host; agents: number }) {
  const f = h.facts;
  const name = plain(h.name, 120);
  const error = plain(h.error, 500);
  const reason = h.state === "offline" ? error.replace(/^ssh: connect to host \S+ port \d+:\s*/, "").split("\n")[0] : "";
  const engine = f?.engine === "podman" ? "Podman" : "Docker";
  const look = hostLook(h);
  const [details, setDetails] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    await attempt(() => rpc("host.probe", { id: h.id }), "Checked the connection");
    setChecking(false);
  };
  const checks: [boolean, string][] = f ? [
    [f.seccomp, f.seccomp ? "System calls are filtered" : "This engine can't filter system calls"],
    [true, f.userns ? "A container's user ids aren't the host's" : "Containers share the host's user ids; agents run as one nobody has, never as root"],
    [f.nesting.ok, f.nesting.ok ? "Agents can run containers of their own" : ["Agents can't run containers of their own", plain(f.nesting.reason, 500)].filter(Boolean).join(": ")],
  ] : [];
  return (
    <li>
      <div className="host-row">
        <StatusDot look={look} quiet={h.state !== "online"} />
        <b title={name}>{name}</b>
        <span className="host-summary" title={error || undefined}>{h.state !== "online" ? <>{look.label}{reason && `: ${reason}`}</> : f && <><span>{engine}</span><span className="host-capacity">, {plural(f.cpus, "CPU")}, {bytes(f.memoryBytes)}</span></>}</span>
        <span className="host-agents">{plural(agents, "agent")}</span>
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label={`Actions for ${name}`} {...p} />} items={[
          { label: details ? "Hide details" : "Show details", run: () => setDetails(!details) },
          { label: checking ? "Checking" : "Check connection", disabled: checking, run: () => void check() },
          ...(h.ssh ? [{ label: "Remove host", danger: true, run: () => setRemoving(true) }] : []),
        ]} />
      </div>
      {!!h.startsFailed && <p className="host-failed"><StatusSign tone="failed" size={12} />{failedStarts(h)}</p>}
      {details && <Card className="host-details">
        <p>{h.ssh ? `${plain(h.ssh.target, 200)}${h.ssh.port ? `:${h.ssh.port}` : ""}` : "Where Mindhead runs"}</p>
        {h.state === "offline" && error && <Notice tone="failed">{error}</Notice>}
        {f && <p>{engine} {plain(f.engineVersion, 80)}{f.rootless ? ", rootless" : ""}. {plain(f.os, 120)}, {plural(f.cpus, "CPU")}, {bytes(f.memoryBytes)}.</p>}
        <Row label="Logins may be used here" note={h.ssh ? "Agents here get the logins they need. Whoever is root on this machine could read them" : "Agents here get the logins they need"}><Switch label="Logins may be used here" on={h.logins !== false} onChange={(logins) => void attempt(() => rpc("host.update", { id: h.id, logins }), logins ? "Its agents get their logins" : "Taken away from its agents")} /></Row>
        {f && <Rare title="Isolation and images" note={checks.every(([ok]) => ok) ? "all checks pass" : plural(checks.filter(([ok]) => !ok).length, "thing") + " it can't do"}>
          <ul className="host-checks">{checks.map(([ok, text]) => <li key={text}><StatusDot look={checkLook(ok)} />{text}</li>)}</ul>
          <Row label="Outdated images" note={<>Run a deeper check with <code>mindhead doctor --deep "{name}"</code></>}><Act run={() => attempt(() => rpc("host.prune", { id: h.id }), (gone) => (gone.length ? `Removed ${gone.length} outdated images` : "No outdated images"))}>Clean up</Act></Row>
        </Rare>}
      </Card>}
      {removing && <Confirm title={`Remove ${name}?`} action="Remove" danger onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("host.remove", { id: h.id }))).ok}><p>Mindhead forgets this host and leaves the machine as it is.</p></Confirm>}
    </li>
  );
}
