/**
 * What the supervisor sees of its agent, for the signals of shared/signals.ts:
 * since when it is silent, which command it is on, what it repeats, and what it
 * spends while the diff stays as it is. Only facts; what they mean is decided
 * where they are shown.
 *
 * The silence and the harness's status line come from its terminal. All else
 * comes from the harness's own record of the conversation, which
 * guest/activity.ts knows how to read. It is read from the start once, and after
 * that only what was added.
 */

import { closeSync, lstatSync, readSync } from "node:fs";
import { readsSteps, type ActivityEvent, type ToolCall } from "../shared/activity.ts";
import { withoutControls } from "../shared/plain.ts";
import { cut } from "../shared/quote.ts";
import type { Vitals } from "../shared/signals.ts";
import type { AgentState, RepoSummary } from "../shared/types.ts";
import { Session, sessionFiles, type Format } from "./activity.ts";
import { breaks, openFile } from "./files.ts";
import { hasStatusLine, statusLine } from "./status-line.ts";
import { MAX_FILE } from "./transcripts.ts";

/** What was repeated counts for this long. */
const LATELY_MS = 60 * 60_000;
/** Without a sign of life from the terminal, the record is looked at after this long at most. */
const ANYWAY_MS = 30_000;
/** What moves all the time, the last output and the tokens, is told this often at most. */
const STEADY_MS = 30_000;
/**
 * The harness's status line is different every second, for the time and the tokens
 * in it. It goes along whenever something else is told, which is every STEADY_MS at
 * the latest while the agent works. Only other words in it, like the next todo, are
 * a reason of their own to tell something, and that this often at most.
 */
const STATUS_MS = 10_000;
/** So much of a record is read in one go. A line that is longer is passed over: to parse it would hold up the terminals. */
const CHUNK = 1024 * 1024;
/** Far more than an agent does in an hour, or leaves open at once. */
const MAX_RUNS = 2000;
const MAX_OPEN = 200;
const MAX_TEXT = 500;
/** So much before the place where a record was read to tells whether it is still the same one. */
const MARK = 256;

type Call = ActivityEvent & ToolCall;
interface Seen { key: string; text: string; at: number; ms?: number }
interface Command { text: string; key: string; since: number }

/** What one conversation's record says, given line by line, oldest first. No clock in here. */
export class Conversation {
  /** Unknown if the record says nothing of it, or if its beginning wasn't read. */
  tokens?: number;
  /** When the first thing happened that was read. */
  began?: number;
  private readonly session: Session;
  /** Calls that have no result yet. */
  private open: Call[] = [];
  /** Commands of Codex that went on after their call had answered. It asks for the rest with calls of their own. */
  private readonly going = new Map<string, Command>();
  private runs: Seen[] = [];
  private failures: Seen[] = [];
  /** The last answer and what of it is counted: Claude Code writes a line for each part of an answer, all with its usage. */
  private answer?: { id: string; tokens: number };
  /** Codex's own sum. */
  private sum?: number;
  private spent = 0;

  /** `whole`: it is read from its beginning. `changedAt`: when the diff last changed. */
  constructor(id: string, private readonly format: Format, private readonly whole = true, private changedAt?: number) {
    this.session = new Session(id, format, MAX_OPEN);
    if (whole && format === "claude") this.tokens = 0;
  }

  /** It belongs to a helper that the agent started, and not to the agent. */
  get helper(): boolean {
    return this.session.helper;
  }

  line(text: string, offset: number): void {
    this.session.line(text, offset);
    if (this.helper) return;
    for (const e of this.session.events.splice(0)) {
      this.began ??= e.at;
      // What was open when a turn began or ended was broken off, and nobody writes that down.
      if (e.kind === "turn-start" || e.kind === "turn-end") this.open = [];
      else if (e.kind === "tool") this.open.push(e);
    }
    const done = this.open.filter((c) => c.ok !== undefined);
    if (done.length) this.open = this.open.filter((c) => c.ok === undefined);
    if (this.open.length > MAX_OPEN) this.open = this.open.slice(-MAX_OPEN);
    for (const call of done) this.finished(call);
    this.count(text);
  }

  /** A line was too long to read. It may have been the result of anything that is open, so nobody knows whether that still runs. */
  skipped(): void {
    this.open = [];
  }

  /** The diff is different now. What was spent before that led to it. */
  changed(at: number): void {
    this.changedAt = at;
    this.spent = 0;
  }

  /** What it waits for, if that began after `after`: the harness that waited for anything older is gone. */
  command(after = 0): Vitals["command"] {
    const waits = this.open.flatMap((c) => this.commandOf(c) ?? []).filter((c) => c.since >= after);
    const oldest = waits.sort((a, b) => a.since - b.since)[0];
    return oldest && { text: oldest.text, since: oldest.since };
  }

  repeats(now: number): Vitals["repeats"] {
    this.runs = lately(this.runs, now);
    // A round costs the model a while, too, so a run counts as a minute at least.
    // By number alone, a few "git status" would hide three runs of a long test suite.
    const weight = (runs: Seen[]) => (runs.length > 2 ? 1e12 : 0) + runs.length * Math.max(60_000, typical(runs) ?? 0);
    const runs = most(this.runs, weight);
    return runs && { text: runs.at(-1)!.text, times: runs.length, ms: typical(runs), first: runs[0]!.at, last: runs.at(-1)!.at };
  }

  errors(now: number): Vitals["errors"] {
    this.failures = lately(this.failures, now);
    const same = most(this.failures, (list) => list.length);
    return same && { text: same.at(-1)!.text, times: same.length, first: same[0]!.at, last: same.at(-1)!.at };
  }

  get stalled(): Vitals["stalled"] {
    const since = this.changedAt ?? this.began;
    return since === undefined || (this.tokens === undefined && !this.answer) ? undefined : { tokens: this.spent, since };
  }

  private finished(call: Call): void {
    const output = said(call.output ?? "");
    // Somebody said no, or it was never run.
    if (/^(?:The user doesn't want to|\[Request interrupted|Cancelled: parallel tool call)/.test(output)) return;
    const at = call.updatedAt ?? call.at;
    const command = this.commandOf(call);
    const asked = sessionOf(call);
    const still = this.format === "codex" && call.tool === "command" ? /^Process running with session ID (\S+)$/m.exec((call.output ?? "").split(/^Output:$/m)[0]!)?.[1] : undefined;
    if (still) {
      if (command) this.going.set(still, command);
      if (this.going.size > MAX_OPEN) this.going.delete(this.going.keys().next().value!);
      return;
    }
    if (asked) this.going.delete(asked);
    if (command) this.runs.push({ key: command.key, text: command.text, at, ms: asked ? Math.max(0, at - command.since) : call.ms });
    if (this.runs.length > MAX_RUNS) this.runs.shift();
    const error = call.ok === false ? excerpt(output) : undefined;
    if (error) this.failures.push({ ...error, at });
    if (this.failures.length > MAX_RUNS) this.failures.shift();
  }

  /** The command that a call runs, or the one whose rest it asks for. None that goes on in the background: the agent doesn't wait for it. */
  private commandOf(call: Call): Command | undefined {
    if (call.tool !== "command") return undefined;
    const asked = sessionOf(call);
    if (asked) return this.going.get(asked);
    const args = argsOf(call);
    if (args?.run_in_background === true || args?.mode === "async") return undefined;
    // A tool can also take a script as it is. A long command's arguments are cut off, and then its title has to do.
    const given = args ? args.command ?? args.cmd : call.title !== call.name ? call.title : call.input;
    const whole = (Array.isArray(given) ? given.join(" ") : typeof given === "string" ? given : "").replace(/\s+/g, " ").trim();
    return whole ? { text: cut(whole, MAX_TEXT), key: hash(args ? whole : call.input), since: call.at } : undefined;
  }

  /** What a line says was spent; see shared/cache.ts for the fields. */
  private count(text: string): void {
    // Most lines say nothing of it, and some are long.
    if (!(this.format === "claude" ? text.includes('"usage"') : this.format === "codex" && text.includes('"token_count"'))) return;
    let row: any;
    try { row = JSON.parse(text); } catch { return; }
    const at = Date.parse(row?.timestamp);
    if (!Number.isFinite(at)) return;
    this.began ??= at;
    let more = 0;
    if (this.format === "claude") {
      const usage = row.message?.usage;
      // A helper's requests are kept elsewhere by newer versions, so they are left out here, too.
      if (row.type !== "assistant" || row.isSidechain === true || !usage) return;
      const tokens = number(usage.input_tokens) + number(usage.cache_creation_input_tokens) + number(usage.output_tokens);
      const id = String(row.message.id ?? row.uuid ?? at);
      const before = this.answer?.id === id ? this.answer.tokens : 0;
      this.answer = { id, tokens: Math.max(before, tokens) };
      more = this.answer.tokens - before;
      if (this.tokens !== undefined) this.tokens += more;
    } else {
      const total = row.type === "event_msg" && row.payload?.type === "token_count" ? row.payload.info?.total_token_usage : undefined;
      if (!total) return;
      // The same sum can come again, with news about the plan's limits.
      const sum = Math.max(0, number(total.input_tokens) - number(total.cached_input_tokens)) + number(total.output_tokens);
      if (this.sum === undefined) more = this.whole ? sum : 0;
      else more = sum >= this.sum ? sum - this.sum : sum;
      this.tokens = this.sum === undefined ? sum : this.tokens! + more;
      this.sum = sum;
    }
    if (this.changedAt === undefined || at > this.changedAt) this.spent += more;
  }
}

interface Agent { harness: string; at: number; running: boolean; /** What is on its terminal's screen, as plain text. */ screen?: () => Promise<string> }

interface Reading {
  file: string;
  ino: number;
  /** Where the next line begins, and how large the file was. */
  next: number;
  size: number;
  mtime: number;
  /** The last bytes before `next`. A file can be written anew and be as long as before, even with the inode of the old one. */
  mark: Buffer;
  /** What comes next is the rest of a line whose beginning wasn't read. */
  torn: boolean;
  of: Conversation;
}

/** The agent's vitals, kept up to date and told when there is something new in them. */
export class AgentVitals {
  private agent?: Agent;
  private state: AgentState = "none";
  /** Since when silence counts; see Vitals. */
  private output?: number;
  /** The harness's status line, as it was last seen while the agent worked. */
  private line?: Vitals["status"];
  private diff?: { empty: boolean; rev?: string };
  private changedAt?: number;
  private reading?: Reading;
  /** One that is read for the first time. */
  private starting?: Conversation;
  private readonly helpers = new Set<string>();
  private stirred = true;
  private looking = false;
  private lookedAt = 0;
  private told = { at: 0, all: "", steps: "", words: "" };

  constructor(private readonly home: string, private readonly tell: (vitals: Vitals) => void, private readonly clock = Date.now) {}

  /** The agent's harness was started, by the name of its program. */
  launched(harness: string, screen?: () => Promise<string>): void {
    this.agent = { harness, at: this.clock(), running: true, screen };
    this.state = "starting";
    this.reading = this.output = this.line = undefined;
    this.stirred = true;
    this.told = { at: 0, all: "", steps: "", words: "" };
  }

  exited(): void {
    if (this.agent) this.agent.running = false;
    this.line = undefined;
    this.stirred = true;
  }

  /** Its terminal put something out; `solicited` when that is probably the echo of something typed. */
  activity(solicited: boolean): void {
    this.stirred = true;
    if (!solicited) this.output = this.clock();
  }

  /** What the agent is doing, whenever that may be different. Tell this before the state itself, so that nobody sees the new state with the silence of the old one. */
  status(state: AgentState): void {
    const before = this.state;
    this.state = state;
    if (state !== "working") this.line = undefined;
    if (state !== before && (state === "working" || before === "waiting")) this.listen();
  }

  /** It was given a prompt. */
  prompted(): void {
    this.listen();
  }

  /** From here on it can be expected to say something. */
  private listen(): void {
    if (!this.agent?.running) return;
    this.output = this.clock();
    this.send(this.now()!);
  }

  /** What the repository looks like, whenever that is different. */
  changed(s: RepoSummary): void {
    const now = { empty: !s.files && !s.ahead, rev: s.rev };
    const before = this.diff;
    this.diff = now;
    // There was never a change, and catching up with the origin isn't one.
    if (now.empty && (before?.empty ?? true)) return;
    if (before && before.rev === now.rev) return;
    // The first time that this is known, it may have been like that for long. Nobody can tell, so it counts from here.
    this.changedAt = this.clock();
    for (const of of [this.reading?.of, this.starting]) of?.changed(this.changedAt);
    // Right away: whoever sees the new diff must not go by the tokens that led to it.
    const vitals = this.now();
    if (vitals) this.send(vitals);
  }

  /** As far as it is known now. Nothing before there is an agent. */
  now(): Vitals | undefined {
    const { agent, output } = this;
    if (!agent) return undefined;
    const at = this.clock();
    const of = this.reading?.of;
    return {
      at, output,
      command: agent.running ? of?.command(agent.at) : undefined,
      status: this.line,
      repeats: of?.repeats(at),
      errors: of?.errors(at),
      tokens: of?.tokens,
      // Without a word about the repository nobody knows whether it changed.
      stalled: this.diff && of?.stalled,
    };
  }

  /** Every few seconds. Reads the record only if there is a reason to, and tells only what is new. */
  async look(): Promise<void> {
    const { agent } = this;
    if (!agent || this.looking) return;
    if (readsSteps(agent.harness) && (this.stirred || this.clock() - this.lookedAt >= ANYWAY_MS)) {
      this.looking = true;
      this.stirred = false;
      this.lookedAt = this.clock();
      try {
        const reading = await this.read(agent);
        // Also when there is none any more: what a record said that is gone holds no longer.
        if (this.agent === agent) this.reading = reading;
      } catch {
        // The agent can do anything to its record. The next look tries again, from the start.
        if (this.agent === agent) this.reading = undefined;
        this.stirred = true;
      } finally {
        this.looking = false;
      }
      if (this.agent !== agent) return;
    }
    await this.see(agent);
    if (this.agent !== agent) return;
    const now = this.now()!;
    const { all, steps, words } = facts(now);
    const wait = steps !== this.told.steps ? 0 : words !== this.told.words ? STATUS_MS : STEADY_MS;
    if (all === this.told.all || now.at - this.told.at < wait) return;
    this.send(now);
  }

  /** Reads the status line. Only while it works: what looks like one on the screen of an agent that doesn't is an old one. */
  private async see(agent: Agent): Promise<void> {
    if (this.state !== "working" || !agent.screen || !hasStatusLine(agent.harness)) return;
    const text = statusLine(agent.harness, await agent.screen().catch(() => ""));
    // It may have stopped, or been started over, in the meantime.
    if (this.agent === agent && this.state === "working") this.line = text ? { text, at: this.clock() } : undefined;
  }

  private send(vitals: Vitals): void {
    this.told = { at: vitals.at, ...facts(vitals) };
    this.tell(vitals);
  }

  /** The conversation that was written to last is the agent's, if that was since the harness started. None if there is no such record. */
  private async read(agent: Agent): Promise<Reading | undefined> {
    const files = (await sessionFiles(this.home, agent.harness)).filter((f) => !this.helpers.has(f.file));
    const rest = breaks();
    for (const { file, kind } of files) {
      const { mtimeMs, size, ino } = lstatSync(file);
      if (mtimeMs < agent.at) return undefined;
      const known = this.reading;
      const same = known?.file === file && known.ino === ino && size >= known.size;
      if (same && size === known.size && mtimeMs === known.mtime) return known;
      const goesOn = same && size - known.next <= MAX_FILE && marked(known);
      const from = goesOn ? known.next : Math.max(0, size - MAX_FILE);
      const reading: Reading = goesOn ? known : { file, ino, next: from, size: -1, mtime: 0, mark: Buffer.alloc(0), torn: from > 0, of: new Conversation(Bun.hash(file).toString(16), kind, from === 0, this.changedAt) };
      this.starting = goesOn ? undefined : reading.of;
      try {
        await this.lines(reading, size, rest);
      } finally {
        this.starting = undefined;
      }
      if (this.agent !== agent) return undefined;
      if (reading.of.helper) {
        this.helpers.add(file);
        continue;
      }
      reading.mtime = mtimeMs;
      return reading;
    }
    return undefined;
  }

  /** Reads up to `to`, or until it turns out to be a helper's. The last line stays for the next time if it isn't finished. */
  private async lines(reading: Reading, to: number, rest: ReturnType<typeof breaks>): Promise<void> {
    const { fd, ino } = openFile(reading.file);
    try {
      if (ino !== reading.ino) throw new Error("file changed");
      while (reading.next < to && !reading.of.helper) {
        const buffer = Buffer.alloc(Math.min(CHUNK, to - reading.next));
        if (readSync(fd, buffer, 0, buffer.length, reading.next) !== buffer.length) throw new Error("file changed");
        let i = 0;
        for (let nl = buffer.indexOf(10); nl >= 0 && !reading.of.helper; nl = buffer.indexOf(10, i)) {
          const at = reading.next + i;
          if (!reading.torn) reading.of.line(buffer.toString("utf8", i, nl), at);
          reading.torn = false;
          i = nl + 1;
          const pause = rest();
          if (pause) await pause;
        }
        if (!i) {
          if (buffer.length < CHUNK) break;
          // Its end, whenever that comes, is passed over like the rest of a line whose beginning wasn't read.
          if (!reading.torn) reading.of.skipped();
          reading.torn = true;
          i = buffer.length;
        }
        reading.next += i;
        reading.mark = Buffer.concat([reading.mark, buffer.subarray(Math.max(0, i - MARK), i)]).subarray(-MARK);
        const pause = rest();
        if (pause) await pause;
      }
      reading.size = to;
    } finally {
      closeSync(fd);
    }
  }
}

/** Is what was read of it still there? */
function marked({ file, ino, next, mark }: Reading): boolean {
  const opened = openFile(file);
  try {
    const now = Buffer.alloc(mark.length);
    return opened.ino === ino && readSync(opened.fd, now, 0, now.length, next - now.length) === now.length && now.equals(mark);
  } finally {
    closeSync(opened.fd);
  }
}

/** What tells whether there is something new: in all of it, in what doesn't move all the time, and in the words of the status line. */
const facts = (vitals: Vitals) => ({ words: words(vitals.status?.text), all: JSON.stringify({ ...vitals, at: 0, status: words(vitals.status?.text) }), steps: JSON.stringify([vitals.command, vitals.repeats, vitals.errors]) });
/** Without the time and the tokens. An arrow shows which way the tokens go, and turns now and then. */
const words = (status = "") => status.replace(/ \([^()]*\)$/, "");
const number = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
const hash = (text: string) => Bun.hash(text).toString(36);
const lately = (list: Seen[], now: number) => list.filter((s) => s.at >= now - LATELY_MS);

/** The one that has most of what `weight` measures, of those that came more than once. */
function most(list: Seen[], weight: (same: Seen[]) => number): Seen[] | undefined {
  return [...Map.groupBy(list, (s) => s.key).values()].filter((same) => same.length > 1).sort((a, b) => weight(b) - weight(a))[0];
}

/** The one in the middle. */
function typical(runs: Seen[]): number | undefined {
  const all = runs.flatMap((r) => r.ms ?? []).sort((a, b) => a - b);
  return all[all.length >> 1];
}

function argsOf(call: Call): Record<string, unknown> | undefined {
  try {
    const args = JSON.parse(call.input);
    return args && typeof args === "object" ? args : undefined;
  } catch {
    return undefined;
  }
}

/** Which of Codex's running commands a call is about, if it doesn't run one of its own. */
function sessionOf(call: Call): string | undefined {
  if (call.name !== "write_stdin") return undefined;
  const id = argsOf(call)?.session_id;
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
}

/** What a tool answered, without what the harness puts around it. */
function said(output: string): string {
  try {
    const { output: inner } = JSON.parse(output);
    if (typeof inner === "string") output = inner;
  } catch { /* As it is, then. */ }
  return withoutControls(output.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, ""))
    .replace(/<\/?tool_use_error>/g, "")
    .replace(/^(?:Exit code:? -?\d+|Process exited with code -?\d+|(?:Chunk ID|Wall time|Original token count|Total output lines): .*|Output:)$/gm, "")
    .trim();
}

/** What is different each time though the error is the same: times, how long something took, temporary files, addresses, and where in a file it is while that file is edited. */
const VARIES: [RegExp, string][] = [
  [/\b\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:[.,]\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?/g, "…"],
  [/\b\d{1,2}:\d\d:\d\d(?:[.,]\d+)?\b/g, "…"],
  [/(?:\/home\/agent\/\.tmp|\/var\/folders|\/var\/tmp|(?<![\w.~-])\/tmp)\/[^\s'"`:,()]+/g, "/tmp/…"],
  [/\b(?:0x[0-9a-f]{6,}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\b/gi, "…"],
  [/(\.[a-z]\w*)(?::\d+(?::\d+)?|\(\d+(?:,\s?\d+)?\))/gi, "$1"],
  [/\bline \d+(?:,? col(?:umn)? \d+)?/gi, "line …"],
  [/\b\d+(?:\.\d+)?\s?(?:ms|µs|us|ns|s|secs?|seconds?|m|mins?|minutes?|h|hours?)\b(?:\s\d+(?:\.\d+)?s\b)?/g, "…"],
];
const LOOKS_WRONG = /error|fail|exception|panic|fatal|cannot|can't|could ?n[o']t|not found|no such|denied|refused|undefined|unable|timed? ?out|✗|✘/i;

/** The lines that say what went wrong, or the last ones if none looks like it. Nothing if it said nothing: a search that finds nothing fails, too. */
function excerpt(output: string): { key: string; text: string } | undefined {
  for (const [what, by] of VARIES) output = output.replace(what, by);
  const lines = output.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const wrong = lines.filter((l) => LOOKS_WRONG.test(l) && !/\b0 (?:errors?|fail)/i.test(l)).slice(0, 6);
  const all = (wrong.length ? wrong : lines.slice(-3)).join(" · ");
  return all ? { key: hash(all), text: cut(all, MAX_TEXT) } : undefined;
}
