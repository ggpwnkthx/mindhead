/** An element of a page in words that lead an agent to it. */

import { PREVIEW_LIMITS, type PickedElement, type PreviewError } from "../shared/preview.ts";
import { placeIn } from "./errors.ts";
import { selectorFor } from "./selector.ts";
import { written } from "./source-map.ts";

const STYLES = ["display", "position", "color", "background-color", "font-family", "font-size", "font-weight", "line-height", "text-align", "margin", "padding", "border", "border-radius", "gap", "flex-direction", "justify-content", "align-items", "grid-template-columns", "overflow", "z-index", "opacity", "visibility"];
/** Not worth a word when they are like this. */
const USUAL = new Set(["normal", "none", "auto", "static", "0px", "visible", "start", "0px none", "rgba(0, 0, 0, 0)"]);

export async function describe(el: Element, fetched: typeof fetch): Promise<PickedElement> {
  const hosts: string[] = [];
  let root = el.getRootNode();
  for (let at = root; at instanceof ShadowRoot; at = at.host.getRootNode()) hosts.unshift(selectorFor(at.host, at.host.getRootNode() as unknown as ParentNode));
  if (!("querySelectorAll" in root)) root = document;

  const text = textOf(el);
  const html = el.outerHTML;
  const box = el.getBoundingClientRect();
  const computed = getComputedStyle(el);
  const styles: Record<string, string> = { width: `${round(box.width)}px`, height: `${round(box.height)}px` };
  for (const name of STYLES) {
    const value = computed.getPropertyValue(name);
    if (value && (name === "display" || name === "position" || !(USUAL.has(value) || value.startsWith("0px none")))) styles[name] = value;
  }
  const { stack, ...source } = sourceOf(el) ?? { by: "" };
  const element: PickedElement = {
    selector: selectorFor(el, root as unknown as ParentNode),
    ...(hosts.length ? { hosts } : {}),
    tag: el.localName,
    ...(el.id ? { id: el.id } : {}),
    classes: [...el.classList],
    role: roleOf(el), name: nameOf(el),
    text: text.slice(0, PREVIEW_LIMITS.text), html: html.slice(0, PREVIEW_LIMITS.html),
    ...(text.length > PREVIEW_LIMITS.text || html.length > PREVIEW_LIMITS.html ? { cut: true } : {}),
    box: { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) },
    styles, url: location.href,
  };
  // All above is of one moment. This may have to ask the server.
  const place = stack && (await written(stack.url, stack.line ?? 1, stack.column ?? 1, fetched).catch(() => undefined));
  if (source.by && (source.file || place || source.components)) element.source = { ...source, ...place };
  return element;
}

const round = (n: number) => Math.round(n * 100) / 100;
const textOf = (el: Element) => ((el as HTMLElement).innerText ?? el.textContent ?? "").trim();

const ROLES: Record<string, string> = { button: "button", nav: "navigation", main: "main", header: "banner", footer: "contentinfo", aside: "complementary", form: "form", table: "table", tr: "row", td: "cell", th: "columnheader", ul: "list", ol: "list", li: "listitem", select: "combobox", textarea: "textbox", img: "img", h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading", dialog: "dialog", article: "article", section: "region", progress: "progressbar", option: "option", summary: "button", hr: "separator" };
const INPUTS: Record<string, string> = { checkbox: "checkbox", radio: "radio", range: "slider", number: "spinbutton", button: "button", submit: "button", reset: "button", image: "button", search: "searchbox", hidden: "" };

function roleOf(el: Element): string | undefined {
  const given = el.getAttribute("role")?.trim().split(/\s+/)[0];
  if (given) return given;
  if (el.localName === "a") return el.hasAttribute("href") ? "link" : undefined;
  if (el.localName === "input") return (INPUTS[(el as HTMLInputElement).type] ?? "textbox") || undefined;
  return ROLES[el.localName];
}

/** Roughly what a screen reader says; the whole rules fill a book. */
function nameOf(el: Element): string | undefined {
  const by = el.getAttribute("aria-labelledby")?.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(" ");
  const label = [...((el as HTMLInputElement).labels ?? [])].map((l) => l.textContent?.trim()).join(" ");
  const own = ["button", "link", "heading", "option", "cell", "columnheader", "tab", "menuitem"].includes(roleOf(el) ?? "") ? textOf(el) : "";
  return (by || el.getAttribute("aria-label") || label || el.getAttribute("alt") || own || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 300) || undefined;
}

// ── Where it comes from ──────────────────────────────────────────────────

/** Attributes that tools for development leave, with "file:line:column" in them. */
const PATHS = ["data-inspector", "data-insp-path", "data-v-inspector", "data-locatorjs", "data-source", "data-source-loc", "data-source-file", "data-src-loc", "data-component-path"];

/** `stack` is a place in the code as the browser runs it, when that is all there is. */
type Source = NonNullable<PickedElement["source"]> & { stack?: PreviewError["source"] };

/** Reads what frameworks attach to elements while developing. None of that is documented, so anything may be missing or different. */
export function sourceOf(el: Element): Source | undefined {
  for (const read of [attributes, svelte, vue, react]) {
    try {
      const found = read(el);
      if (found) return found;
    } catch { /* another version of it */ }
  }
  return undefined;
}

function around<T>(el: Element, read: (at: Element) => T | undefined): T | undefined {
  for (let at: Element | null = el, i = 0; at && i < 50; at = at.parentElement, i++) {
    const found = read(at);
    if (found) return found;
  }
  return undefined;
}

function attributes(el: Element): Source | undefined {
  const found = around(el, (at) => {
    // Astro, and react-dev-inspector.
    for (const [file, line, column] of [["data-astro-source-file", "data-astro-source-loc", ""], ["data-inspector-relative-path", "data-inspector-line", "data-inspector-column"]] as const) {
      const path = at.getAttribute(file);
      const [l, c] = (at.getAttribute(line) ?? "").split(":");
      if (path) return { file: path, ...lines(l, c ?? (column ? at.getAttribute(column) ?? undefined : undefined)), by: file };
    }
    for (const name of PATHS) {
      const [, file, line, column] = /^(.+?\.\w+)(?::(\d+))?(?::(\d+))?(?::[\w.-]+)?$/.exec(at.getAttribute(name) ?? "") ?? [];
      if (file) return { file, ...lines(line, column), by: name };
    }
    return undefined;
  });
  if (!found) return undefined;
  // A framework may know the components as well.
  let components: string[] | undefined;
  try { components = (react(el) ?? vue(el))?.components; } catch { /* another version of it */ }
  return { ...found, ...(components ? { components } : {}) };
}

const lines = (line?: string | number, column?: string | number) => ({ ...(Number(line) ? { line: Number(line) } : {}), ...(Number(column) ? { column: Number(column) } : {}) });

function svelte(el: Element): Source | undefined {
  const loc = around(el, (at) => (at as any).__svelte_meta?.loc);
  return loc?.file ? { file: String(loc.file), ...lines(loc.line, loc.column ?? loc.char), by: "svelte" } : undefined;
}

function vue(el: Element): Source | undefined {
  const components: string[] = [];
  let file: string | undefined;
  const add = (type: any) => {
    file ??= type?.__file;
    const name = type?.name ?? type?.__name ?? /([^/\\]+)\.vue$/.exec(type?.__file ?? "")?.[1];
    if (typeof name === "string" && components.length < 10) components.push(name);
  };
  const three = around(el, (at) => (at as any).__vueParentComponent);
  for (let c = three, i = 0; c && i < 50; c = c.parent, i++) add(c.type);
  if (!three) for (let c = around(el, (at) => (at as any).__vue__), i = 0; c && i < 50; c = c.$parent, i++) add(c.$options);
  return components.length || file ? { ...(file ? { file } : {}), ...(components.length ? { components } : {}), by: "vue" } : undefined;
}

function react(el: Element): Source | undefined {
  const fiber = around(el, (at) => { const key = Object.keys(at).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$")); return key && (at as any)[key]; });
  if (!fiber) return undefined;
  const components: string[] = [];
  let place: Pick<Source, "file" | "line" | "column" | "stack"> | undefined;
  for (let f = fiber, i = 0; f && i < 200; f = f.return, i++) {
    // Up to 18 it says so outright. 19 has the stack of where the element was made, in the code as the browser runs it.
    if (!place && f._debugSource?.fileName) place = { file: String(f._debugSource.fileName), ...lines(f._debugSource.lineNumber, f._debugSource.columnNumber) };
    if (!place && f._debugStack) {
      const stack = fromStack(String(f._debugStack.stack ?? f._debugStack));
      if (stack) place = { stack };
    }
    const type = f.type?.render ?? f.type?.type ?? f.type;
    const name = typeof type === "function" ? type.displayName ?? type.name : f.type?.displayName;
    if (typeof name === "string" && name && components.length < 10) components.push(name);
  }
  return place || components.length ? { ...place, ...(components.length ? { components } : {}), by: "react" } : undefined;
}

/** The first place that is the page's own code and not React's. */
function fromStack(stack: string): PreviewError["source"] {
  return placeIn(stack.split("\n").filter((line) => !/react-stack-top-frame|node_modules|\/chunk-|react(-dom|-jsx|_jsx)?[\w-]*\.(development|js)/.test(line)).join("\n"));
}
