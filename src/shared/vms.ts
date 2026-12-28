import type { VmMode, WorkspaceConfig } from "./types.ts";

type VmSettings = Pick<WorkspaceConfig, "vms" | "kvm"> & { vmDown?: boolean };

export function effectiveVms({ vms, kvm }: VmSettings): VmMode {
  if (vms === "kvm" && kvm?.ok) return "kvm";
  return vms === "emulated" || vms === "kvm" ? "emulated" : "off";
}

export function vmStatus(settings: VmSettings): string {
  if (settings.vmDown) return "virtual machines are down until the workspace is started again";
  switch (effectiveVms(settings)) {
    case "off": return "not available here";
    case "kvm": return "QEMU, accelerated with KVM";
    case "emulated": {
      const reason = settings.vms === "kvm" && settings.kvm?.ok === false ? ` (KVM unavailable: ${settings.kvm.reason})` : "";
      return "QEMU, emulated: many times slower than the host, plan short tests" + reason;
    }
  }
}
