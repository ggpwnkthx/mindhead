import { createHash } from "node:crypto";

const FIRST = ["amber", "brisk", "calm", "clear", "copper", "early", "fair", "firm", "north", "quiet", "rapid", "silver", "steady", "swift", "tidal", "warm"];
const SECOND = ["anchor", "beacon", "buoy", "channel", "cove", "current", "harbor", "heron", "jetty", "keel", "lagoon", "pier", "reef", "sail", "tern", "wharf"];
const DULL = new Set(["a", "an", "and", "the", "to", "of", "in", "on", "for", "with", "please", "can", "you", "i", "we", "it", "is", "that", "this", "my", "our", "so", "should", "would", "make", "sure"]);

export function newId(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 10);
}

export function slug(text: string, max = 40): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");
}

/** A short name out of what was asked for, or a pleasant one out of nothing. */
export function suggestName(prompt: string | undefined, taken: (name: string) => boolean): string {
  const words = slug((prompt ?? "").split("\n")[0] ?? "", 200).split("-").filter((w) => w && !DULL.has(w));
  let base = slug(words.slice(0, 4).join("-"), 32);
  if (base.length < 3) {
    const [a, b] = crypto.getRandomValues(new Uint8Array(2));
    base = `${FIRST[a! % FIRST.length]}-${SECOND[b! % SECOND.length]}`;
  }
  return unique(base, taken);
}

export function unique(base: string, taken: (name: string) => boolean): string {
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
}

/** What the workspace knows a message by, so that one that is tried again isn't typed twice. With another text it is another message. */
export function delivery(id: string, text: string): string {
  return `${id}-${shortHash(text.replaceAll("\r\n", "\n").trim())}`;
}

/** The same for one that waits in the queue. What was first tried under another name, as Mindhead's news is, keeps that name while its text is the same: on every way it is the same delivery. */
export function deliveryOf(m: { id: string; text: string; as?: string }): string {
  return m.as ?? delivery(m.id, m.text);
}

export function shortHash(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 10);
}
