/** SSH keys that a person makes in Mindhead and shares with a project's agents; see core/ssh-keys.ts. */

/** One of a host's own public keys, for known_hosts. */
export interface SshHostKey {
  /** "ssh-ed25519" */
  type: string;
  /** In base64, as in known_hosts. */
  key: string;
  /** "SHA256:..." */
  fingerprint: string;
}

/** Where a key is for. A key has one entry for each host and port. */
export interface SshKeyHost {
  /** A name or an address, in lower case. */
  host: string;
  port: number;
  /** Whom to log in as. */
  user?: string;
  hostKeys: SshHostKey[];
}

export interface SshKeyUse {
  at: number;
  workspaceId: string;
  /** Its name then. The workspace may be gone. */
  workspace: string;
}

/** A key as everybody may see it. The private half never leaves the controller. */
export interface SshKeyInfo {
  name: string;
  /** What it is for. */
  note?: string;
  /** The line for authorized_keys: "ssh-ed25519 AAAA... mindhead:<name>". */
  publicKey: string;
  fingerprint: string;
  createdAt: number;
  hosts: SshKeyHost[];
  /** Whose agents have it, by id. */
  projects: string[];
  lastUse?: SshKeyUse;
}

/** An agent that something about a key didn't get to, and why. */
export interface NotReached { workspace: string; why: string }

/** What became of a change. `without`: running agents that can't use the key, whatever is tried. `failed`: ones that the change didn't get to yet. */
export interface SshKeyChange { key: SshKeyInfo; without: NotReached[]; failed: NotReached[] }

/** Said when a key was taken back and some couldn't be told. */
export const STILL_REFUSED = "They can't use the key all the same: Mindhead refuses to sign with it for them";

export const UNREACHED = "it can't be reached right now. It catches up when it can";

/** A key as a workspace is given it. */
export type GivenSshKey = Pick<SshKeyInfo, "name" | "publicKey" | "hosts">;

/** A key as an agent hears of it, from `mindhead status` and `mindhead ssh-keys`. */
export interface HeldSshKey {
  name: string;
  for?: string;
  /** "deploy@example.com:22" */
  hosts: string[];
  /** For those of `hosts` where plain `ssh <host>` isn't the way to use this key: the name to give ssh instead. */
  as?: Record<string, string>;
}

const bracketed = (host: string) => (host.includes(":") ? `[${host}]` : host);

/** "deploy@example.com:22" */
export const hostText = (h: Pick<SshKeyHost, "host" | "port" | "user">): string => `${h.user ? `${h.user}@` : ""}${bracketed(h.host)}:${h.port}`;

/**
 * What ssh is told about one `Host`. An endpoint is host, port and user
 * together, as the person named it. The names are:
 *
 * - `<host>`: one endpoint of that host, the one on port 22 if there is one,
 *   else the first named, with only the keys of that endpoint.
 * - `<host>-<key>`: the endpoint of that host that the key is for, with that
 *   key alone. It is there whether or not there is a second key, so that what
 *   was saved under it, like a git remote, goes on working. A key for several
 *   ports of one host has it for the one on port 22, else the first named.
 *   Where the same text could mean two things (host "a-b" and key "c", host
 *   "a" and key "b-c"), neither has it.
 * - `<host>+<key>+<port>`: the same for each port, and never ambiguous,
 *   because neither a host nor a key has a "+" in its name.
 */
export interface SshName {
  /** What `Host` says: every name for the same settings. */
  names: string[];
  host: string;
  port: number;
  user?: string;
  keys: string[];
}

type Named = Pick<SshKeyInfo, "name" | "hosts">;

export function sshNames(keys: Named[]): SshName[] {
  const entries = keys.flatMap((k) => k.hosts.map(({ host, port, user }) => ({ key: k.name, host, port, user })));
  const hosts = [...new Set(entries.map((e) => e.host))];
  const plain = hosts.map((host): SshName => {
    const of = entries.filter((e) => e.host === host);
    const { port, user } = of.find((e) => e.port === 22) ?? of[0]!;
    return { names: [host], host, port, user, keys: [...new Set(of.filter((e) => e.port === port && e.user === user).map((e) => e.key))] };
  });
  // By host and key: the entry that `<host>-<key>` stands for.
  const main = new Map<string, (typeof entries)[number]>();
  for (const e of entries) {
    const at = `${e.host} ${e.key}`;
    if (!main.has(at) || e.port === 22) main.set(at, e);
  }
  const short = [...main.values()].map((e) => `${e.host}-${e.key}`);
  const taken = new Set([...hosts, ...short.filter((name, i) => short.indexOf(name) !== i)]);
  return [
    ...plain,
    ...entries.map((e): SshName => {
      const name = `${e.host}-${e.key}`;
      return { names: [...(main.get(`${e.host} ${e.key}`) === e && !taken.has(name) ? [name] : []), `${e.host}+${e.key}+${e.port}`], host: e.host, port: e.port, user: e.user, keys: [e.key] };
    }),
  ];
}

/** The name to give ssh for this key at this place, if it isn't just the host's. `names`: of all the keys there are. */
export function sshNameFor(names: SshName[], key: string, h: Pick<SshKeyHost, "host" | "port">): string | undefined {
  const plain = names.find((n) => n.names[0] === h.host);
  const own = names.find((n) => n !== plain && n.host === h.host && n.port === h.port && n.keys[0] === key);
  // With a second key there, the host may take the other one first: a git host does, and then it is for another repository.
  return plain?.port === h.port && plain.keys.length === 1 && plain.keys[0] === key ? undefined : own?.names[0];
}
