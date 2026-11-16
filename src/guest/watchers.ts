/** Which ports something listens on, and what that is. */

import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import type { ListeningPort } from "../shared/types.ts";

const LISTEN = "0A";
/** The nested engine's API, which is ours. */
const HIDDEN = new Set([2375]);

export function listeningPorts(read = (path: string) => readFileSync(path, "utf8"), who: (inodes: string[]) => Map<string, string> = owners): ListeningPort[] {
  const ports = new Map<number, { loopback: boolean; inode: string }>();
  for (const path of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let text: string;
    try { text = read(path); } catch { continue; }
    for (const line of text.split("\n").slice(1)) {
      const [, local, , state, , , , , , inode = ""] = line.trim().split(/\s+/);
      if (state !== LISTEN || !local) continue;
      const [address = "", hex = ""] = local.split(":");
      const port = Number.parseInt(hex, 16);
      // 127.0.0.11 is Docker's name server. Addresses are little-endian here.
      if (HIDDEN.has(port) || address === "0B00007F") continue;
      const loopback = address.endsWith("7F") || address === "00000000000000000000000001000000";
      ports.set(port, { loopback: (ports.get(port)?.loopback ?? true) && loopback, inode });
    }
  }
  const names = who([...ports.values()].map((p) => p.inode));
  return [...ports].map(([port, { loopback, inode }]) => ({ port, loopback, by: names.get(inode) || undefined })).sort((a, b) => a.port - b.port);
}

const RUNTIMES = /^(node|bun|bunx|deno|python[\d.]*|ruby|perl|php|java|npx|sh|bash)$/;

/** What a person would call the program: "vite", not "node". */
export function programName(argv: string[]): string | undefined {
  const last = (path: string) => path.split("/").at(-1)!.replace(/:$/, "");
  // Some write a title over their command line.
  const program = last(argv[0]?.split(" ")[0] ?? "");
  if (!RUNTIMES.test(program)) return program || undefined;
  const rest = argv.slice(1);
  const module = program.startsWith("python") && rest.indexOf("-m");
  if (typeof module === "number" && module >= 0 && rest[module + 1]) return rest[module + 1];
  const script = rest.find((word) => !word.startsWith("-") && word !== "run");
  if (!script || /^(-[ecpr]|--eval|--print)$/.test(rest[0]!)) return program;
  // node_modules/vite/bin/vite.js, node_modules/.bin/vite, node_modules/@scope/tool/dist/cli.js
  const pack = /node_modules\/(?!\.bin\/)((?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/.exec(script)?.[1];
  return pack ?? last(script);
}

export interface Running { pid: number; parent: number; argv: string[] }

function processes(): Running[] {
  return readdirSync("/proc").filter((name) => /^\d+$/.test(name)).flatMap((pid) => {
    try {
      const [, state, parent] = /^.*\) (\S) (\d+)/s.exec(readFileSync(`/proc/${pid}/stat`, "utf8")) ?? [];
      const argv = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean);
      return state === "Z" || !argv.length ? [] : [{ pid: Number(pid), parent: Number(parent), argv }];
    } catch { return []; /* it just ended */ }
  });
}

/** What runs besides Mindhead's own programs and the harness: something the agent left running, a tool server of its, somebody's shell. */
export function others(agent: number | undefined, bin: string, all = processes(), self = process.pid): string[] {
  const own = new Set([self]);
  for (let at = all.find((p) => p.pid === self)?.parent; at; at = all.find((p) => p.pid === at)?.parent) own.add(at);
  // Links to a controller come from outside, so nobody here is their parent.
  for (const p of all) if (p.parent === 0 && p.argv.at(-1) === "connect" && p.argv.some((word) => word.startsWith("/opt/mindhead/"))) own.add(p.pid);
  // Some harnesses are two or three processes, all with the same name.
  if (agent) own.add(agent);
  const isHarness = (p: Running) => own.has(p.parent) && p.parent !== self && (programName(p.argv) ?? "").split("/").some((part) => part === bin);
  for (let before = 0; before !== own.size;) {
    before = own.size;
    for (const p of all) if (isHarness(p)) own.add(p.pid);
  }
  return [...new Set(all.filter((p) => !own.has(p.pid)).map((p) => { const name = programName(p.argv) ?? "a program"; return /^-?(ba|z|da|fi)?sh$/.test(name) ? "a shell" : name; }))];
}

const known = new Map<string, string>();

/** The programs behind sockets, by inode. Those of other containers can't be seen from here. */
function owners(inodes: string[]): Map<string, string> {
  const wanted = new Set(inodes);
  for (const inode of known.keys()) if (!wanted.has(inode)) known.delete(inode);
  // Going through every process is for when there's something new.
  if (inodes.every((inode) => known.has(inode))) return known;
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid)) continue;
    let argv: string[] | undefined;
    try {
      for (const fd of readdirSync(`/proc/${pid}/fd`)) {
        const inode = /^socket:\[(\d+)\]$/.exec(readlinkSync(`/proc/${pid}/fd/${fd}`))?.[1];
        if (!inode || !wanted.has(inode) || known.has(inode)) continue;
        argv ??= readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean);
        known.set(inode, programName(argv) ?? "");
      }
    } catch { /* it ended, or isn't ours */ }
  }
  for (const inode of inodes) if (!known.has(inode)) known.set(inode, "");
  return known;
}
