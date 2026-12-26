/** What was said to the agent and what it did, which is one thing with three ways to read it. The box to go on with it is below. */

import { Search } from "lucide-react";
import type { Workspace } from "../../shared/types.ts";
import { needsOf } from "../attention.ts";
import { order } from "../orders.ts";
import { type Reading, READINGS, workspacePath } from "../route.ts";
import { attempt, go, rpc, setPrefs, useApp, useNarrow, usePrefs, useRoute } from "../store.ts";
import { TerminalPane } from "../terminal.tsx";
import { Act, Empty, IconButton, Segmented } from "../ui.tsx";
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

export function Conversation({ w }: Pick<TabProps, "w">) {
  const app = useApp();
  const narrow = useNarrow();
  const route = useRoute();
  const { reading: picked } = usePrefs();
  if (w.state !== "running") return <NotRunning w={w} />;
  // Beside another tab, the address is that tab's.
  const mine = route.page === "workspace" && route.id === w.id && route.tab === "conversation";
  const asked = mine ? route.reading : undefined;
  const reading = readingOf(w, { asked, onScreen: needsOf(app, w).some((n) => n.kind === "terminal"), picked });
  const agent = w.terminals.findLast((t) => t.kind === "agent");
  const pick = (next: Reading) => { setPrefs({ reading: next }); if (mine) go(workspacePath(w.id, next)); };
  return (
    <div className="conversation">
      <div className="conversation-bar" data-part="reading">
        <Segmented label="How to read it" value={reading} onChange={pick} options={READINGS.map((value) => ({ value, label: LABEL[value] }))} />
        <span className="grow" />
        <IconButton icon={Search} label="Search this conversation" onClick={() => order(w.id, { do: "find" })} />
      </div>
      <div className="conversation-body" data-part="conversation">
        {reading === "chat" ? <Chat w={w} /> : reading === "timeline" ? <Timeline w={w} />
          : agent ? <TerminalPane key={agent.id} workspace={w.id} terminal={agent.id} shown focus={!narrow && asked === "terminal"} onFocus={() => {}} />
          : <Empty title="The agent isn't running" action={<Act run={() => attempt(() => rpc("agent.launch", { id: w.id, resume: true }))}>Continue its conversation</Act>}>Start it here, and it goes on where it was.</Empty>}
      </div>
      {reading !== "timeline" && <div data-part="composer"><Composer w={w} /></div>}
    </div>
  );
}
