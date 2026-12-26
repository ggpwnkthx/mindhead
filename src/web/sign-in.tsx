/** The dialogs that a login comes from: one flow for signing in, with an account, a token or a key. */

import { Copy, ExternalLink, GitBranch } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppState, GitHost, LoginInfo, Protocol } from "../shared/types.ts";
import { ProjectsPick } from "./agent-settings.tsx";
import { toBase64 } from "./base64.ts";
import { list } from "./login-words.ts";
import { day, roomLook } from "./status.ts";
import { attempt, bytes, rpc, useApp } from "./store.ts";
import { TerminalPane } from "./terminal.tsx";
import { Act, Button, copy, Dialog, Field, IconButton, Notice, Segmented, Spinner, StatusIcon } from "./ui.tsx";
import "./logins.css";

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

/**
 * Every way to sign in to one service: with its account, with a token for git, or with an API key.
 * `server` is for a GitHub that isn't github.com, and `how` for somebody who asked for the key.
 */
export function SignInDialog({ provider, server, how, onClose, onStored }: { provider: string; server?: string; how?: "key"; onClose(): void; onStored?(): void }) {
  const l = useApp().logins.find((x) => x.id === provider)!;
  // From another machine's browser, the page couldn't come back to this one.
  const near = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  // GitHub's key is a token for one harness, which is something else than signing in there.
  const last = l.git ? "With a token" : l.keyName && !l.mine ? "API key" : undefined;
  const ways = [...l.ways.map((w) => w.label), ...(last ? [last] : [])];
  const [way, setWay] = useState(() => (how === "key" ? l.ways.length : Math.max(0, near ? 0 : l.ways.findIndex((w) => !w.callback))));
  const chosen = l.ways[way];
  const title = `Sign in to ${server ? new URL(server).host : l.name}`;
  const pick = ways.length > 1 && <div className="row"><Segmented label="How" value={String(way)} onChange={(v) => setWay(Number(v))} options={ways.map((label, i) => ({ value: String(i), label }))} /></div>;
  if (chosen) return <RoomDialog key={way} {...{ l, way, server, title, near, onClose }} pick={pick} />;
  if (l.git) return <Dialog size="wide" title={title} onClose={onClose}>{pick}<TokenForm address={server ?? l.git.url} onClose={onClose} /></Dialog>;
  return <KeyDialog {...{ provider, title, pick, onClose, onStored }} />;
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
      {chosen.callback && !near && <Notice>This way only works in a browser on the machine Mindhead runs on.</Notice>}
      {l.caution && !server && <Notice>{l.caution}</Notice>}
      {failed ? <Notice tone="failed"><p>{failed}</p><Button onClick={() => setAgain(again + 1)}>Try again</Button></Notice>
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
  return <div className="signed-in"><StatusIcon look={roomLook({ state: "done" })} /><div><b>Signed in{as ? ` as ${as}` : ""}</b><p>{children}</p></div></div>;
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
  if (!host) return error ? <><Notice tone="failed">{error}</Notice><div className="row">{back}</div></> : <p><Spinner>Asking {address}</Spinner></p>;
  return (
    <form className="token-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <p>{host.kind === "other" ? "Mindhead can clone from it and push to it. It doesn't know this kind of server well enough for pull requests and issues." : <>{host.name === host.host && <>This is {host.kind === "gitlab" ? "GitLab" : host.kind === "gitea" ? "Gitea or Forgejo" : host.kind === "github" ? "GitHub Enterprise" : "Bitbucket"}. </>}Make a token there and paste it here. It needs: {host.needs}.</>}</p>
      {host.url.startsWith("http:") && <Notice>This address isn't encrypted. Everybody on the way there can read the token.</Notice>}
      <div className="row">{host.tokenPage && <a className="btn" href={host.tokenPage} target="_blank" rel="noreferrer"><ExternalLink />Make a token</a>}{enterprise && <Button onClick={() => setBrowser(true)}>Sign in with a code instead</Button>}</div>
      {host.asksUser && <Field label={host.asksUser}><input value={user} autoComplete="off" onChange={(e) => setUser(e.target.value)} /></Field>}
      <Field label={host.kind === "other" ? "Token or password" : "Token"}><input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} /></Field>
      {error && <Notice tone="failed">{error}</Notice>}
      <div className="row end">{back}<Act kind="primary" disabled={!token.trim() || (!!host.asksUser && !user.trim())} run={send}>Sign in</Act></div>
    </form>
  );
}

// ── Keys ─────────────────────────────────────────────────────────────────

export function KeyDialog({ provider, title, pick, onClose, onStored }: { provider: string; title?: string; /** The other ways, if there are any. */ pick?: ReactNode; onClose(): void; onStored?(): void }) {
  const l = useApp().logins.find((x) => x.id === provider)!;
  const [value, setValue] = useState("");
  const store = async () => { if ((await attempt(() => rpc("secret.set", { scope: "all", name: l.keyName!, value: value.trim() }), "Stored. Agents started from now on get it.")).ok) { onStored?.(); onClose(); } };
  const told = l.harnesses.filter((h) => h.model).map((h) => h.name);
  return (
    <Dialog size={pick ? "wide" : ""} title={title ?? (l.git ? "A token for Copilot CLI" : `An API key for ${l.name}`)} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!value.trim()} run={store}>Store</Act></>}>
      {pick}
      {l.keyNote && <p>{l.keyNote}</p>}
      <Field label={l.git ? "Token" : "Key"} hint={`For ${list(l.harnesses.filter((h) => h.key).map((h) => h.name))} in every project. One for a single project goes under Keys and variables, as ${l.keyName}.`}><input type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && value.trim() && void store()} /></Field>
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
export function ModelsDialog({ login: l, onClose }: { login?: LoginInfo; onClose(): void }) {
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

export function ServiceDialog({ onClose }: { onClose(): void }) {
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
        <div className="field"><span>For</span><ProjectsPick label="For" value={whose} onChange={setWhose} /></div>
      </div>
      <div className="row"><Segmented label="How" value={how} onChange={(v) => setHow(v)} options={[{ value: "terminal", label: "Sign in in a terminal" }, { value: "paste", label: "Paste a file" }]} />
        {how === "terminal" && images.length > 0 && <select className="inline" value={image} onChange={(e) => setImage(e.target.value)} aria-label="With the tools of">{[{ id: "", name: "Mindhead's own tools" }, ...images.map((p) => ({ id: p.id, name: `${p.name}'s tools` }))].map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}</div>
      {how === "terminal" ? <>
        <ServiceRoom key={image} projectId={image || undefined} onRoom={setRoom} onFound={setFound} />
        <div className="found-files">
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
  if (failed) return <Notice tone="failed">{failed}</Notice>;
  return id ? <div className="room-terminal"><TerminalPane workspace={id} terminal={room!.terminal!} shown focus={false} onFocus={() => {}} /></div> : <p><Spinner>{room?.detail ?? "Getting a room ready"}</Spinner></p>;
}

// ── Keys and variables ───────────────────────────────────────────────────

/** A variable in the environment: a key for one project only, or whatever else the agents' work needs. */
export function VariableDialog({ onClose }: { onClose(): void }) {
  const app = useApp();
  const known = [...new Set(app.harnesses.flatMap((h) => h.secrets))];
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [scope, setScope] = useState(app.projects[0]?.id ?? "all");
  const users = (n: string) => app.harnesses.filter((h) => h.secrets.includes(n)).map((h) => h.name).join(", ");
  const store = async () => { if ((await attempt(() => rpc("secret.set", { name: name.trim(), value, scope }), "Stored. Agents started from now on get it.")).ok) onClose(); };
  const provider = app.logins.find((l) => l.keyName === name.trim());
  return (
    <Dialog title="A key or variable" onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!name.trim() || !value} run={store}>Store</Act></>}>
      <p>An environment variable. An agent can read what it gets.</p>
      <Field label="Name" hint={provider ? (scope === "all" ? `This is ${provider.name}'s key, so it is kept with its login.` : `In this project, it goes before ${provider.name}'s login.`) : undefined}><input className="mono" value={name} onChange={(e) => setName(e.target.value)} list="known-keys" autoComplete="off" placeholder="STRIPE_TEST_KEY" /><datalist id="known-keys">{known.map((k) => <option key={k} value={k}>{users(k)}</option>)}</datalist></Field>
      <Field label="Value"><input type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
      <Field label="For"><select value={scope} onChange={(e) => setScope(e.target.value)}>{app.projects.map((p) => <option key={p.id} value={p.id}>Every agent in {p.name}</option>)}<option value="all">Every agent whose harness reads it</option></select></Field>
    </Dialog>
  );
}
