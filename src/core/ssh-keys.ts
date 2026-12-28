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
import { chmodSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { withoutControls } from "../shared/plain.ts";
import { type GivenSshKey, type HeldSshKey, hostText, type SshHostKey, type SshKeyHost, type NotReached, type SshKeyChange, type SshKeyInfo, type SshKeyUse, sshNameFor, sshNames, UNREACHED } from "../shared/ssh-keys.ts";
import { ED25519, fingerprint, publicBlob, signatureBlob, SshReader } from "../shared/ssh-wire.ts";
import type { Workspace, WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import type { Hello } from "./link.ts";
import { paths } from "./paths.ts";
import { plain } from "./untrusted.ts";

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
  private data: Record<string, StoredSshKey>;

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
    this.save({ ...this.data, [key.name]: key });
    return key;
  }

  delete(name: string): void {
    this.get(name);
    const { [name]: _gone, ...rest } = this.data;
    this.save(rest);
  }

  /** Only what is in the file counts. If it can't be written, all stays as it was. */
  private save(next: Record<string, StoredSshKey>): void {
    const temp = `${this.file}.new`;
    try {
      writeFileSync(temp, JSON.stringify(next, null, 2), { mode: 0o600 });
      chmodSync(temp, 0o600);
      renameSync(temp, this.file);
    } catch (err) {
      // There are private halves in it.
      try { rmSync(temp, { force: true }); } catch { /* what went wrong first is what to hear of */ }
      throw err;
    }
    this.data = next;
  }
}

const line = (k: StoredSshKey) => `${ED25519} ${k.public} mindhead:${k.name}`;

const OFF = "logins are kept off its host";
const TOO_OLD = "it was started by an older Mindhead. Stop it and start it again";
const LATER = "It catches up when its link is back, or when you stop it and start it again";
const reason = (err: unknown) => plain(err instanceof Error ? err.message : String(err), 200).replace(/\s+/g, " ").trim().replace(/\.$/, "") || "no reason was given";
const missing = (told?: string, gate?: string) => {
  const both = [told && `it couldn't be told: ${told}`, gate && `its network couldn't be changed: ${gate}`].filter(Boolean);
  return both.length ? `${both.join(", and ")}. ${LATER}` : undefined;
};

export class SshKeys {
  private readonly file = new SshKeyFile();
  /** What the last try to bring a workspace in line didn't get done, by its id. `n` counts the tries: an earlier one may end later. */
  private readonly tries = new Map<string, { n: number; told?: string; gate?: string }>();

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

  /** Lets a project's agents use it, or ends that. */
  async share(p: { name: string; projectId: string; on: boolean }): Promise<SshKeyChange> {
    const k = this.file.get(p.name);
    this.app.project(p.projectId);
    const others = k.projects.filter((id) => id !== p.projectId);
    const now = this.file.put({ ...k, projects: p.on ? [...others, p.projectId] : others });
    return this.reached(now, await this.spread([p.projectId]), p.on ? [p.projectId] : []);
  }

  /** `failed`: ones that couldn't be told. They can't use it either. */
  async delete(name: string): Promise<Pick<SshKeyChange, "failed">> {
    const { projects } = this.file.get(name);
    this.file.delete(name);
    this.app.store.sshKeyUses.delete(name);
    return { failed: await this.spread(projects) };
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
  async putHost(p: { name: string; host: string; port?: number; user?: string; hostKeys: string[] }): Promise<SshKeyChange> {
    const k = this.file.get(p.name);
    const next: SshKeyHost = { host: hostName(p.host), port: portOf(p.port), user: userName(p.user), hostKeys: hostKeys(p.hostKeys) };
    const now = this.file.put({ ...k, hosts: [...k.hosts.filter((h) => h.host !== next.host || h.port !== next.port), next] });
    return this.reached(now, await this.spread(now.projects), now.projects);
  }

  async deleteHost(p: { name: string; host: string; port?: number }): Promise<SshKeyChange> {
    const k = this.file.get(p.name);
    const host = hostName(p.host), port = portOf(p.port);
    const hosts = k.hosts.filter((h) => h.host !== host || h.port !== port);
    if (hosts.length === k.hosts.length) throw new Error(`${p.name} isn't for ${hostText({ host, port })}`);
    const now = this.file.put({ ...k, hosts });
    return this.reached(now, await this.spread(now.projects), []);
  }

  // ── Workspaces ─────────────────────────────────────────────────────────

  /** Brings a workspace in line with what is here. */
  async give(id: string): Promise<void> {
    const link = this.app.workspaces.link(id);
    if (!link.hello) throw new Error("it doesn't answer");
    if (!link.hello.sshKeys) return;
    const keys: GivenSshKey[] = this.held(this.app.workspaces.config(id)).map((k) => ({ name: k.name, publicKey: line(k), hosts: k.hosts }));
    await link.call("ssh.put", { by: this.app.logins.store.by, keys }, 20_000);
  }

  /** What can never work as things are, however often it is tried. */
  private barred(w: Pick<WorkspaceConfig, "hostId">, hello: Pick<Hello, "sshKeys"> | undefined): string | undefined {
    if (this.app.store.hosts.get(w.hostId)?.logins === false) return OFF;
    return hello && !hello.sshKeys ? TOO_OLD : undefined;
  }

  private hello(id: string): Pick<Hello, "sshKeys"> | undefined {
    try { return this.app.workspaces.link(id).hello; } catch { return undefined; }
  }

  /** `having`: the projects whose agents are meant to use it now. */
  private reached(k: StoredSshKey, failed: NotReached[], having: string[]): SshKeyChange {
    const without = this.app.workspaces.all().filter((w) => w.state === "running" && having.includes(w.projectId)).flatMap((w) => {
      const why = this.barred(w, this.hello(w.id));
      return why ? [{ workspace: w.name, why }] : [];
    });
    return { key: this.info(k), without, failed };
  }

  /** What is in the way of using its project's keys in a workspace, for the window. */
  why(w: WorkspaceConfig, state: Workspace["state"], hello: Pick<Hello, "sshKeys"> | undefined): string | undefined {
    if (!this.file.all().some((k) => k.projects.includes(w.projectId))) return undefined;
    const barred = this.barred(w, hello);
    if (barred) return barred;
    if (state === "unreachable") return UNREACHED;
    return state === "running" ? this.missed(w) : undefined;
  }

  /** Of the last try. Its gate may have been made since for another reason, a login say. */
  private missed(w: WorkspaceConfig): string | undefined {
    const { told, gate } = this.tries.get(w.id) ?? {};
    return missing(told, gate && this.app.workspaces.gateBehind(w) ? gate : undefined);
  }

  /** Tells a workspace and has its gate made again if need be. Gives back what didn't work, and keeps it for the window. */
  private async bring(id: string, regate: boolean): Promise<string | undefined> {
    const n = (this.tries.get(id)?.n ?? 0) + 1;
    this.tries.set(id, { ...this.tries.get(id), n });
    const [told, gate] = (await Promise.allSettled([this.give(id), regate ? this.app.workspaces.regate(id) : undefined])).map((r) => (r.status === "rejected" ? reason(r.reason) : undefined));
    const last = this.tries.get(id)?.n;
    // Removed in the meantime.
    if (last === undefined) return undefined;
    if (last === n) {
      this.tries.set(id, { n, told, gate });
      this.app.changed();
    }
    return missing(told, gate);
  }

  /** Gives back those that it didn't get to. They hear of it when they can be reached, and can't use what they no longer have in the meantime. */
  private async spread(projects: string[], hostId?: string): Promise<NotReached[]> {
    this.app.changed();
    const all = this.app.workspaces.all().filter((w) => projects.includes(w.projectId) || w.hostId === hostId);
    const failed = await Promise.all(all.map(async (w) => {
      // On a host that logins are kept off it never had any.
      if (w.state === "unreachable") return this.app.store.hosts.get(w.hostId)?.logins === false ? undefined : UNREACHED;
      return w.state === "running" ? this.bring(w.id, true) : undefined;
    }));
    return all.flatMap((w, i) => (failed[i] ? [{ workspace: w.name, why: failed[i] }] : []));
  }

  /** What was changed while it was starting, or out of reach, or didn't work then. Its gate is only made again for a key: that cuts what goes through it. */
  async catchUp(id: string): Promise<void> {
    const w = this.app.store.workspaces.get(id);
    if (!w) return;
    // Nothing is said about one from before there were keys. One whose gate failed has "" there, which is no list.
    await this.bring(id, (this.app.store.settings.get(`gate-ssh:${id}`)?.value ?? "[]") !== JSON.stringify(this.rules(w)));
  }

  forgetWorkspace(id: string): void {
    this.tries.delete(id);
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
