/**
 * The line in which a harness says what it is at while it works, read from its
 * screen as a person sees it. Each draws it its own way, and the patterns are
 * from what they really draw (see tests/unit/status-line.test.ts for the
 * versions). The conversation is on the same screen and can have such a line in
 * it, so where the line has a fixed place, only that place counts. A harness
 * that isn't in here has none that says anything: OpenCode only moves a bar, and
 * the label of Crush is scrambled letters most of the time.
 */

import { withoutControls } from "../shared/plain.ts";
import { cut } from "../shared/quote.ts";

export const MAX_STATUS = 200;

/** The dots of a spinner. */
const DOTS = "[\\u2800-\\u28ff]";

type Read = (lines: string[]) => string | undefined;

/** The first line above `box` that isn't empty or indented: what hangs below the status line, like a tip or the list of todos, is indented. */
function above(lines: string[], box: number, passes?: RegExp): string {
  for (let i = box - 1; i >= 0; i--) if (/^\S/.test(lines[i]!) && !passes?.test(lines[i]!)) return lines[i]!;
  return "";
}

/** The lowest line that looks like it, put into words. */
const lowest = (pattern: RegExp, words: (found: RegExpExecArray) => string): Read => (lines) => {
  for (let i = lines.length - 1; i >= 0; i--) {
    const found = pattern.exec(lines[i]!);
    if (found) return words(found);
  }
  return undefined;
};

/** By the name of the program. */
const READ: Record<string, Read> = {
  // "✽ Grooving… (1m 8s · ↓ 488 tokens)" above the box to write in, with the todo it is at in place of the word if there is one.
  // After a turn that is "✻ Cooked for 5s · done 8:48 PM", without the dots. What the agent says begins with a "●" there, and the rest of it is indented.
  claude(lines) {
    const box = lines.findLastIndex((l, i) => /^[❯>]/.test(l) && !!lines[i - 1]?.startsWith("───"));
    const found = /^[·✢✳✶✻✽*] (\S.*?…)(?: \((.*)\))?$/.exec(above(lines, box - 1));
    if (!found) return undefined;
    // Older versions have the key in there, too.
    const facts = (found[2] ?? "").split(" · ").filter((f) => f && f !== "esc to interrupt").join(" · ");
    return `${found[1]}${facts && ` (${facts})`}`;
  },
  // "• Working (1m 02s • esc to interrupt)" above the box to write in, or what the model says it thinks about. None while an answer is being written.
  codex(lines) {
    const box = lines.findLastIndex((l) => l.startsWith("› "));
    // What a person wrote in the meantime is listed in between.
    const found = /^[•◦] (\S.*?) \((?:(\S+(?: \S+)*?) • )?esc to interrupt\)/.exec(above(lines, box, /^• (?:Queued |Messages to be submitted)/));
    return found ? `${found[1]}${found[2] ? ` (${found[2]})` : ""}` : undefined;
  },
  // " ⠼ Thinking... (esc to cancel, 1m 2s)", with what the model thinks about in place of the word if it says so.
  gemini: lowest(new RegExp(`^ ?${DOTS} (\\S.*?) \\(esc to cancel, ([^()]+)\\)`), ([, what, time]) => `${what} (${time})`),
  // "  ⠏ (1m 1s · ↓ 47 tokens · esc to cancel)", with a tip for the person before it after a while. It has no word of its own, so it gets one.
  qwen: lowest(new RegExp(`^ {0,2}${DOTS} ?(.*?) ?\\((\\d[^()]*?) · esc to cancel\\)$`), ([, what, facts]) => `${!what || what.startsWith("Tip:") ? "Working" : what} (${facts})`),
  // "── ⠇ Working ─────". An extension can put something else there.
  pi: lowest(new RegExp(`^── ${DOTS} (\\S.*?) ─+$`), ([, what]) => what!),
  // " ◎ Working · 137 B ctrl+c interrupt        <model>", the last line there is. The bytes are those of the answer and tell nobody anything.
  copilot(lines) {
    const found = /^ ?[○◎◉●] (\S.*?)(?: · [\d.]+ [KMG]?i?B)? ctrl\+c interrupt(?:\s|$)/.exec(lines.at(-1) ?? "");
    return found?.[1];
  },
};

export const hasStatusLine = (harness: string): boolean => Object.hasOwn(READ, harness);

/** What the harness says it is at, on one line of plain text. Nothing if it says nothing, or if nobody knows how to read it. */
export function statusLine(harness: string, screen: string): string | undefined {
  if (!hasStatusLine(harness)) return undefined;
  const lines = screen.split("\n").map((l) => l.trimEnd());
  while (lines.length && !lines.at(-1)) lines.pop();
  const said = READ[harness]!(lines);
  return (said && cut(withoutControls(said).replace(/\s+/g, " ").trim(), MAX_STATUS)) || undefined;
}
