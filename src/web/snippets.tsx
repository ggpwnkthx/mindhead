/** Prompt templates and saved commands: what a person keeps, and where it is offered. */

import { ChevronDown, Copy, Keyboard, NotebookPen, Play, Plus, SquarePen, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ProjectsPick } from "./agent-settings.tsx";
import { type Blank, blanks, fill, forProject, knownFor, nextBlank, type Scope } from "../shared/snippets.ts";
import type { AppState, PromptTemplate, SavedCommand, Workspace } from "../shared/types.ts";
import { useDraft, withInserted } from "./drafts.ts";
import { sayTo } from "./say.ts";
import { attempt, firstLine, go, rpc, titleOf, toast, useApp } from "./store.ts";
import { Act, Button, Confirm, Dialog, Field, IconButton, isMod, type Item, keyName, Menu, Notice, PageHead, Row, Switch } from "./ui.tsx";

// ── The settings page ────────────────────────────────────────────────────

const NOWHERE = { note: "Keep it without offering it anywhere" };

export function Snippets() {
  return (
    <>
      <PageHead title="Templates">The things you type again and again. A template is a prompt with blanks to fill in; a command is something to run in a workspace's shell. Both can be for every project or for some.</PageHead>
      <Templates />
      <Commands />
    </>
  );
}

interface TemplateDraft { name: string; body: string; projects: Scope }

/** What is written in the form of a template, kept as a message is that wasn't sent. The form is open for as long as there is one. */
function useTemplateDraft(key: string): [TemplateDraft | undefined, (draft?: TemplateDraft) => void] {
  const [kept, keep] = useDraft(key);
  return [useMemo(() => (kept ? JSON.parse(kept) as TemplateDraft : undefined), [kept]), (draft) => keep(draft ? JSON.stringify(draft) : "")];
}

function Templates() {
  const { templates } = useApp();
  const [adding, setAdding] = useTemplateDraft("template");
  return (
    <>
      <header className="page-head"><h2>Prompt templates</h2>{!adding && <Button icon={Plus} onClick={() => setAdding({ name: "", body: "", projects: "all" })}>Add a template</Button>}</header>
      <p className="muted">Pick one in the box for a new agent, in the message box under an agent, or with the search. Its text goes in for you to edit. <code>{"{{project}}"}</code>, <code>{"{{branch}}"}</code>, <code>{"{{workspace}}"}</code> and <code>{"{{base}}"}</code> are filled in for you. A new agent gets its name and its branch from its task, so <code>{"{{branch}}"}</code> and <code>{"{{workspace}}"}</code> are filled in when it starts. Tab goes from one of the other blanks to the next.</p>
      {adding && <TemplateForm draft={adding} set={setAdding} />}
      {!adding && !templates.length && <p className="muted">None yet.</p>}
      {templates.map((t) => <TemplateCard key={t.id} t={t} />)}
    </>
  );
}

function TemplateCard({ t }: { t: PromptTemplate }) {
  const { templates } = useApp();
  const [editing, setEditing] = useTemplateDraft(`template ${t.id}`);
  const [removing, setRemoving] = useState(false);
  if (editing) return <TemplateForm t={t} draft={editing} set={setEditing} />;
  return (
    <section className="card">
      <header><h2 className="grow">{t.name}</h2>
        <IconButton icon={SquarePen} label={`Edit ${t.name}`} onClick={() => setEditing({ name: t.name, body: t.body, projects: t.projects })} />
        <IconButton icon={Copy} label={`Duplicate ${t.name}`} onClick={() => void attempt(() => rpc("template.put", { name: freeName(templates, t.name), body: t.body, projects: t.projects }), "Copied")} />
        <IconButton icon={Trash2} label={`Delete ${t.name}`} onClick={() => setRemoving(true)} />
      </header>
      <p>{t.body}</p>
      <ScopeRow label="For" name={t.name} scope={t.projects} onChange={(projects) => rpc("template.put", { id: t.id, name: t.name, body: t.body, projects })} />
      {removing && <Confirm title={`Delete ${t.name}?`} action="Delete" danger onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("template.delete", { id: t.id }), "Deleted")).ok}><p>Mindhead forgets the template. Nothing else changes.</p></Confirm>}
    </section>
  );
}

function TemplateForm({ t, draft, set }: { t?: PromptTemplate; draft: TemplateDraft; /** Without one the form closes. */ set(draft?: TemplateDraft): void }) {
  const { name, body, projects } = draft;
  const save = async () => { if ((await attempt(() => rpc("template.put", { id: t?.id, name, body, projects }), t ? "Saved" : "Template added")).ok) set(); };
  return (
    <section className="card">
      <h2>{t ? `Edit ${t.name}` : "Add a template"}</h2>
      <Field label="Name" hint="What you look for it by."><input autoFocus value={name} onChange={(e) => set({ ...draft, name: e.target.value })} placeholder="Review my changes" /></Field>
      <Field label="Prompt" hint={<>Leave a blank where you want to write something each time, like <code>{"{{what}}"}</code>. Mindhead fills in <code>{"{{project}}"}</code>, <code>{"{{branch}}"}</code>, <code>{"{{workspace}}"}</code> and <code>{"{{base}}"}</code> itself.</>}><textarea className="mono" rows={8} value={body} onChange={(e) => set({ ...draft, body: e.target.value })} /></Field>
      <Row label="For"><ProjectsPick label={`Projects for ${name || "the template"}`} value={projects} onChange={(projects) => set({ ...draft, projects })} none={NOWHERE} /></Row>
      <div className="row"><Act kind="primary" disabled={!name.trim() || !body.trim()} run={save}>Save template</Act><Button kind="ghost" onClick={() => set()}>Cancel</Button></div>
    </section>
  );
}

/** Keeps what somebody wrote as a template. */
export function SaveTemplate({ body, onClose }: { body: string; onClose(): void }) {
  const [name, setName] = useState("");
  const save = async () => { if ((await attempt(() => rpc("template.put", { name, body, projects: "all" }), "Saved as a template")).ok) onClose(); };
  return (
    <Dialog title="Save as template" onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!name.trim()} run={save}>Save</Act></>}>
      <Field label="Name" hint="It is for every project. Change that, or the text, under Settings."><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Review my changes" onKeyDown={(e) => e.key === "Enter" && name.trim() && void save()} /></Field>
      <p className="muted">{body}</p>
    </Dialog>
  );
}

function Commands() {
  const { commands } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <header id="set-commands" className="page-head"><h2>Terminal commands</h2>{!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a command</Button>}</header>
      <p className="muted">Shell commands you run in a workspace. They are under “Saved commands” in an agent's Shell tab, and in the search ({keyName("K")}). Each opens a shell of its own, named after the command.</p>
      {adding && <CommandForm onClose={() => setAdding(false)} />}
      {!adding && !commands.length && <p className="muted">None yet.</p>}
      {commands.map((c) => <CommandCard key={c.id} c={c} />)}
    </>
  );
}

function CommandCard({ c }: { c: SavedCommand }) {
  const { commands } = useApp();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const save = (patch: Partial<Pick<SavedCommand, "projects" | "onStart">>) => void attempt(() => rpc("command.put", { id: c.id, name: c.name, command: c.command, ...patch }));
  if (editing) return <CommandForm c={c} onClose={() => setEditing(false)} />;
  return (
    <section className="card">
      <header><h2 className="grow">{c.name}</h2>
        <IconButton icon={SquarePen} label={`Edit ${c.name}`} onClick={() => setEditing(true)} />
        <IconButton icon={Copy} label={`Duplicate ${c.name}`} onClick={() => void attempt(() => rpc("command.put", { name: freeName(commands, c.name), command: c.command, projects: c.projects, onStart: c.onStart }), "Copied")} />
        <IconButton icon={Trash2} label={`Delete ${c.name}`} onClick={() => setRemoving(true)} />
      </header>
      <p><code>{c.command}</code></p>
      <ScopeRow label="For" name={c.name} scope={c.projects} onChange={(projects) => save({ projects })} />
      <Row label="Run by itself" note="Whenever a workspace of its project starts, in a shell of its own, like the setup command"><Switch label={`Run ${c.name} by itself when a workspace starts`} on={!!c.onStart} onChange={(onStart) => save({ onStart })} /></Row>
      {removing && <Confirm title={`Delete ${c.name}?`} action="Delete" danger onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("command.delete", { id: c.id }), "Deleted")).ok}><p>Mindhead forgets the command. Shells that are running it go on.</p></Confirm>}
    </section>
  );
}

function CommandForm({ c, onClose }: { c?: SavedCommand; onClose(): void }) {
  const [name, setName] = useState(c?.name ?? "");
  const [command, setCommand] = useState(c?.command ?? "");
  const [projects, setProjects] = useState<Scope>(c?.projects ?? "all");
  const [onStart, setOnStart] = useState(!!c?.onStart);
  const save = async () => { if ((await attempt(() => rpc("command.put", { id: c?.id, name, command, projects, onStart }), c ? "Saved" : "Command added")).ok) onClose(); };
  return (
    <section className="card">
      <h2>{c ? `Edit ${c.name}` : "Add a command"}</h2>
      <Field label="Name" hint="What the shell's tab and the menu show."><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tests" /></Field>
      <Field label="Command" hint="One line, as you would type it in the workspace's shell."><input className="mono" value={command} onChange={(e) => setCommand(e.target.value)} placeholder="bun run test" spellCheck={false} onKeyDown={(e) => e.key === "Enter" && name.trim() && command.trim() && void save()} /></Field>
      <Row label="For"><ProjectsPick label={`Projects for ${name || "the command"}`} value={projects} onChange={setProjects} none={NOWHERE} /></Row>
      <Row label="Run by itself" note="Whenever a workspace of its project starts, in a shell of its own, like the setup command"><Switch label="Run by itself when a workspace starts" on={onStart} onChange={setOnStart} /></Row>
      <div className="row"><Act kind="primary" disabled={!name.trim() || !command.trim()} run={save}>Save command</Act><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
    </section>
  );
}

function ScopeRow({ label, name, scope, onChange }: { label: string; name: string; scope: Scope; onChange(scope: Scope): unknown }) {
  return <Row label={label} note={scope !== "all" && !scope.length ? "Kept, but offered nowhere." : undefined}><ProjectsPick label={`${label} ${name}`} value={scope} none={NOWHERE} onChange={(next) => void attempt(async () => { await onChange(next); }, "Saved")} /></Row>;
}

/** A name like this one that nothing has yet: "X copy", "X copy 2", and so on. */
function freeName(list: { name: string }[], base: string): string {
  const taken = new Set(list.map((x) => x.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = `${base.slice(0, 50).trimEnd()} copy${n > 1 ? ` ${n}` : ""}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

// ── Picking a template ───────────────────────────────────────────────────

/** The templates of a project, to put one into a box; and to keep what was written there. */
export function TemplatePick({ projectId, onPick, onSave, canSave, compact }: { projectId: string; onPick(template: PromptTemplate): void; onSave?(): void; canSave?: boolean; /** Just the icon, for a narrow box. */ compact?: boolean }) {
  const { templates } = useApp();
  const list = forProject(templates, projectId);
  if (!list.length && !onSave) return null;
  return (
    <Menu align={compact ? "start" : "end"} trigger={(p) => <button type="button" className="pick" aria-label="Templates" data-tip="Templates" {...p}><NotebookPen />{!compact && <><span>Templates</span><ChevronDown className="chev" /></>}</button>} items={[
      ...(list.length ? [{ title: "Start from one" }, ...list.map((t): Item => ({ label: t.name, note: firstLine(t.body), run: () => onPick(t) }))] : [{ title: "No templates yet" }]),
      ...(onSave ? ["line" as const, { label: "Save what I wrote as a template", icon: Plus, disabled: !canSave, run: onSave }] : []),
    ]} />
  );
}

/** What a template's known blanks become in a workspace. */
export function knownIn(app: AppState, w: Workspace): Record<string, string> {
  return knownFor(w, app.projects.find((p) => p.id === w.projectId)?.name ?? "");
}

/** Selects a blank, and scrolls to it: a browser only does that for what somebody types or selects by hand. */
function selectIn(el: HTMLTextAreaElement, blank: Blank): void {
  el.setSelectionRange(blank.start, blank.end);
  if (!(el.scrollHeight > el.clientHeight)) return;
  // How far down it is depends on where the lines break, which a box with only the text up to there knows.
  const above = el.cloneNode() as HTMLTextAreaElement;
  above.value = el.value.slice(0, blank.end);
  Object.assign(above.style, { position: "absolute", visibility: "hidden", width: `${el.offsetWidth}px`, height: "0", minHeight: "0" });
  el.after(above);
  el.scrollTop = above.scrollHeight - el.clientHeight / 2;
  above.remove();
}

/**
 * In a box that may hold a template: the first blank is selected when one
 * goes in, and Tab goes to the next. So a person writes over each blank
 * instead of hunting for it. `from` is where the template begins, below what
 * was there already, and `later` are the blanks that nobody has to fill in.
 * `ready()` is asked before the text goes out: with a blank left it selects the
 * first and says no, and `missing` is what `FillFirst` then shows.
 */
export function useBlanks(area: RefObject<HTMLTextAreaElement | null>, picked: number, from = 0, later?: readonly string[]): { missing?: string; ready(): boolean } {
  const [missing, setMissing] = useState<string>();
  const select = (first: Blank | undefined) => {
    if (!area.current || !first) return;
    area.current.focus();
    selectIn(area.current, first);
  };
  useEffect(() => {
    if (!picked) return;
    setMissing(undefined);
    select(blanks(area.current?.value ?? "").find((b) => b.start >= from && !later?.includes(b.name)));
  }, [picked]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
      const blank = nextBlank(el.value, e.shiftKey ? el.selectionStart : el.selectionEnd, e.shiftKey, later);
      if (!blank) return;
      e.preventDefault();
      e.stopPropagation();
      selectIn(el, blank);
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [area, later]);
  return {
    missing,
    ready() {
      const first = nextBlank(area.current?.value ?? "", 0, false, later);
      setMissing(first?.name);
      select(first);
      return !first;
    },
  };
}

/** Next to a box whose text didn't go out: what is missing, until it is filled in. */
export function FillFirst({ text, missing }: { text: string; missing?: string }) {
  if (!missing || !fill(text, {}).left.includes(missing)) return null;
  return <Notice><span role="alert">Fill in <code>{`{{${missing}}}`}</code> first</span></Notice>;
}

/**
 * Templates in a box that somebody writes in: the one that is picked goes below
 * what is there, and the notice about it can undo that. `read` and `write` are
 * the text of the box, wherever that is kept, `known` is what
 * is filled in, and `later` what will be when an agent starts with it.
 */
export function useTemplates(area: RefObject<HTMLTextAreaElement | null>, box: { read(): string; write(text: string): void; known: Record<string, string | undefined>; later?: readonly string[] }) {
  const [put, setPut] = useState({ n: 0, from: 0 });
  // How often something went out from here: what is written after that isn't what an Undo is about.
  const went = useRef(0);
  const { missing, ready } = useBlanks(area, put.n, put.from, box.later);
  return {
    missing, ready,
    pick(t: PromptTemplate): void {
      const before = box.read();
      const { text } = fill(t.body, box.known);
      const after = withInserted(before, text);
      const then = went.current;
      box.write(after);
      setPut(({ n }) => ({ n: n + 1, from: after.length - text.length }));
      toast(`Put in ${t.name}`, { action: { label: "Undo", run: () => {
        if (went.current !== then) return toast("It has gone out already");
        box.write(before);
        area.current?.focus();
      } } });
    },
    /** The text went out. */
    sent: () => void went.current++,
  };
}

/** Says so, and refuses, when a text with blanks in it would go out as it is. */
export function blanksLeft(text: string): boolean {
  const { left } = fill(text, {});
  if (!left.length) return false;
  toast(`Fill in ${left.map((name) => `{{${name}}}`).join(", ")} first`, { bad: true });
  return true;
}

/** A template for a running agent, with its blanks to fill in or to change, before it is sent or, to one at work, lined up. */
export function SendTemplate({ w, template, onClose }: { w: Workspace; template: PromptTemplate; onClose(): void }) {
  const app = useApp();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(() => fill(template.body, knownIn(app, w)).text);
  const { missing, ready } = useBlanks(area, 1);
  const say = sayTo(app, w);
  const send = async () => { if (ready() && (await say.send(text, titleOf(w)))) onClose(); };
  return (
    <Dialog title={`${say.now ? "Send to" : "Queue for"} ${titleOf(w)}`} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!text.trim()} run={send} keys={keyName("Enter")}>{say.label}</Act></>}>
      <Field label={template.name} hint="Tab goes from one blank to the next. What you change here is only for this time."><textarea ref={area} rows={8} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && isMod(e)) { e.preventDefault(); void send(); } }} /></Field>
      <FillFirst text={text} missing={missing} />
    </Dialog>
  );
}

// ── Running a saved command ──────────────────────────────────────────────

/**
 * The shell that is in front in the workspace being looked at, if typing
 * into it would work. The search needs to know, since it isn't in the tabs.
 */
let inFront: string | undefined;
export const shellInFront = {
  get: () => inFront,
  set(id: string | undefined) { if (id !== inFront) inFront = id; },
};

/** What a menu of saved commands shows: each of them for a new shell, and for the one in front where there is one. A row says which of the two it is, also without its heading. */
export function commandItems(commands: SavedCommand[], inFront: boolean, run: (c: SavedCommand, where: "new" | "here") => void): Item[] {
  if (!commands.length) return [{ title: "No saved commands for this project" }, { label: "Add one", icon: Plus, run: () => go("/settings/snippets/commands") }];
  return [
    { title: "In a new shell" },
    ...commands.map((c): Item => ({ label: `Run ${c.name}`, note: c.command, icon: Play, run: () => run(c, "new") })),
    ...(inFront ? [{ title: "Into this shell, without Enter" }, ...commands.map((c): Item => ({ label: `Type ${c.name}`, note: c.command, icon: Keyboard, run: () => run(c, "here") }))] : []),
  ];
}
