/**
 * What each model is good for, in a line, for an orchestrator that has
 * several to choose from. A person sees the same lines, and can't change them.
 *
 * The words are Mindhead's own, after what the makers say of their models. The
 * facts age: prices change, models come and go. So at each start, with a
 * login or a key for any service, Mindhead reads a public catalog
 * (https://models.dev, which OpenCode uses as well) and brings the lines for
 * those services up to date. Nothing is sent along, least of all a key.
 *
 * What the catalog says of a model that isn't in the table below is quoted as
 * such: anybody can propose a change there.
 */

import { contextSize, dollars } from "../shared/model-format.ts";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import type { CatalogModel, Provider } from "../shared/types.ts";
import { loadConfig } from "./config.ts";
import type { Controller } from "./controller.ts";
import { paths } from "./paths.ts";
import { services } from "./providers.ts";

interface Known {
  id: string;
  /** Its successors, for which the same goes. */
  like: RegExp;
  /** How it stands to its maker's others. Not so for the ones before it. */
  who?: string;
  note: string;
  /** Most take images as well. */
  textOnly?: boolean;
  /** What is only so at its maker's. */
  here?: string;
  /** For a million tokens in, and out, in dollars. */
  price?: [number, number];
  context?: number;
}

const M = 1_000_000;

/** By service. The first is the strongest. December 2026. */
const KNOWN: Record<string, Known[]> = {
  anthropic: [
    { id: "claude-opus-5-6", like: /^claude-opus-[\d-]+$/, note: "For most coding, and for complex work in several steps.", price: [4, 20], context: M },
    { id: "claude-sonnet-5-6", like: /^claude-sonnet-[\d-]+$/, note: "For lighter, well-defined tasks.", price: [2, 10], context: M },
    { id: "claude-haiku-5-5", like: /^claude-haiku-[\d-]+$/, note: "For small, simple tasks. Fast.", price: [0.1, 0.5], context: M },
    { id: "claude-fable-5-2", like: /^claude-fable-[\d-]+$/, note: "For the hardest and longest tasks, where the others fall short.", price: [8, 40], context: M },
  ],
  openai: [
    { id: "gpt-6.3-astra", like: /^gpt-[\d.]+-astra$/, who: "OpenAI's most capable.", note: "For hard and complex tasks.", price: [8, 40], context: 272_000 },
    { id: "gpt-6.2-sol", like: /^gpt-[\d.]+-sol$/, note: "For coding and everyday work. Fast.", price: [2, 10], context: 500_000 },
    { id: "gpt-6.1-terra", like: /^gpt-[\d.]+-terra$/, note: "Efficient. Good with images, screenshots and natural text.", price: [1, 5], context: 500_000 },
    { id: "gpt-6-luna", like: /^gpt-[\d.]+-luna$/, note: "For easy tasks with a clear end. Fast.", price: [0.1, 0.5], context: 272_000 },
  ],
  google: [
    { id: "gemini-4-carbon", like: /^gemini-[\d.]+-carbon$/, who: "Google's most capable.", note: "For complex engineering and long tasks.", price: [2, 10], context: 1_048_576 },
    { id: "gemini-4-hydrogen", like: /^gemini-[\d.]+-hydrogen$/, note: "For everyday coding.", price: [1.5, 7.5], context: 1_048_576 },
    { id: "gemini-3.5-flash-lite", like: /^gemini-[\d.]+-flash-lite$/, note: "For small tasks. Fast.", price: [0.3, 2.5], context: 1_048_576 },
  ],
  minimax: [
    { id: "MiniMax-M4", like: /^MiniMax-M[\d.]+$/, who: "MiniMax's strongest.", note: "For coding and long tasks with many steps.", price: [0.8, 3.1], context: M },
    { id: "MiniMax-M3.1-Flash", like: /^MiniMax-M[\d.]+-Flash$/, note: "For everyday coding with a clear description.", price: [0.15, 0.6], context: M },
  ],
  zai: [
    { id: "glm-5.4", like: /^glm-[\d.]+$/, who: "Z.AI's strongest.", note: "For coding and long tasks.", price: [1.4, 4.4], context: M },
    { id: "glm-5.3-flash", like: /^glm-[\d.]+-flash$/, note: "For everyday coding with a clear description.", price: [0.15, 0.5], context: M },
  ],
  kimi: [
    { id: "k3.1-pro", like: /^k[\d.]+-pro$/, who: "Moonshot's strongest.", note: "For planning, reviews, hard tasks and open questions.", context: 1_048_576 },
    { id: "k3.2-flash", like: /^k[\d.]+-flash$/, note: "For well-described tasks, several at a time.", context: 1_048_576 },
  ],
  moonshot: [
    { id: "kimi-k3.1-pro", like: /^kimi-k[\d.]+-pro$/, who: "Moonshot's strongest.", note: "For planning, reviews, hard tasks and open questions.", price: [2, 10], context: 1_048_576 },
    { id: "kimi-k3", like: /^kimi-k[3-9][\d.]*$/, who: "The one before K3.1 Pro.", note: "For long tasks with many steps.", price: [3, 15], context: 1_048_576 },
    { id: "kimi-k2.7-code", like: /^kimi-k[\d.]+-code$/, note: "Made for coding in a repository.", price: [0.95, 4], context: 262_144 },
  ],
  deepseek: [
    { id: "deepseek-v4-pro", like: /^deepseek-v[\d.]+-pro$/, who: "The larger of DeepSeek's two.", note: "For harder tasks.", here: "Twice the price on weekdays from 1 to 4 and 6 to 10 UTC.", textOnly: true, price: [0.66, 1.98], context: 1_048_576 },
    { id: "deepseek-flash", like: /^deepseek-flash$/, note: "For everyday coding with a clear description.", here: "Twice the price on weekdays from 1 to 4 and 6 to 10 UTC.", price: [0.15, 0.6], context: 1_048_576 },
  ],
  qwen: [
    { id: "qwen3.8-max", like: /^qwen[\d.]+-max$/, who: "Alibaba's strongest.", note: "For coding and long tasks.", price: [2, 6], context: M },
    { id: "qwen3.7-plus", like: /^qwen[\d.]+-plus$/, note: "For everyday coding and long inputs.", price: [0.4, 1.6], context: M },
    { id: "qwen3.8-flash", like: /^qwen[\d.]+-flash$/, note: "For small tasks, documents and images. Fast.", price: [0.15, 0.47], context: M },
  ],
  // Only by its exact name, since a pass covers no successor. With the maker in front, another service's model isn't taken for this one either; see `elsewhere`.
  routerplus: [{ id: "deepseek/deepseek-v4.1-flash-1214", like: /^deepseek\/deepseek-v4\.1-flash-1214$/, note: "For everyday coding with a clear description.", here: "The one model that a RouterPlus Pass covers, and this is what comes off the pass. Paid from credits, the price varies.", price: [0.3, 1.2], context: 1_040_000 }],
  xai: [{ id: "grok-4.7", like: /^grok-[\d.]+$/, who: "xAI's strongest.", note: "For coding and long tasks.", price: [2, 6], context: 500_000 }],
  mistral: [{ id: "mistral-large-latest", like: /^mistral-large-latest$/, who: "Mistral's strongest.", note: "For coding and tasks with many steps.", price: [0.7, 2.1], context: 1_048_576 }],
};

/** What is kept of the catalog. */
interface Fact {
  cacheRead?: number;
  cacheWrite?: number;
  output?: number;
  reasoning?: boolean;
  description: string;
  price?: [number, number];
  context?: number;
  textOnly?: boolean;
  released: string;
  retired?: boolean;
}
interface Catalog {
  at: number;
  /** The names of all keys that any service in it goes by, also those that Mindhead doesn't know. */
  keys?: string[];
  services: Record<string, {
    /** Too many to list. All that aren't retired are in `models` all the same, for whoever looks through them. */
    many?: number;
    /** It speaks Anthropic's protocol, at the address that Claude Code is given. */
    anthropic?: boolean;
    models: Record<string, Fact>;
  }>;
}

export interface Model {
  id: string;
  note: string;
}

/** Of one service. An orchestrator reads all of them each time it plans. */
const MOST = 6;
/** One that has models of many makers. */
const MOST_OF_ALL = 10;
/** A service with more sells other people's models, all of them. */
const MANY = 60;
/** Not for writing code, whatever tools it can call. */
const OTHER = /realtime|audio|speech|voice|\blive\b|omni|robotics|embed|image|\bocr\b/i;
/** The same model, but faster, free for a while, or at a date. Whoever wants one can still name it. */
const VARIANT = /[-:](high-?speed|ultra-?speed|ultrafast|flashx|spot|turbo|latest|free|preview|beta|alpha|exp|\d{4}|\d{6,8}|\d{2}-\d{2}|\d+k)$/i;

export class About {
  private catalog?: Catalog;
  private merged = new Map<string, Model[]>();
  private job?: Promise<void>;
  /** Why the last try to read the catalog came to nothing. */
  problem?: string;

  constructor(private readonly app: Controller) {}

  /** When the catalog was read. Without one, the lines are as they came with Mindhead. */
  get at(): number | undefined {
    return this.catalog?.at;
  }

  start(): void {
    try {
      const kept = JSON.parse(readFileSync(paths.catalogFile(), "utf8")) as Catalog;
      // An older version's has no models for the services with many. The rest of it will do until it is read anew.
      if (typeof kept.at === "number" && kept.services) {
        // An earlier version could keep something other than a string here, which can't be sorted.
        for (const s of Object.values(kept.services)) for (const fact of Object.values(s.models)) fact.released = day(fact.released);
        this.catalog = kept;
      }
    } catch { /* there is none yet */ }
    void this.refresh();
  }

  /** Reads the catalog, if there is anything to read it for. Whatever happens, there are lines. */
  refresh(): Promise<void> {
    return (this.job ??= this.read().then(() => { this.problem = undefined; }, (err) => { this.problem = err instanceof Error ? err.message : String(err); }).finally(() => { this.job = undefined; this.app.changed(); }));
  }

  /** A first login, or a first key: only now is there a reason to. */
  loginsChanged(): void {
    if (!this.catalog || this.lacking) void this.refresh();
  }

  /** An older version kept nothing of the services with many but how many it was. */
  private get lacking(): boolean {
    return Object.values(this.catalog?.services ?? {}).some((s) => s.many && !Object.keys(s.models).length);
  }

  private async read(): Promise<void> {
    const { modelCatalog } = loadConfig();
    if (!modelCatalog || !this.app.logins.services().size) return;
    const res = await fetch(modelCatalog, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`${new URL(modelCatalog).host} answered ${res.status}`);
    this.catalog = digest(await res.json(), Date.now());
    this.merged.clear();
    const file = paths.catalogFile();
    writeFileSync(`${file}.new`, JSON.stringify(this.catalog));
    renameSync(`${file}.new`, file);
  }

  /** The models of a service that are worth a thought, by the names the service has for them. */
  of(service: Provider): Model[] {
    const before = this.merged.get(service.id);
    if (before) return before;
    const made = merge(KNOWN[service.id] ?? [], this.catalog?.services[service.id]);
    this.merged.set(service.id, made);
    return made;
  }

  note(service: Provider, id: string): string | undefined {
    return this.of(service).find((m) => m.id === id)?.note;
  }

  /** For a million tokens in, and out, in dollars, as far as anybody told. */
  price(service: Provider, id: string): [number, number] | undefined {
    const told = this.catalog?.services[service.id]?.models[id]?.price;
    // Nothing at all is what a service says whose plan has them.
    return told && (told[0] || told[1]) ? told : (KNOWN[service.id]?.find((k) => k.id === id) ?? KNOWN[service.id]?.find((k) => k.like.test(id)))?.price;
  }

  /** The newest of a kind, for harnesses that have a name for the kind. */
  kind(service: Provider, name: string): Model | undefined {
    return this.of(service).find((m) => m.id.includes(`-${name}-`));
  }

  /** How many a service has, if that is too many to list. */
  many(service: Provider): number | undefined {
    return this.catalog?.services[service.id]?.many;
  }

  /** All the models of a service that has too many to list, the newest first, by the service's own ids. */
  all(service: Provider): CatalogModel[] {
    const now = this.catalog?.services[service.id];
    if (!now?.many) return [];
    return Object.entries(now.models).filter(([, f]) => !f.retired)
      .sort(([a, x], [b, y]) => y.released.localeCompare(x.released) || a.localeCompare(b))
      .map(([id, f]) => ({ id, ...madeBy(id), description: f.description || undefined, price: f.price, context: f.context, textOnly: f.textOnly, released: f.released || undefined }));
  }

  /** What the catalog says of one of those, in a line. */
  told(service: Provider, id: string): string | undefined {
    const now = this.catalog?.services[service.id];
    const fact = now?.many ? now.models[id] : undefined;
    return fact && (line(says(fact), fact) || undefined);
  }

  /** Whether a program that goes by the catalog takes this for a service's key. */
  isKey(name: string): boolean {
    return this.catalog?.keys?.includes(name) ?? false;
  }

  openRouterModel(id: string): Partial<Fact> | undefined {
    return this.catalog?.services.openrouter?.models[id];
  }

  /** How much one of those takes in, in tokens. */
  context(service: Provider, id: string): number | undefined {
    const now = this.catalog?.services[service.id];
    return now?.many ? now.models[id]?.context : undefined;
  }

  /** Whether all of a service's models can be had where Claude Code is sent. */
  forClaude(service: Provider): boolean {
    return this.catalog?.services[service.id]?.anthropic ?? false;
  }
}

/** "anthropic/claude-opus-5.6" says who made it. "accounts/fireworks/models/kimi-k3" only says whose service it is. */
function madeBy(id: string): { maker: string; name: string } {
  const parts = id.split("/");
  if (parts.length < 2) return { maker: "", name: id };
  return parts[0] === "accounts" ? { maker: "", name: parts.at(-1)! } : { maker: parts[0]!, name: parts.slice(1).join("/") };
}

/** What Mindhead knows of a model that another service has as well, under its own spelling: "accounts/fireworks/models/kimi-k3p1-pro", "claude-opus-5.6". */
function elsewhere(id: string): Known | undefined {
  const name = id.split("/").at(-1)!.toLowerCase();
  const spelled = [".", "-"].map((sign) => name.replace(/(\d)[p._-](?=\d)/g, `$1${sign}`));
  return Object.values(KNOWN).flat().find((k) => { const like = new RegExp(k.like.source, "i"); return spelled.some((n) => like.test(n)); });
}

/** Before the first catalog refresh, use the same family information as the model picker. */
export function knownOpenRouterModel(id: string): Partial<Fact> | undefined {
  return elsewhere(id);
}

/** Mindhead's own words with today's facts, then what else is new there. */
export function merge(known: Known[], now: Catalog["services"][string] | undefined): Model[] {
  const models = Object.entries(now?.models ?? {}).filter(([, f]) => !f.retired).sort(([, a], [, b]) => b.released.localeCompare(a.released));
  const mine = known.flatMap((k) => {
    const listed = now?.models[k.id];
    // The catalog may be behind, too. A successor is one that came after a model it knows.
    const next = listed && models.find(([id, f]) => k.like.test(id) && (listed.retired || f.released > listed.released));
    const [id, fact] = next ?? [k.id, listed];
    if (fact?.retired) return [];
    return [{ id, note: line([k.who, k.note, k.here], fact ? { ...fact, price: fact.price ?? k.price, context: fact.context ?? k.context } : k) }];
  });
  // What was there when the table was written, and isn't in it, was left out on purpose.
  const written = known.flatMap((k) => now?.models[k.id]?.released ?? []).sort().at(-1) ?? "";
  const more = now?.many ? [] : models.filter(([id, f]) => f.released > written && !VARIANT.test(id) && !mine.some((m) => m.id === id) && !known.some((k) => k.like.test(id)));
  const quoted = ([id, f]: [string, Fact], words: Words = says(f)) => ({ id, note: line(words, f) });
  if (known.length) return [...mine, ...more.slice(0, Math.max(0, MOST - mine.length)).map((m) => quoted(m))];
  // Somebody else's models: the newest of each kind that Mindhead knows, then whatever else is new.
  const kinds = new Map<Known, [string, Fact]>();
  for (const m of more) { const k = elsewhere(m[0]); if (k && !kinds.has(k)) kinds.set(k, m); }
  const rest = more.filter(([id]) => !elsewhere(id)).slice(0, Math.max(0, MOST - kinds.size));
  return [...[...kinds].slice(0, MOST_OF_ALL).map(([k, m]) => quoted(m, [older(m[0], k.id) ? undefined : k.who, k.note])), ...rest.map((m) => quoted(m))];
}

type Words = (string | undefined)[];

const says = (f: Fact): Words => [f.description && `The catalog says: "${f.description}"`];

/** "$1.40 in, $4.40 out per million tokens, 1M context", as far as it is known. */
export function facts({ price, context }: Pick<Fact, "price" | "context">): string {
  const cost = price && (price[0] || price[1]) ? `${dollars(price[0])} in, ${dollars(price[1])} out per million tokens` : "";
  const size = context ? contextSize(context) : "";
  return [cost, size].filter(Boolean).join(", ");
}

function line(words: Words, fact: Pick<Fact, "price" | "context" | "textOnly">): string {
  const known = facts(fact);
  return [...words, fact.textOnly && "Takes no images.", known && `${known}.`].filter(Boolean).join(" ");
}

/** By the first number in which they differ. */
function older(id: string, than: string): boolean {
  const numbers = (x: string) => (x.split("/").at(-1)!.replace(/(\d)p(?=\d)/g, "$1.").match(/\d+/g) ?? []).map(Number);
  const [a, b] = [numbers(id), numbers(than)];
  const n = b.findIndex((x, i) => (a[i] ?? 0) !== x);
  return n >= 0 && (a[n] ?? 0) < b[n]!;
}

/** A date as the catalog writes one. Only a string will do: what is kept gets sorted as text. */
const day = (x: unknown): string => (typeof x === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(x) ? x : "");

/** Of a few megabytes, the part that matters here. It comes from outside, so nothing in it is taken for granted. */
export function digest(raw: unknown, at: number): Catalog {
  const all = raw as Record<string, { npm?: unknown; api?: unknown; env?: unknown; models?: Record<string, any> }> | null;
  if (!all || typeof all !== "object" || !Object.values(all).some((p) => p?.models)) throw new Error("the catalog isn't one");
  const number = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x < 1e9 ? x : undefined);
  const services_ = [...services().values()].filter((p) => p.keys && !p.own).flatMap((p) => {
    const there = all[p.called?.opencode ?? p.id];
    if (!there?.models || typeof there.models !== "object") return [];
    const usable = Object.entries(there.models).filter(([id, m]) => m && typeof m === "object" && m.tool_call === true && /^[\w./:@+-]{1,120}$/.test(id) && !OTHER.test(id) && (!Array.isArray(m.modalities?.output) || m.modalities.output.includes("text")));
    const many = usable.length > MANY && !KNOWN[p.id] ? usable.length : undefined;
    // Nobody is to pick a retired one. With few models it is kept, since it says that a known one is gone.
    const kept = many ? usable.filter(([, m]) => m.status !== "deprecated") : usable;
    const models = Object.fromEntries(kept.map(([id, m]): [string, Fact] => {
      const [i, o] = [number(m.cost?.input), number(m.cost?.output)];
      return [id, {
        // One line of plain text, whatever it is.
        description: typeof m.description === "string" ? m.description.replace(/[^\x20-\x7e]+/g, " ").replace(/["\\]/g, "'").trim().slice(0, 160) : "",
        cacheRead: number(m.cost?.cache_read), cacheWrite: number(m.cost?.cache_write),
        output: number(m.limit?.output), reasoning: typeof m.reasoning === "boolean" ? m.reasoning : undefined,
        price: i !== undefined && o !== undefined ? [i, o] : undefined, context: number(m.limit?.context), textOnly: (Array.isArray(m.modalities?.input) && !m.modalities.input.includes("image")) || undefined,
        released: day(m.release_date), retired: m.status === "deprecated" || undefined,
      }];
    }));
    const anthropic = there.npm === "@ai-sdk/anthropic" && !!p.claude && typeof there.api === "string" && there.api.replace(/\/v1\/?$/, "") === p.claude.url.replace(/\/$/, "");
    return [[p.id, { many, anthropic: anthropic || undefined, models }] as const];
  });
  const keys = [...new Set(Object.values(all).flatMap((p) => (Array.isArray(p?.env) ? p.env : [])).filter((name): name is string => typeof name === "string" && /^\w{1,100}$/.test(name)))];
  return { at, keys, services: Object.fromEntries(services_) };
}
