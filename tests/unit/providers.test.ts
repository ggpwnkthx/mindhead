/** Services with models: who reads whose key, Claude Code and Codex on other models, and services of one's own. */

import { About, digest } from "../../src/core/about.ts";
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tempDir } from "../home.ts";
import { join } from "node:path";
import { accountsOf, harness, harnesses, launchArgv } from "../../src/core/harnesses.ts";
import { LoginStore, Logins } from "../../src/core/logins.ts";
import { carriedOver, fitted, named } from "../../src/core/models.ts";
import { paths } from "../../src/core/paths.ts";
import { deleteOwn, described, providers, putOwn, services } from "../../src/core/providers.ts";
import { Secrets } from "../../src/core/store.ts";
import { Usage } from "../../src/core/usage.ts";

// Writing through the service API also invalidates the cached providers and harnesses.
afterEach(() => {
  const file = paths.providersFile();
  if (!existsSync(file)) return;
  rmSync(file);
  const x = putOwn({ name: "x9x", speaks: "chat", url: "https://x.example", models: ["m"] });
  deleteOwn(x.id);
  rmSync(file);
});

function central() {
  const dir = tempDir("providers-");
  const secrets = new Secrets(join(dir, "secrets.json"));
  const app: any = { secrets, changed: () => {}, usesModel: () => undefined, workspaces: { all: () => [] }, hosts: { config: (id: string) => ({ logins: id !== "distrusted" }) } };
  // As it comes with Mindhead, without a catalog.
  app.about = new About(app);
  app.usage = new Usage(app);
  const logins = app.logins = new Logins(app);
  (logins as any).store = new LoginStore(join(dir, "logins.json"));
  const w = (id: string, more: object = {}) => ({ harness: id, projectId: "p", hostId: "h", ...more }) as any;
  return { secrets, logins, about: app.about, w, env: (id: string, more?: object) => logins.env(w(id, more), fitted(w(id, more)).h), given: (id: string, more?: object) => (logins as any).given(w(id, more)) };
}

test("the list holds together", () => {
  for (const p of services().values()) {
    const names = Object.values(p.readers ?? {});
    for (const name of names) expect(p.keys).toContain(name);
    // A restricted network has to let every address through that a harness is sent to.
    for (const url of [p.claude?.url, p.codex?.url]) if (url) expect(p.hosts).toContain(new URL(url).hostname);
    if (p.keyPage) expect(p.keyPage).toStartWith("https://");
    if (p.keys && !p.account) expect(names.length).toBeGreaterThan(0);
    // One that programs are told of has to be where they are let, with the model that the others use first.
    if (p.told) expect([p.hosts!.includes(new URL(p.told.url).hostname), p.told.models[0]!.id]).toEqual([true, p.claude!.model!]);
  }
  expect(harness("crush").secrets).toContain("KIMI_CODING_API_KEY");
  expect(harness("opencode").secrets).toContain("ZHIPU_API_KEY");
  expect(harness("pi").secrets).not.toContain("NOVITA_API_KEY");
});

test("one key, under the name that each program expects", () => {
  const { secrets, env } = central();
  secrets.set("all", "MINIMAX_API_KEY", "mm");
  secrets.set("all", "KIMI_API_KEY", "kk");
  expect(env("opencode")).toEqual({ MINIMAX_API_KEY: "mm", KIMI_API_KEY: "kk" });
  expect(env("crush")).toEqual({ MINIMAX_API_KEY: "mm", KIMI_CODING_API_KEY: "kk" });
  // Neither is any of their business.
  expect([env("claude"), env("codex"), env("gemini")]).toEqual([{}, {}, {}]);
});

test("Claude Code on somebody else's models", () => {
  const { secrets, env } = central();
  const { h, model } = fitted({ harness: "claude", model: "minimax/MiniMax-M4" });
  // The same harness and program, so there is nothing else to install or to pick.
  expect([h.id, h.name, h.bin, h.status, accountsOf(h), model]).toEqual(["claude", "Claude Code", "claude", "claude", {}, "MiniMax-M4[1m]"]);
  expect(h.env).toMatchObject({ ANTHROPIC_BASE_URL: "https://api.minimax.io/anthropic", ANTHROPIC_MODEL: "MiniMax-M4[1m]", ANTHROPIC_DEFAULT_HAIKU_MODEL: "MiniMax-M4[1m]" });
  // Its own menu has what works there, and the hooks are still in the settings.
  const settings = JSON.parse(h.args[h.args.indexOf("--settings") + 1]!);
  expect(settings.modelPicker).toEqual({ replaceBuiltInOptions: true, options: [{ model: "MiniMax-M4[1m]", label: "MiniMax-M4", description: "MiniMax" }] });
  expect(settings.hooks.Stop).toBeArray();
  // With its own service, nothing of that is there.
  expect(JSON.stringify([fitted({ harness: "claude" }), fitted({ harness: "claude", model: "opus" })])).not.toMatch(/minimax|BASE_URL|modelPicker/i);

  secrets.set("all", "MINIMAX_API_KEY", "mm");
  // A key for Anthropic, even one just for this project, would go first and end up at MiniMax.
  secrets.set("p", "ANTHROPIC_API_KEY", "ant");
  secrets.set("p", "ANTHROPIC_BASE_URL", "https://proxy.corp.example");
  secrets.set("p", "ANTHROPIC_MODEL", "opus");
  const got = env("claude", { model: "minimax" });
  // Nor does this one go to the project's own proxy.
  expect([got.ANTHROPIC_BASE_URL, got.ANTHROPIC_MODEL]).toEqual([undefined, undefined]);
  expect(env("claude").ANTHROPIC_BASE_URL).toBe("https://proxy.corp.example");
  expect(got.ANTHROPIC_AUTH_TOKEN).toBe("mm");
  expect("ANTHROPIC_API_KEY" in got).toBe(false);
  expect(env("claude")).toMatchObject({ ANTHROPIC_API_KEY: "ant" });
  expect(JSON.stringify([env("claude"), env("claude", { model: "opus" })])).not.toContain("mm");
  // Another model is another one for everything it does.
  const other = fitted({ harness: "claude", model: "minimax/MiniMax-M3" });
  expect([other.model, other.h.env!.ANTHROPIC_MODEL, other.h.env!.CLAUDE_CODE_SUBAGENT_MODEL]).toEqual(["MiniMax-M3", "MiniMax-M3", "MiniMax-M3"]);
  // Kimi's own documentation has it the other way round.
  secrets.set("all", "KIMI_API_KEY", "kk");
  expect(env("claude", { model: "kimi" })).toMatchObject({ ANTHROPIC_API_KEY: "kk" });
  expect("ANTHROPIC_AUTH_TOKEN" in env("claude", { model: "kimi" })).toBe(false);
  // OpenRouter knows Claude's names, and has models with a slash in theirs.
  expect(fitted({ harness: "claude", model: "openrouter" }).model).toBeUndefined();
  expect("ANTHROPIC_MODEL" in fitted({ harness: "claude", model: "openrouter" }).h.env!).toBe(false);
  expect(fitted({ harness: "claude", model: "openrouter/z-ai/glm-5.4" }).model).toBe("z-ai/glm-5.4");
});

test("Codex on somebody else's models, also when it goes on", () => {
  const { h, model } = fitted({ harness: "codex", model: "minimax" });
  for (const argv of [launchArgv(h, { prompt: "hi", model }).argv, launchArgv(h, { resume: true, model }).argv]) {
    expect(argv).toContain('model_provider="mindhead-minimax"');
    expect(argv).toContain('model_providers.mindhead-minimax={name="MiniMax",base_url="https://api.minimax.io/v1",env_key="MINIMAX_API_KEY",wire_api="responses"}');
    expect(argv[argv.indexOf("--model") + 1]).toBe("MiniMax-M4");
  }
  expect(fitted({ harness: "codex" }).h.args.join(" ")).not.toContain("minimax");
});

test("RouterPlus: whoever picks its model is on the one that a pass covers, in every harness that is offered it", () => {
  const { secrets, logins, w, env, given } = central();
  const PASS = "deepseek/deepseek-v4.1-flash-1214", full = `routerplus/${PASS}`;
  // Without a key there is nothing of it.
  expect(["claude", "opencode", "pi"].flatMap((id) => logins.models(w(id)).list)).toEqual([]);
  expect(() => logins.wanted(w("claude", { model: "routerplus" }))).toThrow("RouterPlus needs an API key");
  secrets.set("all", "TM_API_KEY", "tm_vk_x");
  for (const id of ["claude", "opencode", "pi"]) expect(logins.models(w(id)).list).toEqual([{ id: full, name: PASS, of: "RouterPlus", note: expect.stringContaining("RouterPlus Pass covers") }]);
  // With only this key, nobody has to pick at all.
  expect(logins.wanted(w("claude"))).toBe(full);
  expect(["routerplus", full].map((m) => logins.wanted(w("claude", { model: m })))).toEqual([full, full]);

  // Claude Code: "Use ANTHROPIC_AUTH_TOKEN, not ANTHROPIC_API_KEY", and the address without /v1.
  secrets.set("p", "ANTHROPIC_API_KEY", "ant");
  const claude = fitted({ harness: "claude", model: full });
  expect(launchArgv(claude.h, { model: claude.model }).argv.slice(-2)).toEqual(["--model", PASS]);
  expect(claude.h.env).toMatchObject({ ANTHROPIC_BASE_URL: "https://api.routerplus.com", ANTHROPIC_MODEL: PASS, ANTHROPIC_DEFAULT_HAIKU_MODEL: PASS, CLAUDE_CODE_SUBAGENT_MODEL: PASS, CLAUDE_CODE_MAX_CONTEXT_TOKENS: "1040000" });
  expect(env("claude", { model: full })).toEqual({ TM_API_KEY: "tm_vk_x", ANTHROPIC_AUTH_TOKEN: "tm_vk_x" });
  expect(claude.h.domains).toEqual(["api.routerplus.com"]);
  // Another of its models, by name, isn't said to be as large.
  const other = fitted({ harness: "claude", model: logins.wanted(w("claude", { model: "routerplus/z-ai/glm-5.3" })) });
  expect([other.model, "CLAUDE_CODE_MAX_CONTEXT_TOKENS" in other.h.env!]).toEqual(["z-ai/glm-5.3", false]);

  secrets.delete("p", "ANTHROPIC_API_KEY");
  // These don't know it, so they are told, without the key itself.
  const told = (id: string, model?: string) => given(id, { model }).flatMap((l: any) => l.parts);
  for (const id of ["opencode", "pi", "crush"]) {
    expect(env(id)).toEqual({ TM_API_KEY: "tm_vk_x" });
    expect(JSON.stringify(told(id))).not.toContain("tm_vk_x");
    expect(logins.hostsFor(w(id))).toEqual(["api.routerplus.com"]);
  }
  for (const id of ["opencode", "pi"]) expect(launchArgv(fitted({ harness: id, model: full }).h, { model: fitted({ harness: id, model: full }).model }).argv.slice(-2)).toEqual(["--model", full]);
  expect(told("opencode", full)).toEqual([{ file: ".config/opencode/opencode.json", at: "provider.routerplus", value: { npm: "@ai-sdk/openai-compatible", name: "RouterPlus", options: { baseURL: "https://api.routerplus.com/v1", apiKey: "{env:TM_API_KEY}" }, models: { [PASS]: { name: "DeepSeek V4.1 Flash 1214", limit: { context: 1_040_000, output: 32_768 } } } } }]);
  expect(told("pi")).toEqual([{ file: ".pi/agent/models.json", at: "providers.routerplus", value: { baseUrl: "https://api.routerplus.com/v1", api: "openai-completions", apiKey: "$TM_API_KEY", models: [{ id: PASS, name: "DeepSeek V4.1 Flash 1214", contextWindow: 1_040_000, maxTokens: 32_768 }] } }]);
  expect(told("crush")[0].value).toMatchObject({ type: "openai-compat", base_url: "https://api.routerplus.com/v1", api_key: "$TM_API_KEY", models: [{ id: PASS, context_window: 1_040_000 }] });
  // Another model by its name has to be in there as well, or they wouldn't find it. The usual one isn't there twice.
  expect(Object.keys(told("opencode", "routerplus/z-ai/glm-5.3")[0].value.models)).toEqual([PASS, "z-ai/glm-5.3"]);
  expect(told("pi", "routerplus/z-ai/glm-5.3")[0].value.models.map((m: any) => m.id)).toEqual([PASS, "z-ai/glm-5.3"]);
  expect([told("pi", full)[0].value.models.length, told("pi", "minimax/MiniMax-M4")[0].value.models.length]).toEqual([1, 1]);
});

test("RouterPlus: its bare name is the pass's model in every harness that is told of it", () => {
  const { secrets, logins, w, given } = central();
  secrets.set("all", "TM_API_KEY", "tm_vk_x");
  const usage = new Usage({ logins, secrets } as any);
  (logins as any).app.store = { workspaces: { all: () => [] } };
  const full = "routerplus/deepseek/deepseek-v4.1-flash-1214";
  const serving = (id: string) => usage.serving(w(id, { model: "routerplus" }))?.id;
  for (const id of ["claude", "opencode", "pi", "crush"]) expect(named(id, "routerplus")).toBe(full);
  // Claude Code gets the model by the service's own name for it, the others with the service in front.
  expect([logins.wanted(w("claude", { model: "routerplus" })), serving("claude")]).toEqual([full, "routerplus"]);
  for (const id of ["opencode", "pi"]) {
    expect([logins.wanted(w(id, { model: "routerplus" })), fitted({ harness: id, model: "routerplus" }).model, serving(id)]).toEqual([full, full, "routerplus"]);
    expect(logins.models(w(id)).list.map((m) => m.id)).toEqual([full]);
    expect(given(id, { model: "routerplus" }).length).toBe(1);
  }
  // Crush picks its model in its own terminal, so there is none to tell it or to list.
  expect([fitted({ harness: "crush", model: "routerplus" }).model, logins.models(w("crush")).list]).toEqual([full, []]);
  expect(() => logins.wanted(w("crush", { model: "routerplus" }))).toThrow("Crush can't be told which model to use");
  // What an agent is switched to once the key is stored.
  const picked = logins.all().find((l) => l.id === "routerplus")!.harnesses.map((h) => [h.id, h.model]);
  expect(Object.fromEntries(picked)).toEqual({ claude: full, opencode: full, pi: full, crush: undefined });
  // Without a model: OpenCode would go to its own free ones, so it gets this. The other two find it by themselves.
  expect(["opencode", "pi", "crush"].map((id) => logins.models(w(id)).usual)).toEqual([full, undefined, undefined]);
});

test("OpenCode doesn't end up on its own free models when somebody has a key that it only knows from its config", () => {
  const { secrets, logins, w, given, about } = central();
  const full = "routerplus/deepseek/deepseek-v4.1-flash-1214";
  const usual = (id: string, more?: object) => { const u = logins.models(w(id, more)).usual; expect([logins.wanted(w(id, more)), logins.settled(w(id, more))]).toEqual([undefined, u]); return u; };
  const both = () => [usual("opencode"), usual("pi")];
  // With nothing at all, there is nothing to settle on.
  expect(both()).toEqual([undefined, undefined]);
  // Only a service that it is told of. Pi takes the one it has a key for by itself.
  secrets.set("all", "TM_API_KEY", "tm");
  expect(both()).toEqual([full, undefined]);
  // It is a default in OpenCode's own settings, which a project's opencode.json goes before, and nothing on its command line.
  const told = (more?: object) => given("opencode", more).flatMap((l: any) => l.parts ?? []).filter((p: any) => p.at === "model");
  const argv = (model?: string) => { const f = fitted(w("opencode", { model: logins.wanted(w("opencode", { model })) })); return launchArgv(f.h, { model: f.model }).argv; };
  expect([told(), argv()]).toEqual([[{ file: ".config/opencode/opencode.json", at: "model", value: full, yields: true }], ["opencode", "--auto"]]);
  // One that somebody picked goes with the command, as ever, also if it is the same.
  expect([told({ model: full }), argv(full), argv("routerplus")]).toEqual([[], ["opencode", "--auto", "--model", full], ["opencode", "--auto", "--model", full]]);
  expect(given("pi").flatMap((l: any) => l.parts).map((p: any) => p.at)).toEqual(["providers.routerplus"]);
  // What somebody picks is still theirs.
  expect(logins.wanted(w("opencode", { model: "opencode/big-pickle" }))).toBe("opencode/big-pickle");
  // One that it knows as well, or its own service with a key: it goes there by itself. Only in that project.
  for (const key of ["OPENROUTER_API_KEY", "DEEPSEEK_API_KEY", "OPENCODE_API_KEY"]) {
    secrets.set("p", key, "x");
    expect([...both(), usual("opencode", { projectId: "q" })]).toEqual([undefined, undefined, full]);
    secrets.delete("all", "TM_API_KEY");
    expect(both()).toEqual([undefined, undefined]);
    secrets.set("all", "TM_API_KEY", "tm");
    secrets.delete("p", key);
  }
  // So it does with a project's secrets that go by another name than Mindhead's, and by any that the catalog has.
  about.catalog = digest({ friendli: { env: ["FRIENDLI_TOKEN", 7], models: {} } }, 1);
  for (const key of ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "AWS_BEARER_TOKEN_BEDROCK", "COPILOT_GITHUB_TOKEN", "FRIENDLI_TOKEN"]) {
    secrets.set("p", key, "x");
    expect([usual("opencode"), told(), usual("opencode", { projectId: "q" })]).toEqual([undefined, [], full]);
    secrets.delete("p", key);
  }
  // Everybody's only gets there under a name that Mindhead knows.
  secrets.set("all", "FRIENDLI_TOKEN", "x");
  // A secret that OpenCode doesn't take for a key is no way out.
  secrets.set("p", "GITHUB_TOKEN", "x");
  expect(usual("opencode")).toBe(full);
  // Nor is an account that it doesn't get: one for Claude, one kept from it, or any on a host that gets none.
  logins.store.put({ id: "anthropic", name: "Anthropic", provider: "anthropic", token: "t", at: 1, use: "login" });
  expect(usual("opencode")).toBe(full);
  const chatgpt = { id: "openai", name: "OpenAI", provider: "openai", files: {}, at: 1, use: "login" as const };
  logins.store.put(chatgpt);
  expect([...both(), usual("opencode", { hostId: "distrusted" })]).toEqual([undefined, undefined, full]);
  logins.store.put({ ...chatgpt, without: ["opencode"] });
  expect(both()).toEqual([full, undefined]);
});

test("a person's own service is what OpenCode starts with, too, by the first of its models", () => {
  const { secrets, logins, w } = central();
  const { id, keys } = putOwn({ name: "Mine", speaks: "chat", url: "https://mine.example/v1", models: ["first", "second"] });
  secrets.set("all", keys![0]!, "k");
  expect([logins.models(w("opencode")).usual, logins.models(w("pi")).usual]).toEqual([`${id}/first`, undefined]);
  // Both: as the menu has them.
  secrets.set("all", "TM_API_KEY", "tm");
  const { list, usual } = logins.models(w("opencode"));
  expect([usual, list.map((m) => m.of)]).toEqual([list[0]!.id, ["RouterPlus", "Mine", "Mine"]]);
  deleteOwn(id);
});

test("RouterPlus isn't offered to Codex", () => {
  const { secrets, logins, w, env } = central();
  secrets.set("all", "TM_API_KEY", "tm_vk_x");
  (logins as any).app.store = { workspaces: { all: () => [] } };
  expect(logins.models(w("codex")).list).toEqual([]);
  expect(logins.wanted(w("codex"))).toBeUndefined();
  for (const model of ["routerplus", "routerplus/deepseek/deepseek-v4.1-flash-1214"]) {
    expect(() => logins.wanted(w("codex", { model }))).toThrow("Codex can't work with RouterPlus. Claude Code, OpenCode, Pi, Crush can");
  }
  expect(logins.all().find((l) => l.id === "routerplus")!.harnesses.map((h) => h.id)).not.toContain("codex");
  expect([env("codex"), logins.hostsFor(w("codex"))]).toEqual([{}, []]);
});

test("the bare name of a person's own service is left as it was typed", () => {
  const { id } = putOwn({ name: "Mine", speaks: "chat", url: "https://mine.example/v1", models: ["first"] });
  for (const h of ["opencode", "pi", "crush"]) expect(named(h, id)).toBe(id);
  deleteOwn(id);
});

test("harnesses add nothing of their own to commits and pull requests", () => {
  const off = { commit: "", pr: "", sessionUrl: false };
  // Claude Code is told at every start, also when it runs on another service's model.
  for (const h of [harness("claude"), fitted({ harness: "claude", model: "minimax/MiniMax-M4" }).h]) {
    expect(JSON.parse(h.args[h.args.indexOf("--settings") + 1]!).attribution).toEqual(off);
  }
  // The others have a setting in a file, which only a new workspace gets.
  expect(JSON.parse(harness("copilot").seed![".copilot/settings.json"]!)).toEqual({ includeCoAuthoredBy: false });
  expect(JSON.parse(harness("qwen").seed![".qwen/settings.json"]!)).toEqual({ general: { gitCoAuthor: { commit: false, pr: false } } });
  expect(JSON.parse(harness("crush").seed![".config/crush/crush.json"]!)).toEqual({ options: { attribution: { trailer_style: "none", generated_with: false } } });
  // Codex has no setting for it, on its command line or in its config, and refuses a key it doesn't know.
  expect(JSON.stringify([harness("codex").args, harness("codex").resume, harness("codex").seed])).not.toMatch(/attribution/i);
});

test("a model has one name, however it was asked for", () => {
  expect(["minimax", "minimax/", "minimax/MiniMax-M4", "minimax/MiniMax-M4[1m]"].map((m) => named("claude", m))).toEqual(Array(4).fill("minimax/MiniMax-M4"));
  // The longer window comes with the usual one. For others it's the person who knows.
  expect(fitted({ harness: "claude", model: named("claude", "minimax/MiniMax-M3[1m]") }).model).toBe("MiniMax-M3[1m]");
  expect(["anthropic/opus", "opus", "anthropic", ""].map((m) => named("claude", m))).toEqual(["opus", "opus", undefined, undefined]);
  expect([named("codex", "openai/gpt-x"), named("codex", "openrouter"), named("claude", "openrouter")]).toEqual(["gpt-x", "openrouter", "openrouter"]);
  // These write it like that themselves, and get it as it is.
  expect([named("opencode", "anthropic/claude-x"), fitted({ harness: "opencode", model: "minimax/M" }).model]).toEqual(["anthropic/claude-x", "minimax/M"]);
});

test("what there is to pick from follows the keys and logins", () => {
  const { secrets, logins, w } = central();
  const ids = (h: string, more = {}) => logins.models(w(h, more)).list.map((m) => m.id);
  expect([logins.models(w("claude")), logins.wanted(w("claude"))]).toEqual([{ list: [], usual: undefined }, undefined]);
  // Somebody who only has a key for MiniMax doesn't have to pick anything.
  secrets.set("p", "MINIMAX_API_KEY", "mm");
  expect(logins.models(w("claude"))).toEqual({ list: [{ id: "minimax/MiniMax-M4", name: "MiniMax-M4", of: "MiniMax", note: expect.stringMatching(/^MiniMax's strongest.*\$0\.80 in/) }], usual: "minimax/MiniMax-M4" });
  expect([logins.wanted(w("claude")), logins.wanted(w("codex")), logins.wanted(w("opencode"))]).toEqual(["minimax/MiniMax-M4", "minimax/MiniMax-M4", undefined]);
  // In this project.
  expect(ids("claude", { projectId: "q" })).toEqual([]);
  // Signed in to the harness's own service, that is what it uses, and the others are there to pick.
  secrets.set("all", "ANTHROPIC_API_KEY", "ant");
  secrets.set("all", "OPENROUTER_API_KEY", "or");
  expect(ids("claude")).toEqual(["opus", "sonnet", "haiku", "fable", "openrouter", "minimax/MiniMax-M4"]);
  expect(logins.models(w("claude")).list.slice(0, 5).map((m) => !!m.note)).toEqual([true, true, true, true, false]);
  // OpenCode and Pi go by "<service>/<model>". Codex has only models of whom somebody has a login for.
  expect(ids("opencode").filter((m) => !m.startsWith("anthropic/"))).toEqual(["minimax/MiniMax-M4", "minimax/MiniMax-M3.1-Flash"]);
  expect([ids("codex"), ids("gemini"), logins.paidWith(w("claude")), logins.paidWith(w("codex"))]).toEqual([["minimax/MiniMax-M4"], [], "key", undefined]);
  expect([...logins.services()].sort()).toEqual(["anthropic", "minimax", "openrouter"]);
  expect([logins.wanted(w("claude")), logins.wanted(w("claude", { model: "minimax" })), logins.wanted(w("codex"))]).toEqual([undefined, "minimax/MiniMax-M4", "minimax/MiniMax-M4"]);
  // A gateway of the project's own is as good as a login, and may call its models anything.
  secrets.delete("all", "ANTHROPIC_API_KEY");
  secrets.set("p", "ANTHROPIC_BASE_URL", "https://proxy.corp.example");
  expect([logins.wanted(w("claude")), logins.wanted(w("claude", { model: "groq/x" }))]).toEqual([undefined, "groq/x"]);
  expect(() => logins.wanted(w("claude", { projectId: "q", model: "groq/x" }))).toThrow("Claude Code can't work with Groq. OpenCode, Pi, Crush can");
  expect(() => logins.wanted(w("codex", { model: "zai" }))).toThrow("Z.AI (GLM) needs an API key");
  expect(() => logins.wanted(w("crush", { model: "x" }))).toThrow("Pick it in its terminal");
  expect(() => logins.wanted(w("claude", { model: "--danger" }))).toThrow("isn't the name of a model");
});

test("a login that is kept for git alone is no way to pay for a model", () => {
  const { logins, w, env, given } = central();
  const sign = (more: object) => logins.store.put({ id: "github", name: "GitHub", provider: "github", token: "gho_all", git: { kind: "github", url: "https://github.com", username: "me" }, at: 1, use: "login", ...more });
  const has = (id: string) => given(id).some((l: any) => l.id === "github");
  sign({});
  expect([logins.paidWith(w("copilot")), logins.can(w("copilot")), [...logins.services()]]).toEqual(["account", true, ["github"]]);
  expect([["opencode", "pi", "crush"].map(has), env("copilot")]).toEqual([[true, true, true], { COPILOT_GITHUB_TOKEN: "gho_all" }]);

  sign({ gitOnly: true });
  expect([logins.paidWith(w("copilot")), logins.can(w("copilot")), [...logins.services()]]).toEqual([undefined, false, []]);
  expect([["opencode", "pi", "crush"].map(has), env("copilot")]).toEqual([[false, false, false], {}]);
  // Its models are in nobody's menu.
  expect(JSON.stringify(["opencode", "pi", "crush", "copilot"].map((id) => logins.models(w(id))))).not.toContain("github");
});

test("a conversation that has another model is told to leave it", () => {
  const h = harness("claude");
  expect(launchArgv(h, { resume: true }).argv).not.toContain("--model");
  expect(launchArgv(h, { resume: true, switched: true }).argv.slice(-2)).toEqual(["--model", "default"]);
  expect(launchArgv(h, { resume: true, switched: true, model: "opus" }).argv.slice(-2)).toEqual(["--model", "opus"]);
});

test("Codex goes on with its last conversation, and takes it along to another service", async () => {
  const home = tempDir("sessions-");
  const dir = join(home, ".codex/sessions/2026/12/24");
  const A = "01a2aaeb-22ce-7401-b650-4e657a417710", B = "01a2aaeb-9db1-77a1-a630-0882c1dd029d";
  const write = (id: string, about: object, lines: object[], at: number) => {
    const file = join(dir, `rollout-2026-12-24T01-00-00-${id}.jsonl`);
    writeFileSync(file, [{ ordinal: 0, type: "session_meta", payload: { id, ...about } }, ...lines].map((l) => `${JSON.stringify(l)}\n`).join(""));
    utimesSync(file, at, at);
    return file;
  };
  const before = harness("codex").before!.replace("/opt/mindhead/lib/bun", process.execPath);
  const run = async (...own: string[]) => (await Bun.$`${["bash", "-c", `${before}\nprintf '%s\\n' "$@"`, "codex", "codex", "resume", "--last", "--yes", ...own]}`.env({ PATH: process.env.PATH!, HOME: home }).quiet()).stdout.toString().trim().split("\n");
  // Nothing there yet: Codex says so itself.
  expect(await run()).toEqual(["codex", "resume", "--last", "--yes"]);

  mkdirSync(dir, { recursive: true });
  const file = write(A, { source: "cli", model_provider: "openai" }, [
    { ordinal: 1, type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: 'Grüße, and "reasoning" is only a word here' }] } },
    { ordinal: 2, type: "response_item", payload: { type: "reasoning", id: "r", summary: [], encrypted_content: "SEALED ".repeat(9) } },
    { ordinal: 3, type: "compacted", payload: { message: "", replacement_history: [{ type: "message", role: "user", content: [] }, { type: "compaction", encrypted_content: "SEALED too" }], replacement_history_metadata: [null, null] } },
  ], 1000);
  // A helper's conversation is newer, and nobody's to go on with.
  write(B, { source: { subagent: "review" }, model_provider: "openai" }, [], 2000);
  const whole = readFileSync(file, "utf8");
  expect(await run()).toEqual(["codex", "resume", A, "--yes"]);
  expect(readFileSync(file, "utf8")).toBe(whole);

  expect(await run("-c", 'model_provider="mindhead-minimax"')).toEqual(["codex", "fork", A, "--yes", "-c", 'model_provider="mindhead-minimax"']);
  const now = readFileSync(file, "utf8");
  expect(now).not.toContain("SEALED");
  expect(now).toContain("Grüße");
  // Codex finds its place in there by position.
  expect(now.split("\n").map((l) => Buffer.byteLength(l))).toEqual(whole.split("\n").map((l) => Buffer.byteLength(l)));
  expect(now.trim().split("\n").map((l) => JSON.parse(l)).slice(2)).toEqual([{ ordinal: 2, type: "response_item", payload: { type: "other" } }, { ordinal: 3, type: "compacted", payload: { message: "", replacement_history: [{ type: "message", role: "user", content: [] }, { type: "other" }], replacement_history_metadata: [null, null] } }]);
  // Somebody has Codex set up for a service of their own.
  writeFileSync(join(home, ".codex/config.toml"), 'model_provider = "corp"\n');
  write(A, { source: "cli", model_provider: "corp" }, [], 3000);
  expect(await run()).toEqual(["codex", "resume", A, "--yes"]);
});

test("what 0.7 called a harness of its own", () => {
  expect(carriedOver({ harness: "claude-minimax", id: "x" })).toEqual({ harness: "claude", model: "minimax/MiniMax-M4", id: "x" } as any);
  expect(carriedOver({ harness: "codex-zai", model: "glm-6" })).toEqual({ harness: "codex", model: "zai/glm-6" });
  for (const x of [{ harness: "claude" }, { harness: "opencode", model: "a/b" }, { harness: "claude-nobody" }]) expect(carriedOver(x)).toBe(x);
});

test("a service of one's own", () => {
  const { secrets, logins, given, env, w } = central();
  const programs = new Set(harnesses().keys());
  const chat = putOwn({ name: "Our gateway", speaks: "chat", url: "llm.corp.example/v1/chat/completions/", models: ["big", " small ", "big"] });
  expect(chat).toMatchObject({ id: "our-gateway", keys: ["OUR_GATEWAY_API_KEY"], own: { url: "https://llm.corp.example/v1", models: ["big", "small"] }, hosts: ["llm.corp.example"] });
  const claude = putOwn({ name: "4 Claude", speaks: "anthropic", url: "https://llm.corp.example/anthropic/v1/", models: ["c"] });
  expect(claude.keys).toEqual(["KEY_4_CLAUDE_API_KEY"]);
  expect(fitted({ harness: "claude", model: "4-claude" }).h.env).toMatchObject({ ANTHROPIC_BASE_URL: "https://llm.corp.example/anthropic", ANTHROPIC_MODEL: "c" });
  // It is in the file that a person can write as well, and survives being read anew.
  expect(JSON.parse(readFileSync(paths.providersFile(), "utf8"))).toHaveLength(2);

  expect(given("opencode")).toEqual([]);
  secrets.set("all", "OUR_GATEWAY_API_KEY", "secret");
  // OpenCode and Pi don't list it first, so it is there to pick. Claude Code can't work with what it speaks.
  expect(logins.models(w("opencode")).list.map((m) => m.id)).toEqual(["our-gateway/big", "our-gateway/small"]);
  expect(() => logins.wanted(w("claude", { model: "our-gateway" }))).toThrow("Claude Code can't work with Our gateway");
  // Also where logins aren't trusted: it says where the service is, and keys go there anyway.
  for (const host of ["h", "distrusted"]) {
    const [part] = given("opencode", { hostId: host }).flatMap((l: any) => l.parts);
    expect(part).toMatchObject({ at: "provider.our-gateway", value: { npm: "@ai-sdk/openai-compatible", options: { baseURL: "https://llm.corp.example/v1", apiKey: "{env:OUR_GATEWAY_API_KEY}" }, models: { big: {}, small: {} } } });
    expect(JSON.stringify(part)).not.toContain("secret");
  }
  // A service and its key give the existing programs more models.
  expect(new Set(harnesses().keys())).toEqual(programs);
  expect(env("pi")).toEqual({ OUR_GATEWAY_API_KEY: "secret" });
  expect(described(chat, "pi")!.value).toMatchObject({ baseUrl: "https://llm.corp.example/v1", api: "openai-completions", apiKey: "$OUR_GATEWAY_API_KEY" });
  // OpenCode wants Anthropic's address with the version, the others without.
  expect([(described(claude, "opencode")!.value as any).options.baseURL, (described(claude, "crush")!.value as any).base_url]).toEqual(["https://llm.corp.example/anthropic/v1", "https://llm.corp.example/anthropic"]);
  expect(given("gemini")).toEqual([]);
  expect(logins.hostsFor(w("opencode"))).toEqual(["llm.corp.example"]);
  expect(logins.hostsFor(w("gemini"))).toEqual([]);

  // Changing it keeps the id, and with that the key.
  expect(putOwn({ id: "our-gateway", name: "Gateway", speaks: "responses", url: "https://new.example/v1", models: ["g"] })).toMatchObject({ id: "our-gateway", name: "Gateway", keys: ["OUR_GATEWAY_API_KEY"] });
  expect(logins.wanted(w("codex", { model: "our-gateway" }))).toBe("our-gateway/g");
  logins.deleteService("our-gateway");
  expect([providers().has("our-gateway"), logins.models(w("codex")).list.length > 0, secrets.list()]).toEqual([false, false, []]);
});

test("what isn't a service, and what must not be taken away", async () => {
  const { logins } = central();
  const put = (patch: object) => () => putOwn({ name: "A", speaks: "chat", url: "https://a.example/v1", models: ["m"], ...patch });
  expect(put({ name: "!!" })).toThrow("letters or digits");
  expect(put({ name: "MiniMax" })).toThrow("already");
  expect(put({ name: "Codex" })).toThrow("already");
  expect(put({ url: "http://localhost:11434/v1" })).toThrow("its own container");
  for (const url of ["", "https://me:pw@a.example", "https://a.example/?x=1", "ftp://a.example"]) expect(put({ url })).toThrow("isn't the address");
  expect(put({ models: [" "] })).toThrow("at least one model");
  expect(put({ models: ['a"b'] })).toThrow("isn't the name of a model");
  expect(put({ id: "minimax" })).toThrow("no such service");
  expect(() => logins.deleteService("minimax")).toThrow("no such service");
  await expect(logins.putService({ name: "A", speaks: "chat", url: "https://a.example/v1", models: ["m"] })).rejects.toThrow("needs a key");
  expect(providers().has("a")).toBe(false);
  await logins.putService({ name: "A", speaks: "responses", url: "https://a.example/v1", models: ["m"], key: "k" });
  (logins as any).app.usesModel = (is: (model: string) => boolean) => (is("a/m") && !is("b/m") ? "my-agent" : undefined);
  expect(() => logins.deleteService("a")).toThrow("my-agent still works with it");
});

test("a person's file goes first", () => {
  writeFileSync(paths.providersFile(), JSON.stringify([{ id: "minimax", claude: { url: "https://api.minimaxi.com/anthropic", model: "M" }, hosts: ["api.minimaxi.com"] }, { id: "mine", keys: ["MINE"] }]));
  const x = putOwn({ name: "x9x", speaks: "chat", url: "https://x.example", models: ["m"] });
  deleteOwn(x.id);
  expect(fitted({ harness: "claude", model: "minimax" }).h.env!.ANTHROPIC_BASE_URL).toBe("https://api.minimaxi.com/anthropic");
  expect(services().get("minimax")!.name).toBe("MiniMax");
  expect(services().get("mine")!.keys).toEqual(["MINE"]);
});
