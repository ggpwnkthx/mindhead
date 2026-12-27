/** The timers: what a harness's record says about the prompt cache, what the controller makes of it, and what is shown. */

import { describe, expect, test } from "bun:test";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claudeCache, codexCache, codexThread, FIVE_MINUTES, ONE_HOUR } from "../../src/shared/cache.ts";
import { cacheState, cacheText, cacheTip, COLD_MS, countdown, entryOf, span, tokens, turnState, turnText, turnTip } from "../../src/shared/timers.ts";
import { cacheOf, serviceOf } from "../../src/core/cache.ts";
import { Transcripts } from "../../src/guest/cache.ts";
import { AgentStatus } from "../../src/guest/status.ts";
import { tempDir } from "../home.ts";

// ── Sample lines, in the shape the harnesses write them ──────────────────

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 25, 10, 0, seconds)).toISOString();
const T = (seconds: number) => Date.UTC(2026, 11, 25, 10, 0, seconds);

const prompt = (seconds: number, text = "Go on") => ({ type: "user", timestamp: at(seconds), message: { role: "user", content: text } });
const toolResult = (seconds: number) => ({ type: "user", timestamp: at(seconds), toolUseResult: { stdout: "ok" }, message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } });
/** An answer that read `read` tokens from the cache and wrote `written` to it; Claude Code breaks a write down by how long it asked for. */
const answer = (seconds: number, usage: { read?: number; written?: number; fresh?: number; five?: number; hour?: number }, sidechain = false) => ({
  type: "assistant", timestamp: at(seconds), isSidechain: sidechain, requestId: "req_1", uuid: "u1",
  message: { id: "msg_1", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text: "Done." }], usage: { input_tokens: usage.fresh ?? 4, cache_creation_input_tokens: usage.written ?? 0, cache_read_input_tokens: usage.read ?? 0, output_tokens: 120, ...(usage.written ? { cache_creation: { ephemeral_5m_input_tokens: usage.five ?? 0, ephemeral_1h_input_tokens: usage.hour ?? 0 } } : {}) } },
});

const turnContext = (model: string) => ({ type: "turn_context", payload: { cwd: "/workspace", approval_policy: "never", model, effort: "medium" } });
const tokenCount = (seconds: number, last: { input: number; cached: number; written?: number }) => ({
  type: "event_msg", timestamp: at(seconds),
  payload: { type: "token_count", info: { total_token_usage: { input_tokens: 900_000, cached_input_tokens: 800_000, output_tokens: 50_000, total_tokens: 950_000 }, last_token_usage: { input_tokens: last.input, cached_input_tokens: last.cached, cache_write_input_tokens: last.written ?? 0, output_tokens: 300, reasoning_output_tokens: 0, total_tokens: last.input + 300 }, model_context_window: 272_000 }, rate_limits: null },
});

// ── Claude Code's record ─────────────────────────────────────────────────

test("a write says how long the entry stays, and the time is that of the request, not of the answer", () => {
  const { at: when, tokens: size, ttlMs } = claudeCache([prompt(0), answer(40, { written: 12_000, hour: 12_000 })]);
  expect([when, size, ttlMs]).toEqual([T(0), 12_004, ONE_HOUR]);
});

test("a read renews the entry, and keeps the length the write asked for", () => {
  const lines = [prompt(0), answer(30, { written: 12_000, hour: 12_000 }), toolResult(60), answer(75, { read: 96_000 }), toolResult(200), answer(215, { read: 99_000, fresh: 300 })];
  expect(claudeCache(lines)).toEqual({ at: T(200), tokens: 99_300, ttlMs: ONE_HOUR });
});

test("five minutes, and with both lengths the shorter one, for it is the first to go", () => {
  expect(claudeCache([prompt(0), answer(5, { written: 1000, five: 1000 })]).ttlMs).toBe(FIVE_MINUTES);
  expect(claudeCache([prompt(0), answer(5, { written: 3000, five: 1000, hour: 2000 })]).ttlMs).toBe(FIVE_MINUTES);
});

test("a later write replaces the length of an earlier one", () => {
  const lines = [prompt(0), answer(5, { written: 1000, hour: 1000 }), toolResult(4000), answer(4010, { written: 2000, five: 2000 })];
  expect(claudeCache(lines)).toEqual({ at: T(4000), tokens: 2004, ttlMs: FIVE_MINUTES });
});

test("a read whose write isn't in view has no length: nothing is made up for it", () => {
  const lines = [prompt(0), answer(30, { read: 50_000 })];
  expect(claudeCache(lines)).toEqual({ at: T(0), tokens: 50_004, ttlMs: undefined });
  // The same read, once a write further back has been seen.
  expect(claudeCache(lines, ONE_HOUR)).toEqual({ at: T(0), tokens: 50_004, ttlMs: ONE_HOUR });
  // A write that says nothing about its length doesn't either.
  expect(claudeCache([prompt(0), answer(5, { written: 1000 }), toolResult(9), answer(12, { read: 40_000 })]).ttlMs).toBeUndefined();
});

test("what a helper asked for, and what it was given, is none of the conversation's business", () => {
  const lines = [prompt(0), answer(10, { written: 1000, five: 1000 }, true), prompt(20, "sub"), answer(30, { read: 9000 }, true), toolResult(100), answer(110, { read: 60_000 })];
  expect(claudeCache(lines)).toEqual({ at: T(100), tokens: 60_004, ttlMs: undefined });
});

test("lines that say nothing about the cache are passed over", () => {
  const lines = [null, "text", 7, { type: "summary", summary: "x" }, { type: "system", timestamp: at(1) }, { type: "assistant", message: { content: [] } }, { type: "assistant", timestamp: "not a time", message: { usage: { cache_read_input_tokens: 5 } } }, answer(9, { fresh: 4000 }), { type: "user", isMeta: true, timestamp: at(30) }];
  expect(claudeCache(lines)).toEqual({ at: undefined, tokens: undefined, ttlMs: undefined });
  // Without a prompt or tool result to go by, the answer's own time is the best there is.
  expect(claudeCache([answer(9, { read: 4000 })], FIVE_MINUTES).at).toBe(T(9));
});

// ── Codex's record ───────────────────────────────────────────────────────

test("Codex counts what the last answer read from the cache, and names the model", () => {
  const lines = [turnContext("gpt-6.2-sol"), tokenCount(10, { input: 100, cached: 0 }), tokenCount(70, { input: 120_000, cached: 118_000 })];
  expect(codexCache(lines)).toEqual({ at: T(70), tokens: 120_000, model: "gpt-6.2-sol" });
});

test("Codex: an answer that used no cache leaves nothing to count down", () => {
  expect(codexCache([turnContext("gpt-6.2-sol"), tokenCount(10, { input: 100, cached: 0 })])).toEqual({ at: undefined, tokens: undefined, model: "gpt-6.2-sol" });
  // Nor does anything else in the file.
  const lines = [{ type: "session_meta", payload: { id: "019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11" } }, { type: "response_item", payload: { type: "message", role: "assistant" } }, { type: "event_msg", payload: { type: "agent_message", message: "There" } }, { type: "event_msg", timestamp: at(3), payload: { type: "token_count", info: null } }];
  expect(codexCache(lines)).toEqual({ at: undefined, tokens: undefined, model: undefined });
});

test("Codex: the newest turn's model wins, and a write counts as using the cache", () => {
  const lines = [turnContext("gpt-5.4"), tokenCount(10, { input: 100, cached: 0 }), turnContext("gpt-6.3-astra"), tokenCount(20, { input: 30_000, cached: 0, written: 29_000 })];
  expect(codexCache(lines)).toEqual({ at: T(20), tokens: 30_000, model: "gpt-6.3-astra" });
});

test("Codex: a conversation is named by the first line", () => {
  expect(codexThread({ type: "session_meta", payload: { id: "019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11", source: "cli" } })).toBe("019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11");
  for (const first of [null, {}, { payload: {} }, { payload: { id: "helper-1" } }, { payload: { id: 12 } }]) expect(codexThread(first)).toBeUndefined();
});

// ── Reading the record's file ────────────────────────────────────────────

const temp = () => tempDir("mindhead-timers-");
const jsonl = (lines: unknown[]) => lines.map((l) => JSON.stringify(l)).join("\n") + "\n";

test("the end of a long record is read, and a write that is out of view is remembered", () => {
  const file = join(temp(), "record.jsonl");
  const filler = Array.from({ length: 4000 }, (_, i) => ({ type: "assistant", timestamp: at(i), message: { content: "x".repeat(600), usage: { input_tokens: 1, cache_read_input_tokens: 1, output_tokens: 1 } } }));
  writeFileSync(file, jsonl([prompt(0), answer(1, { written: 12_000, hour: 12_000 }), ...filler, toolResult(9000), answer(9010, { read: 80_000 })]));
  const transcripts = new Transcripts();
  // The write is far back, and the first read of the file can't see it.
  expect(transcripts.claude(file)).toBeUndefined();
  expect(transcripts.claude(join(temp(), "missing.jsonl"))).toBeUndefined();
  // Once it has been seen, a later part of the record that has only reads still counts from it.
  writeFileSync(file, jsonl([prompt(0), answer(1, { written: 12_000, hour: 12_000 }), toolResult(9000), answer(9010, { read: 80_000 })]));
  expect(transcripts.claude(file)).toEqual({ at: T(9000), ttlMs: ONE_HOUR, tokens: 80_004 });
});

test("a record that ends in half a line, and lines that aren't records, do no harm", () => {
  const file = join(temp(), "record.jsonl");
  writeFileSync(file, `${jsonl([prompt(0), answer(1, { written: 5000, five: 5000 }), toolResult(2), answer(3, { read: 6000 })])}not json\n{"type":"assis`);
  expect(new Transcripts().claude(file)).toEqual({ at: T(2), ttlMs: FIVE_MINUTES, tokens: 6004 });
});

test("Codex's own conversation is found among the records of its helpers", () => {
  const root = join(temp(), "sessions");
  mkdirSync(join(root, "2026/12/25"), { recursive: true });
  const mine = "019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11", helper = "019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e12";
  const file = (id: string) => join(root, "2026/12/25", `rollout-2026-12-25T10-00-00-${id}.jsonl`);
  writeFileSync(file(mine), jsonl([{ type: "session_meta", payload: { id: mine, source: "cli" } }, turnContext("gpt-6.2-sol"), tokenCount(60, { input: 120_000, cached: 118_000 })]));
  writeFileSync(file(helper), jsonl([{ type: "session_meta", payload: { id: helper, source: "cli" } }, turnContext("gpt-6.2-sol"), tokenCount(90, { input: 900, cached: 800 })]));
  utimesSync(file(mine), new Date(T(0)), new Date(T(0)));
  utimesSync(file(helper), new Date(T(100)), new Date(T(100)));
  process.env.CODEX_HOME = join(root, "..");
  try {
    const transcripts = new Transcripts();
    expect(transcripts.codex(mine)).toEqual({ at: T(60), tokens: 120_000, model: "gpt-6.2-sol" });
    expect(transcripts.codex("019b1f7c-0000-7000-8000-000000000000")).toBeUndefined();
    // A Codex that names no conversation is taken to mean its newest record.
    expect(transcripts.codex()).toEqual({ at: T(90), tokens: 900, model: "gpt-6.2-sol" });
  } finally {
    delete process.env.CODEX_HOME;
  }
});

// ── What the controller makes of it ──────────────────────────────────────

const agent = (cache?: object) => ({ state: "idle", since: T(0), cache }) as any;

test("how long a cache stays comes from the record, or else from the service's own documentation", () => {
  const now = T(100);
  // Claude Code on Anthropic says in its record that it asked for the hour.
  expect(cacheOf({ harness: "claude", model: "opus" }, agent({ at: T(90), ttlMs: ONE_HOUR, tokens: 90_000 }), now)).toEqual({ at: T(90), ttlMs: ONE_HOUR, tokens: 90_000 });
  // Codex says when and how much, not for how long. OpenAI's documentation has it for the models Codex runs.
  expect(cacheOf({ harness: "codex" }, agent({ at: T(90), tokens: 120_000, model: "gpt-6.2-sol" }), now)).toEqual({ at: T(90), ttlMs: 30 * 60_000, tokens: 120_000 });
  // A harness that is only watched gets what its service documents.
  expect(cacheOf({ harness: "opencode", model: "anthropic/claude-opus-5-6" }, agent({ at: T(90) }), now)).toEqual({ at: T(90), ttlMs: FIVE_MINUTES, tokens: undefined });
  expect(cacheOf({ harness: "crush", model: "moonshot/kimi-k3" }, agent({ at: T(90) }), now)?.ttlMs).toBe(FIVE_MINUTES);
  expect(cacheOf({ harness: "pi", model: "groq/llama" }, agent({ at: T(90) }), now)?.ttlMs).toBe(2 * 60 * 60_000);
});

test("where nothing is written down, there is no countdown", () => {
  const now = T(100);
  // A service whose documentation doesn't say how long.
  expect(cacheOf({ harness: "opencode", model: "minimax/MiniMax-M4" }, agent({ at: T(90) }), now)).toBeUndefined();
  expect(cacheOf({ harness: "opencode" }, agent({ at: T(90) }), now)).toBeUndefined();
  // OpenAI's is for GPT-5.6 and later; its earlier models are gone in five to ten minutes.
  for (const model of ["gpt-5.4", "gpt-5.2-codex", undefined]) expect(cacheOf({ harness: "codex" }, agent({ at: T(90), model }), now)).toBeUndefined();
  // Claude Code on Anthropic asks for the hour itself. Where its record doesn't show that, five minutes would be wrong.
  expect(cacheOf({ harness: "claude" }, agent({ at: T(90) }), now)).toBeUndefined();
  // And one that never made a request has nothing.
  expect(cacheOf({ harness: "claude" }, agent(), now)).toBeUndefined();
});

test("an entry is gone once it is cold, and the model itself is never part of what is shown", () => {
  const said = agent({ at: T(0), tokens: 50_000, model: "gpt-6.2-sol" });
  expect(cacheOf({ harness: "codex" }, said, T(0) + 30 * 60_000 + COLD_MS - 1)).toEqual({ at: T(0), ttlMs: 30 * 60_000, tokens: 50_000 });
  expect(cacheOf({ harness: "codex" }, said, T(0) + 30 * 60_000 + COLD_MS)).toBeUndefined();
});

test("which service serves a model", () => {
  expect(serviceOf({ harness: "claude" })?.id).toBe("anthropic");
  expect(serviceOf({ harness: "claude", model: "minimax/MiniMax-M4" })?.id).toBe("minimax");
  expect(serviceOf({ harness: "gemini" })?.id).toBe("google");
  expect(serviceOf({ harness: "shell" })).toBeUndefined();
});

// ── What is shown ────────────────────────────────────────────────────────

test("a countdown is quiet, then warmer in its last minute or fifth, then cold for a moment and gone", () => {
  const entry = { at: T(0), ttlMs: FIVE_MINUTES };
  expect(cacheState(entry, T(0))).toEqual({ phase: "warm", leftMs: FIVE_MINUTES });
  expect(cacheState(entry, T(240))).toEqual({ phase: "soon", leftMs: 60_000 });
  expect(cacheState(entry, T(299))).toEqual({ phase: "soon", leftMs: 1000 });
  expect(cacheState(entry, T(300))).toEqual({ phase: "cold", leftMs: 0 });
  expect(cacheState(entry, T(300) + COLD_MS - 1)?.phase).toBe("cold");
  expect(cacheState(entry, T(300) + COLD_MS)).toBeUndefined();
  // A long entry has more than a minute of warning.
  const long = { at: T(0), ttlMs: ONE_HOUR };
  expect(cacheState(long, T(2879))?.phase).toBe("warm");
  expect(cacheState(long, T(2880))?.phase).toBe("soon");
});

test("how the times are written", () => {
  expect([countdown(245_000), countdown(59_000), countdown(0), countdown(1_799_000)]).toEqual(["4:05", "0:59", "0:00", "29:59"]);
  expect([span(12_000), span(252_000), span(3_840_000), span(0)]).toEqual(["12s", "4m 12s", "1h 04m", "0s"]);
  expect([tokens(950), tokens(128_400), tokens(2_300_000)]).toEqual(["950", "128k", "2.3M"]);
});

test("the turn: running, waiting in the middle of it, and over", () => {
  const now = T(252);
  expect(turnState({ state: "working", turn: { at: T(0) } }, now)).toEqual({ running: true, ms: 252_000 });
  expect(turnState({ state: "waiting", turn: { at: T(0) } }, now)).toEqual({ running: true, ms: 252_000 });
  expect(turnState({ state: "idle", turn: { at: T(0), ms: 252_000 } }, now)).toEqual({ running: false, ms: 252_000 });
  expect(turnText({ state: "working", since: T(0), turn: { at: T(0) } }, now)).toBe("Working 4m 12s");
  expect(turnText({ state: "idle", since: T(0), turn: { at: T(0), ms: 252_000 } }, now)).toBe("Worked 4m 12s");
  // Nothing to tell of yet, or at all.
  expect(turnText({ state: "starting", since: T(0) }, now)).toBeUndefined();
  expect(turnText({ state: "idle", since: T(0) }, now)).toBeUndefined();
});

describe("an agent that waits", () => {
  const now = T(900);
  const waiting = { state: "waiting" as const, asks: "person" as const, since: T(720), turn: { at: T(60) } };

  test("for a person says so and counts the wait, with the turn's time in the tooltip", () => {
    expect(turnText(waiting, now)).toBe("Waiting 3m 00s");
    expect(turnTip(waiting, now)).toBe("How long it has been waiting for you.\nThis turn has taken 14m 00s so far.");
    // Something on its screen names nobody, and is for a person too.
    expect(turnText({ ...waiting, asks: undefined }, now)).toBe("Waiting 3m 00s");
    // It asked with `mindhead ask` and stopped, or it is from before there was a turn to tell of.
    expect(turnTip({ ...waiting, turn: { at: T(60), ms: 252_000 } }, now)).toBe("How long it has been waiting for you.\nThe last turn took 4m 12s.");
    expect(turnText({ ...waiting, turn: undefined }, now)).toBe("Waiting 3m 00s");
    expect(turnTip({ ...waiting, turn: undefined }, now)).toBe("How long it has been waiting for you.");
  });

  test("counts the turn again once the answer is in", () => {
    const answered = { state: "working" as const, since: T(900), turn: { at: T(60) } };
    expect(turnText(answered, now)).toBe("Working 14m 00s");
    expect(turnTip(answered, now)).toBe("How long this turn has been running.");
  });

  test("for another agent is still at its turn", () => {
    expect(turnText({ ...waiting, asks: "agent" }, now)).toBe("Working 14m 00s");
  });
});

test("what the cache timer says, and that it is an estimate", () => {
  const entry = { at: T(0), ttlMs: FIVE_MINUTES, tokens: 128_400 };
  expect(cacheText(entry, T(55))).toBe("Cache 4:05");
  expect(cacheText(entry, T(301))).toBe("Cache cold");
  expect(cacheText(entry, T(400))).toBeUndefined();
  expect(cacheTip(entry, T(55))).toBe("The prompt cache goes cold in 4:05.\nAfter that the next message sends about 128k tokens of context again, and pays for all of it.\nAn estimate, counted from the agent's last request.");
  expect(cacheTip({ at: T(0), ttlMs: FIVE_MINUTES }, T(55))).toContain("sends the whole context again");
  // What the window gets always has a length; what a supervisor said may not.
  expect(entryOf({ cache: { at: T(0), ttlMs: FIVE_MINUTES, tokens: 5, model: "x" } })).toEqual({ at: T(0), ttlMs: FIVE_MINUTES, tokens: 5 });
  expect(entryOf({ cache: { at: T(0) } })).toBeUndefined();
  expect(entryOf({})).toBeUndefined();
});

// ── What the supervisor keeps ────────────────────────────────────────────

test("the supervisor times a turn from its first work to the end, a question in the middle and all", () => {
  const status = new AgentStatus(() => {}, "claude");
  status.launched("claude");
  expect(status.turn).toBeUndefined();
  status.hook("claude", { hook_event_name: "UserPromptSubmit" });
  expect(status.turn?.ms).toBeUndefined();
  const began = status.turn!.at;
  status.hook("claude", { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion" });
  expect([status.state, status.turn?.at]).toEqual(["waiting", began]);
  status.hook("claude", { hook_event_name: "PostToolUse", tool_name: "AskUserQuestion" });
  expect([status.state, status.turn?.at]).toEqual(["working", began]);
  status.hook("claude", { hook_event_name: "Stop", last_assistant_message: "Done" });
  expect([status.state, status.turn?.at, status.turn!.ms! >= 0]).toEqual(["idle", began, true]);
  // The next turn starts a new count, and starting over forgets the last one.
  status.hook("claude", { hook_event_name: "UserPromptSubmit" });
  expect([status.turn!.at >= began, status.turn?.ms]).toEqual([true, undefined]);
  status.launched("claude");
  expect(status.turn).toBeUndefined();
});

test("a harness that is only watched is taken to have asked when it last said something", async () => {
  // A stretch of output is five milliseconds here, instead of the half second it is for real.
  const tick = 5;
  const status = new AgentStatus(() => {}, "generic", () => {}, tick);
  const terminal = { kind: "agent" } as any;
  /** The next stretch of time, which is another tick. */
  const nextStretch = async () => { const now = Math.floor(Date.now() / tick); while (Math.floor(Date.now() / tick) === now) await Bun.sleep(1); };
  status.launched("generic");
  status.attention(terminal, "Is it there?");
  // It has done nothing yet, so there is nothing to count down from.
  expect(status.cache).toBeUndefined();
  for (let i = 0; i < 2; i++) { status.activity(terminal, false); await nextStretch(); }
  const said = Date.now();
  status.activity(terminal, false);
  expect(status.state).toBe("working");
  // It is asked a moment after it last said something: the countdown is from that, not from now.
  await Bun.sleep(20);
  const asked = Date.now();
  status.attention(terminal, "May I?");
  expect([status.state, status.cache!.at >= said, status.cache!.at < asked]).toEqual(["waiting", true, true]);
});
