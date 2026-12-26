/** Public skills that a person decides about: what one is, in the Inbox, and what was decided, in a project's settings. */

import { useEffect, useRef, useState } from "react";
import { assessedBy, FINDING_WORDS, verdictWords } from "../shared/assessments.ts";
import { withoutControls } from "../shared/plain.ts";
import { waitingFor } from "../shared/skills.ts";
import type { InboxItem, SkillAssessment, SkillDecision } from "../shared/types.ts";
import type { ApiResult } from "../server/api.ts";
import { Rare } from "./agent-settings.tsx";
import { clearDraft, useDraft } from "./drafts.ts";
import { Waits } from "./needs.tsx";
import { pathOf } from "./route.ts";
import { fileText, SKILL_MD, sizeOf, sizeText } from "./skills-data.ts";
import { ago, attempt, message, plural, rpc, useApp } from "./store.ts";
import { Act, Button, Hint, Spinner } from "./ui.tsx";
import "./public-skill.css";

type Look = ApiResult<"skill.public.get">;

/** A stranger wrote it, so it is shown as text and nothing in it is a link, a picture or a heading. */
const Quoted = ({ label, text }: { label: string; text: string }) => <blockquote className="skill-quote"><pre tabIndex={0} aria-label={label}>{withoutControls(text)}</pre></blockquote>;

/** What can run comes before the text, so that nobody has to find it in there. */
export function SkillContent({ look: { files, exec, runs } }: { look: Look }) {
  const paths = Object.keys(files).sort((a, b) => Number(b === SKILL_MD) - Number(a === SKILL_MD) || a.localeCompare(b));
  const nothing = !runs.scripts.length && !runs.commands.length && !runs.tools && !runs.hooks && !runs.plugin && !runs.hidden.length && !runs.addresses.length;
  return (
    <>
      <section className="skill-runs">
        <h3>What can run</h3>
        {nothing && <Hint>No scripts, commands, tools or addresses were found in it. Its instructions can still ask the agent to do anything.</Hint>}
        <ul>
          {runs.commands.length > 0 && <li><b>{plural(runs.commands.length, "command")} in SKILL.md</b> that Claude Code runs as soon as the skill is used, before its model sees the text:{runs.commands.map((c, i) => <Quoted key={i} label="Command" text={c} />)}</li>}
          {runs.scripts.length > 0 && <li><b>{plural(runs.scripts.length, "script")}</b>, which the agent can run: {runs.scripts.map((f, i) => <span key={f}>{i > 0 && ", "}<code>{withoutControls(f)}</code></span>)}</li>}
          {runs.tools && <li><b>allowed-tools</b> lets the agent use these tools without asking: <code>{withoutControls(runs.tools)}</code></li>}
          {runs.hooks && <li><b>hooks</b>, which Claude Code runs by itself on events:<Quoted label="Hooks" text={runs.hooks} /></li>}
          {runs.plugin && <li><b>It is a plugin as well</b> (<code>.claude-plugin</code>), and can bring hooks and servers of its own.</li>}
          {runs.hidden.length > 0 && <li><b>Characters that can't be seen</b> are in {runs.hidden.map(withoutControls).join(", ")}. The agent reads them, and they are left out below.</li>}
          {runs.addresses.length > 0 && <li><b>{plural(runs.addresses.length, "address", "addresses")}</b> in its files: {runs.addresses.map((a, i) => <span key={a}>{i > 0 && ", "}<code>{withoutControls(a)}</code></span>)}</li>}
        </ul>
      </section>
      <section className="skill-text">
        <h3>Its text</h3>
        <Hint>Written by whoever keeps the repository, for the agent. It says nothing on behalf of Mindhead.</Hint>
        <Quoted label="SKILL.md" text={fileText(files[SKILL_MD]!) ?? "SKILL.md is too big to show here, or is no text."} />
      </section>
      <section>
        <h3>Its files <span className="muted">{paths.length}</span></h3>
        {paths.map((path) => path === SKILL_MD ? <p key={path} className="skill-file">{path} <small className="muted">{sizeText(sizeOf(files[path]!))}</small></p> : <SkillFile key={path} path={path} data={files[path]!} runs={exec.includes(path) || runs.scripts.includes(path)} />)}
      </section>
    </>
  );
}

/** What a model said about it. Its words, and the skill's, are shown as quotes. No word in here says that a skill is safe. */
export function Assessed({ rev, waited }: { rev: string; /** It is asked about before there was one. */ waited?: boolean }) {
  const app = useApp();
  const a = app.assessments.find((x) => x.id === rev);
  if (!a) return waited ? <section className="skill-assessed"><h3>Assessment</h3><Hint>No model has looked at it. You can have that done first, in the project's settings.</Hint></section> : null;
  const by = `${assessedBy(a, app.harnesses.find((h) => h.id === a.harness)?.name ?? a.harness)}, ${new Date(a.at).toLocaleDateString()}`;
  return (
    <section className={`skill-assessed ${a.verdict}`}>
      <h3>Assessment: {verdictWords(a)}</h3>
      <Hint>By {by}. A model read it for threats. It can miss them, and a skill can be written to fool it.</Hint>
      {a.why && <Quoted label="Why it is unclear" text={a.why} />}
      {a.findings.length > 0 && <ul>{a.findings.map((f, i) => <Found key={i} finding={f} />)}</ul>}
      {!!a.unread?.length && a.findings.length > 0 && <Hint>No model has seen {a.unread.map(withoutControls).join(", ")}, because it isn't text.</Hint>}
    </section>
  );
}

const Found = ({ finding: f }: { finding: SkillAssessment["findings"][number] }) => (
  <li><b>{FINDING_WORDS[f.kind]}</b>, in <code>{withoutControls(f.file)}</code>{f.line && ` line ${f.line}`}. The model says: <q>{withoutControls(f.why)}</q>{f.quote && <Quoted label="From the skill" text={f.quote} />}</li>
);

function SkillFile({ path, data, runs }: { path: string; data: string; runs: boolean }) {
  const [open, setOpen] = useState(false);
  const text = open ? fileText(data) : undefined;
  return (
    <Rare title={withoutControls(path)} note={`${sizeText(sizeOf(data))}${runs ? ", can be run" : ""}`} onToggle={setOpen}>
      {open && (text === undefined ? <Hint>It is no text, or too big to show here.</Hint> : <Quoted label={path} text={text} />)}
    </Rare>
  );
}

function useLook(rev: string): { look?: Look; error?: string } {
  const [got, setGot] = useState<{ rev: string; look?: Look; error?: string }>();
  useEffect(() => {
    let gone = false;
    rpc("skill.public.get", { rev }).then((look) => { if (!gone) setGot({ rev, look }); }, (err) => { if (!gone) setGot({ rev, error: message(err) }); });
    return () => { gone = true; };
  }, [rev]);
  return got?.rev === rev ? got : {};
}

/** In the Inbox there is all of it. Elsewhere it says what is asked, and leads there. */
export function SkillWish({ item, inInbox, onDone }: { item: InboxItem; inInbox: boolean; onDone?(): void }) {
  const skill = item.skill!;
  const app = useApp();
  const { look, error } = useLook(skill.rev);
  const draft = `refuse ${item.id}`;
  const [reason, setReason] = useDraft(draft);
  const deciding = useRef(false);
  const [busy, setBusy] = useState<boolean>();
  const decide = async (approve: boolean) => {
    if (deciding.current) return;
    deciding.current = true;
    setBusy(approve);
    try {
      if (!(await attempt(() => rpc("inbox.skill", { id: item.id, approve, reason: approve ? undefined : reason }), approve ? "Approved" : "Refused")).ok) return;
      clearDraft(draft, reason);
      onDone?.();
    } finally {
      deciding.current = false;
      setBusy(undefined);
    }
  };
  if (!inInbox) return <Waits tone="needs" title={item.body} actions={<a className="btn" data-next="" href={`#${pathOf({ page: "inbox", item: item.id })}`}>Read the skill</a>}>{waits(item, app.tasks)}</Waits>;
  const url = app.skillRepos.find((r) => r.id === skill.repository)?.url;
  return (
    <div className="skill-entry">
      <Waits tone="needs" title={item.body} actions={<Button kind="primary" busy={busy === true} disabled={!look || busy !== undefined} onClick={() => void decide(true)}>Approve</Button>} form={
        <form className="answer-form" onSubmit={(e) => { e.preventDefault(); void decide(false); }}>
          <input data-next="" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why not, for the orchestrator (optional)" aria-label="Why not" readOnly={busy !== undefined} />
          <Button type="submit" busy={busy === false} disabled={busy !== undefined}>Refuse</Button>
        </form>
      }>{waits(item, app.tasks)}</Waits>
      <p>A stranger wrote this skill. An agent that gets it follows its text and can run its files, with the key or login it works with. What you approve is this content, for this project: changed content is asked about again.</p>
      <dl className="skill-origin">
        <dt>Repository</dt><dd>{withoutControls(skill.repository)}{url && <small className="muted"> {withoutControls(url)}</small>}</dd>
        <dt>Folder</dt><dd><code>{withoutControls(skill.path)}</code></dd>
        <dt>Commit</dt><dd><code>{skill.commit}</code></dd>
        <dt>Content</dt><dd><code>{skill.rev.slice(0, 20)}</code></dd>
      </dl>
      <Assessed rev={skill.rev} waited />
      {look ? <SkillContent look={look} /> : error ? <Hint>{error}</Hint> : <Spinner>Reading the skill</Spinner>}
    </div>
  );
}

function waits(item: InboxItem, tasks: Parameters<typeof waitingFor>[1]): string {
  const names = waitingFor(item, tasks).map((t) => t.name);
  return names.length ? `For ${names.length === 1 ? "the task" : "the tasks"} ${names.join(" and ")}, which ${names.length === 1 ? "waits" : "wait"} for this. Others go on.` : "";
}

/** What was decided in a project, to look at again and to decide otherwise. */
export function SkillDecisions({ projectId }: { projectId: string }) {
  const all = useApp().skillDecisions.filter((d) => d.projectId === projectId).toSorted((a, b) => b.at - a.at);
  return all.length > 0 && <Rare title="Decided about public skills" note={`${all.filter((d) => d.approved).length} approved, ${all.filter((d) => !d.approved).length} refused`}>{all.map((d) => <Decided key={d.id} decision={d} />)}</Rare>;
}

function Decided({ decision: { projectId, skill, approved, reason, at } }: { decision: SkillDecision }) {
  const [open, setOpen] = useState(false);
  const say = (approve: boolean | undefined, done: string) => attempt(() => rpc("skill.public.decide", { projectId, rev: skill.rev, approve }), done);
  return (
    <Rare title={withoutControls(skill.id)} note={`${approved ? "Approved" : "Refused"} ${ago(at)}, at ${skill.commit.slice(0, 10)}`} onToggle={setOpen}>
      {reason && <p>Why not: {reason}</p>}
      <div className="row">
        {approved ? <Act run={() => say(false, "Refused from now on")}>Refuse from now on</Act> : <Act run={() => say(true, "Approved")}>Approve after all</Act>}
        <Act kind="ghost" run={() => say(undefined, "It is asked about again")}>Ask me again</Act>
      </div>
      {approved && <Hint>Agents that have it already keep it.</Hint>}
      {open && <Assessed rev={skill.rev} />}
      {open && <DecidedContent rev={skill.rev} />}
    </Rare>
  );
}

function DecidedContent({ rev }: { rev: string }) {
  const { look, error } = useLook(rev);
  return look ? <SkillContent look={look} /> : error ? <Hint>{error}</Hint> : <Spinner>Reading the skill</Spinner>;
}
