/** Boards on the machine Mindhead runs on, and which agents get them. */

import { Copy, Cpu } from "lucide-react";
import { useState } from "react";
import type { DeviceInfo, Workspace } from "../shared/types.ts";
import { settingPath } from "./settings-index.ts";
import { deviceLook } from "./status.ts";
import { attempt, rpc, titleOf, useApp } from "./store.ts";
import { Confirm, copy, type Item, Menu, Pick, StatusSign, Switch } from "./ui.tsx";
import "./ports.css";

const SHIFTY = "This one has USB of its own. On many such boards, the ESP32-S3 for one, a program can act as a keyboard or a network card for the computer it's plugged into. So an agent that gets it could reach beyond its container. If the board has a second port marked UART or COM, use that.";

/** Asks first where more is given away than it looks like. */
function useShare(to: { workspaceId?: string; projectId?: string }, name: string) {
  const [asking, setAsking] = useState<DeviceInfo>();
  const share = (d: DeviceInfo, on: boolean) => attempt(() => rpc("device.share", { id: d.id, ...to, on }));
  return {
    set: (d: DeviceInfo, on: boolean) => (on && d.shifty ? setAsking(d) : void share(d, on)),
    dialog: asking && <Confirm title={`Give ${asking.name} to ${name}?`} action="Give it" onClose={() => setAsking(undefined)} run={async () => (await share(asking, true)).ok}><p>{to.projectId ? "Its agents" : "The agent"} can replace what is on the board, and talk to it.</p><p>{SHIFTY}</p></Confirm>,
  };
}

/** What can be given to somebody, or has been. */
export const useDevices = () => useApp().devices;

export function Hardware({ w }: { w: Workspace }) {
  const app = useApp();
  const { set, dialog } = useShare({ workspaceId: w.id }, titleOf(w));
  const project = app.projects.find((p) => p.id === w.projectId);
  return (
    <>
      <ul className="rows">{app.devices.map((d) => {
        const all = d.projects.includes(w.projectId);
        const has = all || d.workspaces.includes(w.id);
        const user = app.workspaces.find((x) => x.id === d.user?.workspaceId);
        return (
          <li key={d.id} className={`port-row ${d.present ? "" : "quiet"}`}>
            <Cpu />
            <div className="port-what">
              <span title={d.path}><b>{d.name}</b></span>
              {(d.problem || !d.present || user) && <span className={d.problem ? "bad" : ""}><StatusSign tone={deviceLook(d).tone} size={12} />{user && !d.problem && d.present ? (user.id === w.id ? "In use by this agent" : `In use by ${titleOf(user)}`) : deviceLook(d).label}</span>}
              {has && <button type="button" className="link" data-tip="Copy the address it has in here" onClick={() => void attempt(() => copy(`rfc2217://localhost:${d.port}`), "Copied")}>rfc2217://localhost:{d.port}<Copy /></button>}
            </div>
            {all && <a className="muted small" href={settingPath(w.projectId, "hardware")} data-tip={`Every agent of ${project?.name} has it. Change it for the project`}>From {project?.name}</a>}
            <span><Switch label={`This agent can use ${d.name}`} on={has} disabled={all} onChange={(on) => set(d, on)} /></span>
          </li>
        );
      })}</ul>
      {dialog}
    </>
  );
}

/** For all of a project's agents. */
export function ProjectDevices({ projectId, name }: { projectId: string; name: string }) {
  const devices = useDevices();
  const { set, dialog } = useShare({ projectId }, name);
  const has = devices.filter((d) => d.projects.includes(projectId));
  return (
    <>
      <Menu sticky align="end" items={devices.map((d): Item => ({ label: d.name, note: d.present ? d.path : "Not plugged in", checked: d.projects.includes(projectId), run: () => set(d, !d.projects.includes(projectId)) }))}
        trigger={(p) => <Pick aria-label="Devices" {...p}>{has.length ? has.map((d) => d.name).join(", ") : "None"}</Pick>} />
      {dialog}
    </>
  );
}
