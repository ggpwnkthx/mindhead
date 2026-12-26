/** A queue of things that need an answer, followed by what has finished. */

import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { plain } from "../../core/untrusted.ts";
import { needText, nextInQueue } from "../attention.ts";
import { after, type Entry, inboxOf } from "../inbox.ts";
import { ChangeLink, EntryView, OpenAgent } from "../needs.tsx";
import { parseRoute, pathOf } from "../route.ts";
import { hostLook, loginLook, type Look, workspaceLook } from "../status.ts";
import { ago, current, firstLine, fullTitle, go, plural, useApp, useClock, useNarrow, useSeen } from "../store.ts";
import { Empty, Header, Hint, Level, StatusDot } from "../ui.tsx";
import "./inbox.css";

const to = (item?: string) => pathOf({ page: "inbox", item });

function about(e: Entry): { look: Look; title: string; line: string; at?: number } {
  switch (e.kind) {
    case "need": return { look: workspaceLook(e.need.kind === "failed" || e.need.kind === "setup" ? "failed" : "waiting"), title: fullTitle(e.w), line: needText(e.need, e.w), at: e.at };
    case "login": return { look: loginLook(e.login), title: e.login.name, line: loginLook(e.login).label };
    case "host": return { look: hostLook(e.host), title: e.host.name, line: `${hostLook(e.host).label}, ${plural(e.agents, "agent")} on it` };
    case "report": return { look: workspaceLook("done"), title: fullTitle(e.w), line: e.item.body, at: e.at };
    case "done": return { look: workspaceLook("done"), title: fullTitle(e.w), line: e.w.agent.message ?? "", at: e.at };
  }
}

/** What comes after the one that is shown, which may be dealt with by now. `before` is the queue it was in; one that has finished was in none. */
export const onwardFrom = (needs: Entry[], shown: string | undefined, before?: Entry[]): Entry | undefined =>
  shown && before && !needs.some((e) => e.key === shown) ? nextInQueue(before, needs, shown) : after(needs, shown);

let onward: (() => void) | undefined;
/** For the shortcut: on from the entry that is shown, which the address doesn't always say. False if the Inbox isn't open. */
export function nextEntry(): boolean {
  onward?.();
  return !!onward;
}

export function InboxPage({ item }: { item?: string }) {
  const app = useApp();
  const seen = useSeen();
  const narrow = useNarrow();
  useClock();
  const { needs, finished } = inboxOf(app, seen);
  const all = [...needs, ...finished];
  const [first, setFirst] = useState(() => all[0]?.key);
  if (!item && !first && all[0]) setFirst(all[0].key);
  const selected = item ?? (!narrow ? first : undefined);
  const found = all.find((e) => e.key === selected);
  const last = useRef<{ entry: Entry; group: Entry[] }>(undefined);
  const previous = last.current?.entry.key === selected ? last.current : undefined;
  const open = found ?? previous?.entry;
  const group = open?.kind === "done" || open?.kind === "report" ? finished : needs;
  const position = group.findIndex((e) => e.key === selected);
  const next = previous && !found && selected ? nextInQueue(previous.group, group, selected) : after(group, selected);
  const nextKey = next?.key === selected ? undefined : next?.key;

  const listRef = useRef<HTMLElement>(null);
  const detail = useRef<HTMLElement>(null);
  const focusEntry = useRef(false);
  const active = useRef<string>(undefined);
  useLayoutEffect(() => {
    active.current = selected;
    if (found) last.current = { entry: found, group };
    return () => { active.current = undefined; };
  });
  const focusDetail = () => detail.current?.querySelector<HTMLElement>("[data-next]:not(:disabled)")?.focus();
  useLayoutEffect(() => {
    if (!focusEntry.current) return;
    focusEntry.current = false;
    if (narrow) return;
    if (detail.current?.querySelector("[data-next]:not(:disabled)")) focusDetail();
    else listRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [selected, item, narrow]);

  const advance = (key: string | undefined) => {
    focusEntry.current = true;
    if (!key) {
      setFirst(undefined);
      last.current = undefined;
    }
    go(to(key));
  };

  const goOn = () => {
    const next = onwardFrom(needs, selected, group === needs ? previous?.group : undefined);
    if (!next) return;
    // The only one there is.
    if (next.key === selected && item) return narrow ? undefined : focusDetail();
    advance(next.key);
  };
  const latest = useRef(goOn);
  latest.current = goOn;
  useEffect(() => {
    const mine = () => latest.current();
    onward = mine;
    return () => { if (onward === mine) onward = undefined; };
  }, []);

  const done = () => {
    const route = parseRoute(location.hash);
    if (!selected || selected !== active.current || route.page !== "inbox" || route.item !== item) return;
    const latest = inboxOf(current(), seen);
    const remaining = group === needs ? latest.needs : latest.finished.filter((e) => !("w" in e && open && "w" in open && e.w.id === open.w.id));
    advance(nextInQueue(previous?.group ?? group, remaining, selected)?.key);
  };

  const move = (e: KeyboardEvent<HTMLElement>) => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) || e.altKey || e.metaKey || e.ctrlKey) return;
    const rows = [...e.currentTarget.querySelectorAll("a")];
    const i = rows.indexOf(e.target as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    rows[e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : (i + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length]?.focus();
  };

  const tabStop = found?.key ?? all[0]?.key;
  const list = (heading: string, entries: Entry[], none: string) => (
    <section>
      <h2>{heading} <span>{entries.length}</span></h2>
      {!entries.length && <Hint>{none}</Hint>}
      <ul>{entries.map((e) => {
        const { look, title, line, at } = about(e);
        return (
          <li key={e.key}>
            <a href={`#${to(e.key)}`} aria-current={e.key === selected ? "true" : undefined} tabIndex={e.key === tabStop ? 0 : -1}
              onClick={(event) => {
                if (narrow || event.detail || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                if (e.key === selected && item) focusDetail();
                else focusEntry.current = true;
              }}>
              <StatusDot look={look} /><b>{plain(title, 200)}</b>{at != null && <time>{ago(at)}</time>}
              <small>{firstLine(plain(line, 500))}</small>
            </a>
          </li>
        );
      })}</ul>
    </section>
  );
  const w = open && "w" in open ? open.w : undefined;
  const project = w && app.projects.find((p) => p.id === w.projectId);
  const meta = open && about(open);
  const back = narrow && item ? { href: `#${to()}`, label: "Inbox" } : undefined;
  return (
    <Level header={<Header back={back} title={narrow && item && meta ? plain(meta.title, 200) : "Inbox"}>
      {narrow && <span className="inbox-position">{item ? (position >= 0 && `${position + 1} of ${group.length}`) : needs.length}</span>}
    </Header>}>
      <div className="inbox">
        {(!narrow || !item) && <nav className="inbox-list" ref={listRef} onKeyDown={move} aria-label="Inbox entries" data-part="tabs">
          {list("Needs you", needs, "Nothing needs you.")}{list("Finished", finished, "Nothing new.")}
        </nav>}
        {(!narrow || item) && <section className="inbox-entry" ref={detail} aria-label="Inbox entry" data-part="content">
          {open && meta ? <div className="inbox-detail" key={open.key}>
            <header>
              {!narrow && <h2>{plain(meta.title, 200)}</h2>}
              {project && <span>{plain(project.name, 200)}</span>}
              {meta.at != null && <time>{ago(meta.at)}</time>}
            </header>
            <EntryView entry={open} whose onDone={done} settled={!found} />
            {w && <>
              {open.kind === "need" && open.need.kind === "question" && w.prompt && <section className="inbox-task"><h3>Its task</h3><p>{plain(w.prompt, 4000)}</p></section>}
              <footer>{open.kind === "need" && open.need.kind !== "publish" && <ChangeLink w={w} />}<OpenAgent w={w} /></footer>
            </>}
            {nextKey && <a className="btn ghost inbox-next" href={`#${to(nextKey)}`} onClick={() => { focusEntry.current = true; }}>Next entry</a>}
          </div> : selected ? <Empty title="That entry is dealt with" action={<a href={`#${to(needs[0]?.key)}`}>{needs.length ? "Go to the next entry" : "Back to Inbox"}</a>} />
            : <Empty title="Inbox is clear">What needs you and what has finished shows up here.</Empty>}
        </section>}
      </div>
    </Level>
  );
}
