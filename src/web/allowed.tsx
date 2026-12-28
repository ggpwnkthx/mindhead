/** Which models an orchestrator's agents may use, per harness. Nothing picked: any that there is a login for. */

import { route, sameModel } from "../shared/routing.ts";
import { useRef, useState } from "react";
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
  /** A save that didn't work may say so with `{ ok: false }`. */
  onChange(next: Record<string, string[]>): unknown;
}

export function toggled(picked: string[], model: string) {
  const rest = picked.filter((id) => !sameModel(id, model));
  return picked.includes(model) || (rest.length < picked.length && route(model).base === model) ? rest : [...rest, model];
}

/**
 * Each change is made to the one before it, also while that one is on its way and `value` doesn't have it yet:
 * two quick ticks count as two.
 */
function useChanges({ value, onChange }: Pick<Props, "value" | "onChange">) {
  const latest = useRef(value);
  const now = JSON.stringify(value);
  const seen = useRef(now);
  const current = useRef(value);
  current.current = value;
  /** What was sent and hasn't come back. */
  const sent = useRef<{ text: string; value: Props["value"] }[]>([]);
  if (now !== seen.current) {
    seen.current = now;
    const back = sent.current.findIndex((s) => s.text === now);
    // Something that wasn't sent from here goes before all that was.
    sent.current = back < 0 ? [] : sent.current.slice(back + 1);
    if (!sent.current.length) latest.current = value;
  }
  return (harness: string, change: (models: string[]) => string[]) => {
    const next = { ...latest.current };
    const models = change(next[harness] ?? []);
    if (models.length) next[harness] = models; else delete next[harness];
    latest.current = next;
    const mine = { text: JSON.stringify(next), value: next };
    sent.current.push(mine);
    void Promise.resolve(onChange(next)).then((how) => {
      if ((how as { ok?: boolean } | undefined)?.ok !== false) return;
      sent.current = sent.current.filter((s) => s !== mine);
      latest.current = sent.current.at(-1)?.value ?? current.current;
    });
  };
}

/** A button for each harness that can be told which model to use. It stays open while things are picked, and can be searched when there are many. */
export function AllowedModels({ projectId, harnesses, value, onChange }: Props) {
  const app = useApp();
  const { target, open, close } = useCatalog();
  const [naming, setNaming] = useState<string>();
  const change = useChanges({ value, onChange });
  const able = harnesses.flatMap((id) => app.harnesses.filter((h) => h.id === id && h.picks));
  if (!able.length) return null;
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
          { label: "Any model", note: "Whatever there is a login for", checked: !picked.length, run: () => change(h.id, () => []) },
          "line",
          ...[...other, ...list].map((m) => ({ label: m.name, note: noteOn(app, h, m), checked: picked.includes(m.id), run: () => change(h.id, (now) => toggled(now, m.id)) })),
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
      {target && <Catalog multiple projectId={projectId} target={target} picked={value[target.harness] ?? []} onClose={close} onPick={(id) => change(target.harness, (now) => toggled(now, id))} />}
      {naming && <NameDialog harness={able.find((h) => h.id === naming)!.name} example={app.models[projectId]?.[naming]?.list.find((m) => m.id.includes("/"))?.id} onClose={() => setNaming(undefined)} onPick={(model) => change(naming, (now) => [...now, model])} />}
    </>
  );
}
