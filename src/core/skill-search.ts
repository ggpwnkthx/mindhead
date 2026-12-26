import { block, cut, dataFrom, quoted } from "../shared/quote.ts";
import { parseQuery } from "../shared/search.ts";
import { checkSkillName, reservedSkill, type SkillHit } from "../shared/skills.ts";
import { crewOf, type RepoSkill } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { isPublic } from "./public-skills.ts";
import { isScript } from "./skill-runs.ts";
import { plain } from "./untrusted.ts";

/** With assessment on, an orchestrator reads a public skill's text only after it was assessed: it is the one agent that starts others. */
function mayReadPublic(app: Controller, projectId: string, rev: string): boolean {
  return app.assessments.mayRead(projectId, rev);
}

function publicState(app: Controller, projectId: string, skill: RepoSkill): SkillHit["state"] {
  const waits = app.publicSkills.waitsFor(projectId, skill);
  if (waits.for === "refused") return "refused";
  if (!mayReadPublic(app, projectId, skill.rev)) return "needs assessment";
  return waits.for === "approval" ? "needs approval" : "ready";
}

/** Match as many words as possible, then prefer hits in the name and the person's library. */
export function findSkills(app: Controller, projectId: string, query: string): SkillHit[] {
  const { all } = parseQuery(query);
  if (!all.length) throw new Error("give some words to look for");
  const hits: { hit: SkillHit; matches: number; inName: number }[] = [];
  function add(name: string, description: string, hit: () => SkillHit) {
    let matches = 0, inName = 0;
    for (const word of all) {
      if (word.test(name)) inName++;
      else if (!word.test(description)) continue;
      matches++;
    }
    if (matches) hits.push({ hit: hit(), matches, inName });
  }

  for (const s of app.store.skills.all()) {
    if (reservedSkill(s.id)) continue;
    add(s.id, s.description, () => ({
      name: s.id, source: "library", description: cut(plain(s.description, s.description.length).replace(/\s+/g, " "), 300),
      runs: !!s.exec.length || Object.keys(s.files).some(isScript), state: "ready",
    }));
  }
  if (crewOf(app.project(projectId)).publicSkills !== "off") {
    for (const s of app.skillRepos.list(projectId)) {
      if (s.why) continue;
      add(s.name, s.description, () => ({
        name: s.id, source: s.repository, description: quoted(s.description),
        runs: !!s.exec.length || s.files.some((f) => isScript(f.path)), state: publicState(app, projectId, s),
      }));
    }
  }
  return hits.sort((a, b) => b.matches - a.matches || b.inName - a.inName ||
    Number(isPublic(a.hit.name)) - Number(isPublic(b.hit.name)) || a.hit.name.localeCompare(b.hit.name)).map(({ hit }) => hit);
}

export async function showSkill(app: Controller, projectId: string, name: string): Promise<string> {
  const picked = isPublic(name) ? (await app.publicSkills.pick(projectId, [name]))[0] : undefined;
  if (picked) {
    // Reading the local git objects took time. The project may have changed meanwhile.
    const { rev } = picked.skill;
    if (crewOf(app.project(projectId)).publicSkills === "off" || !app.skillRepos.list(projectId).some((s) => s.id === name && s.rev === rev && !s.why)) throw new Error("this project can't use that skill");
    if (!mayReadPublic(app, projectId, rev)) throw new Error(`${name} has to be assessed before you can read it: mindhead skill assess ${name}`);
  }
  const files = picked ? picked.content.files : app.skills.get(checkSkillName(name)).content;
  const body = Buffer.from(files["SKILL.md"]!, "base64").toString();
  const text = `${body.trimEnd()}\n\nFiles:\n${Object.keys(files).sort().join("\n")}`;
  return isPublic(name) ? `${dataFrom("the public skill's author")}\n${block(text, text.length)}` : plain(text, text.length);
}
