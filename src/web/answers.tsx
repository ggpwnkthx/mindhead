/** The actions that answer an Inbox item, wherever that item is shown. */

import { Check, GitPullRequest } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { InboxItem } from "../shared/types.ts";
import { clearDraft, useDraft } from "./drafts.ts";
import { openTab } from "./nav.ts";
import { attempt, rpc, useApp } from "./store.ts";
import { Act, Button } from "./ui.tsx";
import "./answers.css";

export function QuestionText({ text }: { text: string }) {
  const id = useId();
  const preview = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const box = preview.current!;
    const content = body.current!;
    const measure = () => setClipped(content.offsetHeight > box.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(content);
    return () => observer.disconnect();
  }, [text, open]);

  return <>
    <span id={id} ref={preview} className="answer-question" data-expanded={open}><span ref={body}>{text}</span></span>
    {(clipped || open) && <button type="button" className="link answer-question-toggle" aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all"}</button>}
  </>;
}

/** An answer that was begun in one place goes on in the other. */
export function AnswerForm({ item, id, label = "Your answer", autoFocus, onDone, settled }: { item: Pick<InboxItem, "id">; id?: string; label?: string; autoFocus?: boolean; onDone?(): void; settled?: boolean }) {
  const draft = `answer ${item.id}`;
  const [text, setText] = useDraft(draft);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (sending.current || settled || !text.trim()) return;
    sending.current = true;
    setBusy(true);
    try {
      if (!(await attempt(() => rpc("inbox.answer", { id: item.id, answer: text }), "Answered")).ok) return;
      clearDraft(draft, text);
      onDone?.();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return (
    <form className="answer-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <input data-next="" id={id} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label={label} autoFocus={autoFocus} readOnly={busy} />
      <Button type="submit" kind="primary" icon={Check} busy={busy} disabled={settled || !text.trim()}>Answer</Button>
    </form>
  );
}

/** Both decisions are explicit. Follow the branch when the diff is somewhere else. */
export function PublishActs({ item, review, onDone }: { item: Pick<InboxItem, "id" | "workspaceId">; review?: boolean; onDone?(): void }) {
  const deciding = useRef(false);
  const [busy, setBusy] = useState<boolean>();
  const answer = async (approve: boolean) => {
    if (deciding.current) return;
    deciding.current = true;
    setBusy(approve);
    try {
      if ((await attempt(() => rpc("inbox.publish", { id: item.id, approve }), approve ? (m) => m : "Declined")).ok) onDone?.();
    } finally {
      deciding.current = false;
      setBusy(undefined);
    }
  };
  return (
    <>
      {review && <Button kind="ghost" icon={GitPullRequest} onClick={() => openTab(item.workspaceId, { tab: "changes" })}>Review</Button>}
      <Button busy={busy === false} disabled={busy !== undefined} onClick={() => void answer(false)}>Decline</Button>
      <Button kind="primary" data-next={review ? undefined : ""} busy={busy === true} disabled={busy !== undefined} onClick={() => void answer(true)}>Publish</Button>
    </>
  );
}

export function GotIt({ item, onDone, mark }: { item?: Pick<InboxItem, "id">; onDone?(): void; mark?(): void }) {
  const got = async () => {
    if (item && !(await attempt(() => rpc("inbox.answer", { id: item.id, answer: "read" }))).ok) return;
    mark?.();
    onDone?.();
  };
  return <Act data-next="" run={got}>Got it</Act>;
}

/** An orchestrator may ask for one of its agents. Then this is whose branch it is. */
export function useOther(item: InboxItem | undefined): string | undefined {
  const { workspaces } = useApp();
  return item?.by && item.by !== item.workspaceId ? workspaces.find((w) => w.id === item.workspaceId)?.name : undefined;
}
