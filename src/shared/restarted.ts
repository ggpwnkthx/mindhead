/** What becomes of a restart that an orchestrator asks for, and the words for it. */

export interface Restarted {
  /** later: after this turn. held: once its public skills are ready. stopped: when its workspace is started. underway: it takes longer than the command waits. */
  how: "now" | "later" | "held" | "stopped" | "underway";
  /** What its agent has with it. */
  runs: { harness: string; model?: string; skills?: string[] };
  /** Another harness: it hears a handover, and not the conversation. */
  handover: boolean;
  /** It was cut short, and told to go on. */
  goesOn?: boolean;
  /** What its public skills wait for, as ends of a sentence. */
  waits?: string[];
}

/** "codex with gpt-6.3-astra and the skill forms" */
export const runsLine = ({ harness, model, skills = [] }: Restarted["runs"]): string =>
  `${harness} with ${model ?? "its default model"}${skills.length ? ` and the skill${skills.length === 1 ? "" : "s"} ${skills.join(", ")}` : ""}`;

/** What `mindhead restart` answers. */
export function restartLine({ name, how, runs, handover, goesOn, waits = [], note }: Restarted & { name: string; note?: string }): string {
  const on = runsLine(runs);
  const back = `To take it back: mindhead restart ${name} --cancel`;
  const carries = handover ? `The conversation doesn't carry over to another harness: it ${how === "now" ? "started" : "starts"} with a handover, on the same branch and files.` : undefined;
  const lines = {
    now: [`Restarted ${name} on ${on}.`, carries ?? `Its work and conversation are kept. ${goesOn ? "It was told to go on." : `Tell it what to do next with "mindhead send ${name}".`}`],
    later: [`${name} restarts after this turn, on ${on}.`, carries, back],
    held: [`The restart of ${name} waits for ${waits.join(" and ")}. Until then it goes on with what it has; then it restarts on ${on}, and you're told.`, carries, back],
    stopped: [`${name} isn't running. It restarts on ${on} once its workspace is started, and you're told how that went.`, carries],
    underway: [`${name} is being restarted on ${on}. That takes a while, and you're told how it went.`, carries],
  }[how];
  return [...lines, note].filter(Boolean).join("\n");
}
