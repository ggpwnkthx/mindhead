/** Ports of a workspace, opened on this computer. */

import { Copy, Database, Ellipsis, Globe } from "lucide-react";
import type { ListeningPort, Workspace } from "../shared/types.ts";
import { address, notWeb, ownPort } from "../shared/ports.ts";
import { openTab } from "./nav.ts";
import { attempt, current, rpc, toast, titleOf, useApp } from "./store.ts";
import { Button, copy, Hint, IconButton, type Item, Menu, Pick } from "./ui.tsx";
import "./ports.css";

/** Whether this browser is on the machine Mindhead runs on, which is where ports open. */
export const isHere = () => ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);

export const AWAY = "Ports open on the machine Mindhead runs on, and you're looking from another one.";

/** In a browser tab. `rest` is what comes after the port in the address. */
export async function openPort(id: string, port: number, { rest = "/", scheme = "http", name = "localhost" }: { rest?: string; scheme?: string; name?: string } = {}): Promise<void> {
  if (!isHere()) return toast(AWAY, { bad: true });
  const url = (localPort: number) => `${scheme}://${name}:${localPort}${rest}`;
  const open = current().forwards.find((f) => f.workspaceId === id && f.port === port);
  if (open) return void window.open(url(open.localPort), "_blank", "noopener");
  // Browsers let a click open a tab, but not what comes some time after it.
  const tab = window.open("", "_blank");
  const r = await attempt(() => rpc("port.open", { id, port }));
  if (!r.ok) return tab?.close();
  if (!tab) return toast(`It's at ${url(r.value.localPort)}`, { action: { label: "Open", run: () => void window.open(url(r.value.localPort), "_blank", "noopener") } });
  // What the agent wrote gets no hold of this window.
  tab.opener = null;
  tab.location.href = url(r.value.localPort);
}

/** A link in a terminal. "localhost" in there is the workspace, not this computer. */
export function followLink(id: string, link: string): void {
  const port = ownPort(link);
  const w = current().workspaces.find((x) => x.id === id);
  if (!port || !w) return void window.open(link, "_blank", "noopener");
  if (!w.ports.some((p) => p.port === port)) return toast(`Nothing listens on port ${port} in ${titleOf(w)} right now.`, { bad: true });
  const url = new URL(link);
  void openPort(id, port, { rest: url.pathname + url.search + url.hash, scheme: url.protocol.slice(0, -1) });
}

async function copyAddress(id: string, port: number): Promise<void> {
  const r = await attempt(() => rpc("port.open", { id, port }));
  if (r.ok) await attempt(() => copy(address(port, r.value.localPort)), `Copied ${address(port, r.value.localPort)}`);
}

export const portName = (w: Workspace, { port, by }: ListeningPort) => by ?? notWeb(port) ?? (w.nested ? "in a container" : "");

/** What can be done with one, besides opening it. */
function useMore(w: Workspace, preview: (port: number) => void): (port: number) => Item[] {
  const { forwards, projects, workspaces } = useApp();
  const project = projects.find((p) => p.id === w.projectId);
  return (port) => {
    const f = forwards.find((x) => x.workspaceId === w.id && x.port === port);
    const holder = workspaces.find((x) => x.id === forwards.find((o) => o.localPort === port && o !== f)?.workspaceId);
    const always = project?.ports ?? [];
    return [
      ...(notWeb(port) ? [] : [{ label: "Preview", note: "Next to the agent", run: () => preview(port) }]),
      ...(f || notWeb(port) ? [] : [{ label: "Copy its address", note: "For curl and the like. This opens it, too", run: () => void copyAddress(w.id, port) }]),
      ...(notWeb(port) ? [] : [{ label: `Open as ${w.name}.localhost`, note: "With cookies of its own, so you stay signed in to each agent's version", run: () => void openPort(w.id, port, { name: `${w.name}.localhost` }) }]),
      ...(f && f.localPort !== port ? [{ label: `Put it on localhost:${port}`, note: holder ? `${titleOf(holder)} has that now, and gets another` : "In case something insists on that number", run: () => void attempt(() => rpc("port.open", { id: w.id, port, localPort: port }), `It's on localhost:${port} now`) }] : []),
      "line",
      ...(project ? [{ label: `Always open ${port}`, note: `In every agent of ${project.name}, as soon as something listens on it`, checked: always.includes(port), run: () => void attempt(() => rpc("project.update", { id: project.id, patch: { ports: always.includes(port) ? always.filter((p) => p !== port) : [...always, port] } })) }] : []),
      ...(f ? [{ label: "Close it on this machine", danger: true, run: () => void attempt(() => rpc("port.close", { id: w.id, port })) }] : []),
    ];
  };
}

/** What listens in the workspace, and what is open on this machine though nothing listens now: it stays in view while its server restarts. */
export function usePorts(w: Workspace): (ListeningPort & { quiet?: boolean })[] {
  const forwards = useApp().forwards.filter((f) => f.workspaceId === w.id);
  const quiet = forwards.filter((f) => !w.ports.some((p) => p.port === f.port)).map((f) => ({ port: f.port, loopback: true, quiet: true }));
  return [...w.ports, ...quiet].sort((a, b) => a.port - b.port);
}

/** Above the page of one port: which one it is, the way to the others, and what else can be done with it. */
export function PortPick({ w, port }: { w: Workspace; port: number }) {
  const all = usePorts(w);
  const more = useMore(w, () => {});
  const here = all.find((p) => p.port === port);
  const name = here && !here.quiet ? portName(w, here) : "";
  const items: Item[] = [
    { title: "Ports" },
    ...all.map((p): Item => ({
      label: `${p.port} ${p.quiet ? "" : portName(w, p)}`.trim(),
      note: notWeb(p.port) ? "Connect: copies its address" : p.quiet ? "Nothing listens now" : undefined,
      icon: notWeb(p.port) ? Database : Globe,
      checked: p.port === port,
      run: () => (notWeb(p.port) ? void copyAddress(w.id, p.port) : openTab(w.id, { tab: "port", port: p.port })),
    })),
    "line",
    ...more(port).filter((i) => i === "line" || !("label" in i) || i.label !== "Preview"),
  ];
  return <Menu items={items} trigger={(m) => <Pick aria-label={`Port ${port}${name && `, ${name}`}`} {...m}><b>{port}</b> {name}</Pick>} />;
}

export function Ports({ w, preview }: { w: Workspace; preview(port: number): void }) {
  const forwards = useApp().forwards.filter((f) => f.workspaceId === w.id);
  const more = useMore(w, preview);
  const all = usePorts(w);
  if (!all.length) return <Hint>A dev server, a database or a published container port shows up here, and you can open it on your own machine.</Hint>;
  return (
    <>
      {!isHere() && <Hint>{AWAY} To test from here, run Mindhead on this computer as well and add the same host. It finds the agents that are there.</Hint>}
      <ul className="rows">{all.map((p) => {
        const f = forwards.find((x) => x.port === p.port);
        return (
          <li key={p.port} className={`port-row ${p.quiet ? "quiet" : ""}`}>
            {notWeb(p.port) ? <Database /> : <Globe />}
            <div className="port-what">
              <span><b>{p.port}</b> {p.quiet ? "nothing listens now" : portName(w, p)}</span>
              {f && <button type="button" className="link" data-tip="Copy the address" onClick={() => void copyAddress(w.id, p.port)}>localhost:{f.localPort}<Copy /></button>}
            </div>
            {isHere() && <>
              {notWeb(p.port) ? !f && <Button onClick={() => void copyAddress(w.id, p.port)}>Connect</Button> : <Button onClick={() => void openPort(w.id, p.port)}>Open</Button>}
              <Menu align="end" items={more(p.port)} trigger={(m) => <IconButton icon={Ellipsis} label={`More for port ${p.port}`} {...m} />} />
            </>}
          </li>
        );
      })}</ul>
    </>
  );
}
