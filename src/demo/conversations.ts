/**
 * What was said and done in each of the demo's workspaces. Times are counted
 * from when the demo started and events keep their ids, so that a window can
 * follow along: an agent that is at work does something every few seconds.
 */

import { eventId, page, readsSteps, type ActivityReason, type ActivityEvent, type ActivityPage, type ActivityQuery, type ToolCall } from "../shared/activity.ts";
import { restartWords } from "../shared/history.ts";
import type { Workspace } from "../shared/types.ts";
import type { DemoBackend } from "./backend.ts";
import { WORK } from "./code.ts";
import { counts, unified } from "./diff.ts";
import { checkpoints } from "./repo.ts";

const SECOND = 1000;
const MIN = 60 * SECOND;

type Body = ActivityEvent extends infer E ? (E extends ActivityEvent ? Omit<E, "id" | "at" | "session"> : never) : never;

/** Collects events, each a little after the one before. Those of a transcript have a session. */
class Script {
  readonly events: ActivityEvent[] = [];
  constructor(private readonly name: string, public at: number) {}
  add(e: Body, after = 2 * SECOND, own = true): this {
    this.at += after;
    this.events.push({ ...e, at: this.at, id: eventId(this.at, `${this.name}:${String(this.events.length).padStart(6, "0")}`), ...(own ? { session: this.name } : {}) } as ActivityEvent);
    return this;
  }
  say = (text: string, after?: number) => this.add({ kind: "agent", text }, after);
  tool(tool: ToolCall["tool"], name: string, title: string, input: object, rest: Partial<ToolCall> = {}, after?: number): this {
    return this.add({ kind: "tool", tool, name, title, input: JSON.stringify(input), ok: true, output: "", ms: 40, ...rest }, after);
  }
  run = (command: string, output: string, rest: Partial<ToolCall> = {}) => this.tool("command", "Bash", command.replace(/\s+/g, " "), { command }, { output, ms: 1800, ...rest }, 4 * SECOND);
  read = (path: string) => this.tool("read", "Read", `/workspace/${path}`, { file_path: `/workspace/${path}` }, { output: "1\t…" });
}

const TESTS = "bun test v1.4.5\n\nsrc/search/search.test.ts:\n(pass) finds by a word of the name [0.41ms]\n(fail) finds nothing for nothing [0.93ms]\n\n 11 pass\n 1 fail\nRan 12 tests across 3 files. [84.00ms]";

const LONG_ANSWER = `The theme works in the page and is kept across reloads. This is how it fits together:

## What changed

- **Colours** are variables in \`src/ui/styles.css\`; the dark ones are under \`:root[data-theme="dark"]\`.
- The header has a switch, see [the header](src/ui/header.ts:2) and \`src/ui/styles.css:8\`.
  1. It sets the attribute.
  2. It writes the choice to \`localStorage\`.
- [x] Contrast checked in both themes
- [ ] The checkout page isn't done yet

\`\`\`ts
/** What somebody picked goes first. */
export function theme(): "dark" | "light" {
  const picked = localStorage.getItem("theme");
  return picked === "dark" ? "dark" : "light";
}
\`\`\`

| Pair | Light | Dark |
| --- | ---: | ---: |
| Text on background | 15.9 | 13.8 |
| Second text | 7.1 | 6.4 |

> The system setting isn't looked at yet.

It runs on http://localhost:5173, and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) asks for 4.5.`;

/** One turn as most of them are: look, change, test, and say so. */
function turn(s: Script, w: Workspace, said: string | undefined, last: string | undefined): void {
  const began = s.at;
  const work = WORK[w.id]?.changes ?? [];
  s.add({ kind: "turn-start" }, 0);
  if (said) s.add({ kind: "person", text: said }, 10);
  s.say("I'll look at what is there first.", 6 * SECOND).read("README.md");
  s.tool("search", "Grep", "export function", { pattern: "export function", path: "src" }, { output: work.map((c) => c.path).join("\n") || "No matches" });
  for (const c of work) {
    if (c.before !== undefined) s.read(c.path);
    const diff = unified([c]).split("\n").filter((l) => /^[+-](?!\+\+ |-- )/.test(l)).join("\n");
    s.tool("edit", c.before === undefined ? "Write" : "Edit", `/workspace/${c.path}`, { file_path: `/workspace/${c.path}` }, { output: "The file was changed.", diff, added: counts(c).additions, removed: counts(c).deletions }, 20 * SECOND);
  }
  s.say("That should do it. Running the tests.");
  s.run("bun test", TESTS, { ok: false, ms: 2400 }).say("One test expects an empty query to find *nothing*, but it should find everything. I'll fix the test.");
  s.run("bun test && bun run typecheck", TESTS.replace("(fail)", "(pass)").replace("11 pass\n 1 fail", "12 pass\n 0 fail"), { ms: 6200 });
  if (last) s.say(last, 5 * SECOND);
  s.add({ kind: "turn-end", ms: s.at - began }, SECOND);
}

/** What was there when the demo started. */
function past(w: Workspace, now: number): ActivityEvent[] {
  const s = new Script(w.id, w.createdAt);
  const by = w.parentId ? "agent" as const : "person" as const;
  if (w.prompt) s.add(by === "person" ? { kind: "person", text: w.prompt } : { kind: "message", by, text: w.prompt }, 0, false);
  if (w.state === "creating" || w.state === "error") return s.events;
  s.add({ kind: "start" }, 8 * SECOND, false);
  if (w.agent.signedOut) return s.add({ kind: "signed-out" }, 5 * SECOND, false).events;
  const ended = w.agent.since;
  // Only what the controller has: the words, and how long it took.
  if (partly(w)) {
    s.at = Math.min(ended, now) - 7 * MIN;
    s.add({ kind: "turn-start" }, 0, false).add({ kind: "agent", text: w.agent.message ?? "I couldn't make it fail yet. The order of two inserts in the same second isn't fixed, which would explain it." }, 6 * MIN, false).add({ kind: "turn-end", ms: 6 * MIN }, SECOND, false);
    return s.events;
  }
  if (w.id === "w_metrics") {
    // Long enough that a window has to load it in parts, and draw only some of it.
    s.at = now - 400 * 40 * SECOND;
    for (let n = 1; n <= 380; n++) {
      s.add({ kind: "turn-start" }, 0).add({ kind: "person", text: `Add the metric for handler ${n}.` }, 10).read("main.go");
      s.run(`go test -run Metric${n} ./...`, `ok  \texample.com/atlas\t0.0${n % 10}s`).say(`Handler ${n} counts its requests now.${n % 7 ? "" : "\n\nIts name has a slash in it, so I made it a label:\n\n```go\nrequests.WithLabelValues(route).Inc()\n```"}`);
      s.add({ kind: "turn-end", ms: 9000 }, SECOND);
    }
  } else if (w.role) {
    s.say("I split it into tasks that each end with something that can be tested.").tool("plan", "TodoWrite", "TodoWrite", { todos: ["api-contract", "db-schema", "cart-service", "checkout-ui"] });
    s.run("mindhead task add cart-service --after api-contract,db-schema \"Implement the cart service against the API contract.\"", "queued").add({ kind: "turn-end", ms: 3 * MIN });
    s.at = now - 125 * MIN;
    s.add({ kind: "task", taskId: "t_cart-service", name: "cart-service", state: "review" }, 0, false);
    s.add({ kind: "message", by: "mindhead", text: "[Mindhead] cart-service is finished. It says: \"The cart merges equal lines and keeps a total. Tests pass.\" Look at it with `mindhead diff cart-service`.\n\n[Mindhead] Where it stands: 2 done, 1 to check, 9 next." }, 2 * SECOND, false);
    s.run("mindhead diff cart-service", " src/cart/cart.ts | 9 +++++++--").run("git merge refs/remotes/mindhead/cart-service", "Merge made by the 'ort' strategy.");
    s.say("Merged. checkout-ui and payments can start now.").add({ kind: "task", taskId: "t_cart-service", name: "cart-service", state: "done" }, SECOND, false);
    s.add({ kind: "task", taskId: "t_checkout-ui", name: "checkout-ui", state: "running" }, SECOND, false);
    s.at = ended - 5 * SECOND;
    if (w.agent.message) s.say(w.agent.message);
  } else {
    // The first turn is over; what the agent is at now, or did last, is another.
    s.at = Math.min(ended - 30 * MIN, w.createdAt + 5 * MIN);
    turn(s, w, undefined, w.id === "w_dark" ? LONG_ANSWER : "The first version is there, and the tests pass. Should I go on with the rest?");
    s.at = ended - 10 * MIN;
    s.add({ kind: "person", text: w.id === "w_dark" ? "Good. Now make it remember the choice.\nAnd keep the switch small on a phone, please." : "Yes, go on." }, 0);
    s.tool("web", "WebSearch", "localStorage private window", { query: "localStorage private window" }, { output: "1. MDN: Window.localStorage" });
    // Steps aren't searched, so the word is in what it says as well.
    if (w.id === "w_checkout") s.say("The address somebody began to type stays in `localStorage` until the order is sent. The card number is never kept.");
    s.tool("read", "Read", "/home/agent/.config/very/long/path/that/goes/on/and/on/and/does/not/fit/in/any/row/of/a/phone/settings.json", { file_path: "/home/agent/.config/very/long/path/that/goes/on/and/on/and/does/not/fit/in/any/row/of/a/phone/settings.json" }, { ok: undefined, output: undefined, ms: undefined });
    if (w.agent.state === "idle") s.say(w.agent.message ?? "Done.", 60 * SECOND).add({ kind: "turn-end", ms: 6 * MIN }, SECOND);
  }
  return s.events;
}

/** A harness whose record can't be read, or a workspace that can't be asked. */
function partly(w: Workspace): ActivityReason | undefined {
  if (w.state !== "running") return "not-running";
  if (!readsSteps(w.harness)) return "harness";
  switch (w.id) {
    case "w_inventory": return "not-answering";
    case "w_docs": return "old-supervisor";
    case "w_sensor": return "error";
    case "w_pagination": return "limit";
  }
}

const EVERY = 9 * SECOND;
const AT_WORK: [ToolCall["tool"], string, string, string][] = [
  ["read", "Read", "src/app.ts", "1\t…"],
  ["command", "Bash", "bun test", TESTS.replace("(fail)", "(pass)").replace("11 pass\n 1 fail", "12 pass\n 0 fail")],
  ["search", "Grep", "TODO", "No matches"],
  ["command", "Bash", "git status --short", " M src/app.ts"],
];
/** What an agent at work did since the demo started: a step every few seconds, which takes a while, and now and then a word about it. */
function present(w: Workspace, from: number, now: number): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  for (let n = 0; n < 400; n++) {
    const at = from + n * EVERY;
    if (at > now) break;
    const base = { at, id: eventId(at, `${w.id}:live${n}`), session: w.id };
    if (n % 6 === 5) { events.push({ ...base, kind: "agent", text: `Step ${n + 1} is fine. Going on with \`${WORK[w.id]?.changes[0]?.path ?? "README.md"}\`.` }); continue; }
    const [tool, name, title, output] = AT_WORK[n % AT_WORK.length]!;
    const done = at + 5 * SECOND;
    events.push({ ...base, kind: "tool", tool, name, title, input: JSON.stringify(tool === "command" ? { command: title } : tool === "read" ? { file_path: title } : { pattern: title }), ...(done <= now ? { ok: true, output, ms: 5000, updatedAt: done } : {}) });
  }
  return events;
}

export class DemoConversations {
  private readonly began = Date.now();
  private firstLook?: number;
  private readonly pasts = new Map<string, ActivityEvent[]>();
  private readonly said = new Map<string, ActivityEvent[]>();
  /** Since when each agent does something, for those that were told to in the demo. */
  private readonly since = new Map<string, number>();

  constructor(private readonly demo: DemoBackend) {}

  /** Somebody told an agent something. */
  say(id: string, text: string): void {
    const at = Date.now();
    this.said.set(id, [...(this.said.get(id) ?? []), { at, id: eventId(at, "said"), kind: "person", text }]);
    if (!this.since.has(id)) this.since.set(id, at + 2 * SECOND);
  }

  list({ id, ...query }: ActivityQuery): ActivityPage {
    const w = this.demo.workspace(id);
    // The first few looks catch Codex before its first step. Then polling fills in the conversation.
    if (id === "w_search_codex" && w.state === "running" && Date.now() - (this.firstLook ??= Date.now()) < 8000) {
      const at = w.createdAt;
      return { ...page([{ id: eventId(at, id + ":000000"), at, kind: "person", text: w.prompt ?? "" }], query, "messages"), why: "nothing-yet" };
    }
    const why = partly(w);
    return { ...page(this.all(w), query, why ? "messages" : "full"), why };
  }

  /** Everything that a search can find: what the chat of this agent has. */
  whole(id: string): { events: ActivityEvent[]; why?: ActivityReason } {
    // Whoever goes from a hit to the chat has to find it there.
    if (id === "w_search_codex") this.firstLook ??= 0;
    const w = this.demo.workspace(id);
    return { events: this.all(w), why: partly(w) };
  }

  private all(w: Workspace): ActivityEvent[] {
    const { id } = w;
    let events = this.pasts.get(id);
    if (!events) this.pasts.set(id, (events = past(w, this.began)));
    const live = w.agent.state === "working" && !partly(w) ? present(w, this.since.get(id) ?? this.began - 20 * SECOND, Date.now()) : [];
    const all = [...events, ...live, ...(this.said.get(id) ?? []), ...this.inbox(w),
      ...(w.restarts ?? []).map((e): ActivityEvent => ({ at: e.at, id: eventId(e.at, "restart"), kind: "message", by: "mindhead", text: restartWords(e) }))];
    if (w.state === "running") for (const c of checkpoints(w)) {
      // One that was taken while the demo runs has a time of its own.
      const at = c.at > this.began ? c.at : Math.min(this.began, w.agent.since) - (60 - c.n) * SECOND;
      all.push({ at, id: eventId(at, `checkpoint:${c.n}`), kind: "checkpoint", n: c.n, text: c.prompt ?? "" });
    }
    return all;
  }

  /** Questions, reports and wishes to publish, as the controller tells of them. */
  private inbox(w: Workspace): ActivityEvent[] {
    return this.demo.state().inbox.filter((i) => i.workspaceId === w.id || i.by === w.id || i.to === w.id).flatMap((i): ActivityEvent[] => [
      { at: i.at, id: eventId(i.at, `inbox:${i.id}`), kind: i.kind === "ask" || i.kind === "skill" ? "question" : i.kind === "publish" ? "publish-request" : "report", inboxId: i.id, by: "agent", text: i.kind === "publish" ? (JSON.parse(i.body) as { title: string }).title : i.body },
      ...(i.answeredAt && i.answer ? [{ at: i.answeredAt, id: eventId(i.answeredAt, `answer:${i.id}`), kind: "answer" as const, inboxId: i.id, by: i.answeredBy ?? (i.to === "user" ? "person" as const : "agent" as const), text: i.answer }] : []),
    ]);
  }
}
