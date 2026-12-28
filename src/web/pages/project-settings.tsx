/** A project's settings, as a tab of its page. */

import { useRef, useState } from "react";
import type { ProjectConfig } from "../../shared/types.ts";
import { AgentRows, CrewRows, Rare, Setting, TextSetting } from "../agent-settings.tsx";
import { ProjectDevices } from "../devices.tsx";
import { RemoveProjectDialog } from "../dialogs.tsx";
import { startOf, toDefaults } from "../levels.ts";
import { useSpot } from "../settings.tsx";
import { skillsOf } from "../skills.tsx";
import { ProjectSshKeys, SSH_KEYS_PATH } from "../ssh-keys.tsx";
import { attempt, go, plural, rpc, useApp, useRoute } from "../store.ts";
import { Button, Choice, Group, Page, PageHead } from "../ui.tsx";
import "./project-settings.css";

/** What is said here holds for every new agent of the project. The common things come first. */
export function ProjectSettings({ projectId }: { projectId: string }) {
  const p = useApp().projects.find((x) => x.id === projectId);
  const route = useRoute();
  const page = useRef<HTMLDivElement>(null);
  useSpot(route.page === "project" ? route.rest[0] : undefined, page, projectId);
  return p && <div className="project-settings" ref={page}><Page><Rows key={p.id} project={p} /></Page></div>;
}

function Rows({ project: p }: { project: ProjectConfig }) {
  const app = useApp();
  const d = p.defaults;
  const lead = app.workspaces.find((w) => w.projectId === p.id && w.role);
  const [removing, setRemoving] = useState(false);
  const save = (patch: Partial<ProjectConfig>) => void attempt(() => rpc("project.update", { id: p.id, patch }), "Saved");
  const defaults = (patch: Partial<ProjectConfig["defaults"]>) => save({ defaults: { ...d, ...patch } });
  const limit = (patch: Partial<typeof d.limits>) => defaults({ limits: { ...d.limits, ...patch } });
  const rare = [p.image && "its own image", p.ports?.length && plural(p.ports.length, "port"), d.limits.memoryMb && `${d.limits.memoryMb} MB`, d.limits.cpus && plural(d.limits.cpus, "CPU")].filter(Boolean).join(", ");
  return (
    <>
      <PageHead title="Settings">For every new agent of this project. To have it otherwise for one agent, change it in the box you start it with.</PageHead>
      <Group title="New agents start with"><AgentRows project={p} at="project" start={startOf(app, p)} onChange={(patch) => defaults(toDefaults(d, patch))} /></Group>
      <Group title="Workspace">
        {/* Emptied, they are sent as empty: what is left out of a patch stays as it was. */}
        <Setting spot="setup" label="Setup command" note="Runs in every new workspace before the agent starts"><TextSetting label="Setup command" mono value={p.setup ?? ""} onSave={(setup) => save({ setup })} placeholder="bun install" /></Setting>
        <Setting spot="test" label="Test command" note="What Run tests runs. Left empty, Mindhead guesses"><TextSetting label="Test command" mono value={p.testCommand ?? ""} onSave={(testCommand) => save({ testCommand })} placeholder="bun test" /></Setting>
        <Setting spot="branch" label="Main branch" note="Agents start from it, unless you pick another for one"><TextSetting label="Main branch" mono value={p.defaultBranch} onSave={(v) => v && save({ defaultBranch: v })} /></Setting>
        <Rare title="Image, ports and limits" note={rare}>
          <Setting spot="image" label="Image" note="One with your toolchain. It needs glibc, so not Alpine"><TextSetting label="Image" mono value={p.image ?? ""} onSave={(image) => save({ image })} placeholder="Mindhead's own, with Node, Bun, Python and C" /></Setting>
          <Setting spot="ports" label="Ports that open by themselves" note="On this machine's localhost, as soon as something listens on them"><TextSetting label="Ports that open by themselves" mono value={p.ports?.join(", ") ?? ""} onSave={(v) => save({ ports: v.split(/[\s,]+/).filter(Boolean).map(Number) })} placeholder="3000, 5432" /></Setting>
          <Setting spot="memory" label="Memory limit" note="In MB, for everything in the workspace together"><TextSetting label="Memory limit" number value={d.limits.memoryMb ? String(d.limits.memoryMb) : ""} onSave={(v) => limit({ memoryMb: Number(v) || undefined })} placeholder="None" /></Setting>
          <Setting spot="cpu" label="CPU limit"><TextSetting label="CPU limit" number value={d.limits.cpus ? String(d.limits.cpus) : ""} onSave={(v) => limit({ cpus: Number(v) || undefined })} placeholder="None" /></Setting>
        </Rare>
      </Group>
      <Group title="What its agents get">
        <Setting spot="skills" label="Skills" note={skillsOf(app.skills, p.id).join(", ") || "None"}><a className="btn" href="#/settings/skills">Choose under Skills</a></Setting>
        <Setting spot="hardware" label="Hardware" note={app.devices.length ? "Boards on this machine that every agent of the project can use, one at a time" : "Connect a board to this machine to give the project access."}>{app.devices.length > 0 && <ProjectDevices projectId={p.id} name={p.name} />}</Setting>
        <Setting spot="ssh-keys" label="SSH keys" note={<ProjectSshKeys projectId={p.id} />}><a className="btn" href={SSH_KEYS_PATH}>Choose under SSH keys</a></Setting>
        <Setting spot="publish" label="When an agent wants to publish"><Choice label="When an agent wants to publish" value={p.publish} onChange={(publish) => save({ publish })} options={[{ value: "ask", label: "Ask me" }, { value: "allow", label: "Let it", note: "It can push its branch and open a pull request" }, { value: "deny", label: "Refuse" }]} /></Setting>
      </Group>
      <Group title="Orchestrator">
        <Setting spot="orchestrator" label={lead ? "Running" : "Not started"} note="One agent that plans the work and has others do it side by side. They get the network and containers from above"><Button onClick={() => (lead ? go(`/w/${lead.id}`) : void attempt(() => rpc("orchestrator.begin", { projectId: p.id })).then((r) => r.ok && go(`/w/${r.value.id}`)))}>{lead ? "Open" : "Start"}</Button></Setting>
        <CrewRows project={p} spots />
      </Group>
      <Group><Setting spot="remove" label="Remove this project" note="Removes its agents, archived workspaces and orchestrator"><Button kind="danger" onClick={() => setRemoving(true)}>Remove</Button></Setting></Group>
      {removing && <RemoveProjectDialog project={p} onClose={() => setRemoving(false)} />}
    </>
  );
}
