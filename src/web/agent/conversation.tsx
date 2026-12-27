/** What was said to the agent and what it did, which is one thing with three ways to read it. The box to go on with it is below. */

import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Workspace } from "../../shared/types.ts";
import { canOnlyRead, hasEnded, needsOf } from "../attention.ts";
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
import { LinedAway } from "./lined.tsx";
import "./conversation.css";

/** Harnesses whose record Mindhead can read. Their chat has all of it, so it comes first; for the others that is the terminal. */
const CHAT_FIRST = ["claude", "codex", "pi", "copilot"];

const LABEL: Record<Reading, string> = { chat: "Chat", terminal: "Terminal", timeline: "Timeline" };

/** An address says how to read it. Without one: where the harness asks something, or else as somebody last picked. */
export function readingOf(w: Pick<Workspace, "harness">, { asked, onScreen, picked }: { asked?: Reading; /** It waits for an answer on its own screen. */ onScreen: boolean; picked?: Reading }): Reading {
  return asked ?? (onScreen ? "terminal" : (picked ?? (CHAT_FIRST.includes(w.harness) ? "chat" : "terminal")));
}

export function chatFind(e: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "defaultPrevented">) {
  return !e.defaultPrevented && e.code === "KeyF" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
}

export function Conversation({ w }: Pick<TabProps, "w">) {
  const app = useApp();
  const narrow = useNarrow();
  const route = useRoute();
  const { reading: picked } = usePrefs();
  // Beside another tab the address is that tab's. What is picked there holds until the agent gets to something else.
  const [here, setHere] = useState<{ since: number; reading: Reading }>();
  const running = w.state === "running";
  const mine = route.page === "workspace" && route.id === w.id && route.tab === "conversation";
  const asked = mine ? route.reading : here?.since === w.agent.since ? here.reading : undefined;
  const reading = readingOf(w, { asked, onScreen: !w.agent.failed && needsOf(app, w).some((n) => n.kind === "terminal"), picked });
  const openSearch = useCallback(() => order(w.id, { do: "find" }), [w.id]);
  useEffect(() => {
    if (running ? reading === "terminal" : !canOnlyRead(w)) return;
    // The browser's search only sees the rows that are drawn.
    const keys = (e: KeyboardEvent) => {
      if (!chatFind(e) || document.querySelector("dialog[open]")) return;
      // Wherever the keyboard is, also on the tabs and in the navigation, where it is when the page opens. Another tab beside the conversation keeps the key, and so does a terminal.
      if (e.target instanceof Element && e.target.closest('[data-part="content"], .term-pane, .xterm')) return;
      e.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [openSearch, running, reading, w.state, w.archivedAt]);
  if (w.state === "removing") return <NotRunning w={w} />;
  if (!running) return <div className="conversation"><div className="conversation-body"><NotRunning w={w} /></div><LinedAway w={w} /></div>;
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
      <div className="conversation-bar" data-part="reading">
        <Segmented label="How to read it" value={reading} onChange={pick} options={READINGS.map((value) => ({ value, label: LABEL[value] }))} />
        <span className="grow" />
        <IconButton icon={Search} label="Search this conversation" onClick={openSearch} />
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
