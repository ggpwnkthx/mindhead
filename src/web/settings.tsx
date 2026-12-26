/** Settings. What can be saved at once is saved at once. */

import { Bell, BookOpen, Bot, CalendarClock, Check, ChevronLeft, CircleAlert, Copy, FolderGit2, IdCard, KeyRound, Keyboard, NotebookPen, Plus, RefreshCw, Server, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { newest, type Host, type ProjectConfig, type Schedule } from "../shared/types.ts";
import { AllowedModels } from "./allowed.tsx";
import { Logins } from "./logins.tsx";
import { ProjectDevices } from "./devices.tsx";
import { aboutModel, ModelPick } from "./models.tsx";
import { AT_ONCE, Several, useCrew } from "./orchestrator.tsx";
import { ProjectSkills, Skills } from "./skills.tsx";
import { Snippets } from "./snippets.tsx";
import { NETWORKS } from "./start.tsx";
import { ago, attempt, bytes, go, plural, rpc, setPrefs, signInLink, titleOf, toast, useApp, useClock, useNarrow, usePrefs } from "./store.ts";
import { Act, Button, Choice, Confirm, copy, Field, IconButton, keyName, Row, Segmented, Spinner, Switch } from "./ui.tsx";
import "./settings.css";

export function SettingsView({ section, item }: { section: string; item?: string }) {
  const app = useApp();
  const narrow = useNarrow();
  const link = (to: string, label: string, Icon?: typeof Server) => <a href={`#/settings/${to}`} aria-current={`${section}${item ? `/${item}` : ""}` === to ? "page" : undefined}>{Icon && <Icon />}{label}</a>;
  return (
    <main className="settings">
      <nav aria-label="Settings">
        {narrow ? <a href="#/"><ChevronLeft />Back</a> : <h1>Settings</h1>}
        {link("general", "General", SlidersHorizontal)}
        {link("hosts", "Hosts", Server)}
        {link("harnesses", "Harnesses", Bot)}
        {link("logins", "Logins", IdCard)}
        {link("skills", "Skills", BookOpen)}
        {link("snippets", "Templates", NotebookPen)}
        {link("keys", "Keys", KeyRound)}
        {link("schedules", "Schedules", CalendarClock)}
        {link("shortcuts", "Shortcuts", Keyboard)}
        <h2>Projects</h2>
        {app.projects.map((p) => <span key={p.id}>{link(`projects/${p.id}`, p.name, FolderGit2)}</span>)}
        {link("projects/new", "Add a project", Plus)}
      </nav>
      <div className="settings-body"><div className="settings-in">
        {section === "hosts" ? <Hosts /> : section === "harnesses" ? <Harnesses /> : section === "logins" ? <Logins /> : section === "skills" ? <Skills /> : section === "snippets" ? <Snippets /> : section === "keys" ? <Keys /> : section === "schedules" ? <Schedules /> : section === "shortcuts" ? <Shortcuts /> : section === "projects" ? (item && item !== "new" && app.projects.some((p) => p.id === item) ? <Project key={item} project={app.projects.find((p) => p.id === item)!} /> : <NewProject />) : <General />}
      </div></div>
    </main>
  );
}

/** Saves when it's left, or on Enter. */
function Text({ value, onSave, placeholder, label, mono, number, rows }: { value: string; onSave(value: string): void; placeholder?: string; label: string; mono?: boolean; number?: boolean; rows?: number }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const done = () => { if (text.trim() !== value) onSave(text.trim()); };
  const common = { value: text, placeholder, "aria-label": label, className: mono ? "mono" : "", onBlur: done };
  return rows ? <textarea rows={rows} {...common} onChange={(e) => setText(e.target.value)} /> : <input {...common} inputMode={number ? "decimal" : undefined} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setText(value); }} />;
}

function General() {
  const prefs = usePrefs();
  const supported = "Notification" in window;
  const [link, setLink] = useState("");
  const here = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const [permission, setPermission] = useState(supported ? Notification.permission : "denied");
  return (
    <>
      <h1>General</h1>
      <section className="set">
        <Row label="Theme" note="Terminals stay dark in both"><Segmented label="Theme" value={prefs.theme} onChange={(theme) => setPrefs({ theme })} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }]} /></Row>
        <Row label="Terminal text size"><Choice label="Terminal text size" value={String(prefs.terminalSize)} onChange={(v) => setPrefs({ terminalSize: Number(v) })} options={["11", "12", "13", "14", "15", "16", "18"].map((v) => ({ value: v, label: `${v} px` }))} /></Row>
        <Row label="Turn timer" note="Beside each agent: how long its turn has been running, and afterwards how long it took"><Switch label="Turn timer" on={prefs.turnTimer} onChange={(turnTimer) => setPrefs({ turnTimer })} /></Row>
        <Row label="Prompt cache countdown" note="Beside each agent that isn't working: how long its service keeps its context. After that the next message sends the whole context again, and pays for all of it. An estimate."><Switch label="Prompt cache countdown" on={prefs.cacheTimer} onChange={(cacheTimer) => setPrefs({ cacheTimer })} /></Row>
        <Row label="Notifications" note={!supported ? "This browser has none" : permission === "denied" ? "Blocked in the browser's settings for this address" : "When an agent needs you or is done, and this window is in the background"}>
          {permission === "granted" ? <span className="ok"><Check />On</span> : <Button icon={Bell} disabled={!supported || permission === "denied"} onClick={() => void Notification.requestPermission().then(setPermission)}>Turn on</Button>}
        </Row>
        <Row label="Another browser, or a phone" note={here ? <>Only on this machine now. For others, start Mindhead with <code>mindhead serve --listen 0.0.0.0</code></> : "A link that signs one in. It works once, within ten minutes"}>
          <Act run={async () => { const r = await attempt(signInLink); if (r.ok) setLink(r.value); }}>Make a link</Act>
        </Row>
      </section>
      {link && <div className="row link-made"><input readOnly className="mono" value={link} aria-label="Sign-in link" onFocus={(e) => e.target.select()} /><Button icon={Copy} onClick={() => void attempt(() => copy(link), "Copied")}>Copy</Button></div>}
    </>
  );
}

function Shortcuts() {
  const rows: [string, string][] = [["Search agents and commands", keyName("K")], ["New agent", keyName("J")], ["Go to the next one that needs you", keyName(".")], ["Agent above, below", `${keyName("↑")}, ${keyName("↓")}`], ["Review the changes", keyName("G")], ["Archive the agent you have open", keyName("E")], ["New shell", "Ctrl+`"], ["Shell to the right", keyName("D")], ["Side panel", keyName("\\")]];
  return <><h1>Shortcuts</h1><section className="set">{rows.map(([what, keys]) => <Row key={what} label={what}><kbd>{keys}</kbd></Row>)}</section><p className="muted">Everything else goes to the terminal. Tabs can be dragged to another group, or to an edge to split.</p></>;
}

// ── Hosts ────────────────────────────────────────────────────────────────

function Hosts() {
  const { hosts } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <header><h1>Hosts</h1>{!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a host</Button>}</header>
      <p className="lead">Machines agents run on. One needs an SSH server and Podman or Docker; Mindhead installs nothing else there and opens no port.</p>
      {adding && <NewHost onDone={() => setAdding(false)} />}
      {hosts.map((h) => <HostCard key={h.id} host={h} />)}
    </>
  );
}

function NewHost({ onDone }: { onDone(): void }) {
  const [v, setV] = useState({ target: "", name: "", port: "", identityFile: "", engine: "" });
  const [failed, setFailed] = useState<Host>();
  const set = (patch: Partial<typeof v>) => setV((now) => ({ ...now, ...patch }));
  const add = async () => {
    const r = await attempt(() => rpc("host.add", { target: v.target, name: v.name || undefined, port: Number(v.port) || undefined, identityFile: v.identityFile || undefined, engine: (v.engine || undefined) as Host["engine"] }));
    if (!r.ok) return;
    if (r.value.state === "online") { toast(`${r.value.name} is ready`); onDone(); } else setFailed(r.value);
  };
  if (failed) return <section className="card"><h2>{failed.name} was added, but can't be used yet</h2><pre>{failed.error}</pre><div className="row"><Act kind="primary" run={async () => { await rpc("host.probe", { id: failed.id }); onDone(); }}>Try again</Act><Button kind="ghost" onClick={onDone}>Close</Button></div></section>;
  return (
    <section className="card">
      <Field label="SSH target" hint="What you'd write after ssh. Names from your ssh config work, and its keys are used."><input autoFocus value={v.target} onChange={(e) => set({ target: e.target.value })} placeholder="you@build-server" onKeyDown={(e) => e.key === "Enter" && v.target.trim() && void add()} /></Field>
      <details><summary>Name, port, key, engine</summary><div className="grid">
        <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="build-server" /></Field>
        <Field label="Port"><input inputMode="numeric" value={v.port} onChange={(e) => set({ port: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Key file"><input value={v.identityFile} onChange={(e) => set({ identityFile: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Engine"><select value={v.engine} onChange={(e) => set({ engine: e.target.value })}><option value="">Whichever is there</option><option value="podman">Podman</option><option value="docker">Docker</option></select></Field>
      </div></details>
      <div className="row"><Act kind="primary" disabled={!v.target.trim()} run={add}>Connect</Act><Button kind="ghost" onClick={onDone}>Cancel</Button></div>
    </section>
  );
}

function HostCard({ host: h }: { host: Host }) {
  const f = h.facts;
  const [removing, setRemoving] = useState(false);
  const checks: [boolean, string][] = f ? [
    [f.seccomp, f.seccomp ? "System calls are filtered" : "This engine can't filter system calls"],
    [true, f.userns ? "A container's user ids aren't the host's" : "Containers share the host's user ids; agents run as one nobody has, never as root"],
    [f.nesting.ok, f.nesting.ok ? "Agents can run containers of their own" : `Agents can't run containers of their own: ${f.nesting.reason}`],
  ] : [];
  return (
    <section className="card host">
      <header><span className={`status ${h.state === "online" ? "ready" : h.state === "offline" ? "failed" : "stopped"}`} /><h2>{h.name}</h2><span className="muted grow">{h.ssh ? `${h.ssh.target}${h.ssh.port ? `:${h.ssh.port}` : ""}` : "Where Mindhead runs"}</span>
        <Act kind="ghost" icon={RefreshCw} run={() => attempt(() => rpc("host.probe", { id: h.id }))}>Check</Act>
        {h.ssh && <IconButton icon={Trash2} label="Remove this host" onClick={() => setRemoving(true)} />}
      </header>
      {h.state === "offline" && h.error && <pre>{h.error}</pre>}
      {f && <>
        <p>{f.engine === "podman" ? "Podman" : "Docker"} {f.engineVersion}{f.rootless ? ", rootless" : ""}. {f.os}, {f.cpus} CPUs, {bytes(f.memoryBytes)}.</p>
        <ul className="checks">{checks.map(([ok, text]) => <li key={text} className={ok ? "" : "bad"}>{ok ? <Check /> : <CircleAlert />}{text}</li>)}</ul>
        <Row label="Logins may be used here" note={h.ssh ? "Agents here get the logins they need. Whoever is root on this machine could read them" : "Agents here get the logins they need"}><Switch label="Logins may be used here" on={h.logins !== false} onChange={(logins) => void attempt(() => rpc("host.update", { id: h.id, logins }), logins ? "Its agents get their logins" : "Taken away from its agents")} /></Row>
        <div className="row"><span className="muted grow">Try it for real with <code>mindhead doctor --deep "{h.name}"</code></span><Act kind="ghost" run={() => attempt(() => rpc("host.prune", { id: h.id }), (gone) => (gone.length ? `Removed ${gone.length} outdated images` : "No outdated images"))}>Clean up images</Act></div>
      </>}
      {removing && <Confirm title={`Remove ${h.name}?`} action="Remove" onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("host.remove", { id: h.id }))).ok}><p>Mindhead forgets it. Nothing on the machine changes.</p></Confirm>}
    </section>
  );
}

// ── Harnesses ────────────────────────────────────────────────────────────

const when = (at: number) => (ago(at) === "now" ? "just now" : `${ago(at)} ago`);

/** To look at. What is written here is Mindhead's, and orchestrators go by it. */
function Harnesses() {
  const app = useApp();
  useClock(60_000);
  const host = (id: string) => app.hosts.find((h) => h.id === id)?.name ?? id;
  const { versions, about } = app;
  return (
    <>
      <header><h1>Harnesses</h1><Act icon={RefreshCw} run={() => attempt(() => rpc("harness.update", {}), "Looked for newer versions")}>Check now</Act></header>
      <p className="lead">The programs your agents are. At each start, Mindhead gets the newest version of each, and today's facts about the models you have a login or a key for. An orchestrator reads what is written here when it decides who does what.</p>
      {versions.problem && <p className="notice">The last look for newer versions failed: {versions.problem}</p>}
      {about.problem && <p className="notice">The facts about models are {about.at ? `from ${when(about.at)}` : "as they came with Mindhead"}: {about.problem}</p>}
      {app.harnesses.filter((h) => h.about).map((h) => {
        const models = [...new Map(app.projects.flatMap((p) => app.models[p.id]?.[h.id]?.list ?? []).map((m) => [m.id, m])).values()];
        const old = app.workspaces.filter((w) => w.harness === h.id && w.state === "running" && h.version && w.version !== newest(h, w.hostId));
        return (
          <section key={h.id} className="harness">
            <h2>{h.name}<span className="muted">{h.version}</span>{h.updating && <Spinner>Installing on {h.updating.map(host).join(", ")}</Spinner>}</h2>
            <p>{h.about}</p>
            {h.stuck?.map((s) => <p key={s.hostId} className="notice">It couldn't be installed on {host(s.hostId)}, so agents there get {s.version}: {s.why.split("\n")[0]}</p>)}
            {old.length > 0 && !h.updating && <p className="muted">Still on an older version until their next start: {old.map((w, i) => <span key={w.id}>{i ? ", " : ""}<a href={`#/w/${w.id}`}>{titleOf(w)}</a></span>)}</p>}
            {models.length > 0 && <details><summary>{plural(models.length, "model")}</summary><dl>{models.map((m) => <div key={m.id}><dt>{m.name}{m.of !== h.name && <small>{m.of}</small>}</dt><dd>{aboutModel(app, h.id, m.id) ?? "Mindhead knows nothing about this one."}</dd></div>)}</dl></details>}
          </section>
        );
      })}
      <p className="muted">{[versions.at && `Versions checked ${when(versions.at)}.`, about.at && `Facts about models from models.dev, ${when(about.at)}.`].filter(Boolean).join(" ")}</p>
    </>
  );
}

// ── Projects ─────────────────────────────────────────────────────────────

function NewProject() {
  return (
    <>
      <h1>Add a project</h1>
      <p className="lead">A git URL, or a folder on the machine Mindhead runs on. Agents work on copies of it.</p>
      <AddProject onAdded={(p) => go(`/settings/projects/${p.id}`)} />
    </>
  );
}

/** By address, or picked from what the git logins can see. */
export function AddProject({ onAdded }: { onAdded?(p: ProjectConfig): void }) {
  const app = useApp();
  const [source, setSource] = useState("");
  const [found, setFound] = useState<{ name: string; url: string; host: string; at?: string; private?: boolean }[]>();
  const hosts = app.logins.filter((l) => l.group === "git" && l.signedIn).map((l) => l.id).join();
  useEffect(() => { if (hosts) void rpc("project.found").then(setFound, () => setFound([])); }, [hosts]);
  const add = async (url = source) => { const r = await attempt(() => rpc("project.add", { source: url }), (p) => `Added ${p.name}`); if (r.ok) { setSource(""); onAdded?.(r.value); } };
  const words = source.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (found ?? []).filter((r) => !app.projects.some((p) => p.source === r.url) && words.every((w) => `${r.host}/${r.name} ${r.url}`.toLowerCase().includes(w))).slice(0, 8);
  return (
    <div className="add-project">
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (source.trim()) void add(); }}>
        <input autoFocus value={source} onChange={(e) => setSource(e.target.value)} placeholder={hosts ? "Search your repositories, or give an address" : "git@github.com:you/project.git"} aria-label="Git URL or folder" />
        <Act kind="primary" disabled={!/[/:]/.test(source)} run={() => add()}>Add project</Act>
      </form>
      {hosts && !found && <p><Spinner>Looking for your repositories</Spinner></p>}
      {shown.length > 0 && <ul className="repos">{shown.map((r) => <li key={r.url}><FolderGit2 /><span><b>{r.name}</b><small>{r.host}{r.private ? ", private" : ""}{r.at ? `, ${ago(Date.parse(r.at)) === "now" ? "just now" : `${ago(Date.parse(r.at))} ago`}` : ""}</small></span><Act run={() => add(r.url)}>Add</Act></li>)}</ul>}
      {!hosts && <p className="muted">A private one? <a href="#/settings/logins">Sign in to where it is</a>, unless git on this machine can reach it already.</p>}
    </div>
  );
}

function Project({ project: p }: { project: ProjectConfig }) {
  const app = useApp();
  const d = p.defaults;
  const { crew, harnesses, hosts, save: saveCrew } = useCrew(p.id);
  const lead = app.workspaces.find((w) => w.projectId === p.id && w.role);
  const [removing, setRemoving] = useState(false);
  const save = (patch: Partial<ProjectConfig>) => void attempt(() => rpc("project.update", { id: p.id, patch }), "Saved");
  const defaults = (patch: Partial<ProjectConfig["defaults"]>) => save({ defaults: { ...d, ...patch } });
  return (
    <>
      <h1>{p.name}</h1>
      <p className="lead"><code>{p.source}</code></p>
      <section className="set">
        <h2>Workspace</h2>
        <Row label="Setup command" note="Runs in every new workspace before the agent starts"><Text label="Setup command" mono value={p.setup ?? ""} onSave={(v) => save({ setup: v || undefined })} placeholder="bun install" /></Row>
        <Row label="Image" note="One with your toolchain. It needs glibc, so not Alpine"><Text label="Image" mono value={p.image ?? ""} onSave={(v) => save({ image: v || undefined })} placeholder="Mindhead's own, with Node, Bun, Python and C" /></Row>
        <Row label="Main branch"><Text label="Main branch" mono value={p.defaultBranch} onSave={(v) => v && save({ defaultBranch: v })} /></Row>
        <Row label="Ports that open by themselves" note="On this machine's localhost, as soon as something listens on them"><Text label="Ports that open by themselves" mono value={p.ports?.join(", ") ?? ""} onSave={(v) => save({ ports: v.split(/[\s,]+/).filter(Boolean).map(Number) })} placeholder="3000, 5432" /></Row>
        {app.devices.length > 0 && <Row label="Hardware" note="Boards on this machine that every agent of the project can use, one at a time"><ProjectDevices projectId={p.id} name={p.name} /></Row>}
        <Row label="Skills" note="Instructions and files this project's agents get"><ProjectSkills projectId={p.id} /></Row>
        <Row label="Memory limit" note="In MB, for everything in the workspace together"><Text label="Memory limit" number value={d.limits.memoryMb ? String(d.limits.memoryMb) : ""} onSave={(v) => defaults({ limits: { ...d.limits, memoryMb: Number(v) || undefined } })} placeholder="None" /></Row>
        <Row label="CPU limit"><Text label="CPU limit" number value={d.limits.cpus ? String(d.limits.cpus) : ""} onSave={(v) => defaults({ limits: { ...d.limits, cpus: Number(v) || undefined } })} placeholder="None" /></Row>
      </section>
      <section className="set">
        <h2>New agents start with</h2>
        <Row label="Harness"><Choice label="Harness" value={d.harness} onChange={(harness) => defaults({ harness })} options={app.harnesses.map((h) => ({ value: h.id, label: h.name }))} /></Row>
        <Row label="Model"><ModelPick projectId={p.id} harnesses={[d.harness]} value={{ [d.harness]: d.model }} onChange={(_, model) => defaults({ model })} /></Row>
        <Row label="Host"><Choice label="Host" value={d.host} onChange={(host) => defaults({ host })} options={app.hosts.map((h) => ({ value: h.id, label: h.name }))} /></Row>
        <Row label="Network"><Choice label="Network" value={d.egress.mode} onChange={(mode) => defaults({ egress: { ...d.egress, mode } })} options={NETWORKS} /></Row>
        {d.egress.mode === "allowlist" && <Row label="Allowed hosts" note="One per line"><Text label="Allowed hosts" mono rows={4} value={d.egress.allow.join("\n")} onSave={(v) => defaults({ egress: { mode: "allowlist", allow: v.split(/[\s,]+/).filter(Boolean) } })} placeholder="api.example.com" /></Row>}
        <Row label="Containers" note="They can run docker, podman and compose"><Switch label="Containers" on={d.nested} onChange={(nested) => defaults({ nested })} /></Row>
      </section>
      <section className="set">
        <h2>Orchestrator</h2>
        <Row label={lead ? "Running" : "Not started"} note="One agent that plans the work and has others do it side by side. They get the network and containers from above"><Button onClick={() => (lead ? go(`/w/${lead.id}`) : void attempt(() => rpc("orchestrator.begin", { projectId: p.id })).then((r) => r.ok && go(`/w/${r.value.id}`)))}>{lead ? "Open" : "Start"}</Button></Row>
        <Row label="It runs on" note={lead ? "From the next one on" : undefined}><Choice label="It runs on" value={crew.harness} onChange={(harness) => void saveCrew({ harness })} options={harnesses} /></Row>
        <Row label="Its model" note={lead ? "From the next one on" : undefined}><ModelPick label="Its model" projectId={p.id} harnesses={[crew.harness]} value={{ [crew.harness]: crew.model }} onChange={(_, model) => void saveCrew({ model })} /></Row>
        <Row label="Its agents may use"><Several label="Its agents may use" value={crew.harnesses} options={harnesses} onChange={(harnesses) => void saveCrew({ harnesses })} /></Row>
        <Row label="Their models" note="It may pick another one for a task"><ModelPick label="Their models" projectId={p.id} harnesses={crew.harnesses} value={crew.models ?? {}} onChange={(harness, model) => void saveCrew({ models: { ...crew.models, [harness]: model } })} /></Row>
        <Row label="Only these models" note="None picked: any that there is a login for"><div className="model-picks"><AllowedModels projectId={p.id} harnesses={crew.harnesses} value={crew.allowedModels ?? {}} onChange={(allowedModels) => void saveCrew({ allowedModels })} /></div></Row>
        <Row label="Its agents run on" note="With several, each goes where there is most room"><Several label="Its agents run on" value={crew.hosts} options={hosts} onChange={(hosts) => void saveCrew({ hosts })} /></Row>
        <Row label="At the same time" note="The others wait for their turn"><Choice label="Agents at the same time" value={String(crew.atOnce)} onChange={(v) => void saveCrew({ atOnce: Number(v) })} options={AT_ONCE} /></Row>
      </section>
      <section className="set">
        <h2>Publishing</h2>
        <Row label="When an agent wants to publish"><Choice label="When an agent wants to publish" value={p.publish} onChange={(publish) => save({ publish })} options={[{ value: "ask", label: "Ask me" }, { value: "allow", label: "Let it", note: "It can push its branch and open a pull request" }, { value: "deny", label: "Refuse" }]} /></Row>
      </section>
      <section className="set"><Row label="Remove this project" note="Its agents have to be removed first"><Button kind="danger" onClick={() => setRemoving(true)}>Remove</Button></Row></section>
      {removing && <Confirm title={`Remove ${p.name}?`} action="Remove" danger onClose={() => setRemoving(false)} run={async () => { const r = await attempt(() => rpc("project.remove", { id: p.id })); if (r.ok) go("/settings/general"); return r.ok; }}><p>Mindhead forgets its settings and schedules. The repository isn't touched.</p></Confirm>}
    </>
  );
}

// ── Keys ─────────────────────────────────────────────────────────────────

function Keys() {
  const app = useApp();
  const known = [...new Set(app.harnesses.flatMap((h) => h.secrets))];
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [scope, setScope] = useState("all");
  const users = (n: string) => app.harnesses.filter((h) => h.secrets.includes(n)).map((h) => h.name).join(", ");
  const store = async () => { if ((await attempt(() => rpc("secret.set", { name: name.trim(), value, scope }), "Stored. Agents started from now on get it.")).ok) { setName(""); setValue(""); } };
  return (
    <>
      <h1>Keys</h1>
      <p className="lead">Environment variables for your agents: keys for one project only, and whatever else their work needs. Keys for models in every project are easier to keep under <a href="#/settings/logins">Logins</a>. A key for one project goes before those. An agent can read what it gets.</p>
      {app.secrets.length > 0 && <section className="set">{app.secrets.map((s) => <Row key={s.scope + s.name} label={s.name} note={s.scope === "all" ? users(s.name) || "No harness reads this one" : `Every agent in ${app.projects.find((p) => p.id === s.scope)?.name ?? "a removed project"}`}><IconButton icon={Trash2} label={`Delete ${s.name}`} onClick={() => void attempt(() => rpc("secret.delete", s), "Deleted")} /></Row>)}</section>}
      <section className="card">
        <div className="grid">
          <Field label="Name"><input className="mono" value={name} onChange={(e) => setName(e.target.value)} list="known-keys" autoComplete="off" placeholder="ANTHROPIC_API_KEY" /><datalist id="known-keys">{known.map((k) => <option key={k} value={k}>{users(k)}</option>)}</datalist></Field>
          <Field label="Value"><input type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        </div>
        <Field label="For"><select value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">Every agent whose harness reads it</option>{app.projects.map((p) => <option key={p.id} value={p.id}>Every agent in {p.name}</option>)}</select></Field>
        <div className="row"><Act kind="primary" disabled={!name.trim() || !value} run={store}>Store key</Act></div>
      </section>
    </>
  );
}

// ── Schedules ────────────────────────────────────────────────────────────

const TIMES: { value: string; label: string }[] = [{ value: "0 6 * * 1-5", label: "Weekdays at 6:00" }, { value: "0 6 * * *", label: "Every day at 6:00" }, { value: "0 6 * * 1", label: "Mondays at 6:00" }, { value: "0 * * * *", label: "Every hour" }, { value: "", label: "Something else" }];

function Schedules() {
  const app = useApp();
  const [adding, setAdding] = useState(false);
  const [v, setV] = useState({ name: "", prompt: "", projectId: app.projects[0]?.id ?? "", harness: app.projects[0]?.defaults.harness ?? "claude", model: undefined as string | undefined, time: TIMES[0]!.value, cron: "" });
  const set = (patch: Partial<typeof v>) => setV((now) => ({ ...now, ...patch }));
  const add = async () => { if ((await attempt(() => rpc("schedule.put", { name: v.name, prompt: v.prompt, projectId: v.projectId, harness: v.harness, model: v.model, cron: v.time || v.cron, enabled: true }), "Scheduled")).ok) { setAdding(false); set({ name: "", prompt: "" }); } };
  const label = (s: Schedule) => TIMES.find((t) => t.value === s.cron)?.label ?? s.cron;
  return (
    <>
      <header><h1>Schedules</h1>{!adding && app.projects.length > 0 && <Button icon={Plus} onClick={() => setAdding(true)}>Add a schedule</Button>}</header>
      <p className="lead">Each run is a new agent with the same task. Mindhead has to be running then; a missed run is made up for once.</p>
      {adding && <section className="card">
        <Field label="Task"><textarea autoFocus rows={4} value={v.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="Update the dependencies, run the tests, and publish if they pass" /></Field>
        <div className="grid">
          <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="update-deps" /></Field>
          <Field label="When"><select value={v.time} onChange={(e) => set({ time: e.target.value })}>{TIMES.map((t) => <option key={t.label} value={t.value}>{t.label}</option>)}</select></Field>
          {!v.time && <Field label="Cron" hint="Minute, hour, day, month, weekday"><input className="mono" value={v.cron} onChange={(e) => set({ cron: e.target.value })} placeholder="30 9 * * 1-5" /></Field>}
          <Field label="Project"><select value={v.projectId} onChange={(e) => set({ projectId: e.target.value, model: undefined })}>{app.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Harness"><select value={v.harness} onChange={(e) => set({ harness: e.target.value, model: undefined })}>{app.harnesses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
          {app.harnesses.find((h) => h.id === v.harness)?.picks && <div className="field"><span>Model</span><div className="row"><ModelPick projectId={v.projectId} harnesses={[v.harness]} value={{ [v.harness]: v.model }} onChange={(_, model) => set({ model })} /></div></div>}
        </div>
        <div className="row"><Act kind="primary" disabled={!v.name.trim() || !v.prompt.trim() || !(v.time || v.cron)} run={add}>Add schedule</Act><Button kind="ghost" onClick={() => setAdding(false)}>Cancel</Button></div>
      </section>}
      {!adding && !app.schedules.length && <p className="muted">{app.projects.length ? "None yet." : "Add a project first."}</p>}
      {app.schedules.map((s) => (
        <section key={s.id} className="card">
          <header><h2>{s.name}</h2><span className="muted grow">{label(s)}</span><Act kind="ghost" run={() => attempt(() => rpc("schedule.run", { id: s.id }), "Started")}>Run now</Act><Switch label={`${s.name} is on`} on={s.enabled} onChange={(enabled) => void attempt(() => rpc("schedule.put", { ...s, enabled }))} /><IconButton icon={Trash2} label="Delete" onClick={() => void attempt(() => rpc("schedule.delete", { id: s.id }), "Deleted")} /></header>
          <p>{s.prompt}</p>
          <p className="muted">{s.enabled && s.nextRunAt ? `Next: ${new Date(s.nextRunAt).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Off"}{s.lastRunAt ? `. Last ran ${ago(s.lastRunAt) === "now" ? "just now" : `${ago(s.lastRunAt)} ago`}` : ""}</p>
        </section>
      ))}
    </>
  );
}
