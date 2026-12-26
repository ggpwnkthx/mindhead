/** A page's errors: which are shown, how they look, and which an agent hasn't heard of. No React here, so it can be tested. */

import type { PreviewError } from "../../../shared/preview.ts";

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

/** What decides how they look together. */
export const worstOf = (errors: readonly Pick<PreviewError, "level">[]): "error" | "warning" | "none" => (errors.some((e) => e.level === "error") ? "error" : errors.length ? "warning" : "none");

// ── Telling the agent by itself ──────────────────────────────────────────

/**
 * What makes an error the same one after a reload or a change of the code.
 * Numbers don't count: a time or an id in the text would make it new each time,
 * and each new one costs a turn.
 */
export function signOf(e: PreviewError): string {
  const plain = (text: string) => text.slice(0, 500).replace(/\b[0-9a-f]{8,}\b|\d+/gi, "0");
  const path = (url: string | undefined) => plain((url ?? "").replace(/^\w+:\/\/[^/]*/, "").replace(/[?#].*$/, ""));
  return hash([e.kind, plain(e.message.replace(/https?:\/\/localhost:\d+/g, "")), path(e.source?.url), e.request?.method ?? "", path(e.request?.url)].join("\n"));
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
 * Whether a message may go out by itself: only when the agent has finished its
 * turn and nobody lined anything up. So there is one for each turn at most, a
 * person's own words go first, and what it fixed or broke for a moment while it
 * was at work isn't brought up.
 */
export function mayTell(agent: string, queue: { ready: boolean; paused?: boolean; items: readonly unknown[] } | undefined): boolean {
  return agent === "idle" && !!queue?.ready && !queue.paused && !queue.items.length;
}
