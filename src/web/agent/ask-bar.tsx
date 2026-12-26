/** An agent's own Inbox entries, below its header on every tab. */

import { ChevronRight, Play } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { plain } from "../../core/untrusted.ts";
import { crewOf, type Workspace } from "../../shared/types.ts";
import { AnswerForm } from "../answers.tsx";
import { needText, nextInQueue, openItems } from "../attention.ts";
import { type Entry, inboxOf } from "../inbox.ts";
import { EntryView, goOn, Report, Waits } from "../needs.tsx";
import { useOrders } from "../orders.ts";
import { pathOf, workspacePath } from "../route.ts";
import { workspaceLook } from "../status.ts";
import { attempt, current, go, rpc, setPrefs, useApp, useNarrow, usePrefs, useRoute, useSeen } from "../store.ts";
import { Act, Button, IconButton } from "../ui.tsx";
import "./ask-bar.css";

type AgentEntry = Extract<Entry, { kind: "need" }>;

function ownEntries(app: ReturnType<typeof useApp>, w: Workspace, seen: Record<string, number>): AgentEntry[] {
  return inboxOf(app, seen).needs.filter((entry): entry is AgentEntry => entry.kind === "need" &&
    entry.need.kind !== "failed" &&
    (entry.w.id === w.id || (entry.need.kind === "publish" && entry.need.item.workspaceId === w.id && !w.archivedAt)));
}

/** `talking` while the conversation is in front, which has the whole of a report already. */
export function AskBar({ w, talking }: { w: Workspace; talking?: boolean }) {
  const app = useApp();
  const seen = useSeen();
  const route = useRoute();
  const narrow = useNarrow();
  const bar = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<{ key?: string; closed?: string }>({});
  const own = ownEntries(app, w, seen);
  const needs = own.filter((entry) => entry.key !== choice.closed);
  if (choice.closed && !own.some((entry) => entry.key === choice.closed)) setChoice({ key: choice.key });
  const last = useRef<AgentEntry>(undefined);
  const chosen = choice.key ?? last.current?.key;
  const found = needs.find((entry) => entry.key === chosen);
  const keep = last.current?.key === chosen ? last.current : undefined;
  const entry = found ?? keep ?? needs[0];
  const position = needs.findIndex((n) => n.key === entry?.key);
  const settled = !!entry && position < 0;
  const currentKey = useRef<string>(undefined);
  const focus = useRef(true);
  const focusAnswer = () => {
    const target = bar.current?.querySelector<HTMLElement>("[data-next]:not(:disabled)") ?? bar.current?.querySelector<HTMLElement>(".waits-do button:not(:disabled)");
    target?.focus();
    return !!target;
  };

  useLayoutEffect(() => {
    last.current = entry;
    currentKey.current = entry?.key;
    return () => { currentKey.current = undefined; };
  });
  useLayoutEffect(() => {
    if (focus.current && !narrow) {
      focus.current = false;
      focusAnswer();
    }
  }, [entry?.key, narrow]);

  const pick = (next: AgentEntry | undefined, closed?: string) => {
    focus.current = true;
    last.current = undefined;
    setChoice({ key: next?.key, closed });
  };

  const done = () => {
    if (!entry || currentKey.current !== entry.key) return;
    pick(nextInQueue(needs, ownEntries(current(), w, seen), entry.key), entry.key);
  };

  useOrders(w.id, (o) => {
    if (o.do !== "answer") return false;
    if (focusAnswer()) return true;
    const main = bar.current?.closest("main");
    const target = main?.querySelector<HTMLElement>('.publish-entry [data-next]:not(:disabled)');
    if (target) { target.focus(); return true; }
    const first = inboxOf(app, seen).needs.find((n) => n.kind === "need" && n.w.id === w.id);
    if (!first) return false;
    go(pathOf({ page: "inbox", item: first.key }));
    return true;
  });

  const reports = w.archivedAt ? [] : openItems(app, w, true).filter((i) => i.kind === "report");
  const next = needs[(position + 1) % needs.length];
  const publish = !settled && entry?.need.kind === "publish" ? entry.need : undefined;
  const atChanges = route.page === "workspace" && route.tab === "changes" && publish?.item.workspaceId === w.id;
  return (
    <div className="needs-strip" ref={bar} data-part="answer">
      {entry ? <div className="ask-entry">
        {needs.length > 1 && <div className="ask-position">
          <span>{settled ? "Inbox" : `${position + 1} of ${needs.length}`}</span>
          <IconButton icon={ChevronRight} label="Next entry" onClick={() => pick(next)} />
        </div>}
        {publish ? (!atChanges || needs.length > 1) && <Waits tone="needs" title={needText(publish, entry.w)} actions={
          !atChanges && <a className="btn" data-next="" href={`#${workspacePath(publish.item.workspaceId, "changes")}`}>Read the changes</a>
        } /> : <EntryView key={entry.key} entry={entry} whose={false} onDone={done} settled={settled} />}
        {settled && needs.length < 2 && <Button onClick={() => pick(next)}>{next ? "Next entry" : "Close"}</Button>}
      </div> : <>
        {reports.map((item) => <Report key={item.id} item={item} w={w} brief={talking} />)}
        <AskedAnother w={w} />
        <PausedByHand w={w} />
        {w.state === "running" && w.agent.ownLogin && !w.agent.signedOut && <OwnLogin w={w} />}
      </>}
    </div>
  );
}

function PausedByHand({ w }: { w: Workspace }) {
  const project = useApp().projects.find((p) => p.id === w.projectId);
  if (!w.role || !project || crewOf(project).paused !== "person") return null;
  return (
    <Waits look={workspaceLook("held")} title="Paused" actions={<Act icon={Play} run={() => goOn(w)}>Go on</Act>}>
      Agents that are at work finish. Nothing new starts, and it isn't told anything until you let it go on.
    </Waits>
  );
}

/** What it asked the orchestrator, or the agent that started it. A person may be quicker. */
function AskedAnother({ w }: { w: Workspace }) {
  const app = useApp();
  const narrow = useNarrow();
  const [answering, setAnswering] = useState<string>();
  const item = app.inbox.find((i) => i.workspaceId === w.id && i.kind === "ask" && i.to !== "user" && i.answeredAt === undefined);
  if (!item || w.archivedAt) return null;
  const who = app.workspaces.find((x) => x.id === item.to);
  return (
    <Waits look={workspaceLook("held")} title={`It asks ${who?.role ? "the orchestrator" : (plain(who?.name, 200) || "another agent")}`}
      actions={answering !== item.id && <Button onClick={() => setAnswering(item.id)}>Answer it yourself</Button>}
      form={answering === item.id && <AnswerForm key={item.id} item={item} autoFocus={!narrow} onDone={() => setAnswering(undefined)} />}>{plain(item.body, 4000)}</Waits>
  );
}

function OwnLogin({ w }: { w: Workspace }) {
  const l = useApp().logins.find((x) => x.own.includes(w.id));
  const { ownLogins = [] } = usePrefs();
  if (!l || ownLogins.includes(w.id)) return null;
  return (
    <Waits look={workspaceLook("ready")} title={`Somebody signed in to ${plain(l.name, 200)} in here`} actions={<>
      <Button kind="ghost" onClick={() => setPrefs({ ownLogins: [...ownLogins, w.id].slice(-50) })}>Leave it so</Button>
      <Act run={() => attempt(() => rpc("login.adopt", { workspaceId: w.id }), "Every agent that can use it has it now, on every host")}>Use it for all agents</Act>
    </>}>No other agent has that login.</Waits>
  );
}
