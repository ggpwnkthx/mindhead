import { BookOpen, ChevronDown, CircleAlert, FilePlus2, FolderGit2, Plus, SquarePen, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { checkSkillName, missingLine } from "../shared/skills.ts";
import type { SkillInfo } from "../shared/types.ts";
import { fromBase64, toBase64 } from "./base64.ts";
import { addSkillFiles, changeSkillFile, composeSkill, fileText, folderSkill, keepLineEnds, parseSkill, removeSkillFile, setSkillProject, sizeOf, sizeText, SKILL_MD, type SkillFile, skillFileProblems, skillFiles, skillName, skillPut, skillTotals, textData } from "./skills-data.ts";
import { attempt, message, plural, rpc, useApp } from "./store.ts";
import { Act, Button, Confirm, Field, IconButton, type Item, Menu, Row, Segmented, Switch } from "./ui.tsx";
import "./skills.css";

type Scope = SkillInfo["projects"];
type LoadedSkill = Awaited<ReturnType<typeof rpc<"skill.get">>>;
type Edit = { draft: ReturnType<typeof parseSkill>; skill: LoadedSkill; files: SkillFile[] };

export function Skills() {
  const { skills } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <header><h1>Skills</h1>{!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a skill</Button>}</header>
      <p className="lead">A skill is instructions and files an agent loads when a task calls for them. Every harness gets the skills shared with its project, even for agents that are already running.</p>
      {adding && <SkillForm onClose={() => setAdding(false)} />}
      {!adding && !skills.length && <p className="muted">No skills yet. Write one here or bring a folder with a SKILL.md file.</p>}
      {skills.map((s) => <SkillCard key={s.id} skill={s} />)}
    </>
  );
}

function SkillCard({ skill: s }: { skill: SkillInfo }) {
  const { workspaces } = useApp();
  const [editing, setEditing] = useState<Edit>();
  const [removing, setRemoving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<{ before: Scope; after: Scope }>();
  const [runnable, setRunnable] = useState<string[]>();
  // Keep menu ticks current until the next state from the server.
  const scope = pending?.before === s.projects ? pending.after : s.projects;
  const share = async (projects: Scope) => {
    setSaving(true);
    setPending({ before: s.projects, after: projects });
    if (!(await attempt(() => rpc("skill.update", { id: s.id, projects }))).ok) setPending(undefined);
    setSaving(false);
  };
  const edit = async () => {
    const r = await attempt(async () => {
      const skill = await rpc("skill.get", { id: s.id });
      const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(fromBase64(skill.content[SKILL_MD]!));
      return { skill, draft: parseSkill(text, skill), files: skillFiles(skill) };
    });
    if (r.ok) setEditing(r.value);
  };
  // The list in the state says what a skill has, but not which of it can be run: that is asked for when the list is opened.
  const show = (open: boolean) => { if (open && !runnable) void attempt(async () => setRunnable((await rpc("skill.get", { id: s.id })).exec)); };
  // What can be run may have been changed in the form, so it is asked for again.
  if (editing) return <SkillForm edit={editing} onClose={() => { setEditing(undefined); setRunnable(undefined); }} />;
  return (
    <section className="card skill-card">
      <header><h2 className="grow" title={s.id}>{s.id}</h2><Act kind="ghost" icon={SquarePen} run={edit}>Edit</Act><IconButton icon={Trash2} label={`Remove ${s.id}`} onClick={() => setRemoving(true)} /></header>
      <p>{s.description}</p>
      {s.missing?.map((m) => <small key={m.workspaceId} className="warn"><CircleAlert />{missingLine(workspaces.find((w) => w.id === m.workspaceId)?.name ?? m.workspaceId, m.why)}</small>)}
      <details onToggle={(e) => show(e.currentTarget.open)}><summary>{plural(s.files.length, "file")}</summary><ul className="rows">{s.files.map((f) => <li key={f.path} className="row"><code className="grow">{f.path}</code>{runnable?.includes(f.path) && <small className="muted">can be run</small>}<small className="muted">{sizeText(f.size)}</small></li>)}</ul></details>
      <Row label="For" note={scope !== "all" && !scope.length ? "No agents get this skill." : undefined}><SkillProjects label={`Projects for ${s.id}`} value={scope} onChange={share} busy={saving} /></Row>
      {removing && <Confirm title={`Remove ${s.id}?`} action="Remove" danger onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("skill.delete", { id: s.id }), "Skill removed")).ok}><p>Mindhead deletes the skill and its files. Agents that are already running lose it too.</p></Confirm>}
    </section>
  );
}

/** Pick projects by name, or keep it for all projects, including future ones. */
function SkillProjects({ label, value, onChange, busy }: { label: string; value: Scope; onChange(value: Scope): void; busy?: boolean }) {
  const { projects } = useApp();
  const ids = value === "all" ? [] : value;
  const names = projects.filter((p) => ids.includes(p.id)).map((p) => p.name);
  const shown = value === "all" ? "Every project" : names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] ?? "No project";
  return (
    <Menu sticky align="end" trigger={(p) => <button type="button" className="pick" aria-label={`${label}: ${shown}`} {...p}><FolderGit2 /><span>{shown}</span><ChevronDown className="chev" /></button>} items={[
      { label: "Every project", checked: value === "all", disabled: busy, run: () => { if (value !== "all") onChange("all"); } },
      { label: "No project", note: "Keep it without giving it to any agent", checked: value !== "all" && !ids.length, disabled: busy, run: () => { if (value === "all" || ids.length) onChange([]); } },
      ...(projects.length ? ["line" as const, ...projects.map((p): Item => ({ label: p.name, checked: ids.includes(p.id), disabled: busy, run: () => onChange(setSkillProject(ids, p.id, !ids.includes(p.id))) }))] : []),
    ]} />
  );
}

function SkillForm({ edit, onClose }: { edit?: Edit; onClose(): void }) {
  const { skills } = useApp();
  const [name, setName] = useState(edit?.draft.name ?? "");
  const [description, setDescription] = useState(edit?.draft.description ?? "");
  const [body, setBody] = useState(edit?.draft.body ?? "");
  const [files, setFiles] = useState<SkillFile[]>(edit?.files ?? []);
  const [how, setHow] = useState("write");
  const [folder, setFolder] = useState<FileList>();
  const [projects, setProjects] = useState<Scope>("all");
  // The skill a chosen folder replaces, when there is one: who gets it is then left as it is.
  const [replaces, setReplaces] = useState<string>();
  const [reading, setReading] = useState(false);
  const picked = useRef(0);
  const fromFolder = how === "folder";
  const problems = skillFileProblems(files);
  // What SKILL.md will be, for the size shown against the limits. Saving composes it again, and says so when it can't.
  let instructions = body;
  try { instructions = composeSkill({ name, description, body }, edit?.draft); } catch { /* saving tells why */ }
  const forget = () => { picked.current++; setFolder(undefined); setReplaces(undefined); setReading(false); };
  /** Only the folder's own SKILL.md says which skill it is. */
  const choose = async (list: FileList | undefined) => {
    const turn = ++picked.current;
    setFolder(list);
    setReplaces(undefined);
    setReading(!!list?.length);
    const md = list && Array.from(list).find((f) => f.webkitRelativePath.split("/").length === 2 && f.webkitRelativePath.endsWith(`/${SKILL_MD}`));
    const name = md && skillName(new TextDecoder().decode(await md.arrayBuffer().catch(() => new ArrayBuffer(0))));
    // A folder chosen since this one is the one that counts.
    if (turn !== picked.current) return;
    setReading(false);
    setReplaces(name && skills.some((s) => s.id === name) ? name : undefined);
  };
  const save = async () => {
    const r = await attempt(async () => {
      if (fromFolder) return rpc("skill.put", { ...(await folderSkill(folder!)), ...(replaces ? {} : { projects }) });
      const id = checkSkillName(name.trim());
      if (!edit && skills.some((s) => s.id === id)) throw new Error("choose another name or edit the skill that already has it");
      const text = composeSkill({ name: id, description, body }, edit?.draft);
      return rpc("skill.put", { name: id, ...skillPut(files, text), projects: edit ? undefined : projects });
    }, (s) => `${edit ? "Saved" : "Added"} ${s.id}`);
    if (r.ok) onClose();
  };
  return (
    <section className="card">
      <h2>{edit ? `Edit ${edit.skill.id}` : "Add a skill"}</h2>
      {!edit && <div className="row"><Segmented label="How to add a skill" value={how} onChange={(way) => { setHow(way); forget(); }} options={[{ value: "write", label: "Write one here" }, { value: "folder", label: "From a folder" }]} /></div>}
      {fromFolder ? <Field label="Skill folder" hint="Choose a folder with SKILL.md at its top. A skill with the same name is replaced. Browsers don't send executable permissions; they can be set afterwards under Edit."><input type="file" webkitdirectory="" onChange={(e) => void choose(e.currentTarget.files ?? undefined)} /></Field> : <>
        <Field label="Name" hint={edit ? "A skill's name can't be changed here." : "Use lowercase letters, digits and hyphens."}><input autoFocus={!edit} className="mono" value={name} readOnly={!!edit} onChange={(e) => setName(e.target.value)} placeholder="review-changes" /></Field>
        <Field label="Description" hint="Tell agents when to use this skill."><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Instructions" hint="The body of SKILL.md, in Markdown."><textarea className="mono" rows={10} spellCheck={false} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <SkillFiles files={files} problems={problems} instructions={instructions} onChange={setFiles} />
      </>}
      {fromFolder && replaces && <p>This replaces {replaces}. Who gets it stays as it is.</p>}
      {!edit && !(fromFolder && replaces) && <Row label="For"><SkillProjects label="Projects for the new skill" value={projects} onChange={setProjects} /></Row>}
      <div className="row"><Act kind="primary" disabled={fromFolder ? !folder?.length || reading : !name.trim() || !description.trim() || problems.some(Boolean)} run={save}>{edit ? "Save skill" : fromFolder ? "Import skill" : "Add skill"}</Act><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
    </section>
  );
}

/** A skill's files besides SKILL.md: add them, change their paths, say which can be run, edit the ones that are text. */
function SkillFiles({ files, problems, instructions, onChange }: { files: SkillFile[]; problems: string[]; instructions: string; onChange: Dispatch<SetStateAction<SkillFile[]>> }) {
  const [open, setOpen] = useState<number>();
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const picker = useRef<HTMLInputElement>(null);
  const { files: count, size, over } = skillTotals(files, instructions);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    try {
      const picked = await Promise.all(Array.from(list, async (f) => ({ path: f.name, data: toBase64(new Uint8Array(await f.arrayBuffer())) })));
      // The note is worked out from the list as it is shown; what is kept is worked out from the latest one.
      const { replaced } = addSkillFiles(files, picked);
      onChange((now) => addSkillFiles(now, picked).files);
      setNote(replaced.length ? { text: `Replaced ${replaced.length > 3 ? `${replaced.slice(0, 3).join(", ")} and ${replaced.length - 3} more` : replaced.join(", ")}.` } : undefined);
    } catch (err) { setNote({ text: message(err), bad: true }); }
  };
  const create = () => { onChange((now) => [...now, { path: "", data: "", exec: false }]); setOpen(files.length); setNote(undefined); };
  const remove = (n: number) => {
    onChange((now) => removeSkillFile(now, n));
    setOpen((o) => (o === n ? undefined : o !== undefined && o > n ? o - 1 : o));
    setNote(undefined);
  };
  return (
    <div className="field" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); void add(e.dataTransfer.files); }}>
      <span>Files</span>
      <small>Everything else in the skill folder. A path can go into a subfolder, like scripts/check.sh.</small>
      <div className="row">
        <Button icon={Plus} onClick={() => picker.current?.click()}>Add files</Button>
        <Button icon={FilePlus2} onClick={create}>New file</Button>
        <input ref={picker} type="file" multiple hidden onChange={(e) => { void add(e.currentTarget.files); e.currentTarget.value = ""; }} />
      </div>
      {!!files.length && <ul className="rows skill-files">{files.map((f, n) => <SkillFileRow key={n} at={n} file={f} problem={problems[n] ?? ""} open={open === n} onOpen={() => setOpen(open === n ? undefined : n)} onChange={(patch) => onChange((now) => changeSkillFile(now, n, patch))} onRemove={() => remove(n)} />)}</ul>}
      {note && <small className={note.bad ? "warn" : "muted"}>{note.text}</small>}
      <small className="muted">{plural(count, "file")} with SKILL.md, {sizeText(size)} of 4 MB</small>
      {over.map((why) => <small key={why} className="warn">{why}</small>)}
    </div>
  );
}

/** One file: its path, its size, whether it can be run, and its text while it is open. */
function SkillFileRow({ at, file, problem, open, onOpen, onChange, onRemove }: { at: number; file: SkillFile; problem: string; open: boolean; onOpen(): void; onChange(patch: Partial<SkillFile>): void; onRemove(): void }) {
  // Only this file's bytes are looked at again when they change, not those of every file in the list.
  const text = useMemo(() => fileText(file.data), [file.data]);
  // Paths change as they are typed, so the controls are named for where they are, not for the path.
  const name = `file ${at + 1}`;
  return (
    <li>
      <input className="mono" value={file.path} placeholder="scripts/check.sh" autoFocus={!file.path} spellCheck={false} aria-label={`Path of ${name}`} aria-invalid={!!problem} onChange={(e) => onChange({ path: e.target.value })} />
      <small className="muted">{sizeText(sizeOf(file.data))}</small>
      <small className="muted">can be run</small>
      <Switch on={file.exec} onChange={(exec) => onChange({ exec })} label={`Can run ${name}`} />
      {text !== undefined && <IconButton icon={SquarePen} active={open} label={`${open ? "Close" : "Edit"} ${name}`} onClick={onOpen} />}
      <IconButton icon={Trash2} label={`Remove ${name}`} onClick={onRemove} />
      {problem && <small className="warn">{problem}</small>}
      {open && text !== undefined && <textarea className="mono" rows={12} spellCheck={false} autoFocus={!!file.path} value={text} aria-label={`Text of ${name}`} onChange={(e) => onChange({ data: textData(keepLineEnds(e.target.value, text)) })} />}
    </li>
  );
}

/** The project can opt in to individual skills, but not out of global ones. */
export function ProjectSkills({ projectId }: { projectId: string }) {
  const { skills } = useApp();
  const has = (s: SkillInfo) => s.projects === "all" || s.projects.includes(projectId);
  const names = skills.filter(has).map((s) => s.id);
  if (!skills.length) return <a href="#/settings/skills">Add a skill</a>;
  return (
    <Menu sticky align="end" items={skills.map((s): Item => ({
      label: s.id, note: s.projects === "all" ? "For every project" : undefined, checked: has(s), disabled: s.projects === "all",
      run: () => void attempt(() => rpc("skill.update", { id: s.id, projects: setSkillProject(s.projects, projectId, !has(s)) })),
    }))} trigger={(p) => <button type="button" className="pick" aria-label={`Skills: ${names.join(", ") || "None"}`} {...p}><BookOpen /><span>{names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] ?? "None"}</span><ChevronDown className="chev" /></button>} />
  );
}
