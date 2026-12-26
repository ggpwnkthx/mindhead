/** Signing in: once per provider, for every agent on every host that can use it. */

import { Check, ChevronDown, Copy, Ellipsis, ExternalLink, FolderGit2, GitBranch, Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppState, GitHost, LoginInfo, Protocol } from "../shared/types.ts";
import { ago, attempt, bytes, rpc, useApp, useClock } from "./store.ts";
import { toBase64 } from "./base64.ts";
import { TerminalPane } from "./terminal.tsx";
import { Act, Button, Confirm, copy, Dialog, Field, IconButton, type Item, Menu, Segmented, Spinner } from "./ui.tsx";
import { UsageMeters } from "./usage.tsx";
import "./logins.css";

const day = (at: number) => new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
const SOON = 14 * 86_400_000;
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

/** What a person should do something about. */
export function loginTrouble(l: LoginInfo): string | undefined {
  if (!l.signedIn || (l.use === "key" && l.key)) return undefined;
  if (l.problem) return l.problem;
  if (!l.renews && l.expiresAt && l.expiresAt < Date.now() + SOON) return l.expiresAt < Date.now() ? "It has run out. Sign in again." : `It runs out on ${day(l.expiresAt)}. Sign in again before that.`;
  return undefined;
}

/** The providers a harness works with. */
export const loginsOf = (app: AppState, harness: string) => app.logins.filter((l) => l.harnesses.some((h) => h.id === harness));

/** What a harness would work with in a project, in a few words. */
export function loginNote(app: AppState, harness: string, projectId: string): string | undefined {
  const all = loginsOf(app, harness);
  if (!all.length) return undefined;
  const reads = app.harnesses.find((h) => h.id === harness)?.secrets ?? [];
  const with_ = all.flatMap((l) => {
    const own = l.keyName && reads.includes(l.keyName) && app.secrets.some((s) => s.scope === projectId && s.name === l.keyName);
    const gets = own ? "key" : l.harnesses.find((h) => h.id === harness)!.gets;
    return gets ? [gets === "key" ? `${l.name} key` : loginTrouble(l) ? `${l.name}, needs a new sign-in` : l.name] : [];
  });
  return with_.length ? `With ${with_.length > 2 ? `${with_.slice(0, 2).join(", ")} and ${with_.length - 2} more` : list(with_)}` : all.some((l) => l.own.length) ? "Signed in in one workspace only" : "Not signed in yet";
}

// ── The page ─────────────────────────────────────────────────────────────

export function Logins() {
  const app = useApp();
  useClock();
  const [adding, setAdding] = useState<"service" | "git" | "models" | LoginInfo>();
  const models = app.logins.filter((l) => l.group === "models");
  const more = models.filter((l) => !l.ways.length && !l.key);
  const others = app.logins.filter((l) => l.group === "other");
  return (
    <>
      <h1>Logins</h1>
      <p className="lead">Sign in to each service once. Mindhead keeps the login on its own machine, renews it there, and hands it to every agent that can use it, on every host.</p>
      <section className="set">
        <h2>Models</h2>
        {models.filter((l) => !more.includes(l)).map((l) => <ProviderLogin key={l.id} login={l} />)}
        <Last action={<Menu align="end" search="Find a provider" items={[...more.map((l): Item => ({ label: l.name, note: `For ${list(l.harnesses.map((h) => h.name))}`, run: () => setAdding(l) })), "line", { label: "Another one", note: "Any that speaks OpenAI's or Anthropic's protocol, your own server included", always: true, run: () => setAdding("models") }]} trigger={(p) => <Button icon={Plus} {...p}>Add a provider</Button>} />}>{more.slice(0, 4).map((l) => l.name).join(", ")} and {more.length > 4 ? `${more.length - 4} others` : "any other"}, with an API key.</Last>
      </section>
      <section className="set">
        <h2>Git</h2>
        {app.logins.filter((l) => l.group === "git").map((l) => <GitLogin key={l.id} login={l} />)}
        <Last action={<Button icon={Plus} onClick={() => setAdding("git")}>Add a git host</Button>}>GitLab, Codeberg, Bitbucket, or a server of your own. Mindhead clones, pushes and opens pull requests with these from its own machine. An agent gets one only if you choose its project here.</Last>
      </section>
      <section className="set">
        <h2>Other services</h2>
        {others.map((l) => <OtherLogin key={l.id} login={l} />)}
        <Last action={<Button icon={Plus} onClick={() => setAdding("service")}>Add a service</Button>}>A package registry, a container registry, a cloud: whatever your agents' tools sign in to with a file in their home folder.</Last>
      </section>
      {adding === "service" ? <ServiceDialog onClose={() => setAdding(undefined)} /> : adding === "git" ? <GitDialog onClose={() => setAdding(undefined)} /> : adding === "models" ? <ModelsDialog onClose={() => setAdding(undefined)} /> : adding && <KeyDialog provider={adding.id} onClose={() => setAdding(undefined)} />}
    </>
  );
}

function Last({ children, action }: { children: ReactNode; action: ReactNode }) {
  return <div className="set-row"><div><small>{children}</small></div><div className="set-control">{action}</div></div>;
}

function ProviderLogin({ login: l }: { login: LoginInfo }) {
  const app = useApp();
  const [dialog, setDialog] = useState<"sign in" | "key" | "out">();
  const trouble = loginTrouble(l);
  const names = (gets: "login" | "key") => list(l.harnesses.filter((h) => h.gets === gets).map((h) => h.name));
  const takers = l.harnesses.filter((h) => h.account);
  const own = app.workspaces.filter((w) => l.own.includes(w.id));
  const both = l.signedIn && !!l.key && takers.length > 0;
  const use = (use: "login" | "key") => void attempt(() => rpc("login.update", { id: l.id, use }), "Agents started from now on use it");
  const items: Item[] = [
    ...(both ? [{ title: `${list(takers.map((h) => h.name))} ${takers.length > 1 ? "work" : "works"} with` }, { label: "The account", checked: l.use === "login", run: () => use("login") }, { label: "The API key", checked: l.use === "key", run: () => use("key") }, "line" as const] : []),
    ...(l.signedIn ? [{ label: "Sign in again", run: () => setDialog("sign in") }] : []),
    ...(l.renews ? [{ label: "Renew it now", note: l.renewedAt ? `Last time ${ago(l.renewedAt) === "now" ? "just now" : `${ago(l.renewedAt)} ago`}` : undefined, run: () => void attempt(() => rpc("login.renew", { id: l.id }), (ok) => (ok ? "Renewed, and every agent has the new one" : "It couldn't be renewed")) }] : []),
    { label: l.mine ? "Change it" : l.key ? "Change the API key" : "Add an API key", run: () => setDialog("key") },
    ...(l.signedIn || l.key ? [{ label: "Look now", note: "Ask the service how much is used", run: () => void attempt(() => rpc("usage.refresh", { provider: l.id }), "Asked") }] : []),
    ...(l.mine ? [{ label: "Remove it", danger: true, run: () => void attempt(() => rpc("service.delete", { id: l.id }), "Removed") }] : []),
    ...(l.key && !l.mine ? [{ label: "Delete the API key", danger: true, run: () => void attempt(() => rpc("secret.delete", { scope: "all", name: l.key! }), "Deleted") }] : []),
    ...(l.signedIn && takers.length > 1 ? ["line" as const, { title: "The account is for" }, ...takers.map((h) => allow(l, h))] : []),
    ...(l.signedIn ? ["line" as const, { label: "Sign out", note: "On every host at once", danger: true, run: () => setDialog("out") }] : []),
  ];
  return (
    <div className="set-row">
      <div>
        <b>{l.name}</b>
        {l.signedIn && (l.use === "login" || !l.key) && <small><Who l={l} />{names("login") && <> For {names("login")}.</>}</small>}
        {l.mine && <small>{l.mine.url}, {l.mine.models.length > 2 ? `${l.mine.models.length} models` : list(l.mine.models)}.</small>}
        {l.key && names("key") && <small>API key. For {names("key")}.</small>}
        {!l.signedIn && !l.key && <small>Not signed in. For {list(l.harnesses.map((h) => h.name))}.</small>}
        {trouble && <small className="warn">{trouble}</small>}
        {l.signedIn && !l.key && l.only && <small>{l.only}</small>}
        {own.map((w) => <small key={w.id}>Somebody signed in inside <a href={`#/w/${w.id}`}>{w.name}</a>. Only that one has it. <button type="button" className="link" onClick={() => void attempt(() => rpc("login.adopt", { workspaceId: w.id }), "Every agent that can use it has it now")}>Use it for all</button></small>)}
        <UsageMeters id={l.id} />
      </div>
      <div className="set-control">
        {trouble && <Button kind="primary" onClick={() => setDialog("sign in")}>Sign in again</Button>}
        {!l.signedIn && !l.key && l.keyName && <Button kind="ghost" onClick={() => setDialog("key")}>Use an API key</Button>}
        {!l.signedIn && l.ways.length > 0 && <Button onClick={() => setDialog("sign in")}>Sign in</Button>}
        {(l.signedIn || l.key) && <More l={l} items={items} />}
      </div>
      {dialog === "sign in" && <SignInDialog provider={l.id} onClose={() => setDialog(undefined)} />}
      {dialog === "key" && (l.mine ? <ModelsDialog login={l} onClose={() => setDialog(undefined)} /> : <KeyDialog provider={l.id} onClose={() => setDialog(undefined)} />)}
      {dialog === "out" && <SignOut l={l} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

/** Whether a harness gets the account, and why it doesn't although it may. */
function allow(l: LoginInfo, h: LoginInfo["harnesses"][number], why?: string): Item {
  return { label: h.name, checked: !h.off, note: h.off || h.gets ? undefined : why, run: () => void attempt(() => rpc("login.update", { id: l.id, without: l.harnesses.filter((x) => (x.id === h.id ? !x.off : x.off)).map((x) => x.id) })) };
}

function Who({ l }: { l: LoginInfo }) {
  return <>{l.account ?? l.accountName ?? "Signed in"}{l.renews ? ", renewed by Mindhead" : l.expiresAt ? `, until ${day(l.expiresAt)}` : ""}.</>;
}

function More({ l, items }: { l: LoginInfo; items: Item[] }) {
  return <Menu align="end" items={items} trigger={(p) => <IconButton icon={Ellipsis} label={`More for ${l.name}`} {...p} />} />;
}

function SignOut({ l, onClose }: { l: LoginInfo; onClose(): void }) {
  return (
    <Confirm title={`Sign out of ${l.name}?`} action="Sign out" danger onClose={onClose} run={async () => (await attempt(() => rpc("login.out", { id: l.id }), "Signed out everywhere")).ok}>
      <p>Mindhead deletes the login here and in every running workspace. {l.group === "models" ? "Agents that are at work can't go on without it. " : l.group === "git" ? "Projects there go back to git's own login on this machine. " : ""}Hosts that can't be reached now lose it when they are back.</p>
    </Confirm>
  );
}

function GitLogin({ login: l }: { login: LoginInfo }) {
  const [dialog, setDialog] = useState<"sign in" | "key" | "out">();
  const trouble = loginTrouble(l);
  const models = l.harnesses.filter((h) => h.account);
  const gets = (what: "login" | "key") => list(l.harnesses.filter((h) => h.gets === what).map((h) => h.name));
  const setGitOnly = (on: boolean) => void attempt(() => rpc("login.update", { id: l.id, gitOnly: on }), on ? "It is for git only now" : "Agents have it for models again");
  const items: Item[] = [
    ...(l.signedIn ? [{ label: "Sign in again", run: () => setDialog("sign in") }] : []),
    ...(l.keyName ? [{ label: l.key ? "Change the token for Copilot CLI" : "A separate token for Copilot CLI", note: l.key ? undefined : "One that can't touch your repositories", run: () => setDialog("key") }] : []),
    ...(l.signedIn && (!l.gitOnly || l.key) ? [{ label: "Look now", note: "Ask GitHub how much of Copilot is used", run: () => void attempt(() => rpc("usage.refresh", { provider: l.id }), "Asked") }] : []),
    ...(l.key ? [{ label: "Delete the token for Copilot CLI", danger: true, run: () => void attempt(() => rpc("secret.delete", { scope: "all", name: l.key! }), "Deleted") }] : []),
    ...(l.signedIn && models.length ? ["line" as const, { title: "This login is for Copilot's models in" },
      { label: "None, for git only", note: l.gitOnly ? "Mindhead alone has it" : "No agent gets it for models", checked: !!l.gitOnly, run: () => setGitOnly(!l.gitOnly) },
      // With it off, the ticks are kept but say nothing.
      ...(l.gitOnly ? [] : models.map((h) => allow(l, h, l.models === false ? "This account has no Copilot" : "Needs a sign-in with a code, not a token"))),
      ...(!l.gitOnly && l.models === false ? [{ label: "Ask GitHub about Copilot again", run: () => void attempt(() => rpc("login.models", { id: l.id }), (has) => (has ? "It has Copilot now" : "Still no Copilot, says GitHub")) }] : [])] : []),
    ...(l.signedIn ? ["line" as const, { label: "Sign out", note: "On every host at once", danger: true, run: () => setDialog("out") }] : []),
  ];
  return (
    <div className="set-row">
      <div>
        <b>{l.name}</b>
        <small>{l.signedIn ? <><Who l={l} /> {l.git!.kind === "other" ? "Mindhead clones and pushes with it." : `Mindhead clones, pushes and opens ${l.git!.kind === "gitlab" ? "merge" : "pull"} requests with it.`}</> : "Not signed in. Mindhead uses what git and gh on its machine are signed in with, if anything."}</small>
        {gets("login") && <small>{gets("login")} agents get it for Copilot's models, and can do with it whatever you can.</small>}
        {l.gitOnly && <small>It is for git only: no agent gets it for models.</small>}
        {!l.gitOnly && l.models === false && <small>GitHub says that this account has no Copilot, so {gets("login") ? "no other agents" : "agents don't"} get it for models.</small>}
        {gets("key") && <small>{gets("key")} has a token of its own.</small>}
        {l.note && <small>{l.note}</small>}
        {trouble && <small className="warn">{trouble}</small>}
        <UsageMeters id={l.id} />
      </div>
      <div className="set-control">
        {l.signedIn && <Projects who="agents" value={l.projects ?? []} onChange={(projects) => void attempt(() => rpc("login.update", { id: l.id, projects }))} />}
        {!l.signedIn && <Button onClick={() => setDialog("sign in")}>Sign in</Button>}
        {(l.signedIn || l.key) && <More l={l} items={items} />}
      </div>
      {dialog === "sign in" && (l.ways.length ? <SignInDialog provider={l.id} onClose={() => setDialog(undefined)} /> : <GitDialog address={l.git!.url} onClose={() => setDialog(undefined)} />)}
      {dialog === "key" && <KeyDialog provider={l.id} onClose={() => setDialog(undefined)} />}
      {dialog === "out" && <SignOut l={l} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

function OtherLogin({ login: l }: { login: LoginInfo }) {
  const [out, setOut] = useState(false);
  return (
    <div className="set-row">
      <div><b>{l.name}</b><small><code>{l.files?.map((f) => `~/${f}`).join(", ")}</code></small></div>
      <div className="set-control"><Projects value={l.projects ?? []} onChange={(projects) => void attempt(() => rpc("login.update", { id: l.id, projects }))} />
        <More l={l} items={[{ label: "Sign out", note: "On every host at once", danger: true, run: () => setOut(true) }]} /></div>
      {out && <SignOut l={l} onClose={() => setOut(false)} />}
    </div>
  );
}

/** Which projects' agents get a login. For git it is rather whether any do. */
function Projects({ value, onChange, who }: { value: "all" | string[]; onChange(value: "all" | string[]): void; who?: "agents" }) {
  const { projects } = useApp();
  const names = value === "all" ? ["Every project"] : projects.filter((p) => value.includes(p.id)).map((p) => p.name);
  const label = `${who ? "Git: " : ""}${names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0]?.replace(/^Every/, who ? "every" : "Every") ?? (who ? "only Mindhead" : "No project"))}`;
  const ids = value === "all" ? [] : value;
  return (
    <Menu sticky align="end" trigger={(p) => <button type="button" className="pick" aria-label={`For: ${label}`} {...p}><FolderGit2 /><span>{label}</span><ChevronDown className="chev" /></button>} items={[
      { title: who ? "Whose agents may use git with it themselves" : "Whose agents get it" },
      ...(who ? [{ label: "None, only Mindhead", note: "Agents publish through Mindhead, which asks you", checked: names.length === 0, run: () => onChange([]) }] : []),
      { label: "Every project", checked: value === "all", run: () => onChange("all") },
      "line",
      ...projects.map((p): Item => ({ label: p.name, checked: ids.includes(p.id), run: () => onChange(ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]) })),
      ...(who ? [{ title: "They can then push to, and read, every repository that you can" }] : []),
    ]} />
  );
}

// ── Signing in ───────────────────────────────────────────────────────────

/** A room that is there as long as the dialog. */
function useRoom(open: () => Promise<{ id: string }>, deps: unknown[]) {
  const app = useApp();
  const [id, setId] = useState<string>();
  const [error, setError] = useState<string>();
  // It leaves the state a while after it's done; the dialog still wants to say so.
  const last = useRef<AppState["rooms"][number]>(undefined);
  useEffect(() => {
    let gone = false;
    let mine: string | undefined;
    last.current = undefined;
    setId(undefined);
    setError(undefined);
    open().then((r) => { mine = r.id; if (gone) void rpc("login.close", { room: r.id }).catch(() => {}); else setId(r.id); }, (err) => gone || setError(err instanceof Error ? err.message : String(err)));
    return () => { gone = true; if (mine) void rpc("login.close", { room: mine }).catch(() => {}); };
  }, deps);
  const now = app.rooms.find((r) => r.id === id);
  if (now) last.current = now;
  return { room: now ?? (last.current?.id === id ? last.current : undefined), here: !!now, error };
}

/** `server` is for a GitHub that isn't github.com. */
export function SignInDialog({ provider, server, onClose }: { provider: string; server?: string; onClose(): void }) {
  const l = useApp().logins.find((x) => x.id === provider)!;
  // From another machine's browser, the page couldn't come back to this one.
  const near = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const [way, setWay] = useState(() => Math.max(0, near ? 0 : l.ways.findIndex((w) => !w.callback)));
  const chosen = l.ways[way];
  const ways = [...l.ways.map((w) => w.label), ...(l.git ? ["With a token"] : [])];
  const title = `Sign in to ${server ? new URL(server).host : l.name}`;
  const pick = ways.length > 1 && <div className="row"><Segmented label="How" value={String(way)} onChange={(v) => setWay(Number(v))} options={ways.map((label, i) => ({ value: String(i), label }))} /></div>;
  if (!chosen) return <Dialog size="wide" title={title} onClose={onClose}>{pick}<TokenForm address={server ?? l.git!.url} onClose={onClose} /></Dialog>;
  return <RoomDialog key={way} {...{ l, way, server, title, near, onClose }} pick={pick} />;
}

function RoomDialog({ l, way, server, title, near, pick, onClose }: { l: LoginInfo; way: number; server?: string; title: string; near: boolean; pick: ReactNode; onClose(): void }) {
  const [again, setAgain] = useState(0);
  const { room, here, error } = useRoom(() => rpc("login.open", { provider: l.id, way, server }), [again]);
  const [code, setCode] = useState("");
  const chosen = l.ways[way]!;
  const failed = error ?? (room?.state === "failed" ? room.detail : room && !here && room.state !== "done" ? "The room was closed." : undefined);
  const send = async () => { if (room && (await attempt(() => rpc("login.send", { room: room.id, text: code }))).ok) setCode(""); };
  if (room?.state === "done") {
    const users = l.harnesses.filter((h) => h.gets === "login").map((h) => h.name);
    return (
      <Dialog title={title} onClose={onClose} footer={<Button kind="primary" onClick={onClose}>Done</Button>}>
        <SignedIn as={room.detail}>{l.git ? "Mindhead uses it for your repositories there." : ""} {l.gitOnly ? "It is for git only, so no agent gets it for models." : users.length > 0 && `${list(users)} agents have it${l.git ? ", too, for Copilot's models" : ""}, on every host.`} {!l.gitOnly && l.models === false && "GitHub says that this account has no Copilot."} {l.renews ? "Mindhead renews it from now on." : l.expiresAt ? `It is good until ${day(l.expiresAt)}.` : ""}</SignedIn>
        {l.only && <p>{l.only}</p>}
      </Dialog>
    );
  }
  return (
    <Dialog size="wide" title={title} onClose={onClose}>
      {pick}
      {(chosen.note || l.harnesses.length > 0) && <p>{chosen.note} {server ? "For cloning, pushing and pull requests." : l.git ? (l.gitOnly ? "For cloning, pushing and pull requests. It is for git only, so no agent gets it for models." : `For cloning, pushing and pull requests, and for Copilot's models in ${list(l.harnesses.filter((h) => h.account).map((h) => h.name))}.`) : `For ${list(l.harnesses.filter((h) => h.account).map((h) => h.name))}.`}</p>}
      {chosen.callback && !near && <p className="notice">This way only works in a browser on the machine Mindhead runs on.</p>}
      {l.caution && !server && <p className="notice">{l.caution}</p>}
      {failed ? <div className="notice bad"><p>{failed}</p><Button onClick={() => setAgain(again + 1)}>Try again</Button></div>
        : !room || room.state === "making" ? <p><Spinner>{room?.detail ?? "Getting a room ready"}</Spinner></p>
        : <div className="sign-in-steps">
            {room.code && <span className="device-code"><code>{room.code}</code><IconButton icon={Copy} label="Copy the code" onClick={() => void attempt(() => copy(room.code!), "Copied")} /></span>}
            {room.url ? <a className="btn primary" href={room.url} target="_blank" rel="noreferrer"><ExternalLink />Open the sign-in page</a> : chosen.paste || chosen.callback || l.git ? <Spinner>Waiting for {l.name}</Spinner> : <span className="muted">Go on in its terminal:</span>}
            {room.url && chosen.paste && <form className="row" onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" placeholder="Paste the code the page shows" aria-label="The code the page shows" /><Button type="submit" disabled={!code.trim()}>Send</Button></form>}
            {room.url && !chosen.paste && <span className="muted">{room.code ? "Enter the code there. This closes by itself." : "This closes by itself once you have."}</span>}
          </div>}
      {room?.terminal && here && <div className="room-terminal"><TerminalPane workspace={room.id} terminal={room.terminal} shown focus={!chosen.paste && !failed} onFocus={() => {}} /></div>}
    </Dialog>
  );
}

function SignedIn({ as, children }: { as?: string; children: ReactNode }) {
  return <div className="signed-in"><Check /><div><b>Signed in{as ? ` as ${as}` : ""}</b><p>{children}</p></div></div>;
}

// ── Git hosts ────────────────────────────────────────────────────────────

export function GitDialog({ address, onClose }: { address?: string; onClose(): void }) {
  const [typed, setTyped] = useState("");
  const [chosen, setChosen] = useState(address);
  return (
    <Dialog size="wide" title={chosen ? `Sign in to ${chosen.replace(/^https?:\/\//, "")}` : "Add a git host"} onClose={onClose}>
      {chosen ? <TokenForm key={chosen} address={chosen} onClose={onClose} onBack={address ? undefined : () => setChosen(undefined)} /> : <>
        <div className="row">{["gitlab.com", "codeberg.org", "bitbucket.org"].map((h) => <Button key={h} icon={GitBranch} onClick={() => setChosen(h)}>{h}</Button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) setChosen(typed.trim()); }}>
          <Field label="Or its address" hint="A GitLab, Gitea, Forgejo or GitHub Enterprise of your own, or any server that speaks git over HTTPS.">
            <span className="row"><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="git.example.com" /><Button type="submit" kind="primary" disabled={!typed.trim()}>Continue</Button></span>
          </Field>
        </form>
      </>}
    </Dialog>
  );
}

/** Finds out what the server is, says what kind of token it takes, and tries it. */
function TokenForm({ address, onClose, onBack }: { address: string; onClose(): void; onBack?(): void }) {
  const app = useApp();
  const [host, setHost] = useState<GitHost>();
  const [error, setError] = useState<string>();
  const [user, setUser] = useState("");
  const [token, setToken] = useState("");
  const [done, setDone] = useState<{ id: string; account?: string; note?: string }>();
  const [browser, setBrowser] = useState(false);
  useEffect(() => { void rpc("git.look", { url: address }).then(setHost, (err) => setError(err instanceof Error ? err.message : String(err))); }, [address]);
  const enterprise = host?.kind === "github" && host.host !== "github.com";
  const send = async () => {
    setError(undefined);
    try { setDone(await rpc("git.login", { url: host!.url, token, user: user || undefined })); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };
  if (browser) return <SignInDialog provider="github" server={host!.url} onClose={onClose} />;
  const users = app.logins.find((l) => l.id === done?.id)?.harnesses.filter((h) => h.gets === "login").map((h) => h.name) ?? [];
  const gitOnly = app.logins.find((l) => l.id === done?.id)?.gitOnly;
  if (done) return <><SignedIn as={done.account}>Mindhead uses it for {app.projects.length ? "your" : "the"} projects on {host!.host}. {gitOnly ? "It is for git only, so no agent gets it for models." : users.length > 0 && `${list(users)} agents have it, too, for Copilot's models.`} {done.note}</SignedIn><div className="row end"><Button kind="primary" onClick={onClose}>Done</Button></div></>;
  const back = onBack && <Button kind="ghost" onClick={onBack}>Back</Button>;
  if (!host) return error ? <><p className="notice bad">{error}</p><div className="row">{back}</div></> : <p><Spinner>Asking {address}</Spinner></p>;
  return (
    <form className="token-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <p>{host.kind === "other" ? "Mindhead can clone from it and push to it. It doesn't know this kind of server well enough for pull requests and issues." : <>{host.name === host.host && <>This is {host.kind === "gitlab" ? "GitLab" : host.kind === "gitea" ? "Gitea or Forgejo" : host.kind === "github" ? "GitHub Enterprise" : "Bitbucket"}. </>}Make a token there and paste it here. It needs: {host.needs}.</>}</p>
      {host.url.startsWith("http:") && <p className="notice">This address isn't encrypted. Everybody on the way there can read the token.</p>}
      <div className="row">{host.tokenPage && <a className="btn" href={host.tokenPage} target="_blank" rel="noreferrer"><ExternalLink />Make a token</a>}{enterprise && <Button onClick={() => setBrowser(true)}>Sign in with a code instead</Button>}</div>
      {host.asksUser && <Field label={host.asksUser}><input value={user} autoComplete="off" onChange={(e) => setUser(e.target.value)} /></Field>}
      <Field label={host.kind === "other" ? "Token or password" : "Token"}><input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} /></Field>
      {error && <p className="notice bad">{error}</p>}
      <div className="row end">{back}<Act kind="primary" disabled={!token.trim() || (!!host.asksUser && !user.trim())} run={send}>Sign in</Act></div>
    </form>
  );
}

// ── Keys ─────────────────────────────────────────────────────────────────

export function KeyDialog({ provider, onClose, onStored }: { provider: string; onClose(): void; onStored?(): void }) {
  const l = useApp().logins.find((x) => x.id === provider)!;
  const [value, setValue] = useState("");
  const store = async () => { if ((await attempt(() => rpc("secret.set", { scope: "all", name: l.keyName!, value: value.trim() }), "Stored. Agents started from now on get it.")).ok) { onStored?.(); onClose(); } };
  const told = l.harnesses.filter((h) => h.model).map((h) => h.name);
  return (
    <Dialog title={l.git ? "A token for Copilot CLI" : `An API key for ${l.name}`} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!value.trim()} run={store}>Store</Act></>}>
      {l.keyNote && <p>{l.keyNote}</p>}
      <Field label={l.git ? "Token" : "Key"} hint={`For ${list(l.harnesses.filter((h) => h.key).map((h) => h.name))} in every project. One for a single project goes under Keys, as ${l.keyName}.`}><input type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && value.trim() && void store()} /></Field>
      {told.length > 0 && <p>Its models are then in the Model menu for {list(told)}. The others have them in their own.</p>}
      {l.keyPage && <a href={l.keyPage} target="_blank" rel="noreferrer">Make one at {new URL(l.keyPage).host}</a>}
    </Dialog>
  );
}

const SPEAKS: { value: Protocol; label: string; what: string }[] = [
  { value: "chat", label: "OpenAI chat", what: "Its address usually ends in /v1, and nearly every service and local server has it. For OpenCode, Pi and Crush." },
  { value: "responses", label: "OpenAI responses", what: "OpenAI's newer protocol, which Codex needs. For Codex, OpenCode, Pi and Crush." },
  { value: "anthropic", label: "Anthropic", what: "What Claude Code needs. The address often ends in /anthropic. For Claude Code, OpenCode, Pi and Crush." },
];

/** A service with models that Mindhead doesn't know. */
function ModelsDialog({ login: l, onClose }: { login?: LoginInfo; onClose(): void }) {
  const [v, setV] = useState({ name: l?.name ?? "", speaks: l?.mine?.speaks ?? ("chat" as Protocol), url: l?.mine?.url ?? "", models: l?.mine?.models.join(", ") ?? "", key: "" });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const store = async () => {
    const r = await attempt(() => rpc("service.put", { id: l?.id, name: v.name, speaks: v.speaks, url: v.url, models: v.models.split(/[\s,]+/).filter(Boolean), key: v.key || undefined }), "Stored. Agents started from now on have it.");
    if (r.ok) onClose();
  };
  return (
    <Dialog size="wide" title={l ? `Change ${l.name}` : "Another provider"} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!v.name.trim() || !v.url.trim() || !v.models.trim() || (!l && !v.key.trim())} run={store}>Store</Act></>}>
      <Field label="Name"><input autoFocus value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="Our gateway" /></Field>
      <div className="field"><span>It speaks</span><div className="row"><Segmented label="It speaks" value={v.speaks} onChange={(speaks) => set({ speaks })} options={SPEAKS.map(({ value, label }) => ({ value, label }))} /></div><small>{SPEAKS.find((s) => s.value === v.speaks)!.what}</small></div>
      <Field label="Address"><input className="mono" value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder={v.speaks === "anthropic" ? "https://api.example.com/anthropic" : "https://api.example.com/v1"} /></Field>
      <Field label="Models" hint="As the service calls them. The first is the usual one."><input className="mono" value={v.models} onChange={(e) => set({ models: e.target.value })} placeholder="big-model, small-model" /></Field>
      <Field label="Key" hint={l ? "Left empty, it stays as it is." : "If the service asks for none, any word will do."}><input type="password" autoComplete="new-password" value={v.key} onChange={(e) => set({ key: e.target.value })} /></Field>
    </Dialog>
  );
}

// ── Any other service ────────────────────────────────────────────────────

const LIKELY = /(^|\/)(\.npmrc|\.netrc|\.pypirc|auth\.json|hosts\.yml|credentials(\.\w+)?|config\.json|token(\.\w+)?|\.yarnrc\.yml|access_tokens\.db|application_default_credentials\.json)$/;

function ServiceDialog({ onClose }: { onClose(): void }) {
  const { projects } = useApp();
  const [how, setHow] = useState<"terminal" | "paste">("terminal");
  const [name, setName] = useState("");
  const [whose, setWhose] = useState<"all" | string[]>("all");
  const [path, setPath] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const images = projects.filter((p) => p.image);
  const [image, setImage] = useState("");
  const [room, setRoom] = useState<string>();
  const [found, setFound] = useState<{ path: string; size: number }[]>([]);
  const files = found.filter((f) => picked[f.path] ?? LIKELY.test(f.path)).map((f) => f.path);
  const save = async () => {
    const r = await attempt(() => (how === "paste"
      ? rpc("login.put", { name, projects: whose, files: { [path.trim().replace(/^~\//, "")]: toBase64(new TextEncoder().encode(text)) } })
      : rpc("login.save", { room: room!, name, files, projects: whose })), `Its agents have ${name} now`);
    if (r.ok) onClose();
  };
  const ready = !!name.trim() && (how === "paste" ? !!path.trim() && !!text : !!room && files.length > 0);
  return (
    <Dialog size="wide" title="Add a service" onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!ready} run={save}>Share with agents</Act></>}>
      <div className="grid">
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="npm" /></Field>
        <div className="field"><span>For</span><Projects value={whose} onChange={setWhose} /></div>
      </div>
      <div className="row"><Segmented label="How" value={how} onChange={(v) => setHow(v)} options={[{ value: "terminal", label: "Sign in in a terminal" }, { value: "paste", label: "Paste a file" }]} />
        {how === "terminal" && images.length > 0 && <select className="inline" value={image} onChange={(e) => setImage(e.target.value)} aria-label="With the tools of">{[{ id: "", name: "Mindhead's own tools" }, ...images.map((p) => ({ id: p.id, name: `${p.name}'s tools` }))].map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}</div>
      {how === "terminal" ? <>
        <ServiceRoom key={image} projectId={image || undefined} onRoom={setRoom} onFound={setFound} />
        <div className="found">
          {found.length ? <><p>Files written in there. Pick the ones the login is in:</p>{found.slice(0, 12).map((f) => <label key={f.path} className="check"><input type="checkbox" checked={files.includes(f.path)} onChange={(e) => setPicked({ ...picked, [f.path]: e.target.checked })} /><code>~/{f.path}</code><small>{f.size < 1024 ? `${f.size} bytes` : bytes(f.size) === "0 MB" ? `${Math.round(f.size / 1024)} KB` : bytes(f.size)}</small></label>)}</>
            : <p>Sign in with the service's own command, like <code>npm login</code>. The files it writes show up here. The terminal is gone when you close this.</p>}
        </div>
      </> : <>
        <Field label="Where, in the home folder"><input className="mono" value={path} onChange={(e) => setPath(e.target.value)} placeholder=".npmrc" /></Field>
        <Field label="What is in it"><textarea rows={6} className="mono" autoComplete="off" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} placeholder="//registry.npmjs.org/:_authToken=…" /></Field>
      </>}
    </Dialog>
  );
}

function ServiceRoom({ projectId, onRoom, onFound }: { projectId?: string; onRoom(id: string | undefined): void; onFound(files: { path: string; size: number }[]): void }) {
  const { room, here, error } = useRoom(() => rpc("login.open", { projectId }), []);
  const id = here && room?.state === "open" ? room.id : undefined;
  useEffect(() => {
    onRoom(id);
    onFound([]);
    if (!id) return;
    const timer = setInterval(() => void rpc("login.found", { room: id }).then(onFound, () => {}), 1500);
    return () => clearInterval(timer);
  }, [id]);
  const failed = error ?? (room?.state === "failed" ? room.detail : room && !here ? "The terminal was closed." : undefined);
  if (failed) return <p className="notice bad">{failed}</p>;
  return id ? <div className="room-terminal"><TerminalPane workspace={id} terminal={room!.terminal!} shown focus={false} onFocus={() => {}} /></div> : <p><Spinner>{room?.detail ?? "Getting a room ready"}</Spinner></p>;
}
