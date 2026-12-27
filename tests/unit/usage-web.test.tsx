import { afterEach, expect, setSystemTime, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { UsageRefresh } from "../../src/shared/usage.ts";
import { standIn } from "./fake-store.ts";

const notices: string[] = [];
const calls: [string, unknown][] = [];
let answer: UsageRefresh;
let usageChecks: Record<string, number> = {};
standIn({
  useApp: () => ({ usageChecks }),
  rpc: async (method: string, params: unknown) => { calls.push([method, params]); return answer; },
  attempt: async (job: () => Promise<UsageRefresh>, done: (r: UsageRefresh) => string) => {
    const value = await job();
    notices.push(done(value));
    return { ok: true, value };
  },
});

afterEach(() => setSystemTime());

const { askUsage } = await import("../../src/web/usage.tsx");
const { AskAgain } = await import("../../src/web/pages/hosts.tsx");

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
