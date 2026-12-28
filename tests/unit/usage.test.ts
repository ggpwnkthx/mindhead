/** Usage: what each service says, what Mindhead sees, and how often it asks. Stand-ins answer for every service. */

import { afterAll, afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { linkSync, lstatSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { paths } from "../../src/core/paths.ts";
import { createApi } from "../../src/server/api.ts";
import { addresses, turnedAway, Usage } from "../../src/core/usage.ts";
import { fullest, inWords, levelOf, limitedSays, SOURCE, usageLine, windowText } from "../../src/shared/usage.ts";
import type { ProviderUsage, WorkspaceConfig } from "../../src/shared/types.ts";
import { tempDir } from "../home.ts";

const { Controller } = await import("../../src/core/controller.ts");

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");
const real = { ...addresses };
/** Times that are always ahead of the clock of whoever runs this. */
const T0 = Math.ceil(Date.now() / MINUTE) * MINUTE;
const inHours = (h: number) => new Date(T0 + h * HOUR).toISOString();
const inSeconds = (s: number) => Math.floor((T0 + s * 1000) / 1000);
const inMs = (ms: number) => T0 + ms;

// RouterPlus's /v1/usage example, with the recent-attempt list shortened.
const ROUTERPLUS_LEDGER = { balance_usd: 0.98971, credited_usd: 1, spent_usd: 0.01029, recent_attempts: [{ model: "claude-sonnet-4-5", outcome: "completed", cost_usd: 0.00669, billing_source: "house" }] };
// Pricing documents zero cost on Pass requests but the usage reference gives no Pass billing_source.
const ROUTERPLUS_DEEPSEEK = { model: "deepseek/deepseek-v4.1-flash-1214", outcome: "completed", cost_usd: 0 };
const ROUTERPLUS_CREDITS = { label: "Credits", left: 0.98971, used: 0.01029, unit: "USD" };

/** What each service answers when it is asked, as its documentation and the harnesses' own sources have it. */
const SAYS: Record<string, () => unknown> = {
  "/anthropic": () => ({
    five_hour: { utilization: 62, resets_at: inHours(2) },
    seven_day: { utilization: 31, resets_at: inHours(72) },
    seven_day_sonnet: { utilization: 4, resets_at: inHours(72) },
    seven_day_opus: null,
    extra_usage: { is_enabled: true, monthly_limit: 5000, used_credits: 1250, utilization: 25, currency: "USD" },
  }),
  "/openai": () => ({
    plan_type: "pro",
    rate_limit: { allowed: true, limit_reached: false, primary_window: { used_percent: 42, limit_window_seconds: 18000, reset_after_seconds: 120, reset_at: inSeconds(120) }, secondary_window: { used_percent: 5, limit_window_seconds: 604800, reset_after_seconds: 43200, reset_at: inSeconds(43200) } },
    additional_rate_limits: [{ limit_name: "codex_other", metered_feature: "codex_other", rate_limit: { allowed: true, limit_reached: false, primary_window: { used_percent: 88, limit_window_seconds: 1800, reset_after_seconds: 600, reset_at: inSeconds(600) } } }],
    spend_control: { reached: false, individual_limit: { source: "workspace_spend_controls", limit: "25000", used: "8000", remaining: "17000", used_percent: 32, remaining_percent: 68, reset_after_seconds: 43200, reset_at: inSeconds(43200) } },
    credits: { has_credits: true, unlimited: false, balance: "12.50" },
    rate_limit_reset_credits: { available_count: 3 },
  }),
  "/github": () => ({
    copilot_plan: "individual_pro",
    chat_enabled: true,
    quota_reset_date: "2027-01-01",
    quota_reset_date_utc: inHours(24 * 8),
    quota_snapshots: {
      chat: { entitlement: 0, remaining: 0, percent_remaining: 100, unlimited: true, overage_permitted: false },
      completions: { entitlement: 0, remaining: 0, percent_remaining: 100, unlimited: true, overage_permitted: false },
      premium_interactions: { entitlement: 300, remaining: 120, percent_remaining: 40, unlimited: false, overage_permitted: false, overage_count: 0 },
    },
  }),
  "/openrouter": () => ({ data: { total_credits: 100.5, total_usage: 25.75 } }),
  "/deepseek": () => ({ is_available: true, balance_infos: [{ currency: "CNY", total_balance: "110.00", granted_balance: "10.00", topped_up_balance: "100.00" }] }),
  "/moonshot": () => ({ code: 0, data: { available_balance: 49.58894, voucher_balance: 46.58893, cash_balance: 3.00001 }, scode: "0x0", status: true }),
  "/minimax": () => ({
    model_remains: [{ model_name: "general", current_interval_used_percent: "8%", current_interval_total_percent: "100%", current_interval_status: 1, end_time: inMs(25 * MINUTE), remains_time: 1553506, current_weekly_used_percent: "19%", current_weekly_total_percent: "100%", current_weekly_status: 1, weekly_end_time: inMs(6 * 24 * HOUR), weekly_remains_time: 544690664 }],
    base_resp: { status_code: 0, status_msg: "success" },
  }),
  "/kimi": () => ({ usage: { limit: 1000, used: 250, reset_at: inHours(80) }, limits: [{ window: { duration: 300, timeUnit: "MINUTE" }, detail: { limit: 100, remaining: 40 } }] }),
};

/** When a service has used up what it had. */
const SPENT: Record<string, () => unknown> = {
  "/anthropic": () => ({ five_hour: { utilization: 100, resets_at: inHours(2) }, seven_day: { utilization: 44, resets_at: inHours(72) } }),
  "/openai": () => ({ plan_type: "plus", rate_limit: { allowed: false, limit_reached: true, primary_window: { used_percent: 100, limit_window_seconds: 18000, reset_after_seconds: 600, reset_at: inSeconds(600) } } }),
  "/github": () => ({ quota_reset_date_utc: inHours(24 * 8), quota_snapshots: { premium_interactions: { entitlement: 300, remaining: 0, percent_remaining: 0, unlimited: false } } }),
  "/openrouter": () => ({ data: { total_credits: 20, total_usage: 20 } }),
  "/deepseek": () => ({ is_available: false, balance_infos: [{ currency: "CNY", total_balance: "0.00" }] }),
  "/moonshot": () => ({ code: 0, data: { available_balance: 0, voucher_balance: 0, cash_balance: 0 }, status: true }),
  "/minimax": () => ({ model_remains: [{ model_name: "general", current_interval_used_percent: "100%", current_interval_status: 2, end_time: inMs(25 * MINUTE), current_weekly_used_percent: "37%", current_weekly_status: 1, weekly_end_time: inMs(6 * 24 * HOUR) }], base_resp: { status_code: 0, status_msg: "success" } }),
  "/kimi": () => ({ usage: { limit: 1000, used: 1000, reset_at: inHours(80) }, limits: [] }),
};

let app: ControllerType;
let answer: (path: string, req: Request) => Response;
const asked: { method: string; path: string; auth: string | null; beta: string | null; account: string | null }[] = [];
/** Let "look now" ask again. */
const later = () => (app.usage as any).asked.clear();

const workspace = (id: string, harness: string, model?: string): WorkspaceConfig => ({
  id, name: id, projectId: "p", hostId: "local", harness, model, branch: "main", base: "main", nested: false,
  egress: { mode: "open", allow: [] }, limits: { pids: 4096 }, image: "", createdAt: 1,
});

const project = (id: string, harness = "claude", model?: string) =>
  app.store.projects.put({ id, name: id, source: `/tmp/${id}`, defaultBranch: "main", defaults: { host: "local", harness, model, nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 4096 } }, publish: "ask" });

/** A login or a key for every service that tells. */
function signedIn(): void {
  const login = (id: string, more: object) => app.logins.store.put({ id, name: id, provider: id, at: 1, use: "login", ...more });
  login("anthropic", { token: "sk-ant-oat01-account" });
  login("openai", { files: { ".codex/auth.json": b64({ tokens: { access_token: "access-1", account_id: "account-1", refresh_token: "refresh-1" } }) } });
  login("github", { token: "gho_login" });
  for (const [name, key] of [["OPENROUTER_API_KEY", "or-key"], ["DEEPSEEK_API_KEY", "ds-key"], ["MOONSHOT_API_KEY", "ms-key"], ["MINIMAX_API_KEY", "mm-key"], ["KIMI_API_KEY", "kimi-key"]] as const) app.secrets.set("all", name, key);
}

const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
  const path = new URL(req.url).pathname;
  asked.push({ method: req.method, path, auth: req.headers.get("authorization"), beta: req.headers.get("anthropic-beta"), account: req.headers.get("chatgpt-account-id") });
  return answer(path, req);
} });
for (const id of Object.keys(addresses)) addresses[id] = `${server.url}/${id}`;
afterAll(() => { server.stop(true); Object.assign(addresses, real); });

beforeEach(() => {
  for (const file of [paths.secretsFile(), paths.loginsFile(), paths.database()]) rmSync(file, { force: true });
  asked.length = 0;
  answer = (path) => Response.json((SAYS[path] ?? (() => ({})))());
  app = new Controller();
});

afterEach(() => {
  app.store.close();
  // Whatever happened: Mindhead only ever asks, and never sends a service anything to answer.
  expect(asked.filter((a) => a.method !== "GET")).toEqual([]);
  // A test that made the clock stand still leaves it as it was.
  setSystemTime();
});

const usage = (id: string): ProviderUsage => app.usage.all().find((u) => u.provider === id)!;
const tick = () => (app.usage as any).tick();
const between = (a: number, b: number) => (n: number | undefined) => { expect(n).toBeGreaterThan(a); expect(n).toBeLessThan(b); };

test("usage preferences survive a restart, reject bad input and clear without changing other settings", () => {
  const file = paths.configFile();
  const original = readFileSync(file);
  const api = createApi(app);
  const saved = () => JSON.parse(readFileSync(file, "utf8"));
  const other = { allow: ["example.org"], build: { network: "host" } };
  try {
    const ignored = { mygw: "more", opnai: "less", github: "never" };
    writeFileSync(file, JSON.stringify({ ...other, usageBias: { ...ignored, openai: "less" } }));
    expect(new Usage(app).all().map((u) => [u.provider, u.bias])).toEqual([["openai", "less"]]);
    api["usage.bias"]({ provider: "anthropic", bias: "more" });
    expect(saved()).toEqual({ ...other, usageBias: { ...ignored, openai: "less", anthropic: "more" } });
    expect(app.usage.all().map((u) => u.provider)).toEqual(["openai", "anthropic"]);
    expect(new Usage(app).all()).toEqual(app.usage.all());
    expect(usage("anthropic").bias).toBe("more");
    expect(() => api["usage.bias"]({ provider: "nobody", bias: "less" })).toThrow("no provider");
    expect(() => api["usage.bias"]({ provider: "openai", bias: "always" as never })).toThrow("less, more or none");
    expect(usage("openai").bias).toBe("less");
    api["usage.bias"]({ provider: "openai", bias: "none" });
    expect(saved().usageBias).toEqual({ ...ignored, anthropic: "more" });
    api["usage.bias"]({ provider: "github", bias: "less" });
    api["usage.resetBias"]();
    expect(saved()).toEqual(other);
    expect(new Usage(app).all()).toEqual([]);
    expect(app.usage.all()).toEqual([]);
  } finally {
    writeFileSync(file, original);
  }
});

test("saving a usage bias atomically replaces the target of a linked config", () => {
  const file = paths.configFile();
  const original = readFileSync(file, "utf8");
  const dir = tempDir("dotfiles-");
  const target = join(dir, "config.json");
  const previous = join(dir, "previous.json");
  const link = relative(paths.config(), target);
  writeFileSync(target, original);
  linkSync(target, previous);
  try {
    rmSync(file);
    symlinkSync(link, file);
    app.usage.setBias({ provider: "openai", bias: "more" });
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect(readlinkSync(file)).toBe(link);
    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({ ...JSON.parse(original), usageBias: { openai: "more" } });
    expect(readFileSync(previous, "utf8")).toBe(original);
  } finally {
    rmSync(file, { force: true });
    writeFileSync(file, original);
    rmSync(dir, { force: true, recursive: true });
  }
});

test("deleting a service clears its saved usage bias, including when it is added back", async () => {
  const file = paths.configFile();
  const original = readFileSync(file, "utf8");
  const api = createApi(app);
  const service = { name: "My gateway", speaks: "chat" as const, url: "https://gw.example/v1", models: ["model"], key: "test-key" };
  try {
    const { id } = await api["service.put"](service);
    api["usage.bias"]({ provider: id, bias: "less" });
    expect(usage(id).bias).toBe("less");
    expect(JSON.parse(readFileSync(file, "utf8")).usageBias).toEqual({ [id]: "less" });
    api["service.delete"]({ id });
    expect(app.usage.all()).toEqual([]);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(JSON.parse(original));
    expect((await api["service.put"](service)).id).toBe(id);
    expect(app.usage.all()).toEqual([]);
    expect(new Usage(app).all()).toEqual([]);
    api["service.delete"]({ id });
  } finally {
    writeFileSync(file, original);
  }
});

test("every service that tells is read in its own words", async () => {
  signedIn();
  project("p");
  await app.usage.refresh();

  expect(usage("anthropic").windows).toEqual([
    { label: "5-hour limit", usedPercent: 62, resetsAt: Date.parse(inHours(2)) },
    { label: "Weekly limit", usedPercent: 31, resetsAt: Date.parse(inHours(72)) },
    { label: "Weekly limit, Sonnet", usedPercent: 4, resetsAt: Date.parse(inHours(72)) },
    { label: "Extra usage", usedPercent: 25, used: 12.5, limit: 50, unit: "USD" },
  ]);
  expect([usage("anthropic").source, usage("anthropic").limited, usage("anthropic").inUse]).toEqual(["service", undefined, true]);

  expect(usage("openai").windows).toEqual([
    { label: "5-hour limit", usedPercent: 42, resetsAt: inSeconds(120) * 1000 },
    { label: "Weekly limit", usedPercent: 5, resetsAt: inSeconds(43200) * 1000 },
    { label: "codex other 30-minute limit", usedPercent: 88, resetsAt: inSeconds(600) * 1000 },
    { label: "Spending limit", usedPercent: 32, used: 8000, limit: 25000, unit: "credits", resetsAt: inSeconds(43200) * 1000 },
    { label: "Credits", left: 12.5, unit: "credits" },
  ]);

  expect(usage("github").windows).toEqual([{ label: "Premium requests", usedPercent: 60, used: 180, limit: 300, unit: "requests", resetsAt: Date.parse(inHours(24 * 8)) }]);

  expect(usage("openrouter").windows).toEqual([{ label: "Credits", usedPercent: (25.75 / 100.5) * 100, used: 25.75, limit: 100.5, unit: "USD" }]);
  expect(usage("deepseek").windows).toEqual([{ label: "Balance (CNY)", left: 110, unit: "CNY" }]);
  expect(usage("moonshot").windows).toEqual([{ label: "Balance", left: 49.58894, unit: "USD" }]);
  expect(usage("minimax").windows).toEqual([
    { label: "5-hour limit", usedPercent: 8, resetsAt: inMs(25 * MINUTE) },
    { label: "Weekly limit", usedPercent: 19, resetsAt: inMs(6 * 24 * HOUR) },
  ]);
  expect(usage("kimi").windows).toEqual([
    { label: "Weekly limit", usedPercent: 25, used: 250, limit: 1000, resetsAt: Date.parse(inHours(80)) },
    { label: "5-hour limit", usedPercent: 60, used: 60, limit: 100 },
  ]);

  // What each is asked with: the login it has, never the part that renews it.
  expect(asked.map((a) => [a.path, a.auth])).toEqual([
    ["/anthropic", "Bearer sk-ant-oat01-account"], ["/openai", "Bearer access-1"], ["/github", "Bearer gho_login"],
    ["/openrouter", "Bearer or-key"], ["/deepseek", "Bearer ds-key"], ["/moonshot", "Bearer ms-key"], ["/minimax", "Bearer mm-key"], ["/kimi", "Bearer kimi-key"],
  ]);
  expect([asked[0]!.beta, asked[1]!.account]).toEqual(["oauth-2025-04-20", "account-1"]);
  expect(JSON.stringify(asked)).not.toContain("refresh-1");
  // The login itself is as it was.
  expect(JSON.parse(Buffer.from(app.logins.store.get("openai")!.files![".codex/auth.json"]!, "base64").toString()).tokens.refresh_token).toBe("refresh-1");
});

test("a service that has used up a window says so, with when it starts over", async () => {
  signedIn();
  answer = (path) => Response.json((SPENT[path] ?? (() => ({})))());
  await app.usage.refresh();
  for (const id of ["anthropic", "openai", "github", "openrouter", "deepseek", "moonshot", "minimax", "kimi"]) expect([id, usage(id).limited, usage(id).limitedBy]).toEqual([id, true, "service"]);
  for (const id of ["anthropic", "openai", "github", "minimax", "kimi"]) between(Date.now() + MINUTE, Date.now() + 9 * 24 * HOUR)(usage(id).limitedUntil);
  // What has no end to tell is simply limited.
  for (const id of ["openrouter", "deepseek", "moonshot"]) expect(usage(id).limitedUntil).toBeUndefined();
  expect(levelOf(usage("anthropic"))).toBe("limited");
  // A limit whose time has passed is no limit, though the window still reads as full until the service is asked again.
  (app.store.usage.get("anthropic") as any).limitedUntil = Date.now() - 1;
  expect([usage("anthropic").limited, levelOf(usage("anthropic"))]).toEqual([undefined, "near"]);
});

test.each([
  { name: "a pass without prepaid credit", ledger: { balance_usd: 0, credited_usd: 0, spent_usd: 0, recent_attempts: [ROUTERPLUS_DEEPSEEK] }, windows: [] },
  { name: "prepaid credits alone", ledger: ROUTERPLUS_LEDGER, windows: [ROUTERPLUS_CREDITS] },
  // The documented shape is the same if the organization uses a pass alongside prepaid credit.
  { name: "both a pass and prepaid credits", ledger: { ...ROUTERPLUS_LEDGER, recent_attempts: [ROUTERPLUS_DEEPSEEK, ...ROUTERPLUS_LEDGER.recent_attempts] }, windows: [ROUTERPLUS_CREDITS] },
  { name: "a scoped key without ledger access", ledger: { balance_usd: null, credited_usd: null, spent_usd: null, recent_attempts: [] }, windows: [] },
  { name: "prepaid credits spent down to zero", ledger: { balance_usd: 0, credited_usd: 1, spent_usd: 1, recent_attempts: [] }, windows: [{ label: "Credits", left: 0, used: 1, unit: "USD" }] },
])("RouterPlus reads the ledger for $name", async ({ ledger, windows }) => {
  app.secrets.set("all", "TM_API_KEY", "tm_vk_example");
  answer = () => Response.json(ledger);
  expect((await app.usage.refresh("routerplus")).asked).toEqual(["routerplus"]);
  expect(real.routerplus).toBe("https://api.routerplus.com/v1/usage");
  expect(asked).toEqual([{ method: "GET", path: "/routerplus", auth: "Bearer tm_vk_example", account: null, beta: null }]);
  const result = usage("routerplus");
  expect(result).toMatchObject({ windows, source: "service" });
  expect(result.problem).toBeUndefined();
  expect(result.limited).toBeUndefined();
  expect(levelOf(result)).toBe(windows.length ? "balance" : "unknown");
});

test("RouterPlus reports a refused key and keeps the last credit reading on an unexpected reply", async () => {
  app.secrets.set("all", "TM_API_KEY", "tm_vk_example");
  answer = () => Response.json({ error: { code: "auth", message: "missing or invalid API key", type: "invalid_request_error", metadata: { error_type: "auth", origin: "authorization", retryable: false } } }, { status: 401 });
  await app.usage.refresh("routerplus");
  expect(usage("routerplus")).toMatchObject({ source: "unknown", windows: [], problem: "RouterPlus doesn't accept the login" });
  expect(app.store.usage.get("routerplus")?.refused).toBe(true);

  later();
  answer = () => Response.json(ROUTERPLUS_LEDGER);
  await app.usage.refresh("routerplus");
  expect(usageLine(usage("routerplus"))).toBe("Credits $0.99 left, $0.01 spent in total; not limited");

  later();
  // The CLI's own-key spend shape gives no credit ledger.
  answer = () => Response.json({ data: { usage: 3.12, limit: 25, limit_reset: "monthly" } });
  await app.usage.refresh("routerplus");
  expect(usage("routerplus")).toMatchObject({ source: "service", windows: [ROUTERPLUS_CREDITS], problem: "RouterPlus returned an unexpected credit ledger" });
  expect(app.store.usage.get("routerplus")?.refused).toBeUndefined();
});

test("RouterPlus spend cap refusals mark usage limited until the reset shown by the agent", async () => {
  setSystemTime(T0);
  app.secrets.set("all", "TM_API_KEY", "tm_vk_example");
  app.store.workspaces.put(workspace("rp", "opencode", "routerplus/deepseek/deepseek-v4.1-flash-1214"));
  answer = () => Response.json(ROUTERPLUS_LEDGER);
  await app.usage.refresh("routerplus");

  const refusal = `org monthly cap exceeded; resets ${inHours(24)}`;
  app.usage.watched("rp", { state: "waiting", message: refusal, since: T0 });
  expect(usage("routerplus")).toMatchObject({ limited: true, limitedBy: "seen", limitedUntil: inMs(24 * HOUR), why: refusal, windows: [ROUTERPLUS_CREDITS] });
  expect(turnedAway(`key spend limit reached\nx-tm-cap-reset: ${inHours(24)}`)?.until).toBe(inMs(24 * HOUR));
  expect(turnedAway("spend_cap_reached")).toEqual({ why: "spend_cap_reached" });
  expect(turnedAway("429")?.why).toBe("429");

  setSystemTime(inMs(24 * HOUR));
  expect(usage("routerplus").limited).toBeUndefined();
});

test("what a service says in its own way is still a number", async () => {
  signedIn();
  answer = (path) => {
    if (path === "/anthropic") return Response.json({ five_hour: { utilization: 100, resets_at: inHours(2) }, seven_day: { utilization: 83.5, resets_at: null }, extra_usage: { is_enabled: false, monthly_limit: null, used_credits: 0, utilization: 0 } });
    if (path === "/openai") return Response.json({ rate_limit: { allowed: true, limit_reached: false, primary_window: { used_percent: 12, limit_window_seconds: 3600, reset_at: inSeconds(120) }, secondary_window: null }, credits: { has_credits: false, unlimited: false, balance: null } });
    if (path === "/minimax") return Response.json({ model_remains: [{ model_name: "general", current_interval_used_percent: "100%", current_interval_status: 3, end_time: inMs(25 * MINUTE), current_weekly_used_percent: "37%", current_weekly_status: 1, weekly_end_time: inMs(6 * 24 * HOUR) }], base_resp: { status_code: 0, status_msg: "success" } });
    if (path === "/kimi") return Response.json({ usage: { limit: 500, remaining: 100 }, limits: [{ name: "burst", detail: { limit: 20, used: 19 } }, { window: { duration: 1, timeUnit: "DAY" }, detail: { limit: 1000, used: 100 } }] });
    return Response.json((SAYS[path] ?? (() => ({})))());
  };
  await app.usage.refresh();
  expect(usage("anthropic").windows).toEqual([{ label: "5-hour limit", usedPercent: 100, resetsAt: Date.parse(inHours(2)) }, { label: "Weekly limit", usedPercent: 83.5 }]);
  expect(usage("openai").windows).toEqual([{ label: "1-hour limit", usedPercent: 12, resetsAt: inSeconds(120) * 1000 }]);
  // No 5-hour limit on this plan, and 37% of the week.
  expect(usage("minimax").windows).toEqual([{ label: "Weekly limit", usedPercent: 37, resetsAt: inMs(6 * 24 * HOUR) }]);
  expect(usage("kimi").windows).toEqual([{ label: "Weekly limit", usedPercent: 80, used: 400, limit: 500 }, { label: "burst", usedPercent: 95, used: 19, limit: 20 }, { label: "1-day limit", usedPercent: 10, used: 100, limit: 1000 }]);
  expect(levelOf(usage("minimax"))).toBe("ok");
  expect(levelOf(usage("kimi"))).toBe("near");
});

test("a service that doesn't tell leaves it at that, and what was known stays", async () => {
  signedIn();
  answer = (path) => (path === "/anthropic" ? new Response("", { status: 403 }) : Response.json((SAYS[path] ?? (() => ({})))()));
  await app.usage.refresh();
  expect(usage("anthropic")).toMatchObject({ source: "unknown", windows: [], problem: "Anthropic doesn't tell this login. Its numbers come once a Claude Code agent has run on this login and got an answer" });
  expect(usage("openai").problem).toBeUndefined();

  // A login that isn't accepted is told from one that can't be reached.
  later();
  answer = (path) => (path === "/anthropic" ? new Response("", { status: 401 }) : Response.json((SAYS[path] ?? (() => ({})))()));
  await app.usage.refresh("anthropic");
  expect(usage("anthropic").problem).toStartWith("Anthropic doesn't accept the login. ");

  const before = usage("openai");
  later();
  answer = (path) => (path === "/openai" ? new Response("", { status: 500 }) : Response.json((SAYS[path] ?? (() => ({})))()));
  await app.usage.refresh("openai");
  expect(usage("openai")).toMatchObject({ windows: before.windows, at: before.at, problem: "OpenAI answered 500" });

  // What it said is still there after a restart.
  const again = new Controller();
  expect(again.usage.all().find((u) => u.provider === "openai")).toMatchObject({ windows: before.windows, source: "service", problem: "OpenAI answered 500" });
  again.store.close();
});

/** What Claude Code gives its status line, as 2.1.358 was seen to: percent, and seconds since 1970. */
const plan = (five: unknown = 29, week: unknown = 7) => ({ five_hour: { used_percentage: five, resets_at: inSeconds(7200) }, seven_day: { used_percentage: week, resets_at: inSeconds(259200) } });
const PLAN = [{ label: "5-hour limit", usedPercent: 29, resetsAt: inSeconds(7200) * 1000 }, { label: "Weekly limit", usedPercent: 7, resetsAt: inSeconds(259200) * 1000 }];
const tell = (id: string, limits: unknown, age: unknown = 0) => app.usage.reported(id, { limits, age });
/** A login made with `claude setup-token`: the usage address refuses it. */
const refuses = (status = 403) => { answer = (path) => (path === "/anthropic" ? new Response("", { status }) : Response.json((SAYS[path] ?? (() => ({})))())); };
const waits = () => (app.store.usage.get("anthropic")!.nextAt - Date.now()) / MINUTE;

test("Claude Code in a workspace tells how much of its plan is used", async () => {
  setSystemTime(T0);
  signedIn();
  app.store.workspaces.put(workspace("w1", "claude"));
  tell("w1", plan());
  expect(usage("anthropic")).toEqual({ provider: "anthropic", source: "agent", at: T0, inUse: true, windows: PLAN });
  expect([SOURCE[usage("anthropic").source], levelOf(usage("anthropic")), usageLine(usage("anthropic"))]).toEqual(["told by Claude Code", "ok", "5-hour limit 29% (starts over in 2h), Weekly limit 7% (starts over in 3d); not limited"]);
  // It was told without anything being asked.
  expect(asked).toEqual([]);

  // What was told while no controller was there counts from then, and doesn't replace what is newer.
  tell("w1", plan(20), 10 * MINUTE);
  expect(usage("anthropic")).toMatchObject({ at: T0, windows: PLAN });
  setSystemTime(T0 + 30 * MINUTE);
  tell("w1", plan(40), 10 * MINUTE);
  expect(usage("anthropic").at).toBe(T0 + 20 * MINUTE);
  expect(usage("anthropic").windows[0]!.usedPercent).toBe(40);

  // A window that has started over is no longer known; the week still is.
  setSystemTime(T0 + 3 * HOUR);
  expect(usage("anthropic").windows).toEqual([PLAN[1]!]);
});

test("only an agent on the account that is signed in tells about it", async () => {
  signedIn();
  app.store.workspaces.put(workspace("elsewhere", "claude", "minimax/MiniMax-M4"));
  app.store.workspaces.put(workspace("other", "codex"));
  app.store.workspaces.put(workspace("w1", "claude"));
  const nothing = () => expect(app.store.usage.all()).toEqual([]);
  tell("elsewhere", plan());
  tell("other", plan());
  tell("nobody", plan());
  nothing();
  // A gateway of the project's own goes before the account.
  for (const name of ["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK"]) {
    app.secrets.set("p", name, "https://proxy.example");
    tell("w1", plan());
    nothing();
    app.secrets.delete("p", name);
  }
  // So does a key for just this project, and the key for all when that is the one in use.
  app.secrets.set("p", "ANTHROPIC_API_KEY", "sk-ant-api-key");
  tell("w1", plan());
  nothing();
  app.secrets.delete("p", "ANTHROPIC_API_KEY");
  app.secrets.set("all", "ANTHROPIC_API_KEY", "sk-ant-api-key");
  app.logins.store.put({ ...app.logins.store.get("anthropic")!, use: "key" });
  tell("w1", plan());
  nothing();
  // With the account in use, the key for all doesn't matter.
  app.logins.store.put({ ...app.logins.store.get("anthropic")!, use: "login" });
  tell("w1", plan());
  expect(usage("anthropic").source).toBe("agent");

  // After signing in again, what was told before may be another plan's, and so is what an agent from before tells.
  const at = Date.now() + 1000;
  app.store.workspaces.put({ ...workspace("w1", "claude"), agentStart: { at: at - 5000, fresh: false } });
  app.logins.store.put({ ...app.logins.store.get("anthropic")!, at });
  setSystemTime(at + 1000);
  expect(usage("anthropic").source).toBe("unknown");
  tell("w1", plan());
  expect(usage("anthropic").source).toBe("unknown");
  app.store.workspaces.put({ ...workspace("w1", "claude"), agentStart: { at: at + 500, fresh: false } });
  tell("w1", plan());
  expect(usage("anthropic").source).toBe("agent");
});

test("what a workspace tells is taken only as far as it can be true", async () => {
  setSystemTime(T0);
  signedIn();
  app.store.workspaces.put(workspace("w1", "claude"));
  for (const told of [undefined, null, "x", 7, [], {}, { limits: plan() }, { limits: plan(), age: -1 }, { limits: plan(), age: NaN }, { limits: plan(), age: "0" }]) app.usage.reported("w1", told);
  for (const limits of [null, "full", [], { five_hour: null, seven_day: "100%" }, plan("29", "7"), plan(NaN, Infinity), plan({}, [50])]) tell("w1", limits);
  for (const resets_at of [undefined, null, "1798269600", NaN, Infinity, -5, inSeconds(-60)]) tell("w1", { five_hour: { used_percentage: 100, resets_at } });
  expect(app.store.usage.all()).toEqual([]);

  tell("w1", { five_hour: { used_percentage: -20, resets_at: 1e300, note: "\x1b[31m" }, seven_day: { used_percentage: 1e300, resets_at: inSeconds(3600) }, "<b>": { used_percentage: 5, resets_at: inSeconds(60) }, spend_limit: { used_percentage: 5, resets_at: inSeconds(60) } });
  expect(usage("anthropic").windows).toEqual([{ label: "5-hour limit", usedPercent: 0, resetsAt: T0 + 5 * HOUR }, { label: "Weekly limit", usedPercent: 100, resetsAt: inSeconds(3600) * 1000 }]);
  expect(JSON.stringify(app.store.usage.all())).not.toMatch(/note|<b>|spend/);
});

test("a window that is full by what Claude Code tells limits until it starts over", async () => {
  setSystemTime(T0);
  signedIn();
  app.store.workspaces.put(workspace("w1", "claude"));
  tell("w1", plan(100, 60));
  expect(usage("anthropic")).toMatchObject({ source: "agent", limited: true, limitedBy: "agent", limitedUntil: inSeconds(7200) * 1000 });
  expect([limitedSays(usage("anthropic")), levelOf(usage("anthropic"))]).toEqual(["Claude Code says", "limited"]);
  setSystemTime(inSeconds(7200) * 1000);
  expect([usage("anthropic").limited, levelOf(usage("anthropic"))]).toEqual([undefined, "ok"]);
  // With both full, the week still counts when the five hours are over.
  setSystemTime(T0);
  tell("w1", plan(100, 100));
  setSystemTime(inSeconds(7200) * 1000);
  expect(usage("anthropic")).toMatchObject({ limited: true, limitedUntil: inSeconds(259200) * 1000 });
});

test("that the usage address refuses the login is no problem while agents tell", async () => {
  for (const status of [401, 403]) {
    setSystemTime(T0);
    app.store.usage.delete("anthropic");
    asked.length = 0;
    later();
    signedIn();
    app.store.workspaces.put(workspace("w1", "claude"));
    refuses(status);
    await tick();
    // Until one has told, it says where the numbers will come from.
    expect(usage("anthropic")).toMatchObject({ source: "unknown", windows: [] });
    expect(usage("anthropic").problem).toEndWith("Its numbers come once a Claude Code agent has run on this login and got an answer");
    expect(waits()).toBe(60);
    tell("w1", plan());
    expect(usage("anthropic")).toEqual({ provider: "anthropic", source: "agent", at: T0, inUse: true, windows: PLAN });
    // From then on it is asked once a day.
    expect(waits()).toBe(24 * 60);
    setSystemTime(T0 + 23 * HOUR);
    await tick();
    expect(asked.filter((a) => a.path === "/anthropic")).toHaveLength(1);
    setSystemTime(T0 + 24 * HOUR);
    await tick();
    expect(asked.filter((a) => a.path === "/anthropic")).toHaveLength(2);
    expect([waits(), usage("anthropic").source, usage("anthropic").problem]).toEqual([24 * 60, "agent", undefined]);
    // Another login is tried at once.
    app.logins.store.put({ ...app.logins.store.get("anthropic")!, at: T0 + 25 * HOUR });
    setSystemTime(T0 + 25 * HOUR + MINUTE);
    await tick();
    expect(asked.filter((a) => a.path === "/anthropic")).toHaveLength(3);
  }
});

test("what the usage address says goes before what agents tell", async () => {
  setSystemTime(T0);
  signedIn();
  app.store.workspaces.put(workspace("w1", "claude"));
  tell("w1", plan(100));
  await app.usage.refresh("anthropic");
  expect(usage("anthropic")).toMatchObject({ source: "service", windows: [{ usedPercent: 62 }, { usedPercent: 31 }, { usedPercent: 4 }, { usedPercent: 25 }] });
  expect(usage("anthropic").limited).toBeUndefined();
  setSystemTime(T0 + MINUTE);
  tell("w1", plan());
  expect([usage("anthropic").source, usage("anthropic").at]).toEqual(["service", T0]);
  // Once it doesn't tell any more, the agents' newer numbers count.
  later();
  refuses();
  await app.usage.refresh("anthropic");
  expect(usage("anthropic")).toMatchObject({ source: "agent", at: T0 + MINUTE, windows: PLAN });
});

test("a login that is for git only isn't asked about, and a key still is", async () => {
  signedIn();
  app.logins.store.put({ ...app.logins.store.get("github")!, gitOnly: true });
  await app.usage.refresh();
  expect(asked.filter((a) => a.path === "/github")).toEqual([]);
  expect(app.usage.all().find((u) => u.provider === "github")).toBeUndefined();

  // A token of its own is not the login, and is asked about as before.
  app.secrets.set("all", "COPILOT_GITHUB_TOKEN", "copilot-token");
  await app.usage.refresh();
  expect(asked.filter((a) => a.path === "/github").map((a) => a.auth)).toEqual(["Bearer copilot-token"]);

  // With it on again, the login is what is asked with.
  app.logins.store.put({ ...app.logins.store.get("github")!, gitOnly: undefined });
  later();
  await app.usage.refresh();
  expect(asked.filter((a) => a.path === "/github").map((a) => a.auth)).toEqual(["Bearer copilot-token", "Bearer gho_login"]);
});

test("a key that the plan's address doesn't know says so", async () => {
  app.secrets.set("all", "MINIMAX_API_KEY", "pay-as-you-go");
  answer = (path) => (path === "/minimax" ? Response.json({ model_remains: [], base_resp: { status_code: 1003, status_msg: "key not allowed" } }) : Response.json({}));
  await app.usage.refresh();
  expect(usage("minimax")).toMatchObject({ source: "unknown", problem: "MiniMax says key not allowed (1003)" });

  // An API key has no plan to ask about, also where there is an account that isn't the one in use.
  app.logins.store.put({ id: "anthropic", name: "Anthropic", provider: "anthropic", at: 1, use: "key", token: "sk-ant-oat01-account" });
  app.secrets.set("all", "ANTHROPIC_API_KEY", "sk-ant-api-key");
  await app.usage.refresh();
  expect(asked.filter((a) => a.path === "/anthropic")).toEqual([]);
  expect(app.usage.all().find((u) => u.provider === "anthropic")).toBeUndefined();

  // Kimi's two sites don't know each other's keys; the other one is asked once.
  app.secrets.set("all", "KIMI_API_KEY", "kimi.com-key");
  answer = (path) => (path === "/kimi" ? new Response("", { status: 401 }) : Response.json({}));
  await app.usage.refresh("kimi");
  expect([usage("kimi").problem, asked.filter((a) => a.path === "/kimi").length]).toEqual(["Kimi Code doesn't accept the login", 2]);
});

test("asking is rare, only about services in use, and backs off when it goes wrong", async () => {
  // The clock stands still, so that a wait is exactly what was asked for, and half a minute can't go by between two looks.
  setSystemTime(T0);
  signedIn();
  // Nothing runs on any of them yet.
  project("q", "shell");
  await tick();
  expect(asked).toEqual([]);
  expect(app.usage.all()).toEqual([]);

  app.store.workspaces.put(workspace("w1", "claude"));
  app.store.workspaces.put(workspace("w2", "codex"));
  app.store.workspaces.put(workspace("w3", "codex", "minimax/MiniMax-M4"));
  await tick();
  expect(asked.map((a) => a.path).sort()).toEqual(["/anthropic", "/minimax", "/openai"]);
  expect(app.usage.all().map((u) => [u.provider, u.inUse]).sort()).toEqual([["anthropic", true], ["minimax", true], ["openai", true]]);

  // Not again until it is time.
  await tick();
  expect(asked).toHaveLength(3);
  expect(app.store.usage.get("anthropic")!.nextAt - app.store.usage.get("anthropic")!.at).toBeCloseTo(5 * MINUTE, -2);

  // An error doubles the wait, and a refusal waits an hour.
  answer = (path) => (path === "/anthropic" ? new Response("", { status: 500 }) : path === "/openai" ? new Response("", { status: 403 }) : Response.json((SAYS[path] ?? (() => ({})))()));
  (app.store.usage.get("anthropic") as any).nextAt = 0;
  (app.store.usage.get("openai") as any).nextAt = 0;
  await tick();
  const waits = [app.store.usage.get("anthropic")!, app.store.usage.get("openai")!, app.store.usage.get("minimax")!].map((k) => k.nextAt - Date.now());
  expect(waits).toEqual([10 * MINUTE, 60 * MINUTE, 5 * MINUTE]);
  expect(asked).toHaveLength(5);

  // "Look now" asks at once, but not twice in half a minute.
  await app.usage.refresh("openai");
  expect(asked.filter((a) => a.path === "/openai")).toHaveLength(2);
  await app.usage.refresh("openai");
  expect(asked.filter((a) => a.path === "/openai")).toHaveLength(2);
  await app.usage.refresh("openrouter");
  expect(asked.filter((a) => a.path === "/openrouter")).toHaveLength(1);
  await expect(app.usage.refresh("nobody")).rejects.toThrow('there is no provider "nobody"');
});

test("refresh returns the services it asked and when it can ask the others again", async () => {
  setSystemTime(T0);
  app.secrets.set("all", "OPENROUTER_API_KEY", "or-key");
  expect(await app.usage.refresh("openrouter")).toEqual({
    asked: ["openrouter"], skipped: [], usage: [usage("openrouter")],
  });

  app.secrets.set("all", "DEEPSEEK_API_KEY", "ds-key");
  setSystemTime(T0 + 10_000);
  expect(app.usage.refreshTimes()).toEqual({ openrouter: T0 + 30_000, deepseek: 0 });
  const some = await app.usage.refresh();
  expect(some.asked).toEqual(["deepseek"]);
  expect(some.skipped).toEqual([{ provider: "openrouter", until: T0 + 30_000 }]);
  expect(await app.usage.refresh("openrouter")).toEqual({
    asked: [], skipped: some.skipped, usage: app.usage.all(),
  });

  setSystemTime(T0 + 30_000);
  expect((await app.usage.refresh("openrouter")).asked).toEqual(["openrouter"]);
  expect(asked.map((a) => a.path)).toEqual(["/openrouter", "/deepseek", "/openrouter"]);
});

test("an archived workspace and a schedule that is switched off are not in use, and aren't asked about", async () => {
  signedIn();
  project("p", "shell");
  app.store.workspaces.put({ ...workspace("w1", "claude"), archivedAt: Date.now() });
  app.store.workspaces.put(workspace("w2", "codex"));
  app.store.schedules.put({ id: "s1", name: "off", projectId: "p", harness: "opencode", model: "openrouter/x", prompt: "x", cron: "0 6 * * *", enabled: false });
  app.store.schedules.put({ id: "s2", name: "on", projectId: "p", harness: "opencode", model: "deepseek/x", prompt: "x", cron: "0 6 * * *", enabled: true });
  await tick();
  expect(asked.map((a) => a.path).sort()).toEqual(["/deepseek", "/openai"]);
  expect(app.usage.all().map((u) => [u.provider, u.inUse]).sort()).toEqual([["deepseek", true], ["openai", true]]);
});

test("what an agent says when it is turned away", () => {
  const now = Date.parse("2026-12-24T10:00:00Z");
  const at = (text: string) => turnedAway(text, now)?.until;
  expect(turnedAway("All good.\nNothing to see here.", now)).toBeUndefined();
  expect(turnedAway("Error: 429 Too Many Requests", now)).toEqual({ why: "Error: 429 Too Many Requests" });
  expect(turnedAway("It hit a rate limit", now)).toEqual({ why: "It hit a rate limit" });
  expect(turnedAway("The account has a billing problem", now)?.why).toBe("The account has a billing problem");
  expect(turnedAway("Its sign-in or key was refused", now)).toBeUndefined();
  // The time is on the next line.
  expect(turnedAway("Claude usage limit reached.\nYour limit will reset at 1pm (Europe/Berlin)", now)).toEqual({ why: "Claude usage limit reached.", until: Date.parse("2026-12-24T12:00:00Z") });
  expect(at("You've hit your usage limit. Try again in 4 hours 12 minutes.")).toBe(now + (4 * 60 + 12) * MINUTE);
  expect(at("Rate limit reached for gpt-5 in organization org-x on tokens per min (TPM): Limit 30000, Used 30000. Please try again in 6ms.")).toBe(now + 6);
  expect(at("rate_limit: rejected (resets_at=1795000000)")).toBe(1795000000_000);
  expect(at("quota exceeded, retry after 90 seconds")).toBe(now + 90_000);
  expect(at("You have exhausted your capacity on this model. Try again at 10:30")).toBe(Date.parse("2026-12-24T10:30:00Z"));
  // Later that day, when the hour has passed there.
  expect(at("Claude usage limit reached. Your limit will reset at 9am (Europe/Berlin)")).toBe(Date.parse("2026-12-25T08:00:00Z"));
  // The latest one is the one that counts.
  expect(turnedAway("429 Too Many Requests\nworking\nError: insufficient_quota", now)?.why).toBe("Error: insufficient_quota");
  // What is shown is plain: a workspace can't put control characters into the window or the terminal with it.
  expect(turnedAway("Error: 429 Too Many Requests\x1b]0;title\x07\u0007 try again\u202e", now)?.why).toBe("Error: 429 Too Many Requests]0;title try again");
});

test("what Mindhead sees is kept apart, and ends when the agent gets through", async () => {
  signedIn();
  // Neither service tells, so all there is is what Mindhead sees.
  answer = () => new Response("", { status: 403 });
  // With the workspaces there before it starts, as they are for the controller that made them.
  app.store.workspaces.put(workspace("w1", "claude"));
  app.store.workspaces.put(workspace("w2", "opencode", "openrouter/x"));
  app.store.close();
  app = new Controller();
  const agent = (state: string, message?: string, since = Date.now()) => ({ state, message, since }) as any;

  app.usage.watched("w1", agent("waiting", "It hit a rate limit\x1b[31m"));
  expect(usage("anthropic")).toMatchObject({ source: "seen", limited: true, limitedBy: "seen", why: "It hit a rate limit[31m" });
  between(Date.now() + 14 * MINUTE, Date.now() + 16 * MINUTE)(usage("anthropic").limitedUntil);
  expect(levelOf(usage("anthropic"))).toBe("limited");

  // What the screen says is more than the hook did.
  const screen = "Claude usage limit reached. Your limit will reset at 11pm";
  (app.workspaces as any).update("w1", { state: "running", agent: agent("waiting", "It hit a rate limit") });
  (app.workspaces as any).readAgent = async () => screen;
  await tick();
  const until = new Date(); until.setHours(23, 0, 0, 0);
  if (until.getTime() < Date.now()) until.setDate(until.getDate() + 1);
  expect(usage("anthropic").limitedUntil).toBe(until.getTime());

  // The same line on the screen next time is the same news.
  // The clock moves on first: without that, a time that was wrongly taken anew could come out the same.
  setSystemTime(Date.now() + 1000);
  const seenAt = usage("anthropic").at;
  await tick();
  expect(usage("anthropic").at).toBe(seenAt);

  // A turn that gets through ends it, and the line that is still there isn't taken up again.
  app.usage.watched("w1", agent("working", undefined, Date.now() + 1000));
  expect([usage("anthropic").source, usage("anthropic").limited]).toEqual(["unknown", undefined]);
  (app.workspaces as any).update("w1", { agent: agent("idle", "Done", Date.now() + 2000) });
  await tick();
  expect(usage("anthropic").limited).toBeUndefined();

  // A new one is.
  (app.workspaces as any).readAgent = async () => "Error: 429 Too Many Requests";
  await tick();
  expect(usage("anthropic")).toMatchObject({ source: "seen", limited: true, limitedBy: "seen" });

  // Another service's agent says nothing about this one, and one that is only quiet isn't taken for one that worked.
  app.usage.watched("w2", agent("waiting", "429 Too Many Requests"));
  expect(usage("openrouter")).toMatchObject({ source: "seen", limited: true });
  expect(usage("anthropic").limited).toBe(true);
  app.usage.watched("w2", agent("idle", undefined, Date.now() + 5000));
  expect(usage("openrouter").limited).toBe(true);
  app.usage.watched("w2", agent("working", undefined, Date.now() + 6000));
  expect(usage("openrouter").limited).toBeUndefined();

  // The service's own word comes first where there is one.
  later();
  answer = (path) => Response.json((SPENT[path] ?? (() => ({})))());
  await app.usage.refresh("anthropic");
  expect(usage("anthropic")).toMatchObject({ source: "service", limited: true, limitedBy: "service" });
});

test("which provider would serve a harness and model, and what is known about it", async () => {
  signedIn();
  project("p");
  await app.usage.refresh("anthropic");
  const for_ = (harness: string, model?: string) => app.usageFor({ harness, model, projectId: "p" });

  // Claude Code: its own service when nothing else is named, another's when it is.
  expect(for_("claude")!.provider).toBe("anthropic");
  expect(for_("claude", "opus")!.provider).toBe("anthropic");
  expect(for_("claude", "anthropic/sonnet")!.provider).toBe("anthropic");
  expect(for_("claude", "minimax/MiniMax-M4")!.provider).toBe("minimax");
  expect(for_("codex")!.provider).toBe("openai");
  expect(for_("codex", "minimax")!.provider).toBe("minimax");
  expect(for_("opencode", "openrouter/x")!.provider).toBe("openrouter");
  expect(for_("opencode", "github-copilot/gpt-5")!.provider).toBe("github");
  expect(for_("pi", "kimi-coding/k3")!.provider).toBe("kimi");
  // What it says about the one that is asked for.
  expect([for_("claude")!.source, for_("claude")!.windows[0]]).toEqual(["service", { label: "5-hour limit", usedPercent: 62, resetsAt: Date.parse(inHours(2)) }]);
  expect(for_("claude", "minimax")!.source).toBe("unknown");

  // With no account of its own, Claude Code takes the first service it finds a key for.
  app.logins.signOut("anthropic");
  expect(for_("claude", "sonnet")).toBeUndefined();
  expect(for_("claude")!.provider).toBe("openrouter");
  // Behind a gateway of the project's own, no provider is Mindhead's to ask.
  app.secrets.set("p", "ANTHROPIC_BASE_URL", "https://proxy.example");
  expect(for_("claude")).toBeUndefined();
  // A harness that works with many has no one provider without a model.
  expect(for_("opencode")).toBeUndefined();
  // Unless one is settled for it: with only a key for a service that OpenCode is told of, that one's.
  for (const { scope, name } of app.secrets.list()) app.secrets.delete(scope, name);
  app.secrets.set("all", "TM_API_KEY", "tm");
  expect(for_("opencode")).toBeUndefined();
  app.logins.signOut("openai");
  app.logins.signOut("github");
  expect([for_("opencode")!.provider, for_("pi")]).toEqual(["routerplus", undefined]);
  // An agent from before that has none works with whatever it began with.
  expect(app.usageFor({ harness: "opencode", projectId: "p", branch: "mindhead/old" })).toBeUndefined();
  // One that was given the default is on that one's, also when another would be given now.
  expect(app.usageFor({ harness: "opencode", projectId: "p", branch: "mindhead/new", settled: "minimax/MiniMax-M4" })!.provider).toBe("minimax");
  expect(for_("shell")).toBeUndefined();
  expect(for_("nobody")).toBeUndefined();
});

test("what a person is shown", () => {
  const usage = { provider: "x", source: "service", at: 1, windows: [{ label: "5-hour limit", usedPercent: 62 }, { label: "Weekly limit", usedPercent: 31 }] } as ProviderUsage;
  expect([fullest(usage)!.label, levelOf(usage)]).toEqual(["5-hour limit", "ok"]);
  expect(inWords(15 * MINUTE)).toBe("15m");
  expect([inWords((2 * 60 + 15) * MINUTE), inWords(3 * 86_400_000 + 4 * HOUR), inWords(20_000), inWords(2 * HOUR)]).toEqual(["2h 15m", "3d 4h", "now", "2h"]);
  expect([windowText({ label: "a", usedPercent: 62.4 }), windowText({ label: "b", used: 250, limit: 300, unit: "requests" }), windowText({ label: "c", left: 12.5, unit: "USD" }), windowText({ label: "d", used: 1.5, limit: 2, unit: "USD" })]).toEqual(["62%", "250 of 300 requests (83%)", "$12.50 left", "$1.50 of $2.00 (75%)"]);
});

test("a balance is known without a limit to measure it against", () => {
  const usage: ProviderUsage = { provider: "x", source: "service", at: 1, windows: [{ label: "Credit", left: 0, unit: "USD" }] };
  expect(levelOf(usage)).toBe("balance");
  expect(levelOf({ ...usage, windows: [] })).toBe("unknown");
  expect(levelOf({ ...usage, limited: true })).toBe("limited");
  expect(levelOf({ ...usage, windows: [...usage.windows, { label: "Daily limit", usedPercent: 82 }] })).toBe("near");
});
