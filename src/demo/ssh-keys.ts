/** The demo's SSH keys: one that a project has, and one that nobody has. There are no private halves here at all. */

import { hostKeys } from "../core/ssh-keys.ts";
import { hostText, type NotReached, type SshHostKey, type SshKeyInfo, type SshKeyUse, UNREACHED } from "../shared/ssh-keys.ts";
import { ED25519, fingerprint, publicBlob } from "../shared/ssh-wire.ts";
import type { DemoApi } from "./api.ts";
import type { DemoBackend } from "./backend.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Looks like a public key, and is the same for the same seed. */
const blob = (seed: string) => publicBlob(new Bun.CryptoHasher("sha256").update(seed).digest());
const hostKey = (seed: string): SshHostKey => ({ type: ED25519, key: blob(seed).toString("base64"), fingerprint: fingerprint(blob(seed)) });
const key = (name: string, more: Omit<SshKeyInfo, "name" | "publicKey" | "fingerprint">): SshKeyInfo => ({
  name, publicKey: `${ED25519} ${blob(`key ${name}`).toString("base64")} mindhead:${name}`, fingerprint: fingerprint(blob(`key ${name}`)), ...more,
});

export function demoSshKeys(now: number): SshKeyInfo[] {
  return [
    key("deploy-shop", {
      note: "Push release tags, and run the deploy script on the staging server", createdAt: now - 12 * DAY, projects: ["p_shop"],
      hosts: [{ host: "github.com", port: 22, user: "git", hostKeys: [hostKey("github")] }, { host: "staging.example.com", port: 2222, user: "deploy", hostKeys: [hostKey("staging")] }],
      lastUse: { at: now - 4 * MIN, workspaceId: "w_checkout", workspace: "checkout" },
    }),
    key("read-only-reports-from-the-old-server", { createdAt: now - 2 * HOUR, projects: [], hosts: [] }),
  ];
}

type SshMethods = Extract<keyof DemoApi, `sshKey.${string}`>;

export function demoSshApi(demo: DemoBackend): Pick<DemoApi, SshMethods> {
  const uses = new Map<string, SshKeyUse[]>();
  const known = (name: string) => {
    const found = demo.state().sshKeys.find((k) => k.name === name);
    if (!found) throw new Error(`there is no SSH key "${name}"`);
    return found;
  };
  /** The record, made up backwards from the last use the first time it is asked for. */
  const usesOf = (k: SshKeyInfo): SshKeyUse[] => {
    const last = k.lastUse;
    if (!uses.has(k.name)) uses.set(k.name, !last ? [] : [last, { ...last, at: last.at - 3 * HOUR }, { at: last.at - 2 * DAY, workspaceId: "w_gone", workspace: "release-notes" }]);
    return uses.get(k.name)!;
  };
  const address = (host: string) => host.trim().toLowerCase();
  const change = demo.change.bind(demo);
  /** One that can't be reached hears of nothing. */
  const failed = (projects: string[]): NotReached[] => demo.state().workspaces.filter((w) => projects.includes(w.projectId) && w.state === "unreachable").map((w) => ({ workspace: w.name, why: UNREACHED }));
  return {
    "sshKey.add": ({ name, note }) => change((s) => {
      if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name)) throw new Error(`"${name}" can't be a key's name: use lower-case letters, digits and dashes, 40 at most`);
      if (s.sshKeys.some((k) => k.name === name)) throw new Error(`there is an SSH key "${name}" already`);
      const made = key(name, { note, createdAt: Date.now(), hosts: [], projects: [] });
      s.sshKeys.push(made);
      s.sshKeys.sort((a, b) => a.name.localeCompare(b.name));
      return made;
    }),
    "sshKey.share": ({ name, projectId, on }) => change(() => {
      const k = known(name);
      k.projects = [...k.projects.filter((id) => id !== projectId), ...(on ? [projectId] : [])];
      return { key: k, without: [], failed: failed([projectId]) };
    }),
    "sshKey.delete": ({ name }) => change((s) => {
      const { projects } = known(name);
      uses.delete(name);
      s.sshKeys = s.sshKeys.filter((k) => k.name !== name);
      return { failed: failed(projects) };
    }),
    // Nothing is asked on a network. A name that ends in .invalid doesn't answer.
    "sshKey.host.look": ({ host, port = 22, hostKeys: lines }) => {
      const name = address(host);
      if (lines?.length) return { host: name, port, hostKeys: hostKeys(lines) };
      if (name.endsWith(".invalid")) throw new Error(`${hostText({ host: name, port })} gave no host key. Is the name right, and does an SSH server answer on that port?`);
      return { host: name, port, hostKeys: [hostKey(name === "github.com" ? "github" : `${name}:${port}`)] };
    },
    "sshKey.host.put": ({ name, host, port = 22, user, hostKeys: lines }) => change(() => {
      const k = known(name);
      k.hosts = [...k.hosts.filter((h) => h.host !== address(host) || h.port !== port), { host: address(host), port, user, hostKeys: hostKeys(lines) }];
      return { key: k, without: [], failed: failed(k.projects) };
    }),
    "sshKey.host.delete": ({ name, host, port = 22 }) => change(() => {
      const k = known(name);
      k.hosts = k.hosts.filter((h) => h.host !== address(host) || h.port !== port);
      return { key: k, without: [], failed: failed(k.projects) };
    }),
    "sshKey.log": ({ name }) => (name === undefined ? demo.state().sshKeys : [known(name)]).flatMap((k) => usesOf(k).map((u) => ({ key: k.name, ...u }))).sort((a, b) => b.at - a.at),
  };
}
