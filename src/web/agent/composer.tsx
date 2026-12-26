/** The box under a conversation: what is lined up for it, and what to say next. */

import { ArrowDown, ArrowUp, GripVertical, ListPlus, Pause, Play, Send, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type RefObject } from "react";
import { fill } from "../../shared/snippets.ts";
import type { QueuedMessage, Workspace } from "../../shared/types.ts";
import { clearDraft, draftOf, setDraft, useDraft, withInserted } from "../drafts.ts";
import { knownIn, TemplatePick, useBlanks } from "../snippets.tsx";
import { useSay } from "../say.ts";
import { attempt, plural, rpc, useApp } from "../store.ts";
import { Button, IconButton } from "../ui.tsx";
import "./composer.css";

const draftKey = (workspaceId: string) => `message ${workspaceId}`;

/** The boxes that are in the page, by their agent, each with what gives it the keyboard. */
const boxes = new Map<string, () => void>();
/**
 * A box that isn't there yet gets the keyboard when it comes, unless that takes so long that somebody is at something else.
 * On a phone the one below the terminal may come first, and make way for the one below the chat. So it isn't only for the first.
 */
const PATIENCE = 3000;
let wanted: { id: string; at: number } | undefined;

/** Adds to what is being written to an agent, and goes to the box. False if there is no box for it in the page: it has the text once it is shown. */
export function addToMessage(workspaceId: string, text: string): boolean {
  setDraft(draftKey(workspaceId), withInserted(draftOf(draftKey(workspaceId)), text));
  const focus = boxes.get(workspaceId);
  if (focus) focus();
  else wanted = { id: workspaceId, at: Date.now() };
  return !!focus;
}

/** As high as what is written in it. The stylesheet says where that ends and it scrolls. */
function useGrowing(area: RefObject<HTMLTextAreaElement | null>, text: string): void {
  const fit = () => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };
  useLayoutEffect(fit, [text]);
  // In a narrower box the same text takes more lines.
  useEffect(() => {
    let width = area.current!.clientWidth;
    const observer = new ResizeObserver(() => { const now = area.current?.clientWidth; if (now && now !== width) { width = now; fit(); } });
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
}

export function Composer({ w }: { w: Workspace }) {
  const app = useApp();
  const q = app.queued[w.id];
  const items = q?.items ?? [];
  const [text, setText] = useDraft(draftKey(w.id));
  const [editing, setEditing] = useState<string>();
  const say = useSay(w);
  // A template that was put in gets its first blank selected.
  const area = useRef<HTMLTextAreaElement>(null);
  const [putIn, setPutIn] = useState(0);
  useGrowing(area, text);
  useBlanks(area, putIn);

  useEffect(() => {
    const focus = () => void setTimeout(() => {
      // By then the box shows what was added.
      const el = area.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      el.scrollTop = el.scrollHeight;
    });
    boxes.set(w.id, focus);
    if (wanted?.id === w.id && Date.now() - wanted.at < PATIENCE) focus();
    return () => { if (boxes.get(w.id) === focus) boxes.delete(w.id); };
  }, [w.id]);

  const submit = async () => { if (await say.send(text)) clearDraft(draftKey(w.id), text); };
  const move = (id: string, to: number) => void attempt(() => rpc("queue.move", { id, to }));
  // A blank left in a template would reach the agent as it is. The button is out of reach then; saying so is for when it is sent all the same.
  const unfilled = fill(text, {}).left.length > 0;
  return (
    <div className="queue">
      {items.length > 0 && (
        <>
          <div className="queue-head">
            <span>{plural(items.length, "message")} waiting</span>
            {say.why && <span className="queue-why">{say.why}</span>}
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
        <textarea ref={area} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }} placeholder={say.placeholder} aria-label="Message the agent" />
        <Button kind="primary" type="submit" icon={say.now ? Send : ListPlus} disabled={!text.trim() || unfilled}>{say.label}</Button>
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
