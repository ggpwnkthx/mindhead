/**
 * Finding words in what was said.
 *
 * The controller holds its own copy of what was said to an agent: its
 * task, every message to it, its questions and reports, and what it said
 * when a turn ended. What the agent wrote in between is in its workspace.
 * A running workspace is asked for that and answers from its harness's
 * transcripts or from its terminal, so nothing is copied out as a whole.
 */

import { has, parseQuery, passage, snippet, type Query } from "../shared/search.ts";
import type { InboxItem, ReviewNote, Said, SearchHit, SearchResults, WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import * as untrusted from "./untrusted.ts";

/** How much of a message is kept. */
const MAX_TEXT = 20_000;
/** Hits returned for one workspace, the newest. */
const PER_WORKSPACE = 12;

type Skip = SearchResults["skipped"][number]["why"];
/** Something that was said, before it is cut to what is shown. */
interface Line extends Pick<SearchHit, "by" | "kind" | "find"> { at?: number; text: string; /** The agent's own last words of a turn, which its transcript has whole. */ own?: true }
/** What a workspace answers when asked. */
type Answer = { hits: ReturnType<typeof untrusted.found>; more: number; source: "transcript" | "terminal"; partial: boolean } | { why: Skip };

/** The same without line breaks, and without the marks that show a passage was cut. */
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, " ").replace(/^…\s*|\s*…$/g, "").trim();

/** Something the controller holds, if the words are in it. What agents wrote is theirs to fill with anything, so it is plain text. */
function foundIn(by: Line["by"], kind: Line["kind"], text: string | undefined, at: number | undefined, q: Query): Line | undefined {
  if (!text || !has(text, q)) return;
  const clean = untrusted.plain(text, 100_000);
  return has(clean, q) ? { by, kind, at, text: clean } : undefined;
}

export class ConversationSearch {
  /** How long a workspace gets to answer. */
  askMs = 2000;
  /** How many entries a workspace's log keeps; the oldest go. */
  keepMost = 400;
  /** How many hits come back at most. */
  maxHits = 240;

  constructor(private readonly app: Controller) {}

  /** Keep what was said in a workspace, so that it can be found again. `own`: its own agent said it, and nobody sent it. */
  keep(workspaceId: string, who: Pick<Said, "by"> & Partial<Pick<Said, "own">>, text: string, max = MAX_TEXT): void {
    const clean = text.trim();
    if (!clean) return;
    const log = this.app.store.said.get(workspaceId) ?? { id: workspaceId, said: [] };
    this.app.store.said.put({ id: workspaceId, said: [...log.said, { ...who, own: who.own === true, text: clean.slice(0, max), at: Date.now() }].slice(-this.keepMost) });
  }

  async find(p: { query: string; projectId?: string; workspaceId?: string }): Promise<SearchResults> {
    const began = Date.now();
    const q = parseQuery(typeof p.query === "string" ? p.query : "");
    if (!q.all.length) throw new Error("what should be searched for?");
    const { store, workspaces } = this.app;
    const spaces = store.workspaces.all().filter((w) => (p.workspaceId ? w.id === p.workspaceId : p.projectId ? w.projectId === p.projectId : true));
    if (p.workspaceId && !spaces.length) throw new Error("that workspace doesn't exist (any more)");
    // All of them at once, so that one slow workspace doesn't hold up the others.
    const answers = await Promise.all(spaces.map(async (w) => [w, await this.ask(w, p.query)] as const));

    const held = new Map<string, { items: InboxItem[]; notes: ReviewNote[] }>();
    const hold = (id: string) => held.get(id) ?? held.set(id, { items: [], notes: [] }).get(id)!;
    for (const i of store.inbox.all()) hold(i.workspaceId).items.push(i);
    for (const n of store.notes.all()) hold(n.workspaceId).notes.push(n);
    // A task whose workspace is gone is only here now: its brief and its report.
    const orphaned = new Map<string, Line[]>();
    for (const t of store.tasks.all()) {
      const lead = t.workspaceId && store.workspaces.get(t.workspaceId) ? undefined : this.app.orchestrators.of(t.projectId);
      if (!lead || !spaces.includes(lead)) continue;
      const lines = orphaned.get(lead.id) ?? [];
      const add = (kind: Line["kind"], text: string | undefined, at?: number) => { const found = foundIn("agent", kind, text, at, q); if (found) lines.push(found); };
      add("brief", t.brief, t.at);
      add("report", t.report, t.endedAt);
      add("message", t.note, t.endedAt);
      orphaned.set(lead.id, lines);
    }
    const hits: SearchHit[] = [];
    const skipped: SearchResults["skipped"] = [];
    let more = 0;
    for (const [w, answer] of answers) {
      const { items, notes } = held.get(w.id) ?? { items: [], notes: [] };
      const own = [...this.own(w, q, items, notes), ...(orphaned.get(w.id) ?? [])];
      const theirs: Line[] = [];
      let written = false;
      if ("why" in answer) skipped.push({ workspaceId: w.id, why: answer.why });
      else {
        written = answer.source === "transcript";
        if (answer.partial) skipped.push({ workspaceId: w.id, why: "partial" });
        const terminals = new Set(workspaces.get(w.id).terminals.filter((t) => t.kind === "agent").map((t) => t.id));
        const sent = own.filter((l) => l.kind === "task" || l.kind === "message").map((l) => norm(l.text));
        for (const f of answer.hits) {
          // Every hit has to show a word, whatever the workspace says.
          if (!q.all.some((r) => r.test(f.text))) continue;
          const find = f.find && terminals.has(f.find.terminal) ? f.find : undefined;
          // What a person typed into the terminal is in the transcript as well, and here as what was sent.
          const n = norm(f.text);
          if (f.by === "person" && sent.some((s) => s.includes(n) || n.includes(s))) continue;
          theirs.push({ by: f.by, kind: find ? "terminal" : "message", at: f.at, text: f.text, find });
        }
        more += answer.more;
      }
      // What the agent said when a turn ended is in its transcript, whole. What another agent sent it is kept here, as from an agent.
      const all = [...(written ? own.filter((l) => !l.own) : own), ...theirs].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
      more += Math.max(0, all.length - PER_WORKSPACE);
      for (const l of all.slice(0, PER_WORKSPACE)) hits.push({ workspaceId: w.id, by: l.by, kind: l.kind, ...(l.at ? { at: l.at } : {}), snippet: snippet(l.text, q), passage: passage(l.text, q), ...(l.find ? { find: l.find } : {}) });
    }
    const sorted = hits.toSorted((a, b) => (b.at ?? 0) - (a.at ?? 0));
    if (sorted.length <= this.maxHits) return { hits: sorted, skipped, more, tookMs: Date.now() - began };
    // Too many for one answer: the newest of every workspace first, so that none is lost.
    const newest = new Map<string, SearchHit>();
    for (const h of sorted) if (!newest.has(h.workspaceId)) newest.set(h.workspaceId, h);
    const shown = [...newest.values(), ...sorted.filter((h) => h !== newest.get(h.workspaceId))].slice(0, this.maxHits);
    return { hits: shown, skipped, more: more + sorted.length - shown.length, tookMs: Date.now() - began };
  }

  /** What the controller holds about a workspace. */
  private own(w: WorkspaceConfig, q: Query, items: InboxItem[], notes: ReviewNote[]): Line[] {
    const out: Line[] = [];
    const add = (by: Line["by"], kind: Line["kind"], text: string | undefined, at?: number, own?: true) => { const found = foundIn(by, kind, text, at, q); if (found) out.push({ ...found, ...(own ? { own } : {}) }); };
    // A task from another agent is that agent's words.
    add(w.parentId ? "agent" : "person", "task", w.prompt, w.createdAt);
    const reported = items.map((i) => norm(i.body));
    for (const s of this.app.store.said.get(w.id)?.said ?? []) {
      // What its own agent said when a turn ended; older entries by "agent" are taken to be that.
      const own = s.by === "agent" && s.own !== false;
      // The last words of a turn are often the report it made.
      const n = own ? norm(s.text) : "";
      if (n && reported.some((r) => r.includes(n))) continue;
      add(own ? "agent" : s.by, "message", s.text, s.at, own ? true : undefined);
    }
    for (const i of items) {
      if (i.kind === "ask") add("agent", "question", i.body, i.at);
      else if (i.kind === "report") add("agent", "report", i.body, i.at);
      add(i.answeredBy ?? (i.to === "user" ? "person" : "agent"), "answer", i.answer, i.answeredAt);
    }
    // Notes that were sent are part of the message that went with them.
    for (const n of notes) if (!n.sentAt) add("person", "note", `${n.path}:${n.line}\n${n.code.trim()}\n${n.body}`, n.at);
    return out;
  }

  /** What a workspace has of the agent's own words. */
  private async ask(w: WorkspaceConfig, query: string): Promise<Answer> {
    const { state } = this.app.workspaces.get(w.id);
    if (state !== "running") return { why: state === "unreachable" ? "offline" : "stopped" };
    try {
      const answer = await this.app.workspaces.link(w.id).call<any>("search", { query, limit: PER_WORKSPACE }, this.askMs);
      return {
        hits: untrusted.found(answer?.hits, 50),
        more: Math.min(Math.max(0, Math.floor(Number(answer?.more) || 0)), 100_000),
        source: answer?.source === "transcript" ? "transcript" : "terminal",
        partial: answer?.partial === true,
      };
    } catch (err) {
      if (/unknown request/.test(String(err))) return { why: "old" };
      return { why: /timed out/.test(String(err)) ? "timeout" : "offline" };
    }
  }
}
