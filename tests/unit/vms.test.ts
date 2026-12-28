import { expect, test } from "bun:test";
import { kvmAccess } from "../../src/engine/probe.ts";
import { effectiveVms, vmStatus } from "../../src/shared/vms.ts";

test("KVM needs read and write under the container's actual ids", () => {
  expect(kvmAccess({}, false)).toMatchObject({ ok: false });
  expect(kvmAccess({ noNested: "1" }, false)).toMatchObject({ reason: "nested virtualization is off" });
  for (const remapped of [true, false]) {
    expect(kvmAccess({ kvm: "666 0 108" }, remapped)).toEqual({ ok: true });
    expect(kvmAccess({ kvm: "640 0 108" }, remapped).ok).toBe(false);
  }
  expect(kvmAccess({ kvm: "660 0 108" }, false)).toEqual({ ok: true, gid: 108 });
  expect(kvmAccess({ kvm: "660 0 108" }, true).ok).toBe(false);
  expect(kvmAccess({ kvm: "600 59000 0" }, false)).toEqual({ ok: true });
});

test("status and children follow what the workspace actually got", () => {
  expect(vmStatus({})).toBe("not available here");
  expect(effectiveVms({})).toBe("off");
  expect(vmStatus({ vms: "emulated" })).toContain("plan short tests");
  const requested = { vms: "kvm" as const, kvm: { ok: false as const, reason: "device missing" } };
  expect(vmStatus(requested)).toContain("emulated");
  expect(vmStatus(requested)).toContain("device missing");
  expect(effectiveVms(requested)).toBe("emulated");
  expect(vmStatus({ vms: "kvm", kvm: { ok: true } })).toBe("QEMU, accelerated with KVM");
  expect(effectiveVms({ vms: "off", kvm: { ok: true } })).toBe("off");
});

test("only a non-root KVM group may be added", () => {
  for (const kvm of ["660 0 0", "660 0 0 kvm", "660 0 -1", "660 0 27 sudo"]) expect(kvmAccess({ kvm }, false).ok).toBe(false);
  expect(kvmAccess({ kvm: "660 0 108 kvm" }, false)).toEqual({ ok: true, gid: 108 });
});
