/** What became of something said to an agent: the same answer in both command lines. */

import type { SentHow } from "./types.ts";

const ANSWERS: Record<SentHow, string> = { sent: "Sent.", later: "It is still starting; it gets this after its task.", started: "It wasn't running; started it with this.", unsure: "Its workspace hasn't answered yet, so this waits in the queue. It goes in once, not twice." };

/** An older controller doesn't say how. */
export const sentLine = (how: SentHow | undefined): string => ANSWERS[how ?? "sent"];
