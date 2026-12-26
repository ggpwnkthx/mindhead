/**
 * Answering what an agent asked: one form with one set of words, wherever it is
 * shown. That is below the header of its page, on Home, in its chat and on its
 * card on the board. What is around it is theirs.
 */

import { Check, GitPullRequest } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { InboxItem } from "../shared/types.ts";
import { clearDraft, useDraft } from "./drafts.ts";
import { openTab } from "./nav.ts";
import { attempt, rpc, useApp } from "./store.ts";
import { Act, Button } from "./ui.tsx";

/** A box for an answer. Who gets it is said above. An answer that was begun in one place goes on in the other. */
export function AnswerForm({ item, id, label = "Your answer", autoFocus, onDone }: { item: Pick<InboxItem, "id">; id?: string; /** For screen readers, where several are on one page. */ label?: string; autoFocus?: boolean; onDone?(): void }) {
  const draft = `answer ${item.id}`;
  const [text, setText] = useDraft(draft);
  const send = async () => {
    if (!text.trim() || !(await attempt(() => rpc("inbox.answer", { id: item.id, answer: text }), "Answered")).ok) return;
    clearDraft(draft, text);
    onDone?.();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <input data-next="" id={id} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label={label} autoFocus={autoFocus} />
      <Act kind="primary" icon={Check} disabled={!text.trim()} run={send}>Answer</Act>
    </form>
  );
}

/** To let it publish or not, the likeliest last. `review` leads to the changes, where they aren't on the page already. */
export function PublishActs({ item, review }: { item: Pick<InboxItem, "id" | "workspaceId">; review?: boolean }) {
  const answer = (approve: boolean) => attempt(() => rpc("inbox.publish", { id: item.id, approve }), approve ? (m) => m : "Declined");
  return (
    <>
      {review && <Button kind="ghost" icon={GitPullRequest} onClick={() => openTab(item.workspaceId, { tab: "changes" })}>Review</Button>}
      <Act run={() => answer(false)}>Decline</Act>
      <Act kind="primary" run={() => answer(true)}>Publish</Act>
    </>
  );
}

/** For a report: nothing waits for that, and this puts it away. */
export const GotIt = ({ item }: { item: Pick<InboxItem, "id"> }) => <Act run={() => attempt(() => rpc("inbox.answer", { id: item.id, answer: "read" }))}>Got it</Act>;

/** An orchestrator may ask for one of its agents. Then this is whose branch it is. */
export function useOther(item: InboxItem | undefined): string | undefined {
  const { workspaces } = useApp();
  return item?.by && item.by !== item.workspaceId ? workspaces.find((w) => w.id === item.workspaceId)?.name : undefined;
}

// ── One at a time ────────────────────────────────────────────────────────

/** The chat that is in the page, with the questions it has a form for. */
interface InChat { workspaceId: string; items: ReadonlySet<string>; /** Goes to the form, wherever in the conversation it is. */ show(id: string): void }
let chat: InChat | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

/** The chat says so for as long as it is in front, and calls what this returns when it no longer is. */
export function answersInChat(next: InChat): () => void {
  const tell = (now: InChat | undefined) => { chat = now; for (const listener of listeners) listener(); };
  tell(next);
  return () => { if (chat === next) tell(undefined); };
}

/** What is asked in the conversation is answered there. The same form below the header would be one too many. */
export function useInChat(workspaceId: string): InChat | undefined {
  const now = useSyncExternalStore(subscribe, () => chat, () => chat);
  return now?.workspaceId === workspaceId ? now : undefined;
}
