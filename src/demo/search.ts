/** Words in what was said in the demo: tasks, questions, reports. */

import { matches } from "./words.ts";
import type { AppState, SearchHit, SearchResults } from "../shared/types.ts";

export function search(s: AppState, query: string, scope: { projectId?: string; workspaceId?: string }): SearchResults {
  const words = query.toLowerCase().split(/\s+/).map((w) => w.replaceAll('"', "")).filter(Boolean);
  const said: Omit<SearchHit, "snippet" | "passage">[] & { text?: string }[] = [];
  const texts: string[] = [];
  const add = (workspaceId: string, by: SearchHit["by"], kind: SearchHit["kind"], at: number, text: string) => { said.push({ workspaceId, by, kind, at }); texts.push(text); };
  for (const w of s.workspaces) {
    if ((scope.workspaceId && w.id !== scope.workspaceId) || (scope.projectId && w.projectId !== scope.projectId)) continue;
    if (w.prompt) add(w.id, "person", "task", w.createdAt, w.prompt);
    if (w.agent.message) add(w.id, "agent", "message", w.agent.since, w.agent.message);
    for (const i of s.inbox.filter((i) => i.workspaceId === w.id)) add(w.id, "agent", i.kind === "ask" || i.kind === "skill" ? "question" : "report", i.at, i.kind === "publish" ? String((JSON.parse(i.body) as { title?: string }).title) : i.body);
  }
  const hits = said.flatMap((h, i): SearchHit[] => {
    const parts = matches(texts[i]!, words);
    return parts ? [{ ...h, snippet: parts, passage: parts }] : [];
  });
  return { hits: hits.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)), skipped: s.workspaces.filter((w) => w.state === "stopped" && (!scope.workspaceId || w.id === scope.workspaceId) && (!scope.projectId || w.projectId === scope.projectId)).map((w) => ({ workspaceId: w.id, why: "stopped" as const })), more: 0, tookMs: 40 };
}
