/**
 * Which version of a harness is used: the latest.
 *
 * At each start Mindhead asks the npm registry, and from then on images are
 * built with exactly that version. A new agent gets it, and so does one that
 * is started again. Where a host has an older image, the new one is built
 * right away, so that nobody has to wait for it, and agents that have nothing
 * to do are started over in it, with their conversation. Those that are at
 * something, or have something running, stay as they are until their next
 * start.
 *
 * If a version can't be installed, the last one that could is used on, and
 * the next start tries again. A harness whose `npm` names a version, in a
 * person's harnesses.json, keeps to that.
 */

import type { Harness } from "../shared/types.ts";
import { dropVersions, ensureRun } from "../engine/images.ts";
import type { Engine } from "../engine/engine.ts";
import { loadConfig } from "./config.ts";
import type { Controller } from "./controller.ts";
import { harnesses } from "./harnesses.ts";

const REGISTRY = "https://registry.npmjs.org";
/** A new agent waits this long for the answer, and then takes what is known. */
const PATIENCE_MS = 10_000;

export class Versions {
  private checked: Promise<void> = Promise.resolve();
  private asking = 0;
  private off?: () => void;
  /** Hosts that were brought up to date since the last check. */
  private readonly seen = new Set<string>();
  private readonly renewing = new Map<string, Promise<void>>();
  /** What couldn't be installed since the last check, and why, by host, harness and version. */
  private readonly broken = new Map<string, string>();
  private readonly building = new Map<string, Set<string>>();
  /** When the registry last answered, and why it didn't since. */
  at?: number;
  problem?: string;

  constructor(private readonly app: Controller) {}

  start(): void {
    void this.check();
    this.off = this.app.on("state", () => this.settle());
  }

  stop(): void {
    this.off?.();
  }

  /** Only a package's name, which means its latest version. */
  isFree(h: Harness): boolean {
    return !!h.npm && /^(@[\w.-]+\/)?[\w.-]+$/.test(h.npm);
  }

  // ── What is the latest ─────────────────────────────────────────────────

  /** Asks for all of them, or for one. */
  check(only?: string): Promise<void> {
    const wanted = [...harnesses().values()].filter((h) => this.isFree(h) && (!only || h.id === only));
    this.asking++;
    this.checked = Promise.allSettled(wanted.map(async (h) => {
      const version = await latest(h.npm!);
      if (version !== this.of(h.id)) this.app.store.settings.put({ id: `version:${h.id}`, value: version });
    })).then((answers) => {
      const failed = answers.find((a) => a.status === "rejected");
      this.problem = failed && (failed.reason instanceof Error ? failed.reason.message : String(failed.reason));
      if (!failed) this.at = Date.now();
      this.asking--;
      this.seen.clear();
      this.broken.clear();
      this.app.changed();
    });
    return this.checked;
  }

  of(id: string): string | undefined {
    const h = harnesses().get(id);
    return h && this.isFree(h) ? this.app.store.settings.get(`version:${id}`)?.value : undefined;
  }

  /** The last one that worked on a host. */
  private good(hostId: string, id: string): string | undefined {
    return this.app.store.settings.get(`good:${hostId}:${id}`)?.value;
  }

  /** Where it is being installed, and where it couldn't be. */
  news(id: string): { updating?: string[]; stuck?: { hostId: string; version: string; why: string }[] } {
    const hosts = this.building.get(id);
    const stuck = [...this.broken].flatMap(([key, why]) => {
      const [hostId, harness] = JSON.parse(key) as string[];
      return harness === id ? [{ hostId: hostId!, version: this.good(hostId!, id)!, why }] : [];
    });
    return { updating: hosts?.size ? [...hosts] : undefined, stuck: stuck.length ? stuck : undefined };
  }

  // ── Images ─────────────────────────────────────────────────────────────

  /** The image for a workspace, in the latest version that can be had. */
  async image(engine: Engine, hostId: string, h: Harness, opts: { image?: string; onLine?: (line: string) => void }): Promise<{ tag: string; version?: string }> {
    // At the very start the answer may still be on its way.
    await Promise.race([this.checked, Bun.sleep(PATIENCE_MS)]);
    const epoch = this.app.epoch(h.id);
    const wanted = this.of(h.id);
    const good = this.good(hostId, h.id);
    const build = async (version: string | undefined) => ({ tag: await ensureRun(engine, h, { ...opts, epoch, version }), version });
    if (!wanted) return build(undefined);
    const key = JSON.stringify([hostId, h.id, wanted]);
    if (this.broken.has(key) && good && good !== wanted) return build(good);
    try {
      const made = await build(wanted);
      if (good !== wanted) this.app.store.settings.put({ id: `good:${hostId}:${h.id}`, value: wanted });
      return made;
    } catch (err) {
      if (!good || good === wanted) throw err;
      const made = await build(good).catch(() => { throw err; });
      this.broken.set(key, err instanceof Error ? err.message : String(err));
      this.app.changed();
      opts.onLine?.(`${h.name} ${wanted} couldn't be installed, so this is ${good}`);
      return made;
    }
  }

  // ── What is there already ──────────────────────────────────────────────

  /** Once after each check, for every host that is there. */
  private settle(): void {
    if (this.asking) return;
    for (const host of this.app.hosts.all()) {
      if (host.state !== "online" || this.seen.has(host.id)) continue;
      this.seen.add(host.id);
      const job = (this.renewing.get(host.id) ?? Promise.resolve()).then(() => this.renew(host.id));
      this.renewing.set(host.id, job.catch((err) => {
        // It went away in the middle of it. Once it's back, that is another try.
        this.seen.delete(host.id);
        console.error(`updating harnesses on ${host.name}: ${err instanceof Error ? err.message : err}`);
      }));
    }
  }

  /** One after the other. It is nobody's first concern. */
  private async renew(hostId: string): Promise<void> {
    const engine = this.app.hosts.engine(hostId);
    const { workspaces } = this.app;
    // Which of its agents are idle is known once their links are up.
    for (let i = 0; i < 60 && workspaces.all().some((w) => w.hostId === hostId && w.state === "unreachable"); i++) await Bun.sleep(1000);
    for (const h of harnesses().values()) {
      const wanted = this.of(h.id);
      if (!wanted) continue;
      const good = this.good(hostId, h.id);
      const old = () => workspaces.all().filter((w) => w.hostId === hostId && w.harness === h.id && w.version !== wanted);
      // Up to date, or never used here.
      if (!old().length && (!good || good === wanted)) continue;
      const hosts = this.building.get(h.id) ?? new Set();
      this.building.set(h.id, hosts.add(hostId));
      this.app.changed();
      try {
        const { version } = await this.image(engine, hostId, h, {});
        if (version !== wanted) continue;
        for (const w of old()) await workspaces.refresh(w.id).catch((err) => console.error(`${w.name}: ${err instanceof Error ? err.message : err}`));
        await dropVersions(engine, h.id, wanted);
      } catch (err) {
        if (this.app.hosts.all().find((x) => x.id === hostId)?.state !== "online") throw err;
        // The next one may well work.
        console.error(`${h.name} ${wanted}: ${err instanceof Error ? err.message : err}`);
      } finally {
        hosts.delete(hostId);
        this.app.changed();
      }
    }
  }
}

/** Of a package, from the registry that images are built from. */
export async function latest(name: string): Promise<string> {
  const registry = (loadConfig().build.registry ?? REGISTRY).replace(/\/+$/, "");
  const res = await fetch(`${registry}/${name.replace("/", "%2F")}/latest`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!res.ok) throw new Error(`${registry} answered ${res.status} for ${name}`);
  const { version } = (await res.json()) as { version?: unknown };
  // It ends up in a build's command line.
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) throw new Error(`"${version}" isn't a version`);
  return version;
}
