/**
 * From the events of an agent to what the chat shows: turns, and in them rows.
 * A turn is what somebody said and everything the agent did about it. Plain
 * functions, so that the order of things can be tested without a window.
 */

import type { ActivityEvent, ToolCall, ToolKind } from "../../../shared/activity.ts";
import { plural } from "../../format.ts";

/** The events that can be of this kind. Some kinds share a shape, and come with the others that have it. */
type Of<K extends ActivityEvent["kind"], E = ActivityEvent> = E extends { kind: string } ? ([K & E["kind"]] extends [never] ? never : E) : never;
export type Said = Of<"person" | "message">;
export type Step = ActivityEvent & ToolCall;
export type Asked = Of<"question" | "report" | "publish-request">;
/** What only gets a word between the others. */
export type Mark = Of<"turn-end" | "checkpoint" | "restore" | "publish" | "task" | "note" | "start" | "exit" | "signed-out">;

export interface Turn {
  /** That of its first event. */
  id: string;
  events: ActivityEvent[];
}

export type Row = { /** Steady while the turn goes on. */ key: string; /** Its events, oldest first: what it is found by after older ones came in above it. */ ids: string[] } & (
  | { type: "said"; event: Said; /** It opens a turn, so there is some room above. */ first: boolean }
  | { type: "text"; event: Of<"agent"> }
  | { type: "steps"; steps: Step[]; /** The agent is at it. */ live: boolean }
  | { type: "asked"; event: Asked; answer?: Of<"answer"> }
  | { type: "answer"; event: Of<"answer"> }
  | { type: "marks"; events: Mark[] }
);

// ── The same thing twice ─────────────────────────────────────────────────

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const NEAR = 120_000;
const SAME_TURN = 15_000;

/**
 * What was said is known twice: from the transcript, and from the controller,
 * which keeps the last words of a turn once it ended. The server gives one of
 * the two, but not always the same: by the time the controller has it, the
 * other was already sent here. The transcript's own is left out, as there.
 */
export function withoutTwins(events: ActivityEvent[]): ActivityEvent[] {
  const kept = new Map<string, { at: number; used?: boolean }[]>();
  const key = (e: ActivityEvent) => (e.kind === "agent" ? "agent " : "to ") + norm((e as { text: string }).text).slice(0, 3900);
  for (const e of events) if (!e.session && (e.kind === "agent" || e.kind === "person" || e.kind === "message")) kept.set(key(e), [...(kept.get(key(e)) ?? []), { at: e.at }]);
  // The controller marks turns, too, for when the transcript can't be read.
  const written = events.filter((e) => e.session && (e.kind === "turn-start" || e.kind === "turn-end"));
  if (!kept.size && !written.length) return events;
  return events.filter((e) => {
    if (e.kind === "turn-start" || e.kind === "turn-end") return !!e.session || !written.some((x) => x.kind === e.kind && Math.abs(x.at - e.at) < SAME_TURN);
    if (!e.session || (e.kind !== "agent" && e.kind !== "person")) return true;
    // One for one: the same words said again later are something new.
    const twin = kept.get(key(e))?.find((k) => !k.used && Math.abs(k.at - e.at) < NEAR);
    if (twin) twin.used = true;
    return !twin;
  });
}

// ── Turns ────────────────────────────────────────────────────────────────

/** Who a message to the agent is from. In a transcript everything that was typed looks like the person's, but Mindhead signs what it types. */
export const sender = (e: Said): "person" | "mindhead" | "agent" => (e.kind === "message" ? e.by : e.text.startsWith("[Mindhead]") ? "mindhead" : "person");

const opens = (e: ActivityEvent) => e.kind === "person" || e.kind === "message" || e.kind === "turn-start";

/** Events oldest first, as they come. Its end doesn't close a turn: the agent's last words and the checkpoint often come right after. */
export function groupTurns(events: ActivityEvent[]): Turn[] {
  const turns: Turn[] = [];
  // Whether the agent did anything in the last one yet. Until then, whatever opens a turn is part of this one:
  // a start and a message come in either order, and several messages can go in at once.
  let begun = true;
  for (const e of events) {
    if (!turns.length || (opens(e) && begun)) { turns.push({ id: e.id, events: [] }); begun = false; }
    turns.at(-1)!.events.push(e);
    if (!opens(e) && e.kind !== "start") begun = true;
  }
  return turns;
}

/** Whether two rows show the same, so that one that didn't change isn't drawn again. */
export function sameRow(a: Row, b: Row): boolean {
  if (a === b) return true;
  if (a.type !== b.type || a.key !== b.key || a.ids.length !== b.ids.length) return false;
  const inside = (r: Row): unknown[] => (r.type === "steps" ? [r.live, ...r.steps] : r.type === "marks" ? r.events : r.type === "asked" ? [r.event, r.answer] : r.type === "said" ? [r.event, r.first] : [r.event]);
  const [x, y] = [inside(a), inside(b)];
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** `working`: the agent is in a turn, which is the last one then. */
export function rowsOf(turns: Turn[], working: boolean): Row[] {
  const rows: Row[] = [];
  const questions = new Map<string, Extract<Row, { type: "asked" }>>();
  for (const turn of turns) {
    let last: Row | undefined;
    const add = (row: Row) => { rows.push(row); last = row; };
    for (const e of turn.events) {
      const base = { key: e.id, ids: [e.id] };
      switch (e.kind) {
        case "turn-start":
        // How long somebody thought isn't part of what was said.
        case "thinking": continue;
        case "person":
        case "message": add({ ...base, type: "said", event: e, first: e.id === turn.events.find((x) => x.kind !== "turn-start")!.id }); break;
        case "agent": add({ ...base, type: "text", event: e }); break;
        case "tool":
          if (last?.type === "steps") { last.steps.push(e); last.ids.push(e.id); }
          else add({ ...base, type: "steps", steps: [e], live: false });
          break;
        case "question":
        case "report":
        case "publish-request": {
          const row = { ...base, type: "asked" as const, event: e };
          questions.set(e.inboxId, row);
          add(row);
          break;
        }
        case "answer": {
          // It belongs to its question, however far up that is. On its own only while the question isn't loaded.
          const asked = questions.get(e.inboxId);
          if (asked) { asked.answer = e; asked.ids.push(e.id); }
          else add({ ...base, type: "answer", event: e });
          break;
        }
        // How long it took is only worth a line if it is known.
        case "turn-end":
        default:
          if (e.kind === "turn-end" && e.ms === undefined) continue;
          if (last?.type === "marks") { last.events.push(e as Mark); last.ids.push(e.id); }
          else add({ ...base, type: "marks", events: [e as Mark] });
      }
    }
  }
  if (working) {
    // Only what is at the very end is still going on.
    const end = rows.at(-1);
    if (end?.type === "steps") end.live = true;
  }
  return rows;
}

// ── Steps in words ───────────────────────────────────────────────────────

const DID: Record<ToolKind, (n: number) => string> = {
  command: (n) => `ran ${plural(n, "command")}`,
  read: (n) => `read ${plural(n, "file")}`,
  edit: (n) => `made ${plural(n, "edit")}`,
  search: (n) => `searched ${times(n)}`,
  web: (n) => `looked on the web ${times(n)}`,
  helper: (n) => `started ${plural(n, "helper")}`,
  plan: (n) => `updated its plan ${times(n)}`,
  other: (n) => `used ${plural(n, "other tool")}`,
};
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** "Ran 3 commands, read 2 files", the most frequent first. */
export function summarize(steps: Step[]): string {
  const counts = new Map<ToolKind, number>();
  for (const s of steps) counts.set(s.tool, (counts.get(s.tool) ?? 0) + 1);
  const text = [...counts].sort((a, b) => b[1] - a[1]).map(([kind, n]) => DID[kind](n)).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** This many steps in a row are shown as they are. More are folded into a line. */
export const FEW = 3;

/** Which steps of a row are shown: all of them, or while the agent is at it only the last ones. */
export function shownSteps(steps: Step[], live: boolean, open: boolean): { steps: Step[]; folded: boolean } {
  if (steps.length <= FEW) return { steps, folded: false };
  return { steps: open ? steps : live ? steps.slice(-FEW) : [], folded: !open };
}
