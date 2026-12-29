/** Picking a model: the harness's own, or one of any other service that there is a key for. */

import { type LucideIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { route } from "../shared/routing.ts";
import { crewOf, type AppState, type Workspace } from "../shared/types.ts";
import { modelFor, type Picked } from "./levels.ts";
import { settingPath } from "./settings-index.ts";
import { attempt, go, rpc, useApp } from "./store.ts";
import { Catalog, catalogItems, catalogName, useCatalog } from "./catalog.tsx";
import { Button, Dialog, Field, type Item, Menu, Pick } from "./ui.tsx";

const choices = (app: AppState, projectId: string, harness: string) => app.models[projectId]?.[harness] ?? { list: [] };

export function modelName(app: AppState, projectId: string, harness: string, id: string): string {
  const { base, order } = route(id);
  if (order) return `${modelName(app, projectId, harness, base)} via ${order.map((tag) => `«${tag}»`).join(" → ")}`;
  if (base !== id) return modelName(app, projectId, harness, base) + id.slice(base.length);
  const { list, browse } = choices(app, projectId, harness);
  const known = list.find((m) => m.id === id)?.name ?? catalogName(projectId, harness, id);
  if (known) return known;
  // After a reload the catalog hasn't been opened yet. Drop the maker too for service/maker/name.
  const [service, maker, ...rest] = id.split("/");
  if (rest.length && browse?.some((s) => s.service === service)) return rest.join("/");
  return maker === undefined ? id : id.slice(id.indexOf("/") + 1);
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
  /** In the dialog that restarts it: nothing in the menu leads away from there. */
  restart?: boolean;
  /** For an orchestrator's agents: what they really start with is up to what they are allowed as well, and the server says it. */
  crew?: boolean;
}

/** The menu around any button. It stays away for a harness that can't be told. */
export function ModelMenu({ projectId, harnesses, value, onChange, there, restart, crew, trigger }: Props & { trigger(label: string, props: Parameters<Parameters<typeof Menu>[0]["trigger"]>[0]): ReactNode }) {
  const app = useApp();
  const { target, open, close } = useCatalog();
  const [naming, setNaming] = useState<string>();
  const project = app.projects.find((p) => p.id === projectId)!;
  const able = harnesses.flatMap((id) => app.harnesses.filter((h) => h.id === id && h.picks));
  if (!able.length) return null;
  const started = (id: string) => (crew ? choices(app, projectId, id).crew : undefined);
  const current = (id: string) => started(id) ? started(id)!.model ?? "" : (there ? (value[id] ?? "") : modelFor(app, project, id, value[id]).value);
  const labels = [...new Set(able.map((h) => { const now = current(h.id); return now ? modelName(app, projectId, h.id, now) : "Default model"; }))];
  const items = able.flatMap((h, i): Item[] => {
    const { list: all, usual, browse } = choices(app, projectId, h.id);
    const only = crew ? crewOf(project).allowedModels?.[h.id] : undefined;
    const byName = (id: string) => ({ id, name: modelName(app, projectId, h.id, id), of: "" });
    // Another one than they are allowed would only be passed over.
    const list = only?.length ? only.map((id) => all.find((m) => m.id === id) ?? byName(id)) : all;
    const without = started(h.id)?.without;
    const now = current(h.id);
    // Nobody is signed in to the harness's own service. And most can't leave a model that a conversation has, except for another one.
    const noDefault = there ? !!now && (!!usual || h.switches !== "any") : started(h.id) ? !!without : !!usual;
    const other = [...new Set([now, without])].flatMap((id) => (id && !list.some((m) => m.id === id) ? [byName(id)] : []));
    return [
      ...(able.length > 1 ? [...(i ? ["line" as const] : []), { title: h.name }] : there && !restart ? [{ title: "Only this agent, which goes on in the same conversation" }] : []),
      ...(noDefault ? [] : [{ label: "Default", note: `Whatever ${h.name} picks`, checked: !now, run: () => onChange(h.id, "") }]),
      ...[...other, ...list].map((m) => ({ label: m.name, note: noteOn(app, h, m), checked: m.id === now, run: () => onChange(h.id, m.id) })),
      ...(only?.length ? [] : [...catalogItems(h.id, browse, open), { label: "Another model", note: "By its name", always: true, close: true, run: () => setNaming(h.id) }]),
      // The way from the one agent to all that come after it.
      ...(there && !restart ? ["line" as const, { label: "The model for new agents", note: `In the settings of ${project.name}`, run: () => go(settingPath(projectId, "model").slice(1)) }] : []),
    ];
  });
  return (
    <>
      <Menu items={items} search={items.length > 12 ? "Find a model" : undefined} trigger={(p) => trigger(labels.length > 1 ? `${labels[0]} +${labels.length - 1}` : labels[0]!, p)} />
      {target && <Catalog projectId={projectId} target={target} picked={[current(target.harness)]} onClose={close} onPick={(id) => onChange(target.harness, id)} />}
      {naming && <NameDialog harness={able.find((h) => h.id === naming)!.name} example={choices(app, projectId, naming).list.find((m) => m.id.includes("/"))?.id} onClose={() => setNaming(undefined)} onPick={(m) => onChange(naming, m)} />}
    </>
  );
}

export function ModelPick({ label = "Model", icon: Icon, ...props }: Props & { label?: string; icon?: LucideIcon }) {
  return <ModelMenu {...props} trigger={(shown, p) => <Pick icon={Icon} aria-label={`${label}: ${shown}`} data-tip={label} {...p}>{shown}</Pick>} />;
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
