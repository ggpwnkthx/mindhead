/** Settings. What can be saved at once is saved at once. What there is and where, is in settings-index.ts. */

import { Bell, BookOpen, Bot, CalendarClock, Copy, IdCard, KeyRound, NotebookPen, Plus, RefreshCw, Server, SlidersHorizontal, Trash2, type LucideIcon } from "lucide-react";
import { type ComponentType, type KeyboardEvent, type RefObject, useEffect, useRef, useState } from "react";
import { plain } from "../core/untrusted.ts";
import { newest, type Schedule } from "../shared/types.ts";
import { AgentRows, Rare, Setting } from "./agent-settings.tsx";
import { Hosts } from "./hosts.tsx";
import { chosen, type Own, startOf } from "./levels.ts";
import { Logins } from "./logins.tsx";
import { aboutModel } from "./models.tsx";
import { useVisit } from "./nav.ts";
import { pathOf } from "./route.ts";
import { findSettings, PAGES, settingPath, settingsAt } from "./settings-index.ts";
import { Skills } from "./skills.tsx";
import { Snippets } from "./snippets.tsx";
import { SshKeys } from "./ssh-keys.tsx";
import { ago, attempt, go, plural, rpc, setPrefs, signInLink, titleOf, useApp, useClock, useNarrow, usePrefs } from "./store.ts";
import { Act, Button, Card, Choice, copy, ctrlName, Field, Group, Header, Hint, IconButton, Kbd, keyName, Level, Notice, Page, PageHead, Row, Segmented, Spinner, StatusBadge, Switch } from "./ui.tsx";
import "./settings.css";

const ICONS: Record<string, LucideIcon> = { general: SlidersHorizontal, logins: IdCard, "ssh-keys": KeyRound, skills: BookOpen, snippets: NotebookPen, harnesses: Bot, hosts: Server, schedules: CalendarClock };
const SECTIONS_NAV = PAGES.flatMap((g) => [...g.pages]);

/** Brings the setting into view that an address leads to, and marks it for a moment. `at` is what else has to change for it to look again. */
export function useSpot(spot: string | undefined, page: RefObject<HTMLElement | null>, at?: string): void {
  const narrow = useNarrow();
  const visit = useVisit();
  useEffect(() => {
    const el = spot ? document.getElementById(`set-${spot}`) : null;
    if (!el) return void page.current?.firstElementChild?.scrollTo(0, 0);
    // It may be folded away.
    for (let up = el.closest("details"); up; up = up.parentElement?.closest("details") ?? null) up.open = true;
    const row = el.closest<HTMLElement>(".set-row") ?? el;
    row.scrollIntoView({ block: row === el ? "start" : "center" });
    row.classList.add("found");
    // On a phone that would bring up the keyboard.
    let gaveTabIndex = false;
    if (!narrow) {
      const control = row.querySelector<HTMLElement>(".set-control :is(button:not(:disabled), input, textarea, a[href])");
      if (!control && !row.hasAttribute("tabindex")) {
        gaveTabIndex = true;
        row.tabIndex = -1;
      }
      (control ?? row).focus({ preventScroll: true });
    }
    const timer = setTimeout(() => row.classList.remove("found"), 2500);
    return () => {
      clearTimeout(timer);
      row.classList.remove("found");
      if (gaveTabIndex) row.removeAttribute("tabindex");
    };
  }, [spot, at, visit, narrow]);
}

export function SettingsView(route: { section: string; item?: string }) {
  const narrow = useNarrow();
  const { projects } = useApp();
  const { section, spot } = settingsAt(`#${pathOf({ page: "settings", ...route })}`);
  const page = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const searching = !!query.trim();
  const found = findSettings(query, projects);
  const pickSection = (to: string) => { setQuery(""); go(`/settings/${to}`); };
  useSpot(spot, page, section);
  const Shown = SECTIONS[section] ?? General;
  return (
    <Level className="settings" header={<Header title="Settings" back={narrow ? { href: "#/", label: "Overview" } : undefined}>
      {narrow && <Choice label="Settings page" value={section} onChange={pickSection} options={SECTIONS_NAV.map(({ to, label }) => ({ value: to, label }))} />}
    </Header>}>
      <div className="settings-body" onKeyDown={(e) => {
        if (e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); search.current?.focus(); }
      }}>
        <div className="settings-nav" data-part="tabs">
          <input ref={search} type="search" value={query} placeholder="Find a setting" aria-label="Find a setting" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Enter" && found[0]) { setQuery(""); go(found[0].href.slice(1)); }
            if (e.key === "Escape" && query) { e.preventDefault(); setQuery(""); }
            if (e.key === "ArrowDown" && searching) { e.preventDefault(); e.currentTarget.parentElement?.querySelector("a")?.focus(); }
          }} />
          {(searching || !narrow) && <nav aria-label={searching ? "Settings search results" : "Settings pages"} onKeyDown={(e) => {
            if (e.key === "Escape" && searching) { e.preventDefault(); setQuery(""); search.current?.focus(); return; }
            settingsKeys(e);
          }}>
            {searching ? <>
              {found.map((f) => <a key={f.href + f.label} className="hit" href={f.href} onClick={() => setQuery("")}><span>{f.label}</span><small>{f.where}</small></a>)}
              {!found.length && <Hint>No setting matches.</Hint>}
            </> : SECTIONS_NAV.map(({ to, label }) => {
              const Icon = ICONS[to]!;
              return <a key={to} href={`#/settings/${to}`} aria-current={section === to ? "page" : undefined}><Icon />{label}</a>;
            })}
          </nav>}
        </div>
        <div className="settings-page" ref={page} hidden={narrow && searching}><Page><Shown /></Page></div>
      </div>
    </Level>
  );
}

function settingsKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const links = [...e.currentTarget.querySelectorAll("a")];
  const at = links.indexOf(e.target as HTMLAnchorElement);
  const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: links.length - 1 }[e.key];
  if (next === undefined || !links.length) return;
  e.preventDefault();
  links[(next + links.length) % links.length]?.focus();
}

function General() {
  const prefs = usePrefs();
  const { projects } = useApp();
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
      <Shortcuts />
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
      {projects.length > 0 && <Group title="Project settings"><ul className="settings-project-links">
        {projects.map((p) => <li key={p.id}><a href={settingPath(p.id, "")}>{plain(p.name, 120)}</a></li>)}
      </ul></Group>}
    </>
  );
}

function Shortcuts() {
  const rows: [string, string][] = [["Search agents and commands", keyName("K")], ["New agent", keyName("J")], ["Go to the next thing in the Inbox", keyName(".")], ["Agent above, below, of those at hand", `${keyName("↑")}, ${keyName("↓")}`], ["The changes, and back to the conversation", keyName("G")], ["Archive the agent you have open", keyName("E")], ["The agent's shell", ctrlName("`")], ["The conversation beside the other tabs", keyName("\\")], ["On to the next part of the page", keyName(";")], ["Pick an element, in a preview", keyName("B")], ["Screenshot of the page, in a preview", keyName("Y")], ["Screenshot of the picked element, in a preview", keyName("U")]];
  return <Group><Rare title="Shortcuts"><div id="set-shortcuts" tabIndex={-1}><Hint>Everything else goes to the terminal.</Hint>{rows.map(([what, keys]) => <Row key={what} label={what}><Kbd>{keys}</Kbd></Row>)}</div></Rare></Group>;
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

const SECTIONS: Record<string, ComponentType> = { general: General, harnesses: Harnesses, hosts: Hosts, logins: Logins, "ssh-keys": SshKeys, skills: Skills, snippets: Snippets, schedules: Schedules };
