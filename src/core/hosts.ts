/** The machines workspaces run on, and whether they answer. */

import type { Host, HostConfig } from "../shared/types.ts";
import type { Engine } from "../engine/engine.ts";
import { connect, transportFor } from "../engine/probe.ts";
import type { Controller } from "./controller.ts";
import { newId, slug } from "./names.ts";

export const LOCAL = "local";
const CHECK_EVERY_MS = 45_000;
/**
 * A probe reconciles every workspace on the host, and that is a burst of
 * connections. Under load a busy host answers late, so one slow check must
 * not be read as a host that went away.
 */
const MISSES_BEFORE_PROBE = 3;

interface State {
  state: Host["state"];
  error?: string;
  engine?: Engine;
  probing?: Promise<void>;
  /** Consecutive failed checks; a probe follows once it reaches MISSES_BEFORE_PROBE. */
  misses?: number;
}

export class Hosts {
  private readonly live = new Map<string, State>();
  private readonly checking = new Map<string, Promise<void>>();
  private timer?: Timer;

  constructor(private readonly app: Controller) {
    if (!app.store.hosts.get(LOCAL)) app.store.hosts.put({ id: LOCAL, name: "This machine" });
  }

  start(): void {
    for (const host of this.app.store.hosts.all()) void this.probe(host.id);
    this.timer = setInterval(() => {
      for (const host of this.app.store.hosts.all()) void this.check(host.id);
    }, CHECK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  all(): Host[] {
    return this.app.store.hosts.all().map((config) => {
      const live = this.live.get(config.id);
      return { ...config, state: live?.state ?? "offline", error: live?.error, facts: live?.engine?.facts, starting: this.app.workspaces.starting(config.id), startsFailed: this.app.workspaces.failed.lastHour(config.id) };
    });
  }

  /** This one, or the machine Mindhead runs on in place of one that was removed. */
  known(id: string | undefined): string {
    return id && this.app.store.hosts.get(id) ? id : LOCAL;
  }

  config(id: string): HostConfig {
    const found = this.app.store.hosts.get(id);
    if (!found) throw new Error("that host doesn't exist");
    return found;
  }

  engine(id: string): Engine {
    const host = this.config(id);
    const live = this.live.get(id);
    if (!live?.engine || live.state !== "online") throw new Error(`${host.name} is ${live?.state === "connecting" ? "still connecting" : "offline"}${live?.error ? `: ${live.error}` : ""}`);
    return live.engine;
  }

  async add(p: { name?: string; target: string; port?: number; identityFile?: string; engine?: HostConfig["engine"] }): Promise<Host> {
    const target = p.target.trim();
    const host: HostConfig = {
      id: newId(),
      name: p.name?.trim() || slug(target.replace(/^.*@/, "")) || target,
      ssh: { target, port: p.port || undefined, identityFile: p.identityFile || undefined },
      engine: p.engine || undefined,
    };
    // Checks the target before anything is stored.
    transportFor(host);
    if (this.app.store.hosts.all().some((h) => h.name === host.name)) throw new Error(`there is a host called ${host.name} already`);
    this.app.store.hosts.put(host);
    await this.probe(host.id);
    return this.all().find((h) => h.id === host.id)!;
  }

  async update(id: string, patch: Pick<HostConfig, "engine" | "logins"> & { name?: string }): Promise<Host> {
    const now = this.config(id);
    if (patch.logins !== undefined && patch.engine === undefined && patch.name === undefined) {
      // Nothing about the connection changes.
      this.app.store.hosts.put({ ...now, logins: patch.logins });
      this.app.changed();
      this.app.logins.resend(id);
      this.app.sshKeys.resend(id);
      return this.all().find((h) => h.id === id)!;
    }
    const used = this.app.store.workspaces.all().some((w) => w.hostId === id);
    const engine = patch.engine === undefined ? now.engine : patch.engine;
    if (used && engine !== (now.engine ?? this.live.get(id)?.engine?.name)) throw new Error("it has workspaces, and those can't move to another engine");
    this.app.store.hosts.put({ ...now, name: patch.name?.trim() || now.name, engine });
    this.live.delete(id);
    await this.probe(id);
    return this.all().find((h) => h.id === id)!;
  }

  remove(id: string): void {
    if (id === LOCAL) throw new Error("this machine can't be removed");
    const all = this.app.store.workspaces.all().filter((w) => w.hostId === id);
    const kept = all.filter((w) => w.archivedAt).length;
    if (all.length) throw new Error(`${all.length - kept} workspace(s) are still on it${kept ? `, and ${kept} are archived: remove or bring back those too` : ""}`);
    this.app.store.hosts.delete(id);
    this.live.delete(id);
    this.app.changed();
  }

  /** Look at a host from scratch. Never throws; the outcome is the host's state. */
  probe(id: string): Promise<void> {
    const host = this.app.store.hosts.get(id);
    if (!host) return Promise.resolve();
    const before = this.live.get(id);
    if (before?.probing) return before.probing;
    const live: State = { state: before?.state === "online" ? "online" : "connecting", engine: before?.engine, error: before?.error };
    this.live.set(id, live);
    this.app.changed();
    live.probing = (async () => {
      try {
        const engine = await connect(host);
        live.engine = engine;
        live.state = "online";
        live.error = undefined;
        await this.app.workspaces.reconcile(id, engine);
      } catch (err) {
        live.state = "offline";
        live.error = explain(err instanceof Error ? err.message : String(err), host);
        this.app.workspaces.hostDown(id, live.error);
      } finally {
        live.probing = undefined;
        this.app.changed();
      }
    })();
    return live.probing;
  }

  /** Is it still there? Cheap for a host that is; a new probe for one that wasn't. */
  async check(id: string): Promise<void> {
    // Every link that drops asks for a check, so a host whose links all drop
    // at once would run as many checks as it has workspaces. One at a time.
    const already = this.checking.get(id);
    if (already) return already;
    const job = this.checkNow(id).finally(() => this.checking.delete(id));
    this.checking.set(id, job);
    return job;
  }

  private async checkNow(id: string): Promise<void> {
    const live = this.live.get(id);
    if (!live || live.probing) return;
    if (live.state === "online" && live.engine) {
      const { code } = await live.engine.exec(["version"], { allowFailure: true, timeoutMs: 60_000 });
      if (code === 0) {
        live.misses = 0;
        return;
      }
      if ((live.misses = (live.misses ?? 0) + 1) < MISSES_BEFORE_PROBE) return;
    }
    live.misses = 0;
    await this.probe(id);
  }
}

/** ssh's errors are for people who are at a terminal with it. */
function explain(message: string, host: HostConfig): string {
  if (!host.ssh) return message;
  if (/Permission denied/i.test(message)) return `SSH refused the login. Mindhead uses your own ssh setup and can't type a password: check that "ssh ${host.ssh.target}" works without one, or run "mindhead host login ${host.name}".`;
  if (/Host key verification failed/i.test(message)) return `The host's key isn't known yet. Connect once with "ssh ${host.ssh.target}" to look at it and accept it.`;
  if (/Could not resolve hostname/i.test(message)) return `There is no host called ${host.ssh.target}.`;
  if (/timed out|Connection refused|No route to host/i.test(message)) return `No answer over SSH: ${message.split("\n").at(-1)}`;
  return message;
}
