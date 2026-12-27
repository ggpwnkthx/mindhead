/** What became of something said to an agent: the same answer in both command lines. */

import type { SentHow } from "./types.ts";

const ANSWERS: Record<SentHow, string> = { sent: "Sent.", later: "It is still starting; it gets this after its task.", started: "It wasn't running; started it with this.", unsure: "Its workspace hasn't answered yet, so this waits in the queue. It goes in once, not twice.", maybe: "Its workspace didn't answer and can't write down what was typed, so this may not have arrived. Look in its terminal before you send it again. It stays in the queue until then." };

/** An older controller doesn't say how. */
export const sentLine = (how: SentHow | undefined): string => ANSWERS[how ?? "sent"];
