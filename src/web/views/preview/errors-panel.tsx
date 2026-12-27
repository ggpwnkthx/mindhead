/** What went wrong on the page, below it. */

import { ChevronDown, ChevronRight, Eraser, ListPlus, Send, X } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PreviewError } from "../../preview-bridge.ts";
import type { Say } from "../../say.ts";
import { previewLook } from "../../status.ts";
import { ago, plural, useClock } from "../../store.ts";
import { Act, Badge, Button, Count, Hint, IconButton, StatusDot, Switch, Tabs, Toolbar } from "../../ui.tsx";
import { type Filter, filtered, FILTERS, isEarlier, type Load, worstOf } from "./errors.ts";
import { asInside, countText, earlierText, type Here, kindOf, placeText, stackOf } from "./message.ts";
import { sendWords } from "./picks.tsx";
import { Place } from "./place.tsx";
import { framesOf, type Places } from "./places.ts";
import "./errors-panel.css";

export function ErrorsPanel({ w, loads, off, here, places, say, telling, onTelling, keep, onKeep, onSend, onClear, onClose, first = "all" }: {
  w: Workspace;
  /** The newest first. */
  loads: readonly Load[];
  /** The page can't be asked. */
  off: boolean;
  here: Here;
  places: Places;
  say: Say;
  /** New ones go to the agent by themselves. */
  telling: boolean;
  onTelling(on: boolean): void;
  /** Errors stay when the page is loaded again. */
  keep: boolean;
  onKeep(on: boolean): void;
  onSend(errors: PreviewError[]): Promise<unknown>;
  onClear(): void;
  onClose(): void;
  first?: Filter;
}) {
  useClock();
  const [filter, setFilter] = useState<Filter>(first);
  const [open, setOpen] = useState<string>();
  /** What a person opened or folded. By itself the newest load is open and the others aren't. */
  const [turned, setTurned] = useState<Readonly<Record<string, boolean>>>({});
  const errors = loads.flatMap((l) => l.errors);
  const now = loads.find((l) => !isEarlier(l));
  const shown = filtered(errors, filter);
  const groups = loads.map((load) => ({ load, some: filtered(load.errors, filter) })).filter((g) => g.some.length || !isEarlier(g.load));
  return (
    <section className="preview-tray" aria-label="Errors of the page">
      <Toolbar>
        <span className="grow">{errors.length ? `${countText(now?.errors ?? [], ", ") || (now ? "No errors" : "Errors can't be seen")}${earlierText(loads.filter(isEarlier).flatMap((l) => l.errors))}` : "Errors"}</span>
        <label className="preview-keep" data-tip="Errors stay in the list when the page is loaded again or goes elsewhere"><Switch on={keep} onChange={onKeep} label="Keep over loads" /><span>Keep over loads</span></label>
        {errors.length > 0 && <Button kind="ghost" icon={Eraser} onClick={onClear}>Clear</Button>}
        <IconButton icon={X} label="Close" onClick={onClose} />
      </Toolbar>
      {errors.length > 0 && <Tabs<Filter> label="Kinds of errors" value={filter} onChange={setFilter} items={(Object.keys(FILTERS) as Filter[]).map((value) => { const some = filtered(errors, value); return { value, label: FILTERS[value].label, count: some.length, tone: previewLook(worstOf(some)).tone }; })} />}
      <div className="preview-scroll">
        {!shown.length && <Hint>{errors.length ? "None of this kind." : off ? "This page's errors can't be seen from here." : "None on this page. What it throws, writes to the console as an error or can't load shows up here."}</Hint>}
        {shown.length > 0 && groups.map(({ load, some }, i) => {
          const isOpen = turned[`${isEarlier(load)} ${load.id}`] ?? i === 0;
          const Fold = isOpen ? ChevronDown : ChevronRight;
          return (
            <section key={load.id} className="preview-load">
              <button type="button" className="preview-load-head" aria-expanded={isOpen} onClick={() => setTurned({ ...turned, [`${isEarlier(load)} ${load.id}`]: !isOpen })}>
                <Fold className="chev" /><span className="preview-load-at">{asInside(load.url, here)}</span><span className="preview-load-count">{countText(some, ", ") || "None"}</span><time dateTime={new Date(load.at).toISOString()}>{clock(load.at)}</time>
              </button>
              {isOpen && (some.length ? <ul className="preview-errors">{some.map((e) => { const id = `${load.id} ${e.id}`; return <ErrorRow key={id} {...{ w, e, here, places, say }} open={open === id} toggle={() => setOpen(open === id ? undefined : id)} send={() => onSend([e])} />; })}</ul> : <Hint>None since the page was loaded.</Hint>)}
            </section>
          );
        })}
      </div>
      <div className="preview-foot">
        <label className="preview-tell"><Switch on={telling} onChange={onTelling} label="Tell the agent about new errors" /><span>Tell the agent about new errors<small>Once a turn at most, while this preview is in front. The page's words reach it unread.</small></span></label>
        <span className="grow" />
        {shown.length > 0 && <Act kind="primary" icon={say.now ? Send : ListPlus} data-tip={say.why} run={() => onSend(shown)}>{shown.length === 1 ? sendWords(say) : `${say.label} ${plural(shown.length, "entry", "entries")}`}</Act>}
      </div>
    </section>
  );
}

function ErrorRow({ w, e, here, places, say, open, toggle, send }: { w: Workspace; e: PreviewError; here: Here; places: Places; say: Say; open: boolean; toggle(): void; send(): Promise<unknown> }) {
  const Fold = open ? ChevronDown : ChevronRight;
  const stack = stackOf(e);
  // As the agent knows it: the address in the frame is only for this window.
  const said = (text: string) => asInside(text, here);
  return (
    <li className="preview-error">
      <button type="button" className="preview-error-head" aria-expanded={open} onClick={toggle}>
        <Fold className="chev" /><StatusDot look={previewLook(e.level)} />
        <span className="preview-error-text">{said(e.message.split("\n")[0]!) || kindOf(e)}</span>
        {e.count > 1 && <Count n={e.count} label={`${e.count} times`} />}
        <span className="preview-error-kind"><Badge>{kindOf(e)}</Badge></span>
        <time dateTime={new Date(e.last).toISOString()}>{ago(e.last)}</time>
      </button>
      {open && (
        <div className="preview-error-more">
          <pre>{said(e.message)}</pre>
          {stack ? <pre className="preview-stack">{framesOf(stack).map((f, i) => <div key={i}>{f.parts ? <>{f.parts[0]}<Place w={w} places={places} at={f.url!} line={f.line} text={said(f.parts[1])} />{f.parts[2]}</> : f.text}</div>)}</pre>
            : e.source && <pre className="preview-stack">at <Place w={w} places={places} at={e.source.url} line={e.source.line} text={said(placeText(e.source.url, e.source.line, e.source.column))} /></pre>}
          <div className="preview-error-foot">
            <span className="grow muted">{kindOf(e)}, {e.count > 1 ? `${e.count} times, first at ${clock(e.first)}, last at ${clock(e.last)}` : `at ${clock(e.last)}`}</span>
            <Act icon={say.now ? Send : ListPlus} run={send}>{sendWords(say)}</Act>
          </div>
        </div>
      )}
    </li>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString();
