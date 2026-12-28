/**
 * Checks what a container really is, not what it was asked to be.
 *
 * Check the engine's account against device nodes inside each container
 * and what the kernel told the workspace supervisor. A workspace that
 * fails doesn't get an agent.
 */

import type { AuditCheck, ContainerUsage, KvmAccess } from "../shared/types.ts";
import { AGENT_UID, containerLevel, validGid } from "./spec.ts";

export type DeviceScan = string | { unavailable: string; partial: string };

export interface VmGrant { code: string; kvm?: KvmAccess; network: string[]; level?: string; rootlessPodman?: boolean }

const ENGINE_CAPS = new Set(["SETUID", "SETGID"]);
const DANGEROUS_MOUNT = /docker\.sock|podman\.sock|containerd\.sock|crio\.sock/;

export function auditContainer(role: ContainerUsage["role"], inspect: any, vm?: VmGrant, inside?: DeviceScan): AuditCheck[] {
  const host = inspect.HostConfig ?? {};
  const config = inspect.Config ?? {};
  const checks: AuditCheck[] = [];
  const add = (id: string, label: string, ok: boolean, found: string) => checks.push({ id, label, ok, found });

  add("privileged", "Not privileged", host.Privileged === false, `Privileged: ${host.Privileged}`);

  const user = String(config.User ?? "");
  add("user", "Runs without root", user === `${AGENT_UID}:${AGENT_UID}`, `User: ${user || "root"}`);

  // Docker lists what was asked for; Podman lists what is left. Read both.
  const caps = (list: unknown) => (Array.isArray(list) ? list : []).map((c) => String(c).replace(/^CAP_/, "").toUpperCase());
  const added = caps(host.CapAdd);
  const bounding = inspect.BoundingCaps === undefined ? undefined : caps(inspect.BoundingCaps);
  const dropped = caps(host.CapDrop);
  const wanted = role === "engine" ? ENGINE_CAPS : new Set<string>();
  const extra = [...new Set([...added, ...(bounding ?? [])])].filter((c) => !wanted.has(c));
  const all = bounding !== undefined || dropped.includes("ALL");
  add("caps", role === "engine" ? "Only the two capabilities that map user ids" : "No capabilities", all && extra.length === 0, all ? (extra.length ? `extra: ${extra.join(", ")}` : [...wanted].join(", ") || "none") : "not all were dropped");

  const security: string[] = (host.SecurityOpt ?? []).map(String);
  if (role !== "engine") {
    const nnp = security.find((o) => /^no-new-privileges(:true)?$/.test(o));
    add("nnp", "Can't gain privileges", nnp !== undefined, nnp ?? "no-new-privileges is not set");
  }
  const seccomp = security.find((o) => o.startsWith("seccomp="));
  add("seccomp", role === "engine" ? "System calls are filtered, with namespaces allowed" : "System calls are filtered, namespaces included", seccomp !== undefined && !seccomp.includes("unconfined"), seccomp?.includes("unconfined") ? "unconfined" : seccomp ? "Mindhead's profile" : "not Mindhead's profile");

  const mounts: any[] = inspect.Mounts ?? [];
  // Podman keeps a tmpfs elsewhere; everything listed here has to be a volume.
  const foreign = mounts.filter((m) => !["volume", "tmpfs"].includes(m.Type) || DANGEROUS_MOUNT.test(`${m.Source} ${m.Destination}`));
  add("mounts", "Sees no folder and no socket of the host", foreign.length === 0, foreign.length ? foreign.map((m) => `${m.Source} at ${m.Destination}`).join(", ") : `${mounts.filter((m) => m.Type === "volume").length} volumes`);

  const namespaces = { process: host.PidMode, ipc: host.IpcMode, user: host.UsernsMode, host: host.UTSMode, network: host.NetworkMode };
  const shared = Object.entries(namespaces).filter(([, mode]) => mode === "host").map(([name]) => name);
  add("namespaces", "Shares no namespace with the host", shared.length === 0, shared.length ? `shares: ${shared.join(", ")}` : `network: ${String(host.NetworkMode).replace(/[0-9a-f]{40,}/, (id) => id.slice(0, 12))}`);

  add("readonly", "The system is read-only", host.ReadonlyRootfs === true, `ReadonlyRootfs: ${host.ReadonlyRootfs}`);

  const kvm = role === "vm" && vm?.kvm?.ok ? vm.kvm : undefined;
  const allowed = role === "engine" ? ["/dev/fuse", "/dev/net/tun"] : kvm ? ["/dev/kvm"] : [];
  const devices: any[] = host.Devices ?? [];
  const reported = devices.every(d => allowed.includes(d.PathOnHost) && d.PathInContainer === d.PathOnHost)
    && (!kvm || devices.length === 1 || (vm?.rootlessPodman && !devices.length));
  const scan = typeof inside === "string" ? inside : inside?.partial;
  const unavailable = typeof inside === "object" ? inside.unavailable : !scan?.trim() ? "no scan output" : undefined;
  const problem = checkNodes(scan, allowed, !!kvm, !unavailable);
  const note = unavailable && "not checked from inside: " + unavailable;
  const rules = !!(host.DeviceRequests?.length || host.DeviceCgroupRules?.length);
  add("devices", kvm ? "Only the KVM device" : role === "engine" ? "Only the tun and fuse devices" : "No devices",
    !!reported && !rules && !problem && !(unavailable && vm?.rootlessPodman), [problem, note, rules && "extra device requests or rules", !reported && "unexpected device mapping", ...devices.map(d => d.PathOnHost)].filter(Boolean).join(", ") || (kvm ? "/dev/kvm" : "none unexpected"));
  const groups = (host.GroupAdd ?? []).map(String);
  add("groups", "Only the agreed groups", kvm?.gid === undefined ? !groups.length : validGid(kvm.gid) && groups.length === 1 && groups[0] === String(kvm.gid), groups.join(", ") || "none");

  const labels = security.filter(o => /^label[=:]/.test(o));
  const level = role === "vm" ? vm?.level : undefined;
  if (role === "engine") {
    add("label", "Only the nested engine may disable SELinux", labels.every(o => o === "label=disable"), labels.join(", ") || "default");
  } else {
    add("label", "Only the agreed SELinux level", level !== undefined
      ? !!level && labels.length === 1 && labels[0] === "label=level:" + level && containerLevel(inspect) === level
      : !labels.length, labels.join(", ") || "default");
  }
  if (role === "vm") {
    add("running", "Virtual machines are running", inspect.State?.Running === true, inspect.State?.Running ? "running" : "stopped");
    const volumes = mounts.filter((m) => m.Type === "volume");
    const tmp = [...mounts.filter((m) => m.Type === "tmpfs").map((m) => m.Destination), ...Object.keys(host.Tmpfs ?? {})];
    add("vm-mounts", "Only the code volume and temporary storage", volumes.length === 1 && volumes[0].Name === vm?.code && volumes[0].Destination === "/workspace" && tmp.every((path) => path === "/tmp"), mounts.map((m) => m.Destination).concat(tmp).join(", "));
    add("vm-network", "Shares the workspace network", !!vm?.network.some((id) => id && host.NetworkMode === `container:${id}`), String(host.NetworkMode));
  }

  return checks;
}

// Linux device numbers in hex. A bind over a standard path must still be
// the right device. Moby oci/defaults.go and containers/common pkg/config/default.go
// mask these proc files with /dev/null. Other masks (asound, acpi, scsi and
// the sysfs paths) are directories, never device nodes.
const nodes = new Map(Object.entries({
  "/dev/null": "1:3", "/dev/zero": "1:5", "/dev/full": "1:7", "/dev/random": "1:8", "/dev/urandom": "1:9",
  "/dev/console": "5:1", "/dev/tty": "5:0", "/dev/pts/ptmx": "5:2", "/dev/ptmx": "5:2",
  "/dev/fuse": "a:e5", "/dev/net/tun": "a:c8", "/dev/kvm": "a:e8",
}));

function checkNodes(scan: string | undefined, allowed: string[], requireKvm: boolean, complete: boolean): string | undefined {
  if (!scan?.trim()) return;
  const seen = new Set<string>();
  for (const row of scan.replace(/\n$/, "").split("\n")) {
    const [, number, path] = /^2[0-9a-f]{3} ([0-9a-f]+:[0-9a-f]+) (.+)$/.exec(row) ?? [];
    if (!number || !path) return "invalid device scan";
    if (number === "1:3" && /^\/proc\/(kcore|keys|latency_stats|timer_list|timer_stats|interrupts|sched_debug)$/.test(path)) continue;
    if (/^\/dev\/(console|pts\/\d+)$/.test(path) && /^8[89a-f]:/.test(number)) continue;
    if (nodes.get(path) !== number || (number.startsWith("a:") && !allowed.includes(path))) return row;
    seen.add(path);
  }
  if (!complete) return;
  if (!seen.has("/dev/null")) return "device scan unavailable";
  if (requireKvm && !seen.has("/dev/kvm")) return "/dev/kvm missing";
}

/** From inside: what the kernel enforces on the supervisor, and so on everything it starts. */
export function auditKernel(facts: Record<string, string>, expectSeccomp: boolean): AuditCheck[] {
  const zero = (hex: string | undefined) => /^0+$/.test(hex ?? "");
  return [
    { id: "kernel-caps", label: "The kernel agrees: no capabilities, now or later", ok: zero(facts.capEff) && zero(facts.capBnd) && facts.noNewPrivs === "1", found: `CapEff ${facts.capEff}, CapBnd ${facts.capBnd}, NoNewPrivs ${facts.noNewPrivs}` },
    { id: "kernel-seccomp", label: "The kernel agrees: system calls are filtered", ok: !expectSeccomp || facts.seccomp === "2", found: `Seccomp ${facts.seccomp}` },
  ];
}
