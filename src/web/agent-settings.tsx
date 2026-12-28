/**
 * What an agent starts with, and what an orchestrator may use: each choice is
 * one component, the same wherever it is shown. A project's settings are their
 * home. The box for a new agent and a schedule show the same rows for theirs
 * alone, and say what comes from the project. See levels.ts.
 */

import { FolderGit2, Globe, Lock, ShieldHalf } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { crewOf, type AppState, type Crew, type EgressMode, type ProjectConfig, type VmMode } from "../shared/types.ts";
import { AllowedModels } from "./allowed.tsx";
import { hostsIn, origin, type Own, type Start } from "./levels.ts";
import { loginNote } from "./login-words.ts";
import { ModelPick, modelName } from "./models.tsx";
import { AT_ONCE, Several, START_LIMITS, useCrew } from "./orchestrator.tsx";
import { settingPath } from "./settings-index.ts";
import { SkillDecisions } from "./public-skill.tsx";
import { setSkillProject } from "./skills-data.ts";
import { plural, useApp } from "./store.ts";
import { Choice, type Item, Menu, Pick, Row, Switch } from "./ui.tsx";
import { VM_NAME } from "./vms.ts";
import "./agent-settings.css";

export const NETWORKS: { value: EgressMode; label: string; note: string }[] = [
  { value: "open", label: "Open network", note: "The internet, and whatever the host can reach" },
  { value: "public", label: "Public only", note: "Not the host's network, not cloud metadata" },
  { value: "allowlist", label: "Allowlist", note: "Only hosts you list, the harness's own, and package registries" },
];
const VM_WORDS: Record<VmMode, string> = { off: "no virtual machines", emulated: "emulated virtual machines", kvm: "virtual machines with KVM" };
const KVM_NOTE = "KVM exposes the host kernel’s virtualization interface to this agent.";

export const NET_ICON = { open: Globe, public: ShieldHalf, allowlist: Lock };
export const networkName = (mode: EgressMode) => NETWORKS.find((n) => n.value === mode)!.label;

/** A row that can be found: `spot` is the end of its address, see settings-index.ts. */
export function Setting({ spot, label, note, children }: { spot?: string; label: string; note?: ReactNode; children: ReactNode }) {
  return <Row label={label} note={spot || note ? <>{spot && <span id={`set-${spot}`} />}{note}</> : undefined}>{children}</Row>;
}

/** What is rarely needed, folded away, with a few words on what is in there now. */
export function Rare({ title, note, children, onToggle }: { title: string; note?: string; children: ReactNode; onToggle?(open: boolean): void }) {
  return <details className="rare" onToggle={onToggle && ((e) => onToggle(e.currentTarget.open))}><summary>{title}{note && <small>{note}</small>}</summary><div>{children}</div></details>;
}

/** Saves when it's left, or on Enter. */
export function TextSetting({ value, onSave, placeholder, label, mono, number }: { value: string; onSave(value: string): void; placeholder?: string; label: string; mono?: boolean; number?: boolean }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input value={text} placeholder={placeholder} aria-label={label} className={mono ? "mono" : ""} inputMode={number ? "decimal" : undefined} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text.trim() !== value) onSave(text.trim()); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setText(value); }} />;
}

/** One host on each line. `live` hands on every change, for a box that can be sent off while the cursor is still in here. */
function AllowedHosts({ value, live, onChange }: { value: string[]; live: boolean; onChange(hosts: string[]): void }) {
  const [text, setText] = useState(value.join("\n"));
  // What is being typed isn't tidied up under the cursor.
  useEffect(() => setText((now) => (hostsIn(now).join() === value.join() ? now : value.join("\n"))), [value.join()]);
  const done = () => { if (hostsIn(text).join() !== value.join()) onChange(hostsIn(text)); };
  return <textarea rows={4} className="mono" aria-label="Allowed hosts" spellCheck={false} value={text} placeholder={"api.example.com\n*.example.org\ndb.example.com:5432"} onChange={(e) => { setText(e.target.value); if (live) onChange(hostsIn(e.target.value)); }} onBlur={done} />;
}

/** Whose agents get something: every project, those to come included, or some. */
export function ProjectsPick({ label, value, onChange, none = {}, busy, title, foot }: { label: string; value: "all" | string[]; onChange(value: "all" | string[]): void; none?: { label?: string; note?: string }; busy?: boolean; title?: string; foot?: string }) {
  const { projects } = useApp();
  const ids = value === "all" ? [] : value;
  const names = projects.filter((p) => ids.includes(p.id)).map((p) => p.name);
  const nobody = none.label ?? "No project";
  const shown = value === "all" ? "Every project" : names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? nobody);
  return (
    <Menu sticky align="end" trigger={(p) => <Pick icon={FolderGit2} aria-label={`${label}: ${shown}`} {...p}>{shown}</Pick>} items={[
      ...(title ? [{ title }] : []),
      { label: "Every project", checked: value === "all", disabled: busy, run: () => { if (value !== "all") onChange("all"); } },
      { label: nobody, note: none.note, checked: value !== "all" && !ids.length, disabled: busy, run: () => { if (value === "all" || ids.length) onChange([]); } },
      ...(projects.length ? ["line" as const, ...projects.map((p): Item => ({ label: p.name, checked: ids.includes(p.id), disabled: busy, run: () => onChange(setSkillProject(ids, p.id, !ids.includes(p.id))) }))] : []),
      ...(foot ? [{ title: foot }] : []),
    ]} />
  );
}

// ── What an agent starts with ────────────────────────────────────────────

const harnessName = (app: AppState, id: string) => app.harnesses.find((h) => h.id === id)?.name ?? id;
const hostName = (app: AppState, id: string | undefined) => app.hosts.find((h) => h.id === id)?.name ?? "no host";
const several = (names: string[]) => (names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? ""));
const modelWords = (app: AppState, p: ProjectConfig, harness: string, id: string) => (id ? modelName(app, p.id, harness, id) : "the default model");

/** In a few words, piece by piece, with the ones that aren't the project's marked. */
export function startWords(app: AppState, p: ProjectConfig, s: Start): { text: string; own: boolean }[] {
  const models = s.harnesses.value.filter((h) => app.harnesses.find((x) => x.id === h)?.picks);
  return [
    { text: several(s.harnesses.value.map((h) => harnessName(app, h))), own: s.harnesses.from === "agent" },
    ...(models.length ? [{ text: several([...new Set(models.map((h) => modelWords(app, p, h, s.models[h]!.value)))]), own: models.some((h) => s.models[h]!.from === "agent") }] : []),
    { text: s.hostId.value ? `on ${hostName(app, s.hostId.value)}` : "no host is online", own: s.hostId.from !== "project" },
    { text: networkName(s.mode.value).toLowerCase(), own: s.mode.from === "agent" || (s.mode.value === "allowlist" && s.allow.from === "agent") },
    { text: s.nested.value ? "containers" : "no containers", own: s.nested.from === "agent" && !s.cant },
    { text: VM_WORDS[s.vms.value === "kvm" && s.kvmUnavailable ? "emulated" : s.vms.value], own: s.vms.from === "agent" },
  ];
}

export type AgentRow = "harness" | "model" | "host" | "network" | "containers" | "vms";

/**
 * The choices for an agent, one below the other. For a project they are its
 * defaults; for an agent each says where it comes from, and has a way back.
 */
export function AgentRows({ project: p, at, start: s, last = {}, rows = ["harness", "model", "host", "network", "containers", "vms"], compare, onChange }: {
  project: ProjectConfig;
  at: "project" | "agent";
  start: Start;
  /** What was picked the last time, to call it that. */
  last?: Own;
  rows?: AgentRow[];
  /** Several harnesses at once, each with an agent of its own. */
  compare?: boolean;
  /** For an agent, a choice that is there but undefined means: like the project again. */
  onChange(patch: Own): void;
}) {
  const app = useApp();
  const home = (spot: string) => (at === "project" ? spot : undefined);
  /** Where it comes from, and the way back or the way there. */
  const from = (held: { from: "app" | "project" | "agent" }, spot: string, words: { app?: string; under?: string; last?: boolean }, back: Own): ReactNode => {
    const text = origin(held, at, { project: p.name, app: "", ...words });
    if (!text) return null;
    return <span className={`from ${held.from}`}>{at === "agent" && held.from === "project" ? <a href={settingPath(p.id, spot)} data-tip="Change it for the project">{text}</a> : text}{at === "agent" && held.from === "agent" && <> <button type="button" className="link" onClick={() => onChange(back)}>Use the project's</button></>}</span>;
  };
  const chosen = s.harnesses.value;
  const models = chosen.map((h) => ({ h, held: s.models[h]! }));
  const model = models.find((m) => m.held.from === "agent") ?? models[0]!;
  const pickable = app.harnesses.some((h) => chosen.includes(h.id) && h.picks);
  const login = chosen.length === 1 ? loginNote(app, chosen[0]!, p.id) : undefined;
  const offline = app.hosts.find((h) => h.id === p.defaults.host);
  const kvmReason = at === "agent" || s.hostId.value === p.defaults.host ? s.kvmUnavailable : undefined;
  const kvmNote = kvmReason ? `${KVM_NOTE} Not on this host: ${kvmReason}. The agent’s machines will be emulated.` : KVM_NOTE;
  const show: Record<AgentRow, () => ReactNode> = {
    harness: () => (
      <Setting key="harness" spot={home("harness")} label="Harness" note={<>{login && <>{login}. </>}{from(s.harnesses, "harness", { under: harnessName(app, p.defaults.harness), last: last.harnesses?.join() === chosen.join() }, { harnesses: undefined })}</>}>
        {compare ? <Menu sticky align="end" trigger={(b) => <Pick aria-label={`Harness: ${chosen.map((h) => harnessName(app, h)).join(", ")}`} {...b}>{several(chosen.map((h) => harnessName(app, h)))}</Pick>} items={[
          { title: "Pick one, or several to compare" },
          ...app.harnesses.map((h): Item => ({ label: h.name, note: loginNote(app, h.id, p.id), checked: chosen.includes(h.id), run: () => onChange({ harnesses: chosen.includes(h.id) ? (chosen.length > 1 ? chosen.filter((x) => x !== h.id) : chosen) : [...chosen, h.id] }) })),
        ]} /> : <Choice label="Harness" value={chosen[0]!} onChange={(h) => onChange({ harnesses: [h] })} options={app.harnesses.map((h) => ({ value: h.id, label: h.name, note: loginNote(app, h.id, p.id) }))} />}
      </Setting>
    ),
    model: () => pickable ? (
      <Setting key="model" spot={home("model")} label="Model" note={from(model.held, "model", { app: "Nobody picked one, so the harness does", under: modelWords(app, p, model.h, model.held.under ?? ""), last: !!last.models && last.models[model.h] === model.held.value }, { models: undefined })}>
        <ModelPick projectId={p.id} harnesses={chosen} value={Object.fromEntries(models.map(({ h, held }) => [h, held.value]))} onChange={(h, m) => onChange({ models: { [h]: m } })} />
      </Setting>
    ) : at === "project" && <Setting key="model" spot="model" label="Model" note="The harness chooses its model.">{null}</Setting>,
    host: () => (
      <Setting key="host" spot={home("host")} label="Host" note={from(s.hostId, "host", { app: `${offline?.name ?? "The project's host"} is offline`, under: hostName(app, p.defaults.host), last: !!last.hostId && last.hostId === s.hostId.value }, { hostId: undefined })}>
        <Choice label="Host" value={(at === "project" ? p.defaults.host : s.hostId.value) ?? ""} onChange={(hostId) => onChange({ hostId })} options={app.hosts.map((h) => ({ value: h.id, label: h.name, note: h.state === "online" ? `${h.facts!.engine === "podman" ? "Podman" : "Docker"}, ${h.facts!.cpus} CPUs` : h.state === "connecting" ? "Connecting" : "Offline", disabled: at === "agent" && h.state !== "online" }))} />
      </Setting>
    ),
    network: () => <div key="network" className="rows-of-one">
      <Setting spot={home("network")} label="Network" note={<>{at === "project" && `${NETWORKS.find((n) => n.value === s.mode.value)!.note}.`}{from(s.mode, "network", { under: networkName(p.defaults.egress.mode).toLowerCase() }, { mode: undefined })}</>}>
        <Choice label="Network" value={s.mode.value} onChange={(mode) => onChange({ mode })} options={NETWORKS} />
      </Setting>
      {s.mode.value === "allowlist" && <Setting label="Allowed hosts" note={<>One per line. What the harness needs and the common package registries are allowed anyway. {from(s.allow, "network", { under: s.allow.under?.length ? several(s.allow.under) : "none" }, { allow: undefined })}</>}>
        <AllowedHosts value={s.allow.value} live={at === "agent"} onChange={(allow) => onChange({ allow })} />
      </Setting>}
    </div>,
    containers: () => (
      <Setting key="containers" spot={home("containers")} label="Containers" note={at === "agent" && s.cant ? `Not on this host: ${s.cant}` : <>It can run docker, podman and compose. {from(s.nested, "containers", { under: p.defaults.nested ? "them on" : "them off" }, { nested: undefined })}</>}>
        <Switch label="Containers" on={at === "project" ? p.defaults.nested : s.nested.value} disabled={at === "agent" && !!s.cant} onChange={(nested) => onChange({ nested })} />
      </Setting>
    ),
    vms: () => (
      <Setting key="vms" spot={home("vms")} label="Virtual machines" note={<>
        {s.vms.value === "kvm" ? <>{kvmNote} </> : <>Run QEMU in this workspace. </>}
        {from(s.vms, "vms", { under: VM_WORDS[p.defaults.vms ?? "off"] }, { vms: undefined })}
      </>}>
        <Choice label="Virtual machines" value={s.vms.value} onChange={(vms) => onChange({ vms })} options={[
          { value: "off", label: VM_NAME.off },
          { value: "emulated", label: VM_NAME.emulated, note: "Runs QEMU in software. Booting and CPU-heavy tests take longer." },
          { value: "kvm", label: VM_NAME.kvm, note: kvmNote },
        ]} />
      </Setting>
    ),
  };
  return <>{rows.map((r) => show[r]())}</>;
}

// ── What an orchestrator may use ─────────────────────────────────────────

/** How many of its agents work side by side. */
export function AtOnce({ projectId }: { projectId: string }) {
  const { crew, save } = useCrew(projectId);
  return <Choice label="Agents at the same time" value={String(crew.atOnce)} onChange={(v) => void save({ atOnce: Number(v) })} options={AT_ONCE} />;
}

/** After how many starts Mindhead pauses. */
export function StartLimit({ projectId }: { projectId: string }) {
  const { crew, save } = useCrew(projectId);
  const value = String(crew.startLimit);
  // Another number can come from a terminal.
  const options = START_LIMITS.some((o) => o.value === value) ? START_LIMITS : [...START_LIMITS, { value, label: plural(crew.startLimit, "start") }].sort((a, b) => (Number(a.value) || Infinity) - (Number(b.value) || Infinity));
  return <Choice label="Starts before a pause" value={value} onChange={(v) => void save({ startLimit: Number(v) })} options={options} />;
}

/** The team in a few words. */
export function crewWords(app: AppState, p: ProjectConfig): string[] {
  const crew = crewOf(p);
  return [`agents on ${several(crew.harnesses.map((h) => harnessName(app, h)))}`, `on ${several(crew.hosts.map((h) => hostName(app, h)))}`, `${crew.atOnce} at once`];
}

/** What isn't said for an orchestrator's agents is what new agents of the project start with. */
const SAME = "The same as for new agents.";

/** It is the project's, wherever it is shown, and saved at once. */
export function CrewRows({ project: p, spots }: { project: ProjectConfig; spots?: boolean }) {
  const app = useApp();
  const { crew, harnesses, hosts, save } = useCrew(p.id);
  const said: Partial<Crew> = p.orchestrator ?? {};
  const lead = app.workspaces.some((w) => w.projectId === p.id && w.role);
  const home = (spot: string) => (spots ? spot : undefined);
  const back = (patch: Partial<Crew>) => <button type="button" className="link" onClick={() => void save(patch)}>Use the same as for new agents</button>;
  const next = lead ? "From the next one on. " : "";
  const able = crew.harnesses.some((id) => app.harnesses.find((h) => h.id === id)?.picks);
  const limited = Object.keys(crew.allowedModels ?? {}).length;
  return (
    <>
      <Setting spot={home("at-once")} label="Agents at the same time" note="The others wait for their turn"><AtOnce projectId={p.id} /></Setting>
      <Setting spot={home("start-limit")} label="Starts before a pause" note="Then Mindhead waits until you let it go on"><StartLimit projectId={p.id} /></Setting>
      <Setting spot={home("crew-harnesses")} label="Its agents may use" note={said.harnesses?.length ? <>It picks one for each task. {back({ harnesses: [] })}</> : SAME}><Several label="Its agents may use" value={crew.harnesses} options={harnesses} onChange={(harnesses) => void save({ harnesses })} /></Setting>
      <Setting spot={home("crew-hosts")} label="Its agents run on" note={said.hosts?.length ? <>With several, each goes where there is most room. {back({ hosts: [] })}</> : SAME}><Several label="Its agents run on" value={crew.hosts} options={hosts} onChange={(hosts) => void save({ hosts })} /></Setting>
      <Setting spot={home("crew-skills")} label="Public skills for its agents" note={<>From <a href="#/settings/skills">repositories picked for this project</a>. A stranger wrote them. Those in your library it gives freely</>}><Choice label="Public skills for its agents" value={crew.publicSkills} onChange={(publicSkills) => void save({ publicSkills })} options={[{ value: "ask", label: "Ask me", note: "The first use of each goes to your Inbox, and so does changed content" }, { value: "allow", label: "Let it", note: `Any skill in those repositories, also after an update${crew.assessSkills ? ". You are asked where an assessment finds something or fails" : ". Best with an assessment first"}` }, { value: "off", label: "None" }]} /></Setting>
      {(spots || crew.publicSkills !== "off") && <Setting spot={home("crew-assess")} label="Assess public skills first" note={<>{crew.publicSkills === "allow" && !crew.assessSkills && <b>Recommended, since you aren't asked about any. </b>}A model looks each one over for threats, in a container of its own. It can miss some</>}><Switch label="Assess public skills first" on={crew.assessSkills} onChange={(assessSkills) => void save({ assessSkills })} /></Setting>}
      {(spots || crew.assessSkills) && <Setting spot={home("crew-assessor")} label="Who assesses them" note={crew.assessor ? crew.assessor.model ? "Always this one" : "Always this one, with the cheapest of its models" : "The orchestrator can pick among those it may use"}>
        <Choice label="Who assesses them" value={crew.assessor?.harness ?? ""} onChange={(harness) => void save({ assessor: { harness } })} options={[{ value: "", label: "The cheapest", note: "Of the models its agents may use, unless the orchestrator picks another" }, ...app.harnesses.filter((h) => h.assesses).map((h) => ({ value: h.id, label: h.name }))]} />
        {crew.assessor && <ModelPick label="The assessor's model" projectId={p.id} harnesses={[crew.assessor.harness]} value={{ [crew.assessor.harness]: crew.assessor.model }} onChange={(harness, model) => void save({ assessor: { harness, model } })} />}
      </Setting>}
      {spots && <SkillDecisions projectId={p.id} />}
      <Rare title="Its models, and what it runs on itself" note={[`${harnessName(app, crew.harness)}`, limited ? "some models only" : ""].filter(Boolean).join(", ")}>
        <Setting spot={home("crew-harness")} label="The orchestrator runs on" note={<>{next}{!said.harness && SAME}</>}><Choice label="The orchestrator runs on" value={crew.harness} onChange={(harness) => void save({ harness })} options={harnesses} /></Setting>
        <Setting spot={home("crew-model")} label="The orchestrator's model" note={<>{next}{said.model === undefined && crew.harness === p.defaults.harness && SAME}</>}><ModelPick label="The orchestrator's model" projectId={p.id} harnesses={[crew.harness]} value={{ [crew.harness]: crew.model }} onChange={(_, model) => void save({ model })} /></Setting>
        {(able || spots) && <Setting spot={home("crew-models")} label="Their models" note={able ? "What its agents start with. It may pick another one for a task" : "Each harness chooses its model."}>{able && <ModelPick crew label="Their models" projectId={p.id} harnesses={crew.harnesses} value={crew.models ?? {}} onChange={(harness, model) => void save({ models: { ...crew.models, [harness]: model } })} />}</Setting>}
        {(able || spots) && <Setting spot={home("crew-allowed")} label="Only these models" note={able ? "None picked: any that there is a login for" : "Choose a harness with model selection to limit its models."}>{able && <div className="model-picks"><AllowedModels projectId={p.id} harnesses={crew.harnesses} value={crew.allowedModels ?? {}} onChange={(allowedModels) => save({ allowedModels })} /></div>}</Setting>}
      </Rare>
    </>
  );
}
