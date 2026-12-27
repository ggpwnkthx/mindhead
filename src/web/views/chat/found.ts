/** What an address or a search leads to in a conversation: which event that is, and where its words are on the page. */

import type { ActivityEvent } from "../../../shared/activity.ts";
import { has, mark, parseQuery } from "../../../shared/search.ts";
import type { Said } from "../../route.ts";

const SPOKEN = ["person", "agent", "message", "question", "answer", "report", "publish-request"] as const;
type Spoken = Extract<ActivityEvent, { kind: (typeof SPOKEN)[number] }>;
const isSpoken = (e: ActivityEvent): e is Spoken => (SPOKEN as readonly string[]).includes(e.kind);

/**
 * The same words can be known from two places, and the chat has one of the two:
 * the harness wrote them down at another moment than Mindhead did. So the time
 * may be off by this much, as when the two are put together (withoutTwins).
 */
export const NEAR = 120_000;
/** An event has no more than the beginning of a longer text (core/activity.ts). */
const CUT = 11_900;

/** The event that was said then, "cut" if it is there without the words, or nothing. */
export function eventOf(events: ActivityEvent[], { at, words }: Said): Spoken | "cut" | undefined {
  const q = parseQuery(words);
  const spoken = events.filter(isSpoken);
  const then = spoken.filter((e) => e.at === at);
  // One message of a transcript can be several here, each with some of the words.
  const exact = then.find((e) => has(e.text, q)) ?? then.find((e) => q.all.some((r) => r.test(e.text)));
  if (exact) return exact;
  if (then.length) return then.some((e) => e.text.length > CUT) ? "cut" : then[0];
  if (!q.all.length) return undefined;
  return spoken.filter((e) => Math.abs(e.at - at) < NEAR && has(e.text, q)).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
}

const BLOCK = "p, li, h3, h4, h5, h6, th, td, pre, blockquote";

function textsIn(node: Node): Text[] {
  return [...node.childNodes].flatMap((c) => (c.nodeType === 3 ? [c as Text] : textsIn(c)));
}

/** Where the words are in a message on the page, also those that are partly bold or in code. Its own text only, not the names and buttons around it. */
export function rangesIn(message: Element, words: string): Range[] {
  const q = parseQuery(words);
  if (!q.all.length) return [];
  return [...message.querySelectorAll('.chat-md, .chat-said[data-by="person"] p')].flatMap((part) => {
    const nodes: { node: Text; from: number }[] = [];
    let text = "";
    let block: Element | null | undefined;
    for (const node of textsIn(part)) {
      const own = node.parentElement!.closest(BLOCK);
      // Two paragraphs aren't one word.
      if (block !== undefined && own !== block) text += "\n";
      block = own;
      nodes.push({ node, from: text.length });
      text += node.data;
    }
    const ranges: Range[] = [];
    let at = 0;
    for (const { text: piece, hit } of mark(text, q)) {
      const to = at + piece.length;
      if (hit) {
        const first = nodes.findLast((n) => n.from <= at)!;
        const last = nodes.findLast((n) => n.from < to)!;
        const range = new Range();
        range.setStart(first.node, Math.min(at - first.from, first.node.data.length));
        range.setEnd(last.node, Math.min(to - last.from, last.node.data.length));
        ranges.push(range);
      }
      at = to;
    }
    return ranges;
  });
}

const NAME = "chat-found";
/** Marks them without a change to the elements, which are React's. An older browser marks the message only. */
export function highlight(ranges: Range[]): void {
  if (typeof CSS === "undefined" || !CSS.highlights) return;
  if (ranges.length) CSS.highlights.set(NAME, new Highlight(...ranges));
  else CSS.highlights.delete(NAME);
}
