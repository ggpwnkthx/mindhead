/**
 * What a workspace's prompt cache is, as far as Mindhead can tell.
 *
 * The supervisor says when the agent's last request went out, and how long
 * the entry stays where its harness's own record of the conversation says so.
 * Where the record doesn't say, the documentation of the service that serves
 * the model does, if it has such a thing. Where neither does, there is no
 * countdown: a wrong one would only ever cost somebody money.
 */

import type { Provider, Workspace, WorkspaceConfig } from "../shared/types.ts";
import { COLD_MS, type CacheEntry } from "../shared/timers.ts";
import { harness } from "./harnesses.ts";
import { split } from "./models.ts";
import { services } from "./providers.ts";

/** The service that serves a workspace's model, as far as Mindhead knows. */
export function serviceOf(w: Pick<WorkspaceConfig, "harness" | "model">): Provider | undefined {
  return split(w.model).provider ?? services().get(harness(w.harness).native ?? "");
}

/** How long the service says it keeps an entry for a model, if it says and the model is one it says it for. */
export function documentedTtl(service: Provider | undefined, model: string | undefined): number | undefined {
  const { cache } = service ?? {};
  if (!cache || (cache.models && !new RegExp(cache.models, "i").test(model ?? ""))) return undefined;
  return cache.ttlMs;
}

/** What the agent's last request left at its service, with how long it stays. Nothing once it is cold and gone. */
export function cacheOf(w: Pick<WorkspaceConfig, "harness" | "model">, agent: Workspace["agent"], now = Date.now()): CacheEntry | undefined {
  const said = agent.cache;
  if (!said) return undefined;
  const service = serviceOf(w);
  // Claude Code asks Anthropic for the hour itself, and says so in its record. Where that part of the record is out of view, the documented default of five minutes would be wrong.
  const documented = w.harness === "claude" && service?.id === "anthropic" ? undefined : documentedTtl(service, said.model ?? split(w.model).name);
  const ttlMs = said.ttlMs || documented;
  if (!ttlMs || now - said.at >= ttlMs + COLD_MS) return undefined;
  return { at: said.at, ttlMs, tokens: said.tokens };
}
