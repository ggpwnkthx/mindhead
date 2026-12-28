/**
 * SSH keys for agents.
 *
 * Mindhead makes them, and a person shares them with projects. The private
 * half stays here: a workspace only has a socket that speaks the ssh-agent
 * protocol (guest/ssh-agent.ts), and what is to be signed comes over its
 * link. Whether the workspace still has the key is asked at every signature,
 * so a key that was taken back is of no use from then on.
 */

import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { withoutControls } from "../shared/plain.ts";
import { type GivenSshKey, type HeldSshKey, hostText, type SshHostKey, type SshKeyHost, type SshKeyInfo, type SshKeyUse, sshNameFor, sshNames } from "../shared/ssh-keys.ts";
import { ED25519, fingerprint, publicBlob, signatureBlob, SshReader } from "../shared/ssh-wire.ts";
import type { WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { paths } from "./paths.ts";

interface StoredSshKey {
  name: string;
  note?: string;
  /** Both halves in base64: the public one as SSH writes it, the private one as PKCS #8. */
  public: string;
  private: string;
  createdAt: number;
  hosts: SshKeyHost[];
  projects: string[];
}

/** How many uses are remembered for each key. */
const USES = 100;
/** What ssh has signed when it logs in is a few hundred bytes. */
const MAX_DATA = 64 * 1024;
const HOST_KEY = /^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)$/;

/** The keys, in a file that only you can read. It is written like the one of `Secrets`. */
export class SshKeyFile {
  private readonly data: Record<string, StoredSshKey>;

  constructor(private readonly file = paths.sshKeysFile()) {
    this.data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }

  all(): StoredSshKey[] {
    return Object.values(this.data).sort((a, b) => a.name.localeCompare(b.name));
  }

  get(name: string): StoredSshKey {
    if (!Object.hasOwn(this.data, name)) throw new Error(`there is no SSH key "${name}"`);
    return this.data[name]!;
  }

  make(name: string, note?: string): StoredSshKey {
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name)) throw new Error(`"${name}" can't be a key's name: use lower-case letters, digits and dashes, 40 at most`);
    if (Object.hasOwn(this.data, name)) throw new Error(`there is an SSH key "${name}" already`);
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const raw = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
    return this.put({
      name, note: withoutControls(note ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || undefined,
      public: publicBlob(raw).toString("base64"), private: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      createdAt: Date.now(), hosts: [], projects: [],
    });
  }

  put(key: StoredSshKey): StoredSshKey {
    this.data[key.name] = key;
    this.save();
    return key;
  }

  delete(name: string): void {
    this.get(name);
    delete this.data[name];
    this.save();
  }

  private save(): void {
    const temp = `${this.file}.new`;
    writeFileSync(temp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, this.file);
  }
}

const line = (k: StoredSshKey) => `${ED25519} ${k.public} mindhead:${k.name}`;

export class SshKeys {
  private readonly file = new SshKeyFile();

  constructor(private readonly app: Controller) {}

  all(): SshKeyInfo[] {
    return this.file.all().map((k) => this.info(k));
  }

  private info(k: StoredSshKey): SshKeyInfo {
    const { name, note, createdAt, hosts, projects } = k;
    return { name, note, publicKey: line(k), fingerprint: fingerprint(Buffer.from(k.public, "base64")), createdAt, hosts, projects, lastUse: this.app.store.sshKeyUses.get(name)?.uses[0] };
  }

  /** Those a workspace has right now. A host that logins are kept off gets no keys either: root there could use them. */
  private held(w: Pick<WorkspaceConfig, "projectId" | "hostId">): StoredSshKey[] {
    if (this.app.store.hosts.get(w.hostId)?.logins === false) return [];
    return this.file.all().filter((k) => k.projects.includes(w.projectId));
  }

  /** What an agent hears about its own. */
  of(w: Pick<WorkspaceConfig, "projectId" | "hostId">): HeldSshKey[] {
    const held = this.held(w);
    const names = sshNames(held);
    return held.map((k) => {
      const as = k.hosts.flatMap((h) => { const name = sshNameFor(names, k.name, h); return name ? [[hostText(h), name]] : []; });
      return { name: k.name, ...(k.note ? { for: k.note } : {}), hosts: k.hosts.map(hostText), ...(as.length ? { as: Object.fromEntries(as) } : {}) };
    });
  }

  /** Where its keys lead, as rules of an allowlist: each host on that port and no other. */
  rules(w: Pick<WorkspaceConfig, "projectId" | "hostId">): string[] {
    return this.held(w).flatMap((k) => k.hosts.map((h) => `${h.host}:${h.port}`));
  }

  // ── Changing them ──────────────────────────────────────────────────────

  add(p: { name: string; note?: string }): SshKeyInfo {
    const made = this.file.make(p.name, p.note);
    this.app.changed();
    return this.info(made);
  }

  /** Lets a project's agents use it, or ends that. `without`: running agents of the project that don't have it all the same, and why. */
  async share(p: { name: string; projectId: string; on: boolean }): Promise<{ key: SshKeyInfo; without: { workspace: string; why: string }[] }> {
    const k = this.file.get(p.name);
    this.app.project(p.projectId);
    const others = k.projects.filter((id) => id !== p.projectId);
    const now = this.file.put({ ...k, projects: p.on ? [...others, p.projectId] : others });
    await this.spread([p.projectId]);
    const without = !p.on ? [] : this.app.workspaces.all().filter((w) => w.projectId === p.projectId && w.state === "running").flatMap((w) => {
      if (!this.held(w).length) return [{ workspace: w.name, why: "logins are kept off its host" }];
      return this.app.workspaces.link(w.id).hello?.sshKeys ? [] : [{ workspace: w.name, why: "it was started by an older Mindhead. Stop it and start it again" }];
    });
    return { key: this.info(now), without };
  }

  async delete(name: string): Promise<void> {
    const { projects } = this.file.get(name);
    this.file.delete(name);
    this.app.store.sshKeyUses.delete(name);
    await this.spread(projects);
  }

  forgetProject(id: string): void {
    for (const k of this.file.all()) if (k.projects.includes(id)) this.file.put({ ...k, projects: k.projects.filter((x) => x !== id) });
  }

  // ── The hosts a key is for ─────────────────────────────────────────────

  /** A host's own keys, for a person to compare: out of these lines, or else asked for on the network. Nothing is kept. */
  async lookAtHost(p: { host: string; port?: number; hostKeys?: string[] }): Promise<{ host: string; port: number; hostKeys: SshHostKey[] }> {
    const host = hostName(p.host);
    const port = portOf(p.port);
    return { host, port, hostKeys: p.hostKeys?.length ? hostKeys(p.hostKeys) : await scan(host, port) };
  }

  /** In place of what was there for this host and port. `hostKeys` are the lines the person agreed to. */
  async putHost(p: { name: string; host: string; port?: number; user?: string; hostKeys: string[] }): Promise<SshKeyInfo> {
    const k = this.file.get(p.name);
    const next: SshKeyHost = { host: hostName(p.host), port: portOf(p.port), user: userName(p.user), hostKeys: hostKeys(p.hostKeys) };
    const now = this.file.put({ ...k, hosts: [...k.hosts.filter((h) => h.host !== next.host || h.port !== next.port), next] });
    await this.spread(now.projects);
    return this.info(now);
  }

  async deleteHost(p: { name: string; host: string; port?: number }): Promise<SshKeyInfo> {
    const k = this.file.get(p.name);
    const host = hostName(p.host), port = portOf(p.port);
    const hosts = k.hosts.filter((h) => h.host !== host || h.port !== port);
    if (hosts.length === k.hosts.length) throw new Error(`${p.name} isn't for ${hostText({ host, port })}`);
    const now = this.file.put({ ...k, hosts });
    await this.spread(now.projects);
    return this.info(now);
  }

  // ── Workspaces ─────────────────────────────────────────────────────────

  /** Brings a workspace in line with what is here. */
  async give(id: string): Promise<void> {
    const link = this.app.workspaces.link(id);
    if (!link.hello?.sshKeys) return;
    const keys: GivenSshKey[] = this.held(this.app.workspaces.config(id)).map((k) => ({ name: k.name, publicKey: line(k), hosts: k.hosts }));
    await link.call("ssh.put", { by: this.app.logins.store.by, keys }, 20_000);
  }

  /** One that can't be reached hears of it when it can be. It can't use what it no longer has in the meantime. */
  private async spread(projects: string[], hostId?: string): Promise<void> {
    this.app.changed();
    const all = this.app.workspaces.all().filter((w) => w.state === "running" && (projects.includes(w.projectId) || w.hostId === hostId));
    await Promise.allSettled(all.flatMap((w) => [this.give(w.id), this.app.workspaces.regate(w.id)]));
  }

  /** What was changed while it was starting, or out of reach. Its gate is only made again for a key: that cuts what goes through it. */
  async catchUp(id: string): Promise<void> {
    const w = this.app.store.workspaces.get(id);
    if (!w) return;
    const regate = (this.app.store.settings.get(`gate-ssh:${id}`)?.value ?? "[]") !== JSON.stringify(this.rules(w));
    await Promise.allSettled([this.give(id), ...(regate ? [this.app.workspaces.regate(id)] : [])]);
  }

  /** Its gate is made with what its keys need now. */
  gated(w: Pick<WorkspaceConfig, "id" | "projectId" | "hostId">): void {
    this.app.store.settings.put({ id: `gate-ssh:${w.id}`, value: JSON.stringify(this.rules(w)) });
  }

  /** Whether logins may be used on this host was changed. */
  resend(hostId: string): void {
    void this.spread([], hostId);
  }

  // ── Using them ─────────────────────────────────────────────────────────

  /** A program in a workspace wants something signed. Gives back the signature as SSH writes it, in base64. */
  sign(workspaceId: string, p: { key?: unknown; data?: unknown }): { signature: string } {
    const w = this.app.workspaces.config(workspaceId);
    const k = this.held(w).find((x) => x.public === p.key);
    if (!k || w.archivedAt) throw new Error("this workspace has no such key");
    if (typeof p.data !== "string" || p.data.length > (MAX_DATA * 4) / 3 + 4) throw new Error("that is too much to sign");
    const secret = createPrivateKey({ key: Buffer.from(k.private, "base64"), format: "der", type: "pkcs8" });
    const signature = signatureBlob(sign(null, Buffer.from(p.data, "base64"), secret)).toString("base64");
    const uses = this.app.store.sshKeyUses.get(k.name)?.uses ?? [];
    this.app.store.sshKeyUses.put({ id: k.name, uses: [{ at: Date.now(), workspaceId, workspace: w.name }, ...uses].slice(0, USES) });
    this.app.changed();
    return { signature };
  }

  /** The last uses, newest first: of one key, or of all. */
  log(name?: string): ({ key: string } & SshKeyUse)[] {
    const keys = name === undefined ? this.file.all() : [this.file.get(name)];
    return keys.flatMap((k) => (this.app.store.sshKeyUses.get(k.name)?.uses ?? []).map((u) => ({ key: k.name, ...u }))).sort((a, b) => b.at - a.at);
  }
}

// ── What a person says about a host ──────────────────────────────────────

/** As the gate will see it, too: that takes addresses apart the same way. */
function hostName(text: string): string {
  const name = String(text ?? "").trim().replace(/^\[(.*)\]$/, "$1").replace(/\.$/, "");
  const v6 = isIP(name) === 6;
  // No patterns, options or lines of their own: this goes into ssh's configuration.
  if (!v6 && !/^[a-z0-9_]([a-z0-9._-]{0,251}[a-z0-9_])?$/i.test(name)) throw new Error(`"${name}" isn't a host name or an address`);
  try { return new URL(`http://${v6 ? `[${name}]` : name}`).hostname.replace(/^\[|\]$/g, ""); }
  catch { throw new Error(`"${name}" isn't a host name or an address`); }
}

function portOf(port: number | undefined): number {
  const n = port ?? 22;
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`"${port}" isn't a port`);
  return n;
}

function userName(user: string | undefined): string | undefined {
  if (!user) return undefined;
  if (!/^[a-z0-9_][a-z0-9_.@+-]{0,99}$/i.test(user)) throw new Error(`"${user}" isn't a user name`);
  return user;
}

/** Host keys out of lines as in known_hosts, or with only the type and the key. Whatever host a line names, it is for the one it's given for. */
export function hostKeys(lines: string[]): SshHostKey[] {
  const found = new Map<string, SshHostKey>();
  for (const text of lines.flatMap((l) => String(l).split("\n")).map((l) => l.trim())) {
    if (!text || text.startsWith("#")) continue;
    const words = text.split(/\s+/);
    const at = words.findIndex((w) => HOST_KEY.test(w));
    const [type, key] = [words[at], words[at + 1]];
    const blob = Buffer.from(key ?? "", "base64");
    if (text.startsWith("@") || at < 0 || at > 1 || !key || blob.toString("base64") !== key || typeIn(blob) !== type) throw new Error(`"${text.slice(0, 80)}" isn't a host's public key. It looks like: ssh-ed25519 AAAA...`);
    found.set(key, { type: type!, key, fingerprint: fingerprint(blob) });
  }
  if (!found.size) throw new Error("it needs the host's public key");
  return [...found.values()].sort((a, b) => a.type.localeCompare(b.type));
}

function typeIn(blob: Buffer): string | undefined {
  try { return new SshReader(blob).string().toString("latin1"); } catch { return undefined; }
}

async function scan(host: string, port: number): Promise<SshHostKey[]> {
  let proc;
  try { proc = Bun.spawn(["ssh-keyscan", "-T", "10", "-p", String(port), host], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 30_000 }); }
  catch { throw new Error("ssh-keyscan isn't installed on this machine. Give the host's keys yourself"); }
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  // It says which it is asking, too, and also one that has some of the keys can fail at others.
  const why = err.split("\n").filter((l) => l && !l.startsWith("#")).at(-1);
  if (!out.trim()) throw new Error(`${hostText({ host, port })} gave no host key${why ? `: ${why}` : ". Is the name right, and does an SSH server answer on that port?"}`);
  return hostKeys([out]);
}
