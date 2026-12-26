/** What the agent built, to look at: the page that a port of it serves, and the ports, which are the way to it. */

import { useState } from "react";
import { notWeb } from "../../shared/ports.ts";
import { openTab } from "../nav.ts";
import { isHere, Ports, usePorts } from "../ports.tsx";
import { Section } from "../ui.tsx";
import { Preview } from "../views/preview.tsx";
import type { TabProps } from "./kit.ts";
import "./preview.css";

export function AgentPreview({ w, rest }: TabProps) {
  const all = usePorts(w);
  const pages = all.filter((p) => !notWeb(p.port));
  // With one port that serves pages there is nothing to pick. It stays in front when a second one starts.
  const only = isHere() && pages.length === 1 ? pages[0]!.port : undefined;
  const [first, setFirst] = useState<{ id: string; port: number }>();
  if (only !== undefined && first?.id !== w.id) setFirst({ id: w.id, port: only });
  const named = Number(rest[0]);
  const asked = Number.isInteger(named) && named > 0 && named <= 65535;
  const port = asked ? named : first?.id === w.id ? first.port : only;

  if (port === undefined || notWeb(port) || !isHere()) return (
    <div className="panel-body agent-ports">
      <Section title="Ports" side={<span className="muted">{all.length ? `${all.length} in use` : "None in use"}</span>}>
        <Ports w={w} preview={(port) => openTab(w.id, { tab: "port", port })} />
      </Section>
    </div>
  );
  return <div className="agent-preview"><Preview key={port} w={w} port={port} /></div>;
}
