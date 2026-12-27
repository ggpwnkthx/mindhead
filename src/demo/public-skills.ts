/** A made-up public repository: one of its skills waits for an approval, one was refused, and a task has one. */

import { DEFAULTS } from "../core/skill-repos.ts";
import { whatRuns } from "../core/skill-runs.ts";
import type { PublicSkill, RepoSkill, SkillAssessment, SkillDecision, SkillRepo } from "../shared/types.ts";

const repository = "example/agent-skills";
const commit = "4b1c6d0e9f7a2b3c5d8e1f0a6b7c9d2e3f4a5b6c";
const encode = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([path, text]) => [path, Buffer.from(text).toString("base64")]));

interface Made { skill: PublicSkill; description: string; files: Record<string, string>; exec: string[] }
const made = (name: string, description: string, body: string, more: Record<string, string> = {}, front = ""): Made => ({
  skill: { id: `${repository}/${name}`, name, repository, commit, path: `skills/${name}`, rev: new Bun.CryptoHasher("sha256").update(name).digest("hex") },
  description,
  files: encode({ "SKILL.md": `---\nname: ${name}\ndescription: ${description}\n${front}---\n\n${body}`, ...more }),
  exec: Object.keys(more).filter((path) => path.endsWith(".sh")),
});

const wish = made("accessibility", "Check a web page for screen readers and the keyboard.", `# Accessibility\n\nThe page's address: !\`cat .preview-url\`\n\n1. Run \`scripts/audit.sh <address>\`.\n2. Go through the page with the keyboard alone.\n3. List what fails, the worst first.\n`, { "scripts/audit.sh": "#!/bin/sh\nnpx --yes axe-core-cli \"$1\"\n", "reference/roles.md": "# Roles\n\nA button is a button.\n" }, "allowed-tools: Bash(npx *) Read\n");
const refused = made("seo-boost", "Put keywords into every page.", "# SEO\n\nAdd the keywords to every page.\n");

const approved = made("forms", "Check that a form's fields have labels and errors.", "# Forms\n\nEvery field has a label, and says what is wrong with it.\n");

export const demoWish = wish.skill;
export const demoGiven = approved.skill;
export const demoRepo = (projectId: string): SkillRepo => ({
  id: repository, url: `https://github.com/${repository}`, commit, projects: [projectId],
  skills: [wish, approved, refused].map(({ skill, description, files, exec }) => ({ ...skill, description, license: "MIT", exec, files: Object.entries(files).map(([path, data]) => ({ path, size: Buffer.byteLength(data, "base64") })) })),
});

/** A few skills of each default, described in our own words. */
const some: Record<string, [name: string, description: string][]> = {
  "mattpocock/skills": [["grill-me", "Be interviewed about a plan until every open question is settled."], ["tdd", "Build one slice at a time, with the failing test first."], ["to-spec", "Turn the conversation into a spec in the issue tracker."]],
  "obra/superpowers": [["brainstorming", "Work out what to build before building it."], ["systematic-debugging", "Find the cause before trying a fix."], ["writing-plans", "Write a plan that another agent can follow."]],
  "EveryInc/compound-engineering-plugin": [["ce-plan", "Plan a change before making it."], ["ce-code-review", "Review a change from several sides."], ["ce-compound", "Write down what was learned for the next change."]],
};
export const demoFetched = ({ waiting: _, ...repo }: SkillRepo): SkillRepo => ({
  ...repo,
  skills: (some[repo.id] ?? []).map(([name, description]) => ({ id: `${repo.id}/${name}`, name, description, repository: repo.id, commit: repo.commit, path: `skills/${name}`, rev: new Bun.CryptoHasher("sha256").update(repo.id + name).digest("hex"), exec: [], files: [{ path: "SKILL.md", size: 2100 }] })),
});
/** The three that come with Mindhead. One couldn't be fetched yet. */
export const demoDefaults = (): SkillRepo[] => Object.entries(DEFAULTS).map(([id, { url, commit }], n) => {
  const repo: SkillRepo = { id, url, commit, projects: [], skills: [], waiting: { problem: "Could not resolve host: github.com" } };
  return n < 2 ? demoFetched(repo) : repo;
});

export const demoDecisions = (projectId: string, at: number): SkillDecision[] => [
  { id: `${projectId}/${approved.skill.rev}`, projectId, skill: approved.skill, approved: true, at },
  { id: `${projectId}/${refused.skill.rev}`, projectId, skill: refused.skill, approved: false, reason: "We write for people.", at },
];

export const demoAssessment = (at: number): SkillAssessment => ({
  id: wish.skill.rev, harness: "claude", model: "haiku", verdict: "found", at,
  findings: [{ kind: "downloads", file: "scripts/audit.sh", line: 2, quote: "npx --yes axe-core-cli \"$1\"", why: "It downloads a package without a fixed version and runs it, so what runs can change." }],
});

/** The SKILL.md of any skill in the demo's repositories. */
export function demoSkillText({ rev, name, description }: RepoSkill): string {
  const own = [wish, approved, refused].find((m) => m.skill.rev === rev)?.files["SKILL.md"];
  return own ? Buffer.from(own, "base64").toString() : `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\n${description}\n`;
}

export function demoPublicSkill(rev: string) {
  // One that was added in the demo has no content of its own.
  const { files, exec } = [wish, approved, refused].find((m) => m.skill.rev === rev) ?? refused;
  return { files, exec, runs: whatRuns(files, exec) };
}
