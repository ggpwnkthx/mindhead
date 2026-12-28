/** `mindhead ssh-key`: keys for agents that Mindhead makes and keeps. */

import type { Api, ApiMethod, ApiParams, ApiResult } from "../server/api.ts";
import type { AppState, ProjectConfig } from "../shared/types.ts";
import { hostText, type NotReached, type SshKeyInfo, STILL_REFUSED } from "../shared/ssh-keys.ts";

export interface SshKeyFlags {
  note?: string;
  port?: string;
  user?: string;
  project?: string;
  off?: boolean;
  yes?: boolean;
  "host-key"?: string[];
}

interface Tools {
  call<M extends ApiMethod & keyof Api>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>>;
  state(): Promise<AppState>;
  project(s: AppState): Promise<ProjectConfig>;
  table(rows: string[][]): void;
}

const USAGE = "mindhead ssh-key [new <name> | ls | show <name> | host <key> <host> | host rm <key> <host> | share <key> --project p [--off] | rm <name> | log [name]]";

/** Whatever the key opens is open to whatever the agent reads. */
const LIMITS = `Put this line where the agent has to log in. While you share the key, whatever it opens is
open to the agent, and to whatever the agent reads. So keep that small:
  - a git host: a deploy key for one repository, read-only if that is enough
  - a server: a user of its own with few rights, not yours and not root
  - in authorized_keys, "restrict" in front of the line takes away forwarding and terminals,
    and restrict,command="/path/to/deploy" leaves that one command`;

const when = (at: number) => new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const say = (list: NotReached[]) => { for (const w of list) console.log(`Not ${w.workspace}: ${w.why}.`); };
/** After a key was taken back. */
const untold = (failed: NotReached[]) => {
  if (!failed.length) return;
  console.log("That didn't get to all of them:");
  say(failed);
  console.log(`${STILL_REFUSED}.`);
};

export async function sshKey(args: string[], flags: SshKeyFlags, { call, state, project, table }: Tools): Promise<void> {
  const [what, name] = args;
  const known = (s: AppState, key: string): SshKeyInfo => {
    const found = s.sshKeys.find((k) => k.name === key);
    if (!found) throw new Error(`there is no SSH key "${key}"; there is: ${s.sshKeys.map((k) => k.name).join(", ") || "none"}`);
    return found;
  };
  const names = (s: AppState, k: SshKeyInfo) => k.projects.map((id) => s.projects.find((p) => p.id === id)?.name ?? id).join(", ");
  if (flags.port !== undefined && !/^\d+$/.test(flags.port)) throw new Error(`"${flags.port}" isn't a port`);
  const port = flags.port === undefined ? undefined : Number(flags.port);

  if (!what || what === "ls") {
    const s = await state();
    if (!s.sshKeys.length) return console.log("There are no SSH keys yet. Make one with: mindhead ssh-key new <name>");
    return table([["KEY", "WHAT FOR", "HOSTS", "PROJECTS", "LAST USED"], ...s.sshKeys.map((k) => [k.name, k.note ?? "-", k.hosts.map(hostText).join(", ") || "-", names(s, k) || "nobody", k.lastUse ? `${when(k.lastUse.at)} by ${k.lastUse.workspace}` : "never"])]);
  }
  if (what === "new" && name) {
    const k = await call("sshKey.add", { name, note: flags.note });
    console.log(`${k.publicKey}\n\n${LIMITS}\n`);
    return console.log(`Nobody has it yet. Next, say which host it is for, and who gets it:\n  mindhead ssh-key host ${k.name} <host> [--port n] [--user u]\n  mindhead ssh-key share ${k.name} --project <p>`);
  }
  if (what === "show" && name) {
    const k = known(await state(), name);
    console.log(k.publicKey);
    // Only for somebody who looks: the line alone can go into a file.
    if (process.stdout.isTTY) console.log(`\n${k.fingerprint}`);
    return;
  }
  if (what === "host" && name === "rm" && args.length === 4) {
    const k = known(await state(), args[2]!);
    // Without a port it is the usual one, or the only one there is.
    const there = k.hosts.filter((h) => h.host === args[3]!.toLowerCase());
    const at = port ?? (there.length === 1 ? there[0]!.port : undefined);
    if (at === undefined && there.length > 1) throw new Error(`${k.name} is for ${there.map(hostText).join(" and ")}: say which with --port`);
    const { failed } = await call("sshKey.host.delete", { name: k.name, host: args[3]!, port: at });
    console.log(`${k.name} isn't for ${args[3]} any more. It still opens it, if its public half is there.`);
    if (failed.length) console.log("Not every agent's workspace follows yet:");
    return say(failed);
  }
  if (what === "host" && args.length === 3) {
    const k = known(await state(), name!);
    const piped = flags["host-key"] || process.stdin.isTTY ? "" : (await Bun.stdin.text()).trim();
    const lines = flags["host-key"] ?? (piped ? [piped] : undefined);
    const found = await call("sshKey.host.look", { host: args[2]!, port, hostKeys: lines });
    const at = hostText({ host: found.host, port: found.port, user: flags.user });
    console.log(`${lines ? "The keys you gave for" : "What answers at"} ${at} ${lines ? "are" : "has these keys"}:`);
    for (const h of found.hostKeys) console.log(`  ${h.fingerprint}  ${h.type}`);
    console.log("Compare them with what the service itself says, on its web page or on its console. If none is the\nsame, something else may be answering in its place.");
    if (!flags.yes) {
      if (!process.stdin.isTTY) throw new Error("nothing was kept. Compare the fingerprints, then run this again with --yes");
      if (!/^y(es)?$/i.test(prompt("Are they right? [y/N]")?.trim() ?? "")) return console.log("Nothing was kept.");
    }
    const { without, failed } = await call("sshKey.host.put", { name: k.name, host: found.host, port: found.port, user: flags.user, hostKeys: found.hostKeys.map((h) => `${h.type} ${h.key}`) });
    if (!without.length && !failed.length) return console.log(`${k.name} is for ${at}. Agents that have it know the host, and one with an allowlist can reach it on that port.`);
    console.log(`${k.name} is for ${at}, but not every agent that should have it can use it there yet.`);
    return say([...without, ...failed]);
  }
  if (what === "share" && name) {
    if (!flags.project) throw new Error("mindhead ssh-key share <key> --project <p> [--off]");
    const s = await state();
    const k = known(s, name);
    const p = await project(s);
    const { without, failed } = await call("sshKey.share", { name: k.name, projectId: p.id, on: !flags.off });
    if (flags.off) {
      console.log(`Agents of ${p.name} can't use ${k.name} any more. A connection that is open already can last until it ends, or until you stop the agent.`);
      return untold(failed);
    }
    if (!without.length && !failed.length) return console.log(`Every agent of ${p.name} can use ${k.name} now, its orchestrator too. They find it with "mindhead ssh-keys".`);
    console.log(`${k.name} is shared with ${p.name}, but not every agent can use it yet. Those that can find it with "mindhead ssh-keys".`);
    return say([...without, ...failed]);
  }
  if (what === "rm" && name) {
    const { failed } = await call("sshKey.delete", { name: known(await state(), name).name });
    console.log(`${name} is gone, and nobody can use it any more. Remove its public half where you put it, too.`);
    return untold(failed);
  }
  if (what === "log") {
    const uses = await call("sshKey.log", { name });
    if (!uses.length) return console.log("Not used yet.");
    return table([["WHEN", "KEY", "WORKSPACE"], ...uses.map((u) => [when(u.at), u.key, u.workspace])]);
  }
  throw new Error(USAGE);
}
