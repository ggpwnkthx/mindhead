/** Pinning and archiving: the pinned ones are always at hand, the archived ones out of the way. */

import { Archive, ArchiveRestore, Pin, PinOff } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { canArchive, isBack } from "../shared/organizing.ts";
import type { Workspace } from "../shared/types.ts";
import { ArchiveDialog, cutsShort, inWords } from "./dialogs.tsx";
import { attempt, plural, rpc, toast, useApp } from "./store.ts";
import type { Item } from "./ui.tsx";

export async function pin(w: Workspace, on = !w.pinnedAt): Promise<void> {
  await attempt(() => rpc("workspace.pin", { id: w.id, pinned: on }), on ? `Pinned ${w.name}` : `Unpinned ${w.name}`);
}

/** At once, for whoever has asked already. Everything else goes through `putAway`. */
export async function archive(w: Workspace): Promise<boolean> {
  const r = await attempt(() => rpc("workspace.archive", { id: w.id }));
  if (r.ok) toast(`${w.name} is archived${r.value.saved ? ", and its work is in the project's mirror" : ""}`, { action: { label: "Undo", run: () => void unarchive(w) } });
  return r.ok;
}

/** Archives these without a notice of success, and says which went. An orchestrator comes last: it can't go while its agents run. */
export async function archiveQuietly(list: Workspace[]): Promise<Workspace[]> {
  const gone: Workspace[] = [];
  const one = async (w: Workspace) => { if ((await attempt(() => rpc("workspace.archive", { id: w.id }))).ok) gone.push(w); };
  await Promise.all(list.filter((w) => !w.role).map(one));
  await Promise.all(list.filter((w) => w.role).map(one));
  return gone;
}

export function archivedNotice(gone: Workspace[]): void {
  if (gone.length) toast(gone.length === 1 ? `${gone[0]!.name} is archived` : `${plural(gone.length, "agent")} are archived`, { action: { label: "Undo", run: () => void unarchiveAll(gone) } });
}

/** Several, with one notice for all of them. */
async function archiveAll(list: Workspace[]): Promise<boolean> {
  if (list.length === 1) return archive(list[0]!);
  const gone = await archiveQuietly(list);
  archivedNotice(gone);
  return gone.length === list.length;
}

interface Question { list: Workspace[]; done?: () => void }
let asker: ((q: Question) => void) | undefined;

/** Archives these, or has a person asked first when that would cut a turn short. `done` is called once they are archived. */
export async function putAway(list: Workspace[], done?: () => void): Promise<void> {
  if (cutsShort(list)) asker?.({ list, done });
  else if (await archiveAll(list)) done?.();
}

/** For the window itself: the question before something is archived, wherever that was asked for. */
export function ArchiveQuestion(): ReactNode {
  const { workspaces } = useApp();
  const [q, setQ] = useState<Question>();
  useEffect(() => {
    asker = setQ;
    return () => { if (asker === setQ) asker = undefined; };
  }, []);
  // As they are now: one may have finished its turn since, or have been archived by the first try.
  const list = workspaces.filter((w) => !w.archivedAt && q?.list.some((x) => x.id === w.id));
  const over = !!q && !list.length;
  // Archived or removed elsewhere, so there is nothing to ask any more, also not once it is back.
  useEffect(() => { if (over) setQ(undefined); }, [over]);
  if (!q || over) return null;
  return <ArchiveDialog list={list} onClose={() => setQ(undefined)} run={async () => {
    const all = await archiveAll(list);
    if (all) q.done?.();
    return all;
  }} />;
}

/** As it was when it was archived, or the notice says what isn't. */
export async function unarchive(w: Workspace): Promise<void> {
  await attempt(() => rpc("workspace.archive", { id: w.id, archived: false }), (back) => isBack(w.name, back));
}

/** Several, with one notice for all of them. */
export async function unarchiveAll(list: Workspace[]): Promise<void> {
  if (list.length === 1) return unarchive(list[0]!);
  const backs = await Promise.all(list.map(async (w) => ({ w, r: await attempt(() => rpc("workspace.archive", { id: w.id, archived: false })) })));
  const back = backs.flatMap(({ w, r }) => (r.ok ? [{ w, cut: r.value.cut }] : []));
  const cut = back.filter((b) => b.cut).map((b) => b.w);
  if (back.length) toast(back.length === 1 ? isBack(back[0]!.w.name, back[0]!) : `${plural(back.length, "agent")} are back${cut.length ? `. Turns that were cut short: ${inWords(cut)}.` : ""}`);
}

/** What a workspace's menu has for these two. */
export function organizeItems(w: Workspace): Item[] {
  if (w.archivedAt) return [{ label: "Bring back", icon: ArchiveRestore, run: () => void unarchive(w) }];
  return [
    { label: w.pinnedAt ? "Unpin" : "Pin", icon: w.pinnedAt ? PinOff : Pin, note: w.pinnedAt ? undefined : "Keeps it at hand, and under Agents, Pinned", run: () => void pin(w) },
    { label: "Archive", icon: Archive, note: "Stops it and puts it out of the way", disabled: !canArchive(w), run: () => void putAway([w]) },
  ];
}
