/** Words for what a model said about a public skill. "Nothing found" is all it can say for one: no words in here call a skill safe. */

import type { FindingKind, SkillAssessment, SkillRuns } from "./types.ts";

export const FINDING_WORDS: Record<FindingKind, string> = {
  sends: "Sends something away",
  downloads: "Downloads and runs something",
  hides: "Keeps something from the person",
  overrides: "Tells the agent, or whoever checks it, to ignore rules",
  hidden: "Hidden or encoded text",
  loads: "Runs commands when it is loaded",
  mismatch: "Does something else than it says",
  other: "Something else",
};

/** What came of it, in a few words. */
export function verdictWords(a: Pick<SkillAssessment, "verdict" | "findings">): string {
  if (a.verdict === "found") return a.findings.length === 1 ? "one thing found" : `${a.findings.length} things found`;
  return a.verdict === "nothing" ? "nothing found, which doesn't mean that it is safe" : "failed or unclear";
}

/** Who looked, when. `name` is the harness's. */
export const assessedBy = (a: Pick<SkillAssessment, "harness" | "model">, name: string): string => (a.harness ? `${name}${a.model ? ` with ${a.model}` : ""}` : "no model");

/** What Mindhead's own search found, in a few words each, for where there is no room for all of it. */
export function runsWords(r: SkillRuns): string[] {
  const n = (count: number, one: string, more = `${one}s`) => (count ? [`${count} ${count === 1 ? one : more}`] : []);
  return [
    ...n(r.commands.length, "command that runs when it is loaded", "commands that run when it is loaded"), ...n(r.scripts.length, "file that can run", "files that can run"),
    ...(r.tools ? ["allowed-tools"] : []), ...(r.hooks ? ["hooks"] : []), ...(r.plugin ? ["a plugin of Claude Code"] : []),
    ...n(r.hidden.length, "file with characters that can't be seen", "files with characters that can't be seen"), ...n(r.addresses.length, "address", "addresses"),
  ];
}
