/** Each Inbox entry has the same words and actions wherever it is shown. */

import { ChevronRight, Play, RefreshCw } from "lucide-react";
import { createContext, type ReactNode, use, useState } from "react";
import { plain } from "../core/untrusted.ts";
import { crewOf, type Host, type InboxItem, type LoginInfo, type Workspace } from "../shared/types.ts";
import { AnswerForm, GotIt, PublishActs, QuestionText, useOther } from "./answers.tsx";
import { finishedLead, type Need, needText, publishWords, wishOf } from "./attention.ts";
import { Counts, useDiff } from "./changes.tsx";
import { ResetLeadButton } from "./dialogs.tsx";
import type { Entry } from "./inbox.ts";
import { KeyDialog, loginsOf, SignInDialog } from "./logins.tsx";
import { SkillWish } from "./public-skill.tsx";
import { branchOf } from "./repo.ts";
import { placePart, workspacePath } from "./route.ts";
import { hostLook, loginLook, loginTrouble, type Look, testLook, workspaceLook } from "./status.ts";
import { attempt, current, firstLine, markSeen, plural, rpc, useApp } from "./store.ts";
import { Act, Banner, Button, Hint, Menu, Spinner, StatusBadge, StatusDot } from "./ui.tsx";
import "./needs.css";

const NEEDS = workspaceLook("waiting");

export function Waits({ look = NEEDS, tone, title, children, actions, form }: { look?: Look; tone?: "needs" | "failed"; title: ReactNode; children?: ReactNode; actions?: ReactNode; form?: ReactNode }) {
  return (
    <div className="waits">
      <Banner tone={tone} look={look} actions={actions && <div className="waits-do">{actions}</div>}>
        <b className="waits-title">{title}</b>
        {children && <p>{children}</p>}
        {form}
      </Banner>
    </div>
  );
}

/** `whose` is set in the Inbox. On an agent's Changes tab the diff is already in view. */
export function EntryView({ entry, whose, onDone, settled }: { entry: Entry; whose: boolean; onDone?(): void; settled?: boolean }) {
  if (settled && entry.kind !== "login" && entry.kind !== "host" && !(entry.kind === "need" && entry.need.kind === "question")) {
    return <Waits look={workspaceLook("done")} title="This entry is dealt with" />;
  }
  switch (entry.kind) {
    case "need": return <NeedItem w={entry.w} need={entry.need} inInbox={whose} onDone={onDone} settled={settled} />;
    case "report": return <Report item={entry.item} w={entry.w} onDone={onDone} />;
    case "done": return <Finished w={entry.w} onDone={onDone} />;
    case "login": return <TroubledLogin login={entry.login} trouble={entry.trouble} onDone={onDone} settled={settled} />;
    case "host": return <OfflineHost host={entry.host} agents={entry.agents} onDone={onDone} settled={settled} />;
  }
}

function NeedItem({ w, need, inInbox, onDone, settled }: { w: Workspace; need: Need; inInbox: boolean; onDone?(): void; settled?: boolean }) {
  const project = useApp().projects.find((p) => p.id === w.projectId);
  const finish = async (job: () => Promise<{ ok: boolean }>) => { if ((await job()).ok) onDone?.(); };
  switch (need.kind) {
    case "question": return <Waits tone={settled ? undefined : "needs"} look={settled ? workspaceLook("done") : NEEDS} title={settled ? "This question is dealt with" : "It asks you"} form={<AnswerForm item={need.item} onDone={onDone} settled={settled} />}>{inInbox ? needText(need, w) : <QuestionText text={needText(need, w)} />}</Waits>;
    case "publish": return <Wants item={need.item} inInbox={inInbox} onDone={onDone} />;
    case "skill": return <SkillWish key={need.item.id} item={need.item} inInbox={inInbox} onDone={onDone} />;
    case "signIn": return <SignIn w={w} onDone={onDone} />;
    case "paused": return (
      <Waits tone="needs" title={`Mindhead paused it after ${(project && crewOf(project).startLimit) || "many"} new agents`} actions={<Act kind="primary" icon={Play} data-next="" run={() => finish(() => goOn(w))}>Go on</Act>}>
        Have a look at what it's doing, then let it go on. The count starts again from there.
      </Waits>
    );
    case "terminal": return (
      <Waits tone="needs" title={w.agent.failed && !w.agent.asks ? "Its last turn failed" : "It waits for an answer in its terminal"} actions={<a className="btn primary" data-next="" href={agentHref(w.id, "terminal")}>Open terminal</a>}>{plain(w.agent.message, 4000)}</Waits>
    );
    case "failed": return (
      <Waits tone="failed" look={workspaceLook("failed")} title="It couldn't be started" actions={<>
        <a className="btn ghost" href={agentHref(w.id)}>See why</a>
        <Act kind="primary" icon={RefreshCw} data-next="" run={() => finish(() => attempt(() => rpc("workspace.start", { id: w.id })))}>Try again</Act>
      </>}>{firstLine(needText(need, w))}</Waits>
    );
    case "setup": return (
      <Waits tone="failed" look={workspaceLook("failed")} title={`The setup command failed with exit code ${need.terminal.exitCode}`} actions={<>
        <Act kind="ghost" run={() => finish(() => attempt(() => rpc("terminal.close", { id: w.id, terminal: need.terminal.id })))}>Dismiss</Act>
        <a className="btn" data-next="" href={agentHref(w.id, "shell", need.terminal.id)}>See why</a>
      </>}>Its terminal shows why. The agent was started anyway.</Waits>
    );
  }
}

const agentHref = (...args: Parameters<typeof workspacePath>) => `#${workspacePath(...args)}`;
export const goOn = (w: Workspace) => attempt(() => rpc("orchestrator.pause", { projectId: w.projectId, paused: false }));

function Wants({ item, inInbox, onDone }: { item: InboxItem; inInbox: boolean; onDone?(): void }) {
  const other = useOther(item);
  const w = useApp().workspaces.find((w) => w.id === item.workspaceId);
  const { title, body, branch } = wishOf(item);
  const ref = branch || plain(w && branchOf(w), 250);
  return (
    <div className="publish-entry" data-part={inInbox ? undefined : "answer"}>
      <Waits tone="needs" title={publishWords({ title }, other)} actions={<>
        {inInbox && <a className="btn ghost" data-next="" href={agentHref(item.workspaceId, "changes")}>Read the changes</a>}
        <PublishActs item={item} onDone={onDone} />
      </>}>
        {ref && <>Branch <code>{ref}</code>{body && "\n"}</>}{body}
      </Waits>
      {inInbox && w && <ChangedFiles w={w} />}
    </div>
  );
}

function ChangedFiles({ w }: { w: Workspace }) {
  const { diff, error, reload } = useDiff(w);
  const files = diff?.files.slice(0, 100) ?? [];
  return (
    <section className="entry-files">
      <h3>Changed files {diff && <span>{diff.files.length}</span>}</h3>
      {error ? <div className="row"><Hint>{plain(error, 500)}</Hint><Button onClick={reload}>Try again</Button></div>
        : !diff && w.state === "running" ? <Spinner>Reading changed files</Spinner>
        : !files.length && <Hint>{diff ? "Nothing changed on this branch." : "Start the agent to read its changed files."}</Hint>}
      <ul>{files.map((f) => {
        const name = <><span>{plain(f.path, 500)}</span><Counts add={f.additions} del={f.deletions} /></>;
        return <li key={f.path}>{f.path.length <= 4096 ? <a href={agentHref(w.id, "changes", placePart(f.path))}>{name}</a> : <div>{name}</div>}</li>;
      })}</ul>
      {(diff?.truncated || (diff && diff.files.length > files.length)) && <Hint>More changes on the Changes tab.</Hint>}
    </section>
  );
}

/** It finished and said how it went. Nothing waits for that. `brief` is one line, for where all of it can be read below. */
export function Report({ item, w, onDone, brief }: { item: InboxItem; w?: Workspace; onDone?(): void; brief?: boolean }) {
  if (brief) return (
    <div className="waits-brief"><StatusDot look={workspaceLook("done")} quiet /><b>It finished</b><span>{firstLine(plain(item.body, 500))}</span><GotIt item={item} mark={w && (() => markSeen(w.id))} onDone={onDone} /></div>
  );
  return <Finished w={w} item={item} onDone={onDone} />;
}

function Finished({ w, item, onDone }: { w?: Workspace; item?: InboxItem; onDone?(): void }) {
  const app = useApp();
  const tests = w?.tests;
  return (
    <>
      <Waits look={workspaceLook("done")} title="It finished" actions={<>
        {w && <a className="btn ghost" href={agentHref(w.id, "changes")}>Read the changes</a>}
        {w && finishedLead(app, w) && <ResetLeadButton w={w} />}
        <GotIt item={item} mark={w && (() => markSeen(w.id))} onDone={onDone} />
      </>}>{plain(item?.body || w?.agent.message, 4000)}</Waits>
      {w && <div className="entry-results">
        <a href={agentHref(w.id, "tests")}>{tests ? <>
          <StatusBadge look={testLook(tests.state)} />
          {tests.countsKnown !== false && ` ${tests.totals.passed} passed, ${tests.totals.failed} failed`}
        </> : "Read tests"}</a>
        <ChangeLink w={w} />
      </div>}
    </>
  );
}

export function ChangeLink({ w }: { w: Workspace }) {
  const { files, additions, deletions } = w.changes ?? {};
  return files ? <a className="entry-change-link" href={agentHref(w.id, "changes")}>{plural(files, "file")} <Counts add={additions ?? 0} del={deletions ?? 0} /></a> : null;
}

export function OpenAgent({ w }: { w: Workspace }) {
  return <a className="btn ghost" href={agentHref(w.id)}>Open agent <ChevronRight aria-hidden="true" /></a>;
}

/** What came of a check that changed nothing. Always in the page, so that a screen reader follows it. */
const Said = ({ children }: { children: ReactNode }) => <p className="waits-said" role="status">{children}</p>;

function TroubledLogin({ login, trouble, onDone, settled }: { login: LoginInfo; trouble: string; onDone?(): void; settled?: boolean }) {
  const ask = use(SignInContext);
  const look = loginLook(login);
  const [said, setSaid] = useState("");
  const renew = async () => {
    setSaid("");
    const result = await attempt(async () => {
      if (!await rpc("login.renew", { id: login.id })) return false;
      const live = (await rpc("state")).logins.find((l) => l.id === login.id);
      return !live || !loginTrouble(live);
    });
    if (!result.ok) return;
    if (result.value) onDone?.();
    else setSaid("That didn't help. It still needs a new sign-in.");
  };
  const afterClose = () => {
    const live = current().logins.find((l) => l.id === login.id);
    if (!live || !loginTrouble(live)) onDone?.();
  };
  if (settled) return <Waits look={workspaceLook("done")} title="This entry is dealt with" />;
  return <Waits tone="needs" look={look} title={look.label} form={<Said>{said}</Said>} actions={<>
    <a className="btn ghost" href="#/settings/logins">Logins</a>
    {login.renews && <Act run={renew}>Renew login</Act>}
    {(login.ways.length > 0 || login.keyName) && <Button kind="primary" data-next="" onClick={() => ask({ sign: login.id, afterClose })}>Sign in to {plain(login.name, 200)}</Button>}
  </>}>{plain(trouble, 4000)}</Waits>;
}

function OfflineHost({ host, agents, onDone, settled }: { host: Host; agents: number; onDone?(): void; settled?: boolean }) {
  const live = useApp().hosts.find((h) => h.id === host.id);
  const resolved = !live || live.state === "online";
  const [said, setSaid] = useState("");
  const check = async () => {
    setSaid("");
    const result = await attempt(async () => {
      await rpc("host.probe", { id: host.id });
      const checked = (await rpc("state")).hosts.find((h) => h.id === host.id);
      return checked && checked.state !== "online" ? checked.state : undefined;
    });
    if (!result.ok) return;
    if (!result.value) onDone?.();
    else setSaid(`Checked just now. It is still ${result.value}.`);
  };
  if (settled && resolved) return <Waits look={workspaceLook("done")} title="This entry is dealt with" />;
  const look = hostLook(live ?? host);
  return <Waits tone={look.tone === "failed" ? "failed" : undefined} look={look} title={look.label} form={<Said>{said}</Said>} actions={<>
    <a className="btn ghost" href="#/settings/hosts">Hosts</a>
    <Act kind="primary" icon={RefreshCw} data-next="" run={check}>Check host</Act>
  </>}>{plural(agents, "agent")} on it.{live?.error && <>{"\n"}{plain(live.error, 4000)}</>}</Waits>;
}

type SignInRequest = { w?: Workspace; sign?: string; key?: string; afterClose?(): void };
const SignInContext = createContext<(request: SignInRequest) => void>(() => {});

/** Around the whole window: the dialogs to sign in. They don't belong to what asks for them, since signing in ends that, but the dialog still has something to say. */
export function SignIns({ children }: { children: ReactNode }) {
  const app = useApp();
  const [open, setOpen] = useState<SignInRequest>();
  const close = () => { setOpen(undefined); open?.afterClose?.(); };
  return (
    <SignInContext value={setOpen}>
      {children}
      {open && (open.sign ? <SignInDialog provider={open.sign} onClose={close} /> : open.key && <KeyDialog provider={open.key} onClose={close} onStored={() => {
        // For a service that isn't the harness's own, that means its model as well.
        if (!open.w) return;
        const w = open.w;
        const model = app.logins.find((l) => l.id === open.key)?.harnesses.find((x) => x.id === w.harness)?.model;
        if (model) void attempt(() => rpc("workspace.model", { id: w.id, model }));
      }} />)}
    </SignInContext>
  );
}

function SignIn({ w, onDone }: { w: Workspace; onDone?(): void }) {
  const ask = use(SignInContext);
  const app = useApp();
  const afterClose = () => {
    if (!current().workspaces.find((agent) => agent.id === w.id)?.agent.signedOut) onDone?.();
  };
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
  const actions = service ? <Button kind="primary" data-next="" onClick={() => ask({ w, key: service.id, afterClose })}>{service.key ? "Change the key" : "Add the key"}</Button>
    : refused ? <a className="btn" href="#/settings/hosts" data-next="">Hosts</a>
    : <>
      {keys.length === 1 ? <Button kind={keyKind} data-next={accounts.length ? undefined : ""} onClick={() => ask({ w, key: keys[0]!.id, afterClose })}>Use an API key</Button>
        : keys.length > 1 && <Menu align="end" items={keys.map((l) => ({ label: l.name, run: () => ask({ w, key: l.id, afterClose }) }))} trigger={(p) => <Button kind={keyKind} data-next={accounts.length ? undefined : ""} {...p}>Use an API key</Button>} />}
      {accounts.map((l) => <Button key={l.id} kind="primary" data-next="" onClick={() => ask({ w, sign: l.id, afterClose })}>Sign in to {l.name}</Button>)}
    </>;
  return (
    <Waits tone="needs" actions={actions} title={service ? `There is no key for ${service.name}${service.key ? " that works" : ""}` : `${h?.name ?? w.harness} ${again && !refused ? "needs a new sign-in" : "isn't signed in"}`}>
      {service ? "Store one, and this agent starts by itself. Or switch its model." : refused ? `Logins aren't used on ${host.name}. ${plain(h?.signIn?.how, 4000) ?? ""} Or let them be used there.` : accounts.length ? "Once is enough for every agent on every host. This one then starts by itself." : keys.length ? "It works with an API key." : plain(h?.signIn?.how, 4000)}
    </Waits>
  );
}
