/** The UI's copy of the state, and what this browser remembers for itself. */

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { thrown } from "../shared/prompt.ts";
import type { AppState, SentHow, Workspace } from "../shared/types.ts";
import type { ApiMethod, ApiParams, ApiResult } from "../server/api.ts";
import { progressOf, statusIn, summaryIn } from "./attention.ts";
import { ago } from "./format.ts";
import { parseRoute, type Reading, type Route } from "./route.ts";
import { type Status, workspaceLook } from "./status.ts";
export { ago, firstLine, plural } from "./format.ts";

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
  /** How conversations are read, once somebody picked a way. Until then it depends on the harness. */
  reading?: Reading;
  /** The conversation stays at the left while another tab is open. Not set, it does where there is much room. */
  beside?: boolean;
  besideWidth: number;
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

const DEFAULTS: Prefs = { theme: "dark", terminalSize: 13, besideWidth: 520, diff: "unified", wrap: true, turnTimer: true, cacheTimer: true, picks: {} };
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
  const answer = await res.json();
  if (answer.error) throw thrown(answer);
  return answer.result;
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
    place.set((now) => ({ ...now, hash: "" }));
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

export type { Route } from "./route.ts";
/** How often somebody was sent somewhere goes along: one can be sent to where one is already, to the same line of a file. */
const place = new Cell({ hash: location.hash, visits: 0 });
const arrive = () => place.set((now) => ({ hash: location.hash, visits: now.visits + 1 }));
window.addEventListener("hashchange", arrive);
// Nothing else says that a link leads to where one is.
document.addEventListener("click", (e) => {
  const link = e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[href^="#/"]');
  if (link && link.hash === location.hash && !e.ctrlKey && !e.metaKey && !e.shiftKey) arrive();
});

export const useRoute = (): Route => {
  const { hash } = useCell(place);
  return useMemo(() => parseRoute(hash), [hash]);
};
/** For useVisit() of nav.ts. */
export const useVisits = (): number => useCell(place).visits;

export const go = (to: string) => {
  const before = location.hash;
  location.hash = `#${to}`;
  if (location.hash === before) arrive();
};

/** The same in the place of where one is, so that Back doesn't return to an address that only leads here. */
export const replace = (to: string) => location.replace(`#${to}`);

function useMedia(query: string): boolean {
  return useSyncExternalStore((l) => { const m = matchMedia(query); m.addEventListener("change", l); return () => m.removeEventListener("change", l); }, () => matchMedia(query).matches);
}
/** True on a phone-sized screen. */
export function useNarrow(): boolean { return useMedia("(max-width: 760px)"); }
/** Whether the window is at least this wide, for what CSS can't decide. */
export function useAtLeast(px: number): boolean { return useMedia(`(min-width: ${px}px)`); }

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

/** What to say once something was sent: it is typed at once, except into an agent that is still starting. */
export const sentWords = (words: string) => (how: SentHow): string => (how === "later" ? "It is still starting; it gets this after its task" : how === "started" ? "It wasn't running; started it with this" : how === "unsure" ? "Its workspace hasn't answered yet, so this waits in the queue. It goes in once, not twice" : how === "maybe" ? "Its workspace didn't answer and can't write down what was typed, so this may not have arrived. Look in its terminal before you send it again. It stays in the queue until then" : words);

// ── What to make of a workspace ──────────────────────────────────────────

export type { Status } from "./status.ts";
/** With what waits for the person in it, as everywhere. */
export const statusOf = (w: Workspace, seenAt: number | undefined): Status => statusIn(current(), w, seenAt);

/** "3 at work, 1 to check, 2 next", or nothing when there is nothing left to do. */
export const progress = (projectId: string): string => progressOf(store.get().state?.tasks ?? [], projectId);

/** Its name for a command line is in the way where everybody knows which project this is. */
export const titleOf = (w: Pick<Workspace, "role" | "name">) => (w.role ? "Orchestrator" : w.name);
export const fullTitle = (w: Workspace) => (w.role ? `Orchestrator of ${store.get().state?.projects.find((p) => p.id === w.projectId)?.name ?? "a project"}` : w.name);

/** The one sentence that says the most about it: what it needs, if it needs something, and what it is at otherwise. */
export const summary = (w: Workspace, status: Status): string => summaryIn(current(), w, status);

/** "Working for 5m", "Ready, 5m ago". */
export function since(status: Status, at: number): string {
  const time = ago(at);
  if (time === "now") return workspaceLook(status).label;
  return status === "working" ? `Working for ${time}` : `${workspaceLook(status).label}, ${time} ago`;
}

export function bytes(n: number): string {
  return n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)} GB` : `${Math.round(n / 2 ** 20)} MB`;
}
