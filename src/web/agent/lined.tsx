/** What is lined up for an agent: above the message box while it runs, and below why it doesn't when it doesn't. */

import { ArrowDown, ArrowUp, Ellipsis, GripVertical, ListPlus, Pause, Play, Trash2, X, Zap } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent } from "react";
import type { AppState, QueuedMessage, TakenOut, Workspace } from "../../shared/types.ts";
import { typeInto } from "../at-prompt.tsx";
import { canOnlyRead } from "../attention.ts";
import { clearDraft, draftOf, setDraft, useDraft } from "../drafts.ts";
import { useSay } from "../say.ts";
import { FillFirst, useBlanks } from "../snippets.tsx";
import { attempt, message, plural, rpc, sentWords, toast, useApp } from "../store.ts";
import { Button, IconButton, Menu } from "../ui.tsx";
import "./lined.css";

type Line = AppState["queued"][string] | undefined;

/** By the person. What archiving paused goes on by itself. */
const paused = (q: Line): boolean => !!q?.paused && !q.pausedBy;

/** Why nothing goes out while the agent doesn't run, in the words of what has to be done. Undefined where that is up to nobody here. */
function awayWhy(w: Workspace, q: Line): string | undefined {
  const until = w.archivedAt ? "Waits until it is brought back" : w.state === "stopped" || w.state === "error" ? "Waits until the agent is started" : undefined;
  return until && `${until}${paused(q) ? " and you resume the queue" : ""}.`;
}

/** For "Start": what the agent hears once it runs. Of a queue that is paused only what was to go in at once does. */
export function startTip(q: Line): string | undefined {
  if (!q?.items.length) return undefined;
  const n = q.paused ? q.items.filter((m) => m.first).length : q.items.length;
  return n ? `${plural(n, "queued message")} will go to the agent once it runs` : `Its queue is paused, so ${plural(q.items.length, "message")} will wait until you resume it`;
}

/** Below the conversation of one that doesn't run. What is written there is lined up, as `mindhead queue add` does. */
export function LinedAway({ w }: { w: Workspace }) {
  const { items, gone } = useLine(w);
  const box = canOnlyRead(w);
  if (!box && !items.length && !gone.length) return null;
  return <div className="queue" data-part="composer"><Lined w={w} />{box && <LineUp w={w} />}</div>;
}

function LineUp({ w }: { w: Workspace }) {
  const key = `message ${w.id}`;
  const [text, setText] = useDraft(key);
  const say = useSay(w);
  const area = useRef<HTMLTextAreaElement>(null);
  const { missing, ready } = useBlanks(area, 0);
  const submit = async () => { if (text.trim() && ready() && (await say.send(text))) clearDraft(key, text); };
  return (
    <form className="say line-up" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea ref={area} rows={Math.min(6, text.split("\n").length)} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }} placeholder={w.archivedAt ? "Line up a message for when it is back" : w.state === "stopped" ? "Line up a message for when it is started" : say.placeholder} aria-label="Message the agent" />
      <FillFirst text={text} missing={missing} />
      <div className="say-row"><span className="grow" /><Button kind="primary" type="submit" icon={ListPlus} disabled={!text.trim()}>Queue</Button></div>
    </form>
  );
}

/** Removes at once, and offers to undo it for as long as the notice is there. */
async function takeOut(workspaceId: string, remove: () => Promise<TakenOut>): Promise<void> {
  const r = await attempt(remove);
  if (!r.ok) return;
  const { items } = r.value;
  if (!items.length) return toast("It has gone out already");
  toast(items.length === 1 ? "Removed" : `Removed ${plural(items.length, "message")}`, { action: { label: "Undo", run: () => void putBack(workspaceId, r.value) } });
}

/** The text is only here by now. So if it can't be put back, it can be tried again. */
async function putBack(workspaceId: string, taken: TakenOut): Promise<void> {
  try { await rpc("queue.putBack", { workspaceId, ...taken }); } catch (err) { toast(message(err), { bad: true, action: { label: "Try again", run: () => void putBack(workspaceId, taken) } }); }
}

// ── Editing ──────────────────────────────────────────────────────────────

/**
 * The messages that are being edited in this window, each as it was then. They
 * are kept outside of the list, and what is written with the drafts, so that an
 * edit is still there when its message is gone or another page was in front.
 */
interface Edit { m: QueuedMessage; /** What became of it, if it was gone when the edit was closed and opened again. */ gone?: "sent" | "removed" }
let edits: readonly Edit[] = [];
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const setEdits = (next: readonly Edit[]) => { edits = next; for (const l of listeners) l(); };
const useEdits = () => useSyncExternalStore(subscribe, () => edits, () => edits);
/** Another window may have the same message open, and closing it there doesn't end the edit here. */
const thisWindow = Math.random().toString(36).slice(2).padEnd(8, "0");
const editKey = (id: string) => `queued ${id}`;
const without = (id: string) => edits.filter((e) => e.m.id !== id);

export function openEdit(m: QueuedMessage, text = m.text, gone?: Edit["gone"]): void {
  setDraft(editKey(m.id), text);
  setEdits([...without(m.id), { m, gone }]);
  focusOn(m.id, " textarea");
}

/** The keyboard goes back to the message that was edited. */
export function closeEdit(id: string): void {
  setEdits(without(id));
  setDraft(editKey(id), "");
  void rpc("queue.hold", { id, on: false, by: thisWindow }).catch(() => {});
  focusOn(id);
}

/** Tells the controller for as long as the edit is open. It forgets after three minutes, so one that got lost doesn't matter. */
export function keepHeld(id: string, everyMs = 45_000): () => void {
  const say = () => void rpc("queue.hold", { id, on: true, by: thisWindow }).catch(() => {});
  say();
  const timer = setInterval(say, everyMs);
  return () => clearInterval(timer);
}

/** The keyboard goes to a message, or to something in it, once it is drawn. If it is gone, to the message box. */
function focusOn(id: string, inside = ""): void {
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-message="${id}"]${inside}`) ?? document.querySelector<HTMLElement>(".say textarea");
    el?.focus();
    if (el && "setSelectionRange" in el) (el as HTMLTextAreaElement).setSelectionRange((el as HTMLTextAreaElement).value.length, (el as HTMLTextAreaElement).value.length);
  });
}

// ── The list ─────────────────────────────────────────────────────────────

/** What waits for an agent, and the edits whose message is gone. One that waits for another agent now is edited there. */
function useLine(w: Workspace): { q: Line; items: QueuedMessage[]; gone: Edit[] } {
  const { queued } = useApp();
  const q = queued[w.id];
  const gone = useEdits().filter((e) => e.m.workspaceId === w.id && !Object.values(queued).some((x) => x.items.some((m) => m.id === e.m.id)));
  return { q, items: q?.items ?? [], gone };
}

/** The messages that wait for their turn. */
export function Lined({ w }: { w: Workspace }) {
  const { q, items, gone } = useLine(w);
  const open = useEdits();
  const say = useSay(w);
  const why = awayWhy(w, q) ?? (items.length && items.every((m) => m.maybe) ? "Not sent again by itself." : undefined) ?? say.why ?? (items.every((m) => q?.editing?.includes(m.id)) ? `Waiting while you edit ${items.length === 1 ? "it" : "them"}.` : undefined);
  if (!items.length && !gone.length) return null;
  const move = (id: string, to: number) => void attempt(() => rpc("queue.move", { id, to, workspaceId: w.id }));
  return (
    <>
      {items.length > 0 && <div className="queue-head">
        <span>{plural(items.length, "message")} waiting</span>
        {why && <span className="queue-why">{why}</span>}
        <span className="grow" />
        <Button kind="ghost" icon={paused(q) ? Play : Pause} onClick={() => void attempt(() => rpc("queue.pause", { workspaceId: w.id, paused: !paused(q) }))}>{paused(q) ? "Resume" : "Pause"}</Button>
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="More for this queue" {...p} />} items={[{ label: "Clear", note: "Removes every message that waits", icon: Trash2, danger: true, run: () => void takeOut(w.id, () => rpc("queue.clear", { workspaceId: w.id })) }]} />
      </div>}
      {/* One list for both, so that a box stays the same one, with the keyboard in it, when its message goes. */}
      <ol className="queue-list">
        {[
          ...gone.map(({ m, gone }) => <Queued key={m.id} m={m} n={-1} last={-1} editing gone={q?.gone?.[m.id] ?? gone ?? "unknown"} move={move} w={w} />),
          ...items.map((m, n) => <Queued key={m.id} m={m} n={n} last={items.length - 1} editing={open.some((e) => e.m.id === m.id)} move={move} w={w} />),
        ]}
      </ol>
    </>
  );
}

const GONE = {
  sent: "This message was sent as it was. Send your version as a new one?",
  removed: "This message was removed. Send your version as a new one?",
  unknown: "This message isn't in the queue any more. Send your version as a new one?",
};

function Queued({ m, n, last, editing, gone, move, w }: { m: QueuedMessage; n: number; last: number; editing: boolean; /** It isn't in the line any more, and only the edit is left. */ gone?: keyof typeof GONE; move(id: string, to: number): void; w: Workspace }) {
  const [draft, setText] = useDraft(editKey(m.id));
  const [over, setOver] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const followed = useRef(false);
  const saving = useRef(false);
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    const r = await attempt<unknown>(() => (gone ? rpc("queue.add", { workspaceId: w.id, text: draft }) : rpc("queue.update", { id: m.id, text: draft, workspaceId: m.workspaceId })), gone && "Queued");
    saving.current = false;
    // What was written in the meantime isn't saved yet.
    if (!r.ok || draftOf(editKey(m.id)) !== draft) return;
    closeEdit(m.id);
  };
  const cancel = () => {
    closeEdit(m.id);
    if (draft.trim() && draft !== m.text) toast("Your changes are dropped", { action: { label: "Undo", run: () => openEdit(m, draft, gone === "unknown" ? undefined : gone) } });
  };
  // While this is in the page. Somebody who went elsewhere doesn't hold up the queue for long.
  useEffect(() => (editing && !gone ? keepHeld(m.id) : undefined), [editing, !gone, m.id]);
  const step = (to: number) => { followed.current = true; move(m.id, to); };
  // Moved with the keys, the row stays under the fingers.
  useEffect(() => { if (followed.current) { followed.current = false; row.current?.focus(); } }, [n]);
  const keys = (e: KeyboardEvent) => {
    if (gone) return;
    if (e.altKey && e.key === "ArrowUp" && n > 0) { e.preventDefault(); step(n - 1); }
    else if (e.altKey && e.key === "ArrowDown" && n < last) { e.preventDefault(); step(n + 1); }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = e.dataTransfer.getData("text/plain");
    if (id && id !== m.id && !gone) move(id, n);
  };
  return (
    <li ref={row} data-message={m.id} draggable={!editing} tabIndex={0} className={gone ? "gone" : over ? "over" : ""} aria-label={gone ? "Your version of a message that is gone" : `Message ${n + 1} of ${last + 1}`} onKeyDown={keys} onDragStart={(e) => e.dataTransfer.setData("text/plain", m.id)} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      {!gone && <GripVertical className="grip" />}
      {!gone && <span className="queue-n">{n + 1}</span>}
      {editing ? (
        <textarea value={draft} rows={Math.min(6, draft.split("\n").length)} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void save(); } else if (e.key === "Escape") cancel(); }} aria-label="Edit the message" />
      ) : (
        <button type="button" className="queue-text" onClick={() => openEdit(m)} data-tip="Edit it">{m.text}</button>
      )}
      {m.maybe && !gone && !editing && <span className="queue-maybe" data-tip="Mindhead can't tell whether this went in. Look in its terminal, then send it again or remove it">May not have arrived</span>}
      {gone ? <div className="queue-gone"><p role="status">{GONE[gone]}</p><Button kind="ghost" onClick={cancel}>Discard</Button><Button kind="primary" icon={ListPlus} disabled={!draft.trim()} onClick={() => void save()}>Queue</Button></div>
        : editing ? <><Button kind="primary" onClick={() => void save()}>Save</Button><IconButton icon={X} label="Cancel" onClick={cancel} /></> : <>
          <IconButton icon={ArrowUp} label="Move up" disabled={n === 0} onClick={() => step(n - 1)} />
          <IconButton icon={ArrowDown} label="Move down" disabled={n === last} onClick={() => step(n + 1)} />
          {w.state === "running" && <IconButton icon={Zap} label={w.agent.state === "working" ? "Send now: interrupts what it is doing" : "Send now"} onClick={() => void typeInto(m.workspaceId, (force) => rpc("queue.send", { workspaceId: m.workspaceId, id: m.id, force }), sentWords("Sent"))} />}
          <IconButton icon={Trash2} label="Remove" onClick={() => void takeOut(m.workspaceId, () => rpc("queue.delete", { id: m.id, workspaceId: m.workspaceId }))} />
        </>}
    </li>
  );
}
