/**
 * Logins, kept in one place.
 *
 * You sign in once per provider. The result is stored here, on the machine
 * Mindhead runs on, and goes out to every agent whose harness can work with
 * it, on every host, in the form that harness expects. It only ever goes
 * that way: what a workspace does to its copy stays there, so an agent
 * can't put another account in the place of yours.
 *
 * Some services give out a new login whenever it is renewed, and the old
 * one is dead from then on. If every workspace had the whole login, the
 * first to renew it would sign out the others. So the part that renews
 * stays here, and Mindhead has the program that signed in renew it, in a
 * room, before it runs out.
 *
 * A room is a throwaway container: locked down like a workspace, nothing
 * on disk, gone when the login is here.
 *
 * Logins for git hosts are used right here: to fetch, push, open merge
 * requests and read issues. Agents only get one when a person says so.
 */

import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { catalogId, route } from "../shared/routing.ts";
import { CatalogAccess, checkedServices } from "./catalog-access.ts";
import type { CatalogModel, Delivery, Harness, LoginInfo, LoginSpec, ModelChoices, Protocol, Provider, RoomInfo, ServiceCatalog, WorkspaceConfig } from "../shared/types.ts";
import { auditContainer } from "../engine/audit.ts";
import { type Engine, LABEL } from "../engine/engine.ts";
import type { Controller } from "./controller.ts";
import { ApiError, ask, check, describe, filesFor, type GitLogin, isAt, look } from "./forges.ts";
import { accountsOf, harness as harnessOf, harnesses } from "./harnesses.ts";
import { LOCAL } from "./hosts.ts";
import { Link } from "./link.ts";
import { allMakers, calledIn, elsewhere, fitted, modelsOf, named, offers, oneAtATime, reaches, split } from "./models.ts";
import { newId, shortHash } from "./names.ts";
import { paths } from "./paths.ts";
import { deleteOwn, described, forGitOnly, providerOfKey, providers, putOwn, services } from "./providers.ts";

/** What decides which login an agent gets. */
type Agent = Pick<WorkspaceConfig, "harness" | "projectId" | "hostId" | "model">;

/** One stored login. A provider's has the provider's id, another git host's its address. Files are base64, by path below the home folder. */
export interface StoredLogin {
  id: string;
  name: string;
  provider?: string;
  files?: Record<string, string>;
  token?: string;
  git?: GitLogin;
  account?: string;
  at: number;
  renewedAt?: number;
  expiresAt?: number;
  use: "login" | "key";
  /** Harnesses that could use it, but shouldn't. */
  without?: string[];
  /** Kept for git alone: no harness gets it for models. Only for a provider that has a git host and models on its account. */
  gitOnly?: true;
  /** Whether the account's plan has models, as far as the provider said. */
  models?: boolean;
  projects?: "all" | string[];
  problem?: string;
  /** Something to know about it, but nothing to do. */
  note?: string;
}

/** What goes into a workspace. `rev` tells whether it has that already. `parts` are its places in files that hold more than this. */
export interface GivenLogin {
  id: string;
  rev: string;
  files: Record<string, string>;
  settings?: Record<string, unknown>;
  parts?: { file: string; at: string; value: unknown; /** Only where nobody else put anything. */ yields?: boolean }[];
}

const MAX_FILE = 256 * 1024;
const ROOM_MINUTES = 20;
const DAY = 86_400_000;

export function checkHomePath(path: unknown): string {
  if (typeof path !== "string" || path.length > 200 || !/^[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/.test(path) || path.split("/").some((p) => p === ".." || p === ".") || /^\.mindhead(\/|$)/.test(path)) throw new Error(`"${path}" isn't a file in the home folder`);
  return path;
}

// ── Reading logins ───────────────────────────────────────────────────────

const decode = (base64: string) => Buffer.from(base64, "base64").toString("utf8");
const encode = (text: string) => Buffer.from(text, "utf8").toString("base64");

function parsed(base64: string | undefined): any {
  try { return JSON.parse(decode(base64 ?? "")); } catch { return undefined; }
}

const at = (value: any, path: string): any => path.split(".").reduce((v, key) => v?.[key], value);

function withValue(value: any, path: string, next: unknown): any {
  const [key, ...rest] = path.split(".");
  return { ...value, [key!]: rest.length ? withValue(value?.[key!] ?? {}, rest.join("."), next) : next };
}

export function claims(jwt: unknown): any {
  if (typeof jwt !== "string" || jwt.split(".").length !== 3) return undefined;
  try { return JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString("utf8")); } catch { return undefined; }
}

/** The same token, but its reader takes it for one that has run out, and renews it. The service never sees it. */
export function runOut(jwt: string): string {
  const [head, , signature] = jwt.split(".");
  return [head, Buffer.from(JSON.stringify({ ...claims(jwt), exp: 1 })).toString("base64url"), signature].join(".");
}

/** The login as workspaces get it: without what would let them renew it. */
export function forWorkspaces(files: Record<string, string>, spec: LoginSpec | undefined): Record<string, string> {
  const renew = spec?.renew;
  const json = renew && parsed(files[spec.files[0]!]);
  if (!json || at(json, renew.secret) === undefined) return files;
  return { ...files, [spec.files[0]!]: encode(JSON.stringify(withValue(json, renew.secret, ""), null, 2)) };
}

/** The same login in another harness's words. */
export function converted(value: unknown, login: Pick<StoredLogin, "files" | "token">, spec: LoginSpec): unknown {
  const json = parsed(login.files?.[spec.files[0]!]);
  const words: Record<string, unknown> = { $token: login.token };
  Object.assign(words, Object.fromEntries(Object.entries(spec.parts ?? {}).map(([name, path]) => [`$${name}`, at(json, path)])));
  const ends = claims(words.$access)?.exp;
  if (typeof ends === "number") Object.assign(words, { $expires: ends, $expires_ms: ends * 1000 });
  const fill = (v: any): any => (typeof v === "string" && v.startsWith("$") ? words[v] : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]).filter(([, x]) => x !== undefined)) : v);
  return fill(value);
}

function accountOf(files: Record<string, string>, spec: LoginSpec | undefined): string | undefined {
  if (!spec?.account) return undefined;
  const [file, path] = spec.account.split("#") as [string, string];
  const value = at(parsed(files[file]), path);
  const name = claims(value)?.email ?? value;
  return typeof name === "string" && name.length < 200 && !/[\x00-\x1f]/.test(name) ? name : undefined;
}

/** When a login that has to be renewed runs out, and when that should be done. Undefined for one that lasts. */
export function lifetime(files: Record<string, string> | undefined, spec: LoginSpec | undefined): { ends: number; renewAt: number } | undefined {
  const renew = spec?.renew;
  const json = renew && files && parsed(files[spec.files[0]!]);
  // With an API key in the same file there is nothing to renew.
  if (!json || !at(json, renew.secret)) return undefined;
  const token = claims(at(json, renew.token));
  if (typeof token?.exp !== "number") return undefined;
  const ends = token.exp * 1000;
  const life = typeof token.iat === "number" ? ends - token.iat * 1000 : 10 * DAY;
  return { ends, renewAt: ends - Math.min(3 * DAY, life / 2) };
}

// ── The store ────────────────────────────────────────────────────────────

/** 0.4 kept a login per harness. Those of the providers' own programs are the provider's now; the rest were other forms of the same accounts. */
function perProvider(logins: Record<string, any>): Record<string, StoredLogin> {
  const now: Record<string, string> = { claude: "anthropic", codex: "openai", gemini: "google" };
  return Object.fromEntries(Object.values(logins).flatMap(({ harness, ...l }) => {
    if (!harness) return [[l.id, l]];
    const provider = now[harness] ?? (harnesses().get(harness)?.login ? harness : undefined);
    return provider ? [[provider, { ...l, id: provider, name: providers().get(provider)?.name ?? l.name, provider }]] : [];
  }));
}

/** A file only you can read, like the keys. */
export class LoginStore {
  /** Workspaces note who gave them a login, so that another Mindhead that knows them doesn't take it back. */
  readonly by: string;
  private readonly logins: Record<string, StoredLogin>;

  constructor(private readonly file = paths.loginsFile()) {
    const { by, logins = {} } = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    this.by = by ?? newId();
    this.logins = perProvider(logins);
    // Skills need the same sender after a restart, even before the first login.
    if (!by) this.save();
  }

  all(): StoredLogin[] { return Object.values(this.logins); }
  get(id: string): StoredLogin | undefined { return this.logins[id]; }

  put(login: StoredLogin): StoredLogin {
    this.logins[login.id] = login;
    this.save();
    return login;
  }

  delete(id: string): void {
    delete this.logins[id];
    this.save();
  }

  private save(): void {
    const temp = `${this.file}.new`;
    writeFileSync(temp, JSON.stringify({ by: this.by, logins: this.logins }, null, 2), { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, this.file);
  }
}

// ── Logins ───────────────────────────────────────────────────────────────

interface Room extends RoomInfo {
  renewing: boolean;
  engine: Engine;
  link?: Link;
  projectId?: string;
  /** The server to sign in to, for a git host that isn't the provider's usual one. */
  server?: string;
  opened: number;
  closed?: boolean;
}

interface Account { provider: Provider; spec: LoginSpec; login: StoredLogin; how: Delivery }

const made = (id: string, l: Omit<GivenLogin, "id" | "rev">): GivenLogin => ({ id, rev: shortHash(JSON.stringify([l.files, l.parts])), ...l });

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

export class Logins {
  private readonly access = new CatalogAccess(() => this.app.changed());
  readonly store = new LoginStore();
  private readonly rooms = new Map<string, Room>();
  private readonly renewing = new Map<string, Promise<boolean>>();
  private timer?: Timer;

  constructor(private readonly app: Controller) {}

  start(): void {
    this.timer = setInterval(() => this.renewDue(), 60_000);
    // Plans change, and it may not have been asked yet.
    for (const l of this.store.all()) if (l.git && l.provider && !l.models && !gitOnly(l)) void this.askModels(l.id).catch(() => {});
  }

  stop(): void {
    clearInterval(this.timer);
    for (const room of [...this.rooms.values()]) room.link?.close();
  }

  // ── What there is ──────────────────────────────────────────────────────

  all(): LoginInfo[] {
    const everywhere = new Set(this.app.secrets.list().filter((s) => s.scope === "all").map((s) => s.name));
    const all = [...harnesses().values()];
    const mine = [...providers().values()].map((p): LoginInfo => {
      const stored = this.store.get(p.id);
      const spec = p.account;
      const life = lifetime(stored?.files, spec);
      const key = p.keys?.find((k) => everywhere.has(k));
      const use = stored?.use ?? "key";
      const only = gitOnly(stored);
      const users = all.flatMap((h) => {
        const account = !!spec && p.id in accountsOf(h);
        const there = reaches(h.id, p);
        const takesKey = there || h.secrets.some((s) => p.keys?.includes(s));
        if (!account && !takesKey) return [];
        const off = stored?.without?.includes(h.id) || undefined;
        const works = !!stored && account && !off && !only && use === "login" && !unfit(stored, h.id) && !(p.git && key && takesKey);
        return [{ id: h.id, name: h.name, account, key: takesKey, gets: works ? "login" as const : key && takesKey ? "key" as const : undefined, off, model: (there && !(h.id === "claude" && p.claude?.any)) || (!!h.modelFlag && !p.own && !!p.told && !!described(p, h.id)) ? named(h.id, p.id) : undefined }];
      });
      return {
        id: p.id, name: p.name, group: p.git ? "git" : "models", accountName: spec?.label,
        ways: (spec?.ways ?? []).map(({ label, callback, paste, note }) => ({ label, callback, paste, note })),
        token: !!spec?.token, only: spec?.only, caution: spec?.caution,
        signedIn: !!stored, account: stored?.account, at: stored?.at,
        expiresAt: stored?.expiresAt ?? (stored?.token && spec?.token?.days ? stored.at + spec.token.days * DAY : life?.ends),
        renews: !!life, renewedAt: stored?.renewedAt, problem: stored?.problem, note: stored?.note,
        keyName: p.keys?.[0], keyNote: p.keyNote, keyPage: p.keyPage, key, use, harnesses: users, models: stored?.models, gitOnly: only || undefined, harnessOnly: !services().has(p.id) || undefined,
        projects: p.git ? (stored?.projects ?? []) : undefined,
        files: stored?.files && Object.keys(stored.files), own: stored ? [] : this.ownOf(p.id),
        git: p.git ? { kind: "github", host: new URL(p.git).host, url: p.git } : undefined, mine: p.own,
      };
    });
    const others = this.store.all().filter((l) => !l.provider).map((l): LoginInfo => ({
      id: l.id, name: l.name, group: l.git ? "git" : "other", ways: [], token: false, signedIn: true, account: l.account, at: l.at, expiresAt: l.expiresAt, problem: l.problem, note: l.note,
      use: "login", harnesses: [], projects: l.projects, files: l.files && Object.keys(l.files), own: [],
      git: l.git && { kind: l.git.kind, host: new URL(l.git.url).host, url: l.git.url },
    }));
    return [...mine, ...others];
  }

  /** Workspaces where somebody signed in to this provider by hand. */
  private ownOf(provider: string): string[] {
    return this.app.store.workspaces.all().filter((w) => {
      const how = accountsOf(harnessOf(w.harness))[provider];
      return how && "files" in how && this.app.workspaces.get(w.id).agent.ownLogin;
    }).map((w) => w.id);
  }

  roomInfo(): RoomInfo[] {
    return [...this.rooms.values()].filter((r) => !r.renewing).map(({ id, provider, name, way, hostId, state, detail, terminal, url, code }) => ({ id, provider, name, way, hostId, state, detail, terminal, url, code }));
  }

  /** The accounts an agent works with. A key for just its project goes first, and so does one that is there to spare a git login. */
  private accounts(w: Agent): Account[] {
    if (this.app.hosts.config(w.hostId).logins === false) return [];
    const { h } = fitted(w);
    const keys = this.app.secrets.list();
    return Object.entries(accountsOf(h)).flatMap(([id, how]) => {
      const provider = providers().get(id);
      const login = this.store.get(id);
      if (!provider?.account || login?.use !== "login" || gitOnly(login) || login.without?.includes(h.id) || unfit(login, h.id)) return [];
      if (h.secrets.some((s) => provider.keys?.includes(s)) && keys.some((k) => provider.keys!.includes(k.name) && (k.scope === w.projectId || (provider.git && k.scope === "all")))) return [];
      return [{ provider, spec: provider.account, login, how }];
    });
  }

  /** The harness's environment: tokens, and the keys it reads. An account goes before the key for everybody. */
  env(w: Agent, h: Harness): Record<string, string> {
    const accounts = this.accounts(w);
    const env = this.app.secrets.forWorkspace(w.projectId, []);
    for (const name of h.secrets) {
      if (env[name] !== undefined) continue;
      const provider = providerOfKey(name);
      if (accounts.some((a) => a.provider === provider || ("env" in a.how && a.how.env === name))) continue;
      // Not every harness has the same name for it.
      const value = [name, ...(provider?.keys ?? [])].map((n) => this.app.secrets.forWorkspace(w.projectId, [n])[n]).find(Boolean);
      if (value) env[name] = value;
    }
    for (const { login, how } of accounts) if ("env" in how && login.token) env[how.env] = login.token;
    if (h.via) {
      // Even one that was meant for its usual provider, in this project.
      for (const name of h.via.without) delete env[name];
      const key = this.keyOf(w.projectId, providers().get(h.via.provider)!);
      if (key) env[h.via.key] = key;
      // For a model it doesn't know, Claude Code assumes a size, and this corrects it. For one it takes for
      // Claude's own it has no effect unless all compaction is off, which isn't worth it:
      // https://code.claude.com/docs/en/model-config#correct-the-window-for-a-gateway-or-custom-model-id
      const { provider, name } = split(w.model && catalogId(w.model));
      const size = h.id === "claude" && provider && name ? this.app.about.context(provider, name) : undefined;
      if (size) env.CLAUDE_CODE_MAX_CONTEXT_TOKENS ??= String(size);
    }
    return env;
  }

  private keyOf(projectId: string, p: Provider): string | undefined {
    return p.keys?.map((n) => this.app.secrets.forWorkspace(projectId, [n])[n]).find(Boolean);
  }

  /** Providers that a workspace has a key for, which its harness reads. */
  private keyed(w: Pick<WorkspaceConfig, "projectId" | "harness" | "model">): Provider[] {
    const { secrets } = fitted(w).h;
    return [...providers().values()].filter((p) => p.keys?.some((k) => secrets.includes(k)) && this.keyOf(w.projectId, p));
  }

  // ── Models ─────────────────────────────────────────────────────────────

  /** What an agent of this harness can be told to use, with what a project has. */
  models(w: Omit<Agent, "model">): ModelChoices {
    const h = harnessOf(w.harness);
    const list: ModelChoices["list"] = [], many: string[] = [], browse: NonNullable<ModelChoices["browse"]> = [];
    // A gateway that a project has set up with keys of its own is as good as a login.
    const gateway = Object.keys(this.app.secrets.forWorkspace(w.projectId, [])).some((k) => (h.id === "claude" ? /^(ANTHROPIC_.*(URL|TOKEN|KEY)$|CLAUDE_CODE_USE_)/ : /^(OPENAI|AZURE|CODEX)_.*(URL|TOKEN|KEY)$/).test(k));
    const own = this.can({ ...w, model: undefined }) || gateway;
    const { about } = this.app;
    const maker = services().get(h.native ?? "");
    // The one or two services that a harness takes an account for, not a key.
    const accounts = new Set(this.accounts({ ...w, model: undefined }).map((a) => a.provider.id));
    if (maker && (accounts.has(maker.id) || this.keyOf(w.projectId, maker) || (oneAtATime(h.id) && own))) {
      for (const id of h.models ?? []) list.push({ id, name: id[0]!.toUpperCase() + id.slice(1), of: h.name, note: about.kind(maker, id)?.note });
      // The service may have more than this harness is for.
      const fits = { gemini: /^gemini-(?!.*(robotics|live|tts|image))/, qwen: /^qwen/, codex: /^gpt-(?!.*(daybreak|oss))/ }[h.id];
      if (!h.models) for (const m of about.of(maker)) if (!fits || fits.test(m.id)) list.push({ id: m.id, name: m.id, of: h.name, note: m.note });
    }
    for (const p of services().values()) {
      const key = this.keyOf(w.projectId, p);
      if (reaches(h.id, p)) {
        if (!key) continue;
        const models = modelsOf(h.id, p);
        for (const m of [...new Set([...models, ...(h.id === "claude" && about.forClaude(p) ? about.of(p).map((x) => x.id) : [])])]) list.push({ id: `${p.id}/${m}`, name: m, of: p.name, note: about.note(p, m) });
        const { sold, open } = this.sold(h.id, p, key);
        if (sold.length) {
          many.push(allMakers(p) ? `${howMany(p, open.length, sold.length)} of many makers, named ${p.id}/<maker>/<model>` : `${p.name} has ${sold.length} of Anthropic's models for ${h.name}, named ${p.id}/anthropic/<model>`);
          browse.push({ service: p.id, name: p.name, count: open.length });
        }
        // It knows Claude's names, so it is up to Claude Code.
        if (!models.length && !p.claude?.any) list.push({ id: p.id, name: `Claude's models at ${p.name}`, of: p.name });
      } else if (h.id === "opencode" || h.id === "pi") {
        if (!key && !accounts.has(p.id)) continue;
        if (p.own) for (const m of p.own.models) list.push({ id: `${p.id}/${m}`, name: m, of: p.name });
        else if (p.readers?.[h.id] || accounts.has(p.id)) {
          const there = calledIn(h.id, p);
          // Pi has a name of its own for a sign-in with ChatGPT.
          for (const m of about.of(p)) list.push({ id: `${h.id === "pi" && p.id === "openai" && accounts.has(p.id) ? "openai-codex" : there}/${m.id}`, name: m.id, of: p.name, note: m.note });
          // None with a catalog from an older version, which only kept how many there were: nothing to look through.
          const { sold, open } = this.sold(h.id, p, key);
          if (sold.length) {
            many.push(`${howMany(p, open.length, sold.length)} of many makers, named ${there}/<maker>/<model>`);
            browse.push({ service: p.id, name: p.name, count: open.length });
          }
        }
      }
    }
    return { list, many: many.length ? many : undefined, browse: browse.length ? browse : undefined, usual: this.strays(w, h) || (oneAtATime(h.id) && !own) ? list[0]?.id : undefined };
  }

  /**
   * One with models that need no key would take those, and send the work to a service that nobody chose. Not if it
   * finds an account or a key by itself, among all that it gets: a project's secrets may have names that no
   * service in Mindhead's list goes by.
   */
  private strays(w: Omit<Agent, "model">, h: Harness): boolean {
    if (!h.keyless || this.accounts({ ...w, model: undefined }).length) return false;
    const known = new Set([...h.keyless.reads, ...[...services().values()].flatMap((p) => (p.own || p.told ? [] : (p.readers?.[h.id] ?? [])))]);
    return !Object.entries(this.env({ ...w, model: undefined }, h)).some(([name, value]) => value && (known.has(name) || this.app.about.isKey(name)));
  }

  /** The model that a harness is only given as its default, when none is picked: see `Harness.keyless`. */
  settled(w: Agent): string | undefined {
    return !w.model && this.strays(w, harnessOf(w.harness)) ? this.models(w).usual : undefined;
  }

  /** Of a service with too many to list, all that this harness is offered, by the service's ids, and those of them that the key's list has, as far as that is known. */
  private sold(harnessId: string, p: Provider, key: string | undefined): { sold: CatalogModel[]; open: CatalogModel[] } {
    const sold = p.own ? [] : this.app.about.all(p).filter((m) => offers(harnessId, p, m.id));
    const known = key ? this.access.known(p.id, key) : undefined;
    return { sold, open: known ? sold.filter((m) => known.has(m.id)) : sold };
  }

  /** Has the services asked what the project's keys may use, where that isn't known or is old. Nobody waits for it: until the answer is there, what is known counts. */
  checkModels(projectId: string): void {
    for (const service of checkedServices) {
      const key = this.keyOf(projectId, services().get(service)!);
      if (key) void this.access.check(service, key);
    }
  }

  /** The service whose list for the project's key is known and lacks this model. For what is shown and said, never to refuse one: the list doesn't have every name that the service takes, and the service refuses by itself. */
  unlisted(projectId: string, model: string): Provider | undefined {
    const { provider, name } = split(route(model).base);
    if (!provider || !name || !checkedServices.includes(provider.id)) return undefined;
    const key = this.keyOf(projectId, provider);
    const known = key ? this.access.known(provider.id, key) : undefined;
    // What only says how it is served isn't in the list. ":free" is, as a model of its own. A preset alone names no model.
    const plain = name.replace(/(?:\[1m\]|@preset\/[\w-]+|:(?:nitro|floor|online|exacto))+$/, "");
    return !known || !plain || known.has(name) || known.has(plain) ? undefined : provider;
  }

  async endpoints(w: Omit<Agent, "model">, model: string) {
    const catalogs = await this.catalog(w);
    if (!catalogs.some((s) => s.service === "openrouter" && s.models.some((m) => m.id === model))) return null;
    return await this.access.endpoints(model.slice("openrouter/".length)) ?? null;
  }

  /** All the models of the services that `models` only names, each as the harness takes it. The newest first. */
  catalog(w: Omit<Agent, "model">): Promise<ServiceCatalog[]> {
    return Promise.all((this.models(w).browse ?? []).map(async ({ service, name }) => {
      const p = services().get(service)!;
      const key = this.keyOf(w.projectId, p);
      const checking = key && this.access.check(service, key);
      const failed = checking && !(await checking);
      const { sold: all, open } = this.sold(w.harness, p, key);
      const models = open.map((m) => ({ ...m, id: `${calledIn(w.harness, p)}/${m.id}` }));
      const notice = failed ? `Couldn’t check the ${name} key. Showing the full catalog.`
        : models.length < all.length ? `The ${name} key limits ${harnessOf(w.harness).name} to ${models.length} of ${all.length} models.` : undefined;
      return { service, name, at: this.app.about.at, models, notice };
    }));
  }

  /** What the catalog says of one of those, by the name this harness has for it. */
  told(harnessId: string, model: string): string | undefined {
    model = catalogId(model);
    const at = model.indexOf("/");
    const p = at > 0 ? [...services().values()].find((x) => calledIn(harnessId, x) === model.slice(0, at)) : undefined;
    return p && this.app.about.told(p, model.slice(at + 1));
  }

  /** What a harness's own models are paid with. */
  paidWith(w: Omit<Agent, "model">): "account" | "key" | undefined {
    const maker = services().get(harnessOf(w.harness).native ?? "");
    if (!maker) return undefined;
    if (this.accounts({ ...w, model: undefined }).some((a) => a.provider.id === maker.id)) return "account";
    return this.keyOf(w.projectId, maker) ? "key" : undefined;
  }

  /** Services that somebody has a login or a key for, in any project. */
  services(): Set<string> {
    const keys = new Set(this.app.secrets.list().map((s) => s.name));
    return new Set([...services().values()].filter((p) => (this.store.get(p.id) && !gitOnly(this.store.get(p.id))) || p.keys?.some((k) => keys.has(k))).map((p) => p.id));
  }

  /** The model to start an agent with, as somebody asked for it, or an explanation why it can't be had. None is asked for where the harness only gets a default: that is `settled`. */
  wanted(w: Agent): string | undefined {
    const h = harnessOf(w.harness);
    if (w.model && !h.modelFlag) throw new Error(`${h.name} can't be told which model to use. Pick it in its terminal`);
    if (w.model && (!/^[\w./:@+[\]~-]{1,200}$/.test(w.model) || w.model.startsWith("-"))) throw new Error(`"${w.model}" isn't the name of a model`);
    if (!w.model) return h.keyless ? undefined : this.models(w).usual;
    const model = named(h.id, w.model);
    if (route(w.model).order) fitted(w);
    const { provider: p } = split(model);
    // Behind a gateway of the project's own, any name can mean something.
    if (!p || !oneAtATime(h.id) || (h.id === "claude" && this.app.secrets.forWorkspace(w.projectId, []).ANTHROPIC_BASE_URL && !this.keyOf(w.projectId, p))) return model;
    if (!elsewhere(h.id, model)) {
      const able = [...harnesses().values()].filter((x) => reaches(x.id, p) || x.secrets.some((s) => p.keys?.includes(s))).map((x) => x.name);
      throw new Error(`${h.name} can't work with ${p.name}.${able.length ? ` ${able.join(", ")} can` : ""}`);
    }
    if (h.id === "claude" && p.claude?.any && !split(model).name) throw new Error(`${p.name} has many models, so say which: ${p.id}/<maker>/<model>`);
    if (!this.keyOf(w.projectId, p)) throw new Error(`${p.name} needs an API key. Store one under Logins, or with: mindhead login ${p.id} --key`);
    return model;
  }

  /** What its models are paid with: accounts, and where the services are that a harness doesn't know, a person's own among them. */
  private forModels(w: Agent): GivenLogin[] {
    // The keys to those are in the environment, like all others.
    const asked = split(w.model);
    const services = this.keyed(w).flatMap((p) => { const part = described(p, w.harness, asked.provider?.id === p.id ? asked.name : undefined); return part ? [made(`service-${p.id}`, { files: {}, parts: [part] })] : []; });
    const { part } = fitted(w, this.app.about);
    if (part) services.push(made("openrouter-route", { files: {}, parts: [part] }));
    const { keyless } = harnessOf(w.harness);
    const settled = this.settled(w);
    if (keyless && settled) services.push(made("default-model", { files: {}, parts: [{ file: keyless.file, at: keyless.at, value: settled, yields: true }] }));
    const accounts = this.accounts(w).flatMap(({ provider, spec, login, how }) => {
      if ("env" in how) return [];
      if ("files" in how) return login.files ? [made(provider.id, { files: forWorkspaces(login.files, spec), settings: how.settings })] : [];
      return [made(provider.id, { files: {}, parts: [{ file: how.file, at: how.at, value: converted(how.value, login, spec) }], settings: how.settings })];
    });
    return [...services, ...accounts];
  }

  private given(w: WorkspaceConfig): GivenLogin[] {
    const mine = this.forModels(w);
    if (this.app.hosts.config(w.hostId).logins === false) return mine;
    const shared = this.store.all().filter((l) => l.projects === "all" || l.projects?.includes(w.projectId));
    const git = shared.flatMap((l) => (l.git && l.token ? [{ login: l.git, token: l.token }] : []));
    return [...mine, ...shared.filter((l) => !l.git && l.files).map((l) => made(l.id, { files: l.files! })), ...(git.length ? [made("git", { files: Object.fromEntries(Object.entries(filesFor(git, this.app.project(w.projectId).source)).map(([path, text]) => [path, encode(text)])) })] : [])];
  }

  /**
   * What a harness needs to answer one question, and where that leads. Not the
   * project's other secrets, nor any login that isn't for the model.
   */
  forAnswer(w: Agent): { env: Record<string, string>; logins: GivenLogin[]; hosts: string[] } {
    const { h } = fitted(w);
    const accounts = this.accounts(w);
    const all = this.env(w, h);
    // A project may send Claude Code to a gateway of its own.
    const gateway = h.id === "claude" && !h.via ? all.ANTHROPIC_BASE_URL : undefined;
    const names = new Set([...h.secrets, ...(h.via ? [h.via.key, "CLAUDE_CODE_MAX_CONTEXT_TOKENS"] : []), ...accounts.flatMap((a) => ("env" in a.how ? [a.how.env] : [])), ...(gateway ? ["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN"] : [])]);
    const env = Object.fromEntries(Object.entries(all).filter(([name]) => names.has(name)));
    // With the port, where it isn't the usual one.
    return { env, logins: this.forModels(w), hosts: gateway ? [new URL(gateway).host] : (h.answer?.hosts ?? []) };
  }

  /** Git hosts an agent has a login for and services it has a key for, which its network has to let through. */
  hostsFor(w: Pick<WorkspaceConfig, "projectId" | "harness" | "model">): string[] {
    const git = this.store.all().filter((l) => l.git && (l.projects === "all" || l.projects?.includes(w.projectId))).map((l) => new URL(l.git!.url).host);
    return [...git, ...this.keyed(w).flatMap((p) => p.hosts ?? [])];
  }

  /** Brings a workspace's logins in line with what is here. */
  async give(id: string): Promise<void> {
    const w = this.app.workspaces.config(id);
    await this.app.workspaces.link(id).call("login.put", { by: this.store.by, logins: this.given(w) }, 30_000);
  }

  private spread(): void {
    this.app.changed();
    this.app.about.loginsChanged();
    for (const w of this.app.workspaces.all()) if (w.state === "running") {
      void this.give(w.id).catch(() => {});
      void this.app.workspaces.regate(w.id).catch(() => {});
    }
  }

  /** An agent that is to start with a new key has to be let through to where it leads first. */
  async keysChanged(): Promise<void> {
    this.app.changed();
    this.app.about.loginsChanged();
    await Promise.all(this.app.workspaces.all().filter((w) => w.state === "running").map((w) => Promise.all([this.give(w.id), this.app.workspaces.regate(w.id)]).catch(() => {})));
    this.wake();
  }

  /** A service that Mindhead doesn't know, as a person describes it. */
  async putService(p: { id?: string; name: string; speaks: Protocol; url: string; models: string[]; key?: string }): Promise<{ id: string; name: string }> {
    const before = p.id ? providers().get(p.id)?.keys?.[0] : undefined;
    const has = !!before && this.app.secrets.list().some((s) => s.scope === "all" && s.name === before);
    if (!p.key?.trim() && !has) throw new Error("it needs a key. If the service asks for none, any word will do");
    const made = putOwn(p);
    if (p.key?.trim()) this.app.secrets.set("all", made.keys![0]!, p.key.trim());
    void this.keysChanged();
    return { id: made.id, name: made.name };
  }

  deleteService(id: string): void {
    const p = providers().get(id);
    if (!p?.own) throw new Error("there is no such service");
    const user = this.app.usesModel((model) => split(model).provider?.id === id);
    if (user) throw new Error(`${user} still works with it`);
    this.app.usage.setBias({ provider: id, bias: "none" });
    deleteOwn(id);
    this.app.secrets.delete("all", p.keys![0]!);
    void this.keysChanged();
  }

  /** Whether logins may be used on this host was changed. */
  resend(hostId: string): void {
    for (const w of this.app.workspaces.all()) if (w.hostId === hostId && w.state === "running") void this.give(w.id).catch(() => {});
    this.wake();
  }

  /** Whether an agent could work: with an account, or with one of the keys its harness reads. */
  can(w: Agent): boolean {
    const { h } = fitted(w);
    if (!Object.keys(accountsOf(h)).length && !h.secrets.length) return true;
    return this.accounts(w).length > 0 || Object.keys(this.env(w, h)).some((name) => h.secrets.includes(name));
  }

  /** An agent that sits at its sign-in screen doesn't look for a new login, or a key, by itself. */
  wake(provider?: string): void {
    for (const w of this.app.workspaces.all()) {
      if (w.state !== "running" || !w.agent.signedOut) continue;
      if (provider && !(provider in accountsOf(harnessOf(w.harness)))) continue;
      // One that hasn't begun and was never told what to use can take the first service there is.
      if (this.can(w)) void this.give(w.id).then(() => this.app.workspaces.relaunch(w.id)).catch(() => {});
      else if (!w.model && !this.app.workspaces.begun(w.id) && this.models(w).usual) void this.app.workspaces.setModel(w.id, undefined).catch(() => {});
    }
  }

  // ── Changing them ──────────────────────────────────────────────────────

  private provider(id: string): Provider & { account: LoginSpec } {
    const found = providers().get(id);
    if (!found?.account) throw new Error(found ? `${found.name} has no sign-in, only API keys` : `there is no provider "${id}"`);
    return found as Provider & { account: LoginSpec };
  }

  private async keep(p: Provider & { account: LoginSpec }, found: { files?: Record<string, string>; token?: string }): Promise<StoredLogin> {
    if (p.git) return this.setGit({ url: p.git, token: found.token! });
    const before = this.store.get(p.id);
    const stored = this.store.put({ id: p.id, name: p.name, provider: p.id, ...found, account: found.files && accountOf(found.files, p.account), at: Date.now(), use: "login", without: before?.without, gitOnly: before?.gitOnly });
    this.spread();
    this.wake(p.id);
    return stored;
  }

  async setToken(provider: string, token: string): Promise<void> {
    const p = this.provider(provider);
    if (!p.account.token) throw new Error(`${p.name} doesn't sign in with a token`);
    const clean = token.replace(/\s+/g, "");
    const found = p.git ? clean : new RegExp(p.account.token.pattern).exec(clean)?.[0];
    if (!found) throw new Error(`that doesn't look like a token for a ${p.account.label ?? "login"}`);
    await this.keep(p, { token: found });
  }

  /** A login for a git host, tried out before it's kept. */
  async setGit(p: { url: string; token: string; user?: string }): Promise<StoredLogin> {
    const host = await look(p.url);
    const token = p.token.trim();
    if (!token || /[\s\x00-\x1f]/.test(token)) throw new Error("that isn't a token");
    const { login, account, expiresAt, warning } = await check(host, token, p.user?.trim()).catch((err) => {
      throw err instanceof ApiError && err.status === 401 ? new Error(`${host.name} doesn't accept this token`) : err;
    });
    const provider = [...providers().values()].find((x) => x.git === host.url);
    const id = provider?.id ?? host.host;
    const before = this.store.get(id);
    // One that is kept for git alone isn't asked about models, and what was known stays.
    const models = gitOnly(before) ? before?.models : await hasModels(provider, token);
    const stored = this.store.put({ id, name: provider?.name ?? host.name, provider: provider?.id, token, git: login, account, expiresAt, at: Date.now(), use: "login", without: before?.without, gitOnly: before?.gitOnly, models, projects: before?.projects ?? [], note: warning });
    this.app.forgesChanged();
    this.spread();
    if (provider) this.wake(provider.id);
    return stored;
  }

  /** Asks again whether the account's plan has models. */
  async askModels(id: string): Promise<boolean | undefined> {
    const stored = this.store.get(id);
    const { token, provider } = stored ?? {};
    if (!token || !provider) throw new Error("there is no such login");
    // One that is kept for git alone isn't asked about.
    if (gitOnly(stored)) return stored!.models;
    const models = await hasModels(providers().get(provider), token);
    const now = this.store.get(id);
    if (models === undefined || now?.token !== token || now.models === models) return models;
    this.store.put({ ...now, models });
    this.spread();
    if (models) this.wake(provider);
    return models;
  }

  /** The login for a remote, if there is one. */
  gitFor(remote: string): { login: GitLogin; token: string } | undefined {
    const found = this.store.all().find((l) => l.git && l.token && isAt(remote, l.git.url));
    return found && { login: found.git!, token: found.token! };
  }

  gits(): { login: GitLogin; token: string }[] {
    return this.store.all().flatMap((l) => (l.git && l.token ? [{ login: l.git, token: l.token }] : []));
  }

  /** The person behind the git logins, where git itself has no name for them. */
  person(remote: string): { name?: string; email?: string } {
    const login = this.gitFor(remote)?.login;
    return { name: login?.name, email: login?.email };
  }

  /** Somebody signed in inside a workspace, and a person wants that everywhere. */
  async adopt(workspaceId: string): Promise<void> {
    const w = this.app.workspaces.config(workspaceId);
    const h = harnessOf(w.harness);
    const [id] = Object.entries(accountsOf(h)).find(([, how]) => "files" in how) ?? [];
    if (!id) throw new Error(`a sign-in inside a workspace can't be shared for ${h.name}; sign in here instead`);
    const p = this.provider(id);
    const files = await this.look(this.app.workspaces.link(workspaceId), p.account);
    if (!files) throw new Error(`there is no ${p.account.label ?? "login"} in ${w.name}`);
    await this.keep(p, { files });
  }

  update(id: string, patch: { use?: "login" | "key"; projects?: "all" | string[]; name?: string; without?: string[]; gitOnly?: boolean }): void {
    const login = this.store.get(id);
    if (!login) throw new Error("there is no such login");
    const shares = !login.provider || !!login.git;
    const fits = !!login.provider && forGitOnly(providers().get(login.provider));
    this.store.put({
      ...login,
      ...(patch.use === "login" || patch.use === "key" ? { use: patch.use } : {}),
      ...(patch.projects && shares ? { projects: patch.projects === "all" ? "all" : patch.projects.map((p) => this.app.project(p).id) } : {}),
      ...(patch.without && login.provider ? { without: patch.without.map((h) => harnessOf(h).id) } : {}),
      // The ticks stay as they are, so that switching it off brings them back.
      ...(typeof patch.gitOnly === "boolean" && fits ? { gitOnly: patch.gitOnly ? true : undefined } : {}),
      ...(patch.name?.trim() && !login.provider ? { name: patch.name.trim().slice(0, 80) } : {}),
    });
    this.spread();
    if (login.provider) this.wake(login.provider);
  }

  signOut(id: string): void {
    this.store.delete(id);
    this.app.forgesChanged();
    this.spread();
  }

  /** Some other service's files, for the projects a person picks. */
  putOther(p: { id?: string; name: string; files: Record<string, string>; projects: "all" | string[] }): StoredLogin {
    const name = p.name.trim().slice(0, 80);
    if (!name) throw new Error("it needs a name");
    const files = Object.fromEntries(Object.entries(p.files).map(([path, data]) => {
      if (Buffer.byteLength(data, "base64") > MAX_FILE) throw new Error(`${path} is too large for a login`);
      return [checkHomePath(path), data];
    }));
    if (!Object.keys(files).length) throw new Error("pick at least one file");
    const taken = new Map([...providers().values()].flatMap((p) => (p.account?.files ?? []).map((f) => [f, p.name])));
    for (const h of harnesses().values()) for (const [id, how] of Object.entries(accountsOf(h))) if ("file" in how) taken.set(how.file, providers().get(id)?.name ?? h.name);
    for (const path of Object.keys(files)) if (taken.has(path)) throw new Error(`${path} is where a login of ${taken.get(path)} goes; sign in there instead`);
    const stored = this.store.put({ id: p.id ?? newId(), name, files, at: Date.now(), use: "login", projects: p.projects === "all" ? "all" : p.projects.map((id) => this.app.project(id).id) });
    this.spread();
    return stored;
  }

  forgetProject(id: string): void {
    for (const l of this.store.all()) if (Array.isArray(l.projects) && l.projects.includes(id)) this.store.put({ ...l, projects: l.projects.filter((p) => p !== id) });
  }

  // ── Rooms ──────────────────────────────────────────────────────────────

  link(id: string): Link | undefined {
    return this.rooms.get(id)?.link;
  }

  /** Where to sign in: here if possible, since the whole login is in there for a moment. */
  private hostFor(wanted?: string): string {
    const hosts = this.app.hosts.all().filter((h) => h.state === "online" && h.logins !== false);
    const host = hosts.find((h) => h.id === wanted) ?? hosts.find((h) => h.id === LOCAL) ?? hosts[0];
    if (!host) throw new Error("no host is online that logins may be used on");
    return host.id;
  }

  /** A room to sign in to a provider, or to anything else with a shell. */
  open(p: { provider?: string; way?: number; server?: string; projectId?: string; hostId?: string }): RoomInfo {
    const found = p.provider ? this.provider(p.provider) : undefined;
    const way = p.way ?? 0;
    if (found && !found.account.ways[way]) throw new Error(`${found.name} has no such way to sign in`);
    // One at a time for a provider: the last one would win anyway.
    for (const room of [...this.rooms.values()]) if (found && room.provider === found.id && !room.renewing) this.close(room.id);
    const hostId = this.hostFor(p.hostId);
    const room: Room = { id: newId(), provider: found?.id, name: found?.name ?? "Another service", way, hostId, engine: this.app.hosts.engine(hostId), state: "making", detail: "Getting a room ready", projectId: p.projectId, server: found?.git && p.server ? new URL(describe("github", p.server).url).host : undefined, opened: Date.now(), renewing: false };
    this.rooms.set(room.id, room);
    this.app.changed();
    void this.signIn(room, found).catch((err) => {
      // Closed while it was being made: what came into being after that is still there.
      if (room.closed) return this.clear(room.engine, room.id);
      this.fail(room, err);
    });
    return this.roomInfo().find((r) => r.id === room.id)!;
  }

  private fail(room: Room, err: unknown): void {
    Object.assign(room, { state: "failed", detail: err instanceof Error ? err.message : String(err) });
    this.app.changed();
  }

  close(id: string): void {
    const room = this.rooms.get(id);
    if (!room) return;
    room.closed = true;
    this.rooms.delete(id);
    this.app.forwards.forget(id);
    room.link?.close();
    this.app.changed();
    void this.clear(room.engine, id);
  }

  private async clear(engine: Engine, id: string): Promise<void> {
    await engine.remove(`mindhead-room-${id}`).catch(() => {});
    await engine.removeNetwork(`mindhead-room-${id}`).catch(() => {});
  }

  /** Rooms of an earlier run. What was being signed in to there is lost, but a renewal may have come through. */
  async tidy(engine: Engine): Promise<void> {
    for (const c of await engine.list()) {
      const id = c.labels[LABEL.room];
      if (c.labels[LABEL.role] !== "room" || !id || this.rooms.has(id)) continue;
      const p = providers().get(c.labels[LABEL.renews] ?? "");
      if (p?.account && c.running) {
        const { account } = p;
        const link = new Link(engine, c.name, quiet);
        await link.waitUp(15_000).then(() => this.look(link, account)).then((files) => files && this.renewed(p.id, account, files)).catch(() => {});
        link.close();
      }
      await this.clear(engine, id);
    }
  }

  private async make(room: Room, spec: LoginSpec | undefined): Promise<Link> {
    const { engine } = room;
    const h = spec?.harness ? harnessOf(spec.harness) : undefined;
    const say = (detail: string) => { room.detail = detail; this.app.changed(); };
    const { tag: image } = await this.app.versions.image(engine, room.hostId, h ?? harnessOf("shell"), { image: room.projectId ? this.app.project(room.projectId).image || undefined : undefined, onLine: say });
    say("Opening the room");
    const name = `mindhead-room-${room.id}`;
    const labels = { [LABEL.managed]: "1", [LABEL.role]: "room", [LABEL.room]: room.id, ...(room.renewing ? { [LABEL.renews]: room.provider! } : {}) };
    await engine.createNetwork(name, { internal: false, labels });
    await engine.create({
      name, role: "room", image, labels, hostname: "sign-in",
      command: ["/opt/mindhead/lib/init.sh"],
      env: { MINDHEAD_SPEC: JSON.stringify({ id: room.id, name: "sign-in", seed: h?.seed ?? {} }) },
      // All of it in memory. Nothing of this is left on the host's disk.
      mounts: ["/home/agent", "/workspace", "/tmp", "/var/tmp", "/run"].map((path) => ({ type: "tmpfs", at: path, sizeMb: path === "/home/agent" ? 1024 : 256 })),
      network: { join: "network", name },
      limits: { pids: 512, memoryMb: 3072 },
    });
    if (room.closed) throw new Error("closed");
    await engine.start(name);
    const failed = auditContainer("workspace", await engine.inspect(name)).filter((c) => !c.ok);
    if (failed.length) throw new Error(`the isolation check failed: ${failed.map((c) => c.label).join("; ")}`);
    room.link = new Link(engine, name, quiet);
    await room.link.waitUp();
    return room.link;
  }

  private async signIn(room: Room, p: (Provider & { account: LoginSpec }) | undefined): Promise<void> {
    const spec = p?.account;
    const link = await this.make(room, spec);
    const way = spec?.ways[room.way];
    await link.call("login.put", { by: this.store.by, logins: spec?.settings ? [{ id: p!.id, rev: "room", files: {}, settings: spec.settings }] : [] });
    if (way?.callback) {
      await this.app.forwards.to(room.id, way.callback, way.callback).catch((err) => {
        throw new Error(`${message(err)}, and the browser has to come back to it. Close what uses it, or sign in another way.`);
      });
    }
    const usual = p?.git && new URL(p.git).host;
    const argv = way?.command.map((word) => (room.server && word === usual ? room.server : word)) ?? ["bash", "-l"];
    const terminal = await link.call<{ id: string }>("term.open", { id: "sign-in", kind: "shell", title: room.name, argv, env: { ...(spec?.harness ? harnessOf(spec.harness).env : {}), ...spec?.env } });
    Object.assign(room, { state: "open", detail: undefined, terminal: terminal.id });
    this.app.changed();
    if (!p || !spec) return this.expire(room);

    while (!room.closed && Date.now() - room.opened < ROOM_MINUTES * 60_000) {
      await Bun.sleep(700);
      const text = String(await link.call("term.read", { id: "sign-in", lines: 400 }).catch(() => ""));
      const { url, code } = readPrompt(text);
      if (url !== room.url || code !== room.code) { Object.assign(room, { url, code }); this.app.changed(); }
      const found = await this.result(link, spec, text).catch(() => undefined);
      if (room.closed) return;
      if (found) {
        const stored = await (p.git ? this.setGit({ url: room.server ? `https://${room.server}` : p.git, token: found.token! }) : this.keep(p, found));
        Object.assign(room, { state: "done", detail: stored.account });
        this.app.changed();
        // Long enough for the window to say so.
        return void setTimeout(() => this.close(room.id), 15_000);
      }
      const { running, exitCode } = (await link.call<{ running: boolean; exitCode?: number }>("term.state", { id: "sign-in" }).catch(() => ({ running: true, exitCode: undefined })));
      if (!running) throw new Error(`It ended without a login${exitCode ? ` (exit code ${exitCode})` : ""}. The terminal says why.`);
    }
    if (!room.closed) this.close(room.id);
  }

  /** What the sign-in has come to so far: a token on the screen or in its file, or the files. */
  private async result(link: Link, spec: LoginSpec, screen: string): Promise<{ token?: string; files?: Record<string, string> } | undefined> {
    if (!spec.token) {
      const files = await this.look(link, spec);
      return files && { files };
    }
    const first = spec.files[0]!;
    const text = spec.token.file ? decode(this.checked(await link.call("login.look", { files: [first] }))[first] ?? "") : screen;
    const token = new RegExp(spec.token.pattern).exec(text)?.[0];
    return token ? { token } : undefined;
  }

  private expire(room: Room): void {
    setTimeout(() => this.close(room.id), ROOM_MINUTES * 60_000);
  }

  /** The login's files, once they hold one. */
  private async look(link: Link, spec: LoginSpec): Promise<Record<string, string> | undefined> {
    const files = this.checked(await link.call("login.look", { files: spec.files }));
    const first = files[spec.files[0]!];
    return first && spec.ready && new RegExp(spec.ready).test(decode(first)) ? files : undefined;
  }

  /** From a container, so not to be trusted to have the right shape. */
  private checked(raw: unknown): Record<string, string> {
    const files: Record<string, string> = {};
    for (const [path, data] of Object.entries((raw ?? {}) as object)) {
      if (typeof data === "string" && data.length <= MAX_FILE * 1.4 && /^[A-Za-z0-9+/]*=*$/.test(data)) files[checkHomePath(path)] = data;
    }
    return files;
  }

  /** What a sign-in in a shell left behind. */
  async found(id: string): Promise<{ path: string; size: number }[]> {
    const raw = await this.link(id)?.call<any[]>("login.changed");
    return (Array.isArray(raw) ? raw : []).slice(0, 100).flatMap((f) => {
      try { return [{ path: checkHomePath(f?.path), size: Number(f?.size) || 0 }]; } catch { return []; }
    });
  }

  async save(id: string, p: { name: string; files: string[]; projects: "all" | string[] }): Promise<void> {
    const link = this.link(id);
    if (!link) throw new Error("that room is closed");
    const files = this.checked(await link.call("login.look", { files: p.files.map(checkHomePath) }));
    this.putOther({ name: p.name, files, projects: p.projects });
    this.close(id);
  }

  async send(id: string, text: string): Promise<void> {
    const link = this.link(id);
    if (!link) throw new Error("that room is closed");
    await link.call("term.type", { id: "sign-in", text: text.trim() });
  }

  // ── Renewing ───────────────────────────────────────────────────────────

  private renewDue(): void {
    for (const login of this.store.all()) {
      const life = lifetime(login.files, login.provider ? providers().get(login.provider)?.account : undefined);
      if (!life || Date.now() < life.renewAt || this.recently(login.id)) continue;
      void this.renew(login.id);
    }
  }

  private readonly tried = new Map<string, number>();
  private recently(id: string): boolean {
    return Date.now() - (this.tried.get(id) ?? 0) < 60 * 60_000;
  }

  /** A workspace says that nobody is signed in, although it was given a login. */
  refused(w: WorkspaceConfig): void {
    const accounts = this.accounts(w);
    // With more than one there is no telling which it means.
    if (accounts.length !== 1) return;
    const { login, spec } = accounts[0]!;
    // It started before this login was here, so it hasn't tried it.
    if ((w.agentStart?.at ?? 0) < (login.renewedAt ?? login.at)) return void this.app.workspaces.relaunch(w.id).catch(() => {});
    if (lifetime(login.files, spec)) {
      // It may have run out while Mindhead was away. One try, then it takes a person.
      if (!this.recently(login.id)) return void this.renew(login.id).then((ok) => ok && this.wake(login.id));
    }
    if (login.problem) return;
    const say = (problem: string) => {
      const now = this.store.get(login.id);
      if (now?.at === login.at) this.store.put({ ...now, problem });
      this.app.changed();
    };
    if (!login.git) return say(`${login.name} doesn't accept it any more. Sign in again.`);
    // Good for git, perhaps, and still not for this.
    void check(describe(login.git.kind, login.git.url), login.token!, login.git.apiUser).then(
      () => say(`${harnessOf(w.harness).name} doesn't work with it. That takes a Copilot plan on this account.`),
      (err) => { if (err instanceof ApiError && err.status === 401) say(`${login.name} doesn't accept it any more. Sign in again.`); },
    );
  }

  /** Has the program that signed in renew the login, in a room of its own, and sends out the new one. True when that worked. */
  renew(id: string): Promise<boolean> {
    const running = this.renewing.get(id);
    if (running) return running;
    const job = this.renewNow(id).catch((err) => {
      const login = this.store.get(id);
      const life = lifetime(login?.files, providers().get(id)?.account);
      // While it is still good, there is time to try again.
      if (login) this.store.put({ ...login, problem: life && life.ends > Date.now() ? `It couldn't be renewed yet: ${message(err)}. It is good until ${new Date(life.ends).toLocaleDateString()}, and Mindhead tries again.` : `It has run out and couldn't be renewed. Sign in again.` });
      this.app.changed();
      return false;
    }).finally(() => this.renewing.delete(id));
    this.renewing.set(id, job);
    return job;
  }

  private async renewNow(id: string): Promise<boolean> {
    const login = this.store.get(id);
    const { account: spec, name } = this.provider(id);
    const { renew } = spec;
    if (!login?.files || !renew) throw new Error("this login isn't one that is renewed");
    this.tried.set(id, Date.now());
    const hostId = this.hostFor();
    const room: Room = { id: newId(), provider: id, name, way: 0, hostId, engine: this.app.hosts.engine(hostId), state: "making", opened: Date.now(), renewing: true };
    this.rooms.set(room.id, room);
    try {
      const link = await this.make(room, spec);
      const first = spec.files[0]!;
      const json = parsed(login.files[first]);
      const old = at(json, renew.token);
      const files = { ...login.files, [first]: encode(JSON.stringify(withValue(json, renew.token, runOut(old)))) };
      await link.call("login.put", { by: this.store.by, logins: [{ id, rev: "room", files, settings: spec.settings }] });
      await link.call("term.open", { id: "sign-in", kind: "shell", title: name, argv: renew.command, env: { ...(spec.harness ? harnessOf(spec.harness).env : {}), ...spec.env } });
      const deadline = Date.now() + 120_000;
      let ended = false;
      while (Date.now() < deadline) {
        await Bun.sleep(400);
        // As soon as it is there: from that moment the old one is worth nothing.
        const now = await this.look(link, spec).catch(() => undefined);
        if (now && this.renewed(id, spec, now, old)) return true;
        if (ended) throw new Error("the program ended without renewing it");
        ended = !(await link.call<{ running: boolean }>("term.state", { id: "sign-in" }).catch(() => ({ running: true }))).running;
      }
      throw new Error("it took too long");
    } finally {
      this.close(room.id);
    }
  }

  /** Takes over a renewed login, if it is one: the same account, a token that lasts longer, and the part that renews. */
  private renewed(id: string, spec: LoginSpec, files: Record<string, string>, old?: string): boolean {
    const login = this.store.get(id);
    const { renew } = spec;
    if (!login?.files || !renew) return false;
    const [was, now] = [login.files, files].map((f) => parsed(f[spec.files[0]!]));
    const token = at(now, renew.token);
    if (!token || token === old || !at(now, renew.secret) || (claims(token)?.exp ?? 0) <= (claims(at(was, renew.token))?.exp ?? 0) - 60) return false;
    if (login.account && accountOf(files, spec) !== login.account) return false;
    this.store.put({ ...login, files, renewedAt: Date.now(), problem: undefined });
    this.spread();
    return true;
  }
}

/** A login that a person keeps for git alone: one for a git host whose account brings models, too. */
const gitOnly = (login: StoredLogin | undefined) => !!login?.gitOnly && !!login.provider && forGitOnly(providers().get(login.provider));

/** Copilot CLI takes no classic tokens, and passes over them without a word. The others only work with a sign-in's, and only need it for models. */
const unfit = (login: StoredLogin, harness: string) => !!login.git && (harness === "copilot" ? login.token!.startsWith("ghp_") : !login.token!.startsWith("gho_") || login.models === false);

/** Only a clear no is a no: whoever can't be reached now may be there when an agent asks. */
async function hasModels(provider: Provider | undefined, token: string): Promise<boolean | undefined> {
  if (!provider?.account?.models || !token.startsWith("gho_")) return undefined;
  const { status } = await ask(provider.account.models, { headers: { Authorization: `Bearer ${token}` }, timeoutMs: 10_000 }).catch(() => ({ status: 0 }));
  return status === 200 ? true : status === 401 || status === 403 ? false : undefined;
}

/** For a container that nobody works in: nothing it says about itself matters, and it gets nothing it asks for. */
export const quiet = { up: () => {}, down: () => {}, agent: () => {}, terminals: () => {}, ports: () => {}, changes: () => {}, request: async () => { throw new Error("there is nothing to ask for in here"); }, device: () => { throw new Error("there are no devices in here"); } };

/** The page to open and the code to enter, out of whatever a sign-in program prints. */
export function readPrompt(text: string): { url?: string; code?: string } {
  const urls = [...text.matchAll(/https:\/\/[^\s"'<>│┃|`]+/g)].map((m) => m[0].replace(/[).,;]+$/, ""));
  const url = urls.find((u) => /auth|login|device|signin|activate|oauth/i.test(u)) ?? urls[0];
  const code = url && /(?<![\w-])([A-Z0-9]{4}-[A-Z0-9]{4,5})(?![\w-])/.exec(text)?.[1];
  return { url: url && url.length < 4000 ? url : undefined, code: code || undefined };
}

/** How many models a service has, or how many of them a key's list has. */
const howMany = (p: Provider, open: number, all: number) => (open < all ? `${p.name} lets this key use ${open} of ${all} models` : `${p.name} has ${all} models`);
