/** The shells of an agent's workspace, and the terminal of its setup. One is in front. */

import { Play, Plus, SquareTerminal, X, type LucideIcon } from "lucide-react";
import { useEffect } from "react";
import { forProject } from "../../shared/snippets.ts";
import type { SavedCommand, TerminalInfo, Workspace } from "../../shared/types.ts";
import { useOrders } from "../orders.ts";
import { workspacePath } from "../route.ts";
import { commandItems, shellInFront } from "../snippets.tsx";
import { terminalLook } from "../status.ts";
import { attempt, go, rpc, useApp, useNarrow } from "../store.ts";
import { TerminalPane } from "../terminal.tsx";
import { Button, Empty, IconButton, Menu, Pick, StatusBadge, StatusDot, Tabs } from "../ui.tsx";
import type { TabProps } from "./kit.ts";
import "./shell.css";

/** A new shell, in front. `make` is what opens it, for one that starts with something. */
export async function startShell(w: Workspace, make: () => Promise<{ id: string }> = () => rpc("terminal.shell", { id: w.id })): Promise<void> {
  const r = await attempt(make);
  if (r.ok) go(workspacePath(w.id, "shell", r.value.id));
}

/** A saved command: in a shell of its own, or typed into this one without pressing Enter. */
async function runCommand(w: Workspace, c: SavedCommand, shell?: string): Promise<void> {
  if (shell) return void (await attempt(() => rpc("command.run", { id: c.id, workspaceId: w.id, terminal: shell })));
  await startShell(w, async () => (await rpc("command.run", { id: c.id, workspaceId: w.id })).terminal!);
}

/** In a tab, the sign of one that ended: a setup that failed is to be seen from another shell. */
const Failed = () => <StatusDot look={{ tone: "failed", label: "Failed" }} />;
const Ended = () => <StatusDot look={{ tone: "stopped", label: "Ended" }} />;
const signOf = (t: TerminalInfo): LucideIcon | undefined => {
  const tone = terminalLook(t)?.tone;
  return tone && ((tone === "failed" ? Failed : Ended) as unknown as LucideIcon);
};

export function AgentShell({ w, rest }: TabProps) {
  const app = useApp();
  const narrow = useNarrow();
  // The agent's own terminal is with its conversation. One from before, which a search may lead to, is only here.
  const named = w.terminals.find((t) => t.id === rest[0]);
  const all = w.terminals.filter((t) => t.kind !== "agent" || t === named);
  const front = named ?? all.findLast((t) => t.kind === "shell" && t.running) ?? all.at(-1);
  const mine = forProject(app.commands, w.projectId);
  // Typing into it would work. The search asks for that, too.
  const inFront = front?.kind === "shell" && front.running ? front.id : undefined;
  useEffect(() => {
    if (inFront === undefined) return;
    shellInFront.set(inFront);
    return () => shellInFront.set(undefined);
  }, [inFront]);
  useOrders(w.id, (o) => {
    if (o.do !== "command") return false;
    const c = app.commands.find((x) => x.id === o.command);
    if (c) void runCommand(w, c, o.terminal);
    return true;
  });
  const look = front && terminalLook(front);
  return (
    <div className="agent-shell">
      <div className="shell-bar">
        {all.length > 0 && (narrow
          ? <Menu trigger={(m) => <Pick aria-label={`Terminal: ${front!.title}`} {...m}>{front!.title}</Pick>} items={all.map((t) => ({ label: t.title, note: terminalLook(t)?.label, checked: t === front, run: () => go(workspacePath(w.id, "shell", t.id)) }))} />
          : <Tabs label="Terminals" value={front!.id} items={all.map((t) => ({ value: t.id, label: t.title, icon: signOf(t), href: `#${workspacePath(w.id, "shell", t.id)}` }))} />)}
        <IconButton icon={Plus} label="New shell" onClick={() => void startShell(w)} />
        <span className="grow" />
        {look && <StatusBadge look={look} />}
        {mine.length > 0 && <Menu align="end" trigger={(m) => <Button kind="ghost" icon={Play} className="can-shrink" aria-label="Saved commands" {...m}><span>Saved commands</span></Button>} items={commandItems(mine, !!inFront, (c, where) => void runCommand(w, c, where === "here" ? inFront : undefined))} />}
        {front && !(front.kind === "agent" && front.running) && <IconButton icon={X} label={`Close ${front.title}`} onClick={() => void attempt(() => rpc("terminal.close", { id: w.id, terminal: front.id }))} />}
      </div>
      <div className="shell-body" data-part="terminal">
        {front ? <TerminalPane key={front.id} workspace={w.id} terminal={front.id} shown focus={!narrow} onFocus={() => {}} />
          : <Empty title="No shell is open" action={<Button icon={SquareTerminal} onClick={() => void startShell(w)}>Open a shell</Button>}>A terminal in the agent's workspace, next to its own.</Empty>}
      </div>
    </div>
  );
}
