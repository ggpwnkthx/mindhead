/** Podman or Docker on one host, behind the few operations Mindhead needs. */

import type { EngineName, HostFacts } from "../shared/types.ts";
import { ExecError, type ExecOptions, type ExecResult, type Transport } from "./transport.ts";
import { type ContainerSpec, render } from "./spec.ts";
import engineProfile from "../../images/seccomp-engine.json" with { type: "json" };
import workspaceProfile from "../../images/seccomp-workspace.json" with { type: "json" };

const PROFILES = { engine: JSON.stringify(engineProfile), workspace: JSON.stringify(workspaceProfile) };

export const LABEL = {
  managed: "mindhead.managed",
  workspace: "mindhead.workspace",
  role: "mindhead.role",
  room: "mindhead.room",
  assessment: "mindhead.assessment",
  renews: "mindhead.renews",
  config: "mindhead.config",
  kvm: "mindhead.kvm",
  project: "mindhead.project",
  subnet: "mindhead.subnet",
} as const;

export interface ContainerSummary {
  name: string;
  running: boolean;
  labels: Record<string, string>;
}

/** Workspace networks are cut from here; 4096 of them, 13 addresses each. */
const POOL = "10.213";

export class Engine {
  constructor(
    readonly transport: Transport,
    readonly name: EngineName,
    readonly facts: HostFacts,
  ) {}

  exec(args: string[], opts?: ExecOptions): Promise<ExecResult> {
    return this.transport.exec([this.name, ...args], opts);
  }

  /** The argv to spawn on this machine to run something in a container there. */
  execArgv(container: string, command: string[], opts: { tty?: boolean; session?: number } = {}): string[] {
    return this.transport.argv(
      [this.name, "exec", opts.tty ? "-it" : "-i", container, ...command],
      opts,
    );
  }

  // ── Containers ─────────────────────────────────────────────────────────

  async create(spec: ContainerSpec): Promise<void> {
    const { args, stdin } = render(spec, this.name, this.facts, PROFILES);
    await this.exec(["create", "--pull", "never", "--restart", spec.role === "helper" || spec.role === "room" ? "no" : "unless-stopped", ...args], { stdin, timeoutMs: 120_000 });
  }

  /** A container for one command, removed when it ends. */
  runArgv(spec: ContainerSpec & { role: "helper" }, opts: { interactive?: boolean } = {}): string[] {
    const { args } = render(spec, this.name, this.facts, PROFILES);
    return this.transport.argv([this.name, "run", "--rm", "--pull", "never", ...(opts.interactive ? ["-i"] : []), ...args]);
  }

  async start(name: string): Promise<void> {
    await this.exec(["start", name], { timeoutMs: 60_000 });
  }

  async stop(name: string, seconds = 5): Promise<void> {
    await this.exec(["stop", "-t", String(seconds), name], { allowFailure: true, timeoutMs: 60_000 });
  }

  async remove(name: string): Promise<void> {
    const { code, stderr } = await this.exec(["rm", "-f", "-v", name], { allowFailure: true, timeoutMs: 120_000 });
    if (code !== 0 && !isMissing(stderr)) throw new Error(`could not remove ${name}: ${stderr.trim()}`);
  }

  async inspect(name: string, timeoutMs = 30_000): Promise<any | undefined> {
    const { code, stdout, stderr } = await this.exec(["inspect", "--type", "container", name], { allowFailure: true, timeoutMs });
    if (code !== 0) {
      if (isMissing(stderr)) return undefined;
      throw new Error(stderr.trim() || `could not inspect ${name}`);
    }
    return JSON.parse(stdout)[0];
  }

  /** Every container of ours on this host, whoever's controller made it. */
  async list(): Promise<ContainerSummary[]> {
    const ids = (await this.exec(["ps", "-aq", "--filter", `label=${LABEL.managed}=1`], { timeoutMs: 30_000 })).stdout.split(/\s+/).filter(Boolean);
    if (!ids.length) return [];
    // One may go away between the two commands, so a partial answer is fine.
    const { stdout } = await this.exec(["inspect", "--type", "container", ...ids], { allowFailure: true, timeoutMs: 60_000 });
    const all = JSON.parse(stdout || "[]") as any[];
    return all.map((c) => ({
      name: String(c.Name).replace(/^\//, ""),
      running: Boolean(c.State?.Running),
      labels: c.Config?.Labels ?? {},
    }));
  }

  async usage(names: string[]): Promise<{ name: string; cpu: number; memoryBytes: number }[]> {
    // The same fields on both engines, unlike their JSON.
    const { stdout } = await this.exec(["stats", "--no-stream", "--format", "{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}", ...names], { allowFailure: true, timeoutMs: 20_000 });
    return stdout.split("\n").filter(Boolean).map((line) => {
      const [name = "", cpu = "", memory = ""] = line.split("\t");
      return { name, cpu: Number.parseFloat(cpu) || 0, memoryBytes: parseBytes(memory.split("/")[0]!) };
    });
  }

  async logs(name: string, lines = 40): Promise<string> {
    const { stdout, stderr } = await this.exec(["logs", "--tail", String(lines), name], { allowFailure: true, timeoutMs: 20_000 });
    return `${stdout}${stderr}`.trim();
  }

  /** What a container said last, or an error if the engine can't tell. */
  async output(name: string, lines: number, timeoutMs: number): Promise<string> {
    const { stdout, stderr } = await this.exec(["logs", "--tail", String(lines), name], { timeoutMs });
    return `${stdout}${stderr}`.trim();
  }

  // ── Volumes ────────────────────────────────────────────────────────────

  async ensureVolume(name: string, labels: Record<string, string> = {}): Promise<void> {
    if ((await this.exec(["volume", "inspect", name], { allowFailure: true, timeoutMs: 60_000 })).code === 0) return;
    const args = ["volume", "create"];
    for (const [k, v] of Object.entries({ [LABEL.managed]: "1", ...labels })) args.push("--label", `${k}=${v}`);
    const { code, stderr } = await this.exec([...args, name], { allowFailure: true, timeoutMs: 60_000 });
    if (code !== 0 && !/already exists/i.test(stderr)) throw new Error(`could not create volume ${name}: ${stderr.trim()}`);
  }

  async removeVolume(name: string): Promise<void> {
    const { code, stderr } = await this.exec(["volume", "rm", "-f", name], { allowFailure: true, timeoutMs: 120_000 });
    if (code !== 0 && !isMissing(stderr)) throw new Error(`could not remove volume ${name}: ${stderr.trim()}`);
  }

  // ── Networks ───────────────────────────────────────────────────────────

  /**
   * Every workspace gets a network of its own, so workspaces can't reach
   * each other. The subnet is given explicitly: Docker's default pools run
   * out after about thirty networks.
   *
   * Returns the network's prefix, e.g. "10.213.4.16".
   */
  async createNetwork(name: string, opts: { internal: boolean; labels: Record<string, string> }): Promise<string> {
    let last = "";
    for (let attempt = 0; attempt < 12; attempt++) {
      const slot = crypto.getRandomValues(new Uint16Array(1))[0]! % 4096;
      const base = `${POOL}.${slot >> 4}.${(slot & 15) * 16}`;
      const args = ["network", "create", "--driver", "bridge", "--subnet", `${base}/28`];
      if (opts.internal) {
        args.push("--internal");
        // Name lookups are a way out too. Docker's resolver keeps to itself on
        // an internal network, Podman's still asks the outside.
        if (this.name === "podman") args.push("--disable-dns");
        // Without this the host's own address stays reachable on the bridge.
        if (this.name === "docker" && versionAtLeast(this.facts.engineVersion, 27, 1)) {
          args.push("-o", "com.docker.network.bridge.gateway_mode_ipv4=isolated");
        }
      }
      for (const [k, v] of Object.entries({ [LABEL.managed]: "1", [LABEL.subnet]: base, ...opts.labels })) args.push("--label", `${k}=${v}`);
      const { code, stderr } = await this.exec([...args, name], { allowFailure: true, timeoutMs: 30_000 });
      if (code === 0) return base;
      last = stderr.trim();
      if (!/overlap|already used|conflict|in use/i.test(last) || /network with name|name .* already/i.test(last)) break;
    }
    throw new Error(`could not create network ${name}: ${last}`);
  }

  async networkSubnet(name: string): Promise<string | undefined> {
    const { code, stdout } = await this.exec(["network", "inspect", name], { allowFailure: true, timeoutMs: 60_000 });
    if (code !== 0) return undefined;
    const net = JSON.parse(stdout)[0];
    return (net?.Labels ?? net?.labels)?.[LABEL.subnet];
  }

  async removeNetwork(name: string): Promise<void> {
    const { code, stderr } = await this.exec(["network", "rm", name], { allowFailure: true, timeoutMs: 30_000 });
    if (code !== 0 && !isMissing(stderr)) throw new Error(`could not remove network ${name}: ${stderr.trim()}`);
  }

  // ── Images ─────────────────────────────────────────────────────────────

  async hasImage(tag: string): Promise<boolean> {
    return (await this.exec(["image", "inspect", tag], { allowFailure: true, timeoutMs: 30_000 })).code === 0;
  }

  /** Build from files held in memory; the context goes through stdin as a tar. */
  async build(tag: string, files: Record<string, string>, opts: { args?: Record<string, string>; network?: string; labels?: Record<string, string>; onLine?: (l: string) => void }): Promise<void> {
    const args = ["build", "-t", tag];
    if (opts.network) args.push("--network", opts.network);
    for (const [k, v] of Object.entries(opts.args ?? {})) args.push("--build-arg", `${k}=${v}`);
    for (const [k, v] of Object.entries({ [LABEL.managed]: "1", ...opts.labels })) args.push("--label", `${k}=${v}`);
    // Docker format keeps the file capabilities and the same behaviour on both engines.
    if (this.name === "podman") args.push("--format", "docker");
    await this.exec([...args, "-"], { stdin: tar(files), onLine: opts.onLine, timeoutMs: 45 * 60_000 }).catch((err) => {
      const why = err instanceof ExecError && whatWentWrong(`${err.result.stdout}\n${err.result.stderr}`);
      throw why ? new Error(`the image couldn't be built: ${why}`) : err;
    });
  }
}

/** The lines of a failed build that say why. Both engines end with the whole script that failed instead. */
export function whatWentWrong(output: string): string | undefined {
  const said = output.split("\n").map((line) => line.replace(/^#\d+ (\d+\.\d+ )?/, "").trim());
  const telling = said.filter((line) => /^(npm error|npm ERR!|E:|curl:|fatal:|error:|\S+: checksum mismatch)/i.test(line) && !/^npm (error|ERR!) (code\b|errno\b|syscall\b|A complete log|\s*$)|^error: (building at|failed to build)/i.test(line));
  return [...new Set(telling.map((line) => line.replace(/^npm (error|ERR!) (\w+ (?=[A-Z'"]))?/, "")))].slice(0, 4).join("\n") || undefined;
}

/** "12.5MiB", "340kB", "1.2GB". */
export function parseBytes(text: string): number {
  const [, value, unit = ""] = /([\d.]+)\s*([a-zA-Z]*)/.exec(text) ?? [];
  const power = "kmgt".indexOf(unit[0]?.toLowerCase() ?? "") + 1;
  return Math.round((Number(value) || 0) * (/i/.test(unit) ? 1024 : 1000) ** power);
}

export function isMissing(stderr: string): boolean {
  return /no such|not found|does not exist|no container with/i.test(stderr);
}

export function versionAtLeast(version: string, major: number, minor: number): boolean {
  const [a = 0, b = 0] = version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  return a > major || (a === major && b >= minor);
}

/** A plain ustar archive: enough for a build context of a few small files. */
export function tar(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const blocks: Uint8Array[] = [];
  for (const [name, content] of Object.entries(files)) {
    const body = encoder.encode(content);
    const header = new Uint8Array(512);
    const put = (text: string, at: number) => header.set(encoder.encode(text), at);
    if (encoder.encode(name).length > 99) throw new Error(`file name too long for a build context: ${name}`);
    put(name, 0);
    put(name.endsWith(".sh") ? "0000755\0" : "0000644\0", 100);
    put("0000000\0", 108);
    put("0000000\0", 116);
    put(`${body.length.toString(8).padStart(11, "0")}\0`, 124);
    // A fixed time, so that the same files give the same context and the cache holds.
    put("00000000000\0", 136);
    put("        ", 148);
    put("0", 156);
    put("ustar\x0000", 257);
    const sum = header.reduce((total, byte) => total + byte, 0);
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
    blocks.push(header, body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  blocks.push(new Uint8Array(1024));
  return Buffer.concat(blocks);
}

export { ExecError };
