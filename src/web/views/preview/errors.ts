/** A page's errors: which are shown, how they look, and which an agent hasn't heard of. No React here, so it can be tested. */

import { PREVIEW_LIMITS, type PreviewError } from "../../../shared/preview.ts";
import type { PageLoad } from "../../preview-bridge.ts";
import { sameKey } from "./message.ts";

export type Filter = "all" | "error" | "rejection" | "console" | "request";

export const FILTERS: Record<Filter, { label: string; kinds?: PreviewError["kind"][] }> = {
  all: { label: "All" },
  error: { label: "Uncaught", kinds: ["error"] },
  rejection: { label: "Rejections", kinds: ["rejection"] },
  console: { label: "Console", kinds: ["console"] },
  // What the page's policy blocks is something that wasn't loaded, too.
  request: { label: "Requests", kinds: ["network", "resource", "csp"] },
};

/** The latest first. */
export function filtered(errors: readonly PreviewError[], filter: Filter): PreviewError[] {
  const { kinds } = FILTERS[filter];
  return errors.filter((e) => !kinds || kinds.includes(e.kind)).sort((a, b) => b.last - a.last || b.id - a.id);
}

/**
 * What the button for all sends of what is shown: errors, and warnings only when the person
 * picked a kind that has them. Among all kinds they are there to be seen.
 */
export const toSend = (shown: readonly PreviewError[], filter: Filter): PreviewError[] => shown.filter((e) => e.level === "error" || filter !== "all");

/** What decides how they look together. */
export const worstOf = (errors: readonly Pick<PreviewError, "level">[]): "error" | "warning" | "none" => (errors.some((e) => e.level === "error") ? "error" : errors.length ? "warning" : "none");

// ── Over several loads ───────────────────────────────────────────────────

/** A load of the page with what went wrong in it. */
export interface Load extends PageLoad {
  errors: readonly PreviewError[];
  /** When it was over. The one that is shown now has none. */
  left?: number;
}

/**
 * The loads, newest first, once the page is at `now`; nothing when it can't be asked.
 * Earlier ones stay if they have errors, and all together no more than one page may have.
 * The same list again when nothing is different.
 */
export function withLoad(loads: readonly Load[], now: { load?: PageLoad; errors: readonly PreviewError[] }, keep: boolean, at = Date.now()): readonly Load[] {
  const { load, errors } = now;
  const [newest] = loads;
  if (load ? newest?.id === load.id && newest.errors === errors && newest.left === undefined && (keep || loads.length === 1) : keep ? newest?.left !== undefined || !newest : !loads.length) return loads;
  const earlier = keep ? loads.filter((l) => l.id !== load?.id && l.errors.length).map((l) => (l.left === undefined ? { ...l, left: at } : l)) : [];
  let room: number = PREVIEW_LIMITS.errors - (load ? errors.length : 0);
  const kept: Load[] = load ? [{ ...load, errors }] : [];
  for (const l of earlier) {
    if (room <= 0) break;
    kept.push(l.errors.length > room ? { ...l, errors: l.errors.slice(-room) } : l);
    room -= l.errors.length;
  }
  return kept;
}

export const isEarlier = (l: Load) => l.left !== undefined;

/**
 * What may be passed on by itself: what is on the page, and what a page had that was left while
 * the agent was idle. What was left before that may be mended by now.
 */
export const current = (loads: readonly Load[], idleFrom: number): PreviewError[] => loads.flatMap((l) => (l.left === undefined || l.left >= idleFrom ? l.errors : []));

// ── Telling the agent by itself ──────────────────────────────────────────

/**
 * What makes an error the same one after a reload or a change of the code.
 * Numbers don't count: a time or an id in the text would make it new each time,
 * and each new one costs a turn.
 */
export function signOf(e: PreviewError): string {
  const plain = (text: string) => text.slice(0, 500).replace(/\b[0-9a-f]{8,}\b|\d+/gi, "0");
  const path = (url: string | undefined) => plain((url ?? "").replace(/^\w+:\/\/[^/]*/, "").replace(/[?#].*$/, ""));
  return hash([e.level === "warning" ? `${e.kind} warning` : e.kind, plain(e.message.replace(/https?:\/\/localhost:\d+/g, "")), path(e.source?.url), e.request?.method ?? "", path(e.request?.url), ...(e.frame ? [path(e.frame)] : [])].join("\n"));
}

function hash(text: string): string {
  let [a, b] = [5381, 52711];
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** Errors, not warnings, that weren't passed on yet. */
export const untold = (errors: readonly PreviewError[], told: readonly string[]): PreviewError[] => errors.filter((e) => e.level === "error" && !told.includes(signOf(e)));

/** Enough to remember. A page that has more is told of again. */
export const remember = (told: readonly string[], errors: readonly PreviewError[]): string[] => [...new Set([...told, ...errors.map(signOf)])].slice(-300);

/**
 * What makes an error one that was sent: the same that makes it one in the message. Not signOf(),
 * by which "failure 2" would count as sent once "failure 1" was.
 */
export const sentSign = (e: PreviewError): string => hash(sameKey(e));

/** When what was sent: signs with times, the latest last. */
export type Sent = [sign: string, at: number][];

export const withSent = (sent: Sent, errors: readonly PreviewError[], at = Date.now()): Sent => {
  const now = new Set(errors.map(sentSign));
  return [...sent.filter(([sign]) => !now.has(sign)), ...[...now].map((sign): Sent[number] => [sign, at])].slice(-300);
};

/**
 * Whether a message may go out by itself: only when the agent has finished its
 * turn and nobody lined anything up. So there is one for each turn at most, a
 * person's own words go first, and what it fixed or broke for a moment while it
 * was at work isn't brought up.
 */
export function mayTell(agent: string, queue: { ready: boolean; paused?: boolean; items: readonly unknown[] } | undefined): boolean {
  return agent === "idle" && !!queue?.ready && !queue.paused && !queue.items.length;
}
