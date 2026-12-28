import { useEffect, useState } from "react";
import { contextSize, dollars } from "../shared/model-format.ts";
import type { CatalogModel, ModelEndpoint } from "../shared/types.ts";
import { rpc } from "./store.ts";
import { Button, Dialog, Said } from "./ui.tsx";

export function rates({ price, context }: Pick<CatalogModel, "price" | "context">) {
  return [price ? `${dollars(price[0])} in, ${dollars(price[1])} out` : "Price unknown", context ? contextSize(context) : "Context unknown"].join(" · ");
}

export function Routes({ projectId, harness, model, onClose, pick }: {
  projectId: string; harness: string; model: CatalogModel; onClose(): void; pick(id: string): void;
}) {
  const [preset, setPreset] = useState("");
  const [rows, set] = useState<ModelEndpoint[] | null>();
  const [order, change] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    rpc("models.endpoints", { projectId, harness, model: model.id }).then((data) => {
      if (active) set(data);
    }, () => { if (active) set(null); });
    return () => { active = false; };
  }, [projectId, harness, model.id]);
  const status = rows === undefined ? "Loading providers…" : rows === null ? "Couldn’t load providers." : !rows.length ? "No providers listed." : "";
  const manual = harness === "pi" || harness === "opencode";
  const id = [model.id, ...order].join("~via~");
  return <Dialog size="wide" title={`Providers for ${model.name}`} onClose={onClose} footer={<>
    <Button kind="ghost" onClick={onClose}>Back</Button>
    {order.length > 0 && <Button kind="primary" onClick={() => pick(id)}>Use only these in order</Button>}
  </>}>
    <div className="catalog-tools">
      <Button kind="primary" onClick={() => pick(model.id)}>Let OpenRouter decide</Button>
      <Button onClick={() => pick(model.id + ":nitro")}>Prefer speed</Button>
      <Button onClick={() => pick(model.id + ":floor")}>Prefer low price</Button>
    </div>
    <p>{manual ? "Pick one provider or several in the order to try them. Clear a tick to remove it." : "Claude Code can pass a model name but can’t send a provider order in the request."}</p>
    {manual && <small className="muted">The order covers this model{harness === "opencode" && " and OpenCode’s small tasks, including session titles, which will use this model too"}. Other models selected by project settings or extensions are outside the order.</small>}
    <div className="catalog-tools">
      <input aria-label="OpenRouter preset slug" placeholder="Existing preset slug" value={preset} onChange={(e) => setPreset(e.target.value)} />
      <Button disabled={!/^[\w-]+$/.test(preset) || model.id.length + preset.length + 8 > 200} onClick={() => pick(model.id + "@preset/" + preset)}>Use preset</Button>
    </div>
    <small className="muted">An existing OpenRouter preset can set the order. Check its prompts and tools too. {!manual && "OpenRouter guarantees Claude Code only with Anthropic."}{harness === "opencode" && "A preset leaves the separate title model unchanged."}</small>
    <small className="muted">These are public listings. OpenRouter checks provider access when you send a request.{manual && " If none of your picks qualify, the request fails."}</small>
    <small className="muted">Prices per million tokens · Median speed over 30 minutes</small>
    {status && <span role="status">{status}</span>}
    <Said>{order.length ? `Order: ${order.map((tag) => `«${tag}»`).join(", ")}` : ""}</Said>
    {manual && rows?.some((r) => !r.tag) && <small>Providers without a routing slug can’t be picked.</small>}
    {manual && rows?.some((r) => r.tag && !order.includes(r.tag) && id.length + r.tag.length + 5 > 200) && <small>Some choices would take the model name past 200 characters.</small>}
    {rows?.map(({ name, tag, quantization, speed, ...facts }, i) => {
      const at = tag ? order.indexOf(tag) : -1;
      return <label key={i} className="endpoint">
        {manual && tag && <input type="checkbox" checked={at >= 0} disabled={at < 0 && id.length + tag.length + 5 > 200}
          onChange={() => change(at < 0 ? [...order, tag] : order.filter((t) => t !== tag))} />}
        <span>{at >= 0 && <strong>{at + 1}. </strong>}<q>{name}</q> {tag && <small>«{tag}»</small>}
          <small>{rates(facts)} · {speed === undefined ? "Speed unknown" : `${speed.toFixed(1)} tokens/s`} · {quantization ? <q>{quantization}</q> : "Quantization unknown"}</small>
        </span>
      </label>;
    })}
  </Dialog>;
}
