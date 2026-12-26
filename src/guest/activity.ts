import { closeSync, lstatSync, readSync } from "node:fs";
import { eventId, page, readsSteps, type ActivityEvent, type ActivityPage, type ActivityQuery, type ToolCall, type ToolKind } from "../shared/activity.ts";
import { breaks, findFiles, openFile } from "./files.ts";
import { claudeLine, codexLine, MAX_FILE, transcriptFiles } from "./transcripts.ts";

const str = (x: unknown) => typeof x === "string" ? x : "";
function parse(x: string) {
  try { return JSON.parse(x); } catch { return undefined; }
}
function show(x: any): string {
  try {
    if (Array.isArray(x)) return x.map(b => str(b?.text)).join("\n").slice(0, 8000);
    return (typeof x === "string" ? x : JSON.stringify(x ?? {})).slice(0, 8000);
  } catch { return ""; }
}

function category(name: string): ToolKind {
  if (/bash|^exec$|exec_command|shell|write_stdin|run_command/i.test(name)) return "command";
  if (/^read|view_file/i.test(name)) return "read";
  if (/edit|write|patch|create_file|replace/i.test(name)) return "edit";
  if (/web|fetch|browse/i.test(name)) return "web";
  if (/grep|glob|search|find|^ls$/i.test(name)) return "search";
  if (/agent|^task$/i.test(name)) return "helper";
  if (/todo|plan|task(create|update)/i.test(name)) return "plan";
  return "other";
}

function edit(call: ToolCall, args: any, raw: string) {
  const patch = str(args.patch) || str(args.input) || raw;
  const path = /^\*\*\* (?:Update|Add|Delete) File: (.+)$/m.exec(patch)?.[1];
  let lines: string[];
  if (path) {
    call.title = path.slice(0, 300);
    lines = patch.split("\n");
  } else {
    const old = args.old_string ?? args.oldText ?? args.old_str;
    const next = args.new_string ?? args.newText ?? args.new_str ?? args.content;
    if (typeof next !== "string") return;
    const mark = (s: string, sign: string) => s ? s.replace(/\n$/, "").split("\n").map(l => sign + l) : [];
    lines = [...mark(str(old), "-"), ...mark(next, "+")];
  }
  call.added = lines.filter(l => l.startsWith("+")).length;
  call.removed = lines.filter(l => l.startsWith("-")).length;
  call.diff = lines.join("\n").slice(0, 4000);
}

export type Format = "claude" | "codex" | "pi" | "copilot";
type Call = ActivityEvent & ToolCall;

/** State belongs to one file. Parallel calls can finish in any order. */
export class Session {
  events: ActivityEvent[] = [];
  private calls = new Map<string, Call>();
  private started?: number;
  /** It is a helper's that the agent started, and nothing of it is kept. */
  helper = false;
  private last?: { kind: string; text: string; at: number; source: string };

  /** `maxCalls`: how many calls without a result are kept, the newest ones. Whoever reads a part of a file has its size for a limit; one that is kept for as long as a conversation goes on needs this. */
  constructor(readonly session: string, readonly format: Format, private readonly maxCalls = Infinity) {}

  line(line: string, offset: number, thinking = false) {
    if (this.helper) return;
    const r = parse(line);
    if (r?.type === "session_meta" && r.payload?.source?.subagent) {
      this.helper = true;
      return;
    }
    const at = Date.parse(str(r?.timestamp));
    if (!Number.isFinite(at) || at < 0 || r.isSidechain) return;
    let i = 0;
    const base = () => ({ session: this.session, at, id: eventId(at, `g:${this.session}:${String(offset).padStart(16, "0")}:${String(i++).padStart(6, "0")}`) });
    const start = () => {
      this.started = at;
      this.events.push({ ...base(), kind: "turn-start" });
    };
    const end = (ms?: number) => {
      this.events.push({ ...base(), kind: "turn-end", ms: typeof ms === "number" ? ms : this.started === undefined ? undefined : Math.max(0, at - this.started) });
      this.started = undefined;
    };
    const message = (kind: "person" | "agent", text: string) => {
      if (!text.trim()) return;
      text = text.trim().slice(0, 12000);
      const last = this.last;
      if (last && this.format === "codex" && last.source !== r.type && last.kind === kind && last.text === text && Math.abs(at - last.at) < 60000) {
        this.last = undefined;
        return;
      }
      this.last = { kind, text, at, source: r.type };
      if (kind === "person" && (this.format === "claude" || this.format === "pi")) start();
      this.events.push({ ...base(), kind, text });
    };
    const think = (s: string) => {
      const position = base();
      if (thinking && s) this.events.push({ ...position, kind: "thinking", length: s.length });
    };
    const call = (id: unknown, name: unknown, input: any) => {
      if (!str(name)) return;
      const args = (typeof input === "string" ? parse(input) : input) ?? {};
      const title = [args.command, args.cmd, args.file_path, args.path, args.pattern, args.query, args.url, args.description, args.message, args.prompt, name].map(str).find(Boolean)!;
      const c: Call = { ...base(), kind: "tool", name: str(name).slice(0, 128), tool: category(str(name)), title: title.replace(/\s+/g, " ").slice(0, 300), input: show(input) };
      if (c.tool === "edit") edit(c, args, str(input));
      if (str(id)) this.calls.set(str(id).slice(0, 256), c);
      if (this.calls.size > this.maxCalls) this.calls.delete(this.calls.keys().next().value!);
      this.events.push(c);
    };
    const result = (id: unknown, output: unknown, failed = false) => {
      const key = str(id).slice(0, 256);
      const c = this.calls.get(key);
      if (!c) return;
      this.calls.delete(key);
      c.output = show(output);
      const metadata = parse(c.output)?.metadata;
      c.ok = !failed && !/^(?:Process exited with code|Exit code:) -?[1-9]/im.test(c.output) && !metadata?.exit_code;
      const seconds = metadata?.duration_seconds ?? /^Wall time: ([0-9.]+) seconds/m.exec(c.output)?.[1];
      c.ms = Number.isFinite(Number(seconds)) ? Math.max(0, Math.round(Number(seconds) * 1000)) : Math.max(0, at - c.at);
      c.updatedAt = Math.max(at, c.at + 1);
    };

    if (this.format === "codex") {
      const p = r.payload;
      if (!p) return;
      if (r.type === "event_msg") {
        if (p.type === "task_started" || p.type === "turn_started") start();
        if (["task_complete", "turn_complete", "turn_aborted"].includes(p.type)) end(p.duration_ms);
        if (thinking && p.type === "agent_reasoning") think(str(p.text));
      } else if (r.type === "response_item") {
        if (p.type === "reasoning" && thinking && Array.isArray(p.summary)) think(p.summary.map((b: any) => str(b?.text)).join(""));
        if (p.type === "function_call" || p.type === "custom_tool_call") call(p.call_id, p.name, p.arguments ?? p.input);
        if (p.type === "function_call_output" || p.type === "custom_tool_call_output") result(p.call_id, p.output, p.status === "failed");
        if (p.type === "web_search_call") {
          call(p.id, "web_search", p.action);
          if (p.status) result(p.id, "", p.status === "failed");
        }
      }
      if (["message", "user_message", "agent_message"].includes(p.type)) {
        const m = codexLine(line);
        if (m) message(m.by, m.text);
      }
      return;
    }
    if (this.format === "copilot") {
      const d = r.data ?? {};
      switch (r.type) {
        case "user.message": return message("person", str(d.content));
        case "assistant.message": return message("agent", str(d.content));
        case "assistant.turn_start": return start();
        case "assistant.turn_end": return end();
        case "tool.execution_start": return call(d.toolCallId, d.toolName, d.arguments);
        case "tool.execution_complete": return result(d.toolCallId, d.result?.content ?? d.error?.message, d.success === false);
      }
      return;
    }
    if (r.type === "system" && r.subtype === "turn_duration") return end(r.durationMs);
    const m = r.message;
    if (!m || r.isMeta) return;
    const role = this.format === "pi" ? m.role : r.type;
    if (role === "toolResult") return result(m.toolCallId, m.content, m.isError);
    if (role === "user") {
      const text = this.format === "pi" ? show(m.content) : claudeLine(line)?.text;
      if (text) message("person", text);
    }
    if (role !== "user" && role !== "assistant") return;
    if (role === "assistant" && typeof m.content === "string") message("agent", m.content);
    if (Array.isArray(m.content)) for (const b of m.content) {
      if (role === "user" && b?.type === "tool_result") result(b.tool_use_id, b.content, b.is_error);
      if (role !== "assistant") continue;
      switch (b?.type) {
        case "text": message("agent", str(b.text)); break;
        case "thinking": think(str(b.thinking)); break;
        case "toolCall":
        case "tool_use": call(b.id, b.name, b.input ?? b.arguments); break;
      }
    }
    if (this.format === "pi" && m.stopReason === "stop") end();
  }
}

/** Tell the controller about a failed session even when another supplied the page. */
type Reading = ActivityPage & { sessionFailed?: true };
type Query = Omit<ActivityQuery, "id"> & { harness: string };
const WINDOW = 1024 * 1024;

/** The harness's records of its conversations, the one written to last first. */
export async function sessionFiles(home: string, harness: string): Promise<{ file: string; kind: Format }[]> {
  if (harness === "claude" || harness === "codex")
    return (await transcriptFiles(home)).filter(f => f.kind === harness && !f.file.includes("/subagents/"));
  // Gemini and Qwen have other chat formats. OpenCode and Crush use
  // databases. Leave coverage at messages until we can read those reliably.
  if (harness !== "pi" && harness !== "copilot") return [];
  const found = harness === "pi" ? await findFiles(home, ".pi/agent/sessions", name => name.endsWith(".jsonl"))
    : await findFiles(home, ".copilot/session-state", name => name === "events.jsonl");
  return found.map(({ file }) => ({ file, kind: harness }));
}

interface Tail {
  session: Session;
  ino: number;
  from: number;
  next: number;
  size: number;
  thinking: boolean;
}

/** Keep the live end parsed. A page in the past can seek by the byte position in
 * its first id, with some overlap for results that arrived after the page. */
export class ActivityReader {
  private tails = new Map<string, Tail>();
  // Controller events can also start a page. Remember a few nearby positions
  // so a checkpoint between two messages doesn't send us back to EOF.
  private positions = new Map<string, { at: number; pos: number }[]>();

  private last: Promise<unknown> = Promise.resolve();

  constructor(private home: string) {}

  /** One after the other: they share what is parsed, and each stops now and then for the terminals. */
  list(p: Query): Promise<Reading> {
    const answer = this.last.then(() => this.look(p));
    this.last = answer.catch(() => {});
    return answer;
  }

  private async look(p: Query): Promise<Reading> {
    if (!readsSteps(p.harness)) return { ...page([], p, "messages"), why: "harness" };
    const rest = breaks();
    let failed = false;
    let limited = false;
    let budget = MAX_FILE;
    const all: ActivityEvent[] = [];
    let full = false;
    let partial = false;
    const before = typeof p.before === "string" ? p.before.split(":") : [];
    const sessions = await sessionFiles(this.home, p.harness);
    for (const { file, kind } of sessions) {
      if (budget <= 0) { partial = true; break; }
      await rest();
      try {
        const { size, ino } = lstatSync(file);
        const id = Bun.hash(file).toString(16);
        const thinking = p.thinking === true;
        const cached = this.tails.get(file);
        const valid = cached && cached.ino === ino && size >= cached.size && cached.thinking === thinking;
        const anchors = this.positions.get(id) ?? [];
        const boundary = typeof p.before === "number" ? p.before : Number(before[0]);
        const pos = before[2] === id ? Number(before[3]) :
          anchors.find(a => a.at >= boundary)?.pos ?? NaN;
        const older = Number.isSafeInteger(pos) && pos >= 0 && pos < size - WINDOW / 2;
        const to = older ? pos + WINDOW / 2 : size;
        let tail = !older && valid && size - cached.size <= WINDOW && (size - cached.from <= 2 * WINDOW || cached.session.events.length <= 200) ? cached : undefined;
        let span = WINDOW;
        while (true) {
          if (!tail) {
            const from = Math.max(0, to - Math.min(span, budget));
            tail = { session: new Session(id, kind), ino, from, next: from, size: -1, thinking };
          }
          if (tail.size !== to) {
            const length = to - tail.next;
            if (length > budget) { partial = true; break; }
            budget -= length;
            await this.read(file, tail, to, rest);
          }
          const matches = page(tail.session.events, p, "full");
          // A sparse tail (often a single large tool output) may have no
          // messages. Grow backwards, still within the per-request budget.
          if (!p.cursor && !matches.more && tail.from > 0 && budget > to - tail.from && span < 8 * WINDOW) {
            span = Math.max(span, to - tail.from) * 2;
            tail = undefined;
            continue;
          }
          full ||= tail.session.events.length > 0;
          limited ||= tail.from > 0;
          all.push(...matches.events);
          partial ||= matches.more || (!p.cursor && tail.from > 0);
          if (matches.events.length) {
            const first = matches.events[0]!;
            if (!anchors.some(a => a.at === first.at)) {
              anchors.push({ at: first.at, pos: Number(first.id.split(":")[3]) });
              anchors.sort((a, b) => a.at - b.at);
              this.positions.set(id, anchors.slice(0, 256));
              if (this.positions.size > 64) this.positions.delete(this.positions.keys().next().value!);
            }
          }
          if (!older && (to - tail.from <= 2 * WINDOW || tail.session.events.length <= 200)) {
            this.tails.delete(file);
            this.tails.set(file, tail);
            if (this.tails.size > 8) this.tails.delete(this.tails.keys().next().value!);
          }
          break;
        }
      } catch { failed = true; }
    }
    const answer = page(all, p, full ? "full" : "messages");
    // A limit without a single event gives us no position to page from.
    if (!full) answer.why = failed ? "error" : partial || limited ? "limit" : "nothing-yet";
    else {
      answer.more ||= partial;
      if (failed) return { ...answer, sessionFailed: true };
    }
    return answer;
  }

  private async read(file: string, tail: Tail, to: number, rest: ReturnType<typeof breaks>) {
    // Include the preceding byte so that a complete first line is kept.
    const from = Math.max(0, tail.next - 1);
    const buffer = Buffer.alloc(to - from);
    const { fd, ino } = openFile(file);
    try {
      if (ino !== tail.ino || readSync(fd, buffer, 0, buffer.length, from) !== buffer.length) throw new Error("file changed");
    } finally { closeSync(fd); }
    let i = tail.next === 0 ? 0 : buffer.indexOf(10) + 1;
    if (!i && tail.next !== 0) { tail.size = to; return; }
    while (i < buffer.length) {
      const pause = rest();
      if (pause) await pause;
      const nl = buffer.indexOf(10, i);
      // Retry an unfinished JSON record on the next poll.
      if (nl < 0 && !parse(buffer.toString("utf8", i))) break;
      tail.session.line(buffer.toString("utf8", i, nl < 0 ? buffer.length : nl), from + i, tail.thinking);
      i = nl < 0 ? buffer.length : nl + 1;
    }
    tail.next = from + i;
    tail.size = to;
  }
}
