/**
 * What makes `ssh`, and all that runs it, use the keys of a workspace by
 * themselves: the public halves in ~/.ssh, and a part of Mindhead's own in
 * ~/.ssh/config and ~/.ssh/known_hosts. The rest of those files is the
 * agent's, and stays as it is.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { GivenSshKey } from "../shared/ssh-keys.ts";

const BEGIN = "# >>> mindhead: the SSH keys you were given. Mindhead writes this part anew";
const END = "# <<< mindhead";
const BLOCK = new RegExp(`^${BEGIN}\\n[\\s\\S]*?^${END}\\n?`, "gm");

/** The text with these lines as Mindhead's part, at its top, where ssh looks first. Without lines there is none. */
export function withPart(text: string, lines: string[]): string {
  const own = text.replace(BLOCK, "");
  return lines.length ? `${[BEGIN, ...lines, END].join("\n")}\n${own}` : own;
}

interface Use { key: string; port: number; user?: string }

/** `files`: where each key's public half is, by its name. */
export function configLines(keys: GivenSshKey[], files: Map<string, string>, opts: { socket: string; proxied: boolean }): string[] {
  const hosts = new Map<string, Use[]>();
  for (const k of keys) for (const h of k.hosts) hosts.set(h.host, [...(hosts.get(h.host) ?? []), { key: k.name, port: h.port, user: h.user }]);
  if (!hosts.size) return [];
  const block = (name: string, host: string, uses: Use[]) => {
    const user = uses.find((u) => u.user)?.user;
    return [
      `Host ${name}`,
      ...(name === host ? [] : [`  HostName ${host}`]),
      `  Port ${uses[0]!.port}`,
      ...(user ? [`  User ${user}`] : []),
      ...[...new Set(uses.map((u) => u.key))].map((key) => `  IdentityFile ${files.get(key)}`),
      "  IdentitiesOnly yes",
      `  IdentityAgent ${opts.socket}`,
      // A person said which keys the host has.
      "  StrictHostKeyChecking yes",
      "  UpdateHostKeys no",
      ...(opts.proxied ? ["  ProxyCommand /opt/mindhead/bin/mindhead ssh-proxy %h %p"] : []),
    ];
  };
  return [
    ...[...hosts].flatMap(([host, uses]) => [
      ...block(host, host, uses),
      // A git host takes the first key it knows, even if that is for another repository. By these names there is one each.
      ...(new Set(uses.map((u) => u.key)).size > 1 ? [...new Set(uses.map((u) => u.key))].flatMap((key) => block(`${host}-${key}`, host, uses.filter((u) => u.key === key))) : []),
    ]),
    // What follows is the agent's, and not only for the last of these hosts.
    "Host *",
  ];
}

export function knownHostsLines(keys: GivenSshKey[]): string[] {
  return [...new Set(keys.flatMap((k) => k.hosts.flatMap((h) => h.hostKeys.map(({ type, key }) => `${h.port === 22 ? h.host : `[${h.host}]:${h.port}`} ${type} ${key}`))))];
}

/** Brings ~/.ssh in line with these keys. */
export function arrange(home: string, keys: GivenSshKey[], opts: { socket: string; proxied: boolean }): void {
  const dir = join(home, ".ssh");
  if (!keys.length && !existsSync(dir)) return;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = new Map<string, string>();
  for (const k of keys) {
    // A file that the agent has under this name is its own.
    const file = [`${k.name}.pub`, `mindhead-${k.name}.pub`].map((name) => join(dir, name)).find((path) => !existsSync(path) || isOurs(path)) ?? join(dir, `mindhead-${k.name}.pub`);
    write(file, `${k.publicKey}\n`);
    files.set(k.name, file);
  }
  const wanted = new Set(files.values());
  for (const name of readdirSync(dir)) if (name.endsWith(".pub") && !wanted.has(join(dir, name)) && isOurs(join(dir, name))) rmSync(join(dir, name), { force: true });
  part(join(dir, "config"), configLines(keys, files, opts));
  part(join(dir, "known_hosts"), knownHostsLines(keys));
}

const read = (path: string) => { try { return readFileSync(path, "utf8"); } catch { return ""; } };

const isOurs = (path: string) => /^ssh-ed25519 \S+ mindhead:[a-z0-9-]+\n?$/.test(read(path));

function part(path: string, lines: string[]): void {
  const before = read(path);
  const now = withPart(before, lines);
  if (now === before) return;
  if (now) write(path, now);
  else rmSync(path, { force: true });
}

/** By renaming a finished file into place, so that nobody reads half of one. A link stays a link. */
function write(path: string, text: string): void {
  let mode = 0o600;
  try {
    path = realpathSync(path);
    mode = statSync(path).mode & 0o777;
  } catch { /* it isn't there yet */ }
  const temp = join(dirname(path), `.mindhead-${process.pid}`);
  writeFileSync(temp, text, { mode });
  renameSync(temp, path);
}
