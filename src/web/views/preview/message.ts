/**
 * What an agent is told about a page: the elements a person pointed at, and
 * the page's errors. No React here, so it can be tested.
 *
 * Whatever the page says could be written to be read by the agent, so all of it
 * is quoted, see quote.ts.
 */

import { withoutControls } from "../../../shared/plain.ts";
import type { PickedElement, PreviewError } from "../../../shared/preview.ts";
import { plural } from "../../format.ts";
import { block, cut, dataFrom, quoted, withoutBlanks } from "../../quote.ts";

export { block, quoted };

export const MESSAGE_LIMITS = {
  picks: 10,
  note: 2000,
  /** Of HTML, for one element, and for all of them together. */
  html: 3000,
  allHtml: 9000,
  errors: 20,
  message: 1000,
  stack: 1500,
  /** Of all errors. What doesn't fit is counted. */
  allErrors: 16_000,
} as const;

export interface Pick {
  id: string;
  element: PickedElement;
  /** What the person wrote. */
  note: string;
}

/** Where the page is: its address in the frame isn't one that the agent knows. */
export interface Here {
  port: number;
  /** Of the frame, and of the forward behind it. */
  origins: string[];
  /** Other ports of the workspace that are shown, which a frame in the page can be from. */
  beside?: { port: number; origin: string }[];
}

/** The workspace's own address in place of the one the window sees, wherever it comes up. */
export function asInside(text: string, { port, origins, beside = [] }: Here): string {
  const inside = new Map([...beside.map((b) => [b.origin, b.port] as const), ...origins.map((origin) => [origin, port] as const)].filter(([origin]) => origin));
  if (!inside.size) return text;
  // All at once: what one becomes may be what another is.
  const any = [...inside.keys()].map((origin) => origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return text.replaceAll(new RegExp(`(?:${any})(?!\\d)`, "g"), (origin) => `http://localhost:${inside.get(origin)}`);
}

const DATA = dataFrom("the page");

// ── Elements ─────────────────────────────────────────────────────────────

/** The path or address and the place in it. */
export const placeText = (file: string, line?: number, column?: number) => `${file}${line ? `:${line}${column ? `:${column}` : ""}` : ""}`;

/** What it is, in a few words: "button “Buy”". */
export function nameOf({ role, tag, name, text }: PickedElement): string {
  const said = (name || text).replace(/\s+/g, " ").trim();
  return `${role ?? tag}${said ? ` “${cut(said, 60)}”` : ""}`;
}

/** The ones that say the most about how it looks, without what is there anyway. */
const TELLING = ["color", "background-color", "font-size", "font-weight", "font-family", "display", "position", "margin", "padding", "border", "border-radius", "gap", "text-align"];
export function stylesOf({ styles }: PickedElement, max = 8): [string, string][] {
  return TELLING.flatMap((name) => { const value = styles[name]; return value && !(name === "position" && value === "static") ? [[name, value] as [string, string]] : []; }).slice(0, max);
}

/** `files` has the workspace's own path for a file that the page named, where there is one. */
export function picksMessage(picks: readonly Pick[], here: Here, files: ReadonlyMap<string, string> = new Map()): string {
  const all = picks.slice(0, MESSAGE_LIMITS.picks);
  const url = (at: string) => quoted(asInside(at, here), 500);
  const pages = new Set(all.map((p) => p.element.url));
  const html = Math.min(MESSAGE_LIMITS.html, Math.floor(MESSAGE_LIMITS.allHtml / Math.max(1, all.length)));
  const parts = all.map(({ element: e, note }, i) => {
    const s = e.source;
    const file = s?.file && (files.get(s.file) ?? s.file);
    const said = cut(withoutControls(note).trim(), MESSAGE_LIMITS.note);
    return [
      `${all.length > 1 ? `${i + 1}. ` : ""}${said || "(Nothing written about this one.)"}`,
      "",
      `- Element: ${quoted(nameOf(e), 120)}, selector ${[...(e.hosts ?? []), e.selector].map((sel) => quoted(sel, 600)).join(", and in its shadow root ")}`,
      ...(file ? [`- Source: ${quoted(placeText(file, s.line, s.column), 500)}`] : []),
      ...(s?.components?.length ? [`- Component: ${s.components.slice(0, 5).map((c) => quoted(c, 80)).join(" in ")}`] : []),
      ...(pages.size > 1 ? [`- Page: ${url(e.url)}`] : []),
      `- Size: ${Math.round(e.box.width)} × ${Math.round(e.box.height)} px`,
      ...(stylesOf(e).length ? [`- Styles: ${quoted(stylesOf(e).map(([k, v]) => `${k}: ${v}`).join("; "), 600)}`] : []),
      `- HTML${e.cut || e.html.length > html ? ", cut short" : ""}:`,
      "",
      block(asInside(e.html, here), html, "html"),
    ].join("\n");
  });
  const which = all.length === 1 ? "an element" : plural(all.length, "element");
  const where = pages.size === 1 ? ` at ${url(all[0]!.element.url)}` : ` on port ${here.port}`;
  return withoutBlanks([`In the preview${where} I picked ${which}. ${DATA}`, ...parts].join("\n\n"));
}

// ── Errors ───────────────────────────────────────────────────────────────

export const KINDS: Record<PreviewError["kind"], string> = {
  error: "Uncaught error",
  rejection: "Unhandled rejection",
  console: "Console",
  network: "Failed request",
  resource: "Didn't load",
  csp: "Blocked by the page's policy",
};
export const kindOf = (e: PreviewError) => (e.kind === "console" ? `Console ${e.level}` : KINDS[e.kind]);

/** The message lists two errors as one when this is the same. */
export const sameKey = (e: PreviewError) => JSON.stringify([e.kind, e.level, e.message, e.source, e.request, e.frame]);

/** The same mistake is one, however often the page lists it. */
export function merged(errors: readonly PreviewError[]): PreviewError[] {
  const all = new Map<string, PreviewError>();
  for (const e of errors) {
    const key = sameKey(e);
    const known = all.get(key);
    all.set(key, known ? { ...known, count: known.count + e.count, first: Math.min(known.first, e.first), last: Math.max(known.last, e.last) } : e);
  }
  return [...all.values()];
}

/** "3 errors and 1 warning" */
export function countText(errors: readonly PreviewError[], and = " and ", kind = ""): string {
  const warnings = errors.filter((e) => e.level === "warning").length;
  return [errors.length - warnings && plural(errors.length - warnings, `${kind}error`), warnings && plural(warnings, `${kind}warning`)].filter(Boolean).join(and);
}

/** Goes on after what is said of the page now: ", and 3 from earlier loads". Warnings only count when there is nothing else. */
export function earlierText(earlier: readonly PreviewError[]): string {
  const errors = earlier.filter((e) => e.level === "error").length;
  return earlier.length ? `, and ${errors || plural(earlier.length, "warning")} from earlier loads` : "";
}

/** What to say of a page with parts that the script can't get into. */
export function elsewhereText(hosts: readonly string[]): string {
  const [last, ...rest] = hosts.length > 3 ? [`${hosts.length - 2} other places`, hosts[1]!, hosts[0]!] : [...hosts].reverse();
  if (!last) return "";
  return `${rest.length ? "Parts of this page come from" : "Part of this page comes from"} ${rest.length ? `${rest.reverse().join(", ")} and ${last}` : last} and can't be watched.`;
}

/** A stack without the message that some browsers repeat at its top. */
export function stackOf(e: PreviewError): string {
  const stack = e.stack ?? "";
  return stack.startsWith(e.message) ? stack.slice(e.message.length).replace(/^\n/, "") : stack;
}

type ErrorsOptions = { files?: ReadonlyMap<string, string>; itself?: boolean };

export const errorsMessage = (errors: readonly PreviewError[], here: Here, options?: ErrorsOptions): string => errorsTold(errors, here, options).text;

/**
 * The message, and which of the errors are in it: the others are only counted there, so the agent doesn't know them yet.
 * `itself` when nobody pressed a button for it. `files` as for elements, by the address in the stack.
 */
export function errorsTold(errors: readonly PreviewError[], here: Here, { files = new Map(), itself }: ErrorsOptions = {}): { text: string; listed: PreviewError[] } {
  const all = merged(errors);
  const pages = [...new Set(errors.map((e) => e.page))];
  /** Said with each when they are of several: the same one can be from more than one. */
  const from = (e: PreviewError) => {
    if (pages.length < 2) return "";
    const key = sameKey(e);
    const on = [...new Set(errors.filter((o) => sameKey(o) === key).map((o) => o.page))].filter(Boolean);
    return on.length ? `, at ${on.slice(0, 3).map((page) => quoted(asInside(page, here), 500)).join(" and ")}${on.length > 3 ? ` and ${on.length - 3} more` : ""}` : "";
  };
  const parts: string[] = [];
  let size = 0;
  for (const e of all.slice(0, MESSAGE_LIMITS.errors)) {
    const file = e.source && files.get(e.source.url);
    const at = e.source && placeText(e.source.url, e.source.line, e.source.column);
    const stack = stackOf(e);
    const part = [
      `${parts.length + 1}. ${kindOf(e)}${e.count > 1 ? `, ${e.count} times` : ""}${file ? `, in the file ${quoted(file, 500)}` : ""}${e.frame ? `, in the frame ${quoted(asInside(e.frame, here), 500)}` : ""}${from(e)}:`,
      "",
      block(asInside([cut(e.message, MESSAGE_LIMITS.message), stack ? cut(stack, MESSAGE_LIMITS.stack) : at ? `at ${at}` : ""].filter(Boolean).join("\n"), here), MESSAGE_LIMITS.message + MESSAGE_LIMITS.stack + 500, "text"),
    ].join("\n");
    if (size + part.length > MESSAGE_LIMITS.allErrors) break;
    size += part.length;
    parts.push(part);
  }
  const left = all.length - parts.length;
  const where = pages.length === 1 && pages[0] ? `the page at ${quoted(asInside(pages[0], here), 500)}` : `the page on port ${here.port}`;
  const inIt = new Set(all.slice(0, parts.length).map(sameKey));
  const text = withoutBlanks([
    `${itself ? "Mindhead passes this on from the preview: " : "In the preview, "}${where} has ${itself ? "new errors" : countText(all)}. Find the cause and fix it. ${DATA} Line numbers are those of the code as the browser got it, which a build may have changed.`,
    ...parts,
    ...(left ? [`And ${left} more that ${left === 1 ? "isn't" : "aren't"} listed here.`] : []),
  ].join("\n\n"));
  return { text, listed: errors.filter((e) => inIt.has(sameKey(e))) };
}
