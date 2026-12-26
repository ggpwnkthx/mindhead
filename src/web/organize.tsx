/** Pinning and archiving: the pinned ones are always at hand, the archived ones out of the way. */

import { Archive, ArchiveRestore, Pin, PinOff } from "lucide-react";
import type { Workspace } from "../shared/types.ts";
import { attempt, rpc, toast } from "./store.ts";
import type { Item } from "./ui.tsx";

export async function pin(w: Workspace, on = !w.pinnedAt): Promise<void> {
  await attempt(() => rpc("workspace.pin", { id: w.id, pinned: on }), on ? `Pinned ${w.name}` : `Unpinned ${w.name}`);
}

export async function archive(w: Workspace): Promise<void> {
  const r = await attempt(() => rpc("workspace.archive", { id: w.id }));
  if (r.ok) toast(`${w.name} is archived${r.value.saved ? ", and its work is in the project's mirror" : ""}`, { action: { label: "Undo", run: () => void unarchive(w) } });
}

export async function unarchive(w: Workspace): Promise<void> {
  await attempt(() => rpc("workspace.archive", { id: w.id, archived: false }), `${w.name} is back`);
}

/** What a workspace's menu has for these two. */
export function organizeItems(w: Workspace): Item[] {
  if (w.archivedAt) return [{ label: "Bring back", icon: ArchiveRestore, run: () => void unarchive(w) }];
  return [
    { label: w.pinnedAt ? "Unpin" : "Pin", icon: w.pinnedAt ? PinOff : Pin, note: w.pinnedAt ? undefined : "Keeps it at hand, on every page", run: () => void pin(w) },
    { label: "Archive", icon: Archive, note: "Stops it and puts it out of the way", disabled: w.state === "creating" || w.state === "removing", run: () => void archive(w) },
  ];
}
