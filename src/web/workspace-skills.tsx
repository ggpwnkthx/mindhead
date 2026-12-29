import { BookOpen } from "lucide-react";
import { FIXED_SKILLS, reservedSkill, type SkillPick } from "../shared/skills.ts";
import type { Workspace } from "../shared/types.ts";
import { skillsIn } from "./skills-data.ts";
import { attempt, rpc, toast, useApp } from "./store.ts";
import { Act, Hint, List, ListRow, Menu, Pick, Section } from "./ui.tsx";

export const skillPickId = (pick: SkillPick) => typeof pick === "string" ? pick : pick.id;
export const sameSkillPick = (a: SkillPick, b: SkillPick) => typeof a === "string" || typeof b === "string" ? a === b : a.id === b.id && a.commit === b.commit;

/** `also`: what an agent has already, some of which may be neither in the library nor in a repository any more. */
export function SkillPicker({ label, picked, also = [], onPick }: { label: string; picked?: SkillPick[]; also?: { pick: SkillPick; note: string }[]; onPick(pick: SkillPick): void }) {
  const app = useApp();
  const checked = (pick: SkillPick) => picked?.some((s) => sameSkillPick(s, pick));
  const library = app.skills.filter((s) => !reservedSkill(s.id));
  const repository = app.skillRepos.flatMap((r) => r.skills);
  return <Menu sticky={!!picked} search="Find a skill" empty="No skills. Add one in Settings > Skills"
    trigger={(p) => <Pick icon={BookOpen} {...p}>{label}{!!picked?.length && ` (${picked.length})`}</Pick>}
    items={[
      ...library.map((s) => ({ label: s.id, note: s.description, checked: checked(s.id), run: () => onPick(s.id) })),
      ...also.flatMap(({ pick, note }) => {
        const id = skillPickId(pick);
        if (typeof pick === "string") return library.some((s) => s.id === id) ? [] : [{ label: id, note, checked: checked(pick), run: () => onPick(pick) }];
        const current = repository.find((s) => s.id === id);
        if (current?.commit === pick.commit) return [];
        return [{ label: `${id} at ${pick.commit.slice(0, 10)}`, note: current ? `The agent's saved copy. The repository has a newer copy at ${current.commit.slice(0, 10)}.` : `The agent's saved copy. ${note}`, checked: checked(pick), run: () => onPick(pick) }];
      }),
      ...repository.map((s) => ({ label: s.id, note: s.why ?? `${s.description} · ${s.commit.slice(0, 10)}${s.exec.length ? " · has files that can run" : ""}`, disabled: !!s.why && !checked(s), checked: checked(s), run: () => onPick({ id: s.id, commit: s.commit }) })),
    ]} />;
}

export function WorkspaceSkills({ w }: { w: Workspace }) {
  const app = useApp();
  const skills = skillsIn(app, w);
  const supported = app.harnesses.find((h) => h.id === w.harness)?.takesSkills;
  if (!supported && !skills.length) return null;

  const give = async (skill: SkillPick) => {
    const result = await attempt(() => rpc("skill.give", { id: w.id, skill }));
    if (!result.ok) return;
    const { why, when } = result.value;
    toast(why ? `Saved ${skillPickId(skill)}. ${why}` : `Gave ${skillPickId(skill)}. ${when}`, { bad: !!why });
  };
  const take = async (skill: string) => {
    const result = await attempt(() => rpc("skill.take", { id: w.id, skill }));
    if (!result.ok) return;
    const { why } = result.value;
    toast(why ? `Saved the change. ${why}` : `Took ${skill} back`, { bad: !!why });
  };
  return <Section title="Skills" side={supported && !w.skillsFixed && <SkillPicker label="Give a skill" onPick={(s) => void give(s)} />}>
    {w.skillsFixed && <Hint small>{FIXED_SKILLS}</Hint>}
    {!skills.length && !w.skillsFixed && <Hint small>No skills given or shared with this agent.</Hint>}
    <List>{skills.map((s) => <ListRow key={s.id} icon={BookOpen} title={s.id} note={<>
      {s.given ? <>Given to this agent{s.given.source && ` · ${s.given.source.repository} at ${s.given.source.commit.slice(0, 10)}`}</> : s.own ? "Given by the orchestrator, for this task" : "Shared with the project"}
      {s.public && ` · ${s.public.repository} at ${s.public.commit.slice(0, 10)}`}
      {s.why && <span className="warn">. It hasn't got it: {s.why}</span>}
    </>} side={s.own && !s.public && !w.skillsFixed && <Act run={() => take(s.id)}>Take back</Act>} />)}</List>
  </Section>;
}
