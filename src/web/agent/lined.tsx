/** What is lined up for an agent: above the message box while it runs, and below why it doesn't when it doesn't. */

import { ArrowDown, ArrowUp, Ellipsis, GripVertical, ListPlus, Pause, Play, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import type { AppState, QueuedMessage, TakenOut, Workspace } from "../../shared/types.ts";
import { canOnlyRead } from "../attention.ts";
import { clearDraft, useDraft } from "../drafts.ts";
import { useSay } from "../say.ts";
import { blanksLeft } from "../snippets.tsx";
import { attempt, message, plural, rpc, sentWords, toast, useApp } from "../store.ts";
import { Button, IconButton, Menu } from "../ui.tsx";
import "./lined.css";

type Line = AppState["queued"][string] | undefined;

/** Why nothing goes out while the agent doesn't run, in the words of what has to be done. Undefined where that is up to nobody here. */
function awayWhy(w: Workspace, q: Line): string | undefined {
  const until = w.archivedAt ? "Waits until it is brought back" : w.state === "stopped" || w.state === "error" ? "Waits until the agent is started" : undefined;
  return until && `${until}${q?.paused ? " and you resume the queue" : ""}.`;
}

/** For "Start": what the agent hears once it runs. Of a queue that is paused only what was to go in at once does. */
export function startTip(q: Line): string | undefined {
  if (!q?.items.length) return undefined;
  const n = q.paused ? q.items.filter((m) => m.first).length : q.items.length;
  return n ? `${plural(n, "queued message")} will go to the agent once it runs` : `Its queue is paused, so ${plural(q.items.length, "message")} will wait until you resume it`;
}

/** Below the conversation of one that doesn't run. What is written there is lined up, as `mindhead queue add` does. */
export function LinedAway({ w }: { w: Workspace }) {
  const q = useApp().queued[w.id];
  const box = canOnlyRead(w);
  if (!box && !q?.items.length) return null;
  return <div className="queue" data-part="composer"><Lined w={w} />{box && <LineUp w={w} />}</div>;
}

function LineUp({ w }: { w: Workspace }) {
  const key = `message ${w.id}`;
  const [text, setText] = useDraft(key);
  const say = useSay(w);
  const submit = async () => { if (await say.send(text)) clearDraft(key, text); };
  return (
    <form className="say" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea rows={Math.min(6, text.split("\n").length)} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }} placeholder={w.archivedAt ? "Line up a message for when it is back" : w.state === "stopped" ? "Line up a message for when it is started" : say.placeholder} aria-label="Message the agent" />
      <div className="say-row"><span className="grow" /><Button kind="primary" type="submit" icon={ListPlus} disabled={!text.trim() || blanksLeft(text)}>Queue</Button></div>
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

/** The messages that wait for their turn. */
export function Lined({ w }: { w: Workspace }) {
  const q = useApp().queued[w.id];
  const say = useSay(w);
  const why = awayWhy(w, q) ?? say.why;
  const [editing, setEditing] = useState<string>();
  const items = q?.items ?? [];
  if (!items.length) return null;
  const move = (id: string, to: number) => void attempt(() => rpc("queue.move", { id, to }));
  return (
    <>
      <div className="queue-head">
        <span>{plural(items.length, "message")} waiting</span>
        {why && <span className="queue-why">{why}</span>}
        <span className="grow" />
        <Button kind="ghost" icon={q?.paused ? Play : Pause} onClick={() => void attempt(() => rpc("queue.pause", { workspaceId: w.id, paused: !q?.paused }))}>{q?.paused ? "Resume" : "Pause"}</Button>
        <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="More for this queue" {...p} />} items={[{ label: "Clear", note: "Removes every message that waits", icon: Trash2, danger: true, run: () => void takeOut(w.id, () => rpc("queue.clear", { workspaceId: w.id })) }]} />
      </div>
      <ol className="queue-list">
        {items.map((m, n) => <Queued key={m.id} m={m} n={n} last={items.length - 1} editing={editing === m.id} onEdit={setEditing} move={move} away={w.state !== "running"} />)}
      </ol>
    </>
  );
}

function Queued({ m, n, last, editing, onEdit, move, away }: { m: QueuedMessage; n: number; last: number; editing: boolean; onEdit(id: string | undefined): void; move(id: string, to: number): void; away: boolean }) {
  const [draft, setDraft] = useState(m.text);
  const [over, setOver] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const followed = useRef(false);
  const edit = () => { setDraft(m.text); onEdit(m.id); };
  const save = async () => { if ((await attempt(() => rpc("queue.update", { id: m.id, text: draft }))).ok) onEdit(undefined); };
  const step = (to: number) => { followed.current = true; move(m.id, to); };
  // Moved with the keys, the row stays under the fingers.
  useEffect(() => { if (followed.current) { followed.current = false; row.current?.focus(); } }, [n]);
  const keys = (e: KeyboardEvent) => {
    if (e.altKey && e.key === "ArrowUp" && n > 0) { e.preventDefault(); step(n - 1); }
    else if (e.altKey && e.key === "ArrowDown" && n < last) { e.preventDefault(); step(n + 1); }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = e.dataTransfer.getData("text/plain");
    if (id && id !== m.id) move(id, n);
  };
  return (
    <li ref={row} draggable={!editing} tabIndex={0} className={over ? "over" : ""} aria-label={`Message ${n + 1} of ${last + 1}`} onKeyDown={keys} onDragStart={(e) => e.dataTransfer.setData("text/plain", m.id)} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <GripVertical className="grip" />
      <span className="queue-n">{n + 1}</span>
      {editing ? (
        <textarea autoFocus value={draft} rows={Math.min(6, draft.split("\n").length)} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void save(); } else if (e.key === "Escape") onEdit(undefined); }} aria-label="Edit the message" />
      ) : (
        <button type="button" className="queue-text" onClick={edit} data-tip="Edit it">{m.text}</button>
      )}
      {editing ? <Button kind="primary" onClick={() => void save()}>Save</Button> : <>
        <IconButton icon={ArrowUp} label="Move up" disabled={n === 0} onClick={() => step(n - 1)} />
        <IconButton icon={ArrowDown} label="Move down" disabled={n === last} onClick={() => step(n + 1)} />
        {!away && <IconButton icon={Send} label="Send now" onClick={() => void attempt(() => rpc("queue.send", { workspaceId: m.workspaceId, id: m.id }), sentWords("Sent"))} />}
      </>}
      <IconButton icon={editing ? X : Trash2} label={editing ? "Cancel" : "Remove"} onClick={() => (editing ? onEdit(undefined) : void takeOut(m.workspaceId, () => rpc("queue.delete", { id: m.id })))} />
    </li>
  );
}
