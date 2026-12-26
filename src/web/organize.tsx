/** Pinning and archiving: the pinned ones at the top of the list, the archived ones at its foot. */

import { Archive, ArchiveRestore, ChevronDown, ChevronRight, Ellipsis, Pin, PinOff, Search } from "lucide-react";
import { useState } from "react";
import type { AppState, Workspace } from "../shared/types.ts";
import { Counts } from "./changes.tsx";
import { archived } from "./organize.ts";
import { ago, attempt, rpc, titleOf, toast, useClock, useStored } from "./store.ts";
import { IconButton, type Item, StatusDot } from "./ui.tsx";

/** From this many on, the archived list gets a box to search in. */
const MANY = 6;

export async function pin(w: Workspace, on = !w.pinnedAt): Promise<void> {
  await attempt(() => rpc("workspace.pin", { id: w.id, pinned: on }), on ? `Pinned ${w.name}` : `Unpinned ${w.name}`);
}

export async function archive(w: Workspace): Promise<void> {
  const r = await attempt(() => rpc("workspace.archive", { id: w.id }));
  if (r.ok) toast(`${w.name} is archived${r.value.saved ? ", and its work is in the project's mirror" : ""}`, { action: { label: "Undo", run: () => void unarchive(w) } });
}

export async function unarchive(w: Workspace): Promise<void> {
  await attempt(() => rpc("workspace.archive", { id: w.id, archived: false }), `${w.name} is back in the list`);
}

/** What a workspace's menu has for these two. */
export function organizeItems(w: Workspace): Item[] {
  if (w.archivedAt) return [{ label: "Bring back", icon: ArchiveRestore, run: () => void unarchive(w) }];
  return [
    { label: w.pinnedAt ? "Unpin" : "Pin", icon: w.pinnedAt ? PinOff : Pin, run: () => void pin(w) },
    { label: "Archive", icon: Archive, note: "Stops it and puts it out of the way", disabled: w.state === "creating" || w.state === "removing", run: () => void archive(w) },
  ];
}

/** The archived ones, folded away at the foot of the list. */
export function Archived({ app, here, onMenu }: { app: AppState; here?: string; onMenu(w: Workspace, x: number, y: number): void }) {
  const [folded, setFolded] = useStored<Record<string, boolean>>("folded", {});
  const [query, setQuery] = useState("");
  useClock();
  const all = archived(app.workspaces, app.projects);
  if (!all.length) return null;
  const list = query ? archived(app.workspaces, app.projects, query) : all;
  const project = (w: Workspace) => app.projects.find((p) => p.id === w.projectId)?.name ?? "";
  const shut = !!folded.archived;
  return (
    <section className="archived">
      <h2><button type="button" aria-expanded={!shut} onClick={() => setFolded({ ...folded, archived: !shut })}>{shut ? <ChevronRight /> : <ChevronDown />}Archived<span>{all.length}</span></button></h2>
      {!shut && <>
        {all.length > MANY && <label className="find"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the archived" aria-label="Search the archived" /></label>}
        {list.map((w) => (
          <div key={w.id} className={`ws stopped ${here === w.id ? "here" : ""}`} onContextMenu={(e) => { e.preventDefault(); onMenu(w, e.clientX, e.clientY); }}>
            <a href={`#/w/${w.id}`} title={`${project(w)}\n${w.branch}\nArchived ${new Date(w.archivedAt!).toLocaleString()}`}>
              <StatusDot look={{ tone: "stopped", label: "Archived" }} />
              <span className="ws-name">{titleOf(w)}</span>
              <span className="ws-where"><time dateTime={new Date(w.archivedAt!).toISOString()}>{ago(w.archivedAt!)}</time></span>
              <span className="ws-line">{project(w)} · {w.branch}</span>
              <span className="ws-meta">{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}</span>
            </a>
            <IconButton icon={Ellipsis} label="More" className="on-hover" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onMenu(w, b.left, b.bottom + 2); }} />
          </div>
        ))}
        {!list.length && <p className="muted none">Nothing found</p>}
      </>}
    </section>
  );
}
