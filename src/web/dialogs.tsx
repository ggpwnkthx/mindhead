/** Publishing and removing a workspace. */

import { useEffect, useState } from "react";
import { newest, type Commit, type Workspace } from "../shared/types.ts";
import { branchOf, branchStatus } from "./repo.ts";
import { attempt, go, plural, rpc, toast, useApp } from "./store.ts";
import { Act, Button, Confirm, Dialog, Field, Notice } from "./ui.tsx";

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

/** At work, about to be, or waiting for a word in the middle of it. */
const midTurn = (w: Workspace) => w.state === "running" && ["starting", "working", "waiting"].includes(w.agent.state);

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

export function RemoveDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  return w.role ? <RemoveOrchestrator w={w} onClose={onClose} /> : <RemoveAgent w={w} onClose={onClose} />;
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

function RemoveAgent({ w, onClose }: { w: Workspace; onClose(): void }) {
  const [force, setForce] = useState(false);
  const work = w.changes?.files ? plural(w.changes.files, "changed file") : undefined;
  return (
    <Confirm title={`Remove ${w.name}?`} action={force ? "Remove and lose the work" : "Remove"} danger={force} onClose={onClose} run={async () => {
      const r = await attempt(() => rpc("workspace.remove", { id: w.id, force }), force ? "Removed" : `Removed ${w.name}. Its work is saved in the project's mirror.`);
      if (r.ok && location.hash.includes(w.id)) go("/");
      return r.ok;
    }}>
      <p>Its containers and volumes go. {force ? "So does everything it did." : `Its commits${work ? ` and ${work}` : ""} are saved on this machine first.`}</p>
      <label className="check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Don't save anything</label>
    </Confirm>
  );
}
