/** The box a task goes into. Everything else has a default, and shows what it is. */

import { Bot, Box, ChevronDown, CircleDot, Ellipsis, FolderGit2, GitBranch, Globe, Lock, Server, ShieldHalf, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fill } from "../shared/snippets.ts";
import type { Crew, EgressMode } from "../shared/types.ts";
import { AllowedModels } from "./allowed.tsx";
import { loginNote } from "./logins.tsx";
import { ModelPick, type Picked } from "./models.tsx";
import { blanksLeft, SaveTemplate, TemplatePick, useBlanks } from "./snippets.tsx";
import { AT_ONCE, Several, useCrew } from "./orchestrator.tsx";
import { attempt, go, plural, rpc, setPrefs, toast, useApp, usePrefs } from "./store.ts";
import { Button, Choice, Dialog, Field, type Item, keyName, Menu, Segmented, isMod } from "./ui.tsx";
import "./start.css";

export const NETWORKS: { value: EgressMode; label: string; note: string }[] = [
  { value: "open", label: "Open network", note: "The internet, and whatever the host can reach" },
  { value: "public", label: "Public only", note: "Not the host's network, not cloud metadata" },
  { value: "allowlist", label: "Allowlist", note: "Only hosts you list, the harness's own, and package registries" },
];
const NET_ICON = { open: Globe, public: ShieldHalf, allowlist: Lock };

export function StartBox({ project: wanted, host: wantedHost, onDone, autoFocus = true }: { project?: string; host?: string; onDone?(): void; autoFocus?: boolean }) {
  const app = useApp();
  const prefs = usePrefs();
  const [projectId, setProjectId] = useState(() => wanted ?? (app.projects.some((p) => p.id === prefs.lastProject) ? prefs.lastProject! : app.projects[0]!.id));
  const project = app.projects.find((p) => p.id === projectId) ?? app.projects[0]!;
  const d = project.defaults;
  const online = app.hosts.filter((h) => h.state === "online");
  const picked = prefs.picks[project.id];

  // What was picked by hand here; the rest follows the project.
  const [own, setOwn] = useState<{ hostId?: string; harnesses?: string[]; nested?: boolean; mode?: EgressMode; allow?: string; base?: string; name?: string; models?: Picked }>({ hostId: wantedHost });
  const patch = (p: typeof own) => setOwn((now) => ({ ...now, ...p }));
  const hostId = [own.hostId, picked?.hostId, d.host].find((id) => id && online.some((h) => h.id === id)) ?? online[0]?.id;
  const host = app.hosts.find((h) => h.id === hostId);
  const chosen = (own.harnesses ?? picked?.harnesses ?? [d.harness]).filter((id) => app.harnesses.some((h) => h.id === id));
  const harnesses = chosen.length ? chosen : [d.harness];
  const network = own.mode ?? d.egress.mode;
  const allow = own.allow ?? d.egress.allow.join("\n");
  const cant = host?.facts && !host.facts.nesting.ok ? host.facts.nesting.reason : undefined;
  const nested = (own.nested ?? d.nested) && !cant;
  const models = own.models ?? picked?.models ?? {};

  const [text, setText] = useState("");
  const [issue, setIssue] = useState<{ number: number; title: string }>();
  const [issues, setIssues] = useState<{ number: number; title: string }[]>();
  const [branches, setBranches] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [listing, setListing] = useState(false);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = area.current!; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 320)}px`; }, [text]);
  // A template went in: its first blank is selected, and Tab goes to the next.
  const [putIn, setPutIn] = useState(0);
  const [saving, setSaving] = useState(false);
  useBlanks(area, putIn);

  // One agent for this task, or the one that has others work on it.
  const [mode, setMode] = useState<"agent" | "orchestrator">(picked?.mode ?? "agent");
  const lead = app.workspaces.find((w) => w.projectId === project.id && w.role);
  const { crew, harnesses: able, hosts } = useCrew(project.id);
  const [ownCrew, setOwnCrew] = useState<Partial<Crew>>({});
  const team = { ...crew, ...ownCrew };
  const leading = mode === "orchestrator";
  const pickMode = (mode: "agent" | "orchestrator") => { setMode(mode); setPrefs({ picks: { ...prefs.picks, [project.id]: { ...picked, mode } } }); area.current?.focus(); };
  const lack = leading && lead?.state === "creating" ? "The orchestrator is just starting" : undefined;

  const forge = app.forges[project.id];
  const hasIssues = forge?.api && ["github", "gitlab", "gitea"].includes(forge.kind);
  const start = async () => {
    if (!hostId || busy || lack) return;
    if (blanksLeft(text)) return;
    if (leading) {
      setBusy(true);
      const r = await attempt(() => rpc("orchestrator.begin", { projectId: project.id, goal: text.trim() || undefined, crew: Object.keys(ownCrew).length ? ownCrew : undefined }));
      setBusy(false);
      if (!r.ok) return;
      setPrefs({ lastProject: project.id });
      setText("");
      onDone?.();
      return go(`/w/${r.value.id}`);
    }
    setBusy(true);
    const common = { projectId: project.id, hostId, base: own.base || undefined, nested, egress: { mode: network, allow: allow.split(/[\s,]+/).filter(Boolean) } };
    const made: string[] = [];
    for (const harness of harnesses) {
      // Several at the same task are told apart by who is at it.
      const name = harnesses.length > 1 && own.name ? `${own.name}-${harness}` : own.name || undefined;
      const model = models[harness];
      const r = await attempt(() => (issue ? rpc("workspace.fromIssue", { ...common, harness, model, name, number: issue.number }) : rpc("workspace.create", { ...common, harness, model, name, prompt: text.trim() || undefined })));
      if (r.ok) made.push(r.value.id);
    }
    setBusy(false);
    if (!made.length) return;
    setPrefs({ lastProject: project.id, picks: { ...prefs.picks, [project.id]: { hostId, harnesses, models, mode } } });
    setText("");
    setIssue(undefined);
    onDone?.();
    if (made.length > 1) toast(`Started ${plural(made.length, "agent")}`);
    go(`/w/${made[0]}`);
  };

  const NetIcon = NET_ICON[network];
  const names = harnesses.map((id) => app.harnesses.find((h) => h.id === id)!.name);
  return (
    <div className="start-box" onKeyDown={(e) => { if (e.key === "Enter" && (isMod(e) || e.ctrlKey || e.metaKey)) { e.preventDefault(); void start(); } }}>
      <div className="start-mode"><Segmented label="Who does it" value={mode} onChange={pickMode} options={[{ value: "agent", label: "One agent" }, { value: "orchestrator", label: "Orchestrator" }]} />
        {leading && <span>{lead ? "Goes to this project's orchestrator" : "Plans the work, runs agents side by side, checks and merges what they do"}</span>}</div>
      {issue && !leading && <div className="issue-pill"><CircleDot /><span>#{issue.number} {issue.title}</span><button type="button" aria-label="Remove the issue" onClick={() => setIssue(undefined)}><X /></button></div>}
      <textarea ref={area} autoFocus={autoFocus} rows={issue && !leading ? 1 : 3} value={text} disabled={!!issue && !leading} onChange={(e) => setText(e.target.value)} placeholder={leading ? "What do you want to get done?" : issue ? "The issue is the task" : "What should the agent do?"} aria-label="The task" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && text.trim() && !text.includes("\n")) { e.preventDefault(); void start(); } }} />
      <div className="start-foot"><div className="chips">
        <Choice label="Project" icon={FolderGit2} value={project.id} onChange={(id) => { setProjectId(id); setOwn({}); setOwnCrew({}); setIssue(undefined); setMode(prefs.picks[id]?.mode ?? "agent"); }} options={app.projects.map((p) => ({ value: p.id, label: p.name, note: p.source }))} search={app.projects.length > 6 ? "Find a project" : undefined} />
        {(!issue || leading) && <TemplatePick projectId={project.id} canSave={!!text.trim()} onPick={(t) => { setText(fill(t.body, { project: project.name, base: own.base || project.defaultBranch }).text); setPutIn((n) => n + 1); }} onSave={() => setSaving(true)} />}
        {leading ? <>
          {!lead && <Choice label="The orchestrator runs on" icon={Bot} value={team.harness} onChange={(harness) => setOwnCrew({ ...ownCrew, harness, model: harness === crew.harness ? crew.model : undefined })} options={able} />}
          {!lead && <ModelPick label="The orchestrator's model" projectId={project.id} harnesses={[team.harness]} value={{ [team.harness]: team.model }} onChange={(_, model) => setOwnCrew({ ...ownCrew, model })} />}
          <Several label="Its agents may use" prefix="Agents: " value={team.harnesses} options={able} onChange={(harnesses) => setOwnCrew({ ...ownCrew, harnesses })} />
          <ModelPick label="Its agents' models" projectId={project.id} harnesses={team.harnesses} value={team.models ?? {}} onChange={(harness, model) => setOwnCrew((now) => ({ ...now, models: { ...team.models, ...now.models, [harness]: model } }))} />
          <AllowedModels projectId={project.id} harnesses={team.harnesses} value={team.allowedModels ?? {}} onChange={(allowedModels) => setOwnCrew({ ...ownCrew, allowedModels })} />
          <Several label="Its agents run on" icon={Server} value={team.hosts} options={hosts} onChange={(hosts) => setOwnCrew({ ...ownCrew, hosts })} />
          <Choice label="Agents at the same time" value={String(team.atOnce)} onChange={(v) => setOwnCrew({ ...ownCrew, atOnce: Number(v) })} options={AT_ONCE} />
        </> : <>
        <Menu sticky onOpen={() => {}} trigger={(p) => <button type="button" className="pick strong" {...p}><span>{names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]}</span><ChevronDown className="chev" /></button>} items={[
          { title: "Pick one, or several to compare" },
          ...app.harnesses.map((h): Item => ({ label: h.name, note: loginNote(app, h.id, project.id), checked: harnesses.includes(h.id), run: () => patch({ harnesses: harnesses.includes(h.id) ? (harnesses.length > 1 ? harnesses.filter((x) => x !== h.id) : harnesses) : [...harnesses, h.id] }) })),
        ]} />
        <ModelPick projectId={project.id} harnesses={harnesses} value={models} onChange={(harness, model) => patch({ models: { ...models, [harness]: model } })} />
        <Choice label="Host" icon={Server} value={hostId ?? ""} onChange={(hostId) => patch({ hostId })} options={app.hosts.map((h) => ({ value: h.id, label: h.name, note: h.state === "online" ? `${h.facts!.engine === "podman" ? "Podman" : "Docker"}, ${h.facts!.cpus} CPUs` : h.state === "connecting" ? "Connecting" : "Offline", disabled: h.state !== "online" }))} />
        <Menu search="Find a branch" onOpen={() => rpc("project.branches", { id: project.id }).then(setBranches, () => {})} trigger={(p) => <button type="button" className="pick" aria-label="Start from" data-tip="Start from" {...p}><GitBranch /><span>{own.base || project.defaultBranch}</span><ChevronDown className="chev" /></button>} items={branches.map((b) => ({ label: b, checked: b === (own.base || project.defaultBranch), run: () => patch({ base: b === project.defaultBranch ? undefined : b }) }))} empty="No such branch" />
        <Menu trigger={(p) => <button type="button" className="pick" aria-label="Network" data-tip="Network" {...p}><NetIcon /><span>{NETWORKS.find((n) => n.value === network)!.label}</span><ChevronDown className="chev" /></button>} items={[
          ...NETWORKS.map((n): Item => ({ label: n.label, note: n.note, checked: n.value === network, run: () => { patch({ mode: n.value }); if (n.value === "allowlist") setListing(true); } })),
          ...(network === "allowlist" ? (["line", { label: "Edit the list", run: () => setListing(true) }] satisfies Item[]) : []),
        ]} />
        <button type="button" className={`pick toggle ${nested ? "on" : ""}`} aria-pressed={nested} disabled={!!cant} data-tip={cant ?? (nested ? "It can run docker, podman and compose" : "Let it run docker, podman and compose")} onClick={() => patch({ nested: !nested })}><Box /><span>Containers</span></button>
        {hasIssues && !issue && <Menu search="Find an issue" empty={issues ? "No open issues" : "Reading the issues"} onOpen={() => { if (!issues) void attempt(() => rpc("project.issues", { id: project.id })).then((r) => setIssues(r.ok ? r.value : [])); }} trigger={(p) => <button type="button" className="pick" {...p}><CircleDot /><span>From issue</span></button>} items={(issues ?? []).map((i) => ({ label: `#${i.number} ${i.title}`, run: () => setIssue(i) }))} />}
        </>}
        </div>
        {!leading && <button type="button" className={`pick ${own.name ? "on" : ""}`} aria-label="Name" data-tip="Name" onClick={() => setMore(true)}><Ellipsis /></button>}
        <Button kind="primary" busy={busy} disabled={!hostId || !!lack} data-tip={lack} onClick={() => void start()} keys={text.includes("\n") ? keyName("Enter") : text.trim() ? "Enter" : undefined}>{leading ? (lead && text.trim() ? "Send" : lead ? "Open" : "Start") : harnesses.length > 1 ? `Start ${harnesses.length} agents` : "Start"}</Button>
      </div>
      {!hostId && <p className="notice bad">No host is online. <a href="#/settings/hosts">Look at the hosts</a></p>}
      {saving && <SaveTemplate body={text} onClose={() => setSaving(false)} />}
      {more && <Dialog title="Name" onClose={() => setMore(false)} footer={<Button kind="primary" onClick={() => setMore(false)}>Done</Button>}>
        <Field label="Name" hint="The branch is named after it. Left empty, it comes from the task."><input autoFocus value={own.name ?? ""} onChange={(e) => patch({ name: e.target.value })} placeholder="orders-pagination" /></Field>
      </Dialog>}
      {listing && <Dialog title="Allowed hosts" onClose={() => setListing(false)} footer={<Button kind="primary" onClick={() => setListing(false)}>Done</Button>}>
        <Field label="One per line" hint="What the harness needs and the common package registries are allowed anyway. You can add more later, when something is blocked."><textarea autoFocus rows={6} className="mono" value={allow} onChange={(e) => patch({ allow: e.target.value })} placeholder={"api.example.com\n*.example.org\ndb.example.com:5432"} /></Field>
      </Dialog>}
    </div>
  );
}

export function StartDialog({ onClose, ...rest }: { onClose(): void; project?: string; host?: string }) {
  return <Dialog size="top" onClose={onClose}><StartBox {...rest} onDone={onClose} /></Dialog>;
}

