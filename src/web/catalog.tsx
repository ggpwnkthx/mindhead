import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { withoutControls } from "../shared/plain.ts";
import type { CatalogModel, ModelChoices } from "../shared/types.ts";
import { catalogId, claudeWarning, route } from "../shared/routing.ts";
import { rates, Routes } from "./routes.tsx";
import { plural } from "./format.ts";
import { rpc } from "./store.ts";
import { Button, Dialog, Said, useCombobox } from "./ui.tsx";
import "./catalog.css";

type Service = NonNullable<ModelChoices["browse"]>[number];
type Target = Service & { harness: string };

export function catalogItems(harness: string, services: Service[] = [], open: (target: Target) => void) {
  return services.map((s) => ({
    label: `All ${plural(s.count, "model")} of ${s.name}`, always: true, close: true,
    run: () => open({ ...s, harness }),
  }));
}

export function useCatalog() {
  const [target, open] = useState<Target>();
  return { target, open, close: () => open(undefined) };
}

// Only remember names the person picked. The short list comes with every state update.
const names = new Map<string, string>();
export const catalogName = (projectId: string, harness: string, id: string) => names.get(JSON.stringify([projectId, harness, id]));

export function matching(models: CatalogModel[], query: string, maker: string, order: string, only?: Set<string>) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return models.filter((m) => {
    if ((maker && maker !== m.maker) || (only && !only.has(m.id))) return false;
    const text = [m.name, m.maker, m.description, m.id].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  }).sort((a, b) => {
    if (order === "context") return (b.context ?? 0) - (a.context ?? 0);
    if (order === "newest") return (b.released ?? "").localeCompare(a.released ?? "");
    const i = order === "input" ? 0 : 1;
    return (a.price?.[i] ?? Infinity) - (b.price?.[i] ?? Infinity);
  });
}

interface Props {
  projectId: string;
  target: Target;
  picked: string[];
  multiple?: boolean;
  onPick(id: string): void;
  onClose(): void;
}

export function pickModel({ projectId, target, onPick, multiple, onClose }: Props, model: CatalogModel, id = model.id) {
  names.set(JSON.stringify([projectId, target.harness, model.id]), model.name);
  onPick(id);
  if (!multiple) onClose();
}

export function Catalog(props: Props) {
  const { projectId, target: { harness, service } } = props;
  const [notice, setNotice] = useState<string>();
  const [models, setModels] = useState<CatalogModel[] | null>();
  useEffect(() => {
    let active = true;
    rpc("models.catalog", { projectId, harness }).then((all) => {
      if (active) {
        const catalog = all.find((s) => s.service === service);
        setNotice(catalog?.notice);
        setModels(catalog?.models ?? []);
      }
    }, () => { if (active) setModels(null); });
    return () => { active = false; };
  }, [projectId, harness, service]);

  return <CatalogView {...props} models={models} notice={notice} />;
}

export function CatalogView({ models, notice, ...props }: Props & { notice?: string; models: CatalogModel[] | null | undefined }) {
  const { target: { name }, picked, multiple, onClose } = props;
  const [query, search] = useState("");
  const [maker, filter] = useState("");
  const [order, sort] = useState("newest");
  const [only, restrict] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [detail, open] = useState<CatalogModel>();
  useEffect(() => { if (!detail) input.current?.focus(); }, [detail]);
  const router = props.target.service === "openrouter";
  const [providers, showProviders] = useState(false);
  const selected = new Set(picked.map((id) => multiple ? route(id).base : catalogId(id)));
  const makers = [...new Set(models?.map((m) => m.maker).filter(Boolean))].sort();
  const found = matching(models ?? [], query, maker, order, only ? selected : undefined);
  const rows = found.slice(0, 60);
  const box = useCombobox(useId(), rows);
  const choose = (i: number) => {
    box.setAt(i);
    input.current?.focus();
    if (providers) open(rows[i]);
    else pickModel(props, rows[i]!);
  };
  const count = catalogStatus(models, found.length, rows.length);
  return (
    <>
    <Dialog size="wide" title={`Models of ${name}`} onClose={onClose} footer={multiple && <Button kind="primary" onClick={onClose}>Done</Button>}>
      {router && props.target.harness === "claude" && <small>{claudeWarning}</small>}
      {notice && <small role="status">{notice}</small>}
      <input ref={input} {...box.field} aria-label="Find a model" aria-keyshortcuts={router ? "Shift+Enter" : undefined} placeholder="Search by name, maker or description" autoComplete="off" spellCheck={false}
        value={query} onChange={(e) => { search(e.target.value); box.setAt(); }} onKeyDown={(e) => {
          if (e.key === "Enter" && e.shiftKey && router) { e.preventDefault(); open(rows[box.chosen]); }
          else box.onKeyDown(e, choose);
        }} />
      <div className="catalog-tools">
        <select aria-label="Maker" value={maker} onChange={(e) => { filter(e.target.value); box.setAt(); }}>
          <option value="">All makers</option>
          {makers.map((m) => <option key={m}>{m}</option>)}
        </select>
        <select aria-label="Sort by" value={order} onChange={(e) => { sort(e.target.value); box.setAt(); }}>
          <option value="newest">Newest first</option>
          <option value="input">Lowest input price</option>
          <option value="output">Lowest output price</option>
          <option value="context">Largest context</option>
        </select>
        {router && <label className="check"><input type="checkbox" checked={providers} onChange={(e) => { showProviders(e.target.checked); input.current?.focus(); }} />Choose providers</label>}
        <label className="check"><input type="checkbox" checked={only} onChange={(e) => { restrict(e.target.checked); box.setAt(); }} />Picked only</label>
      </div>
      <small className="muted">{count}{rows.length > 0 && " · Prices per million tokens"}{router && " · Shift+Enter for providers"}</small>
      <Said calm>{count}</Said>
      <div {...box.list} aria-label={`Models of ${name}`} aria-multiselectable={multiple} className="catalog">
        {rows.map((m, i) => (
          <button key={m.id} {...box.option(i)} aria-checked={selected.has(m.id)} onClick={() => choose(i)}>
            <span>{selected.has(m.id) && <Check aria-hidden="true" />}<strong>{m.name}</strong> · {m.maker || "Unknown maker"} {m.released && `· ${m.released}`}</span>
            <small>{rates(m)}{m.textOnly && " · No images"}</small>
            {m.description && <small><q>{withoutControls(m.description)}</q></small>}
          </button>
        ))}
      </div>
    </Dialog>
    {detail && <Routes projectId={props.projectId} harness={props.target.harness} model={detail} onClose={() => open(undefined)}
      pick={(id) => {
        open(undefined);
        pickModel(props, detail, id);
      }} />}
    </>
  );
}

function catalogStatus(models: CatalogModel[] | null | undefined, count: number, shown: number) {
  if (models === undefined) return "Loading models…";
  if (models === null) return "Couldn’t load models. Open the list again to retry.";
  if (!models.length) return "No models in this catalog.";
  if (!count) return "No models match.";
  return count > shown ? `${shown} shown, ${count - shown} more. Narrow the search.` : plural(count, "model");
}
