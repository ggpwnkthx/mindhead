import { restartWords } from "../shared/history.ts";
import { eventId, limitOf, page, readsSteps, tools, type ActivityReason, type ActivityEvent, type ActivityPage, type ActivityQuery } from "../shared/activity.ts";
import type { Checkpoint, Workspace } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { plain, time } from "./untrusted.ts";

const count = (x: unknown) => typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(1e9, Math.floor(x))) : undefined;
const clean = (x: unknown, n: number) => typeof x === "string" ? plain(x.slice(0, n), n) : "";
const title = (x: unknown, n: number) => clean(x, n).replace(/\s+/g, " ");

/** The workspace can only speak for the transcript, never for the controller. */
export function transcript(raw: unknown, thinking = false): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  if (!Array.isArray(raw)) return events;
  for (const e of raw.slice(0, 100)) {
    if (typeof e?.id !== "string" || e.id.length > 120 || typeof e.at !== "number") continue;
    const at = time(e.at);
    const key = /^\d{16}:(g:[a-f0-9]{1,16}:\d{16}:\d{6})$/.exec(e.id)?.[1];
    if (!key || !at) continue;
    const base = { id: eventId(at, key), at, session: key.split(":")[1] };
    const kind = e.kind;
    switch (kind) {
      case "person":
      case "agent": {
        const text = clean(e.text, 12000);
        if (text) events.push({ ...base, kind, text });
        break;
      }
      case "thinking":
        if (thinking) events.push({ ...base, kind, length: count(e.length) ?? 0 });
        break;
      case "turn-start":
      case "turn-end":
        events.push({ ...base, kind, ms: count(e.ms) });
        break;
      case "tool":
        events.push({
          ...base, kind, name: title(e.name, 128), title: title(e.title, 300),
          tool: tools.includes(e.tool) ? e.tool : "other", input: clean(e.input, 8000),
          output: typeof e.output === "string" ? clean(e.output, 8000) : undefined,
          ok: typeof e.ok === "boolean" ? e.ok : undefined, ms: count(e.ms),
          added: count(e.added), removed: count(e.removed),
          diff: typeof e.diff === "string" ? clean(e.diff, 4000) : undefined,
          updatedAt: e.updatedAt === undefined ? undefined : Math.max(at, time(e.updatedAt)),
        });
    }
  }
  return events;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Match one delivery at a time. Repeating the same prompt later is a new event. */
export function merge(held: ActivityEvent[], written: ActivityEvent[]) {
  const sent = held.flatMap(e => e.kind === "message" || e.kind === "person" || e.kind === "agent"
    ? [{ e, text: norm(e.text) }] : []);
  const out = new Map(held.map(e => [e.id, e]));
  for (const e of written) {
    if (e.kind === "person" || e.kind === "agent") {
      const text = norm(e.text);
      const i = sent.findIndex(s => (s.e.kind === "agent") === (e.kind === "agent") &&
        (Math.abs(s.e.at - e.at) < 120000 || s.e.id.endsWith(":prompt")) && (text === s.text ||
          (s.e.id.endsWith(":prompt") && s.text.length > 30 && text.includes(s.text)) ||
          (Math.min(text.length, s.text.length) >= 3900 && (text.startsWith(s.text) || s.text.startsWith(text)))));
      if (i >= 0) {
        const saved = sent.splice(i, 1)[0]!.e;
        if ("text" in saved && e.text.length > saved.text.length) out.set(saved.id, { ...saved, text: e.text });
        continue;
      }
    }
    out.set(e.id, e);
  }
  return [...out.values()].sort((a, b) => a.id < b.id ? -1 : 1);
}

function held(app: Controller, w: Workspace) {
  const { store } = app;
  const events: ActivityEvent[] = [];
  const say = (at: number, key: string, text: string, by: "person" | "agent" | "mindhead", own = false) => {
    const base = { at, id: eventId(at, key), text: clean(text, 20000) };
    events.push(by === "person" || own ? { ...base, kind: own ? "agent" : "person" } : { ...base, kind: "message", by });
  };
  for (const e of w.restarts ?? []) say(e.at, "restart", restartWords(e), "mindhead");
  if (w.prompt) say(w.createdAt, "prompt", w.prompt, w.parentId ? "agent" : "person");
  const items = store.inbox.all().filter(i => i.workspaceId === w.id || i.by === w.id || i.to === w.id);
  const reports = new Set(items.filter(i => i.workspaceId === w.id && i.kind === "report").map(i => norm(i.body)));
  const seen = new Set<string>();
  for (const s of store.said.get(w.id)?.said ?? []) {
    const own = s.by === "agent" && s.own !== false;
    if (own && reports.has(norm(s.text))) continue;
    let key = `said:${s.by}:${Bun.hash(s.text)}`;
    while (seen.has(eventId(s.at, key))) key += "+";
    seen.add(eventId(s.at, key));
    say(s.at, key, s.text, s.by, own);
  }
  for (const i of items) {
    let text = i.body;
    if (i.kind === "publish") {
      try { text = JSON.parse(i.body).title || "Publish branch"; } catch { text = "Publish branch"; }
    }
    events.push({ at: i.at, id: eventId(i.at, "inbox:" + i.id), inboxId: i.id, by: "agent",
      kind: i.kind === "ask" || i.kind === "skill" ? "question" : i.kind === "publish" ? "publish-request" : "report", text: clean(text, 12000) });
    if (i.answeredAt && i.answer) events.push({ at: i.answeredAt, id: eventId(i.answeredAt, "answer:" + i.id),
      kind: "answer", inboxId: i.id, by: i.answeredBy ?? (i.to === "user" ? "person" : "agent"), text: clean(i.answer, 12000) });
  }
  for (const n of store.notes.all()) if (n.workspaceId === w.id && n.sentAt)
    events.push({ at: n.sentAt, id: eventId(n.sentAt, "note:" + n.id), kind: "note", path: clean(n.path, 500), line: n.line, text: clean(n.body, 4000) });
  return events;
}

/** Only small state transitions are saved. Tool input and output stay in the workspace. */
export class Activity {
  private history = new Map<string, ActivityEvent[]>();
  private checked = new Map<string, number>();

  private warnings = new Map<string, number>();

  private warn(id: string, reason: string) {
    const key = id + ":" + reason;
    const now = Date.now();
    if (now - (this.warnings.get(key) ?? 0) < 60000) return;
    this.warnings.delete(key);
    this.warnings.set(key, now);
    if (this.warnings.size > 100) this.warnings.delete(this.warnings.keys().next().value!);
    // Never log a workspace's arbitrary reply or transcript.
    console.warn(`Activity for ${title(id, 80)}: ${reason}`);
  }

  constructor(private app: Controller) {
    app.on?.("state", () => {
      for (const w of app.workspaces.all()) this.observe(w);
      for (const id of this.history.keys()) if (!app.store.workspaces.get(id)) {
        this.history.delete(id);
        this.checked.delete(id);
        app.store.settings.delete("activity:" + id);
      }
    });
  }

  private observe(w: Workspace, extra: ActivityEvent[] = []) {
    const id = "activity:" + w.id;
    const old: ActivityEvent[] = this.history.get(w.id) ?? JSON.parse(this.app.store.settings.get(id)?.value ?? "[]");
    const events = new Map(old.map(e => [e.id, e]));
    for (const e of extra) if (!events.has(e.id)) {
      // Git timestamps have only second precision and automatic checkpoints
      // can arrive after a poll has already passed that second.
      events.set(e.id, { ...e, updatedAt: Date.now() });
    }
    const add = (kind: "start" | "exit" | "signed-out" | "turn-start" | "turn-end", at?: number, ms?: number) => {
      if (!at) return;
      const id = eventId(at, kind);
      events.set(id, { id, at, kind, ms });
    };
    add("start", w.agentStart?.at ?? w.launchedAt);
    if (w.agent.state === "exited") add("exit", w.agent.since);
    if (w.agent.signedOut) add("signed-out", w.agent.since);
    const turn = w.agent.turn;
    if (turn) {
      add("turn-start", turn.at);
      if (turn.ms !== undefined) add("turn-end", turn.at + turn.ms, turn.ms);
    }
    const last = this.app.origins.published(w.id);
    if (last && !old.some(e => e.kind === "publish" && e.head === title(last.head, 64) && e.branch === title(last.branch, 250))) {
      // Origin remembers the head but no timestamp. Use the first observation.
      const at = Date.now();
      const key = eventId(at, "publish");
      events.set(key, { id: key, at, kind: "publish", branch: title(last.branch, 250), head: title(last.head, 64) });
    }
    if (w.role === "orchestrator") for (const t of this.app.store.tasks.all()) {
      if (t.projectId !== w.projectId) continue;
      const task = (state: typeof t.state, at: number) => {
        const key = eventId(at, `task:${t.id}:${state}`);
        events.set(key, { id: key, at, kind: "task", taskId: t.id, name: title(t.name, 250), state });
      };
      const previous = old.findLast(e => e.kind === "task" && e.taskId === t.id);
      // Don't bring an old task back as new when it rolls out of history.
      if (!previous && old.length >= 400 && (t.endedAt ?? t.startedAt ?? t.at) < old[0]!.at) continue;
      if (!previous) {
        task("waiting", t.at);
        if (t.startedAt) task("running", t.startedAt);
      }
      if (previous?.kind === "task" ? previous.state !== t.state : !["waiting", "running"].includes(t.state))
        task(t.state, t.endedAt ?? Date.now());
    }
    if (events.size === old.length) {
      this.history.set(w.id, old);
      return old;
    }
    const next = [...events.values()].sort((a, b) => a.at - b.at).slice(-400);
    this.history.set(w.id, next);
    const value = JSON.stringify(next);
    if (value !== JSON.stringify(old)) this.app.store.settings.put({ id, value });
    return next;
  }

  private checkpoint(c: Partial<Checkpoint>): ActivityEvent[] {
    const at = time(c?.at), n = count(c?.n);
    if (!at || !n) return [];
    const text = title(c.label || c.prompt || c.why, 300);
    return [{ id: eventId(at, "checkpoint:" + n), at, kind: "checkpoint", n, text }];
  }

  async take(id: string, label?: string) {
    const taken = await this.app.checkpoints.take(id, label);
    this.observe(this.app.workspaces.get(id), this.checkpoint(taken));
    return taken;
  }

  async restore(p: { id: string; n: number; branch?: boolean; tell?: boolean; anyway?: boolean }) {
    const result = await this.app.checkpoints.restore(p.id, p);
    // The undo checkpoint alone doesn't prove the restore succeeded.
    const at = Date.now();
    this.checked.delete(p.id);
    this.observe(this.app.workspaces.get(p.id), [
      { id: eventId(at, "restore:" + result.undo), at, kind: "restore", n: result.n, text: "" },
    ]);
    return result;
  }

  private async checkpoints(id: string) {
    if (Date.now() - (this.checked.get(id) ?? 0) < 5000) return [];
    this.checked.set(id, Date.now());
    const raw = await this.app.workspaces.link(id).call<unknown>("activity.checkpoints", {}, 2500);
    return Array.isArray(raw) ? raw.slice(0, 100).flatMap(c => this.checkpoint(c)) : [];
  }

  async list(p: ActivityQuery): Promise<ActivityPage> {
    const w = this.app.workspaces.get(p.id);
    const query = {
      harness: w.harness, thinking: p.thinking === true, limit: limitOf(p.limit),
      before: typeof p.before === "number" ? p.before : clean(p.before, 256) || undefined,
      cursor: p.before ? undefined : clean(p.cursor, 256) || undefined,
    };
    let raw: any, checkpoints: ActivityEvent[] = [];
    let why: ActivityReason | undefined = "not-running";
    if (w.state === "running") {
      try {
        [raw, checkpoints] = await Promise.all([
          this.app.workspaces.link(w.id).call("activity.list", { ...query, limit: 100 }, 3000),
          this.checkpoints(w.id).catch(() => { this.warn(w.id, "checkpoint read failed"); return []; }),
        ]);
        if (!Array.isArray(raw?.events)) why = "error";
        else if (raw.coverage === "full") {
          why = undefined;
          if (raw.sessionFailed === true) this.warn(w.id, "session read failed");
        } else if (raw.coverage !== "messages") why = "error";
        else if (!readsSteps(w.harness)) why = "harness";
        else if (raw.why === undefined) why = "old-supervisor";
        else why = ["nothing-yet", "limit", "error"].includes(raw.why) ? raw.why : "error";
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        why = message === "unknown request activity.list" ? "old-supervisor"
          : /timed out|workspace link (is )?closed/.test(message) ? "not-answering" : "error";
      }
      if (why && why !== "harness" && why !== "nothing-yet") this.warn(w.id, why);
    }
    // Each harness reads its own files in the same home volume.
    const older = w.state !== "running" ? [] : await Promise.all((w.previousHarnesses ?? [])
      .filter(h => h !== w.harness && readsSteps(h)).map(async harness => {
        try {
          return await this.app.workspaces.link(w.id).call<ActivityPage>("activity.list", { ...query, harness, limit: 100 }, 3000);
        } catch { this.warn(w.id, "session read failed"); }
      }));
    const coverage = why ? "messages" : "full";
    const history = this.observe(this.app.workspaces.get(p.id), checkpoints).filter(e => coverage === "messages" || (e.kind !== "turn-start" && e.kind !== "turn-end"));
    const all = merge([...held(this.app, w), ...history], [...transcript(raw?.events, query.thinking), ...older.flatMap(p => transcript(p?.events, query.thinking))]);
    const answer = page(all, query, coverage);
    if (why) answer.why = why;
    answer.more ||= raw?.more === true || older.some(p => p?.more === true);
    return answer;
  }
}
