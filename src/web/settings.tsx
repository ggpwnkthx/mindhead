/** Settings. What can be saved at once is saved at once. What there is and where, is in settings-index.ts. */

import { Bell, BookOpen, Bot, CalendarClock, ChevronDown, Copy, FolderGit2, IdCard, Keyboard, NotebookPen, Plus, RefreshCw, Server, SlidersHorizontal, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { newest, type Host, type ProjectConfig, type Schedule } from "../shared/types.ts";
import { AgentRows, CrewRows, Rare, Setting, TextSetting } from "./agent-settings.tsx";
import { ProjectDevices } from "./devices.tsx";
import { chosen, type Own, startOf, toDefaults } from "./levels.ts";
import { Logins } from "./logins.tsx";
import { aboutModel } from "./models.tsx";
import { projectPath } from "./route.ts";
import { findSettings, PAGES, settingsAt } from "./settings-index.ts";
import { Skills, skillsOf } from "./skills.tsx";
import { Snippets } from "./snippets.tsx";
import { checkLook, hostLook } from "./status.ts";
import { ago, attempt, bytes, go, plural, rpc, setPrefs, signInLink, titleOf, toast, useApp, useClock, useNarrow, usePrefs } from "./store.ts";
import { Act, Button, Card, Choice, Confirm, copy, ctrlName, Field, Group, Header, Hint, IconButton, Kbd, keyName, Level, List, ListRow, Notice, Page, PageHead, Pick, Row, Segmented, Spinner, StatusBadge, StatusDot, Switch } from "./ui.tsx";
import "./settings.css";

const ICONS: Record<string, LucideIcon> = { general: SlidersHorizontal, shortcuts: Keyboard, logins: IdCard, skills: BookOpen, snippets: NotebookPen, hosts: Server, harnesses: Bot, schedules: CalendarClock };

/** The section and item of the route are read again here, since only this page knows of places within a page and of addresses that moved. */
export function SettingsView(_: { section: string; item?: string }) {
  const app = useApp();
  const narrow = useNarrow();
  const { hash } = location;
  const { section, item, spot } = settingsAt(hash);
  const project = section === "projects" ? app.projects.find((p) => p.id === item) : undefined;
  const page = useRef<HTMLDivElement>(null);
  const [listing, setListing] = useState(false);
  useEffect(() => {
    setListing(false);
    const el = spot ? document.getElementById(`set-${spot}`) : null;
    if (!el) return void page.current?.firstElementChild?.scrollTo(0, 0);
    // It may be folded away.
    for (let up = el.closest("details"); up; up = up.parentElement?.closest("details") ?? null) up.open = true;
    const row = el.closest<HTMLElement>(".set-row") ?? el;
    row.scrollIntoView({ block: row === el ? "start" : "center" });
    row.classList.add("found");
    // On a phone that would bring up the keyboard.
    if (!narrow) row.querySelector<HTMLElement>(".set-control :is(button, input, textarea)")?.focus({ preventScroll: true });
    const timer = setTimeout(() => row.classList.remove("found"), 2500);
    return () => { clearTimeout(timer); row.classList.remove("found"); };
  }, [hash]);
  const title = project?.name ?? (section === "projects" ? "Add a project" : PAGES.flatMap((g) => [...g.pages]).find((p) => p.to === section)!.label);
  const nav = <SettingsNav here={section === "projects" ? `projects/${project?.id ?? "new"}` : section} project={project?.id} onPick={() => setListing(false)} />;
  return (
    <Level className="settings" header={<Header back={narrow ? { href: "#/", label: "Back" } : undefined} title="Settings">{narrow && <Pick aria-expanded={listing} onClick={() => setListing(!listing)}>{title}</Pick>}</Header>}>
      <div className="settings-body">
        {(!narrow || listing) && nav}
        {!(narrow && listing) && <div className="settings-page" ref={page}><Page>
          {section === "hosts" ? <Hosts /> : section === "harnesses" ? <Harnesses /> : section === "logins" ? <Logins /> : section === "skills" ? <Skills /> : section === "snippets" ? <Snippets /> : section === "schedules" ? <Schedules /> : section === "shortcuts" ? <Shortcuts /> : section === "projects" ? (project ? <Project key={project.id} project={project} /> : <NewProject />) : <General />}
        </Page></div>}
      </div>
    </Level>
  );
}

/** The pages, by whom they are for; or, once something is typed, the settings that fit. */
function SettingsNav({ here, project, onPick }: { here: string; project?: string; onPick(): void }) {
  const { projects } = useApp();
  const [query, setQuery] = useState("");
  const found = findSettings(query, projects, project);
  const link = (to: string, label: string, Icon: LucideIcon) => <a key={to} href={`#/settings/${to}`} aria-current={here === to ? "page" : undefined} onClick={onPick}><Icon />{label}</a>;
  return (
    <nav className="settings-nav" aria-label="Settings">
      <input type="search" value={query} placeholder="Find a setting" aria-label="Find a setting" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
        if (e.key === "Enter" && found[0]) { go(found[0].href.slice(1)); onPick(); }
        if (e.key === "Escape" && query) { e.preventDefault(); setQuery(""); }
      }} />
      {query.trim() ? <>
        {found.slice(0, 20).map((f) => <a key={f.href + f.label} className="hit" href={f.href} onClick={onPick}><span>{f.label}</span><small>{f.where}</small></a>)}
        {!found.length && <Hint>No setting is called that.</Hint>}
      </> : <>
        {PAGES.map((g) => <div key={g.title}><h2>{g.title}</h2>{g.pages.map((p) => link(p.to, p.label, ICONS[p.to]!))}</div>)}
        <div><h2>For one project</h2>{projects.map((p) => link(`projects/${p.id}`, p.name, FolderGit2))}{link("projects/new", "Add a project", Plus)}</div>
      </>}
    </nav>
  );
}

function General() {
  const prefs = usePrefs();
  const supported = "Notification" in window;
  const [link, setLink] = useState("");
  const here = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const [permission, setPermission] = useState(supported ? Notification.permission : "denied");
  return (
    <>
      <PageHead title="General">How Mindhead looks in this browser. Another one has its own.</PageHead>
      <Group>
        <Setting spot="theme" label="Theme" note="Terminals stay dark in both"><Segmented label="Theme" value={prefs.theme} onChange={(theme) => setPrefs({ theme })} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }]} /></Setting>
        <Setting spot="text-size" label="Terminal text size"><Choice label="Terminal text size" value={String(prefs.terminalSize)} onChange={(v) => setPrefs({ terminalSize: Number(v) })} options={["11", "12", "13", "14", "15", "16", "18"].map((v) => ({ value: v, label: `${v} px` }))} /></Setting>
        <Setting spot="notifications" label="Notifications" note={!supported ? "This browser has none" : permission === "denied" ? "Blocked in the browser's settings for this address" : "When an agent needs you or is done, and this window is in the background"}>
          {permission === "granted" ? <StatusBadge look={{ tone: "ready", label: "On" }} /> : <Button icon={Bell} disabled={!supported || permission === "denied"} onClick={() => void Notification.requestPermission().then(setPermission)}>Turn on</Button>}
        </Setting>
      </Group>
      <Group title="Beside each agent">
        <Setting spot="turn-timer" label="Turn timer" note="How long its turn has been running, and afterwards how long it took"><Switch label="Turn timer" on={prefs.turnTimer} onChange={(turnTimer) => setPrefs({ turnTimer })} /></Setting>
        <Setting spot="cache" label="Prompt cache countdown" note="While it isn't working: how long its service keeps its context. After that the next message pays for all of it again. An estimate"><Switch label="Prompt cache countdown" on={prefs.cacheTimer} onChange={(cacheTimer) => setPrefs({ cacheTimer })} /></Setting>
      </Group>
      <Group title="Elsewhere">
        <Setting spot="link" label="Another browser, or a phone" note={here ? <>Only on this machine now. For others, start Mindhead with <code>mindhead serve --listen 0.0.0.0</code></> : "A link that signs one in. It works once, within ten minutes"}>
          <Act run={async () => { const r = await attempt(signInLink); if (r.ok) setLink(r.value); }}>Make a link</Act>
        </Setting>
        {link && <div className="row link-made"><input readOnly className="mono" value={link} aria-label="Sign-in link" onFocus={(e) => e.target.select()} /><Button icon={Copy} onClick={() => void attempt(() => copy(link), "Copied")}>Copy</Button></div>}
      </Group>
    </>
  );
}

function Shortcuts() {
  const rows: [string, string][] = [["Search agents and commands", keyName("K")], ["New agent", keyName("J")], ["Go to the next one that needs you", keyName(".")], ["Agent above, below", `${keyName("↑")}, ${keyName("↓")}`], ["Review the changes", keyName("G")], ["Archive the agent you have open", keyName("E")], ["New shell", ctrlName("`")], ["Shell to the right", keyName("D")], ["Side panel", keyName("\\")], ["Pick an element, in a preview", keyName("B")], ["Screenshot of the page, in a preview", keyName("Y")], ["Screenshot of the picked element, in a preview", keyName("U")]];
  return <><PageHead title="Shortcuts">Everything else goes to the terminal. Tabs can be dragged to another group, or to an edge to split.</PageHead><Group>{rows.map(([what, keys]) => <Row key={what} label={what}><Kbd>{keys}</Kbd></Row>)}</Group></>;
}

// ── Hosts ────────────────────────────────────────────────────────────────

function Hosts() {
  const { hosts } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title="Hosts" actions={!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a host</Button>}>Machines agents run on. One needs an SSH server and Podman or Docker; Mindhead installs nothing else there and opens no port.</PageHead>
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
  if (failed) return <section className="card"><h2>{failed.name} was added, but can't be used yet</h2><Notice tone="failed">{failed.error}</Notice><div className="row"><Act kind="primary" run={async () => { await rpc("host.probe", { id: failed.id }); onDone(); }}>Try again</Act><Button kind="ghost" onClick={onDone}>Close</Button></div></section>;
  return (
    <section className="card">
      <Field label="SSH target" hint="What you'd write after ssh. Names from your ssh config work, and its keys are used."><input autoFocus value={v.target} onChange={(e) => set({ target: e.target.value })} placeholder="you@build-server" onKeyDown={(e) => e.key === "Enter" && v.target.trim() && void add()} /></Field>
      <Rare title="Name, port, key, engine"><div className="grid">
        <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="build-server" /></Field>
        <Field label="Port"><input inputMode="numeric" value={v.port} onChange={(e) => set({ port: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Key file"><input value={v.identityFile} onChange={(e) => set({ identityFile: e.target.value })} placeholder="From your ssh config" /></Field>
        <Field label="Engine"><select value={v.engine} onChange={(e) => set({ engine: e.target.value })}><option value="">Whichever is there</option><option value="podman">Podman</option><option value="docker">Docker</option></select></Field>
      </div></Rare>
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
    <Card look={hostLook(h)} title={h.name} note={h.ssh ? `${h.ssh.target}${h.ssh.port ? `:${h.ssh.port}` : ""}` : "Where Mindhead runs"} actions={<>
      <Act kind="ghost" icon={RefreshCw} run={() => attempt(() => rpc("host.probe", { id: h.id }))}>Check</Act>
      {h.ssh && <IconButton icon={Trash2} label="Remove this host" onClick={() => setRemoving(true)} />}
    </>}>
      {h.state === "offline" && h.error && <Notice tone="failed">{h.error}</Notice>}
      {f && <>
        <p>{f.engine === "podman" ? "Podman" : "Docker"} {f.engineVersion}{f.rootless ? ", rootless" : ""}. {f.os}, {f.cpus} CPUs, {bytes(f.memoryBytes)}.</p>
        <Row label="Logins may be used here" note={h.ssh ? "Agents here get the logins they need. Whoever is root on this machine could read them" : "Agents here get the logins they need"}><Switch label="Logins may be used here" on={h.logins !== false} onChange={(logins) => void attempt(() => rpc("host.update", { id: h.id, logins }), logins ? "Its agents get their logins" : "Taken away from its agents")} /></Row>
        <Rare title="Isolation and images" note={checks.every(([ok]) => ok) ? "all checks pass" : plural(checks.filter(([ok]) => !ok).length, "thing") + " it can't do"}>
          <ul className="checks">{checks.map(([ok, text]) => <li key={text}><StatusDot look={checkLook(ok)} />{text}</li>)}</ul>
          <Row label="Outdated images" note={<>Try the host for real with <code>mindhead doctor --deep "{h.name}"</code></>}><Act run={() => attempt(() => rpc("host.prune", { id: h.id }), (gone) => (gone.length ? `Removed ${gone.length} outdated images` : "No outdated images"))}>Clean up</Act></Row>
        </Rare>
      </>}
      {removing && <Confirm title={`Remove ${h.name}?`} action="Remove" onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("host.remove", { id: h.id }))).ok}><p>Mindhead forgets it. Nothing on the machine changes.</p></Confirm>}
    </Card>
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
      <PageHead title="Harnesses" actions={<Act icon={RefreshCw} run={() => attempt(() => rpc("harness.update", {}), "Looked for newer versions")}>Check now</Act>}>The programs your agents are. Mindhead keeps them up to date by itself. An orchestrator goes by what is written here when it decides who does what. Which one an agent starts with is in its project's settings.</PageHead>
      {versions.problem && <Notice>The last look for newer versions failed: {versions.problem}</Notice>}
      {about.problem && <Notice>The facts about models are {about.at ? `from ${when(about.at)}` : "as they came with Mindhead"}: {about.problem}</Notice>}
      {app.harnesses.filter((h) => h.about).map((h) => {
        const models = [...new Map(app.projects.flatMap((p) => app.models[p.id]?.[h.id]?.list ?? []).map((m) => [m.id, m])).values()];
        const old = app.workspaces.filter((w) => w.harness === h.id && w.state === "running" && h.version && w.version !== newest(h, w.hostId));
        return (
          <Card key={h.id} className="harness" title={h.name} note={h.version} actions={h.updating && <Spinner>Installing on {h.updating.map(host).join(", ")}</Spinner>}>
            <p>{h.about}</p>
            {h.stuck?.map((s) => <Notice key={s.hostId}>It couldn't be installed on {host(s.hostId)}, so agents there get {s.version}: {s.why.split("\n")[0]}</Notice>)}
            {old.length > 0 && !h.updating && <p className="muted">Still on an older version until their next start: {old.map((w, i) => <span key={w.id}>{i ? ", " : ""}<a href={`#/w/${w.id}`}>{titleOf(w)}</a></span>)}</p>}
            {models.length > 0 && <Rare title={plural(models.length, "model")}><dl>{models.map((m) => <div key={m.id}><dt>{m.name}{m.of !== h.name && <small>{m.of}</small>}</dt><dd>{aboutModel(app, h.id, m.id) ?? "Mindhead knows nothing about this one."}</dd></div>)}</dl></Rare>}
          </Card>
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
      <PageHead title="Add a project">A git URL, or a folder on the machine Mindhead runs on. Agents work on copies of it.</PageHead>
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

/** What is said here holds for every new agent of the project. The common things come first. */
function Project({ project: p }: { project: ProjectConfig }) {
  const app = useApp();
  const d = p.defaults;
  const lead = app.workspaces.find((w) => w.projectId === p.id && w.role);
  const [removing, setRemoving] = useState(false);
  const save = (patch: Partial<ProjectConfig>) => void attempt(() => rpc("project.update", { id: p.id, patch }), "Saved");
  const defaults = (patch: Partial<ProjectConfig["defaults"]>) => save({ defaults: { ...d, ...patch } });
  const limit = (patch: Partial<typeof d.limits>) => defaults({ limits: { ...d.limits, ...patch } });
  const rare = [p.image && "its own image", p.ports?.length && plural(p.ports.length, "port"), d.limits.memoryMb && `${d.limits.memoryMb} MB`, d.limits.cpus && plural(d.limits.cpus, "CPU")].filter(Boolean).join(", ");
  return (
    <>
      <PageHead title={p.name} actions={<a className="btn" href={`#${projectPath(p.id)}`}>Open the project</a>}>For every new agent of this project. To have it otherwise for one agent, change it in the box you start it with.</PageHead>
      <Group title="New agents start with"><AgentRows project={p} at="project" start={startOf(app, p)} onChange={(patch) => defaults(toDefaults(d, patch))} /></Group>
      <Group title="Workspace">
        {/* Emptied, they are sent as empty: what is left out of a patch stays as it was. */}
        <Setting spot="setup" label="Setup command" note="Runs in every new workspace before the agent starts"><TextSetting label="Setup command" mono value={p.setup ?? ""} onSave={(setup) => save({ setup })} placeholder="bun install" /></Setting>
        <Setting spot="test" label="Test command" note="What Run tests runs. Left empty, Mindhead guesses"><TextSetting label="Test command" mono value={p.testCommand ?? ""} onSave={(testCommand) => save({ testCommand })} placeholder="bun test" /></Setting>
        <Setting spot="branch" label="Main branch" note="Agents start from it, unless you pick another for one"><TextSetting label="Main branch" mono value={p.defaultBranch} onSave={(v) => v && save({ defaultBranch: v })} /></Setting>
        <Rare title="Image, ports and limits" note={rare}>
          <Setting spot="image" label="Image" note="One with your toolchain. It needs glibc, so not Alpine"><TextSetting label="Image" mono value={p.image ?? ""} onSave={(image) => save({ image })} placeholder="Mindhead's own, with Node, Bun, Python and C" /></Setting>
          <Setting spot="ports" label="Ports that open by themselves" note="On this machine's localhost, as soon as something listens on them"><TextSetting label="Ports that open by themselves" mono value={p.ports?.join(", ") ?? ""} onSave={(v) => save({ ports: v.split(/[\s,]+/).filter(Boolean).map(Number) })} placeholder="3000, 5432" /></Setting>
          <Setting spot="memory" label="Memory limit" note="In MB, for everything in the workspace together"><TextSetting label="Memory limit" number value={d.limits.memoryMb ? String(d.limits.memoryMb) : ""} onSave={(v) => limit({ memoryMb: Number(v) || undefined })} placeholder="None" /></Setting>
          <Setting spot="cpu" label="CPU limit"><TextSetting label="CPU limit" number value={d.limits.cpus ? String(d.limits.cpus) : ""} onSave={(v) => limit({ cpus: Number(v) || undefined })} placeholder="None" /></Setting>
        </Rare>
      </Group>
      <Group title="What its agents get">
        <Setting spot="skills" label="Skills" note={skillsOf(app.skills, p.id).join(", ") || "None"}><a className="btn" href="#/settings/skills">Choose under Skills</a></Setting>
        {app.devices.length > 0 && <Setting spot="hardware" label="Hardware" note="Boards on this machine that every agent of the project can use, one at a time"><ProjectDevices projectId={p.id} name={p.name} /></Setting>}
        <Setting spot="publish" label="When an agent wants to publish"><Choice label="When an agent wants to publish" value={p.publish} onChange={(publish) => save({ publish })} options={[{ value: "ask", label: "Ask me" }, { value: "allow", label: "Let it", note: "It can push its branch and open a pull request" }, { value: "deny", label: "Refuse" }]} /></Setting>
      </Group>
      <Group title="Orchestrator">
        <Setting spot="orchestrator" label={lead ? "Running" : "Not started"} note="One agent that plans the work and has others do it side by side. They get the network and containers from above"><Button onClick={() => (lead ? go(`/w/${lead.id}`) : void attempt(() => rpc("orchestrator.begin", { projectId: p.id })).then((r) => r.ok && go(`/w/${r.value.id}`)))}>{lead ? "Open" : "Start"}</Button></Setting>
        <CrewRows project={p} spots />
      </Group>
      <Group><Setting spot="remove" label="Remove this project" note="Its agents have to be removed first"><Button kind="danger" onClick={() => setRemoving(true)}>Remove</Button></Setting></Group>
      {removing && <Confirm title={`Remove ${p.name}?`} action="Remove" danger onClose={() => setRemoving(false)} run={async () => { const r = await attempt(() => rpc("project.remove", { id: p.id })); if (r.ok) go("/settings/general"); return r.ok; }}><p>Mindhead forgets its settings and schedules. The repository isn't touched.</p></Confirm>}
    </>
  );
}

// ── Schedules ────────────────────────────────────────────────────────────

const TIMES: { value: string; label: string }[] = [{ value: "0 6 * * 1-5", label: "Weekdays at 6:00" }, { value: "0 6 * * *", label: "Every day at 6:00" }, { value: "0 6 * * 1", label: "Mondays at 6:00" }, { value: "0 * * * *", label: "Every hour" }, { value: "", label: "Something else" }];

function Schedules() {
  const app = useApp();
  const [adding, setAdding] = useState(false);
  const [v, setV] = useState({ name: "", prompt: "", projectId: app.projects[0]?.id ?? "", time: TIMES[0]!.value, cron: "" });
  const set = (patch: Partial<typeof v>) => setV((now) => ({ ...now, ...patch }));
  const project = app.projects.find((p) => p.id === v.projectId);
  // The harness and the model are this schedule's; the rest is the project's when it runs.
  const [own, setOwn] = useState<Own>({});
  const harness = own.harnesses?.[0] ?? project?.defaults.harness ?? "claude";
  const add = async () => { if ((await attempt(() => rpc("schedule.put", { name: v.name, prompt: v.prompt, projectId: v.projectId, harness, model: own.models?.[harness], cron: v.time || v.cron, enabled: true }), "Scheduled")).ok) { setAdding(false); set({ name: "", prompt: "" }); setOwn({}); } };
  const label = (s: Schedule) => TIMES.find((t) => t.value === s.cron)?.label ?? s.cron;
  return (
    <>
      <PageHead title="Schedules" actions={!adding && app.projects.length > 0 && <Button icon={Plus} onClick={() => setAdding(true)}>Add a schedule</Button>}>Each run is a new agent with the same task. Mindhead has to be running then; a missed run is made up for once.</PageHead>
      {adding && <section className="card">
        <Field label="Task"><textarea autoFocus rows={4} value={v.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="Update the dependencies, run the tests, and publish if they pass" /></Field>
        <div className="grid">
          <Field label="Name"><input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="update-deps" /></Field>
          <Field label="When"><select value={v.time} onChange={(e) => set({ time: e.target.value })}>{TIMES.map((t) => <option key={t.label} value={t.value}>{t.label}</option>)}</select></Field>
          {!v.time && <Field label="Cron" hint="Minute, hour, day, month, weekday"><input className="mono" value={v.cron} onChange={(e) => set({ cron: e.target.value })} placeholder="30 9 * * 1-5" /></Field>}
          <Field label="Project"><select value={v.projectId} onChange={(e) => { set({ projectId: e.target.value }); setOwn({}); }}>{app.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        </div>
        {project && <div className="set"><AgentRows project={project} at="agent" rows={["harness", "model"]} start={startOf(app, project, own)} onChange={(patch) => setOwn((now) => chosen(app, project, now, patch))} /></div>}
        <div className="row"><Act kind="primary" disabled={!v.name.trim() || !v.prompt.trim() || !(v.time || v.cron)} run={add}>Add schedule</Act><Button kind="ghost" onClick={() => setAdding(false)}>Cancel</Button></div>
      </section>}
      {!adding && !app.schedules.length && <p className="muted">{app.projects.length ? "None yet." : "Add a project first."}</p>}
      {app.schedules.map((s) => (
        <Card key={s.id} title={s.name} note={`${label(s)}, in ${app.projects.find((p) => p.id === s.projectId)?.name ?? "a removed project"}`} actions={<><Act kind="ghost" run={() => attempt(() => rpc("schedule.run", { id: s.id }), "Started")}>Run now</Act><Switch label={`${s.name} is on`} on={s.enabled} onChange={(enabled) => void attempt(() => rpc("schedule.put", { ...s, enabled }))} /><IconButton icon={Trash2} label="Delete" onClick={() => void attempt(() => rpc("schedule.delete", { id: s.id }), "Deleted")} /></>}>
          <p>{s.prompt}</p>
          <p className="muted">{s.enabled && s.nextRunAt ? `Next: ${new Date(s.nextRunAt).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Off"}{s.lastRunAt ? `. Last ran ${ago(s.lastRunAt) === "now" ? "just now" : `${ago(s.lastRunAt)} ago`}` : ""}</p>
        </Card>
      ))}
    </>
  );
}
