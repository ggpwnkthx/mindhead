/** Preferring and sparing a service on the Usage page, with the mouse and the keyboard. */

import { beforeEach, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, LoginInfo, UsageBias } from "../../src/shared/types.ts";
import { type FakeElement, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state: AppState;
const calls: [string, unknown][] = [];
const notices: string[] = [];
standIn({
  useApp: () => state,
  rpc: async (method: string, params: unknown) => { calls.push([method, params]); },
  attempt: async (job: () => Promise<unknown>, done: string) => { await job(); notices.push(done); return { ok: true }; },
});
const page = openPage();
const { Usage } = await import("../../src/web/usage.tsx");

beforeEach(() => { state = demoState(); calls.length = 0; notices.length = 0; });

const show = () => page.show(() => <Usage />);
const group = (name: string) => page.get(`[role=radiogroup][aria-label="Preference for ${name}"]`);
const radios = (name: string) => group(name).querySelectorAll("[role=radio]");
const picked = (name: string) => radios(name).filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.textContent);
const radio = (name: string, label: string): FakeElement => radios(name).find((r) => r.textContent === label)!;
const names = () => page.all("h2").map((h) => h.textContent);
const put = (provider: string, bias?: UsageBias) => { state = { ...state, usage: state.usage.map((u) => (u.provider === provider ? { ...u, bias } : u)) }; };
const login = (patch: Partial<LoginInfo>): LoginInfo => ({ ...state.logins.find((l) => l.id === "openrouter")!, ...patch });

test("each service shows its saved preference, and one without a setting none", async () => {
  await show();
  expect(radios("OpenAI").map((r) => r.textContent)).toEqual(["Use less", "No preference", "Use more"]);
  expect(["Anthropic", "OpenRouter", "OpenAI", "GitHub", "RouterPlus"].map(picked)).toEqual([["Use less"], ["Use more"], ["No preference"], ["No preference"], ["No preference"]]);
  // Only those that are set stand out.
  expect(page.all(".usage-bias").map((b) => b.getAttribute("data-bias"))).toEqual([null, null, "less", "more", null]);
  expect(page.text()).toContain("Orchestrators prefer or spare these services");
  expect(page.text()).toContain("never switches a model by itself");
});

test("a click sets one, takes it back, and says so", async () => {
  await show();
  await page.click(radio("OpenAI", "Use more"));
  await page.click(radio("Anthropic", "No preference"));
  await page.click(radio("GitHub", "Use less"));
  expect(calls).toEqual([
    ["usage.bias", { provider: "openai", bias: "more" }],
    ["usage.bias", { provider: "anthropic", bias: "none" }],
    ["usage.bias", { provider: "github", bias: "less" }],
  ]);
  expect(notices).toEqual(["Orchestrators prefer OpenAI now", "No preference for Anthropic", "Orchestrators spare GitHub now"]);
});

test("a group is one stop for Tab, and the arrows pick in it", async () => {
  await show();
  expect(radios("OpenAI").map((r) => r.getAttribute("tabindex"))).toEqual(["-1", "0", "-1"]);
  radio("OpenAI", "No preference").focus();
  // Faster than the state comes back, there and back again: the last one counts.
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Home"]) await page.press(key);
  expect(calls.map(([, p]) => (p as { bias: string }).bias)).toEqual(["more", "none", "less", "more", "less"]);
  expect(page.document.activeElement).toBe(radio("OpenAI", "Use less"));
  // Where it is already, there is nothing to set.
  await page.press("Home");
  expect(await page.press("ArrowRight", { ctrlKey: true })).toBe(true);
  expect(calls).toHaveLength(5);
  put("openai", "less");
  await page.redraw();
  expect(radios("OpenAI").map((r) => r.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
  expect(page.document.activeElement).toBe(radio("OpenAI", "Use less"));
});

test("Up and Down pick like Left and Right, and go around at the ends", async () => {
  await show();
  radio("OpenAI", "No preference").focus();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowUp"]) await page.press(key);
  expect(calls.map(([, p]) => (p as { bias: string }).bias)).toEqual(["more", "less", "more", "none"]);
  expect(page.document.activeElement).toBe(radio("OpenAI", "No preference"));
});

test("one action takes all back, only while something is set, and keeps the keyboard", async () => {
  await show();
  const reset = () => page.button("Reset preferences");
  expect(reset().getAttribute("aria-disabled")).toBeNull();
  await page.click(reset());
  expect(calls).toEqual([["usage.resetBias", undefined]]);
  expect(notices).toEqual(["No preference for any service"]);
  put("anthropic");
  put("openrouter");
  await page.redraw();
  expect(reset().getAttribute("aria-disabled")).toBe("true");
  expect(page.document.activeElement).toBe(reset());
  await page.click(reset());
  expect(calls).toHaveLength(1);
});

test("a service that is signed in is there before anything ran on it, and one that isn't has no choice", async () => {
  state.logins.push(
    login({ id: "deepseek", name: "DeepSeek" }), login({ id: "abacus", name: "Abacus" }),
    login({ id: "nokey", name: "No key", key: undefined }),
    login({ id: "gitonly", name: "Git only", key: undefined, signedIn: true, gitOnly: true }),
    login({ id: "ownharness", name: "Own harness", harnessOnly: true }),
  );
  // Known from before, and signed out since.
  state.logins.find((l) => l.id === "github")!.signedIn = false;
  await show();
  expect(names()).toEqual(["OpenAI", "GitHub", "Anthropic", "OpenRouter", "RouterPlus", "Abacus", "DeepSeek"]);
  expect(picked("DeepSeek")).toEqual(["No preference"]);
  expect(page.all('[aria-label="Preference for GitHub"]')).toEqual([]);
  // It stays where it is once it has a preference, and one that is set can be taken back also without a login.
  state = { ...state, usage: [{ provider: "deepseek", bias: "more" as const, windows: [], source: "unknown" as const, at: 0 }, ...state.usage] };
  put("github", "less");
  await page.redraw();
  expect(names()).toEqual(["OpenAI", "GitHub", "Anthropic", "OpenRouter", "RouterPlus", "Abacus", "DeepSeek"]);
  expect([picked("DeepSeek"), picked("GitHub")]).toEqual([["Use more"], ["Use less"]]);
});

test("with no service there is nothing to prefer", async () => {
  state = { ...state, usage: [], logins: [] };
  await show();
  expect(page.buttons("Reset preferences")).toEqual([]);
  expect(page.text()).toContain("Usage appears here");
});
