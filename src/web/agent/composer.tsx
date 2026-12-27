/** The box under a conversation: what is lined up for it, and what to say next. */

import { ListPlus, MessageSquarePlus, Send } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Workspace } from "../../shared/types.ts";
import { needsOf } from "../attention.ts";
import { clearDraft, draftOf, setDraft, useDraft, withInserted } from "../drafts.ts";
import { AgentModel, modelName } from "../models.tsx";
import { FillFirst, knownIn, SaveTemplate, TemplatePick, useTemplates } from "../snippets.tsx";
import { useSay } from "../say.ts";
import { useApp, useNarrow } from "../store.ts";
import { CacheLeft } from "../timers.tsx";
import { Button, Pick } from "../ui.tsx";
import { Lined } from "./lined.tsx";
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
  useGrowing(area, text);
  const templates = useTemplates(area, { read: () => draftOf(draftKey(w.id)), write: setText, known: knownIn(app, w) });
  const [saving, setSaving] = useState(false);
  // A blank left in a template would reach the agent as it is.
  const submit = async () => { if (text.trim() && templates.ready() && (await say.send(text))) { clearDraft(draftKey(w.id), text); templates.sent(); } };
  // The dialog has a field and a button of its own, which would send the message from inside of the form.
  return <>
    <form className="say" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea ref={area} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }} placeholder={say.placeholder} aria-label="Message the agent" />
      <FillFirst text={text} missing={templates.missing} />
      <SayRow w={w} send={<Button kind="primary" type="submit" icon={say.now ? Send : ListPlus} disabled={!text.trim()}>{say.label}</Button>}>
        <TemplatePick projectId={w.projectId} compact onPick={templates.pick} canSave={!!text.trim()} onSave={() => setSaving(true)} />
      </SayRow>
    </form>
    {saving && <SaveTemplate body={text} onClose={() => setSaving(false)} />}
  </>;
}
