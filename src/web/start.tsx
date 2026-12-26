/**
 * The box a task goes into: the text, and a button that starts it. Who does
 * it, where and with what is one line, which opens the rows of the project's
 * settings for this agent alone.
 */

import { ChevronDown, ChevronRight, CircleDot, FolderGit2, GitBranch, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { fill } from "../shared/snippets.ts";
import { AgentRows, CrewRows, crewWords, startWords } from "./agent-settings.tsx";
import { chosen, differing, type Own, startOf } from "./levels.ts";
import { projectSettingsPath } from "./route.ts";
import { settingPath } from "./settings-index.ts";
import { blanksLeft, SaveTemplate, TemplatePick, useBlanks } from "./snippets.tsx";
import { attempt, go, plural, rpc, setPrefs, toast, useApp, usePrefs, useStored } from "./store.ts";
import { Button, Choice, Dialog, isMod, keyName, Menu, Notice, Pick, Row, Segmented } from "./ui.tsx";
import "./start.css";

/** What was written when somebody left for the settings from here. It is there again the next time. */
let draft = "";

export function StartBox({ project: wanted, host: wantedHost, onDone, autoFocus = true }: { project?: string; host?: string; onDone?(): void; autoFocus?: boolean }) {
  const app = useApp();
  const prefs = usePrefs();
  const [projectId, setProjectId] = useState(() => wanted ?? (app.projects.some((p) => p.id === prefs.lastProject) ? prefs.lastProject! : app.projects[0]!.id));
  const project = app.projects.find((p) => p.id === projectId) ?? app.projects[0]!;
  const picked = prefs.picks[project.id];

  // What was picked by hand, here or the last time; the rest follows the project.
  const before = (id: string): Own => {
    const p = app.projects.find((x) => x.id === id) ?? app.projects[0]!;
    const { hostId, harnesses, models } = prefs.picks[p.id] ?? {};
    return differing(app, p, { hostId, harnesses, models });
  };
  const [last, setLast] = useState(() => before(project.id));
  const [own, setOwn] = useState<Own>(() => (wantedHost ? differing(app, project, { ...last, hostId: wantedHost }) : last));
  const [base, setBase] = useState<string>();
  const [name, setName] = useState("");
  const start = startOf(app, project, own);
  const hostId = start.hostId.value;
  const harnesses = start.harnesses.value;

  const [text, setText] = useState(() => { const was = draft; draft = ""; return was; });
  const [issue, setIssue] = useState<{ number: number; title: string }>();
  const [issues, setIssues] = useState<{ number: number; title: string }[]>();
  const [branches, setBranches] = useState<string[]>([]);
  const [open, setOpen] = useStored("startDetails", false);
  const [busy, setBusy] = useState(false);
  const details = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = area.current!; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 320)}px`; }, [text]);
  // A template went in: its first blank is selected, and Tab goes to the next.
  const [putIn, setPutIn] = useState(0);
  const [saving, setSaving] = useState(false);
  useBlanks(area, putIn);

  // One agent for this task, or the one that has others work on it.
  const [mode, setMode] = useState<"agent" | "orchestrator">(picked?.mode ?? "agent");
  const lead = app.workspaces.find((w) => w.projectId === project.id && w.role);
  const leading = mode === "orchestrator";
  const pickMode = (mode: "agent" | "orchestrator") => { setMode(mode); setPrefs({ picks: { ...prefs.picks, [project.id]: { ...picked, mode } } }); };
  const lack = leading && lead?.state === "creating" ? "The orchestrator is just starting" : undefined;

  const forge = app.forges[project.id];
  const hasIssues = forge?.api && ["github", "gitlab", "gitea"].includes(forge.kind);
  const pickProject = (id: string) => { setProjectId(id); const was = before(id); setLast(was); setOwn(was); setBase(undefined); setName(""); setIssue(undefined); setIssues(undefined); setMode(prefs.picks[id]?.mode ?? "agent"); };
  const run = async () => {
    if (busy || lack || !hostId) return;
    if (blanksLeft(text)) return;
    if (leading) {
      setBusy(true);
      const r = await attempt(() => rpc("orchestrator.begin", { projectId: project.id, goal: text.trim() || undefined }));
      setBusy(false);
      if (!r.ok) return;
      setPrefs({ lastProject: project.id });
      setText("");
      onDone?.();
      return go(`/w/${r.value.id}`);
    }
    setBusy(true);
    const common = { projectId: project.id, hostId, base, nested: start.nested.value, egress: { mode: start.mode.value, allow: start.allow.value } };
    const made: string[] = [];
    for (const harness of harnesses) {
      // Several at the same task are told apart by who is at it.
      const called = harnesses.length > 1 && name ? `${name}-${harness}` : name || undefined;
      const model = own.models?.[harness];
      const r = await attempt(() => (issue ? rpc("workspace.fromIssue", { ...common, harness, model, name: called, number: issue.number }) : rpc("workspace.create", { ...common, harness, model, name: called, prompt: text.trim() || undefined })));
      if (r.ok) made.push(r.value.id);
    }
    setBusy(false);
    if (!made.length) return;
    // Only what isn't the project's, so that a change there isn't held up by what was the same once.
    setPrefs({ lastProject: project.id, picks: { ...prefs.picks, [project.id]: { hostId: own.hostId, harnesses: own.harnesses, models: own.models, mode } } });
    setText("");
    setIssue(undefined);
    onDone?.();
    if (made.length > 1) toast(`Started ${plural(made.length, "agent")}`);
    go(`/w/${made[0]}`);
  };

  const words = leading ? [{ text: lead ? "This project's orchestrator" : "An orchestrator", own: false }, ...crewWords(app, project).map((text) => ({ text, own: false }))]
    : [...startWords(app, project, start), { text: `from ${base ?? project.defaultBranch}`, own: !!base }, ...(name ? [{ text: `named ${name}`, own: true }] : [])];
  const changed = words.filter((w) => w.own).length;
  const label = leading ? (lead && text.trim() ? "Send" : lead ? "Open" : "Start") : harnesses.length > 1 ? `Start ${harnesses.length} agents` : "Start";
  return (
    <div className="start-box"
      onKeyDown={(e) => { if (e.key === "Enter" && (isMod(e) || e.ctrlKey || e.metaKey)) { e.preventDefault(); void run(); } }}
      onClick={(e) => { if ((e.target as Element).closest("a[href^='#/']")) { draft = text; onDone?.(); } }}>
      {issue && !leading && <div className="issue-pill"><CircleDot /><span>#{issue.number} {issue.title}</span><button type="button" aria-label="Remove the issue" onClick={() => setIssue(undefined)}><X /></button></div>}
      <textarea ref={area} autoFocus={autoFocus} rows={issue && !leading ? 1 : 3} value={text} disabled={!!issue && !leading} onChange={(e) => setText(e.target.value)} placeholder={leading ? "What do you want to get done?" : issue ? "The issue is the task" : "What should the agent do?"} aria-label="The task" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && text.trim() && !text.includes("\n")) { e.preventDefault(); void run(); } }} />
      <div className="start-foot">
        <div className="chips">
          <Choice label="Project" icon={FolderGit2} value={project.id} onChange={pickProject} options={app.projects.map((p) => ({ value: p.id, label: p.name, note: p.source }))} search={app.projects.length > 6 ? "Find a project" : undefined} />
          {(!issue || leading) && <TemplatePick projectId={project.id} canSave={!!text.trim()} onPick={(t) => { setText(fill(t.body, { project: project.name, base: base || project.defaultBranch }).text); setPutIn((n) => n + 1); }} onSave={() => setSaving(true)} />}
          {!leading && hasIssues && !issue && <Menu search="Find an issue" empty={issues ? "No open issues" : "Reading the issues"} onOpen={() => { if (!issues) void attempt(() => rpc("project.issues", { id: project.id })).then((r) => setIssues(r.ok ? r.value : [])); }} trigger={(p) => <Pick icon={CircleDot} {...p}>From issue</Pick>} items={(issues ?? []).map((i) => ({ label: `#${i.number} ${i.title}`, run: () => setIssue(i) }))} />}
        </div>
        <Button kind="primary" busy={busy} disabled={!hostId || !!lack} data-tip={lack} onClick={() => void run()} keys={text.includes("\n") ? keyName("Enter") : text.trim() ? "Enter" : undefined}>{label}</Button>
      </div>
      <button type="button" className="start-line" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown /> : <ChevronRight />}
        <span>{words.map((w, i) => <span key={i}>{i > 0 && ", "}{w.own ? <b>{w.text}</b> : w.text}</span>)}</span>
        <small>{changed ? `${changed} only for this one` : "Change"}</small>
      </button>
      {open && (
        <div className="start-more" id={details}>
          <Row label="Who does it" note={leading ? (lead ? "Goes to this project's orchestrator" : "It plans the work, runs agents side by side, checks and merges what they do") : "One agent, in a workspace of its own"}>
            <Segmented label="Who does it" value={mode} onChange={pickMode} options={[{ value: "agent", label: "One agent" }, { value: "orchestrator", label: "Orchestrator" }]} />
          </Row>
          {leading ? <>
            <p className="start-level">For the whole project: what you change here is kept for {project.name}, as in <a href={settingPath(project.id, "orchestrator")}>its settings</a>.</p>
            <CrewRows project={project} />
          </> : <>
            <p className="start-level">For this agent only. The rest comes from <a href={`#${projectSettingsPath(project.id)}`}>the settings of {project.name}</a>.</p>
            <AgentRows project={project} at="agent" start={start} last={last} compare onChange={(patch) => setOwn((now) => chosen(app, project, now, patch))} />
            <Row label="Start from" note={base ? <>Only this agent. <button type="button" className="link" onClick={() => setBase(undefined)}>Use the main branch</button></> : "The main branch"}>
              <Menu align="end" search="Find a branch" onOpen={() => rpc("project.branches", { id: project.id }).then(setBranches, () => {})} trigger={(p) => <Pick icon={GitBranch} aria-label={`Start from: ${base ?? project.defaultBranch}`} {...p}>{base ?? project.defaultBranch}</Pick>} items={branches.map((b) => ({ label: b, checked: b === (base ?? project.defaultBranch), run: () => setBase(b === project.defaultBranch ? undefined : b) }))} empty="No such branch" />
            </Row>
            <Row label="Name" note="The branch is named after it. Left empty, it comes from the task"><input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="orders-pagination" /></Row>
          </>}
        </div>
      )}
      {!hostId && <Notice tone="failed">No host is online. <a href="#/settings/hosts">Look at the hosts</a></Notice>}
      {saving && <SaveTemplate body={text} onClose={() => setSaving(false)} />}
    </div>
  );
}

export function StartDialog({ onClose, ...rest }: { onClose(): void; project?: string; host?: string }) {
  return <Dialog size="top" onClose={onClose}><StartBox {...rest} onDone={onClose} /></Dialog>;
}
