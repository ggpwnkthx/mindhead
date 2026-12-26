/** Searching what was said: the box with its results, and one hit shown on its own. */

import { Bot, Sparkles, User } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { SKIPPED } from "../shared/search.ts";
import type { SearchHit, SearchResults, Workspace } from "../shared/types.ts";
import { ago, fullTitle, go, message, rpc, useApp, useClock } from "./store.ts";
import { Segmented, Spinner } from "./ui.tsx";
import "./search.css";

const WHO = { person: { label: "You", icon: User }, agent: { label: "Agent", icon: Bot }, mindhead: { label: "Mindhead", icon: Sparkles } } as const;
const KIND: Record<SearchHit["kind"], string> = { task: "task", message: "message", question: "question", answer: "answer", report: "report", brief: "brief", note: "review note", terminal: "terminal" };

function Words({ parts }: { parts: SearchHit["snippet"] }) {
  return <>{parts.map((p, i) => <Fragment key={i}>{p.hit ? <mark>{p.text}</mark> : p.text}</Fragment>)}</>;
}

/** What the server finds for some words, after a pause so that typing isn't interrupted. What was found before stays until there is more. */
function useSearch(query: string, scope: { projectId?: string; workspaceId?: string }): { results?: SearchResults; stale?: SearchResults; failed?: string; searching: boolean } {
  const [found, setFound] = useState<{ asked: string; results: SearchResults }>();
  const [failed, setFailed] = useState<string>();
  const text = query.trim();
  const asked = JSON.stringify([text, scope.projectId, scope.workspaceId]);
  useEffect(() => {
    if (!text) return;
    // An answer for words that have changed since is no answer.
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const results = await rpc("search", { query: text, ...scope });
        if (live) { setFound({ asked, results }); setFailed(undefined); }
      } catch (err) {
        if (live) setFailed(message(err));
      }
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [asked]);
  return { results: found?.asked === asked ? found.results : undefined, stale: found && found.asked !== asked ? found.results : undefined, failed, searching: !!text && found?.asked !== asked };
}

/** Hits by workspace, in the order the workspaces come in. */
function byWorkspace(hits: SearchHit[]): { id: string; hits: SearchHit[] }[] {
  const groups = new Map<string, SearchHit[]>();
  for (const h of hits) groups.set(h.workspaceId, [...(groups.get(h.workspaceId) ?? []), h]);
  return [...groups].map(([id, hits]) => ({ id, hits }));
}

export function ConversationSearch({ here, initial = "", workspaceId, onClose }: { here?: Workspace; initial?: string; /** Set for the one conversation of a workspace. */ workspaceId?: string; onClose(): void }) {
  const app = useApp();
  useClock();
  const [query, setQuery] = useState(initial);
  const [where, setWhere] = useState<"everywhere" | "project" | "agent">("everywhere");
  const scope = workspaceId ? { workspaceId } : where === "agent" && here ? { workspaceId: here.id } : where === "project" && here ? { projectId: here.projectId } : {};
  const { results, stale, failed, searching } = useSearch(query, scope);
  const shown = results ?? stale;
  const groups = useMemo(() => byWorkspace(shown?.hits ?? []), [shown]);
  const flat = groups.flatMap((g) => g.hits);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const title = (id: string) => { const w = app.workspaces.find((x) => x.id === id); return w ? fullTitle(w) : "An agent that is gone"; };
  const pick = (hit: SearchHit | undefined) => { if (!hit) return; onClose(); setTimeout(() => openHit(hit)); };
  // Those without a hit of their own are told about together, at the end.
  const left = shown?.skipped.filter((s) => !groups.some((g) => g.id === s.workspaceId)) ?? [];

  return (
    <>
      <input
        ref={input} autoFocus value={query} placeholder="Search conversations" aria-label="Search conversations" role="combobox" aria-expanded="true" aria-controls="talk-list"
        onChange={(e) => { setQuery(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (!flat.length) return;
          if (e.key === "ArrowDown") setAt((at + 1) % flat.length);
          else if (e.key === "ArrowUp") setAt((at - 1 + flat.length) % flat.length);
          else if (e.key === "Enter") pick(flat[at]);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      {here && !workspaceId && (
        <div className="talk-scope">
          <span>Search</span>
          <Segmented value={where} onChange={(w) => { setWhere(w); setAt(0); input.current?.focus(); }} label="Where to search" options={[{ value: "everywhere", label: "Everywhere" }, { value: "project", label: "This project" }, { value: "agent", label: "This agent" }]} />
        </div>
      )}
      <div className={`menu-items talk ${stale && searching ? "stale" : ""}`} id="talk-list" role="listbox">
        {groups.map((g) => {
          const skip = shown?.skipped.find((s) => s.workspaceId === g.id);
          return [
            <h4 key={`g${g.id}`}><span>{title(g.id)}</span>{g.hits[0]!.at && <time>{ago(g.hits[0]!.at)}</time>}</h4>,
            ...g.hits.map((h) => {
              const i = flat.indexOf(h);
              const Icon = WHO[h.by].icon;
              return (
                <button key={i} ref={(el) => { if (i === at) el?.scrollIntoView({ block: "nearest" }); }} type="button" role="option" aria-selected={i === at} className={i === at ? "active" : ""} onPointerMove={() => at !== i && setAt(i)} onClick={() => pick(h)}>
                  <Icon />
                  <span><b>{WHO[h.by].label} · {KIND[h.kind]}</b><small>{h.at ? ago(h.at) : "time unknown"}</small><p><Words parts={h.snippet} /></p></span>
                </button>
              );
            }),
            skip && <p key={`s${g.id}`} className="talk-note">{SKIPPED[skip.why]}</p>,
          ];
        })}
        {!query.trim() && <p>Type words to find them in what was said: tasks, messages, questions, answers, reports, and what the agents themselves wrote. Put "several words" in quotes to find them together.</p>}
        {searching && !shown && <p><Spinner>Searching</Spinner></p>}
        {failed && <p className="bad">{failed}</p>}
        {query.trim() && shown && !shown.hits.length && !failed && <p>Nothing found.</p>}
        {left.length > 0 && (
          <div className="talk-note"><b>Not searched in full</b>
            {[...new Set(left.map((s) => s.why))].map((why) => { const line = SKIPPED[why]; return <p key={why}>{left.filter((s) => s.why === why).map((s) => title(s.workspaceId)).join(", ")}: {line.charAt(0).toLowerCase()}{line.slice(1)}</p>; })}
          </div>
        )}
        {!!shown?.more && <p className="talk-note">{shown.more} more matches weren't shown. Add words to narrow it down.</p>}
        {shown && !!shown.hits.length && <p className="talk-note">Searched in {shown.tookMs < 100 ? "under 0.1" : (shown.tookMs / 1000).toFixed(1)} s.</p>}
      </div>
    </>
  );
}

/** One hit, as it was said. */
export function PassageTab({ hit }: { hit: SearchHit }) {
  useClock();
  const Icon = WHO[hit.by].icon;
  return (
    <div className="passage">
      <header><Icon /><b>{WHO[hit.by].label}</b><span>{KIND[hit.kind]}</span>{hit.at && <time title={new Date(hit.at).toLocaleString()}>{ago(hit.at)}</time>}</header>
      {hit.find && <p className="muted pad">This was on the agent's terminal, which doesn't show it now.</p>}
      <div className="passage-text"><Words parts={hit.passage} /></div>
    </div>
  );
}

// ── What a workspace does with a hit that was picked ─────────────────────

/** A hit for a workspace that isn't open yet; it is shown as soon as it is. */
let pending: SearchHit | undefined;
const waiting = new Map<string, (hit: SearchHit) => void>();

/** Open the workspace of a hit, and show the hit in it. */
export function openHit(hit: SearchHit): void {
  go(`/w/${hit.workspaceId}`);
  const act = waiting.get(hit.workspaceId);
  if (act) act(hit);
  else pending = hit;
}

/** In the view of a workspace: act on the hit that was picked for it, now or when it opens. */
export function useWanted(workspaceId: string, act: (hit: SearchHit) => void): void {
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    const fn = (hit: SearchHit) => latest.current(hit);
    waiting.set(workspaceId, fn);
    const hit = pending;
    pending = undefined;
    if (hit?.workspaceId === workspaceId) fn(hit);
    return () => { if (waiting.get(workspaceId) === fn) waiting.delete(workspaceId); };
  }, [workspaceId]);
}

