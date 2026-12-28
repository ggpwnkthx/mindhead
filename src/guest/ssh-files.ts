/**
 * What makes `ssh`, and all that runs it, use the keys of a workspace by
 * themselves: the public halves in ~/.ssh/mindhead, which is Mindhead's alone,
 * and a part of its own in ~/.ssh/config and ~/.ssh/known_hosts. All else in
 * ~/.ssh is the agent's, and is neither written nor removed.
 */

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type GivenSshKey, sshNames } from "../shared/ssh-keys.ts";

const BEGIN = "# >>> mindhead: the SSH keys you were given. Mindhead writes this part anew";
const END = "# <<< mindhead";
/** In ~/.ssh: where the public halves are. */
const OWN = "mindhead";
const BLOCK = new RegExp(`^${BEGIN}\\n[\\s\\S]*?^${END}\\n?`, "gm");

/** The text with these lines as Mindhead's part, at its top, where ssh looks first. Without lines there is none. */
export function withPart(text: string, lines: string[]): string {
  const own = text.replace(BLOCK, "");
  return lines.length ? `${[BEGIN, ...lines, END].join("\n")}\n${own}` : own;
}

/** `files`: where each key's public half is, by its name. What the names are: see `SshName`. */
export function configLines(keys: GivenSshKey[], files: Map<string, string>, opts: { socket: string; proxied: boolean }): string[] {
  const names = sshNames(keys);
  if (!names.length) return [];
  return [
    ...names.flatMap((n) => {
      const identities = n.keys.flatMap((key) => files.get(key) ?? []);
      return [
        `Host ${n.names.join(" ")}`,
        ...(n.names[0] === n.host ? [] : [`  HostName ${n.host}`]),
        `  Port ${n.port}`,
        ...(n.user ? [`  User ${n.user}`] : []),
        ...identities.map((file) => `  IdentityFile ${file}`),
        // Without a public half to name, ssh has to try what the socket has.
        ...(identities.length ? ["  IdentitiesOnly yes"] : []),
        `  IdentityAgent ${opts.socket}`,
        // A person said which keys the host has.
        "  StrictHostKeyChecking yes",
        "  UpdateHostKeys no",
        ...(opts.proxied ? ["  ProxyCommand /opt/mindhead/bin/mindhead ssh-proxy %h %p"] : []),
      ];
    }),
    // What follows is the agent's, and not only for the last of these hosts.
    "Host *",
  ];
}

/** ssh looks a host up by its `HostName` and port, whatever name it was called by. */
export function knownHostsLines(keys: GivenSshKey[]): string[] {
  return [...new Set(keys.flatMap((k) => k.hosts.flatMap((h) => h.hostKeys.map(({ type, key }) => `${h.port === 22 ? h.host : `[${h.host}]:${h.port}`} ${type} ${key}`))))];
}

/**
 * Brings ~/.ssh in line with these keys. What can't be done is logged and left:
 * the keys are on the agent's socket either way.
 */
export function arrange(home: string, keys: GivenSshKey[], opts: { socket: string; proxied: boolean }): void {
  const dir = join(home, ".ssh");
  if (!keys.length && !existsSync(dir)) return;
  attempt(dir, () => mkdirSync(dir, { recursive: true, mode: 0o700 }));
  const own = join(dir, OWN);
  const config = join(dir, "config");
  if (!kind(own)) attempt(dir, () => tidyEarlier(dir, keys, read(config) ?? ""));
  const files = publicHalves(own, keys);
  part(config, configLines(keys, files, opts));
  part(join(dir, "known_hosts"), knownHostsLines(keys));
}

/** Writes them into Mindhead's directory and clears out the others. Gives back where each is. */
function publicHalves(own: string, keys: GivenSshKey[]): Map<string, string> {
  const files = new Map<string, string>();
  attempt(own, () => {
    if (!kind(own)) {
      if (!keys.length) return;
      mkdirSync(own, { mode: 0o700 });
    }
    // A link would lead to files that aren't Mindhead's.
    if (kind(own) !== "directory") throw new Error("it isn't a directory");
    for (const k of keys) {
      const file = join(own, `${k.name}.pub`);
      attempt(file, () => {
        replace(file, `${k.publicKey}\n`, 0o600);
        files.set(k.name, file);
      });
    }
    for (const name of readdirSync(own)) if (name.endsWith(".pub") && !keys.some((k) => name === `${k.name}.pub`)) rmSync(join(own, name), { force: true });
  });
  return files;
}

/**
 * Before there was a directory for them, the public halves were ~/.ssh/<name>.pub
 * or mindhead-<name>.pub, next to the agent's own files. One is only removed
 * when it is surely Mindhead's: it is the very line of a key of that name, or
 * it has the form of one and Mindhead's part of the config names it.
 */
function tidyEarlier(dir: string, keys: GivenSshKey[], config: string): void {
  const named = new Set((config.match(BLOCK) ?? []).join("").split("\n").flatMap((l) => /^ {2}IdentityFile (.+)$/.exec(l)?.[1] ?? []));
  for (const file of readdirSync(dir)) {
    const path = join(dir, file);
    if (!file.endsWith(".pub") || kind(path) !== "file") continue;
    const names = [file.slice(0, -4), ...(file.startsWith("mindhead-") ? [file.slice(9, -4)] : [])];
    attempt(path, () => {
      const text = read(path);
      if (names.some((name) => keys.some((k) => k.name === name && text === `${k.publicKey}\n`) || (named.has(path) && /^ssh-ed25519 [A-Za-z0-9+/=]+ (\S+)\n$/.exec(text ?? "")?.[1] === `mindhead:${name}`))) rmSync(path);
    });
  }
}

function attempt(path: string, what: () => unknown): void {
  try { what(); }
  catch (err) { console.warn(`ssh keys: ${path} is left as it is: ${(err as Error).message}`); }
}

/** What is there, a link not followed. */
function kind(path: string): "file" | "directory" | "other" | undefined {
  try {
    const s = lstatSync(path);
    return s.isFile() ? "file" : s.isDirectory() ? "directory" : "other";
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    return "other";
  }
}

/**
 * Nothing if there is no such file. Any other failure is thrown: what can't be
 * read isn't empty. Byte for byte, so that the agent's lines stay as they are.
 */
function read(path: string): string | undefined {
  try { return readFileSync(path, "latin1"); }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

/** Puts Mindhead's part into a file of the agent's. A link stays a link. */
function part(path: string, lines: string[]): void {
  attempt(path, () => {
    const before = read(path);
    const now = withPart(before ?? "", lines);
    if (now === (before ?? "")) return;
    const link = kind(path) === "other";
    // Where a link leads nowhere this throws, and the link stays.
    const target = link || before !== undefined ? realpathSync(path) : path;
    if (!now && !link) return rmSync(target);
    replace(target, now, before === undefined ? 0o600 : statSync(target).mode & 0o777);
  });
}

/** By renaming a finished file into place, so that nobody reads half of one. */
function replace(path: string, text: string, mode: number): void {
  const temp = join(dirname(path), `.mindhead-${process.pid}`);
  writeFileSync(temp, text, { mode, encoding: "latin1" });
  renameSync(temp, path);
}
