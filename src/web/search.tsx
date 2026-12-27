/** Searching what was said: the box with its results, and one hit shown on its own. */

import { Bot, Sparkles, User } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { SKIPPED } from "../shared/search.ts";
import type { SearchHit, SearchResults, Workspace } from "../shared/types.ts";
import { order } from "./orders.ts";
import { ago, fullTitle, message, rpc, useApp, useClock } from "./store.ts";
import { plural } from "./format.ts";
import { Hint, OptionGroup, Said, Segmented, Spinner, useCombobox } from "./ui.tsx";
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
  const box = useCombobox("talk-list", flat);
  const input = useRef<HTMLInputElement>(null);
  const title = (id: string) => { const w = app.workspaces.find((x) => x.id === id); return w ? fullTitle(w) : "An agent that is gone"; };
  const pick = (hit: SearchHit | undefined) => { if (!hit) return; onClose(); setTimeout(() => order(hit.workspaceId, { do: "show", hit })); };
  // Those without a hit of their own are told about together, at the end.
  const left = shown?.skipped.filter((s) => !groups.some((g) => g.id === s.workspaceId)) ?? [];
  // How much there is, once it is known. While the next answer is on its way, what was said last stays.
  const count = !query.trim() ? "" : failed ?? (results && (results.hits.length ? `${plural(results.hits.length, "hit")} in ${plural(groups.length, "agent")}${results.more ? `, ${results.more} more not shown` : ""}` : "Nothing found"));
  const said = useRef("");
  if (count !== undefined) said.current = count;

  return (
    <>
      <input
        ref={input} autoFocus value={query} placeholder="Search conversations" aria-label="Search conversations" {...box.field}
        onChange={(e) => { setQuery(e.target.value); box.setAt(0); }}
        onKeyDown={(e) => { if (box.onKeyDown(e, (i) => pick(flat[i]))) e.stopPropagation(); }}
      />
      {here && !workspaceId && (
        <div className="talk-scope">
          <span>Search</span>
          <Segmented value={where} onChange={(w) => { setWhere(w); box.setAt(0); input.current?.focus(); }} label="Where to search" options={[{ value: "everywhere", label: "Everywhere" }, { value: "project", label: "This project" }, { value: "agent", label: "This agent" }]} />
        </div>
      )}
      <Said>{said.current}</Said>
      <div className={`menu-items talk ${stale && searching ? "stale" : ""}`}>
        <div {...box.list} aria-label="Hits">
          {groups.map((g) => {
            const skip = shown?.skipped.find((s) => s.workspaceId === g.id);
            return (
              <OptionGroup key={g.id} name={title(g.id)} side={g.hits[0]!.at && <time>{ago(g.hits[0]!.at)}</time>} note={skip && <p className="talk-note">{SKIPPED[skip.why]}</p>}>
                {g.hits.map((h) => {
                  const i = flat.indexOf(h);
                  const Icon = WHO[h.by].icon;
                  return (
                    <button key={i} {...box.option(i)} onClick={() => pick(h)}>
                      <Icon />
                      <span><span className="talk-who"><b>{WHO[h.by].label} · {KIND[h.kind]}</b><small>{h.at ? ago(h.at) : "time unknown"}</small></span><p><Words parts={h.snippet} /></p></span>
                    </button>
                  );
                })}
              </OptionGroup>
            );
          })}
        </div>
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
      {hit.find && <Hint>This was on the agent's terminal, which doesn't show it now.</Hint>}
      <div className="passage-text"><Words parts={hit.passage} /></div>
    </div>
  );
}
