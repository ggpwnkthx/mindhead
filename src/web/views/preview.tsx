/** The app an agent works on, next to the agent. */

import { ArrowLeft, ExternalLink, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import type { Workspace } from "../../shared/types.ts";
import { AWAY, isHere } from "../ports.tsx";
import { rpc, useApp } from "../store.ts";
import { Empty, IconButton, Toolbar } from "../ui.tsx";
import "./preview.css";

/** What a tool of the preview gets to work with. */
export interface ToolProps {
  w: Workspace;
  /** In the workspace. */
  port: number;
  /** What is shown now, on this machine. */
  url: string;
  /** The frame it is shown in. It is another one after a reload. */
  frame: RefObject<HTMLIFrameElement | null>;
  reload(): void;
}

/** The buttons at the right of the toolbar: picking an element, errors, a screenshot. Each is a component of its own, in a file of its own next to this one. */
const TOOLS: ComponentType<ToolProps>[] = [];

/** Something that listens in the workspace, seen through its link. */
export function Preview({ w, port }: { w: Workspace; port: number }) {
  const forward = useApp().forwards.find((f) => f.workspaceId === w.id && f.port === port);
  const [turn, setTurn] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const [path, setPath] = useState("/");
  const [error, setError] = useState<string>();
  useEffect(() => { if (!forward && isHere()) rpc("port.open", { id: w.id, port }).catch((e) => setError(String(e.message))); }, [w.id, port, forward]);
  // Another host name than Mindhead's own, so that it can't get at Mindhead's storage.
  const url = forward && `http://localhost:${forward.localPort}${path}`;
  if (error) return <Empty>{error}</Empty>;
  if (!isHere()) return <Empty title="Not from this computer">{`${AWAY} Run Mindhead on this one as well and add the same host. It finds the agents that are there.`}</Empty>;
  return (
    <div className="port-tab">
      <Toolbar onSubmit={(e) => { e.preventDefault(); const typed = String(new FormData(e.currentTarget).get("path")); setPath(typed.startsWith("/") ? typed : `/${typed}`); setTurn(turn + 1); }}>
        <IconButton icon={ArrowLeft} label="To the start" onClick={() => { setPath("/"); setTurn(turn + 1); }} />
        <IconButton icon={RotateCw} label="Reload" onClick={() => setTurn(turn + 1)} />
        <label className="address"><span>localhost:{forward?.localPort ?? port}</span><input key={path} name="path" defaultValue={path} aria-label="Path" /></label>
        {url && <a className="icon-btn" href={url} target="_blank" rel="noreferrer" aria-label="Open in a browser tab" data-tip="Open in a browser tab"><ExternalLink /></a>}
        {url && TOOLS.map((Tool, i) => <Tool key={i} w={w} port={port} url={url} frame={frame} reload={() => setTurn((n) => n + 1)} />)}
      </Toolbar>
      {url && <iframe ref={frame} key={turn} src={url} title={`Port ${port}`} sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals" />}
    </div>
  );
}
