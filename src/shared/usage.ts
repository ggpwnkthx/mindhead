/** What to make of usage numbers: the same in the window, in the CLI and on the controller. */

import type { ProviderUsage, UsageWindow } from "./types.ts";

/** A service can be asked again half a minute after the last question. */
export const USAGE_ASK_GAP = 30_000;

export interface UsageRefresh {
  usage: ProviderUsage[];
  asked: string[];
  skipped: { provider: string; until: number }[];
}

export const usageWaitText = (until: number, now = Date.now()): string =>
  `Again in ${Math.max(1, Math.ceil((until - now) / 1000))} s.`;

export function usageRefreshText({ asked, skipped }: UsageRefresh, now = Date.now()): string {
  const n = asked.length;
  const count = `Asked ${n} ${n === 1 ? "service" : "services"}`;
  if (!skipped.length) return n ? count : "No service could be asked";
  const until = Math.min(...skipped.map((s) => s.until));
  const wait = until > now ? usageWaitText(until, now) : "You can ask again now.";
  if (!n) return `Asked a moment ago. ${wait}`;
  return `${count}. ${skipped.length === 1 ? "One other service was" : `${skipped.length} other services were`} asked a moment ago. ${wait}`;
}

/** From this share of a window on, it is near its limit. */
export const NEAR = 80;

/** How full a window is, 0 to 100 or more; none when the service doesn't say. */
export function share(w: UsageWindow): number | undefined {
  if (w.usedPercent !== undefined) return w.usedPercent;
  return w.used !== undefined && w.limit ? (w.used / w.limit) * 100 : undefined;
}

/** The window that is fullest. */
export function fullest(usage: ProviderUsage): UsageWindow | undefined {
  let top: UsageWindow | undefined;
  for (const w of usage.windows) if ((share(w) ?? -1) > (top ? share(top)! : -1)) top = w;
  return top;
}

/** Is the service turning requests away at this moment? */
export function isLimited(usage: ProviderUsage, now = Date.now()): boolean {
  return usage.limited === true && (usage.limitedUntil === undefined || usage.limitedUntil > now);
}

/** What to show: red when limited, amber when near the limit, plain when there is room, nothing when there is nothing to say. */
export function levelOf(usage: ProviderUsage, now = Date.now()): "limited" | "near" | "ok" | "balance" | "unknown" {
  if (isLimited(usage, now)) return "limited";
  const full = fullest(usage);
  if (!full) return usage.windows.some((w) => w.left !== undefined) ? "balance" : "unknown";
  return share(full)! >= NEAR ? "near" : "ok";
}

/** The ones to look at first: limited, then near the limit, then by how full. */
export function byNeed(a: ProviderUsage, b: ProviderUsage): number {
  const rank = (u: ProviderUsage) => ["limited", "near", "ok", "balance", "unknown"].indexOf(levelOf(u));
  const full = (u: ProviderUsage) => { const w = fullest(u); return w ? share(w) ?? -1 : -1; };
  return rank(a) - rank(b) || full(b) - full(a);
}

/** How long from now until then, in words: "2h 15m", "3d 4h", "now". */
export function inWords(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`.replace(/ 0m$/, "");
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`.replace(/ 0h$/, "");
}

/** A window in a few words: "62%", "250 of 300 requests (83%)", "$12.50 left". */
export function windowText(w: UsageWindow): string {
  const sign = w.unit === "USD" ? "$" : w.unit === "CNY" ? "¥" : "";
  const amount = (n: number) => (sign ? `${sign}${n.toFixed(2)}` : String(Number.isInteger(n) ? n : Number(n.toFixed(2))));
  const unit = !sign && w.unit ? ` ${w.unit}` : "";
  const used = share(w);
  const percent = used !== undefined ? ` (${Math.round(used)}%)` : "";
  if (w.used !== undefined && w.limit !== undefined) return `${amount(w.used)} of ${amount(w.limit)}${unit}${percent}`;
  if (w.left !== undefined) {
    const spent = w.used === undefined ? "" : `, ${amount(w.used)}${unit} spent in total`;
    return `${amount(w.left)}${unit} left${spent}`;
  }
  return used !== undefined ? `${Math.round(used)}%` : "nothing known";
}

/** A time as a clock shows it: "14:05" today, "Thu 14:05" within the week, "3 Jan 14:05" later. */
export function clockAt(at: number, now = Date.now()): string {
  const d = new Date(at);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return time;
  if (Math.abs(days) < 7) return `${d.toLocaleDateString("en", { weekday: "short" })} ${time}`;
  return `${d.toLocaleDateString("en", { day: "numeric", month: "short" })} ${time}`;
}

/** A provider's usage in one line, for a prompt: "5-hour limit 62% (starts over in 2h), weekly limit 31% (starts over in 3d); not limited". */
export function usageLine(u: ProviderUsage, now = Date.now()): string {
  const limited = isLimited(u, now);
  const windows = u.windows.map((w) => `${w.label} ${windowText(w)}${w.resetsAt ? ` (starts over in ${inWords(w.resetsAt - now)})` : ""}`);
  if (!windows.length && !limited) return "unknown";
  const state = limited ? `limited${u.limitedUntil ? ` until ${clockAt(u.limitedUntil, now)}` : ", with no time known for when that ends"}` : "not limited";
  return windows.length ? `${windows.join(", ")}; ${state}` : state;
}

export function biasHint({ bias }: ProviderUsage): string {
  return bias === "more" ? "; the person prefers this one" : bias === "less" ? "; the person wants this one spared" : "";
}

/** Who says that a service turns requests away, unless Mindhead saw it. */
export const limitedSays = (u: ProviderUsage): string => (u.limitedBy === "agent" ? "Claude Code says" : "the service says");

/** Who says what, for a person. */
export const SOURCE: Record<ProviderUsage["source"], string> = {
  service: "measured by the service",
  agent: "told by Claude Code",
  seen: "seen by Mindhead",
  unknown: "nothing known",
};
