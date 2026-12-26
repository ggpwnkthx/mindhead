/** Plain text throughout. Times are Unix milliseconds. Upsert by id when a tool finishes. */
export const tools = ["command", "read", "edit", "search", "web", "helper", "plan", "other"] as const;
export type ToolKind = typeof tools[number];

export interface ToolCall {
  kind: "tool";
  tool: ToolKind;
  name: string;
  title: string;
  input: string;
  /** No outcome yet while running, or if the harness never recorded one. */
  ok?: boolean;
  output?: string;
  ms?: number;
  added?: number;
  removed?: number;
  diff?: string;
}

export type ActivityEvent = {
  id: string;
  at: number;
  session?: string;
  updatedAt?: number;
} & (
  | { kind: "person" | "agent"; text: string }
  | { kind: "message"; by: "mindhead" | "agent"; text: string }
  | { kind: "thinking"; length: number }
  | ToolCall
  | { kind: "turn-start" | "turn-end"; ms?: number }
  | { kind: "question" | "answer" | "report" | "publish-request"; inboxId: string; text: string; by: "agent" | "person" }
  | { kind: "note"; path: string; line: number; text: string }
  | { kind: "checkpoint" | "restore"; n: number; text: string }
  | { kind: "publish"; branch: string; head: string }
  | { kind: "task"; taskId: string; name: string; state: import("./types.ts").Task["state"] }
  | { kind: "start" | "exit" | "signed-out" }
);

export interface ActivityQuery {
  id: string;
  cursor?: string;
  /** First event's id for older history. Keep the live cursor separately. */
  before?: string | number;
  limit?: number;
  thinking?: boolean;
}

export type ActivityReason = "harness" | "nothing-yet" | "not-answering" | "old-supervisor" | "not-running" | "limit" | "error";

export const readsSteps = (harness: string) => ["claude", "codex", "pi", "copilot"].includes(harness);

export interface ActivityPage {
  /** Oldest first. With a cursor, more means keep polling to catch up. Otherwise it means older history. */
  events: ActivityEvent[];
  cursor: string;
  more: boolean;
  coverage: "full" | "messages";
  /** Only for messages. Older supervisors omit it. */
  why?: ActivityReason;
}

/** Keep the live cursor and the steps already shown through a failed poll. */
export function keepSteps(previous: ActivityPage["coverage"] | undefined, next: ActivityPage) {
  return previous === "full" && next.coverage === "messages" && next.why !== "not-running" && next.why !== "harness";
}

export const eventId = (at: number, key: string) => String(at).padStart(16, "0") + ":" + key;
export const change = (e: ActivityEvent) => eventId(e.updatedAt ?? e.at, e.id);
export const limitOf = (n?: number) => Math.max(1, Math.min(100, Math.floor(Number(n) || 60)));

export function page(all: ActivityEvent[], p: Omit<ActivityQuery, "id">, coverage: ActivityPage["coverage"]): ActivityPage {
  const before = typeof p.before === "number" ? eventId(p.before, "") : p.before;
  const after = before ? undefined : p.cursor;
  const limit = limitOf(p.limit);
  const key = after ? change : (e: ActivityEvent) => e.id;
  const found = all.filter(e => (p.thinking || e.kind !== "thinking") &&
    (!before || e.id < before) && (!after || change(e) > after))
    .sort((a, b) => key(a) < key(b) ? -1 : 1);
  const events = after ? found.slice(0, limit) : found.slice(-limit);
  const cursor = (after ? events : found).reduce((c, e) => change(e) > c ? change(e) : c, after || "0");
  return { events: events.sort((a, b) => a.id < b.id ? -1 : 1), cursor, more: found.length > limit, coverage };
}
