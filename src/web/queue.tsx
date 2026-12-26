/** The box under an agent's terminal: what is lined up for it, and what to say next. */

import { ArrowDown, ArrowUp, GripVertical, ListPlus, Pause, Play, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { fill } from "../shared/snippets.ts";
import type { QueuedMessage, Workspace } from "../shared/types.ts";
import { blanksLeft, knownIn, TemplatePick, useBlanks } from "./snippets.tsx";
import { attempt, plural, rpc, useApp } from "./store.ts";
import { Button, IconButton } from "./ui.tsx";
import "./queue.css";

export function MessageBox({ w }: { w: Workspace }) {
  const app = useApp();
  const q = app.queued[w.id];
  const items = q?.items ?? [];
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string>();
  const now = q?.ready ?? false;
  // A template that was put in gets its first blank selected.
  const area = useRef<HTMLTextAreaElement>(null);
  const [putIn, setPutIn] = useState(0);
  useBlanks(area, putIn);

  const submit = async () => {
    const said = text.trim();
    // A blank left in a template would reach the agent as it is.
    if (!said || blanksLeft(said)) return;
    // Idle: it goes in at once. At work: it waits for the turn to end. The button says which of the two it is.
    const done = now ? await attempt(() => rpc("queue.send", { workspaceId: w.id, text: said })) : await attempt(() => rpc("queue.add", { workspaceId: w.id, text: said }), "Queued");
    if (done.ok) setText("");
  };
  const move = (id: string, to: number) => void attempt(() => rpc("queue.move", { id, to }));
  const why = q?.paused ? "Paused. Nothing goes out until you resume." : q?.held ? `Holding: ${q.held}` : items.length && !now ? "Waiting for it to finish this turn." : undefined;
  // A blank left in a template would reach the agent as it is. The button is out of reach then; saying so is for when it is sent all the same.
  const unfilled = fill(text, {}).left.length > 0;
  return (
    <div className="queue">
      {items.length > 0 && (
        <>
          <div className="queue-head">
            <span>{plural(items.length, "message")} waiting</span>
            {why && <span className="queue-why">{why}</span>}
            <span className="grow" />
            <Button kind="ghost" icon={q?.paused ? Play : Pause} onClick={() => void attempt(() => rpc("queue.pause", { workspaceId: w.id, paused: !q?.paused }))}>{q?.paused ? "Resume" : "Pause"}</Button>
            <Button kind="ghost" icon={Trash2} onClick={() => void attempt(() => rpc("queue.clear", { workspaceId: w.id }))}>Clear</Button>
          </div>
          <ol className="queue-list">
            {items.map((m, n) => <Queued key={m.id} m={m} n={n} last={items.length - 1} editing={editing === m.id} onEdit={setEditing} move={move} />)}
          </ol>
        </>
      )}
      <form className="say" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <TemplatePick projectId={w.projectId} compact onPick={(t) => { setText(fill(t.body, knownIn(app, w)).text); setPutIn((n) => n + 1); }} />
        <textarea ref={area} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }} placeholder={now ? "Message the agent" : q?.paused ? "Message the agent. The queue is paused." : q?.held ? `Message the agent. ${q.held}` : "Message the agent when it has finished this turn"} aria-label="Message the agent" />
        <Button kind="primary" type="submit" icon={now ? Send : ListPlus} disabled={!text.trim() || unfilled}>{now ? "Send" : "Queue"}</Button>
      </form>
    </div>
  );
}

function Queued({ m, n, last, editing, onEdit, move }: { m: QueuedMessage; n: number; last: number; editing: boolean; onEdit(id: string | undefined): void; move(id: string, to: number): void }) {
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
        <IconButton icon={Send} label="Send now" onClick={() => void attempt(() => rpc("queue.send", { workspaceId: m.workspaceId, id: m.id }), "Sent")} />
      </>}
      <IconButton icon={editing ? X : Trash2} label={editing ? "Cancel" : "Remove"} onClick={() => (editing ? onEdit(undefined) : void attempt(() => rpc("queue.delete", { id: m.id })))} />
    </li>
  );
}
