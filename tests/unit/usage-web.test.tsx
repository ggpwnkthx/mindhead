import { afterEach, expect, setSystemTime, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import type { AppState } from "../../src/shared/types.ts";
import type { UsageRefresh } from "../../src/shared/usage.ts";
import { standIn } from "./fake-store.ts";

const notices: string[] = [];
const calls: [string, unknown][] = [];
let answer: UsageRefresh;
let usageChecks: Record<string, number> = {};
let usageData: Pick<AppState, "usage" | "logins"> = { usage: [], logins: [] };
standIn({
  useApp: () => ({ usageChecks, ...usageData }),
  rpc: async (method: string, params: unknown) => { calls.push([method, params]); return answer; },
  attempt: async (job: () => Promise<UsageRefresh>, done: (r: UsageRefresh) => string) => {
    const value = await job();
    notices.push(done(value));
    return { ok: true, value };
  },
});

afterEach(() => {
  setSystemTime();
  usageData = { usage: [], logins: [] };
});

const { askUsage } = await import("../../src/web/usage.tsx");
const { AskAgain, UsagePage } = await import("../../src/web/pages/usage.tsx");

test("asking for usage says what happened on the usage page and for a single login", async () => {
  setSystemTime(new Date("2026-12-01T12:00:00Z"));
  answer = { usage: [], asked: ["anthropic", "github", "openrouter"], skipped: [] };
  await askUsage();
  answer = { usage: [], asked: [], skipped: [{ provider: "openrouter", until: Date.now() + 19_900 }] };
  await askUsage("openrouter");
  expect(calls).toEqual([
    ["usage.refresh", { provider: undefined }],
    ["usage.refresh", { provider: "openrouter" }],
  ]);
  expect(notices).toEqual(["Asked 3 services", "Asked a moment ago. Again in 20 s."]);
});

test("Ask again is disabled with a time only while all services must wait", () => {
  setSystemTime(new Date("2026-12-01T12:00:00Z"));
  usageChecks = { openrouter: Date.now() + 19_900, github: Date.now() - 1000 };
  expect(renderToStaticMarkup(<AskAgain />)).not.toContain('disabled=""');
  usageChecks.github = usageChecks.openrouter! + 5000;
  const html = renderToStaticMarkup(<AskAgain />);
  expect(html).toContain('disabled=""');
  expect(html).toContain('data-tip="Again in 20 s."');
});

test("the Usage page stands alone: its name, Ask again and no tabs", () => {
  const html = renderToStaticMarkup(<UsagePage />);
  expect(html).toContain("<h1>Usage</h1>");
  expect(html).toContain("Ask again");
  expect(html).not.toContain("tab-row");
  // Where the keyboard starts, and not at the link below the text.
  expect(html).toContain('<div data-part="actions"><span class="ask-again"');
  expect(html).not.toContain("Hosts");
});

test("the Usage page shows RouterPlus's prepaid balance and total spend in the demo", () => {
  const { logins, usage } = demoState();
  usageData = { logins: logins.filter((l) => l.id === "routerplus"), usage: usage.filter((u) => u.provider === "routerplus") };
  const html = renderToStaticMarkup(<UsagePage />);
  expect(html).toContain("<h2>RouterPlus</h2>");
  expect(html).toContain('<span class="meter-name">Credits</span>');
  expect(html).toContain("$18.75 left, $6.25 spent in total");
  expect(html).not.toContain('role="meter"');
  expect(html).not.toContain("starts over");
});
