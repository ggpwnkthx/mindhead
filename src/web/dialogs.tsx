/** Confirmations for a project or a workspace. */

import { Ellipsis, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { plain } from "../core/untrusted.ts";
import { midTurn } from "../shared/organizing.ts";
import { leadBusy } from "../shared/lead.ts";
import { newest, type Commit, type ProjectConfig, type Workspace } from "../shared/types.ts";
import { openWorkspace } from "./nav.ts";
import { branchOf, branchStatus } from "./repo.ts";
import { attempt, current, go, message, plural, rpc, titleOf, toast, useApp } from "./store.ts";
import { Act, Button, Confirm, Dialog, Field, IconButton, Menu, Notice } from "./ui.tsx";
import "./dialogs.css";

/** "a, b and c" */
export const inWords = (list: Workspace[]): string => list.map(titleOf).join(", ").replace(/, ([^,]*)$/, " and $1");

export function ProjectMenu({ project, onRemove }: { project: ProjectConfig; onRemove(): void }) {
  return <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label={`More for ${project.name}`} {...p} />}
    items={[{ label: "Remove project", icon: Trash2, danger: true, run: onRemove }]} />;
}

export function projectRemoval(projectId: string, workspaces: Workspace[]) {
  const all = workspaces.filter((w) => w.projectId === projectId);
  return {
    agents: all.filter((w) => !w.archivedAt && !w.role).length,
    archived: all.filter((w) => w.archivedAt).length,
    orchestrator: all.some((w) => w.role),
    hasWorkspaces: all.length > 0,
  };
}

export function RemoveProjectDialog({ project, onClose }: { project: ProjectConfig; onClose(): void }) {
  const { agents, archived, orchestrator, hasWorkspaces } = projectRemoval(project.id, useApp().workspaces);
  const [name, setName] = useState("");
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async () => {
    if (busy || (hasWorkspaces && name !== project.name)) return;
    setBusy(true);
    setError("");
    try {
      const { saved } = await rpc("project.remove", hasWorkspaces ? { id: project.id, agents: true, force } : { id: project.id });
      toast(`Removed ${project.name}.${saved.length ? ` Saved work in the mirror at ${plural(saved.length, "ref")}.` : ""}`);
      onClose();
      go("/projects");
    } catch (err) {
      setError(plain(message(err), 8000));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Remove project?" onClose={() => { if (!busy) onClose(); }} footer={<>
      <Button kind="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button kind="danger" className="project-confirm" busy={busy} disabled={hasWorkspaces && name !== project.name} onClick={() => void run()}>{busy ? "Removing…" : "Remove"}</Button>
    </>}>
      <p className="project-dialog-text"><strong>{project.name}</strong> and its settings and schedules will be removed. This leaves the repository at its origin untouched.</p>
      <p>{plural(agents, "agent")}, {plural(archived, "archived workspace")}, {orchestrator ? "an orchestrator" : "no orchestrator"}.</p>
      {hasWorkspaces && <>
        <p>{force ? "Work that exists only in these workspaces will be lost." : "Their work is saved in the project's mirror first."}</p>
        <label className="check"><input type="checkbox" checked={force} disabled={busy} onChange={(e) => setForce(e.target.checked)} />Don't save their work</label>
        <Field label="Type the project name to confirm"><input value={name} disabled={busy} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setName(e.target.value)} /></Field>
      </>}
      {error && <div className="project-dialog-text"><Notice tone="failed">{error}</Notice></div>}
    </Dialog>
  );
}

export function ResetLeadButton({ w }: { w: Workspace }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const noteId = useId();
  const why = leadBusy(w, app.tasks, app.inbox);
  return (
    <>
      <Button kind="ghost" aria-disabled={!!why || undefined} aria-describedby={why ? noteId : undefined} onClick={() => { if (!why) setOpen(true); }}>Start afresh</Button>
      {why && <small className="reset-lead-note" id={noteId}>{why}</small>}
      {open && createPortal(<ResetLeadDialog w={w} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

export function ResetLeadDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  const app = useApp();
  const lead = app.workspaces.find((x) => x.id === w.id);
  const why = lead ? leadBusy(lead, app.tasks, app.inbox) : "This orchestrator is gone";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reset = async () => {
    if (busy || why) return;
    setBusy(true);
    setError("");
    try {
      const fresh = await rpc("orchestrator.reset", { projectId: w.projectId });
      onClose();
      openWorkspace(fresh.id);
    } catch (err) {
      const said = plain(message(err), 8000);
      // The old page can go away before the replacement starts.
      if (current().workspaces.some((x) => x.id === w.id)) setError(said);
      else toast(said, { bad: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Start afresh?" onClose={() => { if (!busy) onClose(); }} footer={<>
      <Button kind="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button kind="danger" className="project-confirm" busy={busy} disabled={!!why} onClick={() => void reset()}>{busy ? "Starting afresh…" : "Start afresh"}</Button>
    </>}>
      <p>The orchestrator's conversation and list of finished tasks are cleared. Unpublished commits are saved in the project's mirror as <code className="project-dialog-text">refs/mindhead/{w.id}/snapshot</code>.</p>
      <p>The project, its settings and its crew stay. The fresh orchestrator starts from the project's main branch.</p>
      {why && !busy && <Notice>{why}.</Notice>}
      {error && <div className="project-dialog-text"><Notice tone="failed">{error}</Notice></div>}
    </Dialog>
  );
}

export function PublishDialog({ w, commits, onClose, onPublished }: { w: Workspace; commits?: Commit[]; onClose(): void; onPublished?(): void }) {
  const forge = useApp().forges[w.projectId];
  const what = forge?.pr ?? "pull request";
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  // Where it is pushed is Mindhead's to say, not the workspace's: an agent that switched to a branch of another name doesn't decide where its commits go.
  const [branch, setBranch] = useState(() => w.pr?.state === "OPEN" && w.origin?.published ? w.origin.published.branch : w.role ? "" : w.branch);
  const here = branchOf(w);
  const { unpublished } = branchStatus(w, commits);
  const ahead = w.changes?.ahead;
  const count = w.origin ? unpublished : ahead;
  const open = w.pr?.state === "OPEN" ? w.pr : undefined;
  const run = async () => {
    const r = await attempt(() => rpc("workspace.publish", { id: w.id, title: title || undefined, body: body || undefined, branch: branch.trim() || undefined }));
    if (!r.ok) return;
    toast(r.value.message, r.value.url ? { action: { label: "Open", run: () => window.open(r.value.url, "_blank", "noreferrer") } } : {});
    onPublished?.();
    onClose();
  };
  return (
    <Dialog title={open ? `Update ${what} ${open.number}` : "Publish"} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind="primary" disabled={!ahead || (open && unpublished === 0)} run={run}>{open ? "Push" : "Publish"}</Act></>}>
      <p>{unpublished === 0 && w.origin?.published ? "There are no new commits to publish."
        : !ahead ? "There are no commits yet. Commit the changes first."
        : <>Pushes {count === undefined ? "commits" : plural(count, "commit")} from this machine, where the logins for git are.</>}</p>
      {w.changes?.dirty && !!w.changes.ahead && <Notice>Some changes aren't committed and won't be part of it.</Notice>}
      {!w.role && here !== w.branch && <Notice>{here ? <>The workspace has <code>{here}</code> checked out.</> : "The workspace has no branch checked out."} What is there now is pushed to the branch below.</Notice>}
      <Field label="Branch"><input placeholder={w.role ? "Mindhead picks a branch per piece of work" : undefined} value={branch} onChange={(e) => setBranch(e.target.value)} /></Field>
      {forge && !forge.api && forge.kind !== "other" && <Notice>Mindhead can open the {what}, too, once you <a href="#/settings/logins" onClick={onClose}>sign in to {forge.name}</a>.</Notice>}
      {forge?.api && !open && <>
        <Field label={`Title of the ${what}`} hint="Left empty, title and description come from the commits."><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Description"><textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
      </>}
    </Dialog>
  );
}

/** Into the newest version of its harness, although something is going on in there. */
export function UpdateDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  const h = useApp().harnesses.find((x) => x.id === w.harness)!;
  const [others, setOthers] = useState<string[]>();
  useEffect(() => { void rpc("workspace.others", { id: w.id }).then(setOthers, () => setOthers([])); }, [w.id]);
  const busy = w.agent.state === "working" || w.agent.state === "waiting";
  return (
    <Confirm title={`Update to ${h.name} ${newest(h, w.hostId)}?`} action="Update" onClose={onClose} run={async () => (await attempt(async () => { void rpc("workspace.renew", { id: w.id }).catch((err) => toast(err.message, { bad: true })); })).ok}>
      <p>Its container is started over, and the conversation goes on. {busy ? "It's told to go on with what it is at." : ""}</p>
      {!!others?.length && <Notice>What else runs in there ends: {others.join(", ")}.</Notice>}
    </Confirm>
  );
}

/** In the middle of a turn, but for one that waits for a word: that can be put away without a question. */
const atWork = (w: Workspace) => midTurn(w) && w.agent.state !== "waiting";

const stopNow = (w: Workspace) => attempt(() => rpc("workspace.stop", { id: w.id }));

/** Stops it, or has a person asked first when that would cut a turn short. `ask` shows the StopDialog. */
export function stop(w: Workspace, ask: () => void): void {
  if (midTurn(w)) ask();
  else void stopNow(w);
}

export function StopDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  return (
    <Confirm title={w.role ? "Stop the orchestrator?" : `Stop ${w.name}?`} action="Stop" danger onClose={onClose} run={async () => (await stopNow(w)).ok}>
      <p>{midTurn(w) ? "It is in the middle of a turn, which is cut short. " : ""}Its files and branch are safe. Start it again, and it picks up its last conversation.</p>
    </Confirm>
  );
}

/** Whether a person is asked before these are archived. */
export const cutsShort = (list: Workspace[]): boolean => list.some(atWork);

/** What a question before archiving says of the turns that it cuts short, if any. `named`: "It" wouldn't say which one is meant. */
export function turnsCut(list: Workspace[], named = list.length > 1): string | undefined {
  const busy = list.filter(atWork);
  if (!busy.length) return undefined;
  if (!named) return "It is in the middle of a turn, which is cut short.";
  return `${inWords(busy)} ${busy.length === 1 ? "is in the middle of a turn, which is cut short" : "are in the middle of a turn, and those are cut short"}.`;
}

/** One question for all of them, which names those that are at work. `run` archives them, and says whether that worked. */
export function ArchiveDialog({ list, onClose, run }: { list: Workspace[]; onClose(): void; run(): Promise<boolean> }) {
  const cut = turnsCut(list);
  const [w] = list;
  return (
    <Confirm title={list.length > 1 ? `Archive ${plural(list.length, "agent")}?` : w!.role ? "Archive the orchestrator?" : `Archive ${w!.name}?`} action="Archive" danger onClose={onClose} run={run}>
      {list.length > 1 ? <>
        {cut && <p>{cut}</p>}
        <p>Their files and branches are safe. Messages lined up for them wait until they are brought back.</p>
      </> : <p>{cut && `${cut} `}Its files and branch are safe. Messages lined up for it wait until it is brought back.</p>}
    </Confirm>
  );
}

export function RemoveDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  return w.role ? <RemoveOrchestrator w={w} onClose={onClose} /> : <RemoveAgents list={[w]} onClose={onClose} />;
}

function RemoveOrchestrator({ w, onClose }: { w: Workspace; onClose(): void }) {
  const agents = useApp().workspaces.filter((x) => x.parentId === w.id);
  const [too, setToo] = useState(true);
  const [force, setForce] = useState(false);
  return (
    <Confirm title="Remove the orchestrator?" action={force ? "Remove and lose the work" : "Remove"} danger={force} onClose={onClose} run={async () => {
      const r = await attempt(() => rpc("orchestrator.remove", { projectId: w.projectId, agents: too, force }), "Removed the orchestrator");
      if (r.ok && location.hash.includes(w.id)) go("/");
      return r.ok;
    }}>
      <p>It forgets its conversation and its tasks. {force ? "What it has on its branch and didn't publish is lost." : "Its branch is saved on this machine first."}</p>
      {agents.length > 0 && <label className="check"><input type="checkbox" checked={too} onChange={(e) => setToo(e.target.checked)} />{agents.length === 1 ? "Remove its agent too" : `Remove its ${agents.length} agents too`}</label>}
      <label className="check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Don't save anything</label>
    </Confirm>
  );
}

/** Changes that are nowhere but here, as far as is known. */
const unpublished = (w: Workspace): boolean => !!w.changes?.files && (!!w.changes.dirty || branchStatus(w).unpublished !== 0);

/** One question for all of them. If some can't be removed it stays, for those. An orchestrator goes without its agents. */
export function RemoveAgents({ list, onClose }: { list: Workspace[]; onClose(): void }) {
  const [left, setLeft] = useState(list);
  const [force, setForce] = useState(false);
  const one = left.length === 1 ? left[0]! : undefined;
  const work = one?.changes?.files ? plural(one.changes.files, "changed file") : undefined;
  const only = one ? [] : left.filter(unpublished);
  return (
    <Confirm title={one ? `Remove ${one.name}?` : `Remove ${plural(left.length, "agent")}?`} action={force ? "Remove and lose the work" : "Remove"} danger={force} onClose={onClose} run={async () => {
      const done = await Promise.all(left.map(async (w) => (await attempt<unknown>(() => (w.role ? rpc("orchestrator.remove", { projectId: w.projectId, agents: false, force }) : rpc("workspace.remove", { id: w.id, force })))).ok));
      const gone = left.filter((_, i) => done[i]);
      if (gone.length) toast(force ? "Removed" : `Removed ${gone.length === 1 ? `${gone[0]!.name}. Its` : `${plural(gone.length, "agent")}. Their`} work is saved in the project's mirror.`);
      if (gone.some((w) => location.hash.includes(w.id))) go("/");
      if (gone.length < left.length) setLeft(left.filter((w) => !gone.includes(w)));
      return gone.length === left.length;
    }}>
      {one ? <p>Its containers and volumes go. {force ? "So does everything it did." : `Its commits${work ? ` and ${work}` : ""} are saved on this machine first.`}</p>
        : <p>Their containers and volumes go. {force ? "So does everything they did." : "Their commits and changed files are saved on this machine first."}</p>}
      {only.length > 0 && <p>With changes that aren't published: {inWords(only)}.</p>}
      <label className="check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Don't save anything</label>
    </Confirm>
  );
}
