/** What was said to the agent and what it did, which is one thing with three ways to read it. The box to go on with it is below. */

import { Search } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import type { Workspace } from "../../shared/types.ts";
import { hasEnded, needsOf } from "../attention.ts";
import { order } from "../orders.ts";
import { type Reading, READINGS, workspacePath } from "../route.ts";
import { go, setPrefs, useApp, useNarrow, usePrefs, useRoute } from "../store.ts";
import { TerminalPane } from "../terminal.tsx";
import { Empty, IconButton, Segmented } from "../ui.tsx";
import { Chat } from "../views/chat.tsx";
import { Timeline } from "../views/timeline.tsx";
import { NotRunning } from "./away.tsx";
import { Composer } from "./composer.tsx";
import type { TabProps } from "./kit.ts";
import "./conversation.css";

/** Harnesses whose record Mindhead can read. Their chat has all of it, so it comes first; for the others that is the terminal. */
const CHAT_FIRST = ["claude", "codex", "pi", "copilot"];

const LABEL: Record<Reading, string> = { chat: "Chat", terminal: "Terminal", timeline: "Timeline" };

/** An address says how to read it. Without one: where the harness asks something, or else as somebody last picked. */
export function readingOf(w: Pick<Workspace, "harness">, { asked, onScreen, picked }: { asked?: Reading; /** It waits for an answer on its own screen. */ onScreen: boolean; picked?: Reading }): Reading {
  return asked ?? (onScreen ? "terminal" : (picked ?? (CHAT_FIRST.includes(w.harness) ? "chat" : "terminal")));
}

/** Arrows go along a row of tabs or choices. Enter opens the one that has the keyboard. */
export function alongRow(e: KeyboardEvent<HTMLElement>): void {
  const row = (e.target as Element).closest('nav.tab-row, [role="radiogroup"]');
  if (!row || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const all = [...row.children] as HTMLElement[];
  const at = all.indexOf(e.target as HTMLElement);
  const to = { ArrowRight: (at + 1) % all.length, ArrowLeft: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
  if (at < 0 || to === undefined) return;
  e.preventDefault();
  all[to]!.focus();
}

export function Conversation({ w }: Pick<TabProps, "w">) {
  const app = useApp();
  const narrow = useNarrow();
  const route = useRoute();
  const { reading: picked } = usePrefs();
  // Beside another tab the address is that tab's. What is picked there holds until the agent gets to something else.
  const [here, setHere] = useState<{ since: number; reading: Reading }>();
  if (w.state !== "running") return <NotRunning w={w} />;
  const mine = route.page === "workspace" && route.id === w.id && route.tab === "conversation";
  const asked = mine ? route.reading : here?.since === w.agent.since ? here.reading : undefined;
  const reading = readingOf(w, { asked, onScreen: needsOf(app, w).some((n) => n.kind === "terminal"), picked });
  const agent = w.terminals.findLast((t) => t.kind === "agent");
  const show = (next: Reading) => {
    if (!mine) return setHere({ since: w.agent.since, reading: next });
    // The address one leaves says how it was read, or Back would come to the way that was picked now.
    if (!route.reading) history.replaceState(history.state, "", `#${workspacePath(w.id, reading)}`);
    go(workspacePath(w.id, next));
  };
  const pick = (next: Reading) => { if (next === reading) return; show(next); setPrefs({ reading: next }); };
  return (
    <div className="conversation">
      <div className="conversation-bar" data-part="reading" onKeyDown={alongRow}>
        <Segmented label="How to read it" value={reading} onChange={pick} options={READINGS.map((value) => ({ value, label: LABEL[value] }))} />
        <span className="grow" />
        <IconButton icon={Search} label="Search this conversation" onClick={() => order(w.id, { do: "find" })} />
      </div>
      <div className="conversation-body" data-part="conversation">
        {reading === "chat" ? <Chat w={w} onTerminal={() => show("terminal")} /> : reading === "timeline" ? <Timeline w={w} />
          : agent ? <TerminalPane key={agent.id} workspace={w.id} terminal={agent.id} shown focus={!narrow && asked === "terminal"} onFocus={() => {}} />
          // The header has the button for it.
          : <Empty title={hasEnded(w) ? "The agent isn't running" : "The agent is about to start"}>{hasEnded(w) ? "Continue, and it goes on where it was." : "Its terminal shows up here."}</Empty>}
      </div>
      {reading !== "timeline" && <div data-part="composer"><Composer w={w} /></div>}
    </div>
  );
}
