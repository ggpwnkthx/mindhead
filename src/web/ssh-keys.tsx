/** SSH keys for agents: making them, saying which hosts they are for, and who has them. Only public halves ever get here; see core/ssh-keys.ts. */

import { Copy, KeyRound, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { plain } from "../core/untrusted.ts";
import { hostText, type NotReached, type SshHostKey, type SshKeyChange, type SshKeyHost, type SshKeyInfo, type SshKeyUse, STILL_REFUSED } from "../shared/ssh-keys.ts";
import type { Workspace } from "../shared/types.ts";
import { Rare } from "./agent-settings.tsx";
import { ago, attempt, message, rpc, titleOf, toast, useApp, useClock } from "./store.ts";
import { Act, Button, Card, Confirm, copy, Field, Hint, IconButton, type Item, List, ListRow, Menu, Notice, PageHead, Pick, Row, Section } from "./ui.tsx";
import "./ssh-keys.css";

export const SSH_KEYS_PATH = "#/settings/ssh-keys";

const when = (at: number) => (ago(at) === "now" ? "just now" : `${ago(at)} ago`);
const noteOf = (k: SshKeyInfo) => (k.note ? plain(k.note, 200) : undefined);
const projectName = (projects: { id: string; name: string }[], id: string) => plain(projects.find((p) => p.id === id)?.name ?? id, 120);
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

const missed = (r: Pick<SshKeyChange, "failed"> & Partial<SshKeyChange>) => [...(r.without ?? []), ...r.failed];
const namesOf = (list: NotReached[]) => listed([...new Set(list.map((w) => plain(w.workspace, 120)))]);

/** Which agents a change of a key didn't get to. For a project's: only while it has the key, or only while it hasn't. */
interface Missed { list: NotReached[]; takenBack?: boolean; of?: { project: string; has: boolean } }

/** A page of the settings. */
export function SshKeys() {
  const { sshKeys } = useApp();
  useClock(60_000);
  const [making, setMaking] = useState(false);
  /** The one made just now, whose public half is wanted next. */
  const [made, setMade] = useState<string>();
  const action = useRef<HTMLDivElement>(null);
  const toAction = () => action.current?.querySelector("button")?.focus();
  return (
    <>
      <PageHead title="SSH keys" actions={<div ref={action}><Button icon={Plus} aria-expanded={making} onClick={() => setMaking(!making)}>Make a key</Button></div>}>For agents to log in to a server or a git host. The private half stays on the machine Mindhead runs on: an agent can use a key you share with its project, but not read it.</PageHead>
      {making && <NewKey onDone={(name) => { setMaking(false); if (name) setMade(name); else toAction(); }} />}
      {sshKeys.length ? sshKeys.map((k) => <KeyCard key={k.name} k={k} made={made === k.name} onDeleted={toAction} />) : !making && <Hint>No SSH keys yet. Make one, put its public half where an agent has to log in, and share it with a project.</Hint>}
    </>
  );
}

function NewKey({ onDone }: { onDone(made?: string): void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    const r = await attempt(() => rpc("sshKey.add", { name: name.trim(), note: note.trim() || undefined }), (k) => `Made ${k.name}. Its public half is shown with it`);
    setBusy(false);
    if (r.ok) onDone(r.value.name);
  };
  return (
    <form className="card" aria-label="A new SSH key" onSubmit={(e) => { e.preventDefault(); void make(); }} onKeyDown={(e) => { if (e.key === "Escape" && !busy) onDone(); }}>
      <Field label="Name" hint="Lower-case letters, digits and dashes, 40 at most."><input autoFocus value={name} maxLength={40} autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value)} placeholder="deploy-shop" /></Field>
      <Field label="What it is for" hint="The agents that get the key see this."><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Deploy the shop to staging" /></Field>
      <div className="row"><Button type="submit" kind="primary" busy={busy} disabled={!name.trim()}>Make the key</Button><Button kind="ghost" disabled={busy} onClick={() => onDone()}>Cancel</Button></div>
    </form>
  );
}

/** The line to put somewhere, and what to keep small there. The same advice as `mindhead ssh-key new` gives. */
function PublicHalf({ k, focus }: { k: SshKeyInfo; focus?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus) box.current?.querySelector("button")?.focus(); }, [focus]);
  return (
    <div className="ssh-public">
      <textarea readOnly rows={3} className="mono" aria-label={`Public half of ${k.name}`} spellCheck={false} value={k.publicKey} onFocus={(e) => e.target.select()} />
      <div className="row" ref={box}><Button icon={Copy} aria-label={`Copy the public half of ${k.name}`} onClick={() => void attempt(() => copy(k.publicKey), "Copied")}>Copy</Button><code className="ssh-print">{k.fingerprint}</code></div>
      <p>Put this line where the agent has to log in. While you share the key, whatever it opens is open to the agent, and to whatever the agent reads. So keep that small:</p>
      <ul>
        <li>A git host: a deploy key for one repository, read-only if that is enough.</li>
        <li>A server: a user of its own with few rights, not yours and not root.</li>
        <li>In <code>authorized_keys</code>, <code>restrict</code> in front of the line takes away forwarding and terminals, and <code>restrict,command="/path/to/deploy"</code> leaves that one command.</li>
      </ul>
    </div>
  );
}

function KeyCard({ k, made, onDeleted }: { k: SshKeyInfo; made: boolean; onDeleted(): void }) {
  const app = useApp();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [behind, setBehind] = useState<Missed>();
  const addButton = useRef<HTMLDivElement>(null);
  const toAdd = () => addButton.current?.querySelector("button")?.focus();
  const names = k.projects.map((id) => projectName(app.projects, id));

  const share = async (id: string, on: boolean) => {
    const project = projectName(app.projects, id);
    setBehind(undefined);
    const r = await attempt(() => rpc("sshKey.share", { name: k.name, projectId: id, on }), (r) => {
      const not = missed(r);
      if (!on) return `Agents of ${project} can't use ${k.name} any more. A connection that is open already can last until it ends, or until you stop the agent${not.length ? `. That didn't get to ${namesOf(not)}, but Mindhead refuses to sign for them` : ""}`;
      return not.length ? `Shared ${k.name} with ${project}, but not every agent can use it yet: not ${namesOf(not)}` : `Every agent of ${project} can use ${k.name} now`;
    });
    if (r.ok) setBehind({ list: missed(r.value), takenBack: !on, of: { project: id, has: on } });
  };
  const removeHost = async (h: SshKeyHost) => {
    toAdd();
    setBehind(undefined);
    const r = await attempt(() => rpc("sshKey.host.delete", { name: k.name, host: h.host, port: h.port }), (r) => `${k.name} isn't for ${hostText(h)} any more. It still opens it, if its public half is there${r.failed.length ? `. That didn't get to ${namesOf(r.failed)} yet` : ""}`);
    if (r.ok) setBehind({ list: missed(r.value) });
  };
  const items: Item[] = app.projects.length
    ? app.projects.map((p): Item => ({ label: plain(p.name, 120), checked: k.projects.includes(p.id), run: () => void share(p.id, !k.projects.includes(p.id)) }))
    : [{ title: "Add a project first" }];
  return (
    <Card className="ssh-key" title={k.name} actions={<IconButton icon={Trash2} label={`Delete ${k.name}`} onClick={() => setDeleting(true)} />}>
      {k.note && <p className="ssh-note">{noteOf(k)}</p>}
      <div>
        <Row label="Projects" note="All agents of these can use it, their orchestrator too">
          <Menu sticky align="end" items={items} trigger={(p) => <Pick aria-label={`Projects that have ${k.name}: ${names.join(", ") || "none"}`} {...p}>{names.join(", ") || "Nobody"}</Pick>} />
        </Row>
        {!!behind?.list.length && (!behind.of || k.projects.includes(behind.of.project) === behind.of.has) && <Notice>
          {behind.takenBack && <p>Taken back, but that didn't get to all of them. {STILL_REFUSED}.</p>}
          {behind.list.map((w, i) => <p key={i}>Not {plain(w.workspace, 120)}: {plain(w.why, 600)}.</p>)}
        </Notice>}
        <Row label="Last used" note={k.lastUse ? <>{when(k.lastUse.at)} by <Who use={k.lastUse} /></> : "Never"}>{null}</Row>
      </div>
      <div className="ssh-hosts">
        <h3 id={`ssh-hosts-${k.name}`}>Hosts</h3>
        {k.hosts.length ? (
          <ul aria-labelledby={`ssh-hosts-${k.name}`}>{k.hosts.map((h) => (
            <li key={`${h.host}:${h.port}`}>
              <div>
                <b>{hostText(h)}</b>
                <Fingerprints keys={h.hostKeys} />
              </div>
              <IconButton icon={X} label={`Remove ${hostText(h)} from ${k.name}`} onClick={() => void removeHost(h)} />
            </li>
          ))}</ul>
        ) : <p className="muted">None named. Agents get to know a host, and one with an allowlist can reach it, once it is added here.</p>}
        <div ref={addButton}><Button kind="ghost" icon={Plus} aria-expanded={adding} aria-label={`Add a host to ${k.name}`} onClick={() => setAdding(!adding)}>Add a host</Button></div>
        {adding && <NewHost k={k} onDone={(list) => { setAdding(false); if (list) setBehind({ list }); toAdd(); }} />}
      </div>
      {made ? <PublicHalf k={k} focus /> : <Rare title="Public half"><PublicHalf k={k} /></Rare>}
      <Uses k={k} />
      {deleting && <Confirm title={`Delete ${k.name}?`} action="Delete" danger onClose={() => setDeleting(false)} run={async () => {
        const r = await attempt(() => rpc("sshKey.delete", { name: k.name }), (r) => `Deleted ${k.name}. Remove its public half where you put it, too${r.failed.length ? `. That didn't get to ${namesOf(r.failed)}, but Mindhead refuses to sign for them` : ""}`);
        // Its card goes with it.
        if (r.ok) setTimeout(onDeleted);
        return r.ok;
      }}>
        <p>{names.length ? `Agents of ${listed(names)} lose it at once.` : "No project has it."} It can't be brought back. Remove its public half where you put it, too.</p>
      </Confirm>}
    </Card>
  );
}

const Fingerprints = ({ keys }: { keys: SshHostKey[] }) => <>{keys.map((h) => <small key={h.fingerprint}><code>{h.fingerprint}</code> {h.type}</small>)}</>;

interface Found { host: string; port: number; user?: string; given: boolean; hostKeys: SshHostKey[] }

/** Looks for the host's own keys first, and keeps them only once a person has said that they are right. */
function NewHost({ k, onDone }: { k: SshKeyInfo; /** With whom a host that was kept didn't get to. */ onDone(missed?: NotReached[]): void }) {
  const [v, setV] = useState({ host: "", port: "", user: "", lines: "" });
  const [found, setFound] = useState<Found>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  // What was found is for what was asked.
  const set = (patch: Partial<typeof v>) => { setV((now) => ({ ...now, ...patch })); setFound(undefined); setError(undefined); };
  // To be read out, and not to the button that keeps them: an Enter too many would take them unseen.
  useEffect(() => { if (found) region.current?.focus(); }, [found]);
  const look = async () => {
    if (busy || !v.host.trim()) return;
    const port = v.port.trim();
    if (port && !/^\d+$/.test(port)) return setError(`"${port}" isn't a port.`);
    setBusy(true);
    setFound(undefined);
    setError(undefined);
    const lines = v.lines.trim();
    try {
      const r = await rpc("sshKey.host.look", { host: v.host.trim(), port: port ? Number(port) : undefined, hostKeys: lines ? lines.split("\n") : undefined });
      setFound({ ...r, user: v.user.trim() || undefined, given: !!lines });
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  };
  const keep = async () => {
    const { host, port, user, hostKeys } = found!;
    const r = await attempt(() => rpc("sshKey.host.put", { name: k.name, host, port, user, hostKeys: hostKeys.map((h) => `${h.type} ${h.key}`) }), (r) => `${k.name} is for ${hostText({ host, port, user })} now${missed(r).length ? `, but not yet at ${namesOf(missed(r))}` : ""}`);
    if (r.ok) onDone(missed(r.value));
  };
  const before = found && k.hosts.find((h) => h.host === found.host && h.port === found.port);
  const changed = !!before && before.hostKeys.map((h) => h.fingerprint).sort().join() !== found!.hostKeys.map((h) => h.fingerprint).sort().join();
  return (
    <form className="ssh-add" aria-label={`A host for ${k.name}`} onSubmit={(e) => { e.preventDefault(); void look(); }} onKeyDown={(e) => { if (e.key === "Escape" && !busy) onDone(); }}>
      <div className="ssh-where">
        <Field label="Host"><input autoFocus value={v.host} readOnly={busy} autoComplete="off" spellCheck={false} onChange={(e) => set({ host: e.target.value })} placeholder="github.com" /></Field>
        <Field label="Port"><input inputMode="numeric" value={v.port} readOnly={busy} onChange={(e) => set({ port: e.target.value })} placeholder="22" /></Field>
        <Field label="User"><input value={v.user} readOnly={busy} autoComplete="off" spellCheck={false} onChange={(e) => set({ user: e.target.value })} placeholder="git" /></Field>
      </div>
      <Rare title="Give the host's keys yourself"><Field label="The host's public keys" hint="Lines as in known_hosts, for a host that this machine can't ask."><textarea rows={3} className="mono" spellCheck={false} value={v.lines} readOnly={busy} onChange={(e) => set({ lines: e.target.value })} placeholder="ssh-ed25519 AAAA..." /></Field></Rare>
      {error && <Notice tone="failed">{plain(error, 500)}</Notice>}
      {found && (
        <div className="ssh-found" ref={region} tabIndex={-1} role="group" aria-labelledby={`ssh-found-${k.name}`} aria-describedby={`ssh-compare-${k.name}`}>
          <b id={`ssh-found-${k.name}`}>{found.given ? "The keys you gave for" : "What answers at"} {hostText(found)} {found.given ? "are" : "has these keys"}:</b>
          <Fingerprints keys={found.hostKeys} />
          {changed && <Notice>These aren't the ones kept for this host. Keeping them takes the place of those.</Notice>}
          <p id={`ssh-compare-${k.name}`}>Compare them with what the service itself says, on its web page or on its console. If none is the same, something else may be answering in its place.</p>
          <div className="row"><Act kind="primary" run={keep}>They match, keep them</Act><Button onClick={() => { toast("Nothing was kept"); onDone(); }}>Don't keep them</Button></div>
        </div>
      )}
      {!found && <div className="row"><Button type="submit" kind="primary" busy={busy} disabled={!v.host.trim()}>Look for its keys</Button><Button kind="ghost" disabled={busy} onClick={() => onDone()}>Cancel</Button></div>}
    </form>
  );
}

/** By its name then, with a way there while it is still around. */
function Who({ use }: { use: SshKeyUse }) {
  const w = useApp().workspaces.find((x) => x.id === use.workspaceId);
  return w ? <a href={`#/w/${w.id}`}>{plain(titleOf(w), 120)}</a> : <>{plain(use.workspace, 120)} (gone)</>;
}

/** The record of signatures, read when somebody opens it, and again after a new one. */
function Uses({ k }: { k: SshKeyInfo }) {
  const [open, setOpen] = useState(false);
  const [uses, setUses] = useState<SshKeyUse[]>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!open) return;
    let gone = false;
    rpc("sshKey.log", { name: k.name }).then((r) => { if (!gone) { setUses(r); setError(undefined); } }, (err) => { if (!gone) setError(message(err)); });
    return () => { gone = true; };
  }, [open, k.name, k.lastUse?.at]);
  return (
    <Rare title="Record of uses" onToggle={setOpen}>
      {error ? <Notice tone="failed">{plain(error, 500)}</Notice>
        : !uses ? <Hint small>Reading it</Hint>
        : !uses.length ? <Hint small>Not used yet.</Hint>
        : <ul className="ssh-uses" aria-label={`Uses of ${k.name}`}>{uses.map((u, i) => <li key={i}><time dateTime={new Date(u.at).toISOString()}>{new Date(u.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time><Who use={u} /></li>)}</ul>}
    </Rare>
  );
}

// ── Where somebody else looks for them ───────────────────────────────────

/** In a project's settings: what its agents have, one on each line. */
export function ProjectSshKeys({ projectId }: { projectId: string }): ReactNode {
  const has = useApp().sshKeys.filter((k) => k.projects.includes(projectId));
  if (!has.length) return "None. Its agents log in with no key of yours";
  return has.map((k) => <span key={k.name} className="ssh-line">{k.name}{k.note && `: ${noteOf(k)}`}</span>);
}

/** In an agent's Environment tab. */
export function WorkspaceSshKeys({ w }: { w: Workspace }) {
  const app = useApp();
  const shared = app.sshKeys.filter((k) => k.projects.includes(w.projectId));
  // As the controller has it: root on such a host could use them.
  const host = app.hosts.find((h) => h.id === w.hostId);
  const off = host?.logins === false;
  const has = off ? [] : shared;
  if (!app.sshKeys.length) return null;
  // Its project having them doesn't mean that they work here.
  const why = !off && has.length && w.sshKeysWhy ? plain(w.sshKeysWhy, 600) : undefined;
  return (
    <Section title="SSH keys" side={<span className="muted">{has.length ? `${has.length} shared with ${why ? "its project" : "it"}` : "None"}</span>} folded={!has.length}>
      <Hint small>{off && shared.length ? `None here, because logins are kept off ${plain(host!.name, 120)}.` : why ? `Its project has ${has.length > 1 ? "these" : "this one"}, but ${why}.` : has.length ? "It can log in with these. It can't read them." : "Its project has none."} <a href={SSH_KEYS_PATH}>Share or take back under SSH keys</a></Hint>
      {has.length > 0 && <List>{has.map((k) => <ListRow key={k.name} icon={KeyRound} title={k.name} note={noteOf(k)} />)}</List>}
    </Section>
  );
}
