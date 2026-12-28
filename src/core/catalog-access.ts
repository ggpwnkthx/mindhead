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
    return new Set<string>(body.data.map((m: any) => {
      if (typeof m?.id !== "string" || !m.id) throw new Error();
      return m.id;
    }));
  }),
};

// Share in-flight questions, including across harnesses. Keep neither secrets nor errors.
class Cache<T> {
  private entries = new Map<string, { until: number; value?: T; pending: Promise<T | undefined> }>();
  get(id: string) {
    const entry = this.entries.get(id);
    return entry && entry.until > Date.now() ? entry : undefined;
  }
  load(id: string, ask: () => Promise<T>) {
    const old = this.get(id);
    if (old) return old.pending;
    for (const key of this.entries.keys()) if (!this.get(key)) this.entries.delete(key);
    const pending = ask().then((value) => {
      const entry = this.entries.get(id);
      if (entry?.pending === pending) entry.value = value;
      return value;
    }, () => undefined);
    this.entries.set(id, { until: Date.now() + EVERY, pending });
    return pending;
  }
}

const fingerprint = (service: string, key: string) => service + createHash("sha256").update(key).digest("hex");

export const checkedServices = Object.keys(checks);

export class CatalogAccess {
  private models = new Cache<Set<string>>();
  private providers = new Cache<ModelEndpoint[]>();

  check(service: string, key: string) {
    const check = Object.hasOwn(checks, service) && checks[service];
    if (check) return this.models.load(fingerprint(service, key), () => check(key));
  }

  known(service: string, key: string) {
    return this.models.get(fingerprint(service, key))?.value;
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
