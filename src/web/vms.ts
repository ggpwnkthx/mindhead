import { plain } from "../core/untrusted.ts";
import type { KvmAccess, VmMode } from "../shared/types.ts";

export const VM_NAME: Record<VmMode, string> = { off: "Off", emulated: "Emulated", kvm: "With KVM" };

export function kvmUnavailable(kvm?: KvmAccess): string | undefined {
  if (!kvm) return "KVM hasn't been checked";
  if (!kvm.ok) return plain(kvm.reason, 500) || "KVM is unavailable";
}

export function hostKvmWords(kvm?: KvmAccess): string {
  const reason = kvmUnavailable(kvm);
  return reason ? `Virtual machines can run emulated here. KVM is unavailable: ${reason}` : "Virtual machines can use KVM here";
}
