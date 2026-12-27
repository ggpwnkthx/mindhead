/** What the agent is doing, from what the harness says or from how its terminal behaves. */

import type { AgentState } from "../shared/types.ts";
import { Transcripts, type Entry } from "./cache.ts";
import type { ProgramStatus, Terminal } from "./terminals.ts";

/** Claude Code's names for why a turn failed, for people. */
const FAILURES: Record<string, string> = {
  authentication_failed: "Its sign-in or key was refused",
  billing_error: "The account has a billing problem",
  rate_limit: "It hit a rate limit",
  overloaded: "The model is overloaded",
  server_error: "The model's service had an error",
  max_output_tokens: "Its answer got too long",
};

/** Something Claude Code asks on its screen. `helper`: which of its own agents wants it, if one does. */
interface Asked { helper?: string; tool?: string; input?: string }

/** Tools that are a question themselves. Their input comes back with the answers in it. */
const DIALOGS = ["AskUserQuestion", "ExitPlanMode"];
/** A prompt that never showed on the screen this long after it was announced has been answered by something else. */
const SHOWS_MS = 3000;
/** So many looks in a row at a box to write in mean that a prompt is over. After a text is pasted at one, the box is there for up to a second, and then the prompt again. */
const LOOKS = 5;

type Source = "claude" | "codex" | "generic";

/** Unprompted output in this many different half-seconds of the window means it works. */
const WINDOW_MS = 3000;
const TICK_MS = 500;
const BUSY_TICKS = 3;
export const QUIET_MS = 5000;
/** Claude's screen never stands still while it works, so this long without a change means its turn ended without a word. */
const CLAUDE_QUIET_MS = 12_000;

export class AgentStatus {
  state: AgentState = "none";
  message?: string;
  /** It waits because its last turn failed, not at a prompt. */
  failed = false;
  signedOut = false;
  /** Somebody signed in in here, instead of in Mindhead. */
  ownLogin = false;
  since = Date.now();
  /** Things a harness does by itself later on, though its turn is over: helpers in the background, timers. */
  later = 0;
  /** The turn that is running, or the last one: when it began, and once it is over how long it took. */
  turn?: { at: number; ms?: number };
  /** The prompt cache the last request left at the service, as far as its record says. */
  cache?: Entry;
  private readonly transcripts = new Transcripts();
  /** The record of the conversation, as the last hook named it, and the conversation Codex gave. */
  private record?: string;
  private thread?: string;
  private ticks: number[] = [];
  private lastBusy = 0;
  /** The program said itself that it waits for somebody, and hasn't said yet that it goes on. */
  private blocked = false;
  /** What Claude Code asks and hasn't got an answer to, as far as its hooks tell. */
  private asked: Asked[] = [];
  private askedAt = 0;
  /** Since then its screen had no box to write in, and how often in a row it has one again. */
  private hidden = false;
  private boxes = 0;
  /** Going by the screen, that is over. A hook hasn't said so yet, and the prompt may show again. */
  private over = false;
  private askedWhat?: string;
  /** Its conversation has begun. Before that it asks things no hook tells of. */
  private begun = false;

  constructor(
    private readonly changed: (status: AgentStatus) => void,
    private source: Source = "generic",
    /** What the agent said when a turn ended, in full. */
    private readonly said: (text: string) => void = () => {},
    /** How long a stretch of output counts as one tick. Only a test has a reason to make it shorter. */
    private readonly tickMs: number = TICK_MS,
  ) {
    setInterval(() => this.idleCheck(), 1000).unref();
  }

  launched(source: Source): void {
    this.source = source;
    this.ticks = [];
    this.lastBusy = Date.now();
    this.signedOut = this.refused = this.shown = this.blocked = false;
    this.later = 0;
    this.asked = [];
    this.begun = false;
    // A harness that starts over has no cache to go back to.
    this.turn = this.cache = this.record = this.thread = undefined;
    this.set("starting");
  }

  exited(code: number | undefined): void {
    this.asked = [];
    this.set("exited", code ? `The harness ended with exit code ${code}` : undefined);
  }

  activity(terminal: Terminal, solicited: boolean): void {
    if (terminal.kind !== "agent" || solicited) return;
    const tick = Math.floor(Date.now() / this.tickMs);
    if (this.ticks.at(-1) !== tick) this.ticks.push(tick);
    this.ticks = this.ticks.filter((t) => t > tick - WINDOW_MS / this.tickMs);
    if (this.ticks.length < BUSY_TICKS) return;
    this.lastBusy = Date.now();
    // Claude reports its own turns; its spinner says nothing new.
    if (this.source === "claude") return;
    // What moves behind a dialog doesn't answer it.
    if (this.blocked) return;
    if (this.state !== "working" && this.state !== "exited") this.set("working");
  }

  attention(terminal: Terminal, message: string | undefined): void {
    if (terminal.kind !== "agent" || this.source === "claude" || this.blocked) return;
    if (this.state !== "exited") {
      this.rest();
      this.set("waiting", message);
    }
  }

  /** Somebody pressed keys at a prompt that only a bell told of, so nothing will tell that it is over. It is taken for a harness that comes up, until it says or shows otherwise. */
  answered(): void {
    if (this.state !== "waiting" || this.blocked) return;
    this.ticks = [];
    this.lastBusy = Date.now();
    this.set("starting");
  }

  /** A program that says itself how it stands. Only whether it waits for somebody is taken from that; the rest shows from outside, as with any other. */
  program(terminal: Terminal, { state, message }: ProgramStatus): void {
    if (terminal.kind !== "agent" || this.source === "claude" || this.state === "exited") return;
    if (state === "blocked") {
      this.rest();
      this.blocked = true;
      return this.set("waiting", text(message));
    }
    if (!this.blocked) return;
    this.blocked = false;
    this.ticks = [];
    this.lastBusy = Date.now();
    // Cleared is what a dialog before the start leaves behind: the program itself only comes up now.
    this.set(state === "working" ? "working" : state === "clear" ? "starting" : "idle");
  }

  /** A harness's own hook called in. */
  hook(source: string, data: any): void {
    if (source === "claude") {
      if (typeof data?.transcript_path === "string") this.record = data.transcript_path;
      const helper = typeof data?.agent_id === "string" ? data.agent_id : undefined;
      this.begun = true;
      switch (data?.hook_event_name) {
        case "UserPromptSubmit":
          this.lastBusy = Date.now();
          // It takes a pasted text also at a prompt, which stays where it is.
          if (this.pending) return;
          return this.set("working");
        case "PostToolUse":
        case "PostToolUseFailure": {
          const before = this.pending;
          const answered = this.asked.findIndex((a) => same(a, asks(data)));
          if (answered >= 0) this.asked.splice(answered, 1);
          // Another tool that ran at the same time doesn't answer a prompt.
          if (this.pending) return;
          // A helper in the background isn't the turn, which is over.
          if (helper && !before && this.state === "idle") return;
          this.lastBusy = Date.now();
          return this.set("working");
        }
        case "PermissionRequest":
          this.rest();
          // A question has said already what it is.
          if (this.ask(asks(data)) || this.state !== "waiting") this.set("waiting", wants(data));
          return;
        case "PreToolUse":
          this.rest();
          this.ask(asks(data));
          return this.set("waiting", data.tool_name === "ExitPlanMode" ? "Has a plan for you to look at" : question(data) ?? "Has a question");
        case "Notification":
          // Sixty idle seconds after a finished turn is not news.
          if (data.notification_type === "idle_prompt" || this.state === "idle") return;
          // The prompt it is about is known by then, and better described.
          if (this.pending) return;
          this.rest();
          this.ask({});
          return this.set("waiting", text(data.message));
        case "Stop":
          this.setRefused(false);
          this.later = count(data.background_tasks) + count(data.session_crons);
          this.rest();
          this.ended(data.last_assistant_message);
          if (this.onlyHelpersAsk()) return;
          return this.set("idle", text(data.last_assistant_message));
        case "StopFailure":
          this.setRefused(data.error === "authentication_failed");
          this.rest();
          if (this.onlyHelpersAsk()) return;
          return this.set("waiting", text(data.error_message) ?? FAILURES[data.error] ?? text(data.last_assistant_message) ?? "Its turn failed; the terminal says why", true);
      }
    } else if (source === "codex" && data?.type === "agent-turn-complete") {
      this.ticks = [];
      this.thread = typeof data["thread-id"] === "string" ? data["thread-id"] : undefined;
      this.rest();
      this.ended(data["last-assistant-message"]);
      // Even a background title can finish a turn while an OSC 7501 dialog is still open.
      if (!this.blocked) this.set("idle", text(data["last-assistant-message"]));
    }
  }

  /** Notes something it asks. Not if it is noted already. */
  private ask(what: Asked): boolean {
    if (this.over) this.asked = [];
    if (this.asked.some((a) => same(a, what))) return false;
    this.asked.push(what);
    this.askedAt = Date.now();
    this.hidden = this.over = false;
    this.boxes = 0;
    return true;
  }

  /** Does it still wait for an answer? */
  private get pending(): boolean {
    return this.asked.length > 0 && !this.over;
  }

  /** The main conversation's turn is over, and its questions with it. Is there one of a helper in the background left? */
  private onlyHelpersAsk(): boolean {
    this.asked = this.asked.filter((a) => a.helper);
    return this.pending;
  }

  /**
   * What Claude Code shows, looked at a few times a second. No hook tells that
   * a prompt was allowed, only that the tool is done, nor that it was turned
   * down, nor of a question before the conversation begins. But a prompt takes
   * the place of the box one writes in, so where that box is, nothing is asked.
   */
  screen(shown: string): void {
    if (this.source !== "claude" || this.state === "exited") return;
    const { box, dialog } = claudeScreen(shown);
    if (!this.begun) {
      if (box) {
        this.begun = true;
        if (this.state !== "waiting") return;
        this.lastBusy = Date.now();
        this.set("starting");
      } else if (dialog) this.set("waiting", text(dialog));
      return;
    }
    if (!this.asked.length) return;
    if (!box) {
      this.boxes = 0;
      if (this.over && dialog && this.state === "working") {
        this.over = false;
        this.set("waiting", this.askedWhat);
      }
      this.hidden = true;
      return;
    }
    if (this.over) return;
    // The hook can be here before the prompt is drawn, and between two prompts the box can flash up.
    if ((!this.hidden && Date.now() - this.askedAt < SHOWS_MS) || ++this.boxes < LOOKS) return;
    this.over = true;
    this.askedWhat = this.message;
    this.lastBusy = Date.now();
    this.set("working");
  }

  /**
   * The agent has stopped for now, so its last request is what a countdown
   * starts from. Claude Code and Codex say in their record of the conversation
   * when that was; a harness that is only watched from outside is taken to
   * have asked when it last said something.
   */
  private rest(): void {
    if (this.source === "generic") {
      if (this.turn) this.cache = { at: this.lastBusy };
    } else if (this.source === "claude") this.cache = this.transcripts.claude(this.record) ?? this.cache;
    else this.cache = this.transcripts.codex(this.thread) ?? this.cache;
  }

  private ended(message: unknown): void {
    if (typeof message === "string" && message.trim()) this.said(message.trim());
  }

  private idleCheck(): void {
    const quiet = Date.now() - this.lastBusy;
    if (this.state === "starting" && quiet > QUIET_MS) this.set("idle");
    else if (this.state === "working" && quiet > (this.source === "claude" ? CLAUDE_QUIET_MS : QUIET_MS)) {
      this.rest();
      // What shows from here on is nothing that this turn asked.
      this.asked = [];
      this.set("idle");
    }
  }

  private shown = false;
  private refused = false;

  /** The harness's screen says that nobody is signed in, or doesn't any more. */
  setShown(value: boolean): void {
    this.shown = value;
    this.setSignedOut(this.shown || this.refused);
  }

  /** Its last turn failed for want of a login. That stays on the screen for long, so this is not read from there. */
  private setRefused(value: boolean): void {
    this.refused = value;
    this.setSignedOut(this.shown || this.refused);
  }

  private setSignedOut(value: boolean): void {
    if (value === this.signedOut) return;
    this.signedOut = value;
    this.changed(this);
  }

  setOwnLogin(value: boolean): void {
    if (value === this.ownLogin) return;
    this.ownLogin = value;
    this.changed(this);
  }

  private set(state: AgentState, message?: string, failed = false): void {
    if (state === this.state && message === this.message && failed === this.failed) return;
    const now = Date.now();
    if (state !== this.state) {
      this.since = now;
      // A turn begins when it starts working and is over when the agent is idle again. A question in the middle of it doesn't end it.
      if (state === "working" && (!this.turn || this.turn.ms !== undefined)) this.turn = { at: now };
      else if ((state === "idle" || state === "exited") && this.turn && this.turn.ms === undefined) this.turn = { at: this.turn.at, ms: now - this.turn.at };
    }
    this.state = state;
    this.message = message;
    this.failed = failed;
    this.changed(this);
  }
}

const count = (list: unknown) => (Array.isArray(list) ? list.length : 0);

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, 400) : undefined;
}

function question(data: any): string | undefined {
  return text(data?.tool_input?.questions?.[0]?.question);
}

const asks = (data: any): Asked => ({
  helper: typeof data?.agent_id === "string" ? data.agent_id : undefined,
  tool: typeof data?.tool_name === "string" ? data.tool_name : undefined,
  input: DIALOGS.includes(data?.tool_name) ? undefined : JSON.stringify(data?.tool_input),
});

const same = (a: Asked, b: Asked): boolean => a.helper === b.helper && a.tool === b.tool && a.input === b.input;

/** What a permission prompt is about, in a line. */
function wants(data: any): string {
  const { tool_name: tool, tool_input: input } = data ?? {};
  if (typeof tool !== "string") return "Claude needs your permission";
  const about = text(input?.command ?? input?.file_path ?? input?.notebook_path ?? input?.url ?? input?.path);
  return text(tool === "Bash" && about ? `Wants to run: ${about}` : `Wants to use ${tool}${about ? `: ${about}` : ""}`)!;
}

/**
 * What is on Claude Code's screen: the box to write in, which is between two
 * lines across, or a dialog in its place, by its first line. Its last line
 * says which keys a dialog takes. With a text in the box that isn't sent, a
 * prompt can be above it, and says that it waits for that. Where neither is
 * recognized, both are missing. Checked with 2.1.358 and 2.1.300.
 */
export function claudeScreen(shown: string): { box: boolean; dialog?: string } {
  const lines = shown.split("\n").map((l) => l.trim()).filter(Boolean);
  const across = (l: string) => /^─{10}/.test(l);
  const bottom = lines.findLastIndex(across);
  if (/\b(enter to confirm|esc to (cancel|exit|reject))\b/i.test(lines.at(-1) ?? "")) return { box: false, dialog: lines.slice(bottom + 1).find((l) => /\p{L}/u.test(l)) };
  const top = lines.slice(0, Math.max(bottom, 0)).findLastIndex(across);
  if (/\bsend or clear your message to answer\b/i.test(lines[top - 1] ?? "")) return { box: false };
  return { box: top >= 0 && /^[❯>!#](?!\s*\d+\. )/.test(lines[top + 1]!) };
}
