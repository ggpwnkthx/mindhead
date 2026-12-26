/** The box under a conversation: what is lined up for it, and what to say next. */

import { ArrowDown, ArrowUp, GripVertical, ListPlus, MessageSquarePlus, Pause, Play, Send, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { fill } from "../../shared/snippets.ts";
import type { QueuedMessage, Workspace } from "../../shared/types.ts";
import { needsOf } from "../attention.ts";
import { clearDraft, draftOf, setDraft, useDraft, withInserted } from "../drafts.ts";
import { AgentModel, modelName } from "../models.tsx";
import { knownIn, TemplatePick, useBlanks } from "../snippets.tsx";
import { useSay } from "../say.ts";
import { attempt, plural, rpc, sentWords, useApp, useNarrow } from "../store.ts";
import { CacheLeft } from "../timers.tsx";
import { Button, IconButton, Pick } from "../ui.tsx";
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
    // Measured with the letters of another font, the hint in an empty box may have had a line more.
    void document.fonts.ready.then(fit);
    return () => observer.disconnect();
  }, []);
}

/** Which question is open, if one is: its answer goes into the bar at the top, or into the terminal. */
function useQuestion(w: Workspace): string | undefined {
  const need = needsOf(useApp(), w, true).find((n) => n.kind === "question" || n.kind === "terminal");
  return need && ("item" in need ? need.item.id : `terminal ${w.agent.since}`);
}

/** Below the chat and the terminal. While a question is open the box for its answer is the only one, unless somebody wants this one as well or had begun to write in it. */
export function Composer({ w }: { w: Workspace }) {
  const narrow = useNarrow();
  const [text] = useDraft(draftKey(w.id));
  const area = useRef<HTMLTextAreaElement>(null);
  const question = useQuestion(w);
  const [also, setAlso] = useState<string>();
  const folded = question !== undefined && also !== question && !text;
  // What is being written keeps its box, also when all of it is deleted again.
  useEffect(() => { if (question && text) setAlso(question); }, [question, !text]);

  const focus = () => void setTimeout(() => {
    // By then the box is there, and shows what was added.
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.scrollTop = el.scrollHeight;
  });
  useEffect(() => {
    boxes.set(w.id, focus);
    if (wanted?.id === w.id && Date.now() - wanted.at < PATIENCE) focus();
    return () => { if (boxes.get(w.id) === focus) boxes.delete(w.id); };
  }, [w.id]);
  // Once the last question is answered its box is gone, and the keyboard goes on here.
  const before = useRef(question);
  useEffect(() => {
    if (before.current && !question && !narrow && (document.activeElement ?? document.body) === document.body) focus();
    before.current = question;
  }, [question]);

  return (
    <div className="queue">
      <Lined w={w} />
      {folded ? <div className="say"><SayRow w={w}><Button kind="ghost" icon={MessageSquarePlus} onClick={() => { setAlso(question); focus(); }}>Say something else</Button></SayRow></div> : <Box w={w} area={area} />}
    </div>
  );
}

/** Under the box: what it is said to, and for how long its cache stays warm. `send` is at the right. */
function SayRow({ w, children, send }: { w: Workspace; children: ReactNode; send?: ReactNode }) {
  return <div className="say-row">{children}<HarnessModel w={w} /><CacheLeft w={w} /><span className="grow" />{send}</div>;
}

/** The harness and its model, which can be switched where the harness lets one. */
export function HarnessModel({ w }: { w: Workspace }) {
  const app = useApp();
  const narrow = useNarrow();
  const h = app.harnesses.find((x) => x.id === w.harness);
  if (!h) return null;
  if (!h.switches) return <span className="say-model">{h.name}{w.model && `, ${modelName(app, w.projectId, w.harness, w.model)}`}</span>;
  return <AgentModel w={w} trigger={(model, p) => { const words = `${h.name}, ${model === "Default model" ? "default model" : model}`; return <Pick aria-label={`Model: ${words}`} data-tip={`${w.version ? `${h.name} ${w.version}. ` : ""}Switch its model`} {...p}>{narrow ? model : words}</Pick>; }} />;
}

function Box({ w, area }: { w: Workspace; area: RefObject<HTMLTextAreaElement | null> }) {
  const app = useApp();
  const [text, setText] = useDraft(draftKey(w.id));
  const say = useSay(w);
  // A template that was put in gets its first blank selected.
  const [putIn, setPutIn] = useState(0);
  useGrowing(area, text);
  useBlanks(area, putIn);
  const submit = async () => { if (await say.send(text)) clearDraft(draftKey(w.id), text); };
  // A blank left in a template would reach the agent as it is. The button is out of reach then; saying so is for when it is sent all the same.
  const unfilled = fill(text, {}).left.length > 0;
  return (
    <form className="say" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea ref={area} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }} placeholder={say.placeholder} aria-label="Message the agent" />
      <SayRow w={w} send={<Button kind="primary" type="submit" icon={say.now ? Send : ListPlus} disabled={!text.trim() || unfilled}>{say.label}</Button>}>
        <TemplatePick projectId={w.projectId} compact onPick={(t) => { setText(fill(t.body, knownIn(app, w)).text); setPutIn((n) => n + 1); }} />
      </SayRow>
    </form>
  );
}

/** The messages that wait for their turn. */
function Lined({ w }: { w: Workspace }) {
  const q = useApp().queued[w.id];
  const { why } = useSay(w);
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
        <Button kind="ghost" icon={Trash2} onClick={() => void attempt(() => rpc("queue.clear", { workspaceId: w.id }))}>Clear</Button>
      </div>
      <ol className="queue-list">
        {items.map((m, n) => <Queued key={m.id} m={m} n={n} last={items.length - 1} editing={editing === m.id} onEdit={setEditing} move={move} />)}
      </ol>
    </>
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
        <IconButton icon={Send} label="Send now" onClick={() => void attempt(() => rpc("queue.send", { workspaceId: m.workspaceId, id: m.id }), sentWords("Sent"))} />
      </>}
      <IconButton icon={editing ? X : Trash2} label={editing ? "Cancel" : "Remove"} onClick={() => (editing ? onEdit(undefined) : void attempt(() => rpc("queue.delete", { id: m.id })))} />
    </li>
  );
}
