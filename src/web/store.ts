/** The UI's copy of the state, and what this browser remembers for itself. */

import { useEffect, useState, useSyncExternalStore } from "react";
import { type AppState, crewOf, type Task, type Workspace } from "../shared/types.ts";
import type { ApiMethod, ApiParams, ApiResult } from "../server/api.ts";

// ── What this browser remembers ──────────────────────────────────────────

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`mindhead.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try { localStorage.setItem(`mindhead.${key}`, JSON.stringify(value)); } catch { /* private window */ }
}

/** A value outside of React that components can follow. */
class Cell<T> {
  private readonly listeners = new Set<() => void>();
  constructor(private value: T, private readonly stored?: string) {}
  get = (): T => this.value;
  set = (next: T | ((now: T) => T)): void => {
    this.value = typeof next === "function" ? (next as (now: T) => T)(this.value) : next;
    if (this.stored) save(this.stored, this.value);
    for (const l of this.listeners) l();
  };
  subscribe = (l: () => void) => (this.listeners.add(l), () => void this.listeners.delete(l));
}

function useCell<T>(cell: Cell<T>): T {
  return useSyncExternalStore(cell.subscribe, cell.get);
}

export interface Prefs {
  theme: "dark" | "light" | "system";
  terminalSize: number;
  sidebar: boolean;
  sidebarWidth: number;
  panel: boolean;
  panelWidth: number;
  panelTab: "changes" | "files" | "environment";
  /** The same for an orchestrator, which has one more. */
  leadTab: "tasks" | "changes" | "files" | "environment";
  diff: "unified" | "split";
  wrap: boolean;
  /** How long an agent's turn has been running, and how long the last one took. */
  turnTimer: boolean;
  /** How long the prompt cache of an agent that isn't working stays warm. */
  cacheTimer: boolean;
  /** What was picked last for a project; it goes before the project's defaults. */
  picks: Record<string, { hostId?: string; harnesses?: string[]; models?: Record<string, string | undefined>; mode?: "agent" | "orchestrator" }>;
  lastProject?: string;
  /** Workspaces whose own login should stay their own. */
  ownLogins?: string[];
}

const DEFAULTS: Prefs = { theme: "dark", terminalSize: 13, sidebar: true, sidebarWidth: 272, panel: true, panelWidth: 320, panelTab: "changes", leadTab: "tasks", diff: "unified", wrap: true, turnTimer: true, cacheTimer: true, picks: {} };
const prefs = new Cell<Prefs>({ ...DEFAULTS, ...load<Partial<Prefs>>("prefs", {}) }, "prefs");

export const usePrefs = () => useCell(prefs);
export const setPrefs = (patch: Partial<Prefs>) => prefs.set((now) => ({ ...now, ...patch }));

const light = matchMedia("(prefers-color-scheme: light)");
function applyTheme(): void {
  const { theme } = prefs.get();
  const dark = theme === "dark" || (theme === "system" && !light.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
prefs.subscribe(applyTheme);
light.addEventListener("change", applyTheme);
applyTheme();

/** When each workspace was last looked at, to tell news from what is known. */
const seen = new Cell<Record<string, number>>(load("seen", {}), "seen");
export const useSeen = () => useCell(seen);
export function markSeen(id: string): void {
  seen.set((now) => ({ ...now, [id]: Date.now() }));
}

export function useStored<T>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState(() => load(key, fallback));
  return [value, (next) => { setValue(next); save(key, next); }];
}
export { load as loadStored, save as saveStored };

// ── The server ───────────────────────────────────────────────────────────

export type Connection = "connecting" | "open" | "lost" | "denied";
interface Snapshot { connection: Connection; state?: AppState; denied?: string }

let token = "";
export const getToken = () => token;
const store = new Cell<Snapshot>({ connection: "connecting" });
const set = (patch: Partial<Snapshot>) => store.set((now) => ({ ...now, ...patch }));

export const useStore = () => useCell(store);
export const useApp = (): AppState => useStore().state!;
/** The same, outside of a component. */
export const current = (): AppState => store.get().state!;

export async function rpc<M extends ApiMethod>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>> {
  let res: Response;
  try {
    res = await fetch(`/api/${method}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(params ?? {}) });
  } catch {
    throw new Error("Mindhead's server doesn't answer");
  }
  if (res.status === 401) set({ connection: "denied" });
  const { result, error } = await res.json();
  if (error) throw new Error(error);
  return result;
}

export function socketUrl(path: string): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`;
}

/** For another browser. It works once, within ten minutes. */
export async function signInLink(): Promise<string> {
  const { code } = (await rpc("login.code" as ApiMethod)) as unknown as { code: string };
  return `${location.origin}/#code=${code}`;
}

/** Trades the code of a sign-in link for the token. */
export async function signIn(link: string): Promise<void> {
  const code = /code=([\w-]+)/.exec(link)?.[1] ?? link.trim();
  const res = await fetch("/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
  const answer = await res.json();
  if (!answer.token) throw new Error(answer.error);
  token = answer.token;
  save("token", token);
  connect();
}

export async function start(): Promise<void> {
  token = load("token", "");
  if (/code=/.test(location.hash)) {
    const link = location.hash;
    // Out of the address bar before anything else.
    history.replaceState(null, "", location.pathname);
    route.set("");
    try { return await signIn(link); } catch (err) { if (!token) return set({ connection: "denied", denied: message(err) }); }
  }
  connect();
}

let events: WebSocket | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;

export function connect(): void {
  clearTimeout(retry);
  const old = events;
  events = undefined;
  old?.close();
  if (!token) return set({ connection: "denied" });
  const socket = new WebSocket(socketUrl("/ws/events"), ["mindhead", token]);
  events = socket;
  socket.onopen = () => set({ connection: "open", denied: undefined });
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.type === "state") set({ state: m.state });
    else if (m.type === "announce") announce(m);
  };
  socket.onclose = async () => {
    if (events !== socket) return;
    set({ connection: store.get().state ? "lost" : "connecting" });
    // A refused token and a server that's away look the same from here.
    const res = await fetch("/api/state", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" }).catch(() => undefined);
    if (res?.status === 401) return set({ connection: "denied" });
    retry = setTimeout(connect, 1500);
  };
}

function announce(a: { workspaceId: string; name: string; state: string; message?: string }): void {
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
  const words: Record<string, string> = { waiting: "needs you", idle: "is done", exited: "has ended" };
  const note = new Notification(`${a.name} ${words[a.state] ?? a.state}`, { body: a.message, tag: a.workspaceId });
  note.onclick = () => { window.focus(); go(`/w/${a.workspaceId}`); note.close(); };
}

// ── Where we are ─────────────────────────────────────────────────────────

export type Route = { page: "home" } | { page: "settings"; section: string; item?: string } | { page: "workspace"; id: string };
const route = new Cell(location.hash);
window.addEventListener("hashchange", () => route.set(location.hash));

export function useRoute(): Route {
  const [, page, a, b] = useCell(route).split("/");
  if (page === "w" && a) return { page: "workspace", id: a };
  if (page === "settings") return { page: "settings", section: a || "general", item: b };
  return { page: "home" };
}

export const go = (to: string) => { location.hash = `#${to}`; };

/** True on a phone-sized screen. */
export function useNarrow(): boolean {
  const query = "(max-width: 760px)";
  return useSyncExternalStore((l) => { const m = matchMedia(query); m.addEventListener("change", l); return () => m.removeEventListener("change", l); }, () => matchMedia(query).matches);
}

/** Again every so often, for "3 min ago". */
export function useClock(everyMs = 20_000): void {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), everyMs); return () => clearInterval(t); }, [everyMs]);
}

// ── Messages ─────────────────────────────────────────────────────────────

export interface Toast { id: number; text: string; bad: boolean; action?: { label: string; run(): void } }
const toasts = new Cell<Toast[]>([]);
let nextToast = 1;
export const useToasts = () => useCell(toasts);
export const dismiss = (id: number) => toasts.set((now) => now.filter((t) => t.id !== id));

export function toast(text: string, opts: { bad?: boolean; action?: Toast["action"] } = {}): void {
  const id = nextToast++;
  toasts.set((now) => [...now.slice(-3), { id, text, bad: opts.bad ?? false, action: opts.action }]);
  // Something to read or to press gets more time.
  setTimeout(() => dismiss(id), opts.bad ? 15_000 : opts.action ? 9000 : 4000);
}

export const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Run something a person asked for, and say so if it doesn't work. */
export async function attempt<T>(job: () => Promise<T>, done?: string | ((r: T) => string)): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    const value = await job();
    if (done) toast(typeof done === "string" ? done : done(value));
    return { ok: true, value };
  } catch (err) {
    toast(message(err), { bad: true });
    return { ok: false };
  }
}

// ── What to make of a workspace ──────────────────────────────────────────

/** Waiting is for a person. Held is for another agent, and nobody else has to do anything about it. */
export type Status = "building" | "working" | "waiting" | "held" | "done" | "ready" | "stopped" | "failed" | "lost";

export function statusOf(w: Workspace, seenAt: number | undefined): Status {
  if (w.state === "creating" || w.state === "removing") return "building";
  if (w.state === "error") return "failed";
  if (w.state === "unreachable") return "lost";
  if (w.state === "stopped") return "stopped";
  if (w.agent.signedOut) return "waiting";
  const app = store.get().state;
  if (w.role && app && crewOf(app.projects.find((p) => p.id === w.projectId)!).paused === "limit") return "waiting";
  switch (w.agent.state) {
    case "starting":
    case "working": return "working";
    case "waiting": return w.agent.asks === "agent" ? "held" : "waiting";
    case "exited":
    case "none": return "stopped";
  }
  // Its turns end while its agents go on. It's done when nothing is left.
  if (w.role) { const open = openTasks(w.projectId); if (open.length) return open.some((t) => t.state === "running") ? "working" : "ready"; }
  // Somebody else is waiting for this one.
  if (w.parentId && app?.workspaces.some((x) => x.id === w.parentId)) return "ready";
  // Finished since anybody looked, and not just sitting at its first prompt.
  return w.agent.message && w.agent.since > (seenAt ?? 0) ? "done" : "ready";
}

export const LABEL: Record<Status, string> = { building: "Setting up", working: "Working", waiting: "Needs you", held: "Waiting for another agent", done: "Done", ready: "Ready", stopped: "Stopped", failed: "Failed", lost: "Can't be reached" };

const openTasks = (projectId: string): Task[] => (store.get().state?.tasks ?? []).filter((t) => t.projectId === projectId && t.state !== "done" && t.state !== "dropped");

/** "3 at work, 1 to check, 2 next", or nothing when there is nothing left to do. */
export function progress(projectId: string): string {
  const open = openTasks(projectId);
  const count = (...states: Task["state"][]) => open.filter((t) => states.includes(t.state)).length;
  return [[count("running"), "at work"], [count("review"), "to check"], [count("failed"), "failed"], [count("waiting"), "next"]].filter(([n]) => n).map(([n, what]) => `${n} ${what}`).join(", ");
}

/** Its name for a command line is in the way where everybody knows which project this is. */
export const titleOf = (w: Pick<Workspace, "role" | "name">) => (w.role ? "Orchestrator" : w.name);
export const fullTitle = (w: Workspace) => (w.role ? `Orchestrator of ${store.get().state?.projects.find((p) => p.id === w.projectId)?.name ?? "a project"}` : w.name);

/** The one sentence that says the most about it. */
export function summary(w: Workspace, status: Status): string {
  if (status === "building") return w.state === "removing" ? "Removing" : (w.progress?.steps.find((s) => s.state === "doing")?.label ?? "Setting up");
  if (status === "failed" || status === "lost") return firstLine(w.detail) || LABEL[status];
  if (w.agent.signedOut && w.state === "running") return "Not signed in";
  if (w.role && w.agent.state !== "waiting") {
    if (status === "waiting") return "Paused after many new agents";
    const line = progress(w.projectId);
    const paused = crewOf(store.get().state!.projects.find((p) => p.id === w.projectId)!).paused;
    if (line && status !== "stopped" && status !== "done") return paused ? `Paused: ${line}` : line;
  }
  if (status === "waiting" || status === "held") return firstLine(w.agent.message) || "Waiting for an answer";
  if (status === "stopped") return w.state === "stopped" ? "Stopped" : "The agent has ended";
  if (status === "working") return firstLine(w.prompt) || "Working";
  return firstLine(w.agent.message) || firstLine(w.prompt) || "Waiting for a task";
}

/** Without Markdown's marks, which only make sense when they're rendered. */
export const firstLine = (text: string | undefined) => (text ?? "").trim().split("\n")[0]!.replace(/[*`]+|^#+ |(?<!\w)_|_(?!\w)/g, "");
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ago(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}

/** "Working for 5m", "Ready, 5m ago". */
export function since(status: Status, at: number): string {
  const time = ago(at);
  if (time === "now") return LABEL[status];
  return status === "working" ? `Working for ${time}` : `${LABEL[status]}, ${time} ago`;
}

export function bytes(n: number): string {
  return n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)} GB` : `${Math.round(n / 2 ** 20)} MB`;
}
