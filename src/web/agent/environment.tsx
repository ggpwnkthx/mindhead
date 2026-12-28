/** What the agent lives in: its network, its containers, what is plugged in, and what keeps it in there. */

import { Ban, Bot, Box, Check, Copy, ExternalLink, Plus, RefreshCw, ShieldCheck, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Blocked, ContainerUsage, Workspace } from "../../shared/types.ts";
import { effectiveVms, vmStatus } from "../../shared/vms.ts";
import { networkName } from "../agent-settings.tsx";
import { Hardware } from "../devices.tsx";
import { AgentModel } from "../models.tsx";
import { branchOf, branchStatus } from "../repo.ts";
import { WorkspaceSshKeys } from "../ssh-keys.tsx";
import { auditLook, checkLook, failedStarts } from "../status.ts";
import { ago, attempt, bytes, plural, rpc, useApp, useClock, useNarrow } from "../store.ts";
import { Act, copy, Hint, IconButton, List, ListRow, Pick, Section, StatusBadge, StatusDot } from "../ui.tsx";
import { WorkspaceSkills } from "../workspace-skills.tsx";
import { kvmUnavailable, VM_NAME } from "../vms.ts";
import type { TabProps } from "./kit.ts";
import "./environment.css";

/** What the gate turned away, looked at every now and then while somebody is there. */
export function useBlocked(w: Workspace): { list: Blocked[]; look(): void } {
  const [list, setBlocked] = useState<Blocked[]>([]);
  const watched = w.egress.mode !== "open" && w.state === "running";
  const look = useCallback(() => { if (watched) rpc("workspace.blocked", { id: w.id }).then(setBlocked, () => {}); }, [w.id, watched]);
  useEffect(() => { setBlocked([]); look(); const t = setInterval(() => !document.hidden && look(), 15_000); return () => clearInterval(t); }, [look]);
  return { list, look };
}

export function useUsage(w: Workspace, on: boolean): ContainerUsage[] | undefined {
  const [usage, setUsage] = useState<ContainerUsage[]>();
  useEffect(() => {
    if (!on || w.state !== "running") return setUsage(undefined);
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const look = async () => {
      const got = document.hidden ? undefined : await rpc("workspace.usage", { id: w.id }).catch(() => undefined);
      if (gone) return;
      if (got) setUsage(got);
      timer = setTimeout(look, 5000);
    };
    void look();
    return () => { gone = true; clearTimeout(timer); };
  }, [w.id, w.state, on]);
  return usage;
}

const ROLE: Record<ContainerUsage["role"], { name: string; note: string; icon: LucideIcon }> = {
  workspace: { name: "The agent", note: "The harness, its terminals and the code", icon: Bot },
  engine: { name: "Container engine", note: "Runs the containers the agent starts. It is this agent's own", icon: Box },
  vm: { name: "Virtual machines", note: "Runs QEMU for this agent", icon: Box },
  egress: { name: "Network gate", note: "The only way out. It lets through what is allowed", icon: ShieldCheck },
};

/** Each part says at its right how things stand, and in a sentence what it is about. What is rarely wanted starts out folded. */
export function AgentEnvironment({ w, blocked: { list: blocked, look } }: TabProps) {
  useClock();
  const usage = useUsage(w, true);
  const branch = branchOf(w);
  const branchRef = branch || w.changes?.head;
  const vms = effectiveVms(w);
  const kvmReason = w.vms === "kvm" ? kvmUnavailable(w.kvm) : undefined;
  const roles: ContainerUsage["role"][] = ["workspace"];
  if (w.nested) roles.push("engine");
  if (vms !== "off") roles.push("vm");
  if (w.egress.mode !== "open") roles.push("egress");
  const narrow = useNarrow();
  const app = useApp();
  const host = app.hosts.find((h) => h.id === w.hostId);
  const mine = app.devices.filter((d) => d.workspaces.includes(w.id) || d.projects.includes(w.projectId)).length;
  return (
    <div className="panel-body agent-environment">
      {narrow && app.harnesses.find((h) => h.id === w.harness)?.switches && <Section title="Model"><div className="pad"><AgentModel w={w} trigger={(model, p) => <Pick {...p}>{model}</Pick>} /></div></Section>}

      <Section title="Network" side={blocked.length ? <StatusBadge look={{ tone: "needs", label: `${blocked.length} blocked` }} /> : <span className="muted">{networkName(w.egress.mode)}</span>}>
        <Hint small>{{ open: `It reaches the internet and whatever ${host?.name ?? "its host"} can reach, but no other agent.`, public: "It reaches the internet. Private addresses, its host's network and cloud metadata are closed.", allowlist: "It only reaches the hosts listed here, those its harness needs, and the common package registries." }[w.egress.mode]}</Hint>
        {blocked.length > 0 && <>
          <h4 className="pad-x">Turned away</h4>
          <List>{blocked.map((b) => (
            <ListRow key={`${b.host}:${b.port}`} icon={Ban} title={`${b.host}${b.port !== 443 && b.port !== 80 ? `:${b.port}` : ""}`} tip={b.host} note={b.why}
              side={w.egress.mode === "allowlist" && b.why === "not on the list" && <Act run={async () => { await attempt(() => rpc("workspace.allow", { id: w.id, allow: [...w.egress.allow, ruleFor(b)] }), `${b.host} is allowed now`); look(); }}>Allow</Act>} />
          ))}</List>
        </>}
        {w.egress.mode === "allowlist" && <Allowlist w={w} />}
      </Section>

      <Isolation w={w} />

      <Section title="Containers" side={<span className="muted">{host?.name}</span>}>
        <List>{roles.map((r) => {
          const u = usage?.find((x) => x.role === r);
          return <ListRow key={r} icon={ROLE[r].icon} title={ROLE[r].name} note={r === "vm" ? w.vmDown ? vmStatus(w) : `${VM_NAME[vms]}. ${kvmReason ? `KVM is unavailable: ${kvmReason}` : ROLE.vm.note}` : ROLE[r].note} side={!!u?.memoryBytes && <span className="muted num">{u.cpu.toFixed(0)}% CPU, {bytes(u.memoryBytes)}</span>} />;
        })}</List>
        {vms === "off" && <Hint small>Virtual machines are off.</Hint>}
      </Section>

      <WorkspaceSkills w={w} />

      {app.devices.length > 0 && <Section title="Hardware" side={<span className="muted">{mine ? `${mine} given to it` : "None given to it"}</span>} folded={!mine}>
        <Hint small>Boards that are plugged into your machine. The agent can use the ones you switch on.</Hint>
        <Hardware w={w} />
      </Section>}

      <WorkspaceSshKeys w={w} />

      <Section title="Details" folded>
        <dl className="facts">
          <dt>Branch</dt><dd><code>{branchStatus(w).branch}</code>{branchRef && <IconButton icon={Copy} label="Copy branch or commit" onClick={() => void copy(branchRef)} />}</dd>
          {branch !== w.branch && <><dt>Configured branch</dt><dd><code>{w.branch}</code><IconButton icon={Copy} label="Copy configured branch" onClick={() => void copy(w.branch)} /></dd></>}
          <dt>Started from</dt><dd><code>{w.base.slice(0, 10)}</code></dd>
          <dt>Image</dt><dd>{w.image || "Mindhead's own"}</dd>
          <dt>Limits</dt><dd>{[w.limits.memoryMb && `${w.limits.memoryMb} MB`, w.limits.cpus && `${w.limits.cpus} CPUs`, `${w.limits.pids} processes`].filter(Boolean).join(", ")}</dd>
          <dt>Host</dt><dd>{host?.name}{host?.facts && `, ${host.facts.engine === "podman" ? "Podman" : "Docker"} ${host.facts.engineVersion}`}{!!host?.startsFailed && `. ${failedStarts(host)}`}</dd>
          {w.issue && <><dt>Issue</dt><dd><a href={w.issue.url} target="_blank" rel="noreferrer">#{w.issue.number} {w.issue.title}<ExternalLink /></a></dd></>}
        </dl>
      </Section>
    </div>
  );
}

/** What keeps the agent in: all of it in one line, and each check for whoever wants to know. */
function Isolation({ w }: { w: Workspace }) {
  const checks = w.audit?.containers.flatMap((c) => c.checks) ?? [];
  const failed = checks.filter((c) => !c.ok);
  return (
    <Section title="Isolation" side={<StatusBadge look={auditLook(w.audit)} />}>
      <Hint small>The agent works in containers of its own, away from your files and from other agents. Mindhead checks that from the outside.</Hint>
      {failed.length > 0 && w.audit && <List>{w.audit.containers.flatMap((c) => c.checks.filter((k) => !k.ok).map((k) => <ListRow key={`${c.name} ${k.id}`} look={checkLook(false)} title={k.label} note={`${ROLE[c.role].name}. Found: ${k.found}`} />))}</List>}
      {w.audit && (
        <details className="audit">
          <summary>{failed.length ? `${failed.length} of ${plural(checks.length, "check")} failed` : `All ${plural(checks.length, "check")} passed`}, {ago(w.audit.at) === "now" ? "just now" : `${ago(w.audit.at)} ago`}</summary>
          {w.audit.containers.map((c) => (
            <div key={c.name}><h4>{ROLE[c.role].name}</h4><ul>{c.checks.map((k) => <li key={k.id} title={k.found}><StatusDot look={checkLook(k.ok)} />{k.label}</li>)}</ul></div>
          ))}
        </details>
      )}
      <div className="pad-x"><Act kind="ghost" icon={RefreshCw} run={() => attempt(() => rpc("workspace.audit", { id: w.id }))}>{w.audit ? "Check again" : "Check now"}</Act></div>
    </Section>
  );
}

const ruleFor = (b: Blocked) => (b.port === 443 || b.port === 80 ? b.host : `${b.host}:${b.port}`);

function Allowlist({ w }: { w: Workspace }) {
  const [text, setText] = useState("");
  const put = (allow: string[]) => attempt(() => rpc("workspace.allow", { id: w.id, allow }));
  return (
    <>
      <h4 className="pad-x">Allowed</h4>
      {!w.egress.allow.length && <Hint small>Nothing beyond that yet.</Hint>}
      <List>{w.egress.allow.map((a) => <ListRow key={a} icon={Check} title={a} side={<IconButton icon={X} label={`Remove ${a}`} onClick={() => void put(w.egress.allow.filter((x) => x !== a))} />} />)}</List>
      <form className="inline-add" onSubmit={async (e) => { e.preventDefault(); const rule = text.trim(); if (rule && (await put([...w.egress.allow, rule])).ok) setText(""); }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a host: api.example.com" aria-label="Add a host" /><IconButton icon={Plus} label="Add" type="submit" /></form>
    </>
  );
}
