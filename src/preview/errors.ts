/**
 * What goes wrong on a page, from the moment the script is there. ErrorLog only
 * keeps the list and knows nothing of a browser. watchErrors() fills one from a
 * page; something else could, for example a browser that an agent runs.
 */

import { PREVIEW_LIMITS, PREVIEW_SCRIPT, type PreviewError } from "../shared/preview.ts";

export type Entry = Omit<PreviewError, "id" | "count" | "first" | "last">;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export class ErrorLog {
  private kept = new Map<string, PreviewError>();
  private changed = new Set<PreviewError>();
  private last = 0;

  /** `tell` hears of each error, and whether it is a new one. */
  constructor(private readonly tell: (added: boolean) => void = () => {}, private readonly max: number = PREVIEW_LIMITS.errors) {}

  /** `times` for one that somebody else has counted already. */
  add(entry: Entry, now = Date.now(), times = 1): void {
    const { source, request } = entry;
    const e: Entry = {
      ...entry,
      message: cut(entry.message, PREVIEW_LIMITS.message),
      page: cut(entry.page, PREVIEW_LIMITS.url),
      ...(entry.frame ? { frame: cut(entry.frame, PREVIEW_LIMITS.url) } : {}),
      ...(entry.stack ? { stack: cut(entry.stack, PREVIEW_LIMITS.stack) } : {}),
      ...(source ? { source: { ...source, url: cut(source.url, PREVIEW_LIMITS.url) } } : {}),
      ...(request ? { request: { ...request, method: cut(request.method, 20), url: cut(request.url, PREVIEW_LIMITS.url) } } : {}),
    };
    // Not the stack: the same mistake in a loop, or in each row of a list, is one.
    const key = JSON.stringify([e.kind, e.level, e.message, e.source?.url, e.source?.line, e.source?.column, e.request?.method, e.request?.url, e.request?.status, e.frame]);
    const known = this.kept.get(key);
    if (known) {
      known.count += times;
      known.last = now;
      this.changed.add(known);
    } else {
      const added: PreviewError = { ...e, id: ++this.last, count: times, first: now, last: now };
      this.kept.set(key, added);
      this.changed.add(added);
      if (this.kept.size > this.max) {
        const [oldest, gone] = this.kept.entries().next().value!;
        this.kept.delete(oldest);
        this.changed.delete(gone);
      }
    }
    this.tell(!known);
  }

  all(): PreviewError[] {
    return [...this.kept.values()].map((e) => ({ ...e }));
  }

  /** What is new or came up again since this was last asked. */
  news(): PreviewError[] {
    const news = [...this.changed].map((e) => ({ ...e }));
    this.changed.clear();
    return news;
  }

  clear(): void {
    this.kept.clear();
    this.changed.clear();
  }
}

/** What console.error got, about as the browser's own console would write it, but never long. */
export function format(args: unknown[]): string {
  const rest = [...args];
  let out = "";
  if (typeof rest[0] === "string") {
    out = (rest.shift() as string).slice(0, PREVIEW_LIMITS.message).replace(/%([sdifoOc%])/g, (all, how: string) => {
      if (how === "%") return "%";
      if (!rest.length) return all;
      const value = rest.shift();
      if (how === "c") return "";
      if (how === "d" || how === "i") return typeof value === "symbol" ? "NaN" : String(parseInt(String(value), 10));
      if (how === "f") return typeof value === "symbol" ? "NaN" : String(parseFloat(String(value)));
      return show(value, how === "s" ? 0 : 2);
    });
  }
  for (const value of rest.slice(0, 20)) {
    if (out.length > PREVIEW_LIMITS.message) break;
    out += `${out ? " " : ""}${show(value, 2)}`;
  }
  return cut(out, PREVIEW_LIMITS.message);
}

/** `quote` is for strings inside of something. Never runs a getter. */
function show(value: unknown, depth: number, quote = false): string {
  try {
    if (typeof value === "string") return quote ? JSON.stringify(cut(value, 200)) : value.slice(0, PREVIEW_LIMITS.message);
    if (typeof value === "function") return `ƒ ${value.name || "anonymous"}`;
    if (typeof value === "bigint") return `${value}n`;
    if (typeof value !== "object" || value === null) return String(value);
    if (value instanceof Error) return quote ? `${value.name}: ${cut(value.message, 200)}` : said(value);
    if (typeof Element !== "undefined" && value instanceof Element) return `<${value.localName}${value.id ? `#${value.id}` : ""}>`;
    if (value instanceof Date) return String(value);
    const name = Object.getPrototypeOf(value)?.constructor?.name;
    if (Array.isArray(value)) {
      if (depth <= 0) return `Array(${value.length})`;
      return `[${value.slice(0, 20).map((v) => show(v, depth - 1, true)).join(", ")}${value.length > 20 ? ", …" : ""}]`;
    }
    const prefix = name && name !== "Object" ? `${name} ` : "";
    if (depth <= 0) return `${prefix}{…}`;
    const keys = Object.keys(value);
    const parts = keys.slice(0, 20).map((key) => {
      const d = Object.getOwnPropertyDescriptor(value, key);
      return `${key}: ${d && "value" in d ? show(d.value, depth - 1, true) : "(…)"}`;
    });
    return `${prefix}{${parts.join(", ")}${keys.length > 20 ? ", …" : ""}}`;
  } catch { return "(can't be shown)"; }
}

const said = (err: Error) => `${err.name || "Error"}: ${err.message}`;

/** The first place in a stack that isn't ours. */
export function placeIn(stack: string | undefined): PreviewError["source"] {
  for (const line of stack?.split("\n") ?? []) {
    if (line.includes(PREVIEW_SCRIPT)) continue;
    const [, url, l, column] = /((?:https?|file|blob|webpack[\w-]*):[^\s()]+?):(\d+):(\d+)\)?\s*$/.exec(line) ?? [];
    if (url) return { url, line: Number(l), column: Number(column) };
  }
  return undefined;
}

/** Without the lines of a stack that are ours. */
const theirs = (stack: string | undefined) => stack?.split("\n").filter((line) => !line.includes(PREVIEW_SCRIPT)).join("\n").trim() || undefined;

/** `busy` says whether our own script is loading something right now, which the page's policy may not allow. */
export function watchErrors(log: ErrorLog, busy: () => boolean = () => false): void {
  const add = (entry: Omit<Entry, "page">) => { try { log.add({ ...entry, page: location.href }); } catch { /* never the page's problem */ } };
  /** Whatever was thrown: often no Error at all. */
  const thrown = (value: unknown) => {
    const err = value instanceof Error ? value : undefined;
    return { message: err ? said(err) : show(value, 2), stack: theirs(typeof err?.stack === "string" ? err.stack : undefined) };
  };

  window.addEventListener("error", (e) => {
    const el = e.target;
    if (el instanceof Element) {
      const url = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src || (el as HTMLLinkElement).href;
      return add({ kind: "resource", level: "error", message: `<${el.localName}> didn't load: ${url || "it has no address"}`, ...(typeof url === "string" && url ? { request: { method: "GET", url } } : {}) });
    }
    const { message, stack } = e.error === undefined || e.error === null ? { message: e.message, stack: undefined } : thrown(e.error);
    add({ kind: "error", level: "error", message: message || e.message, stack, source: e.filename ? { url: e.filename, line: e.lineno, column: e.colno } : placeIn(stack) });
  }, true);

  window.addEventListener("unhandledrejection", (e) => {
    const { message, stack } = thrown(e.reason);
    add({ kind: "rejection", level: "error", message, stack, source: placeIn(stack) });
  });

  document.addEventListener("securitypolicyviolation", (e) => {
    // The page's own requests go through our fetch as well, so they carry our name, too.
    const ours = !!e.sourceFile?.includes(PREVIEW_SCRIPT);
    if (ours && busy()) return;
    add({ kind: "csp", level: e.disposition === "report" ? "warning" : "error", message: `Content-Security-Policy ${e.disposition === "report" ? "would block" : "blocked"} ${e.blockedURI || "something"} (${e.effectiveDirective})`, ...(e.sourceFile && !ours ? { source: { url: e.sourceFile, line: e.lineNumber, column: e.columnNumber } } : {}) });
  });

  let inside = false;
  for (const [name, level] of [["error", "error"], ["warn", "warning"]] as const) {
    const before = console[name];
    console[name] = function (this: unknown, ...args: unknown[]) {
      // Showing a value may run the page's code, and that may write here again.
      if (!inside) {
        inside = true;
        try {
          const err = args.find((a) => a instanceof Error) as Error | undefined;
          const stack = theirs((err ?? new Error()).stack)?.replace(/^Error\n/, "");
          add({ kind: "console", level, message: format(args), stack, source: placeIn(stack) });
        } catch { /* never the page's problem */ } finally { inside = false; }
      }
      return before.apply(this, args);
    };
  }

  const full = (url: string) => { try { return new URL(url, document.baseURI).href; } catch { return url; } };
  const failed = (method: string, url: string, status?: number, why = "no answer") => add({ kind: "network", level: "error", message: `${method} ${full(url)} ${status ? `answered ${status}` : `failed: ${why}`}`, request: { method, url: full(url), ...(status ? { status } : {}) } });

  const fetched = window.fetch;
  if (fetched) window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
    const answer = fetched.apply(this as typeof globalThis, args);
    try {
      const [what, init] = args;
      const asked = what instanceof Request ? what : undefined;
      const method = String(init?.method ?? asked?.method ?? "GET").toUpperCase();
      const url = asked?.url ?? String(what);
      // Beside the page's own handling, which stays the only one that counts for "unhandled".
      answer.then((r) => { if (r.status >= 400) failed(method, url, r.status); }, (err) => { if (err?.name !== "AbortError") failed(method, url, undefined, show(err?.message ?? err, 0)); });
    } catch { /* never the page's problem */ }
    return answer;
  } as typeof fetch;

  const asked = new WeakMap<XMLHttpRequest, { method: string; url: string }>();
  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    try { asked.set(this, { method: String(args[0]).toUpperCase(), url: String(args[1]) }); } catch { /* it throws below */ }
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof open;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, ...args) {
    const q = asked.get(this);
    if (q) {
      this.addEventListener("load", () => { if (this.status >= 400) failed(q.method, q.url, this.status); }, { once: true });
      this.addEventListener("error", () => failed(q.method, q.url), { once: true });
      this.addEventListener("timeout", () => failed(q.method, q.url, undefined, "it took too long"), { once: true });
    }
    return send.apply(this, args);
  };
}
