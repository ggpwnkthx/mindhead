/** Which models an orchestrator's agents may use, per harness. Nothing picked: any that there is a login for. */

import { route, sameModel } from "../shared/routing.ts";
import { useState } from "react";
import { modelName, NameDialog, noteOn } from "./models.tsx";
import { useApp } from "./store.ts";
import { Catalog, catalogItems, useCatalog } from "./catalog.tsx";
import { type Item, Menu, Pick } from "./ui.tsx";

interface Props {
  projectId: string;
  /** The harnesses its agents may use. */
  harnesses: string[];
  /** By harness; a harness that isn't named may use any. */
  value: Record<string, string[]>;
  onChange(next: Record<string, string[]>): void;
}

export function toggled(picked: string[], model: string) {
  const rest = picked.filter((id) => !sameModel(id, model));
  return picked.includes(model) || (rest.length < picked.length && route(model).base === model) ? rest : [...rest, model];
}

/** A button for each harness that can be told which model to use. It stays open while things are picked, and can be searched when there are many. */
export function AllowedModels({ projectId, harnesses, value, onChange }: Props) {
  const app = useApp();
  const { target, open, close } = useCatalog();
  const [naming, setNaming] = useState<string>();
  const able = harnesses.flatMap((id) => app.harnesses.filter((h) => h.id === id && h.picks));
  if (!able.length) return null;
  const set = (id: string, models: string[]) => {
    const next = { ...value };
    if (models.length) next[id] = models; else delete next[id];
    onChange(next);
  };
  return (
    <>
      {able.map((h) => {
        const { list, browse } = app.models[projectId]?.[h.id] ?? { list: [] };
        const picked = value[h.id] ?? [];
        const names = picked.map((id) => modelName(app, projectId, h.id, id));
        const shown = picked.length ? `Only ${names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]}` : "Any model";
        // One that a person picked by its name isn't in the list.
        const other = picked.filter((id) => !list.some((m) => m.id === id)).map((id) => ({ id, name: modelName(app, projectId, h.id, id), of: "" }));
        const items: Item[] = [
          { title: `${h.name}: which models it may use` },
          { label: "Any model", note: "Whatever there is a login for", checked: !picked.length, run: () => set(h.id, []) },
          "line",
          ...[...other, ...list].map((m) => ({ label: m.name, note: noteOn(app, h, m), checked: picked.includes(m.id), run: () => set(h.id, toggled(picked, m.id)) })),
          "line",
          ...catalogItems(h.id, browse, open),
          { label: "Another model", note: "By its name", always: true, close: true, run: () => setNaming(h.id) },
        ];
        return (
          <Menu key={h.id} sticky items={items} search={items.length > 12 ? "Find a model" : undefined} trigger={(p) => (
            <Pick aria-label={`Models for ${h.name}: ${shown}`} data-tip={`Models for ${h.name}`} {...p}>{able.length > 1 && <span className="muted">{h.name}: </span>}{shown}</Pick>
          )} />
        );
      })}
      {target && <Catalog multiple projectId={projectId} target={target} picked={value[target.harness] ?? []} onClose={close} onPick={(id) => set(target.harness, toggled(value[target.harness] ?? [], id))} />}
      {naming && <NameDialog harness={able.find((h) => h.id === naming)!.name} example={app.models[projectId]?.[naming]?.list.find((m) => m.id.includes("/"))?.id} onClose={() => setNaming(undefined)} onPick={(model) => set(naming, [...(value[naming] ?? []), model])} />}
    </>
  );
}
