/** What the agent built, to look at: its ports, and the page that one of them serves. */

import { ChevronLeft } from "lucide-react";
import { openTab } from "../nav.ts";
import { Ports } from "../ports.tsx";
import { workspacePath } from "../route.ts";
import { Section } from "../ui.tsx";
import { Preview } from "../views/preview.tsx";
import type { TabProps } from "./kit.ts";
import "./preview.css";

export function AgentPreview({ w, rest }: TabProps) {
  const port = Number(rest[0]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return (
    <div className="panel-body">
      <Section title="Ports" side={<span className="muted">{w.ports.length ? `${w.ports.length} in use` : "None in use"}</span>}>
        <Ports w={w} preview={(port) => openTab(w.id, { tab: "port", port })} />
      </Section>
    </div>
  );
  return (
    <div className="agent-preview">
      <div className="preview-back"><a className="btn ghost" href={`#${workspacePath(w.id, "preview")}`}><ChevronLeft />Ports</a></div>
      <div><Preview key={port} w={w} port={port} /></div>
    </div>
  );
}
