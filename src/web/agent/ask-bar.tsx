/** What an agent needs from a person, below the header of its page and on every tab. Then what is good to know about it. */

import { Play } from "lucide-react";
import { useRef, useState } from "react";
import { crewOf, type Workspace } from "../../shared/types.ts";
import { AnswerForm } from "../answers.tsx";
import { hasEnded, needsOf, openItems } from "../attention.ts";
import { openTab } from "../nav.ts";
import { goOn, keyOf, NeedItem, Report, Waits } from "../needs.tsx";
import { useOrders } from "../orders.ts";
import { workspaceLook } from "../status.ts";
import { attempt, rpc, setPrefs, useApp, usePrefs } from "../store.ts";
import { Act, Button } from "../ui.tsx";

export function AskBar({ w }: { w: Workspace }) {
  const app = useApp();
  const bar = useRef<HTMLDivElement>(null);
  // The conversation itself says what went wrong, with the steps and the log.
  const needs = needsOf(app, w, true).filter((n) => n.kind !== "failed");
  const reports = w.archivedAt ? [] : openItems(app, w, true).filter((i) => i.kind === "report");
  // The keyboard goes to it. Nothing is answered by that.
  useOrders(w.id, (o) => {
    if (o.do !== "answer") return false;
    if (needs[0]?.kind === "terminal") openTab(w.id, { tab: "agent" });
    else bar.current?.querySelector<HTMLElement>("[data-next], .waits-do button")?.focus();
    return true;
  });
  return (
    <div className="needs-strip" ref={bar} data-part="answer">
      {needs.map((need) => <NeedItem key={keyOf(need)} w={w} need={need} />)}
      {hasEnded(w) && <Ended w={w} />}
      {reports.map((item) => <Report key={item.id} item={item} />)}
      <AskedAnother w={w} />
      <PausedByHand w={w} />
      {w.state === "running" && w.agent.ownLogin && !w.agent.signedOut && <OwnLogin w={w} />}
    </div>
  );
}

function Ended({ w }: { w: Workspace }) {
  const harness = useApp().harnesses.find((h) => h.id === w.harness)?.name ?? "The agent";
  const launch = (resume?: true) => attempt(() => rpc("agent.launch", { id: w.id, resume }));
  return (
    <Waits look={workspaceLook("stopped")} title={`${harness} ${w.terminals.some((t) => t.kind === "agent" && t.exitCode) ? "ended with an error" : "isn't running"}`} actions={<><Act run={() => launch()}>Start fresh</Act><Act run={() => launch(true)}>Continue its conversation</Act></>}>
      Its files and its branch are as it left them.
    </Waits>
  );
}

/** Somebody paused it on purpose, so it's nothing to be told off about. */
function PausedByHand({ w }: { w: Workspace }) {
  const project = useApp().projects.find((p) => p.id === w.projectId);
  if (!w.role || !project || crewOf(project).paused !== "person") return null;
  return (
    <Waits look={{ tone: "held", label: "Paused" }} title="Paused" actions={<Act icon={Play} run={() => goOn(w)}>Go on</Act>}>
      Agents that are at work finish. Nothing new starts, and it isn't told anything until you let it go on.
    </Waits>
  );
}

/** What it asked the orchestrator, or the agent that started it. A person may be quicker. */
function AskedAnother({ w }: { w: Workspace }) {
  const app = useApp();
  const [answering, setAnswering] = useState(false);
  const item = app.inbox.find((i) => i.workspaceId === w.id && i.kind === "ask" && i.to !== "user" && i.answeredAt === undefined);
  if (!item || w.archivedAt) return null;
  const who = app.workspaces.find((x) => x.id === item.to);
  return (
    <Waits look={workspaceLook("held")} title={`It asks ${who?.role ? "the orchestrator" : (who?.name ?? "another agent")}`} actions={!answering && <Button onClick={() => setAnswering(true)}>Answer it yourself</Button>} form={answering && <AnswerForm key={item.id} item={item} autoFocus onDone={() => setAnswering(false)} />}>{item.body}</Waits>
  );
}

/** Signed in by hand, in here. It's a waste to do that again for the next one. */
function OwnLogin({ w }: { w: Workspace }) {
  const l = useApp().logins.find((x) => x.own.includes(w.id));
  const { ownLogins = [] } = usePrefs();
  if (!l || ownLogins.includes(w.id)) return null;
  return (
    <Waits look={workspaceLook("ready")} title={`Somebody signed in to ${l.name} in here`} actions={<>
      <Button kind="ghost" onClick={() => setPrefs({ ownLogins: [...ownLogins, w.id].slice(-50) })}>Leave it so</Button>
      <Act run={() => attempt(() => rpc("login.adopt", { workspaceId: w.id }), "Every agent that can use it has it now, on every host")}>Use it for all agents</Act>
    </>}>No other agent has that login.</Waits>
  );
}
