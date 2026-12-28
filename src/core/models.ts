/**
 * Which model an agent works with, and with that, whose.
 *
 * Another service's model has the service's name in front:
 * "minimax/MiniMax-M4". OpenCode and Pi work with any number of services at
 * a time and write it like that themselves, so they get it as it is. Claude
 * Code and Codex work with one for as long as they run. They are pointed to
 * it when they start, and that is all there is to it: the same harness, the
 * same image, the same conversation.
 *
 * With Anthropic or OpenAI they are started as ever. Nothing of Mindhead's sits
 * between them and their own service.
 */

import { knownOpenRouterModel, type About } from "./about.ts";
import { catalogId, providerTag, route } from "../shared/routing.ts";
import type { Harness, Provider } from "../shared/types.ts";
import { CLAUDE_SETTINGS, harness, harnesses } from "./harnesses.ts";
import { described, services } from "./providers.ts";

/** Those that Mindhead has to point to a service. */
const ONE_AT_A_TIME: Record<string, (p: Provider) => { url: string; model?: string } | undefined> = {
  claude: (p) => p.claude,
  codex: (p) => p.codex,
};

export const oneAtATime = (harnessId: string): boolean => harnessId in ONE_AT_A_TIME;

/** Can this harness be pointed to it? */
export const reaches = (harnessId: string, p: Provider): boolean => !!p.keys && !!ONE_AT_A_TIME[harnessId]?.(p);

/** What a service goes by in front of a model, in this harness. */
export const calledIn = (harnessId: string, p: Provider): string => (harnessId === "opencode" || harnessId === "pi" ? p.called?.[harnessId] : undefined) ?? p.id;

/** OpenRouter accepts a full id as well as Claude Code's own names. */
export const allMakers = (p: Provider) => p.id === "openrouter" || !!p.claude?.any;

export const offers = (harnessId: string, p: Provider, id: string): boolean => (harnessId === "claude" ? !!p.claude && !p.claude.model && (allMakers(p) || id.startsWith("anthropic/")) : harnessId === "opencode" || harnessId === "pi");

/** "minimax/MiniMax-M4" and just "minimax" are MiniMax's. */
export function split(model: string | undefined): { provider?: Provider; name?: string } {
  if (!model) return {};
  const at = model.indexOf("/");
  const provider = services().get(at < 0 ? model : model.slice(0, at));
  return provider ? { provider, name: (at < 0 ? "" : model.slice(at + 1)) || undefined } : { name: model };
}

/** What Claude Code adds to a name, for a window of a million tokens. Nobody has to know. */
const plain = (model: string) => model.replace(/\[1m\]$/, "");

/** The models that Mindhead knows of a service, in this harness. */
export function modelsOf(harnessId: string, p: Provider): string[] {
  const usual = ONE_AT_A_TIME[harnessId]?.(p)?.model;
  return p.own?.models ?? (usual ? [plain(usual)] : []);
}

/** The name with everything in it that is left out where it's clear: the usual model, or nothing for the harness's own service. */
export function named(harnessId: string, model: string | undefined): string | undefined {
  const { provider: p, name } = split(model);
  if (!oneAtATime(harnessId)) return (p && !name && toldFirst(harnessId, p)) || model || undefined;
  if (!p) return model || undefined;
  if (isOwn(harnessId, p)) return name;
  const known = modelsOf(harnessId, p);
  const which = name === undefined ? known[0] : (known.find((m) => m === plain(name)) ?? name);
  return which ? `${p.id}/${which}` : p.id;
}

/** What the bare name of a service means to a harness that is told of it: the first of those models. A person's own is left as it was typed. */
function toldFirst(harnessId: string, p: Provider): string | undefined {
  return !p.own && p.told && described(p, harnessId) ? `${calledIn(harnessId, p)}/${p.told.models[0]!.id}` : undefined;
}

const isOwn = (harnessId: string, p: Provider) => p.id in (harness(harnessId).accounts ?? {});

/** The other service it works with, if it is one that Mindhead has to point it to. */
export function elsewhere(harnessId: string, model: string | undefined): Provider | undefined {
  if (!oneAtATime(harnessId)) return undefined;
  const { provider } = split(model);
  return provider && !isOwn(harnessId, provider) && reaches(harnessId, provider) ? provider : undefined;
}

/** The harness as it runs with this model, and what is left to tell it on its command line. */
export function fitted(w: { harness: string; model?: string }, about?: About): { h: Harness; model?: string; part?: { file: string; at: string; value: unknown; smallModel?: string } } {
  const h = harness(w.harness);
  if (w.model) {
    const { base, order } = route(w.model);
    if (order && (!["pi", "opencode"].includes(h.id) || order.some((tag) => !providerTag.test(tag)) || !split(base).name)) throw new Error("This provider order needs OpenCode or Pi and valid OpenRouter provider slugs");
    const original = catalogId(w.model);
    if (original !== w.model && (h.id === "pi" || h.id === "opencode")) {
      const model = order ? base : w.model;
      const id = split(model).name!;
      const source = split(original).name;
      const provider = order && { order, only: order, allow_fallbacks: false };
      const facts = source && (about?.openRouterModel(source) ?? knownOpenRouterModel(source));
      const { context, output, reasoning, textOnly, price, cacheRead, cacheWrite } = facts || {};
      const input = textOnly ? ["text"] : ["text", "image"];
      // Pi's modelOverrides leaves Claude on Messages, which ignores openRouterRouting.
      // Set the API on this entry alone. A preset without a model has no catalog facts.
      const part = h.id === "pi"
        ? { file: ".pi/agent/models.json", at: "providers.openrouter", value: { models: [{
            id, api: "openai-completions", contextWindow: context || 128000, maxTokens: output || 128000,
            reasoning: reasoning ?? true, input,
            cost: price && { input: price[0], output: price[1], cacheRead: cacheRead ?? 0, cacheWrite: cacheWrite ?? 0 },
            compat: provider && { openRouterRouting: provider },
          }] } }
        // OpenCode looks up facts by id. The OpenRouter SDK takes the wire id from options.model.
        : { file: ".config/opencode/opencode.json", at: "provider.openrouter", smallModel: order && model,
            value: { models: { [id]: {
              ...(source ? { id: source } : { limit: { context: 128000, output: 16384 } }),
              options: { model: id, provider },
            } } } };
      return { h, model, part };
    }
  }
  const p = elsewhere(w.harness, w.model);
  if (!p) return { h, model: named(w.harness, w.model) };
  return h.id === "claude" ? asClaude(h, p, split(w.model).name) : asCodex(h, p, split(w.model).name);
}

/** Models that Claude Code picks by itself for one thing or another. */
const CLAUDE_MODELS = ["ANTHROPIC_MODEL", "ANTHROPIC_DEFAULT_OPUS_MODEL", "ANTHROPIC_DEFAULT_SONNET_MODEL", "ANTHROPIC_DEFAULT_HAIKU_MODEL", "ANTHROPIC_DEFAULT_FABLE_MODEL", "CLAUDE_CODE_SUBAGENT_MODEL"];

/** Claude Code, at a service that speaks Anthropic's protocol. */
function asClaude(h: Harness, p: Provider, name: string | undefined): { h: Harness; model?: string } {
  const { url, model: usual, key = "ANTHROPIC_AUTH_TOKEN", env } = p.claude!;
  const model = !name || (usual && plain(usual) === plain(name)) ? usual : name;
  // Claude Code assumes 200,000 tokens for one that it doesn't know. The name is sent as it is, so there is no "[1m]" to say it with.
  const size = p.told?.models.find((m) => m.id === model)?.context;
  // Its /model would offer Claude's names, and they all come out as this one.
  const settings = usual && { ...CLAUDE_SETTINGS, modelPicker: { replaceBuiltInOptions: true, options: [...new Set([model!, ...(p.own?.models ?? [usual])])].map((m) => ({ model: m, label: plain(m), description: p.name })) } };
  return {
    model,
    h: {
      ...h, accounts: {}, secrets: p.keys!, domains: p.hosts ?? [],
      answer: h.answer && { ...h.answer, hosts: p.hosts ?? [] },
      args: settings ? h.args.map((a) => (a === JSON.stringify(CLAUDE_SETTINGS) ? JSON.stringify(settings) : a)) : h.args,
      env: {
        ...h.env, ANTHROPIC_BASE_URL: url, API_TIMEOUT_MS: "3000000", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ...(size && { CLAUDE_CODE_MAX_CONTEXT_TOKENS: String(size) }), ...env,
        ...(model ? Object.fromEntries(CLAUDE_MODELS.map((n) => [n, model])) : {}),
      },
      via: { provider: p.id, key, without: ["ANTHROPIC_BASE_URL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN", ...CLAUDE_MODELS] },
    },
  };
}

/** Codex, at a service that speaks OpenAI's newer protocol. */
function asCodex(h: Harness, p: Provider, name: string | undefined): { h: Harness; model?: string } {
  const { url, model } = p.codex!;
  const id = `mindhead-${p.id}`;
  const own = ["-c", `model_provider=${JSON.stringify(id)}`, "-c", `model_providers.${id}={name=${JSON.stringify(p.name)},base_url=${JSON.stringify(url)},env_key=${JSON.stringify(p.keys![0])},wire_api="responses"}`];
  return {
    model: name ?? model,
    h: { ...h, accounts: {}, secrets: p.keys!, domains: p.hosts ?? [], answer: h.answer && { ...h.answer, args: [...h.answer.args, ...own], hosts: p.hosts ?? [] }, args: [...h.args, ...own], resume: [...h.resume, ...own], via: { provider: p.id, key: p.keys![0]!, without: [] } },
  };
}

/** Mindhead 0.7 had a harness for each of these: "claude-minimax". */
export function carriedOver<T extends { harness: string; model?: string }>(x: T): T {
  const [, id, service] = /^(claude|codex)-(.+)$/.exec(x.harness) ?? [];
  if (!id || harnesses().has(x.harness) || !services().has(service!)) return x;
  return { ...x, harness: id, model: named(id, x.model ? `${service}/${x.model}` : service) };
}
