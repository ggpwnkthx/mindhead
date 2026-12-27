/** Canned terminal screens, in the colours and shapes an agent's program draws. */

import type { TerminalInfo, Workspace } from "../shared/types.ts";
import { firstLines } from "./text.ts";
import { WORK } from "./code.ts";

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`;
const cyan = (s: string) => `\x1b[36m${s}\x1b[0m`;

export interface Session {
  /** What is on the screen when somebody attaches. */
  screen: string;
  /** What comes after, a line every so often. */
  tail: string[];
}

const join = (lines: string[]) => lines.map((l) => `${l}\r\n`).join("");

function agent(w: Workspace): Session {
  const files = WORK[w.id]?.changes.map((c) => c.path) ?? [];
  const lines = [
    `${cyan("●")} ${bold(w.harness)} ${dim(`in /workspace on ${w.branch}`)}`,
    "",
    `${bold(">")} ${firstLines(w.prompt ?? "", 90)}`,
    "",
    `${green("●")} I'll look at what is there first.`,
    `  ${dim("Read")} README.md`,
    ...files.flatMap((f) => [`  ${dim("Edit")} ${f}`]),
    "",
    `${green("●")} Running the tests.`,
    `  ${dim("Bash")} bun test`,
    `  ${green("✓")} 12 pass  ${dim("0 fail")}`,
    "",
  ];
  if (w.agent.signedOut) return { screen: join([`${yellow("!")} You are not signed in. ${w.harness === "gemini" ? "Run /auth to sign in." : "Sign in to go on."}`]), tail: [] };
  if (w.agent.state === "waiting") return { screen: join([...lines, `${yellow("?")} ${bold(w.agent.message ?? "")}`, dim("  Waiting for an answer…")]), tail: [] };
  if (w.agent.state === "working") return { screen: join(lines), tail: [`${green("●")} One thing is left: the empty case.`, `  ${dim("Edit")} ${files[0] ?? "README.md"}`, `${yellow("✻")} ${dim("Working… (esc to interrupt)")}`] };
  return { screen: join([...lines, ...(w.agent.message ? [`${green("●")} ${w.agent.message}`, ""] : []), `${bold(">")} `]), tail: [] };
}

/** What a terminal shows once all of it is there, as plain text: each line with the row it starts on. */
export function linesOf(w: Workspace, t: TerminalInfo): { at: number; text: string }[] {
  const { screen, tail } = sessionFor(w, t);
  let at = 0;
  return [...screen.split("\r\n").slice(0, -1), ...tail].map((line) => {
    const text = line.replace(/\x1b\[[0-9;]*m/g, "");
    const row = { at, text };
    at += Math.max(1, Math.ceil(text.length / t.cols));
    return row;
  });
}

export function sessionFor(w: Workspace, t: TerminalInfo): Session {
  if (t.kind === "agent") return agent(w);
  const shell = `${green("agent@mindhead")}:${cyan("/workspace")}$ `;
  return { screen: join([`${shell}git status --short`, ...(WORK[w.id]?.changes.map((c) => ` ${red("M")} ${c.path}`) ?? [])]) + shell, tail: [] };
}
