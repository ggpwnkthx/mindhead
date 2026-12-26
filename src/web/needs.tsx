/**
 * What waits for a person, in one form wherever it is shown: the sign, whose it
 * is where that isn't clear, what it is, the rest below that, and at the right
 * what can be done, the likeliest last. What counts is decided in attention.ts.
 */

import { Check, Play, RefreshCw } from "lucide-react";
import { type ReactNode, useState } from "react";
import { crewOf, type AppState, type InboxItem, type Workspace } from "../shared/types.ts";
import { hasEnded, type Need, needsOf, needText, openItems, wishOf } from "./attention.ts";
import { KeyDialog, loginsOf, SignInDialog } from "./logins.tsx";
import { openTab, openWorkspace } from "./nav.ts";
import { workspacePath } from "./route.ts";
import { type Look, type Status, workspaceLook } from "./status.ts";
import { attempt, firstLine, fullTitle, rpc, setPrefs, summary, useApp, useNarrow, usePrefs } from "./store.ts";
import { Act, Banner, Button, Menu } from "./ui.tsx";
import "./needs.css";

const NEEDS = workspaceLook("waiting");

/** The form. Without a tone it is only good to know. */
export function Waits({ look = NEEDS, tone, who, title, children, actions, form }: { look?: Look; tone?: "needs" | "failed"; who?: Workspace; title: ReactNode; children?: ReactNode; actions?: ReactNode; form?: ReactNode }) {
  return (
    <Banner tone={tone} look={look} actions={actions && <div className="waits-do">{actions}</div>}>
      <p>{who && <a className="waits-who" href={`#${workspacePath(who.id)}`}>{fullTitle(who)}</a>}<b>{title}</b>{children && <span>{children}</span>}</p>
      {form}
    </Banner>
  );
}

/** All of an agent's, under the header of its page: first what it needs, then what is good to know. */
export function Waiting({ w }: { w: Workspace }) {
  const app = useApp();
  // The page itself says what went wrong, with the steps and the log.
  const needs = needsOf(app, w, true).filter((n) => n.kind !== "failed");
  const [signIn, dialog] = useSignIn();
  const reports = w.archivedAt ? [] : openItems(app, w, true).filter((i) => i.kind === "report");
  return (
    <div className="needs-strip">
      {needs.map((need) => <NeedItem key={keyOf(need)} w={w} need={need} signIn={signIn} />)}
      {hasEnded(w) && <Ended w={w} />}
      {reports.map((item) => <Report key={item.id} item={item} />)}
      <AskedAnother w={w} />
      <PausedByHand w={w} />
      {w.state === "running" && w.agent.ownLogin && !w.agent.signedOut && <OwnLogin w={w} />}
      {dialog}
    </div>
  );
}

/** The one sentence about an agent in a list: what it needs, if it needs something, and what it is at otherwise. */
export function lineOf(app: AppState, w: Workspace, status: Status): string {
  const need = needsOf(app, w)[0];
  return (need && firstLine(needText(need, w))) || summary(w, status);
}

export const keyOf = (need: Need) => ("item" in need ? need.item.id : need.kind);

/** One of them. `who` is given where it isn't clear whose it is, as on Home. */
export function NeedItem({ w, need, who, signIn }: { w: Workspace; need: Need; who?: Workspace; signIn: AskSignIn }) {
  switch (need.kind) {
    case "question": return <Question item={need.item} who={who} />;
    case "publish": return <Wants item={need.item} who={who} />;
    case "signIn": return <SignIn w={w} who={who} ask={signIn} />;
    case "paused": return (
      <Waits tone="needs" who={who} title="Mindhead paused it after 30 new agents" actions={<Act kind="primary" icon={Play} data-next="" run={() => goOn(w)}>Go on</Act>}>
        Have a look at what it's doing, then let it go on. The count starts again from there.
      </Waits>
    );
    case "terminal": return (
      <Waits tone="needs" who={who} title="It waits for an answer in its terminal" actions={who && <Button onClick={() => openTab(w.id, { tab: "agent" })}>Open</Button>}>{w.agent.message}</Waits>
    );
    case "failed": return (
      <Waits tone="failed" look={workspaceLook("failed")} who={who} title="It couldn't be started" actions={<>
        <Button kind="ghost" onClick={() => openWorkspace(w.id)}>See why</Button>
        <Act icon={RefreshCw} run={() => attempt(() => rpc("workspace.start", { id: w.id }))}>Try again</Act>
      </>}>{needText(need, w)}</Waits>
    );
    case "setup": return (
      <Waits tone="failed" look={workspaceLook("failed")} who={who} title={`The setup command failed with exit code ${need.terminal.exitCode}`} actions={<>
        <Button kind="ghost" onClick={() => void attempt(() => rpc("terminal.close", { id: w.id, terminal: need.terminal.id }))}>Dismiss</Button>
        {who && <Button onClick={() => openTab(w.id, { tab: "terminal", terminal: need.terminal.id })}>See why</Button>}
      </>}>Its terminal shows why. The agent was started anyway.</Waits>
    );
  }
}

const goOn = (w: Workspace) => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: false }));

/** A box for an answer, and who gets it is said above. */
function Answer({ item, autoFocus, onDone }: { item: InboxItem; autoFocus?: boolean; onDone?(): void }) {
  const [text, setText] = useState("");
  const send = async () => { if (text.trim() && (await attempt(() => rpc("inbox.answer", { id: item.id, answer: text }), "Answered")).ok) onDone?.(); };
  return <form onSubmit={(e) => { e.preventDefault(); void send(); }}><input data-next="" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label="Your answer" autoFocus={autoFocus} /><Act kind="primary" icon={Check} disabled={!text.trim()} run={send}>Answer</Act></form>;
}

function Question({ item, who }: { item: InboxItem; who?: Workspace }) {
  const narrow = useNarrow();
  return <Waits tone="needs" who={who} title="It asks you" form={<Answer item={item} autoFocus={!who && !narrow} />}>{item.body}</Waits>;
}

function Wants({ item, who }: { item: InboxItem; who?: Workspace }) {
  const { title, body, branch } = wishOf(item);
  // An orchestrator may ask for one of its agents.
  const other = useApp().workspaces.find((x) => item.by && x.id === item.workspaceId)?.name;
  const answer = (approve: boolean) => attempt(() => rpc("inbox.publish", { id: item.id, approve }), approve ? (m) => m : "Declined");
  return (
    <Waits
      tone="needs" who={who} title={<>Wants to publish{other ? ` ${other}` : ""}{title ? `: ${title}` : other ? "" : " its branch"}</>}
      actions={<>
        {who && <Button kind="ghost" onClick={() => openTab(item.workspaceId, { tab: "changes" })}>Review</Button>}
        <Act run={() => answer(false)}>Decline</Act>
        <Act kind="primary" run={() => answer(true)}>Publish</Act>
      </>}
    >{(branch || body) && <>{branch && <>As <code>{branch}</code>{body && "\n"}</>}{body}</>}</Waits>
  );
}

/** It finished and said how it went. Nothing waits for that, so it isn't in amber. */
export function Report({ item, who }: { item: InboxItem; who?: Workspace }) {
  return <Waits look={workspaceLook("done")} who={who} title="It finished" actions={<Act run={() => attempt(() => rpc("inbox.answer", { id: item.id, answer: "read" }))}>Got it</Act>}>{item.body}</Waits>;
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
    <Waits look={workspaceLook("held")} title={`It asks ${who?.role ? "the orchestrator" : (who?.name ?? "another agent")}`} actions={!answering && <Button onClick={() => setAnswering(true)}>Answer it yourself</Button>} form={answering && <Answer key={item.id} item={item} autoFocus onDone={() => setAnswering(false)} />}>{item.body}</Waits>
  );
}

type AskSignIn = (w: Workspace, how: { sign?: string; key?: string }) => void;

/** The dialogs to sign in. They belong to the page and not to what asks for them: signing in ends that, but the dialog still has something to say. */
export function useSignIn(): [AskSignIn, ReactNode] {
  const app = useApp();
  const [open, setOpen] = useState<{ w: Workspace; sign?: string; key?: string }>();
  const close = () => setOpen(undefined);
  return [(w, how) => setOpen({ w, ...how }), open && (open.sign ? <SignInDialog provider={open.sign} onClose={close} /> : open.key && <KeyDialog provider={open.key} onClose={close} onStored={() => {
    // For a service that isn't the harness's own, that means its model as well.
    const model = app.logins.find((l) => l.id === open.key)?.harnesses.find((x) => x.id === open.w.harness)?.model;
    if (model) void attempt(() => rpc("workspace.model", { id: open.w.id, model }));
  }} />)];
}

function SignIn({ w, who, ask }: { w: Workspace; who?: Workspace; ask: AskSignIn }) {
  const app = useApp();
  const h = app.harnesses.find((x) => x.id === w.harness);
  const host = app.hosts.find((x) => x.id === w.hostId);
  const all = loginsOf(app, w.harness);
  const accounts = all.filter((l) => l.ways.length && l.harnesses.some((x) => x.id === w.harness && x.account));
  const keys = all.filter((l) => l.keyName);
  const again = accounts.some((l) => l.signedIn && l.use === "login");
  const refused = host?.logins === false;
  // Another service's model needs that service's key, and nothing else will do.
  const service = w.model && all.find((l) => l.harnesses.some((x) => x.id === w.harness && x.model) && `${w.model}/`.startsWith(`${l.id}/`));
  const keyKind = accounts.length ? "ghost" : "primary";
  const actions = service ? <Button kind="primary" data-next="" onClick={() => ask(w, { key: service.id })}>{service.key ? "Change the key" : "Add the key"}</Button>
    : refused ? <a className="btn" href="#/settings/hosts" data-next="">Hosts</a>
    : <>
      {keys.length === 1 ? <Button kind={keyKind} data-next={accounts.length ? undefined : ""} onClick={() => ask(w, { key: keys[0]!.id })}>Use an API key</Button>
        : keys.length > 1 && <Menu align="end" items={keys.map((l) => ({ label: l.name, run: () => ask(w, { key: l.id }) }))} trigger={(p) => <Button kind={keyKind} data-next={accounts.length ? undefined : ""} {...p}>Use an API key</Button>} />}
      {accounts.map((l) => <Button key={l.id} kind="primary" data-next="" onClick={() => ask(w, { sign: l.id })}>Sign in to {l.name}</Button>)}
    </>;
  return (
    <Waits tone="needs" who={who} actions={actions} title={service ? `There is no key for ${service.name}${service.key ? " that works" : ""}` : `${h?.name ?? w.harness} ${again && !refused ? "needs a new sign-in" : "isn't signed in"}`}>
      {service ? "Store one, and this agent starts by itself. Or switch its model." : refused ? `Logins aren't used on ${host.name}. ${h?.signIn?.how ?? ""} Or let them be used there.` : accounts.length ? "Once is enough for every agent on every host. This one then starts by itself." : keys.length ? "It works with an API key." : h?.signIn?.how}
    </Waits>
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
