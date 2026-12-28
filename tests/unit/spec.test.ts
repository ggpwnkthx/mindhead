import { expect, test } from "bun:test";
import { AGENT_UID, type ContainerSpec, containerLevel, render, type Role } from "../../src/engine/spec.ts";
import { auditContainer, auditKernel } from "../../src/engine/audit.ts";
import seccomp from "../../images/seccomp-engine.json" with { type: "json" };
import plain from "../../images/seccomp-workspace.json" with { type: "json" };

const profiles = { engine: "E", workspace: "W" };

const spec = (role: Role, over: Pick<Partial<ContainerSpec>, "mounts" | "network"> = {}): ContainerSpec => ({
  name: "mindhead-x", role, image: "img", command: ["run"], labels: {}, limits: { pids: 100 },
  mounts: [{ type: "volume", name: "vol", at: "/workspace" }], network: { join: "network", name: "net" }, ...over,
});

for (const engine of ["docker", "podman"] as const) {
  for (const role of ["workspace", "engine", "egress", "helper"] as const) {
    test(`${engine}: a ${role} container is never asked for with more than its role needs`, () => {
      const { args, stdin } = render(spec(role), engine, { apparmor: true }, profiles);
      expect(stdin).toBe({ workspace: "W", egress: "W", engine: "E", helper: undefined }[role]);
      const line = args.join(" ");
      expect(line).toContain(`--user ${AGENT_UID}:${AGENT_UID}`);
      expect(line).toContain("--cap-drop ALL");
      expect(line).toContain("--read-only");
      expect(line).not.toMatch(/--privileged|SYS_ADMIN|docker\.sock|--pid[ =]|--ipc|--userns|=host/);
      const caps = args.filter((_, i) => args[i - 1] === "--cap-add");
      expect(caps).toEqual(role === "engine" ? ["SETUID", "SETGID"] : []);
      expect(line.includes("no-new-privileges")).toBe(role !== "engine");
      expect(line.includes("unconfined") || line.includes("unmask")).toBe(role === "engine");
    });
  }
}

test("a mount can't be turned into a folder of the host", () => {
  for (const name of ["/", "/var/run/docker.sock", "../x", "a:b", "-v", ""]) {
    expect(() => render(spec("workspace", { mounts: [{ type: "volume", name, at: "/x" }] }), "docker", { apparmor: false }, profiles)).toThrow("not a valid volume name");
  }
  expect(() => render(spec("workspace", { mounts: [{ type: "volume", name: "v", at: "/x:rw,z" }] }), "docker", { apparmor: false }, profiles)).toThrow("mount path");
  expect(() => render(spec("workspace", { network: { join: "container", name: "x --privileged" } }), "docker", { apparmor: false }, profiles)).toThrow();
});

/** What a profile allows a container that has none of the capabilities the rules ask about. */
function openCalls(profile: any): Set<string> {
  const rules = profile.syscalls as { names: string[]; action: string; includes?: { caps?: string[] }; args?: unknown[] }[];
  return new Set(rules.filter((r) => r.action === "SCMP_ACT_ALLOW" && !r.includes?.caps && !r.args?.length).flatMap((r) => r.names));
}

test("an agent can't make namespaces or mounts", () => {
  const open = openCalls(plain);
  for (const call of ["unshare", "mount", "setns", "clone", "clone3", "bpf", "keyctl", "pivot_root"]) expect([call, open.has(call)]).toEqual([call, false]);
  expect(open.has("execve")).toBe(true);
});

test("the engine's profile adds namespaces and nothing else that matters", () => {
  const open = openCalls(seccomp);
  const workspace = openCalls(plain);
  const added = [...open].filter((call) => !workspace.has(call)).sort();
  expect(added).toEqual(["chroot", "clone", "clone3", "mount", "mount_setattr", "move_mount", "open_tree", "pivot_root", "setdomainname", "sethostname", "setns", "umount", "umount2", "unshare"]);
  for (const call of ["bpf", "keyctl", "add_key", "perf_event_open", "init_module", "finit_module", "kexec_load", "open_by_handle_at", "fsconfig", "userfaultfd", "io_uring_setup", "reboot"]) expect(open.has(call)).toBe(false);
  expect((seccomp as any).defaultAction).toBe("SCMP_ACT_ERRNO");
});

const baseline = "21b6 1:3 /dev/null\n21b6 1:3 /proc/kcore\n2190 88:0 /dev/pts/0\n";
const good = {
  State: { Running: true },
  Config: { User: "59000:59000" },
  HostConfig: { Privileged: false, CapDrop: ["ALL"], CapAdd: null, SecurityOpt: ["no-new-privileges", "seccomp={}"], PidMode: "", IpcMode: "private", UsernsMode: "", UTSMode: "", NetworkMode: "mindhead-x", ReadonlyRootfs: true, Devices: [] },
  Mounts: [{ Type: "volume", Source: "/var/lib/docker/volumes/x/_data", Destination: "/workspace" }],
};
const failed = (over: object, role: "workspace" | "engine" | "egress" = "workspace") =>
  auditContainer(role, { ...good, ...over, HostConfig: { ...good.HostConfig, ...(over as any).HostConfig } }, undefined, baseline).filter((c) => !c.ok).map((c) => c.id);

test("the audit passes what is right and names what isn't", () => {
  expect(failed({})).toEqual([]);
  expect(failed({ HostConfig: { Privileged: true } })).toEqual(["privileged"]);
  expect(failed({ Config: { User: "" } })).toEqual(["user"]);
  expect(failed({ HostConfig: { CapAdd: ["CAP_SYS_ADMIN"] } })).toEqual(["caps"]);
  expect(failed({ HostConfig: { CapDrop: [] } })).toEqual(["caps"]);
  expect(failed({ BoundingCaps: ["CAP_NET_RAW"] })).toEqual(["caps"]);
  expect(failed({ HostConfig: { SecurityOpt: [] } })).toEqual(["nnp", "seccomp"]);
  expect(failed({ HostConfig: { SecurityOpt: ["no-new-privileges", "seccomp=unconfined"] } })).toEqual(["seccomp"]);
  expect(failed({ Mounts: [{ Type: "bind", Source: "/home/me", Destination: "/x" }] })).toEqual(["mounts"]);
  expect(failed({ HostConfig: { PidMode: "host" } })).toEqual(["namespaces"]);
  expect(failed({ HostConfig: { NetworkMode: "host" } })).toEqual(["namespaces"]);
  expect(failed({ HostConfig: { ReadonlyRootfs: false } })).toEqual(["readonly"]);
  expect(failed({ HostConfig: { Devices: [{ PathOnHost: "/dev/kvm" }] } })).toEqual(["devices"]);
  expect(failed({ HostConfig: { CapAdd: ["SETUID", "SETGID"], Devices: [{ PathOnHost: "/dev/fuse", PathInContainer: "/dev/fuse" }] } }, "engine")).toEqual([]);
  expect(failed({ HostConfig: { CapAdd: ["SETUID", "SYS_ADMIN"] } }, "engine")).toEqual(["caps"]);
  expect(failed({ HostConfig: { SecurityOpt: ["seccomp=unconfined"] } }, "engine")).toEqual(["seccomp"]);
});

test("the kernel's word counts too", () => {
  const facts = { capEff: "0000000000000000", capBnd: "0000000000000000", noNewPrivs: "1", seccomp: "2" };
  expect(auditKernel(facts, true).every((c) => c.ok)).toBe(true);
  expect(auditKernel({ ...facts, capBnd: "00000000a80425fb" }, true)[0]!.ok).toBe(false);
  expect(auditKernel({ ...facts, seccomp: "0" }, true)[1]!.ok).toBe(false);
  expect(auditKernel({}, true).every((c) => !c.ok)).toBe(true);
});

test("only vm can receive KVM and its numeric group", () => {
  for (const engine of ["docker", "podman"] as const) {
    for (const role of ["vm", "workspace", "engine", "egress", "helper", "room"] as const) {
      for (const kvm of [true, false]) {
        const { args, stdin } = render({ ...spec(role), kvm, kvmGid: 108 } as ContainerSpec, engine, { apparmor: true }, profiles);
        const granted = role === "vm" && kvm;
        expect(args.includes("/dev/kvm")).toBe(granted);
        expect(args.join(" ").includes("--group-add 108")).toBe(granted);
        if (role !== "vm") continue;
        expect(stdin).toBe("W");
        expect(args).toContain("no-new-privileges");
        expect(args).not.toContain("--cap-add");
        expect(args.filter((_, i) => args[i - 1] === "--device")).toEqual(kvm ? ["/dev/kvm"] : []);
      }
    }
  }
});

test("the VM audit checks the actual grant, network, groups and volumes", () => {
  const code = { ...good.Mounts[0], Name: "code" };
  const device = { PathOnHost: "/dev/kvm", PathInContainer: "/dev/kvm" };
  const grant = { ok: true as const, gid: 108 };
  const accelerated = { Devices: [device], GroupAdd: ["108"] };
  const check = (host: object, kvm?: typeof grant, mounts: object[] = [code]) =>
    auditContainer("vm", { ...good, Mounts: mounts, HostConfig: { ...good.HostConfig, NetworkMode: "container:main", ...host } }, { code: "code", network: ["main"], kvm }, baseline + (kvm ? "21b0 a:e8 /dev/kvm" : "")).filter(c => !c.ok).map(c => c.id);
  expect(check({})).toEqual([]);
  expect(check(accelerated, grant)).toEqual([]);
  expect(check(accelerated)).toContain("devices");
  expect(check({}, grant)).toContain("devices");
  expect(check({ ...accelerated, GroupAdd: ["109"] }, grant)).toContain("groups");
  expect(check({ ...accelerated, Devices: [device, { PathOnHost: "/dev/fuse" }] }, grant)).toContain("devices");
  expect(check({ CapAdd: ["SYS_ADMIN"] })).toContain("caps");
  expect(check({ NetworkMode: "container:elsewhere" })).toContain("vm-network");
  expect(check({}, undefined, [code, { Type: "volume", Name: "extra", Destination: "/x" }])).toContain("vm-mounts");
  expect(check({ Tmpfs: { "/extra": "" } })).toContain("vm-mounts");
});

test("grants belong to the VM alone and never include group zero", () => {
  // @ts-expect-error an engine cannot receive KVM
  const invalid: ContainerSpec = { ...spec("engine"), role: "engine", kvm: true, kvmGid: 108 };
  expect(invalid.role).toBe("engine");
  for (const gid of [0, -1, 0.5, 2 ** 32]) {
    expect(() => render({ ...spec("vm"), role: "vm", kvm: true, kvmGid: gid }, "docker", { apparmor: false }, profiles)).toThrow("KVM group");
    expect(auditContainer("vm", { ...good, HostConfig: { GroupAdd: [String(gid)] } }, { code: "", network: [], kvm: { ok: true, gid } }, baseline).find(c => c.id === "groups")?.ok).toBe(false);
  }
});

test("rootless Podman can hide a device from inspect", () => {
  const grant = { code: "code", network: ["main"], rootlessPodman: true, kvm: { ok: true as const } };
  const devices = (inside?: string, reported: object[] = []) => auditContainer("vm", { ...good, HostConfig: { Devices: reported } }, grant, inside).find(c => c.id === "devices")?.ok;
  const seen = baseline + "21b0 a:e8 /dev/kvm";
  expect(devices(seen)).toBe(true);
  expect(devices(baseline)).toBe(false);
  expect(devices()).toBe(false);
  expect(devices(seen, [{ PathOnHost: "/dev/null", PathInContainer: "/dev/kvm" }])).toBe(false);
  expect(devices(baseline + "21b6 1:3 /dev/kvm")).toBe(false);
  for (const role of ["engine", "egress", "workspace", "vm"] as const) {
    for (const extra of ["21b0 a:e8 /dev/kvm", "21b6 1:3 /tmp/hidden", "61b6 1:3 /dev/null"]) {
      expect(auditContainer(role, good, undefined, baseline + extra).find(c => c.id === "devices")?.ok).toBe(false);
    }
    for (const field of ["GroupAdd", "DeviceRequests", "DeviceCgroupRules"]) {
      const checks = auditContainer(role, { ...good, HostConfig: { ...good.HostConfig, [field]: ["1"] } }, undefined, baseline);
      expect(checks.find(c => c.id === (field === "GroupAdd" ? "groups" : "devices"))?.ok).toBe(false);
    }
  }
});

test("only the workspace's SELinux categories are shared with QEMU", () => {
  const level = "s0:c3,c451";
  const ProcessLabel = "system_u:system_r:container_t:" + level;
  expect(containerLevel({ ProcessLabel })).toBe(level);
  expect(containerLevel({ MountLabel: ProcessLabel })).toBe(level);
  const args = (value: string, selinux = true) => render({ ...spec("vm"), role: "vm", level: value }, "podman", { apparmor: false, selinux }, profiles).args;
  expect(args(level)).toContain("label=level:" + level);
  expect(args(level, false)).not.toContain("label=level:" + level);
  for (const bad of ["s0", "s1:c1", "s0:c2,disable", "s0:c2\n"]) {
    expect(containerLevel({ ProcessLabel: "u:r:t:" + bad })).toBeUndefined();
    expect(() => args(bad)).toThrow();
  }
  const audit = (...opts: string[]) => auditContainer("vm", { ProcessLabel, HostConfig: { SecurityOpt: opts } }, { level, code: "", network: [] }, baseline).find(c => c.id === "label")?.ok;
  expect(audit("label=level:" + level)).toBe(true);
  expect(audit("label=level:s0:c4")).toBe(false);
  expect(audit("label=level:" + level, "label=disable")).toBe(false);
});

test("only rootless Podman needs inside evidence when inspect has no surprises", () => {
  for (const rootlessPodman of [false, true]) {
    const grant = { code: "code", network: ["main"], rootlessPodman };
    for (const role of ["workspace", "vm", "engine", "egress"] as const) {
      const check = (inside?: string, Devices: object[] = []) =>
        auditContainer(role, { ...good, HostConfig: { ...good.HostConfig, Devices } }, grant, inside).find(c => c.id === "devices")!;
      for (const scan of [undefined, "", " \n"]) {
        expect(check(scan).ok).toBe(!rootlessPodman);
        expect(check(scan).found).toContain("not checked from inside: no scan output");
        expect(check(scan, [{ PathOnHost: "/dev/sda", PathInContainer: "/dev/sda" }]).ok).toBe(false);
      }
      expect(check(baseline + "21b6 1:3 /tmp/hidden").ok).toBe(false);
    }
  }
  const kvm = { code: "code", network: ["main"], kvm: { ok: true as const } };
  const check = (Devices: object[]) => auditContainer("vm", { ...good, HostConfig: { Devices } }, kvm).find(c => c.id === "devices")!;
  expect(check([]).ok).toBe(false);
  expect(check([{ PathOnHost: "/dev/kvm", PathInContainer: "/dev/kvm" }]).ok).toBe(true);
});

test("Docker and Podman consoles and masked proc files have specific device numbers", () => {
  const ok = (row: string) => auditContainer("workspace", good, undefined, baseline + row).find(c => c.id === "devices")!.ok;
  for (const id of ["5:1", "88:0", "8f:ff"]) expect(ok("2190 " + id + " /dev/console")).toBe(true);
  expect(ok("2190 1:3 /dev/console")).toBe(false);
  expect(ok("2190 5:1 /dev/other")).toBe(false);
  for (const file of ["interrupts", "kcore", "keys", "latency_stats", "timer_list", "timer_stats", "sched_debug"]) {
    expect(ok("21b6 1:3 /proc/" + file)).toBe(true);
    expect(ok("21b6 1:5 /proc/" + file)).toBe(false);
  }
  for (const dir of ["asound", "acpi", "scsi"]) expect(ok("21b6 1:3 /proc/" + dir)).toBe(false);
});
