/** Picking a model: the harness's own, or one of any other service that there is a key for. */

import { ChevronDown, type LucideIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { AppState, Workspace } from "../shared/types.ts";
import { attempt, rpc, useApp } from "./store.ts";
import { Button, Dialog, Field, type Item, Menu } from "./ui.tsx";

/** By harness. An empty one is the harness's own choice, and none is the project's. */
export type Picked = Record<string, string | undefined>;

const choices = (app: AppState, projectId: string, harness: string) => app.models[projectId]?.[harness] ?? { list: [] };

/** What an agent would work with. Empty: whatever the harness picks. */
function inUse(app: AppState, projectId: string, harness: string, picked: string | undefined): string {
  const { defaults } = app.projects.find((p) => p.id === projectId)!;
  return (picked ?? (harness === defaults.harness ? defaults.model : undefined)) || choices(app, projectId, harness).usual || "";
}

export function modelName(app: AppState, projectId: string, harness: string, id: string): string {
  return choices(app, projectId, harness).list.find((m) => m.id === id)?.name ?? (id.includes("/") ? id.slice(id.indexOf("/") + 1) : id);
}

/** What Mindhead knows about a model. A price stays in one piece at the end of a line. */
export const aboutModel = (app: AppState, harness: string, id: string): string | undefined => app.about.models[`${harness} ${id}`]?.replace(/(\$[\d.]+) (in|out)\b/g, "$1\u00a0$2");

/** Whose it is, unless what is known about it says so. */
export function noteOn(app: AppState, h: { id: string; name: string }, m: { id: string; of: string }): string | undefined {
  const about = aboutModel(app, h.id, m.id);
  return [m.of && m.of !== h.name && !about?.startsWith(m.of.split(" ")[0]!) ? m.of : "", about].filter(Boolean).join(". ") || undefined;
}

interface Props {
  projectId: string;
  harnesses: string[];
  value: Picked;
  onChange(harness: string, model: string): void;
  /** For an agent that is there already: what it has is what it has, whatever the project says. */
  there?: boolean;
}

/** The menu around any button. It stays away for a harness that can't be told. */
export function ModelMenu({ projectId, harnesses, value, onChange, there, trigger }: Props & { trigger(label: string, props: Parameters<Parameters<typeof Menu>[0]["trigger"]>[0]): ReactNode }) {
  const app = useApp();
  const [naming, setNaming] = useState<string>();
  const able = harnesses.flatMap((id) => app.harnesses.filter((h) => h.id === id && h.picks));
  if (!able.length) return null;
  const current = (id: string) => (there ? (value[id] ?? "") : inUse(app, projectId, id, value[id]));
  const labels = [...new Set(able.map((h) => { const now = current(h.id); return now ? modelName(app, projectId, h.id, now) : "Default model"; }))];
  const items = able.flatMap((h, i): Item[] => {
    const { list, usual } = choices(app, projectId, h.id);
    const now = current(h.id);
    // Nobody is signed in to the harness's own service. And most can't leave a model that a conversation has, except for another one.
    const noDefault = there ? !!now && (!!usual || h.switches !== "any") : !!usual;
    const other = now && !list.some((m) => m.id === now) ? [{ id: now, name: modelName(app, projectId, h.id, now), of: "" }] : [];
    return [
      ...(able.length > 1 ? [...(i ? ["line" as const] : []), { title: h.name }] : there ? [{ title: "Goes on in the same conversation" }] : []),
      ...(noDefault ? [] : [{ label: "Default", note: `Whatever ${h.name} picks`, checked: !now, run: () => onChange(h.id, "") }]),
      ...[...other, ...list].map((m) => ({ label: m.name, note: noteOn(app, h, m), checked: m.id === now, run: () => onChange(h.id, m.id) })),
      { label: "Another model", note: "By its name", always: true, run: () => setNaming(h.id) },
    ];
  });
  return (
    <>
      <Menu items={items} search={items.length > 12 ? "Find a model" : undefined} trigger={(p) => trigger(labels.length > 1 ? `${labels[0]} +${labels.length - 1}` : labels[0]!, p)} />
      {naming && <NameDialog harness={able.find((h) => h.id === naming)!.name} example={choices(app, projectId, naming).list.find((m) => m.id.includes("/"))?.id} onClose={() => setNaming(undefined)} onPick={(m) => onChange(naming, m)} />}
    </>
  );
}

export function ModelPick({ label = "Model", icon: Icon, ...props }: Props & { label?: string; icon?: LucideIcon }) {
  return <ModelMenu {...props} trigger={(shown, p) => <button type="button" className="pick" aria-label={`${label}: ${shown}`} data-tip={label} {...p}>{Icon && <Icon />}<span>{shown}</span><ChevronDown className="chev" /></button>} />;
}

export function NameDialog({ harness, example, onClose, onPick }: { harness: string; example?: string; onClose(): void; onPick(model: string): void }) {
  const [name, setName] = useState("");
  const done = () => { if (name.trim()) { onPick(name.trim()); onClose(); } };
  return (
    <Dialog title={`A model for ${harness}`} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!name.trim()} onClick={done}>Use it</Button></>}>
      <Field label="Name" hint={<>As {harness} calls it. Another service's has the service in front, like <code>{example ?? "minimax/MiniMax-M4"}</code>.</>}><input className="mono" autoComplete="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } }} /></Field>
    </Dialog>
  );
}

/** What an agent was started with, and has it go on with something else. Not for one that only switches in its own terminal. */
export function AgentModel({ w, trigger }: { w: Workspace; trigger: Parameters<typeof ModelMenu>[0]["trigger"] }) {
  const app = useApp();
  const pick = (_: string, model: string) => {
    const name = model ? modelName(app, w.projectId, w.harness, model) : "its default model";
    void attempt(() => rpc("workspace.model", { id: w.id, model }), w.state === "running" ? `Goes on with ${name}` : `Will use ${name} once it's started`);
  };
  if (!app.harnesses.find((h) => h.id === w.harness)?.switches) return null;
  return <ModelMenu there projectId={w.projectId} harnesses={[w.harness]} value={{ [w.harness]: w.model }} onChange={pick} trigger={trigger} />;
}
