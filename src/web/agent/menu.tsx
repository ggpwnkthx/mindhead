/** Everything that is done to an agent itself, on its page and in every table, with what is asked first. */

import { CirclePlay, CircleStop, CornerDownLeft, CornerLeftUp, ExternalLink, GitPullRequest, Pencil, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { type ReactNode, useState } from "react";
import { newest, type AppState, type Workspace } from "../../shared/types.ts";
import { PublishDialog, RemoveDialog, stop, StopDialog, UpdateDialog } from "../dialogs.tsx";
import { openWorkspace } from "../nav.ts";
import { order } from "../orders.ts";
import { organizeItems } from "../organize.tsx";
import { branchStatus } from "../repo.ts";
import { useCommits } from "../repo-view.tsx";
import { pullLook } from "../status.ts";
import { attempt, rpc, toast, useApp } from "../store.ts";
import { Button, Dialog, Field, type Item } from "../ui.tsx";

/** What the menu asks about first, each with a dialog. */
export type AskKind = "rename" | "remove" | "publish" | "update" | "stop";

export function workspaceMenu(app: AppState, w: Workspace, ask: (kind: AskKind) => void): Item[] {
  const running = w.state === "running";
  const h = app.harnesses.find((x) => x.id === w.harness);
  const now = newest(h, w.hostId);
  // Put away, there is nothing to do with it until it is back.
  if (w.archivedAt) return [...organizeItems(w), "line", { label: "Remove", icon: Trash2, danger: true, run: () => ask("remove") }];
  return [
    { label: "Publish", icon: GitPullRequest, disabled: !running, run: () => ask("publish") },
    ...(w.role ? [] : [{ label: "Rename", icon: Pencil, run: () => ask("rename") }]),
    running ? { label: "Stop", icon: CircleStop, run: () => stop(w, () => ask("stop")) } : { label: "Start", icon: CirclePlay, disabled: w.state === "creating", run: () => void attempt(() => rpc("workspace.start", { id: w.id })) },
    ...(running && now && w.version !== now ? [{ label: `Update to ${h!.name} ${now}`, icon: RefreshCw, note: w.version && `It has ${w.version}`, run: () => ask("update") }] : []),
    ...organizeItems(w),
    "line",
    { label: "Remove", icon: Trash2, danger: true, disabled: w.state === "creating", run: () => ask("remove") },
  ];
}

export function RenameDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  const [name, setName] = useState(w.name);
  const save = async () => { if ((await attempt(() => rpc("workspace.rename", { id: w.id, name }))).ok) onClose(); };
  return (
    <Dialog title="Rename" onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!name.trim()} onClick={() => void save()}>Rename</Button></>}>
      <Field label="Name" hint="Its branch keeps the name it has."><input autoFocus onFocus={(e) => e.target.select()} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void save()} /></Field>
    </Dialog>
  );
}

const push = (w: Workspace) => attempt(() => rpc("workspace.publish", { id: w.id, branch: w.role ? undefined : w.origin?.published?.branch }), (r) => r.message);

/** What isn't about the agent itself but only to be found here: its conversation, who started it, and its pull request. */
function aroundIt(app: AppState, w: Workspace): Item[] {
  const running = w.state === "running";
  const parent = app.workspaces.find((x) => x.id === w.parentId);
  const forge = app.forges[w.projectId];
  const { pr } = w;
  return [
    { label: "Search this conversation", icon: Search, run: () => order(w.id, { do: "find" }) },
    ...(parent ? [{ label: parent.role ? "Go to the orchestrator" : `Go to ${parent.name}`, icon: CornerLeftUp, run: () => openWorkspace(parent.id) }] : []),
    ...(pr ? [{ title: `${forge?.pr === "merge request" ? "Merge request" : "Pull request"} #${pr.number}, ${pullLook(pr).label.toLowerCase()}` },
      { label: `Open on ${forge?.name ?? "its page"}`, icon: ExternalLink, run: () => window.open(pr.url, "_blank", "noreferrer") },
      { label: "Push new commits", icon: Upload, disabled: !running || !w.changes?.ahead || branchStatus(w).unpublished === 0, run: () => void push(w) },
      { label: "Send its feedback to the agent", icon: CornerDownLeft, note: "Failing checks and review comments", disabled: !running, run: () => void attempt(async () => {
        const { feedback, status } = await rpc("workspace.pr", { id: w.id });
        if (feedback) await rpc("agent.say", { id: w.id, text: feedback });
        toast(feedback ? "Sent to the agent" : `Nothing to fix. The ${forge?.pr ?? "pull request"} is ${status.state.toLowerCase()}.`);
      }) }] satisfies Item[] : []),
    "line",
  ];
}

/** The menu for any agent on any page. `dialog` has to be in the page, and `ask` opens one of them without the menu. */
export function useAgentMenu(): { items(w: Workspace): Item[]; dialog: ReactNode; ask(kind: AskKind, w: Workspace): void } {
  const app = useApp();
  const [asked, setAsked] = useState<{ kind: AskKind; id: string }>();
  const w = app.workspaces.find((x) => x.id === asked?.id);
  const { commits } = useCommits(asked?.kind === "publish" ? w : undefined);
  const onClose = () => setAsked(undefined);
  const ask = (kind: AskKind, { id }: Workspace) => setAsked({ kind, id });
  return {
    items: (of) => [...aroundIt(app, of), ...workspaceMenu(app, of, (kind) => ask(kind, of))],
    ask,
    dialog: w && (asked!.kind === "rename" ? <RenameDialog w={w} onClose={onClose} />
      : asked!.kind === "update" ? <UpdateDialog w={w} onClose={onClose} />
      : asked!.kind === "stop" ? <StopDialog w={w} onClose={onClose} />
      : asked!.kind === "remove" ? <RemoveDialog w={w} onClose={onClose} />
      : <PublishDialog w={w} commits={commits} onClose={onClose} />),
  };
}
