import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { copyNotice, skillChanges } from "../shared/skills.ts";
import type { RepoSkill, SkillInfo, SkillRepo } from "../shared/types.ts";
import { ProjectsPick, Rare } from "./agent-settings.tsx";
import { sizeText } from "./skills-data.ts";
import { attempt, plural, rpc, useApp } from "./store.ts";
import { Act, Button, Confirm, IconButton, Row, Switch } from "./ui.tsx";

const suggestions = ["anthropics/skills", "openai/skills", "vercel-labs/agent-skills"];

export function SkillRepositories() {
  const { skillRepos } = useApp();
  const [input, setInput] = useState("");
  const add = (id: string) => attempt(() => rpc("skill.repo.add", { id }), (r) => `Added ${r.id} with ${plural(r.skills.length, "skill")}`);
  return (
    <>
      <section className="card skill-card">
        <h2>Public skill repositories</h2>
        <p>Add a repository to browse its skills. It stays at one commit until you update it. Check each skill's license before copying it.</p>
        <div className="row">
          <input className="grow" aria-label="Public skill repository" placeholder="owner/repo or https://…" value={input} onChange={(e) => setInput(e.target.value)} />
          <Act disabled={!input.trim()} run={async () => { if ((await add(input.trim())).ok) setInput(""); }}>Add repository</Act>
        </div>
        <div className="row repo-offers">{suggestions.filter((id) => !skillRepos.some((r) => r.id === id)).map((id) => <Act key={id} icon={Plus} kind="ghost" run={() => add(id)}>{id}</Act>)}</div>
      </section>
      {skillRepos.map((repo) => <Repository key={repo.id} repo={repo} />)}
    </>
  );
}

function Repository({ repo: r }: { repo: SkillRepo }) {
  const { projects } = useApp();
  const [removing, setRemoving] = useState(false);
  const [changes, setChanges] = useState("");
  const [saving, setSaving] = useState(false);
  const share = async (id: string, on: boolean) => {
    setSaving(true);
    await attempt(() => rpc("skill.repo.share", { id: r.id, projects: on ? [...r.projects, id] : r.projects.filter((p) => p !== id) }));
    setSaving(false);
  };
  return (
    <section className="card skill-card">
      <header><h2 className="grow">{r.id}</h2>
        <Act run={() => attempt(async () => setChanges(skillChanges(await rpc("skill.repo.update", { id: r.id }))))}>Update</Act>
        <IconButton icon={Trash2} label={`Remove ${r.id}`} onClick={() => setRemoving(true)} />
      </header>
      <small>{r.url} at <code>{r.commit}</code></small>
      {changes && <p className="repo-changes" role="status">{changes}</p>}
      <Rare title="Projects" note={projects.filter((p) => r.projects.includes(p.id)).map((p) => p.name).join(", ") || "No project"}>
        <p>These projects' orchestrators may give its skills to their tasks. Each project's settings say whether you are asked first. Taking a project away stops new use; agents that have a skill keep it.</p>
        {projects.map((p) => <Row key={p.id} label={p.name}><Switch label={`Allow ${p.name} to use ${r.id}`} disabled={saving} on={r.projects.includes(p.id)} onChange={(on) => share(p.id, on)} /></Row>)}
      </Rare>
      <Rare title={plural(r.skills.length, "skill")}>
        {r.skills.map((s) => <PublicSkill key={s.id + r.commit} skill={s} />)}
      </Rare>
      {removing && <Confirm title={`Remove ${r.id}?`} action="Remove" danger onClose={() => setRemoving(false)} run={async () => (await attempt(() => rpc("skill.repo.delete", { id: r.id }))).ok}><p>Copies in your library stay as they are, and agents keep what they have. Tasks that wait for one of its skills can't start with it.</p></Confirm>}
    </section>
  );
}

function PublicSkill({ skill: s }: { skill: RepoSkill }) {
  const { skills } = useApp();
  const [text, setText] = useState<string>();
  const [copying, setCopying] = useState(false);
  const existing = skills.find((k) => k.id === s.name);
  const [projects, setProjects] = useState<SkillInfo["projects"]>(existing?.projects ?? "all");
  const pin = { id: s.id, commit: s.commit };
  const show = (open: boolean) => {
    if (open && text === undefined) void attempt(async () => {
      setText(await rpc("skill.repo.get", pin));
    });
  };
  return (
    <Rare title={s.id} note={s.why ?? s.description} onToggle={show}>
      <p>{s.path} · {s.license ?? "No license given"}</p>
      {s.why && <small className="warn">{s.why}</small>}
      {text && <textarea aria-label={`${s.id} SKILL.md`} readOnly className="mono" rows={12} value={text} />}
      <ul className="rows">{s.files.map((f) => <li className="row" key={f.path}><code className="grow">{f.path}</code>{s.exec.includes(f.path) && <small>can be run</small>}<small>{sizeText(f.size)}</small></li>)}</ul>
      {!s.why && <Button onClick={() => setCopying(true)}>Copy to library</Button>}
      {copying && <Confirm title={existing ? `Replace ${s.name} in your library?` : `Copy ${s.name} to your library?`} action={existing ? "Replace" : "Copy"} onClose={() => setCopying(false)} run={async () => (await attempt(() => rpc("skill.repo.copy", { ...pin, projects }), "Copied to your library")).ok}>
        <p>{copyNotice}</p>
        <Row label="For"><ProjectsPick label="Projects for the copy" value={projects} onChange={setProjects} /></Row>
      </Confirm>}
    </Rare>
  );
}
