/** Before something is typed into an agent that waits at a prompt in its terminal: Enter could answer that, so somebody has to say so. */

import { useSyncExternalStore } from "react";
import { AtPrompt, atPrompt, promptLine } from "../shared/prompt.ts";
import { workspacePath } from "./route.ts";
import { attempt, useApp } from "./store.ts";
import { Button, Dialog } from "./ui.tsx";
import "./at-prompt.css";

interface Asked { workspaceId: string; line?: string; answer(yes: boolean): void; onOpenTerminal?(): void }
let asked: Asked | undefined;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const set = (next: Asked | undefined) => { asked = next; for (const l of listeners) l(); };

function ask(workspaceId: string, line: string | undefined, onOpenTerminal?: () => void): Promise<boolean> {
  // There is one box. What was asked before in it isn't typed.
  asked?.answer(false);
  return new Promise((done) => set({ workspaceId, line, onOpenTerminal, answer: (yes) => { set(undefined); done(yes); } }));
}

/** As `attempt`, for what is typed at once. If the agent waits at a prompt, nothing was, and it goes there only on a yes. `send` gets that yes as what it passes on as `force`. */
export async function typeInto<T>(workspaceId: string, send: (force?: true | string) => Promise<T>, done?: Parameters<typeof attempt<T>>[1], onOpenTerminal?: () => void): Promise<{ ok: true; value: T } | { ok: false }> {
  let refused: AtPrompt | undefined;
  const first = await attempt<{ value: T } | undefined>(async () => {
    try { return { value: await send() }; } catch (err) {
      if (!(err instanceof AtPrompt)) throw err;
      refused = err;
    }
  });
  if (!first.ok) return first;
  if (first.value) { const { value } = first.value; return attempt(async () => value, done); }
  // The yes is for the terminal that was at the prompt. Another one that runs by then isn't typed into with it.
  return (await ask(workspaceId, refused?.line, onOpenTerminal)) ? attempt(() => send(refused?.terminal ?? true), done) : { ok: false };
}

/** The question. It is in the page once, over whatever wanted to send something. */
export function TypeThere() {
  const now = useSyncExternalStore(subscribe, () => asked, () => asked);
  const { workspaces } = useApp();
  if (!now) return null;
  // It may be at another prompt by now, and then that is the one to know about.
  const agent = workspaces.find((w) => w.id === now.workspaceId)?.agent;
  const line = (agent && atPrompt(agent) && promptLine(agent)) || now.line;
  // The way to the terminal has the keyboard: whoever pressed Enter to send and presses it once more hasn't said yes.
  return (
    <Dialog title="It waits at a prompt in its terminal" onClose={() => now.answer(false)} footer={<>
      <Button kind="ghost" onClick={() => now.answer(false)}>Cancel</Button>
      <Button onClick={() => now.answer(true)}>Type it there</Button>
      <a className="btn primary" href={`#${workspacePath(now.workspaceId, "terminal")}`} onClick={() => { now.answer(false); now.onOpenTerminal?.(); }}>Open terminal</a>
    </>}>
      {line && <blockquote className="at-prompt">{line}</blockquote>}
      <p>Type this there all the same? Your text and the Enter after it can be taken as the answer, and Enter alone often means yes.</p>
    </Dialog>
  );
}
