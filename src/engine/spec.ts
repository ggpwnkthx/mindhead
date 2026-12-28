/**
 * The only way Mindhead describes a container.
 *
 * The type is the first line of defence: there is no field for
 * --privileged, for a bind mount, for a host namespace or for an extra
 * capability, so no code path (and no bug in one) can ask for them. What a
 * container may request follows from its role. Only a VM can request
 * KVM, its group and the workspace's SELinux level.
 */

import type { EngineName, HostFacts, Limits } from "../shared/types.ts";

/**
 * The user in every container. On rootful Docker a container's user ids are
 * the host's, so this is a number no login account has: a process that got
 * out would not be your user, and its process and inotify limits aren't
 * shared with you either.
 */
export const AGENT_UID = 59000;

/** Subordinate ids of the nested engine, see images.ts. */
export const NESTED_API = "tcp://127.0.0.1:2375";
export const NESTED_API_PORT = 2375;

/** A room is where somebody signs in: locked down like a workspace, with nothing on disk. */
export type Role = "workspace" | "vm" | "engine" | "egress" | "helper" | "room";

export type Mount =
  | { type: "volume"; name: string; at: string; readOnly?: boolean }
  /** In memory, gone with the container. */
  | { type: "tmpfs"; at: string; sizeMb?: number };

export type Network = { join: "network"; name: string; ip?: string } | { join: "container"; name: string };

interface CommonSpec {
  name: string;
  image: string;
  command: string[];
  labels: Record<string, string>;
  /** Never secrets: anybody who may inspect the container can read these. */
  env?: Record<string, string>;
  mounts: Mount[];
  network: Network;
  limits: Limits;
  hostname?: string;
}

export type ContainerSpec = CommonSpec & (
  | { role: "vm"; kvm?: boolean; kvmGid?: number; level?: string }
  | { role: Exclude<Role, "vm">; kvm?: never; kvmGid?: never; level?: never }
);

export const validGid = (gid: number) => Number.isInteger(gid) && gid >= 1 && gid < 0xffffffff;
const LEVEL = /^s0:c[0-9]+(?:,c[0-9]+)*$/;

export function containerLevel(inspect: any): string | undefined {
  const label = inspect?.ProcessLabel || inspect?.MountLabel;
  if (typeof label !== "string") return;
  const level = label.split(":").slice(3).join(":");
  return LEVEL.test(level) ? level : undefined;
}

export interface Rendered {
  args: string[];
  /** For the container engine's stdin: the seccomp profile, so that nothing is written on the host. */
  stdin?: string;
}

const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const PATH = /^\/[A-Za-z0-9_./-]*$/;

function checked(kind: string, value: string, pattern: RegExp): string {
  if (!pattern.test(value)) throw new Error(`"${value}" is not a valid ${kind}`);
  return value;
}

/** The arguments every container gets, whatever its role. */
function baseline(spec: ContainerSpec): string[] {
  return [
    "--user", `${AGENT_UID}:${AGENT_UID}`,
    "--cap-drop", "ALL",
    // The image is never written to: what has to last is in a volume, so a
    // container can be thrown away and made again at any time.
    "--read-only",
    "--pids-limit", String(spec.limits.pids),
    ...(spec.limits.memoryMb ? ["--memory", `${spec.limits.memoryMb}m`] : []),
    ...(spec.limits.cpus ? ["--cpus", String(spec.limits.cpus)] : []),
  ];
}

/**
 * What the nested engine's container gets on top.
 *
 * - CAP_SETUID and CAP_SETGID stay in the bounding set, where only two
 *   programs can pick them up: newuidmap and newgidmap, through file
 *   capabilities. They let the engine's user map the subordinate ids that
 *   /etc/subuid lists, which is what rootless Podman does on any machine.
 *   Every setuid bit in the image is stripped.
 * - The seccomp profile is the engine's default plus the calls that make
 *   user, mount and pid namespaces. bpf, keyctl, perf, module loading and
 *   the rest stay blocked.
 * - /proc is unmasked, because the kernel only lets a user namespace mount
 *   a procfs of its own when the one it sees is whole. The user is not
 *   root, so the files that matter (sysrq-trigger, kcore) stay closed.
 *
 * It is not --privileged, has no CAP_SYS_ADMIN and no engine socket.
 */
function engineExtras(engine: EngineName, facts: Pick<HostFacts, "apparmor">): string[] {
  const args = [
    "--cap-add", "SETUID",
    "--cap-add", "SETGID",
    "--security-opt", "seccomp=/dev/stdin",
    "--security-opt", "label=disable",
    "--security-opt", engine === "docker" ? "systempaths=unconfined" : "unmask=ALL",
    "--device", "/dev/net/tun",
    "--device", "/dev/fuse",
  ];
  // The stock AppArmor profile refuses mount() even inside a user namespace.
  if (facts.apparmor) args.push("--security-opt", "apparmor=unconfined");
  return args;
}

/** The system call filters, as JSON. */
export interface Profiles {
  /** Docker's own default, for the nested engine with namespaces added. */
  engine: string;
  /**
   * Docker's default as it is, on Podman too: Podman's lets every process
   * make user namespaces, which opens a good part of the kernel to it.
   */
  workspace: string;
}

export function render(spec: ContainerSpec, engine: EngineName, facts: Pick<HostFacts, "apparmor"> & { selinux?: boolean }, profiles: Profiles): Rendered {
  const args = ["--name", checked("container name", spec.name, NAME), ...baseline(spec)];
  let stdin: string | undefined;

  if (spec.role === "engine") {
    args.push(...engineExtras(engine, facts));
    stdin = profiles.engine;
  } else {
    args.push("--security-opt", "no-new-privileges");
    if (spec.role === "vm" && facts.selinux && spec.level !== undefined) {
      args.push("--security-opt", "label=level:" + checked("SELinux level", spec.level, LEVEL));
    }
    if (spec.role === "vm" && spec.kvm === true) {
      args.push("--device", "/dev/kvm");
      if (spec.kvmGid !== undefined) {
        if (!validGid(spec.kvmGid)) throw new Error("invalid KVM group");
        args.push("--group-add", String(spec.kvmGid));
      }
    }
    // A helper's stdin is taken: git talks over it. It only runs our own git.
    if (spec.role !== "helper") {
      args.push("--security-opt", "seccomp=/dev/stdin");
      stdin = profiles.workspace;
    }
  }

  if (spec.network.join === "container") {
    args.push("--network", `container:${checked("container name", spec.network.name, NAME)}`);
  } else {
    args.push("--network", checked("network name", spec.network.name, NAME));
    if (spec.network.ip) args.push("--ip", checked("address", spec.network.ip, /^[0-9.]+$/));
    if (spec.hostname) args.push("--hostname", checked("host name", spec.hostname, NAME));
  }

  for (const mount of spec.mounts) {
    checked("mount path", mount.at, PATH);
    if (mount.type === "tmpfs") {
      const size = mount.sizeMb ? `,size=${Math.floor(mount.sizeMb)}m` : "";
      // Left to themselves, engines forbid running programs there, and many builds do that.
      args.push("--tmpfs", `${mount.at}:rw,exec,nosuid,nodev,mode=1777${size}`);
    } else {
      // The name pattern has no "/", so this can only ever be a volume.
      args.push("-v", `${checked("volume name", mount.name, NAME)}:${mount.at}${mount.readOnly ? ":ro" : ""}`);
    }
  }
  for (const [key, value] of Object.entries(spec.labels)) args.push("--label", `${key}=${value}`);
  for (const [key, value] of Object.entries(spec.env ?? {})) args.push("-e", `${key}=${value}`);

  args.push(spec.image, ...spec.command);
  return { args, stdin };
}
