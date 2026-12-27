/** What went wrong on the page, below it. */

import { ChevronDown, ChevronRight, Eraser, ListPlus, Send, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Workspace } from "../../../shared/types.ts";
import type { PreviewError } from "../../preview-bridge.ts";
import type { Say } from "../../say.ts";
import { previewLook } from "../../status.ts";
import { ago, useClock } from "../../store.ts";
import { Act, Badge, Button, Count, Hint, IconButton, StatusDot, Switch, Tabs, Toolbar } from "../../ui.tsx";
import { type Filter, filtered, FILTERS, isEarlier, type Load, toSend, worstOf } from "./errors.ts";
import { asInside, countText, earlierText, elsewhereText, type Here, kindOf, merged, placeText, stackOf } from "./message.ts";
import { sendWords } from "./picks.tsx";
import { Place } from "./place.tsx";
import { framesOf, type Places } from "./places.ts";
import "./errors-panel.css";

export function ErrorsPanel({ w, loads, off, elsewhere = [], here, places, say, telling, onTelling, keep, onKeep, sentAt, onSend, onClear, onClose, first = "all" }: {
  w: Workspace;
  /** The newest first. */
  loads: readonly Load[];
  /** The page can't be asked. */
  off: boolean;
  /** Hosts that frames in the page are from, where nothing can be collected. */
  elsewhere?: readonly string[];
  here: Here;
  places: Places;
  say: Say;
  /** New ones go to the agent by themselves. */
  telling: boolean;
  onTelling(on: boolean): void;
  /** Errors stay when the page is loaded again. */
  keep: boolean;
  onKeep(on: boolean): void;
  /** When the agent got it, if it did. */
  sentAt(e: PreviewError): number | undefined;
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
  const all = toSend(shown, filter);
  const left = all.filter((e) => !sentAt(e));
  // Those that were in the list when telling was switched on: they aren't new, so somebody has to say.
  const [asked, setAsked] = useState<PreviewError[]>([]);
  const unsent = merged(asked.filter((e) => !sentAt(e)));
  const tell = useRef<HTMLLabelElement>(null);
  const answered = () => { setAsked([]); tell.current?.querySelector("button")?.focus(); };
  const groups = loads.map((load) => ({ load, some: filtered(load.errors, filter) })).filter((g) => g.some.length || !isEarlier(g.load));
  return (
    <section className="preview-tray" aria-label="Errors of the page">
      <Toolbar>
        <span className="grow">{errors.length ? `${countText(now?.errors ?? [], ", ") || (now ? "No errors" : "Errors can't be seen")}${earlierText(loads.filter(isEarlier).flatMap((l) => l.errors))}` : "Errors"}</span>
        <label className="preview-keep" data-tip="Errors stay in the list when the page is loaded again or goes elsewhere"><Switch on={keep} onChange={onKeep} label="Keep over loads" /><span>Keep over loads</span></label>
        {errors.length > 0 && <Button kind="ghost" icon={Eraser} onClick={() => { setAsked([]); onClear(); }}>Clear</Button>}
        <IconButton icon={X} label="Close" onClick={onClose} />
      </Toolbar>
      {errors.length > 0 && <Tabs<Filter> label="Kinds of errors" value={filter} onChange={setFilter} items={(Object.keys(FILTERS) as Filter[]).map((value) => { const some = filtered(errors, value); return { value, label: FILTERS[value].label, count: some.length, tone: some.every((e) => e.level === "error") ? previewLook(worstOf(some)).tone : undefined }; })} />}
      <div className="preview-scroll">
        {elsewhere.length > 0 && <p className="preview-elsewhere">{elsewhereText(elsewhere)}</p>}
        {!shown.length && <Hint>{errors.length ? "None of this kind." : off ? "This page's errors can't be seen from here." : "None on this page. What it throws, writes to the console as an error or can't load shows up here."}</Hint>}
        {shown.length > 0 && groups.map(({ load, some }, i) => {
          const isOpen = turned[`${isEarlier(load)} ${load.id}`] ?? i === 0;
          const Fold = isOpen ? ChevronDown : ChevronRight;
          return (
            <section key={load.id} className="preview-load">
              <button type="button" className="preview-load-head" aria-expanded={isOpen} onClick={() => setTurned({ ...turned, [`${isEarlier(load)} ${load.id}`]: !isOpen })}>
                <Fold className="chev" /><span className="preview-load-at">{asInside(load.url, here)}</span><span className="preview-load-count">{countText(some, ", ") || "None"}</span><time dateTime={new Date(load.at).toISOString()}>{clock(load.at)}</time>
              </button>
              {isOpen && (some.length ? <ul className="preview-errors">{some.map((e) => { const id = `${load.id} ${e.id}`; return <ErrorRow key={id} {...{ w, e, here, places, say }} open={open === id} toggle={() => setOpen(open === id ? undefined : id)} send={() => onSend([e])} sent={sentAt(e)} />; })}</ul> : <Hint>None since the page was loaded.</Hint>)}
            </section>
          );
        })}
      </div>
      <div className="preview-foot">
        <label className="preview-tell" ref={tell}><Switch on={telling} onChange={(on) => { setAsked(on ? errors.filter((e) => e.level === "error") : []); onTelling(on); }} label="Tell the agent about new errors" /><span>Tell the agent about new errors<small>Once a turn at most, while this preview is in front. The page's words reach it unread.</small></span></label>
        <span className="grow" />
        {unsent.length > 0 ? (
          <div className="preview-ask" role="group" aria-label="Errors that are listed already">
            <span role="status">{unsent.length === 1 ? `1 is listed already. ${say.label} it now?` : `${unsent.length} are listed already. ${say.label} them now?`}</span>
            <Button onClick={answered}>Not now</Button>
            <Act kind="primary" icon={say.now ? Send : ListPlus} data-tip={say.why} run={async () => { await onSend(unsent); tell.current?.querySelector("button")?.focus(); }}>{say.label}</Act>
          </div>
        ) : left.length > 0 ? <Act kind="primary" icon={say.now ? Send : ListPlus} data-tip={say.why} run={() => onSend(left)}>{`${say.label} ${countText(merged(left), " and ", left.length < all.length ? "new " : "")}`}</Act>
          : all.length > 0 && <span className="muted">All of these were sent.</span>}
      </div>
    </section>
  );
}

function ErrorRow({ w, e, here, places, say, open, toggle, send, sent }: { w: Workspace; e: PreviewError; here: Here; places: Places; say: Say; open: boolean; toggle(): void; send(): Promise<unknown>; sent?: number }) {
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
        {sent && <span className="preview-error-sent" data-tip={`Sent to the agent at ${clock(sent)}`}>Sent {ago(sent)}</span>}
        {e.frame && <span className="preview-error-kind"><Badge tip={said(e.frame)}>In a frame</Badge></span>}
        <span className="preview-error-kind"><Badge>{kindOf(e)}</Badge></span>
        <time dateTime={new Date(e.last).toISOString()}>{ago(e.last)}</time>
      </button>
      {open && (
        <div className="preview-error-more">
          <pre>{said(e.message)}</pre>
          {stack ? <pre className="preview-stack">{framesOf(stack).map((f, i) => <div key={i}>{f.parts ? <>{f.parts[0]}<Place w={w} places={places} at={f.url!} line={f.line} text={said(f.parts[1])} />{f.parts[2]}</> : f.text}</div>)}</pre>
            : e.source && <pre className="preview-stack">at <Place w={w} places={places} at={e.source.url} line={e.source.line} text={said(placeText(e.source.url, e.source.line, e.source.column))} /></pre>}
          <div className="preview-error-foot">
            <span className="grow muted">{kindOf(e)}{e.frame && ` in the frame ${said(e.frame)}`}, {e.count > 1 ? `${e.count} times, first at ${clock(e.first)}, last at ${clock(e.last)}` : `at ${clock(e.last)}`}</span>
            <Act icon={say.now ? Send : ListPlus} run={send}>{sendWords(say)}</Act>
          </div>
        </div>
      )}
    </li>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString();
