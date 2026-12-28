/**
 * How much of each plan or key is used up, and whether a service is turning requests away.
 *
 * Some services tell. Claude Code's `/usage` and Codex's `/status` get their
 * numbers from an address of their own, and some key-based services have one
 * for credits or balance. Mindhead asks those itself, from its own machine,
 * with the login it already holds: it reads the token and sends it to the
 * service it belongs to. Nothing is renewed, changed or written back.
 *
 * Anthropic's address refuses the login that Mindhead offers. Claude Code gets
 * its plan's numbers with every answer, though, and tells its status line. So
 * the agents that run anyway tell Mindhead, which never sends a message itself.
 *
 * Where a service tells nothing, Mindhead goes by what it sees: an agent that
 * was turned away, on its screen or in what its harness says. That is kept
 * apart from the service's own numbers, and ends when the limit does or when
 * the agent gets through again.
 *
 * Asking is rare, and only about services that are in use. What a service
 * said is kept, also across a restart, so that a service that can't be
 * reached doesn't take the numbers away.
 */

import { crewOf, type Provider, type ProviderUsage, type UsageBias, type UsageWindow, type Workspace, type WorkspaceConfig } from "../shared/types.ts";
import { USAGE_ASK_GAP, type UsageRefresh } from "../shared/usage.ts";
import { loadConfig, saveUsageBias } from "./config.ts";
import type { Controller } from "./controller.ts";
import { ask } from "./forges.ts";
import { harness as harnessOf } from "./harnesses.ts";
import { LOCAL } from "./hosts.ts";
import { oneAtATime, split } from "./models.ts";
import { forGitOnly, services } from "./providers.ts";
import { plain } from "./untrusted.ts";

const MINUTE = 60_000;
/** How often a service that answers is asked. */
export const EVERY = 5 * MINUTE;
/** How long to wait after a service that didn't answer. */
const SLOWEST = 60 * MINUTE;
/** A message that doesn't say when a limit ends is taken to last this long. */
const UNSAID = 15 * MINUTE;
/** How long a login that Anthropic's usage address refused isn't tried there again, while agents tell. */
const REFUSED_FOR = 24 * 60 * MINUTE;

/** What is kept of a provider between runs. */
export interface Known {
  id: string;
  windows: UsageWindow[];
  limited?: boolean;
  limitedUntil?: number;
  /** When the service last answered. */
  at: number;
  problem?: string;
  /** The last time it was asked, it refused the login. */
  refused?: boolean;
  /** What Claude Code in a workspace told. Kept apart from what the service said. */
  told?: { windows: UsageWindow[]; at: number };
  /** What Mindhead saw on an agent's screen. */
  seen?: { at: number; until?: number; why: string };
  nextAt: number;
  every: number;
}

/** What there is to ask with. */
interface Login { token?: string; files?: Record<string, string>; key?: string }

/** What a service says. */
interface Reading { windows: UsageWindow[]; limited?: boolean; limitedUntil?: number }

/** Where each service tells. Tests point these at stand-ins. */
export const addresses: Record<string, string> = {
  anthropic: "https://api.anthropic.com/api/oauth/usage",
  openai: "https://chatgpt.com/backend-api/wham/usage",
  github: "https://api.github.com/copilot_internal/user",
  openrouter: "https://openrouter.ai/api/v1/credits",
  routerplus: "https://api.routerplus.com/v1/usage",
  deepseek: "https://api.deepseek.com/user/balance",
  moonshot: "https://api.moonshot.ai/v1/users/me/balance",
  minimax: "https://api.minimax.io/backend/account/token_plan/remains_percent",
  kimi: "https://api.kimi.ai/coding/v1/usages",
};

// ── What a service says ─────────────────────────────────────────────────

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The service answered, but not with numbers. */
class NoNumbers extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function read<T>(url: string, headers: Record<string, string>, parse: (data: any) => T): Promise<T> {
  const res = await ask(url, { headers, timeoutMs: 10_000 });
  if (res.status !== 200) throw new NoNumbers(res.status, res.status === 401 ? "doesn't accept the login" : res.status === 403 ? "doesn't tell this login" : `answered ${res.status}`);
  return parse(res.data);
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};

/** A time as a service writes it: seconds or milliseconds since 1970, or a date. */
const when = (v: unknown): number | undefined => {
  const n = num(v);
  if (n !== undefined) return n > 1e11 ? n : n * 1000;
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

const pct = (v: unknown): number | undefined => num(typeof v === "string" ? Number.parseFloat(v) : v);

/** A window, without the parts that aren't known. `used` and `limit` give the share when the service doesn't. */
function win(label: string, w: { percent?: number; used?: number; limit?: number; left?: number; unit?: string; resetsAt?: unknown }): UsageWindow {
  const used = num(w.used), limit = num(w.limit), left = num(w.left), resetsAt = when(w.resetsAt);
  const percent = pct(w.percent) ?? (used !== undefined && limit ? (used / limit) * 100 : undefined);
  return {
    label,
    ...(percent !== undefined ? { usedPercent: percent } : {}),
    ...(used !== undefined ? { used } : {}),
    ...(limit !== undefined ? { limit } : {}),
    ...(left !== undefined ? { left } : {}),
    ...(w.unit ? { unit: w.unit } : {}),
    ...(resetsAt ? { resetsAt } : {}),
  };
}

/** Limited, with when it ends, when a window that is used up says so. */
function spent(windows: UsageWindow[]): { limited: true; limitedUntil?: number } | undefined {
  const full = windows.filter((w) => w.usedPercent !== undefined && w.usedPercent >= 100).sort((a, b) => (a.resetsAt ?? Infinity) - (b.resetsAt ?? Infinity))[0];
  return full && { limited: true, ...(full.resetsAt ? { limitedUntil: full.resetsAt } : {}) };
}

const words = (key: string) => key.replaceAll("_", " ");

/** Claude's plan: the 5-hour and the weekly limits, and what was spent beyond them. As `/usage` reads it. */
function anthropic(data: any): Reading {
  const NAMES: Record<string, string> = { five_hour: "5-hour limit", seven_day: "Weekly limit", seven_day_opus: "Weekly limit, Opus", seven_day_sonnet: "Weekly limit, Sonnet", seven_day_oauth_apps: "Weekly limit, other apps", seven_day_cowork: "Weekly limit, Cowork" };
  const windows = Object.entries<any>(data ?? {}).flatMap(([key, w]) => (key !== "extra_usage" && w && typeof w === "object" && num(w.utilization) !== undefined ? [win(NAMES[key] ?? words(key), { percent: w.utilization, resetsAt: w.resets_at })] : []));
  const extra = data?.extra_usage;
  if (extra?.is_enabled && num(extra.used_credits) !== undefined) {
    const now = new Date();
    windows.push(win("Extra usage", { percent: extra.utilization, used: num(extra.used_credits)! / 100, limit: num(extra.monthly_limit) === undefined ? undefined : num(extra.monthly_limit)! / 100, unit: "USD", resetsAt: new Date(now.getFullYear(), now.getMonth() + 1, 1) }));
  }
  return { windows, ...spent(windows) };
}

/** The windows Claude Code tells about, and how long each is at most. */
const TOLD = [["five_hour", "5-hour limit", 5 * 60 * MINUTE], ["seven_day", "Weekly limit", 7 * 24 * 60 * MINUTE]] as const;

/**
 * What Claude Code gives its status line as rate_limits: percent, and seconds since 1970. It comes out of a
 * workspace, which could say anything, so only numbers that can be true are taken, under names of Mindhead's own.
 */
function claudeCode(limits: any, now: number): UsageWindow[] {
  return TOLD.flatMap(([key, label, longest]) => {
    const used = limits?.[key]?.used_percentage, resets = limits?.[key]?.resets_at;
    if (!Number.isFinite(used) || !Number.isFinite(resets) || resets * 1000 <= now) return [];
    return [{ label, usedPercent: Math.min(100, Math.max(0, used)), resetsAt: Math.min(resets * 1000, now + longest) }];
  });
}

/** How long a window is, as Codex's status line says it. */
function lengthOf(seconds: number | undefined): string {
  const hours = (seconds ?? 0) / 3600;
  if (!hours) return "Limit";
  if (Math.abs(hours - 5) < 0.1) return "5-hour limit";
  if (Math.abs(hours - 24) < 0.1) return "Daily limit";
  if (Math.abs(hours - 24 * 7) < 1) return "Weekly limit";
  if (Math.abs(hours - 24 * 30) < 12) return "Monthly limit";
  return hours < 1 ? `${Math.round(hours * 60)}-minute limit` : `${Math.round(hours)}-hour limit`;
}

/** ChatGPT's plan, as Codex's `/status` reads it. */
function openai(data: any): Reading {
  const windows: UsageWindow[] = [];
  const add = (name: string | undefined, limit: any) => {
    for (const key of ["primary_window", "secondary_window"]) {
      const w = limit?.[key];
      if (num(w?.used_percent) !== undefined) windows.push(win(`${name ? `${words(name)} ` : ""}${lengthOf(num(w.limit_window_seconds))}`, { percent: w.used_percent, resetsAt: w.reset_at }));
    }
    return !!limit && (limit.limit_reached === true || limit.allowed === false);
  };
  let limited = add(undefined, data?.rate_limit);
  for (const other of (data?.additional_rate_limits ?? []) as any[]) limited = add(String(other.limit_name ?? other.metered_feature ?? "another"), other.rate_limit) || limited;
  const spend = data?.spend_control?.individual_limit;
  if (num(spend?.limit) !== undefined) {
    windows.push(win("Spending limit", { percent: spend.used_percent, used: spend.used, limit: spend.limit, unit: spend.unit === "usd" ? "USD" : "credits", resetsAt: spend.reset_at }));
    limited = limited || data.spend_control.reached === true;
  }
  if (num(data?.credits?.balance) !== undefined) windows.push(win("Credits", { left: data.credits.balance, unit: "credits" }));
  return { windows, ...(limited ? spent(windows) ?? { limited: true } : {}) };
}

/** Copilot's quota, as GitHub's own programs read it. */
function github(data: any): Reading {
  const NAMES: Record<string, string> = { premium_interactions: "Premium requests", chat: "Chat messages", completions: "Completions" };
  const resetsAt = data?.quota_reset_date_utc ?? data?.quota_reset_date;
  const windows = Object.entries<any>(data?.quota_snapshots ?? {}).flatMap(([key, q]) => (q && !q.unlimited && num(q.entitlement) !== undefined
    ? [win(NAMES[key] ?? words(key), { percent: num(q.percent_remaining) !== undefined ? 100 - num(q.percent_remaining)! : undefined, used: num(q.entitlement)! - (num(q.remaining) ?? 0), limit: q.entitlement, unit: "requests", resetsAt })]
    : []));
  return { windows, ...spent(windows) };
}

function openrouter(data: any): Reading {
  const { total_credits, total_usage } = data?.data ?? {};
  const windows = num(total_credits) !== undefined ? [win("Credits", { used: total_usage, limit: total_credits, unit: "USD" })] : [];
  return { windows, ...spent(windows) };
}

/** RouterPlus's prepaid ledger. The Pass allowance and renewal are separate from this ledger. */
function routerplus(data: any): Reading {
  const { balance_usd: balance, credited_usd: credited, spent_usd: used } = data ?? {};
  // A key scoped to a workspace or principal cannot see the organization's ledger.
  if (balance === null && credited === null && used === null) return { windows: [] };
  if (![balance, credited, used].every(Number.isFinite)) throw new Error("returned an unexpected credit ledger");
  if (balance === 0 && credited === 0 && used === 0) return { windows: [] };
  // An empty balance doesn't tell us whether the Pass can still pay for requests.
  return { windows: [win("Credits", { left: balance, used, unit: "USD" })] };
}

function deepseek(data: any): Reading {
  const windows = ((data?.balance_infos ?? []) as any[]).flatMap((b) => (num(b.total_balance) !== undefined ? [win(`Balance (${b.currency})`, { left: b.total_balance, unit: b.currency })] : []));
  return { windows, ...(data?.is_available === false ? { limited: true } : {}) };
}

function moonshot(data: any): Reading {
  const b = data?.data;
  if (data?.code !== 0 || num(b?.available_balance) === undefined) throw new Error(`answered ${JSON.stringify(data?.code ?? data).slice(0, 40)}`);
  const windows = [win("Balance", { left: b.available_balance, unit: "USD" })];
  return { windows, ...(num(b.available_balance)! <= 0 ? { limited: true } : {}) };
}

/** MiniMax's plan: the 5-hour and the weekly window of the key's plan. */
function minimax(data: any): Reading {
  const { status_code: code, status_msg: said } = data?.base_resp ?? {};
  // It answers 200 with a refusal in the body: 1016 is an invalid key, 1003 one that isn't of a plan.
  if (code === 1016 || code === 1003) throw new NoNumbers(403, `says ${said ?? "no"} (${code})`);
  if (code !== 0) throw new Error(`says ${said ?? "no"} (${code})`);
  const windows: UsageWindow[] = [];
  let limited = false, until: number | undefined;
  for (const m of (data?.model_remains ?? []) as any[]) {
    const name = m.model_name && m.model_name !== "general" ? `${words(String(m.model_name))} ` : "";
    if (m.current_interval_status !== 3 && m.current_interval_used_percent != null) windows.push(win(`${name}5-hour limit`, { percent: m.current_interval_used_percent, resetsAt: m.end_time }));
    if (m.current_weekly_status !== 3 && m.current_weekly_used_percent != null) windows.push(win(`${name}Weekly limit`, { percent: m.current_weekly_used_percent, resetsAt: m.weekly_end_time }));
    // An exhausted window is over when the last of them is.
    for (const [status, end] of [[m.current_interval_status, m.end_time], [m.current_weekly_status, m.weekly_end_time]] as const) {
      if (status !== 2) continue;
      limited = true;
      until = Math.max(until ?? 0, when(end) ?? 0) || until;
    }
  }
  return { windows, ...(limited ? { limited: true, ...(until ? { limitedUntil: until } : {}) } : {}) };
}

/** Kimi Code's plan, as its own `/usage` reads it. */
function kimi(data: any): Reading {
  const row = (label: string, d: any): UsageWindow[] => {
    if (num(d?.limit) === undefined) return [];
    const remaining = num(d.remaining);
    return [win(String(d.name ?? d.title ?? d.scope ?? label), { used: num(d.used) ?? (remaining !== undefined ? num(d.limit)! - remaining : undefined), limit: d.limit, resetsAt: d.reset_at })];
  };
  const named = (l: any) => {
    const { duration, timeUnit } = l.window ?? l;
    const n = num(duration);
    if (!n) return "Limit";
    const unit = String(timeUnit ?? "").toUpperCase();
    if (!unit.startsWith("MINUTE")) return `${n}-${unit.toLowerCase().replace(/s$/, "") || "unit"} limit`;
    return n >= 60 && n % 60 === 0 ? `${n / 60}-hour limit` : `${n}-minute limit`;
  };
  const windows = [
    ...row("Weekly limit", data?.usage),
    ...((data?.limits ?? []) as any[]).flatMap((l) => { const d = l.detail ?? l; return row(String(l.name ?? l.title ?? l.scope ?? d.name ?? d.title ?? d.scope ?? named(l)), d); }),
  ];
  return { windows, ...spent(windows) };
}

const at = (value: any, path: string) => path.split(".").reduce((v, key) => v?.[key], value);

export const keyed = <T>(l: Login, url: string, parse: (data: any) => T) => read(url, { Authorization: `Bearer ${l.key}` }, parse);

/** How each service is asked, and what it is asked with. */
const ASKS: Record<string, { with: "account" | "key" | "either"; ask(l: Login, url: string, p: Provider): Promise<Reading> }> = {
  // As Claude Code's /usage does it: the token of the account, and the beta its sign-in asks for.
  anthropic: { with: "account", ask: (l, url) => read(url, { Authorization: `Bearer ${l.token}`, "anthropic-beta": "oauth-2025-04-20" }, anthropic) },
  // As Codex's /status does it: the access token and the account it belongs to.
  openai: {
    with: "account",
    ask: (l, url, p) => {
      const file = p.account?.files[0]!, parts = p.account?.parts ?? {};
      const json = JSON.parse(Buffer.from(l.files?.[file] ?? "", "base64").toString("utf8"));
      const access = at(json, parts.access ?? "tokens.access_token");
      if (!access) return Promise.reject(new Error("has no account"));
      const account = at(json, parts.account_id ?? "tokens.account_id");
      return read(url, { Authorization: `Bearer ${access}`, ...(account ? { "chatgpt-account-id": account } : {}) }, openai);
    },
  },
  github: { with: "either", ask: (l, url) => read(url, { Authorization: `Bearer ${l.token ?? l.key}`, "X-GitHub-Api-Version": "2025-04-01" }, github) },
  openrouter: { with: "key", ask: (l, url) => keyed(l, url, openrouter) },
  routerplus: { with: "key", ask: (l, url) => keyed(l, url, routerplus) },
  deepseek: { with: "key", ask: (l, url) => keyed(l, url, deepseek) },
  moonshot: { with: "key", ask: (l, url) => keyed(l, url, moonshot) },
  minimax: { with: "key", ask: (l, url) => keyed(l, url, minimax) },
  // A key of kimi.ai or of kimi.com; one doesn't know the other.
  kimi: {
    with: "key",
    ask: async (l, url) => {
      try { return await keyed(l, url, kimi); } catch (err) {
        if (!(err instanceof NoNumbers) || err.status !== 401) throw err;
        return keyed(l, url.replace("api.kimi.ai", "api.kimi.com"), kimi);
      }
    },
  },
};

// ── What Mindhead sees ───────────────────────────────────────────────────

/** What an agent says when a service turns it away. */
const TURNED_AWAY = /usage limit reached|hit (?:your|a) (?:usage|rate) limit|rate.?limit\W{0,3}(?:exceeded|reached|error|rejected)|too many requests|\b429\b|quota (?:exceeded|exhausted|reached)|insufficient_quota|exceeded_current_quota|out of (?:credits|usage)|insufficient (?:credits?|funds|balance)|billing problem|payment required|resource_exhausted|exhausted your capacity|(?:org|key) monthly cap exceeded|key spend limit reached|\bspend_cap_reached\b/i;

/** How long a unit of a wait is, in milliseconds. */
function unitMs(unit: string): number {
  const u = unit.toLowerCase();
  return u.startsWith("ms") || u.startsWith("milli") ? 1 : u.startsWith("s") ? 1000 : u.startsWith("m") ? 60_000 : u.startsWith("h") ? 3_600_000 : 86_400_000;
}

/** How long a text says, in milliseconds: "4 hours 12 minutes", "6ms". */
function length(text: string): number | undefined {
  const parts = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(milliseconds?|ms|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\b/gi)];
  return parts.length ? parts.reduce((ms, [, n, unit]) => ms + Number(n) * unitMs(unit!), 0) : undefined;
}

/** The next time the clock in a place says, as a timestamp. */
function atClock(hour: number, minute: number, zone: string, now: number): number | undefined {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(now)).map((x) => [x.type, Number(x.value)]));
    const wall = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour! % 24, p.minute!);
    const wait = ((hour * 60 + minute) * 60_000 - (wall % 86_400_000) + 86_400_000) % 86_400_000;
    return now + (wait || 86_400_000);
  } catch {
    return undefined;
  }
}

/** Until when, as a message says it: a timestamp, a wait, or a time of day. */
function untilIn(text: string, now = Date.now()): number | undefined {
  const iso = /\b(?:resets?\s+(?:at\s+)?|reset_at["']?\s*[:=]\s*["']?|x-tm-cap-reset:\s*)(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\b/i.exec(text)?.[1];
  if (iso) return when(iso);
  const stamp = /(?:resets?_at|reset_at)\W{0,4}(\d{10,13})/i.exec(text)?.[1];
  if (stamp) return when(Number(stamp));
  const wait = /(?:try again|retry|reset(?:s)?|back|available)[^.]{0,20}?\b(?:in|after)\s+((?:\d+(?:\.\d+)?\s*(?:milliseconds?|ms|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\b[\s,and]*)+)/i.exec(text)?.[1];
  if (wait) { const ms = length(wait); return ms !== undefined ? now + ms : undefined; }
  const clock = /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b(?:\s*\(([^)]+)\))?/i.exec(text);
  if (!clock) return undefined;
  const hour = (Number(clock[1]) % 12) + (clock[3]?.toLowerCase() === "pm" ? 12 : 0);
  const zone = clock[4]?.trim();
  if (zone) return atClock(hour, Number(clock[2] ?? 0), zone, now);
  const local = new Date(now);
  local.setHours(hour, Number(clock[2] ?? 0), 0, 0);
  return local.getTime() > now ? local.getTime() : local.getTime() + 86_400_000;
}


/** The last thing in a text that says a service turned an agent away, with until when. */
export function turnedAway(text: string | undefined, now = Date.now()): { until?: number; why: string } | undefined {
  const lines = (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const n = lines.findLastIndex((l) => TURNED_AWAY.test(l));
  if (n < 0) return undefined;
  const until = untilIn(lines.slice(n, n + 2).join(" "), now);
  // It is shown as it is, so it has to be plain: the workspace could put anything on its screen.
  return { why: plain(lines[n]!.replace(/\s+/g, " "), 200), ...(until ? { until } : {}) };
}

// ── The module ───────────────────────────────────────────────────────────

export class Usage {
  private timer?: Timer;
  private busy = false;
  private readonly asked = new Map<string, number>();
  /** One question per service at a time, however many things ask. */
  private readonly asking = new Map<string, Promise<void>>();
  /** The limit line last seen on each agent's screen, so that one that stays there isn't taken for a new one. */
  private readonly lines = new Map<string, string>();

  private biases = new Map<string, UsageBias>();

  constructor(private readonly app: Controller) {
    try {
      this.biases = new Map(Object.entries(loadConfig().usageBias ?? {}));
    } catch {
      // Biases are optional at startup. Writing them still requires a readable config.
    }
  }

  setBias(change?: { provider: string; bias: UsageBias | "none" }): void {
    this.biases = saveUsageBias(change);
    this.app.changed();
  }

  start(): void {
    this.timer = setInterval(() => void this.tick(), MINUTE);
    void this.tick();
  }

  stop(): void {
    clearInterval(this.timer);
  }

  /** What is known, for every provider in use, asked about or given a preference. */
  all(): ProviderUsage[] {
    const used = this.inUse();
    const known = this.app.store.usage.all();
    return [...new Set([...used, ...this.biases.keys(), ...known.map((k) => k.id)])].map((id) => this.view(known.find((k) => k.id === id) ?? this.fresh(id), used.has(id)));
  }

  /** What is known about the provider that would serve this harness and model in this project. None when no provider would: a gateway of the project's own, a harness that works with many, or a model whose key isn't there. */
  for(w: { harness: string; model?: string; projectId: string; hostId?: string; branch?: string; settled?: string }): ProviderUsage | undefined {
    const p = this.serving(w);
    return p && this.view(this.app.store.usage.get(p.id) ?? this.fresh(p.id), true);
  }

  /** When each service with a usable login can be asked again. */
  refreshTimes(): Record<string, number> {
    return Object.fromEntries(Object.keys(ASKS).filter((id) => this.canAsk(id)).map((id) => [id, this.refreshAt(id)]));
  }

  private refreshAt(id: string, now = Date.now()): number {
    const asked = this.asked.get(id);
    return Math.max(asked === undefined ? 0 : asked + USAGE_ASK_GAP, this.asking.has(id) ? now + 1000 : 0);
  }

  /** Looks now, at one service or at all that can tell. It doesn't ask one more often than every half minute. */
  async refresh(provider?: string): Promise<UsageRefresh> {
    if (provider && !services().has(provider)) throw new Error(`there is no provider "${provider}"`);
    const asked: string[] = [];
    const skipped: UsageRefresh["skipped"] = [];
    for (const id of provider ? [provider] : Object.keys(ASKS)) {
      if (!this.canAsk(id)) continue;
      const now = Date.now();
      const until = this.refreshAt(id, now);
      if (until > now) skipped.push({ provider: id, until });
      else {
        asked.push(id);
        await this.ask(id);
      }
    }
    return { usage: this.all(), asked, skipped };
  }

  /** An agent said what it is doing. A turn that was turned away is remembered; one that gets through ends that. */
  watched(workspaceId: string, agent: Workspace["agent"]): void {
    const w = this.app.store.workspaces.get(workspaceId);
    if (!w) return;
    const p = this.serving(w);
    if (!p) return;
    const said = agent.state === "waiting" ? turnedAway(agent.message) : undefined;
    if (said) return this.see(p.id, said);
    const k = this.app.store.usage.get(p.id);
    // A harness that says itself when a turn ends is sure; one that is only quiet isn't.
    const through = agent.state === "working" || (agent.state === "idle" && harnessOf(w.harness).status !== "generic");
    if (k?.seen && through && agent.since > k.seen.at) {
      this.app.store.usage.put({ ...k, seen: undefined });
      this.app.changed();
    }
  }

  /** Claude Code in a workspace told how much of its plan is used, `age` milliseconds ago. Nothing about it is sure but its shape after this. */
  reported(workspaceId: string, told: unknown): void {
    const w = this.app.store.workspaces.get(workspaceId);
    if (!w || !told || typeof told !== "object" || !this.onAccount(w)) return;
    const { limits, age } = told as { limits?: unknown; age?: unknown };
    if (typeof age !== "number" || !(age >= 0)) return;
    const now = Date.now(), at = now - age;
    const windows = claudeCode(limits, now);
    const k = this.app.store.usage.get("anthropic") ?? this.fresh("anthropic");
    if (!windows.length || at < (k.told?.at ?? 0) || at < this.signedInAt()) return;
    // With numbers from here, there is little point in asking an address that refuses the login.
    const wait = k.refused && k.every < REFUSED_FOR ? { every: REFUSED_FOR, nextAt: k.nextAt - k.every + REFUSED_FOR } : {};
    this.app.store.usage.put({ ...k, ...wait, told: { windows, at } });
    this.app.changed();
  }

  /** Is this Claude Code at Anthropic's own address, with the account that Mindhead holds now? */
  private onAccount(w: WorkspaceConfig): boolean {
    if (w.harness !== "claude" || this.serving(w)?.id !== "anthropic" || this.app.logins.paidWith(w) !== "account") return false;
    // One that was started before the last sign-in still has the login from before, which may be another plan's.
    if (w.agentStart && w.agentStart.at < this.signedInAt()) return false;
    // Keys and addresses that a project has for a gateway go before the account.
    return !Object.keys(this.app.logins.env(w, harnessOf(w.harness))).some((name) => /^(ANTHROPIC_.*(URL|TOKEN|KEY)$|CLAUDE_CODE_USE_)/.test(name));
  }

  /** When somebody last signed in to Anthropic. */
  private signedInAt(): number {
    return this.app.logins.store.get("anthropic")?.at ?? 0;
  }

  // ── Which provider ─────────────────────────────────────────────────────

  /** The provider that would serve this harness and model in a project. */
  serving(w: { harness: string; model?: string; projectId: string; hostId?: string; /** Only an agent that is there already has one. */ branch?: string; settled?: string }): Provider | undefined {
    const here = { ...w, hostId: w.hostId ?? LOCAL };
    try {
      const h = harnessOf(w.harness);
      // What an agent would really be started with: its own choice, or the usual one. None when that can't be had.
      // One that is there already without a model has what it was given as the default then, whatever is usual now.
      const model = w.model || oneAtATime(h.id) ? this.app.logins.wanted(here) : w.branch ? w.settled : this.app.logins.models(here).usual;
      const prefix = model?.indexOf("/") ?? -1;
      const called = model && prefix > 0 ? [...services().values()].find((p) => p.called?.[h.id as "opencode" | "pi"] === model.slice(0, prefix)) : undefined;
      const p = split(model).provider ?? called;
      if (p) return p;
      // No other service named: its own, if it has a login or a key for it there.
      const own = services().get(h.native ?? "");
      return own && this.app.logins.paidWith(here) ? own : undefined;
    } catch {
      // A harness or a model that isn't there any more is nobody's provider.
      return undefined;
    }
  }

  private inUse(): Set<string> {
    const used = new Set<string>();
    const hostOf = (id: string | undefined) => this.app.hosts.known(id);
    const add = (w: { harness: string; model?: string; projectId: string; hostId?: string }) => { const p = this.serving(w); if (p) used.add(p.id); };
    // One that is put away is out of everything, and a schedule that is switched off runs nothing.
    for (const w of this.app.store.workspaces.all()) if (!w.archivedAt) add(w);
    for (const s of this.app.store.schedules.all()) if (s.enabled) add({ ...s, hostId: hostOf(this.app.store.projects.get(s.projectId)?.defaults.host) });
    for (const p of this.app.store.projects.all()) {
      const hostId = hostOf(p.defaults.host);
      add({ ...p.defaults, projectId: p.id, hostId });
      const crew = crewOf(p);
      add({ harness: crew.harness, model: crew.model, projectId: p.id, hostId });
      for (const [harness, model] of Object.entries(crew.models ?? {})) add({ harness, model, projectId: p.id, hostId: hostOf(crew.hosts[0]) });
    }
    return used;
  }

  /** What the service is asked with: its account where that is what tells, else a key. None when there is neither. */
  private loginFor(p: Provider, with_: "account" | "key" | "either"): Login | undefined {
    const stored = this.app.logins.store.get(p.id);
    const key = this.app.secrets.list()
      .filter((s) => p.keys?.includes(s.name))
      .sort((a, b) => Number(a.scope !== "all") - Number(b.scope !== "all"))
      .map((s) => this.app.secrets.get(s.scope, s.name))
      .find(Boolean);
    // With both, it is the one in use that is asked about. One that a person keeps for git alone isn't asked about.
    const account = stored && !(stored.gitOnly && forGitOnly(p)) && (stored.use === "login" || !key) && (stored.token || stored.files);
    if (account && with_ !== "key") return { token: stored.token, files: stored.files };
    return key && with_ !== "account" ? { key } : undefined;
  }

  private canAsk(id: string): boolean {
    const p = services().get(id);
    return !!p && !!ASKS[id] && !!this.loginFor(p, ASKS[id]!.with);
  }

  // ── Asking ─────────────────────────────────────────────────────────────

  private fresh(id: string): Known {
    return { id, windows: [], at: 0, nextAt: 0, every: EVERY };
  }

  private view(k: Known, inUse: boolean): ProviderUsage {
    const now = Date.now();
    const seen = k.seen && (!k.seen.until || k.seen.until > now) ? k.seen : undefined;
    const told = this.toldBy(k, now);
    // The service's own word goes first, for as long as it gives it.
    const said = told ? { ...told, ...spent(told.windows) } : k;
    // A service that says when the limit ends is believed only until then.
    const limited = said.limited === true && (said.limitedUntil === undefined || said.limitedUntil > now);
    const until = limited ? said.limitedUntil : seen?.until;
    const by = told ? "agent" : "service";
    // That it refuses the login is no trouble while agents tell.
    const problem = told && k.refused ? undefined : k.problem;
    const bias = this.biases.get(k.id);
    return {
      provider: k.id,
      ...(bias ? { bias } : {}),
      windows: said.windows,
      ...(limited || seen ? { limited: true, limitedBy: limited ? by : "seen", ...(until ? { limitedUntil: until } : {}), ...(seen ? { why: seen.why } : {}) } : {}),
      source: said.at ? by : seen ? "seen" : "unknown",
      at: said.at || seen?.at || 0,
      ...(problem ? { problem } : {}),
      inUse,
    };
  }

  /** What agents told, where that is what counts: the service said nothing itself, or can't be asked any more and said it earlier. */
  private toldBy(k: Known, now: number): Known["told"] {
    if (!k.told || k.told.at < this.signedInAt() || (k.at && !(k.problem && k.told.at > k.at))) return undefined;
    // One that has started over since is empty or not begun, and only the next answer tells which.
    const windows = k.told.windows.filter((w) => w.resetsAt! > now);
    return windows.length ? { windows, at: k.told.at } : undefined;
  }

  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const now = Date.now();
      for (const id of this.inUse()) {
        const k = this.app.store.usage.get(id);
        // Another login may be told what the last one wasn't.
        const another = !!k?.refused && (this.app.logins.store.get(id)?.at ?? 0) > k.nextAt - k.every;
        if (this.canAsk(id) && (another || now >= (k?.nextAt ?? 0))) await this.ask(id);
      }
      await this.watch();
    } finally {
      this.busy = false;
    }
  }

  private ask(id: string): Promise<void> {
    const running = this.asking.get(id);
    if (running) return running;
    const job = this.askNow(id).finally(() => this.asking.delete(id));
    this.asking.set(id, job);
    return job;
  }

  private async askNow(id: string): Promise<void> {
    const p = services().get(id)!;
    const k = this.app.store.usage.get(id) ?? this.fresh(id);
    this.asked.set(id, Date.now());
    this.app.changed();
    // Read again, since something may have been seen while the service took its time.
    const now = () => this.app.store.usage.get(id) ?? k;
    try {
      const reading = await ASKS[id]!.ask(this.loginFor(p, ASKS[id]!.with)!, addresses[id]!, p);
      this.app.store.usage.put({ ...now(), windows: reading.windows, limited: reading.limited, limitedUntil: reading.limitedUntil, at: Date.now(), problem: undefined, refused: undefined, every: EVERY, nextAt: Date.now() + EVERY });
    } catch (err) {
      // What was known stays; only how long to wait is new.
      const refused = err instanceof NoNumbers && (err.status === 401 || err.status === 403);
      const every = refused ? (now().told ? REFUSED_FOR : SLOWEST) : Math.min(SLOWEST, k.every * 2);
      const instead = refused && id === "anthropic" ? ". Its numbers come once a Claude Code agent has run on this login and got an answer" : "";
      this.app.store.usage.put({ ...now(), problem: `${p.name} ${message(err)}${instead}`, refused: refused || undefined, every, nextAt: Date.now() + every });
    }
    this.app.changed();
  }

  private see(id: string, said: { until?: number; why: string }): void {
    const k = this.app.store.usage.get(id) ?? this.fresh(id);
    const at = Date.now();
    // What is still true isn't started over by a message that says less.
    const first = k.seen && (!k.seen.until || k.seen.until > at) ? k.seen : undefined;
    this.app.store.usage.put({ ...k, seen: { at: first?.at ?? at, why: said.why, until: said.until ?? first?.until ?? at + UNSAID } });
    this.app.changed();
  }

  /** What the agents that aren't at work have on their screens. */
  private async watch(): Promise<void> {
    for (const w of this.app.workspaces.all()) {
      if (w.state !== "running" || (w.agent.state !== "idle" && w.agent.state !== "waiting")) continue;
      const p = this.serving(w);
      if (!p) continue;
      const said = await this.app.workspaces.readAgent(w.id, 20).then((text) => turnedAway(text), () => undefined);
      // The same line still on the screen is the same news, and not one to take up again after the agent worked.
      if (said && this.lines.get(w.id) !== said.why) this.see(p.id, said);
      this.lines.set(w.id, said?.why ?? "");
    }
  }
}
