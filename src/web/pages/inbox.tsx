/** The one list of what waits for a person, what has finished below it, and the one of them that is open. */

import { useRef } from "react";
import { needText } from "../attention.ts";
import { after, type Entry, inboxOf } from "../inbox.ts";
import { EntryView } from "../needs.tsx";
import { pathOf } from "../route.ts";
import { hostLook, loginLook, type Look, workspaceLook } from "../status.ts";
import { ago, firstLine, fullTitle, go, plural, useApp, useClock, useNarrow, useSeen } from "../store.ts";
import { Empty, Header, Hint, Level, StatusDot } from "../ui.tsx";
import "./inbox.css";

const to = (item?: string) => pathOf({ page: "inbox", item });

/** One line about each: whose it is, and what it is. */
function about(e: Entry): { look: Look; title: string; line: string; at?: number } {
  switch (e.kind) {
    case "need": return { look: workspaceLook(e.need.kind === "failed" || e.need.kind === "setup" ? "failed" : "waiting"), title: fullTitle(e.w), line: needText(e.need, e.w), at: e.at };
    case "login": return { look: loginLook(e.login), title: e.login.name, line: e.trouble };
    case "host": return { look: hostLook(e.host), title: e.host.name, line: `${hostLook(e.host).label}, ${plural(e.agents, "agent")} on it` };
    case "report": return { look: workspaceLook("done"), title: fullTitle(e.w), line: e.item.body, at: e.at };
    case "done": return { look: workspaceLook("done"), title: fullTitle(e.w), line: e.w.agent.message ?? "", at: e.at };
  }
}

export function InboxPage({ item }: { item?: string }) {
  const app = useApp();
  const seen = useSeen();
  const narrow = useNarrow();
  useClock();
  const { needs, finished } = inboxOf(app, seen);
  const all = [...needs, ...finished];
  const found = all.find((e) => e.key === item);
  // One that is dealt with, here or elsewhere, stays until somebody goes on: what was being written isn't taken away.
  const last = useRef<Entry>(undefined);
  if (found) last.current = found;
  const gone = !found && !!item && last.current?.key === item;
  const open = found ?? (gone ? last.current : item || narrow ? undefined : all[0]);
  const next = after(needs, open?.key);
  const onward = () => go(to(next?.key === open?.key ? undefined : next?.key));
  const list = (title: string, entries: Entry[], none: string) => (
    <section>
      <h2>{title}{entries.length > 0 && <span>{entries.length}</span>}</h2>
      {!entries.length && <Hint>{none}</Hint>}
      <ul>{entries.map((e) => {
        const { look, title, line, at } = about(e);
        return <li key={e.key}><a href={`#${to(e.key)}`} aria-current={e.key === open?.key ? "true" : undefined}><StatusDot look={look} /><b>{title}</b><time>{at ? ago(at) : ""}</time><small>{firstLine(line)}</small></a></li>;
      })}</ul>
    </section>
  );
  const listing = <nav className="inbox-list" aria-label="Inbox" data-part="tabs">{list("Needs you", needs, "Nothing needs you.")}{list("Finished", finished, "Nothing new.")}</nav>;
  const entry = (
    <div className="inbox-entry asks" data-part="content">
      {open ? <>
        <EntryView key={open.key} entry={open} whose onDone={onward} />
        {gone && <Hint>This one is dealt with. {next ? <a href={`#${to(next.key)}`}>Go to the next one</a> : <a href={`#${to()}`}>Nothing else waits</a>}</Hint>}
      </> : item ? <Empty title="That one is dealt with">{next ? <p><a href={`#${to(next.key)}`}>Go to the next one</a></p> : "Nothing else waits."}</Empty>
        : <Empty title="Nothing here">What needs you, and what has finished, shows up here.</Empty>}
    </div>
  );
  return (
    <Level header={<Header back={narrow && item ? { href: `#${to()}`, label: "Inbox" } : undefined} title="Inbox" note={needs.length ? `${needs.length} for you` : "Nothing needs you"} />}>
      <div className="inbox">{(!narrow || !item) && listing}{(!narrow || item) && entry}</div>
    </Level>
  );
}
