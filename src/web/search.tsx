/** Searching what was said: the box with its results, and one hit shown on its own. */

import { Bot, ChevronDown, ChevronUp, Sparkles, User } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SKIPPED } from "../shared/search.ts";
import type { SearchHit, SearchResults, Workspace } from "../shared/types.ts";
import { canOnlyRead } from "./attention.ts";
import { shownPath, useVisit } from "./nav.ts";
import { order } from "./orders.ts";
import { parseRoute } from "./route.ts";
import { ago, fullTitle, message, rpc, useApp, useClock } from "./store.ts";
import { plural } from "./format.ts";
import { Button, Hint, IconButton, OptionGroup, Said, Segmented, Spinner, useCombobox } from "./ui.tsx";
import "./search.css";

const WHO = { person: { label: "You", icon: User }, agent: { label: "Agent", icon: Bot }, mindhead: { label: "Mindhead", icon: Sparkles } } as const;
const KIND: Record<SearchHit["kind"], string> = { task: "task", message: "message", question: "question", answer: "answer", report: "report", brief: "brief", note: "review note", terminal: "terminal" };

function Words({ parts }: { parts: SearchHit["snippet"] }) {
  return <>{parts.map((p, i) => <Fragment key={i}>{p.hit ? <mark>{p.text}</mark> : p.text}</Fragment>)}</>;
}

/** Where in the window a hit is: its line on the terminal, or its message in the chat. Nothing if neither can show it, and whyNot() says why. */
export function placeOf(w: Workspace | undefined, hit: SearchHit, words: string): string | undefined {
  if (!w) return undefined;
  const t = w.state === "running" ? w.terminals.find((x) => x.id === hit.find?.terminal) : undefined;
  if (t) return shownPath(w.id, t === w.terminals.findLast((x) => x.kind === "agent") ? { tab: "agent" } : { tab: "terminal", terminal: t.id });
  if (hit.find || !hit.at || hit.kind === "note" || hit.kind === "brief" || (w.state !== "running" && !canOnlyRead(w))) return undefined;
  return shownPath(w.id, { tab: "chat", said: { at: hit.at, words } });
}

export function whyNot(w: Workspace, hit: SearchHit): string {
  if (hit.find) return "This was on the agent's terminal, which doesn't show it now.";
  if (hit.kind === "note") return "This review note wasn't sent, so the chat doesn't have it. It is under Changes.";
  if (hit.kind === "brief") return "This is the brief of a task whose agent is gone, and its chat with it.";
  if (w.state !== "running" && !canOnlyRead(w)) return "The agent doesn't run, and has no chat to go to.";
  return "Nobody knows when this was said, so the chat can't go to it.";
}

// ── Back to the search ───────────────────────────────────────────────────

type Where = "everywhere" | "project" | "agent";
/** A search that somebody left for one of its hits. */
export interface Left { words: string; where: Where; /** Which hit was chosen. */ hit: string; /** That of one conversation. */ workspaceId?: string }

/** Kept with the place in the browser's history that is left, so that Back returns to the search as well. */
const leave = (search: Left) => history.replaceState({ ...history.state, search }, "");

/** Opens the search again when somebody comes back to where they left it: that of one conversation, or without an id the one of all. */
export function useLeft(workspaceId: string | undefined, open: (left: Left) => void): void {
  const visit = useVisit();
  useEffect(() => {
    const { search, ...rest } = (history.state ?? {}) as { search?: Left };
    if (!search || search.workspaceId !== workspaceId) return;
    // Only once: after it is closed, this is a place like any other.
    history.replaceState(rest, "");
    open(search);
  }, [visit]);
}

/** What the server finds for some words, after a pause so that typing isn't interrupted. What was found before stays until there is more, or until there are no words. */
function useSearch(query: string, scope: { projectId?: string; workspaceId?: string }): { results?: SearchResults; stale?: SearchResults; /** What either was found by. */ words: string; failed?: string; searching: boolean } {
  const [found, setFound] = useState<{ asked: string; text: string; results: SearchResults }>();
  const [failed, setFailed] = useState<string>();
  const text = query.trim();
  const asked = JSON.stringify([text, scope.projectId, scope.workspaceId]);
  useEffect(() => {
    if (!text) { setFound(undefined); setFailed(undefined); return; }
    // An answer for words that have changed since is no answer.
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const results = await rpc("search", { query: text, ...scope });
        if (live) { setFound({ asked, text, results }); setFailed(undefined); }
      } catch (err) {
        if (live) setFailed(message(err));
      }
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [asked]);
  // Without words there is nothing, also in the render before the effect has forgotten what was there.
  const last = text ? found : undefined;
  return { results: last?.asked === asked ? last.results : undefined, stale: last && last.asked !== asked ? last.results : undefined, words: last?.text ?? "", failed: text ? failed : undefined, searching: !!text && found?.asked !== asked };
}

/** If the excerpt moves, let the person choose again. */
function hitKey(h: SearchHit): string {
  return JSON.stringify([h.workspaceId, h.by, h.kind, h.at, h.find?.terminal, h.find?.line, h.passage.map((p) => p.text).join("")]);
}

/** Hits by workspace, in the order the workspaces come in. */
function byWorkspace(hits: SearchHit[]): { id: string; hits: SearchHit[] }[] {
  const groups = new Map<string, SearchHit[]>();
  for (const h of hits) groups.set(h.workspaceId, [...(groups.get(h.workspaceId) ?? []), h]);
  return [...groups].map(([id, hits]) => ({ id, hits }));
}

/**
 * The box with its hits. For one conversation, with `workspaceId`, it works as a
 * browser's own search does: it stays while Enter goes from hit to hit, and only
 * the list folds, so that the chat can be seen. `children` is what stands below
 * the box then, for a hit that the chat can't show.
 */
export function ConversationSearch({ here, initial = "", left: was, workspaceId, onClose, children }: { here?: Workspace; initial?: string; /** What to go on with. */ left?: Left; /** Set for the one conversation of a workspace. */ workspaceId?: string; onClose(): void; children?: ReactNode }) {
  const app = useApp();
  useClock();
  const [query, setQuery] = useState(was?.words ?? initial);
  const [where, setWhere] = useState<Where>(was?.where ?? "everywhere");
  const scope = workspaceId ? { workspaceId } : where === "agent" && here ? { workspaceId: here.id } : where === "project" && here ? { projectId: here.projectId } : {};
  const { results, stale, words, failed, searching } = useSearch(query, scope);
  const shown = results ?? stale;
  const groups = useMemo(() => byWorkspace(shown?.hits ?? []), [shown]);
  const flat = groups.flatMap((g) => g.hits);
  /** Whether somebody went to a hit of what was found before, while the next answer is on its way. Without that, Enter takes none of those. */
  const [reached, setReached] = useState(false);
  const box = useCombobox("talk-list", flat, { first: was?.hit, none: searching && !reached, keyOf: hitKey });
  const input = useRef<HTMLInputElement>(null);
  const title = (id: string) => { const w = app.workspaces.find((x) => x.id === id); return w ? fullTitle(w) : "An agent that is gone"; };
  /** Goes to a hit. The first time that is a step in the browser's history, and after that the next hit takes its place. */
  const lead = (i: number, again = false): boolean => {
    const hit = flat[i]!;
    const path = placeOf(app.workspaces.find((w) => w.id === hit.workspaceId), hit, words);
    const at = parseRoute(location.hash);
    const goes = path ? `#${path}` !== location.hash : !(at.page === "workspace" && at.id === hit.workspaceId);
    if (goes && !again) leave({ words, where, hit: hitKey(hit), workspaceId });
    order(hit.workspaceId, { do: "show", hit, words }, path ? { path, replaces: again && goes } : undefined);
    return goes;
  };
  const pick = (i: number) => { if (!flat[i]) return; onClose(); setTimeout(() => lead(i)); };

  const [folded, setFolded] = useState(false);
  const moved = useRef(false);
  /** Which way Enter was pressed while the answer was still on its way. */
  const eager = useRef(0);
  const stepTo = (i: number) => {
    box.setAt(i);
    setFolded(true);
    if (lead(i, moved.current)) moved.current = true;
    input.current?.focus();
  };
  /** With the list open the hit that is chosen there comes first. */
  const step = (by: 1 | -1) => {
    if (searching) eager.current = by;
    else if (flat.length) stepTo((box.chosen + (folded || by < 0 ? by : 0) + flat.length) % flat.length);
  };
  useEffect(() => { const by = eager.current; eager.current = 0; if (results && (by === 1 || by === -1)) step(by); }, [results]);
  const nth = workspaceId && results && flat.length ? `${box.chosen + 1} of ${results.more ? "the newest " : ""}${flat.length}` : "";
  // With the list folded nothing else tells a screen reader which hit it is, and the chat is behind the box.
  const at = flat[box.chosen];
  const told = nth && at ? `${nth}. ${WHO[at.by].label}, ${KIND[at.kind]}: ${at.snippet.map((p) => p.text).join("")}` : nth;
  // Those without a hit of their own are told about together, at the end.
  const left = shown?.skipped.filter((s) => !groups.some((g) => g.id === s.workspaceId)) ?? [];
  // How much there is, once it is known. While the next answer is on its way, what was said last stays.
  const count = !query.trim() ? "" : failed ?? (results && (results.hits.length ? `${plural(results.hits.length, "hit")} in ${plural(groups.length, "agent")}${results.more ? `, ${results.more} more not shown` : ""}` : "Nothing found"));
  const said = useRef("");
  if (count !== undefined) said.current = count;

  const field = (
    <input
      ref={input} autoFocus value={query} placeholder="Search conversations" aria-label="Search conversations" {...box.field}
      {...(folded ? { "aria-expanded": false, "aria-activedescendant": undefined } : {})}
      onChange={(e) => { setQuery(e.target.value); if (!e.target.value.trim()) box.setAt(); setReached(false); setFolded(false); eager.current = 0; }}
      onKeyDown={(e) => {
        if (workspaceId && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); return step(e.shiftKey ? -1 : 1); }
        if (box.onKeyDown(e, pick)) { e.stopPropagation(); setFolded(false); if (e.key !== "Enter") setReached(true); }
      }}
    />
  );
  return (
    <>
      {workspaceId ? (
        <div className="talk-find">
          {field}
          {nth && <span className="talk-nth">{nth}</span>}
          {nth && <><IconButton icon={ChevronUp} label="Previous hit" keys="Shift+Enter" onClick={() => step(-1)} /><IconButton icon={ChevronDown} label="Next hit" keys="Enter" onClick={() => step(1)} /></>}
        </div>
      ) : field}
      {here && !workspaceId && (
        <div className="talk-scope">
          <span>Search</span>
          <Segmented value={where} onChange={(w) => { setWhere(w); box.setAt(); setReached(false); input.current?.focus(); }} label="Where to search" options={[{ value: "everywhere", label: "Everywhere" }, { value: "project", label: "This project" }, { value: "agent", label: "This agent" }]} />
        </div>
      )}
      <Said>{folded ? told : said.current}</Said>
      {folded && children}
      <div hidden={folded} className={`menu-items talk ${stale && searching ? "stale" : ""}`}>
        <div {...box.list} aria-label="Hits">
          {groups.map((g) => {
            const skip = shown?.skipped.find((s) => s.workspaceId === g.id);
            return (
              <OptionGroup key={g.id} name={title(g.id)} side={g.hits[0]!.at && <time>{ago(g.hits[0]!.at)}</time>} note={skip && <p className="talk-note">{SKIPPED[skip.why]}</p>}>
                {g.hits.map((h) => {
                  const i = flat.indexOf(h);
                  const Icon = WHO[h.by].icon;
                  return (
                    <button key={i} {...box.option(i)} onPointerMove={() => { box.option(i).onPointerMove(); setReached(true); }} onClick={() => (workspaceId ? stepTo(i) : pick(i))}>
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

/** One hit as it was said, when there is no place to go to: why that is, and the terminal, which may have more. */
export function PassageTab({ hit, why, onTerminal }: { hit: SearchHit; why: string; onTerminal?(): void }) {
  useClock();
  const Icon = WHO[hit.by].icon;
  return (
    <div className="passage">
      <header><Icon /><b>{WHO[hit.by].label}</b><span>{KIND[hit.kind]}</span>{hit.at && <time title={new Date(hit.at).toLocaleString()}>{ago(hit.at)}</time>}</header>
      <Hint>{why}</Hint>
      <div className="passage-text"><Words parts={hit.passage} /></div>
      {onTerminal && <p className="passage-acts"><Button onClick={onTerminal}>Open terminal</Button></p>}
    </div>
  );
}
