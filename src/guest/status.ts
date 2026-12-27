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

/**
 * Something Claude Code asks on its screen, as a hook told. `helper`: which of
 * its own agents wants it, if one does. `id`: the call it belongs to, where the
 * hook gives one: PreToolUse and PostToolUse do, PermissionRequest doesn't
 * (2.1.358, and its documentation); one that does keeps it. `permitted`: its
 * permission was asked as well; false for one that PreToolUse told of and that
 * may still ask for it. `over`: going by the screen it is answered, but its
 * tool isn't done, and it may show again. One with no `tool` is what a
 * notification told of. Each has its own evidence, since one can be told of
 * while another is nearly over: `at`, when it was told, and `shown`, that the
 * screen had a dialog since. And its own words, `about`: what it is about, in
 * a line.
 */
interface Asked extends Call { permitted?: boolean; over?: boolean; about?: string; at: number; shown?: boolean }
/** What a hook says of the call it is about. */
interface Call { helper?: string; tool?: string; input?: string; id?: string }

/** What the turn of Claude Code's main conversation is at. A prompt on its screen is not part of that. */
interface Turn { state: "starting" | "working" | "idle" | "waiting"; message?: string; failed?: boolean }

/** Tools that are a question themselves. Their input comes back with the answers in it. */
const DIALOGS = ["AskUserQuestion", "ExitPlanMode"];
/** A prompt that never showed on the screen this long after it was announced has been answered by something else. */
const SHOWS_MS = 3000;
/** So many looks in a row at a box to write in mean that a prompt is over. After a text is pasted at one, the box is there for up to a second, and then the prompt again. Between two prompts it is there for a moment as well. */
const LOOKS = 5;
/** Notifications that tell of no prompt. Any other is taken for one, also a kind that isn't known yet. */
const NO_PROMPT = ["idle_prompt", "auth_success", "auth_storage_failure", "elicitation_complete", "elicitation_response", "agent_completed", "quota_auto_resume_fired", "quota_auto_resume_disabled", "plugin_notification"];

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
  /** The one that was told last. A turn that changes is a new object. */
  private toldTurn?: { at: number; ms?: number };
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
  /**
   * Claude Code. Three things are kept apart: what its turn is at, which only
   * its hooks and the clock say; what it asks, as hooks told; and whether its
   * screen showed a dialog at the last look. It waits at a prompt while one of
   * the last two holds, whatever the turn is at. A prompt ends on evidence
   * only: its own tool is done, or the box to write in is back and stays. The
   * end of the turn, a failure, a helper that gets done and a quiet screen are
   * none.
   */
  private turnAt: Turn = { state: "starting" };
  /** What it asks and hasn't got an answer to, as far as its hooks tell. */
  private asked: Asked[] = [];
  /** How often in a row its screen had the box, and no dialog, since it last asked something. */
  private boxes = 0;
  /** Its screen showed a dialog, and hasn't had the box for long enough since. */
  private up = false;
  /** The first line of the dialog its screen showed last, for one that no hook told of. */
  private title?: string;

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
    this.forget();
    this.turnAt = { state: "starting" };
    // A harness that starts over has no cache to go back to.
    this.turn = this.cache = this.record = this.thread = undefined;
    this.set("starting");
  }

  exited(code: number | undefined): void {
    this.forget();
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
    if (this.state !== "waiting" || this.blocked || this.source === "claude") return;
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

  /**
   * A harness's own hook called in. One of another harness than the one that
   * runs here says nothing about this one. Claude Code's say nothing of the
   * launch they are from, so a late one of the harness that ran here before is
   * taken for this one's. None of them ends a prompt that the screen shows.
   * And a harness that has ended has nothing more to say: a late word of it
   * would make it idle or waiting again, with nothing left to end that.
   */
  hook(source: string, data: any): void {
    if (source !== this.source || this.state === "exited") return;
    if (source === "claude") {
      if (typeof data?.transcript_path === "string") this.record = data.transcript_path;
      const helper = typeof data?.agent_id === "string" ? data.agent_id : undefined;
      switch (data?.hook_event_name) {
        case "UserPromptSubmit":
          this.lastBusy = Date.now();
          // It takes a pasted text also at a prompt, which stays where it is.
          return this.turns({ state: "working" });
        case "PostToolUse":
        case "PostToolUseFailure":
          this.done(asks(data));
          this.lastBusy = Date.now();
          // A helper in the background isn't the turn, which is over. And a turn that failed stays so until a new one begins: this is a late word of it.
          if (this.turnAt.failed || (helper && this.turnAt.state === "idle")) return this.tell();
          // Another tool that ran at the same time doesn't answer a prompt: that shows by itself.
          return this.turns({ state: "working" });
        case "PermissionRequest": {
          this.rest();
          const what = asks(data);
          // A question has said already what it is: that is the same call, once.
          const told = this.asked.find((a) => a.permitted === false && !a.over && (what.id && a.id ? a.id === what.id : same(a, what)));
          if (told) told.permitted = true;
          else this.ask({ ...what, permitted: true }, wants(data));
          return this.goesOn(helper);
        }
        case "PreToolUse": {
          // Only these are a prompt by themselves. Another tool's shows with its PermissionRequest, if it has one.
          if (!DIALOGS.includes(data.tool_name)) return;
          this.rest();
          const what = asks(data);
          if (!what.id || !this.asked.some((a) => a.id === what.id)) this.ask({ ...what, permitted: false }, data.tool_name === "ExitPlanMode" ? "Has a plan for you to look at" : question(data) ?? "Has a question");
          return this.goesOn(helper);
        }
        case "Notification":
          // Sixty idle seconds after a finished turn is not news, and some tell of something else altogether.
          if (NO_PROMPT.includes(data.notification_type)) return;
          this.rest();
          // The prompt it is about may be known by then, and better described. Or it is another one: nothing says which, so it counts by itself, with looks and time of its own, until the box is back.
          // It counts whatever the turn is at: something in the background asks after it, too.
          this.ask({}, text(data.message));
          return this.tell();
        case "Stop":
          // A late one of the turn that failed. Only a new turn ends that.
          if (this.turnAt.failed) return;
          this.setRefused(false);
          this.later = count(data.background_tasks) + count(data.session_crons);
          this.rest();
          this.ended(data.last_assistant_message);
          this.asked = this.asked.filter((a) => a.helper || !a.over);
          return this.turns({ state: "idle", message: text(data.last_assistant_message) });
        case "StopFailure":
          this.setRefused(data.error === "authentication_failed");
          this.rest();
          this.asked = this.asked.filter((a) => a.helper || !a.over);
          return this.turns({ state: "waiting", message: text(data.error_message) ?? FAILURES[data.error] ?? text(data.last_assistant_message) ?? "Its turn failed; the terminal says why", failed: true });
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

  /** Notes something it asks. Each time it is told counts: the same command can be asked for twice. What was seen of the box before says nothing about this one. */
  private ask(what: Omit<Asked, "at" | "about">, about: string | undefined): void {
    this.asked.push({ ...what, about, at: Date.now() });
    this.boxes = 0;
  }

  /**
   * A tool is done, and what it asked with it: the one with its id. Where the
   * request had no id, the one that is like it, if there is only one. With two
   * of them nothing says whose end this is, so it ends none, and the box does.
   */
  private done(what: Call): void {
    const byId = what.id ? this.asked.findIndex((a) => a.id === what.id) : -1;
    const like = this.asked.filter((a) => a.tool && !a.id && same(a, what));
    const answered = byId >= 0 ? byId : like.length === 1 ? this.asked.indexOf(like[0]!) : -1;
    if (answered >= 0) this.asked.splice(answered, 1);
  }

  /** Does a hook's prompt still wait for an answer? */
  private get pending(): boolean {
    return this.asked.some((a) => !a.over);
  }

  /** The main conversation asks only in a turn of its own, also one that no hook told the start of. A helper's question says nothing about that, and after a turn that failed nothing but a new turn's own start does. */
  private goesOn(helper: string | undefined): void {
    if (helper || this.turnAt.state === "working" || this.turnAt.failed) return this.tell();
    this.lastBusy = Date.now();
    this.turns({ state: "working" });
  }

  private turns(turn: Turn): void {
    // The turn's time is its own, whatever shows meanwhile: a prompt can hide its end, and one that failed never comes to rest.
    const now = Date.now();
    const runs = this.turn && this.turn.ms === undefined;
    if (turn.state === "working" && !runs) this.turn = { at: now };
    else if ((turn.state === "idle" || turn.failed) && runs) this.turn = { at: this.turn!.at, ms: now - this.turn!.at };
    this.turnAt = turn;
    this.tell();
  }

  /** What Claude Code is at, for everybody else: at a prompt if there is one, and else what its turn is at. The prompt's words are those of what still waits. */
  private tell(): void {
    if (this.pending || this.up) return this.set("waiting", this.waits() ?? (this.up ? this.title : undefined));
    const { state, message, failed } = this.turnAt;
    this.set(state, message, failed);
  }

  /**
   * What the prompt is about, as far as hooks told. Of several that wait nothing
   * says which one shows: the first can be allowed and the next one there before
   * its tool is done. Somebody may decide by this line whether to type there, so
   * it names them all, each cut so that the first two are in what they see of it.
   * What only a notification told of is mostly one of the others, told late.
   */
  private waits(): string | undefined {
    const open = this.asked.filter((a) => !a.over && a.about);
    const abouts = [...new Set(open.filter((a) => a.tool).map((a) => a.about!))];
    if (abouts.length < 2) return abouts[0] ?? open[0]?.about;
    const each = Math.max(24, Math.floor(84 / abouts.length));
    return text(`One of ${abouts.length}, nothing says which: ${abouts.map((a) => (a.length > each ? `${a.slice(0, each - 1)}…` : a)).join(" | ")}`);
  }

  private forget(): void {
    this.asked = [];
    this.up = false;
    this.boxes = 0;
    this.title = undefined;
  }

  /**
   * What Claude Code shows, looked at a few times a second. No hook tells that
   * a prompt was allowed, only that the tool is done, nor that it was turned
   * down, nor of a question before the conversation begins. But a prompt takes
   * the place of the box one writes in. So a dialog on the screen is a prompt,
   * whatever the hooks said and whenever it comes, and it is over once the box
   * has been there for a while with no dialog. One that a hook told of and
   * that hasn't shown yet has its own time for that first. A screen that is
   * neither says nothing: it starts no prompt, and ends none.
   */
  screen(shown: string): void {
    if (this.source !== "claude" || this.state === "exited") return;
    const { box, asks, dialog } = claudeScreen(shown);
    if (!box) {
      this.boxes = 0;
      if (!asks) return;
      this.up = true;
      // Another than a hook said is only known by its first line.
      this.title = text(dialog);
      // One that was taken for over shows again, and is what a hook said.
      if (!this.pending) for (const a of this.asked) a.over = false;
      // Which of them it is, nothing says.
      for (const a of this.asked) a.shown = true;
      return this.tell();
    }
    if (++this.boxes < LOOKS || !(this.pending || this.up)) return;
    const now = Date.now();
    // The hook can be here before the prompt is drawn.
    const early = (a: Asked) => !a.over && !a.shown && now - a.at < SHOWS_MS;
    if (!this.up && this.asked.every((a) => a.over || early(a))) return;
    this.up = false;
    // What only a notification told of has no tool that could still end it.
    this.asked = this.asked.filter((a) => a.tool || early(a));
    for (const a of this.asked) if (!early(a)) a.over = true;
    // What it does next takes its time from here.
    this.lastBusy = now;
    this.tell();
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
    if (this.source === "claude") {
      // A quiet screen is what a prompt looks like, so it ends none, and no turn under one. Nor a turn that failed.
      if (this.state !== "starting" && this.state !== "working") return;
      if (quiet <= (this.state === "starting" ? QUIET_MS : CLAUDE_QUIET_MS)) return;
      if (this.state === "working") this.rest();
      // What shows from here on is nothing that this turn asked.
      this.asked = [];
      return this.turns({ state: "idle" });
    }
    if (this.state === "starting" && quiet > QUIET_MS) this.set("idle");
    else if (this.state === "working" && quiet > QUIET_MS) {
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

  private set(state: AgentState, message?: string, failed = false): void {
    // A turn can end or begin behind a prompt, with nothing else to tell.
    if (state === this.state && message === this.message && failed === this.failed && this.turn === this.toldTurn) return;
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
    this.toldTurn = this.turn;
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

const asks = (data: any): Call => ({
  helper: typeof data?.agent_id === "string" ? data.agent_id : undefined,
  tool: typeof data?.tool_name === "string" ? data.tool_name : undefined,
  input: DIALOGS.includes(data?.tool_name) ? undefined : JSON.stringify(data?.tool_input),
  id: typeof data?.tool_use_id === "string" ? data.tool_use_id : undefined,
});

const same = (a: Call, b: Call): boolean => a.helper === b.helper && a.tool === b.tool && a.input === b.input;

/** What a permission prompt is about, in a line. */
function wants(data: any): string {
  const { tool_name: tool, tool_input: input } = data ?? {};
  if (typeof tool !== "string") return "Claude needs your permission";
  const about = text(input?.command ?? input?.file_path ?? input?.notebook_path ?? input?.url ?? input?.path);
  return text(tool === "Bash" && about ? `Wants to run: ${about}` : `Wants to use ${tool}${about ? `: ${about}` : ""}`)!;
}

/** The line a dialog ends with says which keys it takes. On a narrow terminal it takes two rows. */
const KEYS = /\b(enter to confirm|esc to (cancel|exit|reject|decline))\b/i;
/** Behind what was said, when somebody looks at that. */
const BEHIND = /\bdialog waiting\b/i;
/** Below a prompt, above a text in the box that isn't sent. */
const WARNING = "send or clear your message to answer";

/**
 * What is on Claude Code's screen: the box to write in, which is between two
 * lines across, or a dialog in its place. A dialog is known by itself: by its
 * last line with the keys, or, with a text in the box that isn't sent, by the
 * warning between the two, which is cut short where it has no room. That goes
 * before the box, and little else tells them apart: a text in the box can
 * look like a list to choose from, and it can have lines across and the
 * warning's words of its own. What does tell them apart is the left edge. The
 * box's own lines across begin there, and so does the mark of its first line;
 * every other line of its text is indented. So the screen is cut at the lines
 * across that begin at the edge, and a stretch between two of them is a text
 * if it begins with the mark and goes on indented. In a text nothing counts.
 * In any other stretch, a warning that begins in its last rows is a dialog,
 * whatever stands between it and the line across: the rest of it, the line
 * that says how hard it thinks. And with a dialog's last line there, the
 * screen is neither. Where the two readings can't be told apart, it is a
 * dialog. `dialog` is the dialog's first line. Where neither is recognized,
 * both are missing. Checked with 2.1.358, also at 20, 30 and 44 columns; the
 * first version with 2.1.300 as well.
 */
export function claudeScreen(shown: string): { box: boolean; asks: boolean; dialog?: string } {
  const rows = shown.split("\n").map((l) => l.trimEnd()).filter(Boolean);
  const lines = rows.map((l) => l.trim());
  const titled = (from: number) => ({ box: false, asks: true, dialog: from < 0 ? undefined : lines.slice(from + 1).find((l) => /\p{L}/u.test(l)) });
  /** Two rows of one line, broken between two words by Claude Code or anywhere by the terminal. */
  const joined = (a: string, b: string) => [`${a} ${b}`, a + b];
  const end = lines.slice(-2);
  const ends = (is: RegExp) => joined(end[0] ?? "", end[1] ?? "").some((l) => is.test(l));
  // A menu that somebody opened has another line above it.
  if (ends(KEYS)) return titled(lines.findLastIndex((l) => /^[─▔]{10}/.test(l)));
  if (ends(BEHIND)) return { box: false, asks: true };
  /** The line above a text that has more lines than the box shows. */
  const more = (l: string) => /^─+ ↑ \d+ more ─/.test(l);
  const frames = rows.flatMap((l, i) => (/^─{10}/.test(l) || more(l) ? [i] : []));
  const warns = (l: string) => l.toLowerCase().startsWith(WARNING) || (/^send or c[^…]*…$/i.test(l) && WARNING.startsWith(l.slice(0, -1).trimEnd().toLowerCase()));
  /** Does such a line begin in the last rows before `to`, by itself or as two rows of one? */
  const begins = (is: (l: string) => boolean, from: number, to: number, within: number) =>
    lines.slice(0, to).some((l, i) => i >= from && (is(l) ? i >= to - within : i + 1 < to && i + 1 >= to - within && joined(l, lines[i + 1]!).some(is)));
  let box = false, keys = false;
  for (const [n, to] of frames.entries()) {
    const top = n ? frames[n - 1]! : -1;
    const text = rows.slice(top + 1, to);
    const indented = (ls: string[]) => ls.every((l) => /^\s/.test(l));
    if (top >= 0 && (more(rows[top]!) ? indented(text) : /^[❯>!#]/.test(text[0] ?? "") && indented(text.slice(1)))) box = true;
    // Two rows of warning, what is left of it, and the line that says how hard it thinks.
    else if (begins(warns, top + 1, to, 4)) return titled(top);
    // One other line may be between.
    else if (begins((l) => KEYS.test(l), top + 1, to, 2)) keys = true;
  }
  return { box: box && !keys, asks: false };
}
