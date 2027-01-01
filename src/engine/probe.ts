/** Finds out what a host has, without leaving anything on it. */

import type { EngineName, HostConfig, HostFacts } from "../shared/types.ts";
import { AGENT_UID, validGid } from "./spec.ts";
import { Engine } from "./engine.ts";
import { LocalTransport, PodmanMachineTransport, shellQuote, SshTransport, type Transport } from "./transport.ts";

/** One round trip for everything the engine itself doesn't tell. */
const SCRIPT = `
echo "arch=$(uname -m)"
echo "os=$( (. /etc/os-release && echo "$PRETTY_NAME") 2>/dev/null || uname -s)"
echo "cgroup=$(stat -fc %T /sys/fs/cgroup 2>/dev/null)"
echo "selinux=$(getenforce 2>/dev/null)"
echo "apparmor=$(cat /sys/module/apparmor/parameters/enabled 2>/dev/null)"
if [ -c /dev/kvm ]; then echo "kvm=$(stat -c '%a %u %g %G' /dev/kvm)"; fi
if grep -qw hypervisor /proc/cpuinfo && ! grep -qwE 'vmx|svm' /proc/cpuinfo; then echo "noNested=1"; fi
echo "tun=$(stat -c %a /dev/net/tun 2>/dev/null)"
echo "fuse=$(stat -c %a /dev/fuse 2>/dev/null)"
echo "userns=$(cat /proc/sys/user/max_user_namespaces 2>/dev/null)"
echo "restrict=$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)"
echo "profile=$(ls /etc/apparmor.d/podman 2>/dev/null)"
echo "podman=$(command -v podman)"
echo "docker=$(command -v docker)"
`;

export function transportFor(host: HostConfig): Transport {
  if (host.ssh) return new SshTransport(host.ssh);
  return new LocalTransport();
}

async function readHost(direct: Transport) {
  const { stdout } = await direct.exec(["sh", "-c", SCRIPT], { timeoutMs: 25_000 });
  const found: Record<string, string> = {};
  for (const line of stdout.split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) found[line.slice(0, at)] = line.slice(at + 1).trim();
  }
  return found;
}

export async function connect(host: HostConfig): Promise<Engine> {
  const direct = transportFor(host);
  const found = await readHost(direct);

  const candidates = (host.engine ? [host.engine] : (["podman", "docker"] as const)).filter((name) => found[name]);
  if (!candidates.length) {
    throw new Error(`${host.engine ?? "Neither Podman nor Docker"} ${host.engine ? "is not" : "is"} installed on ${direct.label}`);
  }

  // Rootless Podman first: its containers can't be the host's root whatever
  // happens. A rootful one is only taken when there is no Docker.
  let fallback: Engine | undefined;
  const problems: string[] = [];
  for (const name of candidates) {
    try {
      const transport = name === "podman" && !host.ssh && process.platform === "darwin" ? new PodmanMachineTransport() : direct;
      const facts = name === "podman" ? await podmanFacts(transport, transport === direct ? found : await readHost(transport)) : await dockerFacts(transport, found);
      const engine = new Engine(transport, name, facts);
      if (name === "docker" || facts.rootless || candidates.length === 1) return engine;
      fallback = engine;
    } catch (err) {
      problems.push(`${name}: ${err instanceof Error ? err.message : err}`);
    }
  }
  if (fallback) return fallback;
  throw new Error(problems.join("\n"));
}

function common(found: Record<string, string>, engine: EngineName) {
  return {
    engine,
    arch: /^(aarch64|arm64)$/.test(found.arch ?? "") ? ("arm64" as const) : ("x64" as const),
  };
}

async function podmanFacts(transport: Transport, found: Record<string, string>): Promise<HostFacts> {
  const { stdout } = await transport.exec(["podman", "info", "--format", "json"], { timeoutMs: 120_000 });
  const info = JSON.parse(stdout);
  const rootless = Boolean(info.host?.security?.rootless);
  return {
    ...common(found, "podman"),
    selinux: info.host?.security?.selinuxEnabled ?? /^(enforcing|permissive)$/i.test(found.selinux ?? ""),
    engineVersion: String(info.version?.Version ?? info.version?.version ?? "unknown"),
    rootless,
    userns: rootless,
    cgroup: info.host?.cgroupVersion === "v2" ? "v2" : info.host?.cgroupVersion === "v1" ? "v1" : "unknown",
    os: found.os || String(info.host?.os ?? "linux"),
    cpus: Number(info.host?.cpus ?? 0),
    memoryBytes: Number(info.host?.memTotal ?? 0),
    seccomp: Boolean(info.host?.security?.seccompEnabled),
    apparmor: Boolean(info.host?.security?.apparmorEnabled),
    kvm: kvmAccess(found, rootless),
    nesting: nesting(found),
    volumes: folder(info.store?.volumePath),
  };
}

async function dockerFacts(transport: Transport, found: Record<string, string>): Promise<HostFacts> {
  const { stdout, stderr } = await transport.exec(["docker", "info", "--format", "{{json .}}"], { timeoutMs: 30_000 });
  const info = JSON.parse(stdout || "{}");
  // The client answers even when the daemon doesn't.
  const errors: string[] = info.ServerErrors ?? [];
  if (errors.length || !info.ServerVersion) throw new Error(errors.join("; ") || stderr.trim() || "the Docker daemon does not answer");
  const security: string[] = info.SecurityOptions ?? [];
  const has = (name: string) => security.some((option) => option.split(",").includes(`name=${name}`));
  const rootless = has("rootless");
  // Docker Desktop's daemon is in a virtual machine, so /dev here says nothing about it.
  const elsewhere = /docker desktop|orbstack|colima|rancher/i.test(`${info.OperatingSystem} ${info.Name}`) || found.os === "Darwin";
  return {
    ...common(found, "docker"),
    arch: /aarch64|arm64/.test(info.Architecture ?? "") ? "arm64" : "x64",
    selinux: has("selinux") || (!elsewhere && /^(enforcing|permissive)$/i.test(found.selinux ?? "")),
    engineVersion: String(info.ServerVersion),
    rootless,
    userns: rootless || has("userns"),
    cgroup: info.CgroupVersion === "2" ? "v2" : info.CgroupVersion === "1" ? "v1" : "unknown",
    os: String(info.OperatingSystem ?? found.os ?? "linux"),
    cpus: Number(info.NCPU ?? 0),
    memoryBytes: Number(info.MemTotal ?? 0),
    seccomp: has("seccomp"),
    apparmor: has("apparmor"),
    kvm: kvmAccess(elsewhere ? {} : found, rootless || has("userns")),
    nesting: elsewhere ? { ok: true } : nesting(found),
    volumes: elsewhere ? undefined : folder(info.DockerRootDir),
  };
}

const folder = (path: unknown) => (typeof path === "string" && path.startsWith("/") ? path : undefined);

/** How busy a host is. What it doesn't tell is left out. */
export interface Pressure {
  /** Of the last minute. */
  load?: number;
  memoryFree?: number;
  /** Where volumes live. */
  volumesFree?: number;
}

/** One short command, for when something went wrong. What was said before the time ran out still counts. */
export async function pressure(engine: Engine, timeoutMs: number): Promise<Pressure> {
  const { volumes } = engine.facts;
  // The disk last: a network drive that hangs must not hide the rest.
  const script = `cut -d' ' -f1 /proc/loadavg | sed 's/^/load=/'; awk '/^MemAvailable:/ { print "memory=" $2 }' /proc/meminfo${volumes ? `; df -Pk ${shellQuote(volumes)} | awk 'NR == 2 { print "volumes=" $4 }'` : ""}`;
  const { stdout } = await engine.transport.exec(["sh", "-c", script], { allowFailure: true, timeoutMs, graceMs: 200 });
  const said = (key: string) => { const n = Number.parseFloat(new RegExp(`^${key}=([\\d.]+)$`, "m").exec(stdout)?.[1] ?? ""); return Number.isFinite(n) ? n : undefined; };
  const bytes = (key: string) => { const kb = said(key); return kb === undefined ? undefined : kb * 1024; };
  return { load: said("load"), memoryFree: bytes("memory"), volumesFree: bytes("volumes") };
}

export function nesting(found: Record<string, string>): HostFacts["nesting"] {
  if (found.userns === "0") return { ok: false, reason: "user namespaces are turned off (user.max_user_namespaces is 0)" };
  // Recent Ubuntu only lets programs with an AppArmor profile use user
  // namespaces. Its own profile for /usr/bin/podman also counts for the one
  // in the engine's container, which is at the same path.
  if (found.restrict === "1" && !found.profile) {
    return { ok: false, reason: "AppArmor restricts user namespaces here, and there is no profile for Podman (/etc/apparmor.d/podman). Install the distribution's one, or turn the restriction off: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0" };
  }
  for (const [key, path] of [["tun", "/dev/net/tun"], ["fuse", "/dev/fuse"]] as const) {
    const mode = found[key];
    if (!mode) return { ok: false, reason: `${path} is missing: load the kernel module (sudo modprobe ${key})` };
    if ((Number(mode.at(-1)) & 6) !== 6) return { ok: false, reason: `${path} can't be opened by everyone (mode ${mode}); most distributions have it at 666` };
  }
  return { ok: true };
}

/** Remapped containers can't acquire the host's kvm group with --group-add. */
export function kvmAccess(found: Record<string, string>, remapped: boolean): NonNullable<HostFacts["kvm"]> {
  if (!found.kvm) return { ok: false, reason: found.noNested ? "nested virtualization is off" : "/dev/kvm missing or not visible to the probe" };
  const match = /^([0-7]{3,4}) (\d+) (\d+)(?: (\S+))?$/.exec(found.kvm);
  if (match) {
    const mode = Number.parseInt(match[1]!, 8);
    const owner = !remapped && Number(match[2]) === AGENT_UID;
    const gid = Number(match[3]);
    const group = !remapped && gid === AGENT_UID;
    const needed = owner ? 0o600 : group ? 0o060 : 0o006;
    if ((mode & needed) === needed) return { ok: true };
    if (!remapped && !owner && (mode & 0o060) === 0o060 && validGid(gid) && (!match[4] || match[4] === "kvm")) return { ok: true, gid };
  }
  return { ok: false, reason: `no read/write access to /dev/kvm for user ${AGENT_UID}${remapped ? " with remapped ids" : ""}` };
}
