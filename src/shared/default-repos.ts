/** The public skill repositories every installation is given once, and how to choose between them. Their pins are in core/skill-repos.ts. */

import type { SkillRepo } from "./types.ts";

export const DEFAULT_REPOS = [
  { id: "mattpocock/skills", name: "Matt Pocock" },
  { id: "obra/superpowers", name: "Superpowers" },
  { id: "EveryInc/compound-engineering-plugin", name: "Compound Engineering" },
] as const;

export type DefaultRepoId = (typeof DEFAULT_REPOS)[number]["id"];

export const GUIDE_HEAD = ["If your harness priority is…", "Choose"] as const;
export const GUIDE = [
  ["Maximum portability", "Matt Pocock"],
  ["Autonomous development", "Superpowers"],
  ["Consistent engineering discipline", "Superpowers"],
  ["Long-term project maintainability", "Compound Engineering"],
  ["Building your own harness", "Matt Pocock"],
  ["Multiple clients and repositories", "Matt Pocock + Compound Engineering"],
  ["One framework with minimal customization", "Superpowers"],
] as const;

/** Its name, if it is one of those three. The id alone doesn't say so: it leaves out the host. */
export function repoName(r: Pick<SkillRepo, "id" | "url">): string | undefined {
  return r.url.replace(/\.git$/, "") === `https://github.com/${r.id}` ? DEFAULT_REPOS.find((d) => d.id === r.id)?.name : undefined;
}

/** How the error of a failed first fetch starts when its entry says so, too. */
export const fetchFailed = (id: string): string => `${id} couldn't be fetched yet: `;

/** What to say of one that has no skills yet because it wasn't fetched. */
export function notFetched(r: Pick<SkillRepo, "waiting">): string | undefined {
  if (!r.waiting) return undefined;
  return r.waiting.problem ? "It couldn't be fetched yet. Mindhead tries again the next time it starts." : "Not fetched yet. Mindhead does that in the background.";
}
