/** An agent or an orchestrator restarted in its place with other settings: what is asked first, and what shows while it waits for the end of a turn. */

import { useEffect, useId, useState } from "react";
import { plain } from "../core/untrusted.ts";
import { midTurn } from "../shared/organizing.ts";
import { atPrompt, promptLine } from "../shared/prompt.ts";
import type { SkillPick } from "../shared/skills.ts";
import { type AppState, crewOf, type Workspace } from "../shared/types.ts";
import { modelFor } from "./levels.ts";
import { loginNote } from "./login-words.ts";
import { ModelPick, modelName } from "./models.tsx";
import { Waits } from "./needs.tsx";
import { attempt, rpc, titleOf, useApp } from "./store.ts";
import { Act, Button, Choice, Dialog, Notice, Row, Segmented } from "./ui.tsx";
import { sameSkillPick, SkillPicker, skillPickId } from "./workspace-skills.tsx";
import "./restart.css";

/** One that is being made or removed, or that can't be reached, has to get over that first. */
export const canRestart = (w: Pick<Workspace, "state" | "archivedAt">): boolean => !w.archivedAt && ["running", "stopped", "error"].includes(w.state);

const harnessName = (app: AppState, id: string) => app.harnesses.find((h) => h.id === id)?.name ?? id;
const modelWords = (app: AppState, w: Workspace, harness: string, id: string | undefined) => (id ? modelName(app, w.projectId, harness, id) : "default model");

/** The orchestrator's agents have what its crew may use. Anybody else has every harness that can take a conversation over. */
function harnessesFor(app: AppState, w: Workspace) {
  const project = app.projects.find((p) => p.id === w.projectId)!;
  const led = !w.role && app.workspaces.some((x) => x.id === w.parentId && x.role);
  const may = led ? crewOf(project).harnesses : undefined;
  return { led, list: app.harnesses.filter((h) => h.id === w.harness || (h.id !== "shell" && (!may || may.includes(h.id)))) };
}

/** What another harness starts with if nobody picks a model: the same as a new agent on it. */
function usualModel(app: AppState, w: Workspace, harness: string, led: boolean): string {
  const crew = led ? app.models[w.projectId]?.[harness]?.crew : undefined;
  return crew ? crew.model ?? "" : modelFor(app, app.projects.find((p) => p.id === w.projectId)!, harness).value;
}

const CUT = { value: "now" as const, label: "Now, and cut this turn short" };
export function RestartDialog({ w, onClose }: { w: Workspace; onClose(): void }) {
  const app = useApp();
  const whyId = useId();
  const { led, list } = harnessesFor(app, w);
  const strangers = w.role ? [] : w.publicSkills ?? [];
  // Keep the saved commit in the picker so the person can see which copy the agent has.
  const had: SkillPick[] = w.role ? [] : [...(w.skills ?? []).map((id) => { const source = id.includes("/") && w.givenSkills?.find((g) => g.pick === id)?.source; return source ? { id, commit: source.commit } : id; }), ...strangers.map((s) => s.id)];
  const has = had.map(skillPickId);
  const [harness, setHarness] = useState(w.harness);
  /** By harness, so that a look at another one loses nothing. */
  const [models, setModels] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState(had);
  const [when, setWhen] = useState<"after" | "now">("after");
  const [others, setOthers] = useState<string[]>([]);
  const running = w.state === "running";
  useEffect(() => { if (running) void rpc("workspace.others", { id: w.id }).then(setOthers, () => {}); }, [w.id, running]);

  const h = app.harnesses.find((x) => x.id === harness);
  const other = harness !== w.harness;
  const was = w.model ?? "";
  const model = models[harness] ?? (other ? usualModel(app, w, harness, led) : was);
  // A harness without a folder for them would be refused with any.
  const skills = h?.takesSkills ? picked : [];
  const reskilled = skills.length !== had.length || skills.some((s) => !had.some((p) => sameSkillPick(s, p)));
  // The server can keep saved copies when skills are omitted. An explicit list resolves repository picks against the current index.
  const available = app.skillRepos.flatMap((r) => r.skills).filter((s) => !s.why);
  const unpickable = reskilled ? skills.flatMap((s) => typeof s === "string" || available.some((p) => sameSkillPick(s, p)) ? [] : [s.id]) : [];
  const skillWhy = unpickable.length ? `To change skills, pick ${unpickable.join(", ")} at the current commit or drop the saved ${unpickable.length === 1 ? "copy" : "copies"}.` : undefined;
  const changed = other || model !== was || reskilled;
  const fits = canRestart(w);
  const ways = ["another harness", ...(h?.picks && h.switches ? ["another model"] : []), ...(h?.takesSkills && !w.role ? ["other skills"] : [])];
  const why = !fits ? "It is busy. Try again in a moment." : changed ? skillWhy : `Nothing has changed yet. Pick ${ways.join(", ").replace(/, ([^,]*)$/, " or $1")}.`;

  const prompt = running && atPrompt(w.agent);
  const turn = midTurn(w);
  const now = prompt || (turn && when === "now");
  const later = turn && !now;
  const line = prompt ? promptLine(w.agent) : undefined;

  const run = async () => {
    if (why) return;
    const settings = {
      ...(other ? { harness } : {}),
      ...(other ? { model: model || undefined } : model !== was ? { model } : {}),
      ...(now ? { force: true } : {}),
    };
    const own = reskilled ? { skills: skills.filter((s) => !strangers.some((x) => x.id === s)), publicSkills: strangers.filter((s) => skills.includes(s.id)) } : {};
    const name = titleOf(w);
    const job = attempt(() => (w.role ? rpc("orchestrator.restart", { projectId: w.projectId, ...settings }) : rpc("workspace.restart", { id: w.id, ...settings, ...own })), (r) => (r.queued ? `${name} restarts after this turn` : r.workspace.state === "running" ? `Restarted ${name}` : `${name} has these settings once it's started`));
    // Lining it up takes no time. The restart itself does, and its page shows how that goes.
    if (!later || (await job).ok) onClose();
  };

  return (
    <Dialog title={w.role ? "Restart the orchestrator with…" : `Restart ${w.name} with…`} onClose={onClose} footer={<>
      {why && <small className="restart-why" id={whyId}>{why}</small>}
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Act kind="primary" aria-disabled={!!why || undefined} aria-describedby={why ? whyId : undefined} run={run}>{!running ? "Use at the next start" : later ? "Restart after this turn" : "Restart now"}</Act>
    </>}>
      <div>
        <Row label="Harness" note={loginNote(app, harness, w.projectId)}>
          <Choice label={`Harness: ${harnessName(app, harness)}`} value={harness} onChange={setHarness} options={list.map((x) => ({ value: x.id, label: x.name, note: loginNote(app, x.id, w.projectId) }))} />
        </Row>
        {h?.picks && (other || h.switches
          ? <Row label="Model"><ModelPick there={!other} restart projectId={w.projectId} harnesses={[harness]} value={{ [harness]: model }} onChange={(id, m) => setModels((old) => ({ ...old, [id]: m }))} /></Row>
          : <Row label="Model" note={`${h.name} keeps the model that a conversation has.`}>{modelWords(app, w, harness, w.model)}</Row>)}
        {!w.role && (!h?.takesSkills ? has.length > 0 && <Row label="Skills" note={`${h?.name ?? harness} takes no skills, so it goes on without ${has.join(", ")}.`}>None</Row>
          : <Row label="Skills" note={picked.map(skillPickId).join(", ") || "Only those shared with the project"}>
            <SkillPicker label="Skills" also={had.map((pick) => ({ pick, note: strangers.some((s) => s.id === pick) ? "Public" : "It can't be picked any more." }))} picked={picked} onPick={(s) => setPicked((old) => {
              const without = old.filter((x) => skillPickId(x) !== skillPickId(s));
              return old.some((x) => sameSkillPick(x, s)) ? without : [...without, s];
            })} />
          </Row>)}
        {turn && <Row label="When" note={prompt ? <>It waits at a prompt in its terminal{line && <>: <q>{line}</q></>}. The turn can't end before that is answered, so it can only restart now, and the prompt goes with it.</> : undefined}>
          <Segmented<"after" | "now"> follow label="When" value={now ? "now" : "after"} onChange={(v) => setWhen(v)} options={prompt ? [CUT] : [{ value: "after", label: "After this turn" }, CUT]} />
        </Row>}
      </div>
      <p role="status">{other ? `Its workspace, branch and work stay. Its conversation doesn't carry over: ${harnessName(app, harness)} starts with a handover of the task, what was said since, and where the work stands.` : "Its conversation, workspace and work stay."}</p>
      {/* With the same harness only the agent's program is started over, and its container stays up. */}
      {other && running && others.length > 0 && <Notice>What else runs in there ends: {others.join(", ")}.</Notice>}
    </Dialog>
  );
}

/** What a restart that is lined up changes, in a few words. */
export function restartChanges(app: AppState, w: Workspace): string {
  const p = w.restartPending;
  if (!p) return "";
  const harness = p.harness ?? w.harness;
  const other = harness !== w.harness;
  const [before, after] = [modelWords(app, w, w.harness, w.model), modelWords(app, w, harness, other || p.model !== undefined ? p.model : w.model)];
  const skills = p.skills || p.publicSkills ? [...(p.skills ?? w.skills ?? []), ...(p.publicSkills ?? w.publicSkills ?? []).map((s) => s.id)] : undefined;
  return [
    other && `${harnessName(app, w.harness)} → ${harnessName(app, harness)}`,
    before !== after && `${before} → ${after}`,
    skills && (skills.length ? `skills: ${skills.join(", ")}` : "no skills of its own"),
  ].filter(Boolean).join(", ").slice(0, 500) || "The same settings";
}

const TITLE = "Restarts after this turn";
const takeBack = (w: Workspace) => attempt(() => rpc("workspace.restart.cancel", { id: w.id }), `${titleOf(w)} goes on as it is`);

/** On its page, below the header: the restart that is lined up, or why the last one that was didn't work. */
export function RestartBar({ w, again }: { w: Workspace; again(): void }) {
  const app = useApp();
  if (w.archivedAt) return null;
  if (w.restartPending) return <div className="restart-waits"><Waits look={{ tone: "next", label: "Lined up" }} title={TITLE} actions={<Act run={() => takeBack(w)}>Take back</Act>}>{restartChanges(app, w)}</Waits></div>;
  if (w.restartError) return <div className="restart-waits"><Waits tone="failed" look={{ tone: "failed", label: "Failed" }} title="It couldn't be restarted" actions={<>
    <Button onClick={again}>Restart with…</Button>
    <Act run={() => attempt(() => rpc("workspace.restart.cancel", { id: w.id }))}>Got it</Act>
  </>}>{plain(w.restartError, 4000)}</Waits></div>;
  return null;
}

/** The same in a row or on a card. */
export function RestartNote({ w }: { w: Workspace }) {
  const app = useApp();
  if (!w.restartPending || w.archivedAt) return null;
  const words = `${TITLE}: ${restartChanges(app, w)}`;
  return <div className="restart-note"><span>{words}</span><Act aria-label={`Take back the restart of ${titleOf(w)}`} run={() => takeBack(w)}>Take back</Act></div>;
}
