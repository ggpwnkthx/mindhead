/** Words in what was said in the demo: in the chats it shows, and on the terminals of agents whose chat isn't whole. As core/search.ts does it, with the same matching. */

import { inTerminal } from "../guest/search.ts";
import type { Terminal } from "../guest/terminals.ts";
import type { ActivityEvent } from "../shared/activity.ts";
import { has, parseQuery, passage, snippet } from "../shared/search.ts";
import type { AppState, SearchHit, SearchResults, Workspace } from "../shared/types.ts";
import type { DemoConversations } from "./conversations.ts";
import { linesOf } from "./terminals.ts";

/** Hits of one agent, the newest. */
const MOST = 12;
interface Line extends Pick<SearchHit, "by" | "kind" | "at" | "find"> { text: string }

/** What somebody said. Steps aren't searched, and neither are wishes to publish. */
function lineOf(w: Workspace, e: ActivityEvent, first: boolean): Line[] {
  const line = (by: Line["by"], kind: Line["kind"], text: string): Line[] => [{ by, kind, at: e.at, text }];
  switch (e.kind) {
    case "person": case "agent": case "message":
      return line(e.kind === "message" ? e.by : e.kind, first && e.text === w.prompt ? "task" : "message", e.text);
    case "question": case "report": return line("agent", e.kind, e.text);
    case "answer": return line(e.by, "answer", e.text);
    default: return [];
  }
}

export async function search(s: AppState, conversations: DemoConversations, query: string, scope: { projectId?: string; workspaceId?: string }): Promise<SearchResults> {
  const began = Date.now();
  const q = parseQuery(query);
  if (!q.all.length) throw new Error("what should be searched for?");
  const spaces = s.workspaces.filter((w) => (scope.workspaceId ? w.id === scope.workspaceId : !scope.projectId || w.projectId === scope.projectId));
  if (scope.workspaceId && !spaces.length) throw new Error("that workspace doesn't exist (any more)");
  const hits: SearchHit[] = [];
  const skipped: SearchResults["skipped"] = [];
  let more = 0;
  for (const w of spaces) {
    const { events, why } = conversations.whole(w.id);
    if (w.state !== "running") skipped.push({ workspaceId: w.id, why: w.state === "unreachable" ? "offline" : "stopped" });
    // One that runs and can't be searched all the same.
    else if (why === "not-answering") skipped.push({ workspaceId: w.id, why: "timeout" });
    // The chat also has the questions of other agents to this one. Those are found with the agent that asked.
    const theirs = new Set(s.inbox.filter((i) => i.workspaceId !== w.id).map((i) => i.id));
    const lines = events.flatMap((e, i) => ("inboxId" in e && theirs.has(e.inboxId) ? [] : lineOf(w, e, i === 0)));
    for (const n of s.notes) if (n.workspaceId === w.id && !n.sentAt) lines.push({ by: "person", kind: "note", at: n.at, text: `${n.path}:${n.line}\n${n.code.trim()}\n${n.body}` });
    const found = lines.filter((l) => has(l.text, q));
    const screen = w.state === "running" && why === "harness" ? w.terminals.find((t) => t.kind === "agent") : undefined;
    if (screen) {
      const answer = await inTerminal({ id: screen.id, lines: async () => linesOf(w, screen) } as Terminal, query, MOST);
      found.push(...answer.hits.map((h): Line => ({ by: h.by, kind: "terminal", text: h.text, find: h.find })));
      more += answer.more;
    }
    found.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    more += Math.max(0, found.length - MOST);
    for (const { text, ...l } of found.slice(0, MOST)) hits.push({ workspaceId: w.id, ...l, snippet: snippet(text, q), passage: passage(text, q) });
  }
  return { hits: hits.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)), skipped, more, tookMs: Date.now() - began };
}
