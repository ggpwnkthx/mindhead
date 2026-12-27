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

/** Why something wasn't typed. The window asks then, and the command lines have --force. `terminal` is the agent's terminal that was at the prompt: a yes is for that one, and no other. */
export class AtPrompt extends Error {
  constructor(readonly line?: string, readonly terminal?: string) {
    super(`it waits at a prompt in its terminal${line ? ` ("${line}")` : ""}, and Enter could answer that. Nothing was typed. Answer it there first`);
  }
}

/**
 * A prompt came up between a text and its Enter, so that wasn't pressed. The
 * text isn't sent, but it is no longer true that nothing was typed. `stuck`: that
 * was before, and now nobody can tell whether it still stands there, so it
 * wasn't typed again. Nothing is kept of it but what the sender has.
 */
export class HalfTyped extends Error {
  constructor(line?: string, readonly stuck = false) {
    super(stuck
      ? "this was typed there before without its Enter, and Mindhead can't tell whether it still stands in the box. Nothing was typed now. Look in its terminal: press Enter there if it does, and don't send it again. If it is gone, send it again with force, which types it whatever is there"
      : `a prompt came up in its terminal${line ? ` ("${line}")` : ""} while this was typed, so Enter wasn't pressed. The text may stand in its box, and is kept nowhere else. Answer the prompt first, then send it again`);
  }
}

/** Was it refused because of a prompt? Then it still has to be sent. */
export const unsent = (err: unknown): boolean => err instanceof AtPrompt || err instanceof HalfTyped;

/** What the server answers when something went wrong, and back into what was thrown there. */
export interface Failure { error: string; atPrompt?: { line?: string; terminal?: string } }
export const failure = (err: unknown): Failure => ({ error: err instanceof Error ? err.message : String(err), ...(err instanceof AtPrompt ? { atPrompt: { line: err.line, terminal: err.terminal } } : {}) });
export const thrown = ({ error, atPrompt }: Failure): Error => (atPrompt ? new AtPrompt(atPrompt.line, atPrompt.terminal) : new Error(error));

/** A yes to typing at a prompt: for the agent's terminal with this id, or, as `true`, for the one that runs when the controller hears of it. */
export type Force = boolean | string | undefined;
