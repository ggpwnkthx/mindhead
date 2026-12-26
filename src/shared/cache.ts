/**
 * What a harness's own record of a conversation says about the prompt cache.
 *
 * Claude Code writes a line for every answer with its `usage`; Codex writes a
 * `token_count` event after every answer. Both say how much of the context was
 * read from the cache or written to it, and Claude Code says how long a write
 * asked for. A read renews the entry just as a write does, so what counts is
 * the last request that did either.
 *
 * The fields are the ones the cache-timer mods read (juzser/vam#524,
 * mileschintw/claude-cache-timer). No real account was at hand to see them in
 * a live transcript, so they come from those projects and from Anthropic's and
 * OpenAI's documentation.
 *
 * Nothing in here reads a file or a clock: it is given lines, oldest first.
 */

/** How long a cache entry stays, in the two lengths Anthropic has. */
export const FIVE_MINUTES = 5 * 60_000;
export const ONE_HOUR = 60 * 60_000;

/** What a record says about one request. */
export interface Reading {
  /** When the request went out. */
  at: number;
  /** The whole context that request sent: what a cold start sends again. */
  tokens: number;
  /** How long the entry stays, where the record says; a read alone doesn't say. */
  ttlMs?: number;
}

const positive = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function when(value: unknown): number | undefined {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(at) ? at : undefined;
}

/**
 * How long a write asked for. Both lengths at once are two entries in one
 * request, and the shorter one is when the next request stops being a full
 * hit.
 */
function writtenFor(creation: unknown): number | undefined {
  if (!creation || typeof creation !== "object") return undefined;
  const { ephemeral_5m_input_tokens: five, ephemeral_1h_input_tokens: hour } = creation as Record<string, unknown>;
  const short = positive(five) > 0, long = positive(hour) > 0;
  return short ? FIVE_MINUTES : long ? ONE_HOUR : undefined;
}

/**
 * What Claude Code's record says, lines oldest first. `known` is how long a
 * write asked for in an earlier part of the same conversation, for when that
 * write is no longer in the lines given: a read says nothing about it, and
 * nothing is made up for it.
 *
 * Anthropic counts a cache entry's life from the start of the request, not
 * from the end of its answer. The answer's own line is stamped when it was
 * written, so the time is taken from what went in before it: the prompt or the
 * tool result the request was made with.
 */
export function claudeCache(lines: Iterable<unknown>, known?: number): { at?: number; tokens?: number; ttlMs?: number } {
  let ttlMs = known;
  let wentIn: number | undefined;
  let last: { at: number; tokens: number } | undefined;
  for (const line of lines) {
    if (!line || typeof line !== "object") continue;
    const entry = line as Record<string, any>;
    // A helper's own requests don't touch the conversation's cache.
    if (entry.isSidechain === true) continue;
    if (entry.type !== "assistant") {
      if (entry.type === "user" && !entry.isMeta) wentIn = when(entry.timestamp) ?? wentIn;
      continue;
    }
    const usage = entry.message?.usage;
    if (!usage || typeof usage !== "object") continue;
    const read = positive(usage.cache_read_input_tokens), written = positive(usage.cache_creation_input_tokens);
    ttlMs = writtenFor(usage.cache_creation) ?? ttlMs;
    const own = when(entry.timestamp);
    if (own === undefined || (!read && !written)) continue;
    last = { at: wentIn ?? own, tokens: read + written + positive(usage.input_tokens) };
  }
  return { at: last?.at, tokens: last?.tokens, ttlMs };
}

/**
 * What Codex's record says, lines oldest first. It counts tokens after each
 * answer and never says how long the cache stays, nor when the request went
 * out: the time is that of the count. `known` is the model named for the
 * conversation's latest turn in an earlier part of the record.
 */
export function codexCache(lines: Iterable<unknown>, known?: string): { at?: number; tokens?: number; model?: string } {
  let model = known;
  let last: { at: number; tokens: number } | undefined;
  for (const line of lines) {
    if (!line || typeof line !== "object") continue;
    const entry = line as Record<string, any>;
    if (entry.type === "turn_context" && typeof entry.payload?.model === "string") model = entry.payload.model;
    if (entry.type !== "event_msg" || entry.payload?.type !== "token_count") continue;
    const usage = entry.payload.info?.last_token_usage;
    const at = when(entry.timestamp);
    if (!usage || typeof usage !== "object" || at === undefined) continue;
    if (!positive(usage.cached_input_tokens) && !positive(usage.cache_write_input_tokens)) continue;
    // Its input count already has the cached part in it.
    last = { at, tokens: positive(usage.input_tokens) };
  }
  return { at: last?.at, tokens: last?.tokens, model };
}

/** The conversation a Codex record is of, from its first line. */
export function codexThread(first: unknown): string | undefined {
  const id = (first as { payload?: { id?: unknown } } | null)?.payload?.id;
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : undefined;
}
