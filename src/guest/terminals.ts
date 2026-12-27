/**
 * Terminals that outlive whoever is looking at them.
 *
 * The PTYs belong to the supervisor in the container, so an agent keeps
 * going when the controller restarts, the laptop sleeps or the connection
 * drops. A headless copy of each screen is kept next to it: a client that
 * attaches gets the screen as it is, not a replay of megabytes of output.
 */

import { Terminal as Screen } from "@xterm/headless";
import { SerializeAddon } from "@xterm/addon-serialize";
import { isBlank, typable } from "../shared/plain.ts";
import type { TerminalInfo } from "../shared/types.ts";

const SCROLLBACK = 5000;
/** Output is gathered this long before it goes out, so a redraw is one frame and not fifty. */
const GATHER_MS = 6;
/** Half a sentence that is this old doesn't hold up the news any more. */
const ABANDONED_MS = 3 * 60_000;
/** A program that never reads single keys, only lines, is taken to be ready once it was quiet for this long. */
const LINES_MS = 4000;
/** ICANON: the terminal still gathers whole lines, as it does before a program with a screen of its own has started. */
const GATHERS_LINES = 0o2;

export interface OpenOptions {
  id: string;
  argv: string[];
  title: string;
  kind: TerminalInfo["kind"];
  cwd?: string;
  env?: Record<string, string>;
  cols?: number;
  rows?: number;
}

export interface TerminalEvents {
  exit(terminal: Terminal): void;
  /** Output arrived; `solicited` when it is probably the echo of something typed. */
  activity(terminal: Terminal, solicited: boolean): void;
  /** The program rang the bell or sent a desktop notification. */
  attention(terminal: Terminal, message: string | undefined): void;
  /** The program said itself how it stands. */
  status?(terminal: Terminal, status: ProgramStatus): void;
}

/** What a program says of itself with OSC 7501, the Program Status Protocol. Pi does: "blocked" is a dialog that waits for somebody. */
export interface ProgramStatus {
  state: "idle" | "working" | "blocked" | "done" | "error" | "clear";
  message?: string;
}

type Listener = (data: Uint8Array) => void;

/**
 * What became of a text that was to be typed. "refused": nothing was written.
 * "half": the text was, but not its Enter, since that was refused by then.
 * "ended": the program isn't there any more. "stuck": it was typed before up to
 * its Enter, and it can't be told whether it still stands there, so nothing was
 * written now: typed again it could be there twice.
 */
export type Typed = "typed" | "refused" | "half" | "ended" | "stuck";

/** May this be written right now: the text, or the Enter after it? */
export type MayType = (what: "text" | "enter") => boolean;

/** Who has to know of the Enter that sends a text. Between these and the Enter nothing is waited for. */
export interface Enter {
  /** Right before it: from here on the text counts as sent. Unless it says no: then Enter isn't pressed. */
  before?(): boolean | void;
  /** It couldn't be written after all, so what `before` did is to be taken back. */
  failed?(): void;
  /** It is written. */
  after?(): void;
}

export class Terminal {
  readonly id: string;
  readonly kind: TerminalInfo["kind"];
  title: string;
  exitCode?: number;
  lastOutput = 0;
  /** Its process has ended, and `exit` was told. That can be a while after it was closed. */
  readonly gone: Promise<void>;
  private closed = false;

  private readonly screen: Screen;
  private readonly serializer = new SerializeAddon();
  private readonly listeners = new Set<Listener>();
  private readonly proc: Bun.Subprocess;
  private readonly pty: Bun.Terminal;
  private waiting: Uint8Array[] = [];
  private flushTimer?: Timer;
  private lastInput = 0;
  /** Characters typed since the last Enter, as far as one can tell. */
  private draft = 0;

  constructor(
    readonly n: number,
    options: OpenOptions,
    private readonly events: TerminalEvents,
  ) {
    this.id = options.id;
    this.kind = options.kind;
    this.title = options.title;
    this.program = (options.argv[0] === "bash" && options.argv[1] === "-c" ? options.argv[4] : options.argv[0])?.split("/").at(-1) ?? "";
    const cols = clamp(options.cols ?? 120, 20, 500);
    const rows = clamp(options.rows ?? 32, 5, 300);

    this.screen = new Screen({ cols, rows, scrollback: SCROLLBACK, allowProposedApi: true });
    this.screen.loadAddon(this.serializer as any);
    // Programs ask their terminal questions (cursor position, device
    // attributes) and some don't start without an answer. This screen is
    // always there, so it answers, and the browsers' copies keep quiet.
    this.screen.onData((data) => this.reply(data));
    for (const [code, color] of [[10, "e6/e6/e6"], [11, "10/12/16"]] as const) {
      this.screen.parser.registerOscHandler(code, (data) => {
        if (data !== "?") return false;
        const [r, g, b] = color.split("/");
        this.reply(`\x1b]${code};rgb:${r}${r}/${g}${g}/${b}${b}\x1b\\`);
        return true;
      });
    }
    this.screen.onBell(() => events.attention(this, undefined));
    this.screen.parser.registerOscHandler(9, (data) => {
      // OSC 9;4 is a progress bar, not a message.
      if (!/^\d+;/.test(data)) events.attention(this, data);
      return true;
    });
    this.screen.parser.registerOscHandler(777, (data) => {
      const [what, title, ...body] = data.split(";");
      if (what === "notify") events.attention(this, body.join(";") || title);
      return true;
    });

    // A program tells how it stands only to a terminal that says it wants to know, and the answer to that is the question itself.
    if (this.kind === "agent") this.screen.parser.registerOscHandler(7501, (data) => {
      const status = programStatus(data);
      if (data.startsWith("?")) this.reply("\x1b]7501;?\x1b\\");
      else if (status) events.status?.(this, status);
      return true;
    });

    this.proc = Bun.spawn(options.argv, {
      cwd: options.cwd ?? "/workspace",
      env: { ...options.env, TERM: "xterm-256color", COLORTERM: "truecolor" },
      terminal: {
        cols,
        rows,
        data: (_pty, data) => this.receive(data),
      },
    });
    this.pty = this.proc.terminal!;
    this.gone = this.proc.exited.then(async (code) => {
      this.exitCode = code;
      // What the program said last may still be on its way.
      await Bun.sleep(50);
      this.flush();
      events.exit(this);
    });
  }

  /** Can something still be typed to it? Not once it is closed, though its process may take a moment to end: see `gone`. */
  get running(): boolean {
    return this.exitCode === undefined && !this.closed;
  }

  /** Its name, even if a shell prepares something first. */
  readonly program: string;

  get pid(): number {
    return this.proc.pid;
  }

  info(): TerminalInfo {
    return { id: this.id, n: this.n, title: this.title, kind: this.kind, cols: this.screen.cols, rows: this.screen.rows, running: this.running, exitCode: this.exitCode };
  }

  write(data: Uint8Array | string): void {
    if (!this.running) return;
    this.lastInput = Date.now();
    this.pty.write(data);
  }

  /** The screen's own answer to a program. What is still read of its output after it was closed gets none. */
  private reply(data: string): void {
    if (this.running) this.pty.write(data);
  }

  /** What a person types, as opposed to what Mindhead does. */
  input(data: Uint8Array): void {
    // Not in between a text of Mindhead's and its Enter.
    if (this.typing) return void this.typing.then(() => this.input(data));
    this.draft = draftAfter(this.draft, Buffer.from(data).toString("utf8"));
    this.write(data);
  }

  /** Is somebody in the middle of writing something? After a while they've gone away. */
  get composing(): boolean {
    return this.draft > 0 && Date.now() - this.lastInput < ABANDONED_MS;
  }

  /** Do these keys send off something that was written? */
  submits(data: Uint8Array): boolean {
    const keys = Buffer.from(data).toString("utf8");
    return this.draft > 0 && keys.includes("\r") && draftAfter(this.draft, keys) === 0;
  }

  resize(cols: number, rows: number): void {
    cols = clamp(cols, 20, 500);
    rows = clamp(rows, 5, 300);
    if (cols === this.screen.cols && rows === this.screen.rows) return;
    this.lastInput = Date.now();
    this.screen.resize(cols, rows);
    if (this.running) this.pty.resize(cols, rows);
  }

  /**
   * The screen as it is now, and everything after it. The snapshot is handed
   * over and the subscription made between two chunks, in one go, so nothing
   * is lost, doubled or out of order.
   */
  attach(onSnapshot: (screen: { snapshot: string; cols: number; rows: number }) => void, listener: Listener): Promise<void> {
    return new Promise((resolve) => {
      this.flush();
      this.screen.write("", () => {
        onSnapshot({ snapshot: this.serializer.serialize({ scrollback: SCROLLBACK }), cols: this.screen.cols, rows: this.screen.rows });
        this.listeners.add(listener);
        resolve();
      });
    });
  }

  detach(listener: Listener): void {
    this.listeners.delete(listener);
  }

  /** The last lines as plain text, for agents that read each other. */
  async text(lines: number): Promise<string> {
    const all = await this.lines();
    while (all.length && !all.at(-1)!.text.trim()) all.pop();
    return all.slice(-lines).map((l) => l.text).join("\n");
  }

  /** Everything on the screen and in the scrollback as plain text, oldest first; a wrapped line is one line, which starts at its first row. */
  async lines(): Promise<{ at: number; text: string }[]> {
    await this.parsed();
    const buffer = this.screen.buffer.active;
    const out: { at: number; text: string }[] = [];
    for (let i = 0; i < buffer.length; i++) {
      const line = buffer.getLine(i);
      if (!line) continue;
      const text = line.translateToString(true);
      if (line.isWrapped && out.length) out[out.length - 1]!.text += text;
      else out.push({ at: i, text });
    }
    return out;
  }

  /** What is on the screen right now, without what scrolled away. */
  async visible(): Promise<string> {
    await this.parsed();
    const buffer = this.screen.buffer.active;
    return Array.from({ length: this.screen.rows }, (_, i) => buffer.getLine(buffer.baseY + i)?.translateToString(true) ?? "").join("\n");
  }

  private typing?: Promise<Typed>;
  /** The text whose Enter was refused or failed, for when it is typed again. */
  private half?: string;

  /**
   * Give a program text as if somebody pasted it, and press Enter. One at a
   * time, or two texts become one. A text with nothing in it isn't typed, or it
   * would be the Enter alone. `may` is asked right before each of the two is
   * written: there is a wait before both, and a prompt can come up in it.
   * `enter` hears of the Enter; a text with nothing in it has none. With `guess`,
   * a text whose Enter was refused before is typed again where it can't be told
   * whether it still stands there.
   */
  async type(text: string, submit: boolean, may?: MayType, enter?: Enter, guess = false): Promise<Typed> {
    if (isBlank(text)) return "typed";
    while (this.typing) await this.typing;
    this.typing = this.typeNow(text, submit, may, enter, guess).finally(() => { this.typing = undefined; });
    return this.typing;
  }

  private async typeNow(text: string, submit: boolean, may?: MayType, enter?: Enter, guess = false): Promise<Typed> {
    const clean = typable(text);
    // It was typed before, up to its Enter. If it still stands there, only that is missing. Where it is seen to be gone, because somebody cleared it or a prompt swallowed it, it goes in again. Without `may` somebody said to type it whatever is there, so it is also typed where nobody can tell.
    const before = submit && this.half === clean.trim();
    const stands = before && standing(await this.visible(), clean);
    await this.parsed();
    // From each check to what is written after it nothing is waited for.
    if (!this.running) return "ended";
    if (may && !may("text")) return "refused";
    if (may && before && stands === undefined && !guess) return "stuck";
    const paste = this.screen.modes.bracketedPasteMode;
    this.draft = 0;
    if (!stands) {
      this.half = undefined;
      if (!this.wrote(paste ? `\x1b[200~${clean}\x1b[201~` : clean.replaceAll("\n", " "))) return "ended";
      if (!submit) return "typed";
      // Programs that tell pasting from typing by timing need a moment.
      await Bun.sleep(paste ? 150 : 60);
      await this.parsed();
      if (!this.running) return "ended";
    }
    // Until its Enter is written, the text is half typed.
    this.half = clean.trim();
    if ((may && !may("enter")) || enter?.before?.() === false) return "half";
    if (!this.wrote("\r")) {
      enter?.failed?.();
      return "ended";
    }
    this.half = undefined;
    enter?.after?.();
    await Bun.sleep(paste ? 80 : 20);
    return "typed";
  }

  /** False if the terminal doesn't take it any more. */
  private wrote(data: string): boolean {
    try {
      this.write(data);
      return true;
    } catch { return false; }
  }

  /** Until the screen has read what came so far. A bell, or a program that says it is blocked, is only known then. */
  private async parsed(): Promise<void> {
    this.flush();
    await new Promise<void>((done) => this.screen.write("", done));
  }

  /**
   * Until the program has drawn something and gone quiet, or the time is up.
   * What a shell says before it starts the program, about a login for one, is
   * followed by quiet too. Typed then, Enter becomes a line feed on its way
   * through the terminal, and the text stays in the program's box, not sent.
   * So it counts only once the program reads keys and not lines.
   */
  async settled(quietMs = 900, maxMs = 25_000, linesMs = LINES_MS): Promise<void> {
    const deadline = Date.now() + maxMs;
    while (Date.now() < deadline && this.running) {
      const reads = !(this.pty.localFlags & GATHERS_LINES);
      if (this.lastOutput && Date.now() - this.lastOutput > (reads ? quietMs : Math.max(quietMs, linesMs))) return;
      await Bun.sleep(100);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.exitCode === undefined) {
      // The PTY's session leader is the program; closing hangs up on all of it.
      try { process.kill(-this.proc.pid, "SIGHUP"); } catch { /* already gone */ }
      setTimeout(() => this.exitCode === undefined && this.proc.kill("SIGKILL"), 2000);
    }
    this.pty.close();
  }

  private receive(data: Uint8Array): void {
    const now = Date.now();
    this.lastOutput = now;
    this.waiting.push(data.slice());
    this.flushTimer ??= setTimeout(() => this.flush(), GATHER_MS);
    this.events.activity(this, now - this.lastInput < 500);
  }

  private flush(): void {
    clearTimeout(this.flushTimer);
    this.flushTimer = undefined;
    if (!this.waiting.length) return;
    const chunk = this.waiting.length === 1 ? this.waiting[0]! : Buffer.concat(this.waiting);
    this.waiting = [];
    // Listeners hear of it once the screen has it, which is what keeps attach() exact.
    this.screen.write(chunk, () => {
      for (const listener of this.listeners) listener(chunk);
    });
  }
}

/** `state=blocked:app=pi:msg=<base64>`. The message is cut where it is shown. */
export function programStatus(data: string): ProgramStatus | undefined {
  const pairs = new Map(data.slice(0, 4000).split(":").map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)] as const));
  const state = ["idle", "working", "blocked", "done", "error", "clear"].find((s) => s === pairs.get("state")) as ProgramStatus["state"] | undefined;
  const message = Buffer.from(pairs.get("msg") ?? "", "base64").toString("utf8");
  return state && { state, ...(message ? { message } : {}) };
}

/** What a box has around a line of its text: its frame, and the marker it begins with. */
const bare = (line: string): string => line.replace(/^[\s│┃|>❯›»]+|[\s│┃|]+$/gu, "");

/**
 * Does a text that was typed still stand on the screen, unsent? Undefined
 * where that can't be told.
 *
 * Of a text with four letters or digits and more, the end is looked for, the
 * last 40 of them: only they count, since a box breaks lines and has a frame.
 * A shorter one could be there by chance, so it has to be all that a line of
 * the screen holds. A text that isn't seen is gone if it is one short line,
 * which a box shows as it is. A longer one may be folded into a few words by
 * its harness, and a short one that is part of a line may be what somebody
 * wrote on behind it: those nobody can tell.
 */
export function standing(screen: string, text: string): boolean | undefined {
  const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
  const [wanted, end] = [text.trim(), letters(text).slice(-40)];
  if (end.length >= 4) return letters(screen).includes(end) || (wanted.includes("\n") || wanted.length > 200 ? undefined : false);
  if (screen.split("\n").some((line) => bare(line) === wanted)) return true;
  return screen.includes(wanted) ? undefined : false;
}

/** The keys without what isn't text: arrows, mouse, focus and the terminal's own answers. What is pasted is text. */
const withoutSequences = (keys: string): string => keys.replace(/\x1b\[20[01]~/g, "").replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|O.|[\]PX^_][\s\S]*?(?:\x07|\x1b\\)|[\s\S])/g, "");

/** Could these keys answer a prompt? Moving around in it doesn't. */
export const answers = (keys: Uint8Array): boolean => withoutSequences(Buffer.from(keys).toString("utf8")) !== "";

/** How long what somebody is typing would be after these keys. Roughly: it only has to tell something from nothing. */
export function draftAfter(before: number, keys: string): number {
  const typed = withoutSequences(keys);
  if (keys.startsWith("\x1b[200~")) return before + typed.length;
  let length = before;
  for (const c of typed) {
    // Enter sends it; Esc, Ctrl+C and Ctrl+U throw it away.
    if (c === "\r" || c === "\x03" || c === "\x15" || c === "\x1b") length = 0;
    else if (c === "\x7f" || c === "\b") length = Math.max(0, length - 1);
    else if (c >= " ") length++;
  }
  return length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(value) || min));
}
