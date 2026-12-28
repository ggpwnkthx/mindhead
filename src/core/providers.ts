/**
 * Who a person has accounts with.
 *
 * A login belongs to a provider, not to a harness: somebody signs in to
 * OpenAI once, and every harness that can work with that account gets it,
 * in the form it expects (`accounts` in harnesses.ts). Which ones may is
 * up to the provider. Anthropic and Google keep their subscriptions to
 * their own programs, so the others get an API key there.
 *
 * ~/.config/mindhead/providers.json adds to these or changes them by `id`; it
 * is a list of the same objects. What a person adds in the window ends up
 * there. A harness with a `login` of its own is a provider, too.
 *
 * Which harness knows which service, and what it calls the key, was read out
 * of the programs themselves: OpenCode 1.19, Pi and Crush 1.2.
 *
 * Where Claude Code can have any model of a service with many (`claude.any`), read
 * in December 2026: https://huggingface.co/docs/inference-providers/integrations/claude-code,
 * https://docs.fireworks.ai/nexus/harnesses/claude-code,
 * https://vercel.com/docs/ai-gateway/coding-agents/claude-code and
 * https://docs.deepinfra.com/integrations/anthropic. Poe has only Claude's models there,
 * OpenCode Zen and Novita some of theirs, and Venice needs a program in between.
 *
 * RouterPlus is in none of those programs, nor in the public catalog, so they are
 * told of it (`told`). Read in December 2026: https://app.routerplus.com/docs/install.md,
 * https://app.routerplus.com/docs/api-responses.md, https://app.routerplus.com/docs/pricing.md,
 * https://routerplus.com/deepseek-pass/claude-code/ and https://routerplus.com/deepseek-pass/opencode/.
 *
 * Where a service's own documentation says how long it keeps a conversation's
 * prompt cache, that is beside it as `cache`, with the page it is written on.
 * The timers count down from it; see core/cache.ts.
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { Protocol, Provider } from "../shared/types.ts";
import { forgetHarnesses, harnesses } from "./harnesses.ts";
import { slug } from "./names.ts";
import { paths } from "./paths.ts";

/** For services that OpenCode, Pi and Crush all know, by the same name. */
const all = (key: string) => ({ opencode: key, pi: key, crush: key });

/** The one model that a RouterPlus Pass covers, by exactly this id: "deepseek/deepseek-v4.1-flash" is another one there, paid from credits. */
const ROUTERPLUS_PASS = "deepseek/deepseek-v4.1-flash-1214";

const BUILT_IN: Provider[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    // Made for this: it lasts a year and doesn't change, so any number of agents can use it.
    account: {
      label: "Claude account",
      harness: "claude",
      files: [".claude/.credentials.json"],
      ways: [{ label: "Claude account", command: ["claude", "setup-token"], paste: true, note: "For a Pro, Max, Team or Enterprise plan. Mindhead gets a token for its agents that lasts a year." }],
      token: { pattern: "sk-ant-oat01-[A-Za-z0-9_-]{40,}", days: 365 },
      only: "Anthropic allows Claude plans in its own programs only. Other harnesses need an API key.",
    },
    keys: ["ANTHROPIC_API_KEY"],
    readers: all("ANTHROPIC_API_KEY"),
    keyPage: "https://platform.claude.com/settings/keys",
    // "By default, the cache has a 5-minute lifetime. The cache is refreshed for no additional cost each time the cached content is used."
    cache: { ttlMs: 5 * 60_000, doc: "https://platform.claude.com/docs/en/build-with-claude/prompt-caching" },
  },
  {
    id: "openai",
    name: "OpenAI",
    account: {
      label: "ChatGPT account",
      harness: "codex",
      files: [".codex/auth.json"],
      ways: [
        { label: "In the browser", command: ["codex", "login"], callback: 1455 },
        { label: "With a device code", command: ["codex", "login", "--device-auth"], note: "Works from any device. It has to be turned on in ChatGPT's security settings first." },
      ],
      ready: '"access_token":\\s*"[^"]',
      // Whoever renews it gets a new one, and every other copy is dead.
      renew: { secret: "tokens.refresh_token", token: "tokens.access_token", command: ["codex", "exec", "--skip-git-repo-check", "Reply with the single word OK."] },
      account: ".codex/auth.json#tokens.id_token",
      parts: { access: "tokens.access_token", account_id: "tokens.account_id" },
    },
    keys: ["OPENAI_API_KEY"],
    readers: all("OPENAI_API_KEY"),
    keyPage: "https://platform.openai.com/api-keys",
    // "GPT-5.6 and later: '30m' (default), Minimum lifetime 30 minutes ... OpenAI may retain entries longer." Earlier models: "around 5 to 10 minutes of inactivity, up to one hour", so for those nothing is counted.
    cache: { ttlMs: 30 * 60_000, doc: "https://platform.openai.com/docs/guides/prompt-caching", models: "^gpt-(5\\.6|[6-9])" },
  },
  {
    id: "google",
    name: "Google",
    account: {
      label: "Google account",
      harness: "gemini",
      files: [".gemini/oauth_creds.json", ".gemini/google_accounts.json"],
      ways: [{ label: "Google account", command: ["gemini"], paste: true }],
      env: { NO_BROWSER: "true" },
      ready: '"refresh_token":\\s*"[^"]',
      settings: { ".gemini/settings.json": { security: { auth: { selectedType: "oauth-personal" } } } },
      account: ".gemini/google_accounts.json#active",
      only: "Google allows this sign-in in Gemini CLI only. Other harnesses need an API key.",
    },
    keys: ["GEMINI_API_KEY"],
    readers: all("GEMINI_API_KEY"),
    keyPage: "https://aistudio.google.com/apikey",
  },
  {
    id: "github",
    name: "GitHub", called: { opencode: "github-copilot", pi: "github-copilot" },
    git: "https://github.com",
    account: {
      label: "GitHub account",
      files: [".config/gh/hosts.yml"],
      ways: [{ label: "With a code", command: ["gh", "auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--insecure-storage", "--scopes", "workflow"] }],
      // Without a question about git, and without waiting for Enter.
      env: { GH_PROMPT_DISABLED: "1" },
      token: { pattern: "(?<=oauth_token: )[A-Za-z0-9_]{20,}", file: true },
      models: "https://api.githubcopilot.com/models",
      caution: "Agents of these harnesses hold this login, and can do with it on GitHub whatever you can. If your GitHub plan has no Copilot, only Copilot CLI's agents get it. You can turn it off for each harness, or for all of them at once: then the login is for git only.",
    },
    keys: ["COPILOT_GITHUB_TOKEN"],
    keyNote: "A fine-grained token with only the permission “Copilot Requests”. Copilot CLI then gets this one instead of your GitHub login, which can do much more.",
    keyPage: "https://github.com/settings/personal-access-tokens/new",
  },
  // ── With an API key only ─────────────────────────────────────────────────
  // "Claude Code with OpenRouter is only guaranteed to work with the Anthropic first-party provider": https://openrouter.ai/docs/cookbook/coding-agents/claude-code-integration
  // Its key goes in ANTHROPIC_AUTH_TOKEN, and ANTHROPIC_API_KEY has to be there and empty, not just unset:
  // https://openrouter.ai/docs/guides/guides/claude-code-integration
  { id: "openrouter", name: "OpenRouter", keys: ["OPENROUTER_API_KEY"], readers: all("OPENROUTER_API_KEY"), hosts: ["openrouter.ai"], keyPage: "https://openrouter.ai/settings/keys", claude: { url: "https://openrouter.ai/api", env: { ANTHROPIC_API_KEY: "" } } },
  {
    id: "minimax", name: "MiniMax", keys: ["MINIMAX_API_KEY"], readers: all("MINIMAX_API_KEY"), hosts: ["api.minimax.io"],
    keyPage: "https://platform.minimax.io/console/plan", keyNote: "The key of a plan, or one that is paid by use. This is for minimax.io, not for the service in China.",
    claude: { url: "https://api.minimax.io/anthropic", model: "MiniMax-M4[1m]", env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "524288" } },
    codex: { url: "https://api.minimax.io/v1", model: "MiniMax-M4" },
  },
  {
    id: "zai", name: "Z.AI (GLM)", keys: ["ZAI_API_KEY", "ZHIPU_API_KEY"], readers: { opencode: "ZHIPU_API_KEY", pi: "ZAI_API_KEY", crush: "ZAI_API_KEY" }, hosts: ["api.z.ai"],
    keyPage: "https://z.ai/manage-apikey/apikey-list", keyNote: "Keys for the GLM Coding Plan and for paying by use are different ones. Claude Code, Codex, Pi and Crush go to the plan's address; OpenCode has both to choose from.",
    claude: { url: "https://api.z.ai/api/anthropic", model: "glm-5.4[1m]", env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "1000000" } },
    codex: { url: "https://api.z.ai/api/v1", model: "glm-5.4" },
  },
  {
    id: "kimi", name: "Kimi Code", called: { opencode: "kimi-code-plan-global", pi: "kimi-coding" }, keys: ["KIMI_API_KEY", "KIMI_CODING_API_KEY"], readers: { opencode: "KIMI_API_KEY", pi: "KIMI_API_KEY", crush: "KIMI_CODING_API_KEY" }, hosts: ["api.kimi.ai", "api.kimi.com"],
    keyPage: "https://www.kimi.ai/code/console", keyNote: "For a Kimi membership, from kimi.ai. Pi and Crush only ask at kimi.com, which may not know it. A key that is paid by use belongs to Moonshot AI.",
    claude: { url: "https://api.kimi.ai/coding/", model: "k3.2-flash[1m]", key: "ANTHROPIC_API_KEY", env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "1048576", CLAUDE_CODE_MAX_CONTEXT_TOKENS: "1048576" } },
    codex: { url: "https://api.kimi.ai/coding/v1", model: "k3.2-flash" },
  },
  {
    id: "moonshot", name: "Moonshot AI (Kimi)", called: { opencode: "moonshotai", pi: "moonshotai" }, keys: ["MOONSHOT_API_KEY"], readers: all("MOONSHOT_API_KEY"), hosts: ["api.moonshot.ai"], keyPage: "https://platform.moonshot.ai/console/api-keys",
    claude: { url: "https://api.moonshot.ai/anthropic", model: "kimi-k3[1m]", env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "1000000" } },
    // "The Chat Completions API and Responses API write to the cache with a 5m TTL by default ... each hit resets the validity to 5 minutes."
    cache: { ttlMs: 5 * 60_000, doc: "https://platform.moonshot.ai/docs/guide/context-caching" },
  },
  {
    id: "deepseek", name: "DeepSeek", keys: ["DEEPSEEK_API_KEY"], readers: all("DEEPSEEK_API_KEY"), hosts: ["api.deepseek.com"], keyPage: "https://platform.deepseek.com/api_keys",
    claude: { url: "https://api.deepseek.com/anthropic", model: "deepseek-flash[1m]", env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "786432" } },
    codex: { url: "https://api.deepseek.com/", model: "deepseek-flash" },
  },
  {
    id: "qwen", name: "Alibaba Cloud (Qwen)", called: { opencode: "alibaba" }, keys: ["DASHSCOPE_API_KEY", "ALIBABA_SINGAPORE_API_KEY"], readers: { opencode: "DASHSCOPE_API_KEY", crush: "ALIBABA_SINGAPORE_API_KEY" }, hosts: ["dashscope-intl.aliyuncs.com"],
    keyPage: "https://modelstudio.console.alibabacloud.com/?tab=globalset#/efm/api_key", keyNote: "One that is paid by use, from the international site. The Coding Plan has another key and another address.",
    claude: { url: "https://dashscope-intl.aliyuncs.com/apps/anthropic", model: "qwen3.7-plus" },
  },
  {
    // A pass goes by the organization and the model, not by a key, an address or a header:
    // "Every API key in it uses the pass automatically for deepseek/deepseek-v4.1-flash-1214."
    id: "routerplus", name: "RouterPlus", keys: ["TM_API_KEY"], readers: all("TM_API_KEY"), hosts: ["api.routerplus.com"],
    keyPage: "https://app.routerplus.com/console/keys", keyNote: "A RouterPlus Pass needs no key of its own: every key of the organization uses it, for DeepSeek V4.1 Flash 1214 only. Other models are paid from credits, and so is everything with a key that is set to “Use credit only” or has a routing policy. When the allowance is used up, requests go on with your credit unless you turn that off in Billing in RouterPlus's console. If a renewal isn't paid, the pass stops, and until you pay, requests use your credit at the regular price, if that is still on.",
    claude: { url: "https://api.routerplus.com", model: ROUTERPLUS_PASS },
    // Its Responses API passes OpenAI's models on as they are. Others, this one too, are a "preview" there: translated to chat and back, without the reasoning of earlier turns.
    codex: { url: "https://api.routerplus.com/v1", model: ROUTERPLUS_PASS },
    // The context is its model list's, a little less than the pass's pages say. What a program may answer is held from the balance while it does, so this isn't the most that the model could.
    told: { speaks: "chat", url: "https://api.routerplus.com/v1", models: [{ id: ROUTERPLUS_PASS, name: "DeepSeek V4.1 Flash 1214", context: 1_040_000, output: 32_768 }] },
  },
  { id: "opencode", name: "OpenCode Zen", keys: ["OPENCODE_API_KEY"], readers: all("OPENCODE_API_KEY"), hosts: ["opencode.ai"], keyPage: "https://opencode.ai/auth" },
  { id: "xai", name: "xAI", keys: ["XAI_API_KEY"], readers: all("XAI_API_KEY"), hosts: ["api.x.ai"], keyPage: "https://console.x.ai" },
  { id: "mistral", name: "Mistral", keys: ["MISTRAL_API_KEY"], readers: all("MISTRAL_API_KEY"), hosts: ["api.mistral.ai"], keyPage: "https://console.mistral.ai/api-keys" },
  { id: "groq", name: "Groq", keys: ["GROQ_API_KEY"], readers: all("GROQ_API_KEY"), hosts: ["api.groq.com"], keyPage: "https://console.groq.com/keys",
    // "All cached data automatically expires after 2 hours without use."
    cache: { ttlMs: 2 * 60 * 60_000, doc: "https://console.groq.com/docs/prompt-caching" } },
  { id: "cerebras", name: "Cerebras", keys: ["CEREBRAS_API_KEY"], readers: all("CEREBRAS_API_KEY"), hosts: ["api.cerebras.ai"], keyPage: "https://cloud.cerebras.ai" },
  { id: "huggingface", name: "Hugging Face", keys: ["HF_TOKEN"], readers: all("HF_TOKEN"), hosts: ["router.huggingface.co"], keyPage: "https://huggingface.co/settings/tokens", claude: { url: "https://router.huggingface.co", any: true } },
  { id: "fireworks", name: "Fireworks AI", called: { opencode: "fireworks-ai", pi: "fireworks" }, keys: ["FIREWORKS_API_KEY"], readers: all("FIREWORKS_API_KEY"), hosts: ["api.fireworks.ai"], keyPage: "https://app.fireworks.ai/settings/users/api-keys", claude: { url: "https://api.fireworks.ai/inference", any: true } },
  { id: "together", name: "Together AI", called: { opencode: "togetherai", pi: "together" }, keys: ["TOGETHER_API_KEY"], readers: { opencode: "TOGETHER_API_KEY", pi: "TOGETHER_API_KEY" }, hosts: ["api.together.xyz", "api.together.ai"], keyPage: "https://api.together.ai/settings/api-keys" },
  { id: "xiaomi", name: "Xiaomi MiMo", keys: ["XIAOMI_API_KEY", "XIAOMI_MIMO_API_KEY"], readers: { opencode: "XIAOMI_API_KEY", pi: "XIAOMI_API_KEY", crush: "XIAOMI_MIMO_API_KEY" }, hosts: ["*.xiaomimimo.com"], keyPage: "https://platform.xiaomimimo.com" },
  { id: "nvidia", name: "NVIDIA", keys: ["NVIDIA_API_KEY"], readers: { opencode: "NVIDIA_API_KEY", pi: "NVIDIA_API_KEY" }, hosts: ["integrate.api.nvidia.com"], keyPage: "https://build.nvidia.com/settings/api-keys" },
  { id: "vercel", name: "Vercel AI Gateway", called: { pi: "vercel-ai-gateway" }, keys: ["AI_GATEWAY_API_KEY", "VERCEL_API_KEY"], readers: { opencode: "AI_GATEWAY_API_KEY", pi: "AI_GATEWAY_API_KEY", crush: "VERCEL_API_KEY" }, hosts: ["ai-gateway.vercel.sh"], keyPage: "https://vercel.com/ai-gateway", claude: { url: "https://ai-gateway.vercel.sh/claude-code", any: true } },
  { id: "baseten", name: "Baseten", keys: ["BASETEN_API_KEY"], readers: all("BASETEN_API_KEY"), hosts: ["inference.baseten.co"], keyPage: "https://app.baseten.co/settings/api_keys" },
  { id: "nebius", name: "Nebius Token Factory", keys: ["NEBIUS_API_KEY"], readers: { opencode: "NEBIUS_API_KEY", crush: "NEBIUS_API_KEY" }, hosts: ["api.tokenfactory.nebius.com"], keyPage: "https://tokenfactory.nebius.com" },
  { id: "synthetic", name: "Synthetic", keys: ["SYNTHETIC_API_KEY"], readers: { opencode: "SYNTHETIC_API_KEY", crush: "SYNTHETIC_API_KEY" }, hosts: ["api.synthetic.new"], keyPage: "https://synthetic.new" },
  { id: "chutes", name: "Chutes", keys: ["CHUTES_API_KEY"], readers: { opencode: "CHUTES_API_KEY", crush: "CHUTES_API_KEY" }, hosts: ["llm.chutes.ai"], keyPage: "https://chutes.ai" },
  { id: "venice", name: "Venice AI", keys: ["VENICE_API_KEY"], readers: { opencode: "VENICE_API_KEY", crush: "VENICE_API_KEY" }, hosts: ["api.venice.ai"], keyPage: "https://venice.ai/settings/api" },
  { id: "scaleway", name: "Scaleway", keys: ["SCALEWAY_API_KEY", "SCW_SECRET_KEY"], readers: { opencode: "SCALEWAY_API_KEY", crush: "SCW_SECRET_KEY" }, hosts: ["api.scaleway.ai"], keyPage: "https://console.scaleway.com/iam/api-keys" },
  { id: "ollama", name: "Ollama Cloud", called: { opencode: "ollama-cloud" }, keys: ["OLLAMA_API_KEY"], readers: { opencode: "OLLAMA_API_KEY" }, hosts: ["ollama.com"], keyPage: "https://ollama.com/settings/keys" },
  { id: "deepinfra", name: "Deep Infra", keys: ["DEEPINFRA_API_KEY"], readers: { opencode: "DEEPINFRA_API_KEY" }, hosts: ["api.deepinfra.com"], keyPage: "https://deepinfra.com/dash/api_keys", claude: { url: "https://api.deepinfra.com/anthropic", any: true } },
  { id: "novita", name: "Novita AI", called: { opencode: "novita-ai" }, keys: ["NOVITA_API_KEY"], readers: { opencode: "NOVITA_API_KEY" }, hosts: ["api.novita.ai"], keyPage: "https://novita.ai/settings/key-management" },
  { id: "siliconflow", name: "SiliconFlow", keys: ["SILICONFLOW_API_KEY"], readers: { opencode: "SILICONFLOW_API_KEY" }, hosts: ["api.siliconflow.com"], keyPage: "https://cloud.siliconflow.com/account/ak" },
  { id: "sambanova", name: "SambaNova", keys: ["SAMBANOVA_API_KEY"], readers: { opencode: "SAMBANOVA_API_KEY" }, hosts: ["api.sambanova.ai"], keyPage: "https://cloud.sambanova.ai/apis" },
  { id: "stepfun", name: "StepFun", keys: ["STEPFUN_API_KEY"], readers: { opencode: "STEPFUN_API_KEY" }, hosts: ["api.stepfun.ai"], keyPage: "https://platform.stepfun.ai" },
  { id: "cohere", name: "Cohere", keys: ["COHERE_API_KEY"], readers: { opencode: "COHERE_API_KEY" }, hosts: ["api.cohere.com"], keyPage: "https://dashboard.cohere.com/api-keys" },
  { id: "perplexity", name: "Perplexity", keys: ["PERPLEXITY_API_KEY"], readers: { opencode: "PERPLEXITY_API_KEY" }, hosts: ["api.perplexity.ai"], keyPage: "https://www.perplexity.ai/settings/api" },
  { id: "poe", name: "Poe", keys: ["POE_API_KEY"], readers: { opencode: "POE_API_KEY" }, hosts: ["api.poe.com"], keyPage: "https://poe.com/api_key" },
];

let known: Map<string, Provider> | undefined;
let cache: Map<string, Provider> | undefined;

/** Providers as they are listed, here and in a person's own file. */
export function services(): Map<string, Provider> {
  if (known) return known;
  known = new Map(BUILT_IN.map((p) => [p.id, p]));
  for (const p of written()) {
    if (!p.id || !isId(p.id)) throw new Error(`${paths.providersFile()}: "${p.id}" is not a valid provider id`);
    const base = known.get(p.id);
    if (!base && !p.keys?.length) throw new Error(`${paths.providersFile()}: provider ${p.id} needs "keys", the names its API key goes by`);
    const merged = { name: p.id, ...base, ...p, id: p.id, ...(base?.account && p.account ? { account: { ...base.account, ...p.account } } : {}) };
    known.set(p.id, p.own ? { ...merged, ...toldAbout(p.own, p.keys![0]!) } : merged);
  }
  return known;
}

/** Those, and harnesses that have a sign-in of their own. */
export function providers(): Map<string, Provider> {
  if (cache) return cache;
  cache = new Map(services());
  for (const h of harnesses().values()) {
    if (!h.login || cache.has(h.id)) continue;
    cache.set(h.id, { id: h.id, name: h.name, keys: h.secrets, account: { harness: h.id, files: h.credentials ?? [], ...h.login } });
  }
  return cache;
}

/** Whether a login for this provider can be kept for git alone: it is for a git host, and its account brings models, too. */
export const forGitOnly = (p: Provider | undefined) => !!p?.git && !!p.account?.models;

/** Whose key goes by this name. */
export function providerOfKey(name: string): Provider | undefined {
  return [...providers().values()].find((p) => p.keys?.includes(name));
}

// ── A person's own ───────────────────────────────────────────────────────

const isId = (id: string) => /^[a-z0-9][a-z0-9-]{0,30}$/.test(id);

function written(): Partial<Provider>[] {
  const file = paths.providersFile();
  if (!existsSync(file)) return [];
  const list = JSON.parse(readFileSync(file, "utf8")) as Partial<Provider>[];
  if (!Array.isArray(list)) throw new Error(`${file} has to be a list of providers`);
  return list;
}

function write(list: Partial<Provider>[]): void {
  const file = paths.providersFile();
  writeFileSync(`${file}.new`, `${JSON.stringify(list, null, 2)}\n`, { mode: 0o600 });
  renameSync(`${file}.new`, file);
  known = cache = undefined;
  forgetHarnesses();
}

/** Which harnesses can work with a service that speaks this. OpenCode, Pi and Crush are told where it is; see `described`. */
function toldAbout(own: NonNullable<Provider["own"]>, key: string): Partial<Provider> {
  return {
    readers: all(key), hosts: [new URL(own.url).hostname],
    ...(own.speaks === "anthropic" ? { claude: { url: own.url, model: own.models[0] } } : {}),
    ...(own.speaks === "responses" ? { codex: { url: own.url, model: own.models[0]! } } : {}),
  };
}

/** Adds a service that isn't in the list, or changes it. */
export function putOwn(p: { id?: string; name: string; speaks: Protocol; url: string; models: string[] }): Provider {
  const name = p.name.trim().slice(0, 60);
  const id = p.id ?? slug(name).slice(0, 24).replace(/-+$/, "");
  if (!id || !isId(id)) throw new Error("it needs a name with letters or digits in it");
  const list = written();
  if (p.id ? !list.some((x) => x.id === id && x.own) : providers().has(id) || harnesses().has(id)) throw new Error(p.id ? "there is no such service" : `there is a provider "${providers().get(id)?.name ?? id}" already; give it another name`);
  if (!["chat", "responses", "anthropic"].includes(p.speaks)) throw new Error("it speaks chat, responses or anthropic");
  const models = [...new Set(p.models.map((m) => m.trim()).filter(Boolean))];
  if (!models.length) throw new Error("it needs the name of at least one model");
  const strange = models.find((m) => !/^[\w./:@+[\]-]{1,200}$/.test(m));
  if (strange) throw new Error(`"${strange}" isn't the name of a model`);
  const own = { speaks: p.speaks, url: addressOf(p.url, p.speaks), models };
  const made = { id, name, keys: [`${id.toUpperCase().replaceAll("-", "_")}_API_KEY`], own };
  // A key's name can't start with a digit.
  if (/^\d/.test(made.keys[0]!)) made.keys[0] = `KEY_${made.keys[0]}`;
  write([...list.filter((x) => x.id !== id), made]);
  return services().get(id)!;
}

export function deleteOwn(id: string): void {
  const list = written();
  if (!list.some((x) => x.id === id && x.own)) throw new Error("there is no such service");
  write(list.filter((x) => x.id !== id));
}

/** As programs expect it: without a slash at the end, and Anthropic's without the version, which they add. */
function addressOf(typed: string, speaks: Protocol): string {
  const text = typed.trim();
  const url = URL.parse(text.includes("://") ? text : `https://${text}`);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.search || url.hash || !/^[a-z0-9.-]+$/i.test(url.hostname) || !text) throw new Error(`"${typed}" isn't the address of a service; it looks like https://api.example.com/v1`);
  if (/^(localhost|127\.|0\.0\.0\.0)/.test(url.hostname)) throw new Error("for an agent, localhost is its own container. Give an address of this machine that the agent's host can reach");
  const path = url.pathname.replace(/\/+$/, "").replace(/\/(chat\/completions|responses|messages)$/, "");
  return `${url.origin}${speaks === "anthropic" ? path.replace(/\/v1$/, "") : path}`;
}

const NPM = { chat: "@ai-sdk/openai-compatible", responses: "@ai-sdk/openai", anthropic: "@ai-sdk/anthropic" };
const PI = { chat: "openai-completions", responses: "openai-responses", anthropic: "anthropic-messages" };
const CRUSH = { chat: "openai-compat", responses: "openai", anthropic: "anthropic" };

/** A service that harnesses don't know, the way each is told of it. The key stays in the environment. `also` is the agent's model, which may not be in the list. */
export function described(p: Provider, harness: string, also?: string): { file: string; at: string; value: unknown } | undefined {
  const from = p.own ?? p.told;
  if (!from) return undefined;
  const { speaks, url } = from;
  const models: { id: string; name?: string; context?: number; output?: number }[] = from.models.map((m) => (typeof m === "string" ? { id: m } : m));
  // Of this one nothing is known. With a size that is too small, a program only tidies up early.
  if (p.told && also && !models.some((m) => m.id === also)) models.push({ id: also, name: also, context: 128_000, output: 16_384 });
  const key = p.keys![0]!;
  switch (harness) {
    case "opencode": return { file: ".config/opencode/opencode.json", at: `provider.${p.id}`, value: { npm: NPM[speaks], name: p.name, options: { baseURL: speaks === "anthropic" ? `${url}/v1` : url, apiKey: `{env:${key}}` }, models: Object.fromEntries(models.map((m) => [m.id, { name: m.name ?? m.id, ...(m.context && { limit: { context: m.context, output: m.output } }) }])) } };
    case "pi": return { file: ".pi/agent/models.json", at: `providers.${p.id}`, value: { baseUrl: url, api: PI[speaks], apiKey: `$${key}`, models: models.map((m) => ({ id: m.id, ...(m.context && { name: m.name, contextWindow: m.context, maxTokens: m.output }) })) } };
    case "crush": return { file: ".config/crush/crush.json", at: `providers.${p.id}`, value: { name: p.name, type: CRUSH[speaks], base_url: url, api_key: `$${key}`, models: models.map((m) => ({ id: m.id, name: m.name ?? m.id, context_window: m.context ?? 128000, default_max_tokens: m.output ?? 16000 })) } };
  }
  return undefined;
}
