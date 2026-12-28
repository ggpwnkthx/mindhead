import { createHash } from "node:crypto";
import { providerTag } from "../shared/routing.ts";
import type { ModelEndpoint } from "../shared/types.ts";
import { plain } from "./untrusted.ts";
import { EVERY, keyed, read } from "./usage.ts";

const router = "https://openrouter.ai/api/v1/models";
const checks: Record<string, (key: string) => Promise<Set<string>>> = {
  // Omitting both offset and limit asks for the whole list.
  openrouter: (key) => keyed({ key }, router + "/user", (body) => {
    if (!Array.isArray(body?.data)) throw new Error();
    return new Set<string>(body.data.flatMap((m: any) => {
      if (typeof m?.id !== "string" || !m.id) throw new Error();
      // The dated name that a model has as well.
      return typeof m.canonical_slug === "string" && m.canonical_slug ? [m.id, m.canonical_slug] : [m.id];
    }));
  }),
};

/** A failure only holds for as long as one request may ask the same for several harnesses. Opening the list again asks again. */
const FAILED = 3000;
/** What nobody asked for again is forgotten, like the list of a key that was replaced. */
const FORGET = 60 * 60_000;

// Share in-flight questions, including across harnesses. Keep neither secrets nor errors.
class Cache<T> {
  private entries = new Map<string, { until: number; value?: T; pending: Promise<T | undefined> }>();
  constructor(private readonly answered?: () => void) {}
  /** The last answer. An old one holds until the next one is there, so that what is shown doesn't change back and forth. */
  known(id: string) {
    return this.entries.get(id)?.value;
  }
  load(id: string, ask: () => Promise<T>) {
    const now = Date.now(), old = this.entries.get(id);
    if (old && old.until > now) return old.pending;
    for (const [key, entry] of this.entries) if (key !== id && entry.until + FORGET < now) this.entries.delete(key);
    const settle = (value: T | undefined, ms: number) => {
      const entry = this.entries.get(id);
      if (entry?.pending === pending) {
        Object.assign(entry, { value, until: Date.now() + ms });
        this.answered?.();
      }
      return value;
    };
    const pending: Promise<T | undefined> = ask().then((value) => settle(value, EVERY), () => settle(undefined, FAILED));
    this.entries.set(id, { until: now + EVERY, value: old?.value, pending });
    return pending;
  }
}

const fingerprint = (service: string, key: string) => service + createHash("sha256").update(key).digest("hex");

export const checkedServices = Object.keys(checks);

/**
 * What a key's service says that the key may use. That is for what is shown,
 * and never a reason to refuse a model: the service does that itself with each
 * request, and its list doesn't have every name that it takes.
 */
export class CatalogAccess {
  private models: Cache<Set<string>>;
  private providers = new Cache<ModelEndpoint[]>();

  /** `answered` is called when there is news on what a key may use. */
  constructor(answered?: () => void) {
    this.models = new Cache(answered);
  }

  check(service: string, key: string) {
    const check = Object.hasOwn(checks, service) && checks[service];
    if (check) return this.models.load(fingerprint(service, key), () => check(key));
  }

  known(service: string, key: string) {
    return this.models.known(fingerprint(service, key));
  }

  endpoints(id: string) {
    if (!/^[\w-]+\/[\w-][\w.:-]*$/.test(id)) return;
    // The endpoint directory is public. It makes no promise about key preferences.
    return this.providers.load(id, () => read(`${router}/${id}/endpoints`, {}, parseEndpoints));
  }
}

export function parseEndpoints(body: any): ModelEndpoint[] {
  const entries = body?.data?.endpoints;
  if (!Array.isArray(entries)) throw new Error();
  const number = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : undefined;
  const price = (x: unknown) => number(typeof x === "string" && x.trim() ? Number(x) * 1e6 : undefined);
  return entries.slice(0, 200).flatMap((e: any): ModelEndpoint[] => {
    const name = plain(e?.provider_name, 100).replace(/\s+/g, " ").trim();
    if (!name) return [];
    const input = price(e.pricing?.prompt), output = price(e.pricing?.completion);
    return [{
      name, tag: typeof e.tag === "string" && e.tag.length <= 100 && providerTag.test(e.tag) ? e.tag : undefined,
      price: input !== undefined && output !== undefined ? [input, output] : undefined,
      speed: number(e.throughput_last_30m?.p50), context: number(e.context_length), quantization: plain(e.quantization, 32).replace(/\s+/g, " ").trim() || undefined,
    }];
  });
}
