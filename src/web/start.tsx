/**
 * The box a task goes into: the three ways to start, the text, and a button.
 * Where and with what is one line, which opens the rows of the project's
 * settings for this agent alone.
 */

import { Bot, ChevronDown, ChevronRight, CircleDot, FolderGit2, GitBranch, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { fill, LATER } from "../shared/snippets.ts";
import type { SkillPick } from "../shared/skills.ts";
import type { AppState } from "../shared/types.ts";
import { typeInto } from "./at-prompt.tsx";
import { AgentRows, CrewRows, crewWords, startWords } from "./agent-settings.tsx";
import { chosen, differing, type Own, startOf } from "./levels.ts";
import { loginNote, loginsOf } from "./login-words.ts";
import { pathOf, projectSettingsPath } from "./route.ts";
import { settingPath } from "./settings-index.ts";
import { FillFirst, SaveTemplate, TemplatePick, useTemplates } from "./snippets.tsx";
import { loginTrouble } from "./status.ts";
import { attempt, go, plural, rpc, sentWords, setPrefs, toast, useApp, useNarrow, usePrefs, useStored } from "./store.ts";
import { Button, Choice, Dialog, isMod, keyName, Menu, Notice, Pick, Row, Segmented } from "./ui.tsx";
import { SkillPicker, skillPickId } from "./workspace-skills.tsx";
import "./start.css";

type Way = "agent" | "several" | "orchestrator";
const WAYS: Record<Way, string> = { agent: "One agent", several: "Several to compare", orchestrator: "Orchestrator" };

/** Whom to compare one harness with, if nobody said: one that can get to work at once, or else any other. */
function rival(app: AppState, than: string): string | undefined {
  const others = app.harnesses.filter((h) => h.id !== than && h.id !== "shell");
  const ready = (id: string) => loginsOf(app, id).some((l) => !loginTrouble(l) && l.harnesses.find((h) => h.id === id)?.gets);
  return (others.find((h) => ready(h.id)) ?? others[0])?.id;
}

/** As many as Compare can show next to each other. */
const MOST = 4;

/** What was written when somebody followed a link from here. It is there again the next time. */
let draft = "";

export function StartBox({ project: wanted, host: wantedHost, onDone, autoFocus = true, folded = false, several = false }: { project?: string; host?: string; /** Opens with a second harness picked, to compare the two. */ several?: boolean; onDone?(): void; autoFocus?: boolean; /** One line until somebody goes into it. */ folded?: boolean }) {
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
  const [own, setOwn] = useState<Own>(() => {
    const own = wantedHost ? differing(app, project, { ...last, hostId: wantedHost }) : last;
    const [first, second] = startOf(app, project, own).harnesses.value;
    const other = several && first && !second ? rival(app, first) : undefined;
    return other ? chosen(app, project, own, { harnesses: [first!, other] }) : own;
  });
  const [base, setBase] = useState<string>();
  const [name, setName] = useState("");
  const [skills, setSkills] = useState<SkillPick[]>([]);
  const wants = startOf(app, project, own);
  // What was picked before there was a limit may be more.
  const harnesses = wants.harnesses.value.slice(0, MOST);
  const without = wants.harnesses.value.slice(MOST);
  const start = { ...wants, harnesses: { ...wants.harnesses, value: harnesses } };
  const hostId = start.hostId.value;

  const [text, setText] = useState(() => { const was = draft; draft = ""; return was; });
  const [issue, setIssue] = useState<{ number: number; title: string }>();
  const [issues, setIssues] = useState<{ number: number; title: string }[]>();
  const [branches, setBranches] = useState<string[]>([]);
  const [open, setOpen] = useStored("startDetails", false);
  const [busy, setBusy] = useState(false);
  // One key press can get here twice, before `busy` is drawn.
  const starting = useRef(false);
  const details = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  // Once open it stays open: what one is about to press doesn't move away. What was written before is in sight at once.
  const [shut, setShut] = useState(folded && !text);
  useEffect(() => { const el = area.current!; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 320)}px`; }, [text, shut]);
  // It is the last thing on its page, so most of what opens would be below the edge.
  useEffect(() => { if (folded && !shut) area.current!.closest(".start-box")!.scrollIntoView({ block: "nearest" }); }, [folded, shut]);
  const [saving, setSaving] = useState(false);
  // An Undo comes later than the text it is asked in.
  const written = useRef(text);
  written.current = text;
  const leave = () => { draft = written.current; onDone?.(); };
  const templates = useTemplates(area, { read: () => written.current, write: setText, known: { project: project.name, base: base || project.defaultBranch }, later: LATER });

  // One agent for this task, or the one that has others work on it.
  const [mode, setMode] = useState<"agent" | "orchestrator">(several ? "agent" : picked?.mode ?? "agent");
  const lead = app.workspaces.find((w) => w.projectId === project.id && w.role);
  const leading = mode === "orchestrator";
  const pickMode = (mode: "agent" | "orchestrator") => { setMode(mode); setPrefs({ picks: { ...prefs.picks, [project.id]: { ...picked, mode } } }); };
  const lack = leading && lead?.state === "creating" ? "The orchestrator is just starting" : undefined;
  // Several is one task with more than one harness, so which way it is follows from those.
  const way: Way = leading ? "orchestrator" : harnesses.length > 1 ? "several" : "agent";
  const ways = (Object.keys(WAYS) as Way[]).filter((w) => w !== "several" || !!rival(app, harnesses[0]!));
  const compared = useRef<string[]>(undefined);
  const setHarnesses = (harnesses: string[]) => setOwn((now) => chosen(app, project, now, { harnesses }));
  const pickWay = (next: Way) => {
    if (next === way) return;
    pickMode(next === "orchestrator" ? "orchestrator" : "agent");
    if (next === "agent" && harnesses.length > 1) { compared.current = harnesses; setHarnesses([harnesses[0]!]); }
    if (next === "several" && harnesses.length < 2) setHarnesses(compared.current ?? [harnesses[0]!, rival(app, harnesses[0]!)!]);
  };
  const wayKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    const at = (ways.indexOf(way) + step + ways.length) % ways.length;
    (e.currentTarget.children[at] as HTMLElement).focus();
    pickWay(ways[at]!);
  };
  const harnessName = (id: string) => app.harnesses.find((h) => h.id === id)?.name ?? id;
  const note = way === "several" ? `The same task, each harness in a workspace of its own. ${without.length ? `Compare shows four at most, so without ${without.map(harnessName).join(", ")}` : "Four at most"}`
    : way === "orchestrator" ? (lead ? "Goes to this project's orchestrator" : "It plans the work, runs agents side by side, checks and merges what they do") : undefined;

  const forge = app.forges[project.id];
  const hasIssues = forge?.api && ["github", "gitlab", "gitea"].includes(forge.kind);
  const pickProject = (id: string) => { setProjectId(id); compared.current = undefined; const was = before(id); setLast(was); setOwn(was); setBase(undefined); setName(""); setIssue(undefined); setIssues(undefined); setMode(prefs.picks[id]?.mode ?? "agent"); };
  // The issue is the task then, and what was written before it waits.
  const byIssue = !!issue && !leading;
  const later = byIssue ? [] : fill(text, {}).left.filter((name) => LATER.includes(name));
  const run = async () => {
    if (starting.current || lack || !hostId || (!byIssue && !templates.ready())) return;
    starting.current = true;
    setBusy(true);
    try { await begin(hostId); } finally { starting.current = false; setBusy(false); }
  };
  const begin = async (hostId: string) => {
    if (leading) {
      const r = await typeInto(lead?.id ?? "", (force) => rpc("orchestrator.begin", { projectId: project.id, goal: text.trim() || undefined, fillIn: true, force }), undefined, leave);
      if (!r.ok) return;
      const { how } = r.value;
      if (how && how !== "sent") toast(sentWords("")(how));
      setPrefs({ lastProject: project.id });
      setText("");
      templates.sent();
      onDone?.();
      return go(`/w/${r.value.id}`);
    }
    const common = { projectId: project.id, hostId, base, nested: start.nested.value, vms: start.vms.value, egress: { mode: start.mode.value, allow: start.allow.value }, skills: way === "agent" && canGive && skills.length ? skills : undefined };
    const made: string[] = [];
    for (const harness of harnesses) {
      // Several at the same task are told apart by who is at it.
      const called = harnesses.length > 1 && name ? `${name}-${harness}` : name || undefined;
      const model = own.models?.[harness];
      const r = await attempt(() => (issue ? rpc("workspace.fromIssue", { ...common, harness, model, name: called, number: issue.number }) : rpc("workspace.create", { ...common, harness, model, name: called, prompt: text.trim() || undefined, fillIn: true })));
      if (r.ok) made.push(r.value.id);
    }
    if (!made.length) return;
    // Only what isn't the project's, so that a change there isn't held up by what was the same once.
    setPrefs({ lastProject: project.id, picks: { ...prefs.picks, [project.id]: { hostId: own.hostId, harnesses: own.harnesses && harnesses, models: own.models, mode } } });
    setText("");
    templates.sent();
    setIssue(undefined);
    setSkills([]);
    onDone?.();
    if (made.length === 1) return go(`/w/${made[0]}`);
    // Those that were started to be compared are shown next to each other.
    toast(`Started ${plural(made.length, "agent")}`);
    go(pathOf({ page: "project", id: project.id, tab: "compare", rest: made }));
  };

  const words = leading ? [{ text: lead ? "This project's orchestrator" : "An orchestrator", own: false }, ...crewWords(app, project).map((text) => ({ text, own: false }))]
    : [...startWords(app, project, start), { text: `from ${base ?? project.defaultBranch}`, own: !!base }, ...(name ? [{ text: `named ${name}`, own: true }] : [])];
  const changed = words.filter((w) => w.own).length;
  const canGive = app.harnesses.find((h) => h.id === harnesses[0])?.takesSkills;
  const label = leading ? (lead && text.trim() ? "Send" : lead ? "Open" : "Start") : harnesses.length > 1 ? `Start ${harnesses.length} agents` : "Start";
  return (
    <div className={shut ? "start-box shut" : "start-box"} onFocus={() => setShut(false)}
      onKeyDown={(e) => {
        // The dialog to keep a template is in here as well, and its keys are its own.
        if (e.key !== "Enter" || !(isMod(e) || e.ctrlKey || e.metaKey) || e.defaultPrevented || (e.target as Element).closest("dialog") !== e.currentTarget.closest("dialog")) return;
        e.preventDefault();
        void run();
      }}
      onClick={(e) => { if ((e.target as Element).closest("a[href^='#/']")) leave(); }}>
      {!shut && <div className="start-ways">
        <div className="segmented" role="radiogroup" aria-label="How to start" onKeyDown={wayKeys}>
          {ways.map((w) => <button key={w} type="button" role="radio" aria-checked={w === way} tabIndex={w === way ? 0 : -1} onClick={() => pickWay(w)}>{WAYS[w]}</button>)}
        </div>
        {note && <small>{note}</small>}
      </div>}
      {issue && !leading && <div className="issue-pill"><CircleDot /><span>#{issue.number} {issue.title}</span><button type="button" aria-label="Remove the issue" onClick={() => setIssue(undefined)}><X /></button></div>}
      <textarea ref={area} autoFocus={autoFocus} rows={shut || (issue && !leading) ? 1 : 3} value={text} disabled={!!issue && !leading} onChange={(e) => setText(e.target.value)} placeholder={leading ? "What do you want to get done?" : issue ? "The issue is the task" : "What should the agent do?"} aria-label="The task" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && text.trim() && !text.includes("\n")) { e.preventDefault(); void run(); } }} />
      {!shut && !byIssue && <FillFirst text={text} missing={templates.missing} />}
      {!shut && later.length > 0 && <p className="start-later">{later.map((name, i) => <span key={name}>{i > 0 && " and "}<mark>{`{{${name}}}`}</mark></span>)} {later.length > 1 ? "are" : "is"} filled in when {leading && lead ? "it is sent" : "it starts"}</p>}
      {!shut && <><div className="start-foot">
        <div className="chips">
          <Choice label="Project" icon={FolderGit2} value={project.id} onChange={pickProject} options={app.projects.map((p) => ({ value: p.id, label: p.name, note: p.source }))} search={app.projects.length > 6 ? "Find a project" : undefined} />
          {way === "several" && <Menu sticky trigger={(p) => <Pick icon={Bot} aria-label={`Harnesses: ${harnesses.map(harnessName).join(", ")}`} {...p}>{harnesses.map(harnessName).join(", ")}</Pick>} items={[
            { title: "Two to four, each with an agent of its own" },
            ...app.harnesses.map((h) => ({ label: h.name, note: loginNote(app, h.id, project.id), checked: harnesses.includes(h.id), disabled: harnesses.includes(h.id) ? harnesses.length <= 2 : harnesses.length >= MOST, run: () => setHarnesses(harnesses.includes(h.id) ? harnesses.filter((x) => x !== h.id) : [...harnesses, h.id]) })),
          ]} />}
          {(!issue || leading) && <TemplatePick projectId={project.id} canSave={!!text.trim()} onPick={templates.pick} onSave={() => setSaving(true)} />}
          {way === "agent" && canGive && <SkillPicker label="Skills" picked={skills} onPick={(s) => setSkills((was) => {
            const id = skillPickId(s);
            return was.some((p) => skillPickId(p) === id) ? was.filter((p) => skillPickId(p) !== id) : [...was, s];
          })} />}
          {!leading && hasIssues && !issue && <Menu search="Find an issue" empty={issues ? "No open issues" : "Reading the issues"} onOpen={() => { if (!issues) void attempt(() => rpc("project.issues", { id: project.id })).then((r) => setIssues(r.ok ? r.value : [])); }} trigger={(p) => <Pick icon={CircleDot} {...p}>From issue</Pick>} items={(issues ?? []).map((i) => ({ label: `#${i.number} ${i.title}`, run: () => setIssue(i) }))} />}
        </div>
        <Button kind="primary" busy={busy} disabled={!hostId || !!lack} data-tip={lack} onClick={() => void run()} keys={text.includes("\n") ? keyName("Enter") : text.trim() ? "Enter" : undefined}>{label}</Button>
      </div>
      <button type="button" className="start-line" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown /> : <ChevronRight />}
        <span>{words.map((w, i) => <span key={i}>{i > 0 && ", "}{w.own ? <b>{w.text}</b> : w.text}</span>)}</span>
        <small>{changed ? `${changed} only for this one` : "Change"}</small>
      </button></>}
      {open && !shut && (
        <div className="start-more" id={details}>
          {leading ? <>
            <p className="start-level">For the whole project: what you change here is kept for {project.name}, as in <a href={settingPath(project.id, "orchestrator")}>its settings</a>.</p>
            <CrewRows project={project} />
          </> : <>
            <p className="start-level">For this agent only. The rest comes from <a href={`#${projectSettingsPath(project.id)}`}>the settings of {project.name}</a>.</p>
            <AgentRows project={project} at="agent" start={start} last={last} rows={way === "several" ? ["model", "host", "network", "containers", "vms"] : undefined} onChange={(patch) => setOwn((now) => chosen(app, project, now, patch))} />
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

export function StartDialog({ onClose, ...rest }: { onClose(): void; project?: string; host?: string; several?: boolean }) {
  // On a phone the box fills the screen, and there is no Escape and nothing beside it to press.
  const narrow = useNarrow();
  return <Dialog size="top" title={narrow ? "New agent" : undefined} label="New agent" onClose={onClose}><StartBox {...rest} autoFocus={!narrow} onDone={onClose} /></Dialog>;
}
