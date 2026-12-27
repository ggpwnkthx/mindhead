/** The elements a person pointed at, with what should be different about each. */

import { ImageOff, ListPlus, MousePointerClick, Send, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PickedElement } from "../../preview-bridge.ts";
import type { Say } from "../../say.ts";
import { loadStored, plural, saveStored, toast } from "../../store.ts";
import { Act, Badge, Button, Hint, IconButton, mac, Toolbar } from "../../ui.tsx";
import { type Here, MESSAGE_LIMITS, nameOf, type Pick, picksMessage, placeText, stylesOf } from "./message.ts";
import { Place } from "./place.tsx";
import type { Places } from "./places.ts";
import "./picks.css";

/** Pictures of what was picked, as addresses of blobs. They are too large to be stored, so they are gone after a reload. */
const pictures = new Map<string, string>();

const forget = (id: string) => { const url = pictures.get(id); if (url) URL.revokeObjectURL(url); pictures.delete(id); };

/** A little longer than a notice stays: until then its Undo needs the picture. */
const UNDO_MS = 10_000;

export interface Picks {
  all: Pick[];
  add(element: PickedElement): string;
  picture(id: string, png: Blob): void;
  write(id: string, note: string): void;
  /** Both answer with what brings back what they took. */
  remove(id: string): () => void;
  clear(): () => void;
  /** Takes those that went out, unless something else is written there by now. Says whether any are left. */
  sent(those: readonly Pick[]): boolean;
}

/** Outside of the component, since an Undo may be pressed when another one shows the picks, or none. */
const trays = new Map<string, Pick[]>();
const listeners = new Map<string, Set<() => void>>();
const read = (key: string) => trays.get(key) ?? loadStored<Pick[]>(key, []);

function put(key: string, next: Pick[]): void {
  saveStored(key, next);
  const those = listeners.get(key);
  if (!those) return;
  trays.set(key, next);
  for (const tell of those) tell();
}

/** They stay while other tabs are in front: collecting them takes a while. */
export function usePicks(key: string): Picks {
  const subscribe = useCallback((tell: () => void) => {
    const those = listeners.get(key) ?? new Set();
    listeners.set(key, those.add(tell));
    return () => { those.delete(tell); if (!those.size) { listeners.delete(key); trays.delete(key); } };
  }, [key]);
  const all = useSyncExternalStore(subscribe, () => { const now = read(key); trays.set(key, now); return now; }, () => read(key));
  const [, drawn] = useState(0);
  const take = (gone: (p: Pick) => boolean) => {
    const before = read(key);
    const taken = new Set(before.filter(gone).map((p) => p.id));
    put(key, before.filter((p) => !taken.has(p.id)));
    setTimeout(() => { for (const id of taken) if (!read(key).some((p) => p.id === id)) forget(id); }, UNDO_MS);
    // Each to its old place, and what was picked or written since stays.
    return () => {
      const now = new Map(read(key).map((p) => [p.id, p]));
      const back = before.flatMap((p) => now.get(p.id) ?? (taken.has(p.id) ? p : []));
      const there = new Set(back.map((p) => p.id));
      put(key, [...back, ...[...now.values()].filter((p) => !there.has(p.id))]);
    };
  };
  return {
    all,
    add(element) {
      const id = crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`;
      put(key, [...read(key), { id, element, note: "" }]);
      return id;
    },
    picture(id, png) {
      if (!read(key).some((p) => p.id === id)) return;
      forget(id);
      pictures.set(id, URL.createObjectURL(png));
      drawn((n) => n + 1);
    },
    write: (id, note) => put(key, read(key).map((p) => (p.id === id ? { ...p, note } : p))),
    remove: (id) => take((p) => p.id === id),
    clear: () => take(() => true),
    sent(those) {
      take((p) => those.some((s) => s.id === p.id && s.note === p.note));
      return read(key).length > 0;
    },
  };
}

export const sendWords = (say: { now: boolean }) => (say.now ? "Send to the agent" : "Queue for the agent");

/** Names the picks that nothing is written about, before they go out like that. */
function sendPicksWords(all: readonly Pick[], say: { now: boolean }): string {
  const blank = all.filter((p) => !p.note.trim()).length;
  return blank && blank < all.length ? `${say.now ? "Send" : "Queue"} ${plural(all.length, "pick")}, ${blank} without a note` : sendWords(say);
}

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
  // Only an Undo gets there, after others were picked.
  const over = all.length - MESSAGE_LIMITS.picks;
  const tray = useRef<HTMLElement>(null);
  const sendButton = () => tray.current?.querySelector<HTMLButtonElement>(".preview-foot .btn.primary");
  const next = (from: HTMLTextAreaElement) => {
    const notes = [...tray.current!.querySelectorAll<HTMLTextAreaElement>(".pick-card textarea")];
    (notes[notes.indexOf(from) + 1] ?? sendButton())?.focus();
  };
  const undoable = (words: string, undo: () => void) => toast(words, { action: { label: "Undo", run: undo } });
  return (
    <section ref={tray} className="preview-tray" aria-label="Picked elements">
      <Toolbar>
        <span className="grow">{all.length ? `${plural(all.length, "element")} picked` : "Picked elements"}</span>
        {all.length > 0 && <Button kind="ghost" icon={Trash2} onClick={() => undoable(`Cleared ${plural(all.length, "pick")}`, picks.clear())}>Clear</Button>}
        <IconButton icon={X} label="Close" onClick={onClose} />
      </Toolbar>
      <div className="preview-scroll">
        {!all.length && <Hint>Pick an element on the page and write what should be different. The agent gets your words, and where the element is in the code.</Hint>}
        <ol className="picks">{all.map((p) => <PickCard key={p.id} {...{ w, places, p }} fresh={p.id === fresh} write={(note) => picks.write(p.id, note)} remove={() => undoable(`Removed ${nameOf(p.element)}`, picks.remove(p.id))} next={next} send={() => sendButton()?.click()} />)}</ol>
        {all.length > 0 && <Sent text={() => picksMessage(all, here)} />}
      </div>
      {all.length > 0 && (
        <div className="preview-foot">
          <Button icon={MousePointerClick} disabled={!canPick || full} data-tip={full ? "No more fit in one message" : undefined} onClick={onPick}>Pick another</Button>
          <span className="grow muted">{!written ? "Write what should be different first." : over > 0 ? `Only ${MESSAGE_LIMITS.picks} fit in one message. Remove ${over} first.` : say.why}</span>
          <Act kind="primary" icon={say.now ? Send : ListPlus} disabled={!written || over > 0} data-tip={`${say.now ? "Send" : "Queue"} all  ${mac ? "⌘Enter" : "Ctrl+Enter"}`} run={onSend}>{sendPicksWords(all, say)}</Act>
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

function PickCard({ w, places, p, fresh, write, remove, next, send }: { w: Workspace; places: Places; p: Pick; fresh: boolean; write(note: string): void; remove(): void; next(from: HTMLTextAreaElement): void; /** All of them. */ send(): void }) {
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
      <textarea ref={area} rows={2} value={p.note} maxLength={MESSAGE_LIMITS.note} placeholder="What should be different?" aria-label={`What should be different about ${name}?`} onChange={(ev) => write(ev.target.value)} onKeyDown={(ev) => {
        if (ev.key !== "Enter" || ev.nativeEvent.isComposing) return;
        const all = ev.metaKey || ev.ctrlKey;
        if (ev.shiftKey && !all) return;
        ev.preventDefault();
        if (all) send(); else next(ev.currentTarget);
      }} />
    </li>
  );
}
