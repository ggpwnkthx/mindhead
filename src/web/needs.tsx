/**
 * What waits for a person, in one form wherever it is shown: the sign, whose it
 * is where that isn't clear, what it is, the rest below that, and at the right
 * what can be done, the likeliest last. What counts is decided in attention.ts.
 */

import { Play, RefreshCw } from "lucide-react";
import { createContext, type ReactNode, use, useCallback, useState } from "react";
import type { InboxItem, Workspace } from "../shared/types.ts";
import { AnswerForm, GotIt, PublishActs, useOther } from "./answers.tsx";
import { type Need, needText, publishWords, wishOf } from "./attention.ts";
import type { Entry } from "./inbox.ts";
import { KeyDialog, loginsOf, SignInDialog } from "./logins.tsx";
import { openTab, openWorkspace } from "./nav.ts";
import { workspacePath } from "./route.ts";
import { hostLook, loginLook, type Look, workspaceLook } from "./status.ts";
import { attempt, fullTitle, plural, rpc, useApp, useNarrow } from "./store.ts";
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

/** An entry of the Inbox with everything there is to do about it. `whose` is for where it isn't clear which agent it is about. */
export function EntryView({ entry: e, whose, onDone }: { entry: Entry; whose: boolean; onDone?(): void }) {
  switch (e.kind) {
    case "need": return <NeedItem w={e.w} need={e.need} who={whose ? e.w : undefined} onDone={onDone} />;
    case "report": return <Report item={e.item} who={whose ? e.w : undefined} />;
    case "done": return <Waits look={workspaceLook("done")} who={whose ? e.w : undefined} title="It finished" actions={<Button onClick={() => openWorkspace(e.w.id)}>Open agent</Button>}>{e.w.agent.message}</Waits>;
    case "login": return <Waits tone="needs" look={loginLook(e.login)} title={`${e.login.name}: ${loginLook(e.login).label}`} actions={<a className="btn" href="#/settings/logins" data-next="">Logins</a>}>{e.trouble}</Waits>;
    case "host": return <Waits tone="failed" look={hostLook(e.host)} title={`${e.host.name}: ${hostLook(e.host).label}`} actions={<a className="btn" href="#/hosts" data-next="">Hosts</a>}>{`${plural(e.agents, "agent")} on it. ${e.host.error ?? ""}`}</Waits>;
  }
}

export const keyOf = (need: Need) => ("item" in need ? need.item.id : need.kind);

/** One of them. `who` is given where it isn't clear whose it is, as in the Inbox. */
export function NeedItem({ w, need, who, onDone }: { w: Workspace; need: Need; who?: Workspace; onDone?(): void }) {
  switch (need.kind) {
    case "question": return <Question item={need.item} who={who} onDone={onDone} />;
    case "publish": return <Wants item={need.item} who={who} />;
    case "signIn": return <SignIn w={w} who={who} />;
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

export const goOn = (w: Workspace) => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: false }));

function Question({ item, who, onDone }: { item: InboxItem; who?: Workspace; onDone?(): void }) {
  const narrow = useNarrow();
  return <Waits tone="needs" who={who} title="It asks you" form={<AnswerForm key={item.id} item={item} autoFocus={!narrow} onDone={onDone} />}>{item.body}</Waits>;
}

function Wants({ item, who }: { item: InboxItem; who?: Workspace }) {
  const wish = wishOf(item);
  const { body, branch } = wish;
  const other = useOther(item);
  return (
    <Waits tone="needs" who={who} title={publishWords(wish, other)} actions={<PublishActs item={item} review={!!who} />}>
      {(branch || body) && <>{branch && <>As <code>{branch}</code>{body && "\n"}</>}{body}</>}
    </Waits>
  );
}

/** It finished and said how it went. Nothing waits for that, so it isn't in amber. */
export function Report({ item, who }: { item: InboxItem; who?: Workspace }) {
  return <Waits look={workspaceLook("done")} who={who} title="It finished" actions={<GotIt item={item} />}>{item.body}</Waits>;
}

type AskSignIn = (w: Workspace, how: { sign?: string; key?: string }) => void;
const SignInContext = createContext<AskSignIn>(() => {});

/** Around the whole window: the dialogs to sign in. They don't belong to what asks for them, since signing in ends that, but the dialog still has something to say. */
export function SignIns({ children }: { children: ReactNode }) {
  const app = useApp();
  const [open, setOpen] = useState<{ w: Workspace; sign?: string; key?: string }>();
  const close = () => setOpen(undefined);
  const ask = useCallback<AskSignIn>((w, how) => setOpen({ w, ...how }), []);
  return (
    <SignInContext value={ask}>
      {children}
      {open && (open.sign ? <SignInDialog provider={open.sign} onClose={close} /> : open.key && <KeyDialog provider={open.key} onClose={close} onStored={() => {
        // For a service that isn't the harness's own, that means its model as well.
        const model = app.logins.find((l) => l.id === open.key)?.harnesses.find((x) => x.id === open.w.harness)?.model;
        if (model) void attempt(() => rpc("workspace.model", { id: open.w.id, model }));
      }} />)}
    </SignInContext>
  );
}

function SignIn({ w, who }: { w: Workspace; who?: Workspace }) {
  const ask = use(SignInContext);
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
    : refused ? <a className="btn" href="#/hosts" data-next="">Hosts</a>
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
