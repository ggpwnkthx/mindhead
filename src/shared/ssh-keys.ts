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
}

const bracketed = (host: string) => (host.includes(":") ? `[${host}]` : host);

/** "deploy@example.com:22" */
export const hostText = (h: Pick<SshKeyHost, "host" | "port" | "user">): string => `${h.user ? `${h.user}@` : ""}${bracketed(h.host)}:${h.port}`;
