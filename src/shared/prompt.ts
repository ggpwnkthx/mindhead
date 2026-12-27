/**
 * An agent whose harness waits at a prompt of its own, in its terminal: a list
 * to choose from, or a question whether a command may run. What is typed there
 * can be the answer, and Enter alone takes what the list suggests, which is
 * often "yes". So nothing is typed there unless somebody says so.
 */

import { withoutControls } from "./plain.ts";
import type { Workspace } from "./types.ts";

type Agent = Workspace["agent"];

/** As far as Mindhead knows; see docs/SECURITY.md. What it asked through Mindhead is no prompt: that has answers of its own. Nor is a turn that failed: its box is there to write in. */
export const atPrompt = (agent: Pick<Agent, "state" | "asks" | "failed">): boolean => agent.state === "waiting" && !agent.asks && !agent.failed;

/** What it says there, in one line. It comes out of the workspace. */
export const promptLine = ({ message }: Pick<Agent, "message">): string | undefined => withoutControls(message ?? "").trim().split("\n")[0]!.slice(0, 120) || undefined;

/** Why something wasn't typed. The window asks then, and the command lines have --force. */
export class AtPrompt extends Error {
  constructor(readonly line?: string) {
    super(`it waits at a prompt in its terminal${line ? ` ("${line}")` : ""}, and Enter could answer that. Nothing was typed. Answer it there first`);
  }
}

/** A prompt came up between a text and its Enter, so that wasn't pressed. The text isn't sent, but it is no longer true that nothing was typed. */
export class HalfTyped extends Error {
  constructor(line?: string) {
    super(`a prompt came up in its terminal${line ? ` ("${line}")` : ""} while this was typed, so Enter wasn't pressed. The text may stand there. Answer the prompt first, then send it again`);
  }
}

/** Was it refused because of a prompt? Then it still has to be sent. */
export const unsent = (err: unknown): boolean => err instanceof AtPrompt || err instanceof HalfTyped;

/** What the server answers when something went wrong, and back into what was thrown there. */
export interface Failure { error: string; atPrompt?: { line?: string } }
export const failure = (err: unknown): Failure => ({ error: err instanceof Error ? err.message : String(err), ...(err instanceof AtPrompt ? { atPrompt: { line: err.line } } : {}) });
export const thrown = ({ error, atPrompt }: Failure): Error => (atPrompt ? new AtPrompt(atPrompt.line) : new Error(error));
