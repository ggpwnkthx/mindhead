/** The elements a person pointed at, with what should be different about each. */

import { ImageOff, ListPlus, MousePointerClick, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PickedElement } from "../../preview-bridge.ts";
import type { Say } from "../../say.ts";
import { loadStored, plural, saveStored } from "../../store.ts";
import { Act, Badge, Button, Hint, IconButton, Toolbar } from "../../ui.tsx";
import { type Here, MESSAGE_LIMITS, nameOf, type Pick, picksMessage, placeText, stylesOf } from "./message.ts";
import { Place } from "./place.tsx";
import type { Places } from "./places.ts";
import "./picks.css";

/** Pictures of what was picked, as addresses of blobs. They are too large to be stored, so they are gone after a reload. */
const pictures = new Map<string, string>();

const forget = (id: string) => { const url = pictures.get(id); if (url) URL.revokeObjectURL(url); pictures.delete(id); };

export interface Picks {
  all: Pick[];
  add(element: PickedElement): string;
  picture(id: string, png: Blob): void;
  write(id: string, note: string): void;
  remove(id: string): void;
  clear(): void;
}

/** They stay while other tabs are in front: collecting them takes a while. */
export function usePicks(key: string): Picks {
  const [all, setAll] = useState<Pick[]>(() => loadStored<Pick[]>(key, []));
  const [, drawn] = useState(0);
  const latest = useRef(all);
  const set = (next: Pick[]) => { latest.current = next; setAll(next); saveStored(key, next); };
  return {
    all,
    add(element) {
      const id = crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`;
      set([...latest.current, { id, element, note: "" }]);
      return id;
    },
    picture(id, png) {
      if (!latest.current.some((p) => p.id === id)) return;
      forget(id);
      pictures.set(id, URL.createObjectURL(png));
      drawn((n) => n + 1);
    },
    write: (id, note) => set(latest.current.map((p) => (p.id === id ? { ...p, note } : p))),
    remove(id) { forget(id); set(latest.current.filter((p) => p.id !== id)); },
    clear() { for (const p of latest.current) forget(p.id); set([]); },
  };
}

export const sendWords = (say: { now: boolean }) => (say.now ? "Send to the agent" : "Queue for the agent");

export function PickTray({ w, picks, fresh, here, places, say, canPick, onPick, onSend, onClose }: {
  w: Workspace;
  picks: Picks;
  /** The one that was just picked, whose note is written next. */
  fresh?: string;
  here: Here;
  places: Places;
  say: Say;
  canPick: boolean;
  onPick(): void;
  onSend(): Promise<unknown>;
  onClose(): void;
}) {
  const { all } = picks;
  const written = all.some((p) => p.note.trim());
  const full = all.length >= MESSAGE_LIMITS.picks;
  return (
    <section className="preview-tray" aria-label="Picked elements">
      <Toolbar>
        <span className="grow">{all.length ? `${plural(all.length, "element")} picked` : "Picked elements"}</span>
        {all.length > 0 && <Button kind="ghost" icon={Trash2} onClick={picks.clear}>Clear</Button>}
        <IconButton icon={X} label="Close" onClick={onClose} />
      </Toolbar>
      <div className="preview-scroll">
        {!all.length && <Hint>Pick an element on the page and write what should be different. The agent gets your words, and where the element is in the code.</Hint>}
        <ol className="picks">{all.map((p) => <PickCard key={p.id} {...{ w, places, p }} fresh={p.id === fresh} write={(note) => picks.write(p.id, note)} remove={() => picks.remove(p.id)} send={() => { if (written) void onSend(); }} />)}</ol>
        {all.length > 0 && <Sent text={() => picksMessage(all, here)} />}
      </div>
      {all.length > 0 && (
        <div className="preview-foot">
          <Button icon={MousePointerClick} disabled={!canPick || full} data-tip={full ? "No more fit in one message" : undefined} onClick={onPick}>Pick another</Button>
          <span className="grow muted">{!written ? "Write what should be different first." : say.why}</span>
          <Act kind="primary" icon={say.now ? Send : ListPlus} disabled={!written} run={onSend}>{sendWords(say)}</Act>
        </div>
      )}
    </section>
  );
}

/** What goes out, to look at before it does: much of it is the page's words. */
export function Sent({ text }: { text(): string }) {
  const [open, setOpen] = useState(false);
  return <details className="preview-sent" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>What the agent gets</summary>{open && <pre>{text()}</pre>}</details>;
}

function PickCard({ w, places, p, fresh, write, remove, send }: { w: Workspace; places: Places; p: Pick; fresh: boolean; write(note: string): void; remove(): void; send(): void }) {
  const e = p.element;
  const name = nameOf(e);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (fresh) { area.current?.focus(); area.current?.scrollIntoView({ block: "nearest" }); } }, [fresh]);
  const picture = pictures.get(p.id);
  const s = e.source;
  return (
    <li className="pick-card">
      <div className="pick-picture">{picture ? <img src={picture} alt="" /> : <ImageOff aria-hidden="true" />}</div>
      <div className="pick-what">
        <div className="pick-name"><b title={name}>{name}</b><Badge>{Math.round(e.box.width)} × {Math.round(e.box.height)}</Badge><IconButton icon={X} label={`Remove ${name}`} onClick={remove} /></div>
        <code className="pick-line" title={e.selector}>{[...(e.hosts ?? []), e.selector].join(" › ")}</code>
        {(s?.file || s?.components?.length) && (
          <div className="pick-line">
            {s.components?.[0] && <span title={s.components.join(" in ")}>{s.components[0]}</span>}
            {s.file && <code><Place w={w} places={places} at={s.file} line={s.line} text={placeText(s.file, s.line, s.column)} /></code>}
          </div>
        )}
        <details><summary>Styles and text</summary>
          <dl className="pick-styles">{stylesOf(e, 12).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{e.text && <div><dt>text</dt><dd>{e.text.slice(0, 300)}</dd></div>}</dl>
        </details>
      </div>
      <textarea ref={area} rows={2} value={p.note} maxLength={MESSAGE_LIMITS.note} placeholder="What should be different?" aria-label={`What should be different about ${name}?`} onChange={(ev) => write(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.nativeEvent.isComposing) { ev.preventDefault(); send(); } }} />
    </li>
  );
}
