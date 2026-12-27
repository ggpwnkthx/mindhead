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
    // A harness that starts over has no cache to go back to.
    this.turn = this.cache = this.record = this.thread = undefined;
    this.set("starting");
  }

  exited(code: number | undefined): void {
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
      switch (data?.hook_event_name) {
        case "UserPromptSubmit":
        case "PostToolUse":
          this.lastBusy = Date.now();
          return this.set("working");
        case "PreToolUse":
          this.rest();
          return this.set("waiting", data.tool_name === "ExitPlanMode" ? "Has a plan for you to look at" : question(data) ?? "Has a question");
        case "Notification":
          // Sixty idle seconds after a finished turn is not news.
          if (data.notification_type === "idle_prompt" || this.state === "idle") return;
          this.rest();
          return this.set("waiting", text(data.message));
        case "Stop":
          this.setRefused(false);
          this.later = count(data.background_tasks) + count(data.session_crons);
          this.rest();
          this.ended(data.last_assistant_message);
          return this.set("idle", text(data.last_assistant_message));
        case "StopFailure":
          this.setRefused(data.error === "authentication_failed");
          this.rest();
          return this.set("waiting", text(data.error_message) ?? FAILURES[data.error] ?? "Its turn failed; the terminal says why");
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

  private set(state: AgentState, message?: string): void {
    if (state === this.state && message === this.message) return;
    const now = Date.now();
    if (state !== this.state) {
      this.since = now;
      // A turn begins when it starts working and is over when the agent is idle again. A question in the middle of it doesn't end it.
      if (state === "working" && (!this.turn || this.turn.ms !== undefined)) this.turn = { at: now };
      else if ((state === "idle" || state === "exited") && this.turn && this.turn.ms === undefined) this.turn = { at: this.turn.at, ms: now - this.turn.at };
    }
    this.state = state;
    this.message = message;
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
