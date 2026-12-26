/**
 * A picture of the page, made by the page itself.
 *
 * A browser only gives a real one after asking the person each time. So the
 * page is copied, with all styles as they are right now written into each
 * element, into an SVG image that the browser then draws. Such an image loads
 * nothing: pictures and fonts have to be in it. What can't be had is left out,
 * and said.
 */

import { PREVIEW_LIMITS, type PreviewShot } from "../shared/preview.ts";

const HTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";
/** Elements on the picture. More would take the browser minutes. */
const MOST = 12_000;
/** Of one picture or font that goes in. */
const HEAVIEST = 20 * 1024 * 1024;

const NOTHING = new Set(["script", "style", "link", "meta", "noscript", "template", "head", "base", "title", "source", "track", "param"]);
/** They change nothing on a still picture, or come twice: "inline-size" is the width again. */
const SKIP = /^(animation|transition|cursor$|pointer-events$|user-select$|-webkit-user|will-change$|-webkit-locale$|scroll|overscroll|view-transition|view-timeline|timeline|content$|contain|zoom$)|(^|-)(block|inline)(-|$)/;
/** What an element takes over from the one around it, unless it says otherwise. */
const INHERITED = /^(color|font|line-|letter-|word-|text-(?!decoration|overflow|box)|white-space|visibility$|direction$|writing-mode|list-style|quotes$|tab-size|hyphen|border-(collapse|spacing)|caption-side|empty-cells|fill|stroke|paint-order|clip-rule|marker|dominant-baseline|shape-rendering|color-|overflow-wrap|image-|caret-|accent-|ruby|math|-webkit-(text|font)|orphans|widows)/;
/** What an element says about itself that its styles don't. */
const KEEP = new Set(["type", "checked", "dir", "lang", "colspan", "rowspan", "span", "start", "reversed", "placeholder", "rows", "cols", "size", "open", "disabled", "multiple", "min", "max", "low", "high", "optimum", "width", "height"]);

type Styles = Map<string, string>;
type Box = { x: number; y: number; width: number; height: number };

const problem = (text: string) => new Error(text);
const text = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** `fetched` is the browser's own fetch, so that our requests aren't among the page's errors. `without` isn't on the picture. */
export async function capture(target: Element | undefined, without: Element[], fetched: typeof fetch): Promise<{ shot: PreviewShot; png: ArrayBuffer }> {
  const view = { width: innerWidth, height: innerHeight };
  if (!view.width || !view.height) throw problem("The page isn't visible, so there is nothing to take a picture of.");
  const of = target?.getBoundingClientRect();
  if (target && (!target.isConnected || !of?.width || !of.height)) throw problem("That element isn't visible on the page.");
  const box: Box = of ? { x: Math.floor(of.x), y: Math.floor(of.y), width: Math.ceil(of.right) - Math.floor(of.x), height: Math.ceil(of.bottom) - Math.floor(of.y) } : { x: 0, y: 0, ...view };

  const ratio = devicePixelRatio || 1;
  const scale = Math.min(ratio, PREVIEW_LIMITS.side / box.width, PREVIEW_LIMITS.side / box.height, Math.sqrt(PREVIEW_LIMITS.pixels / (box.width * box.height)));
  const copy = new Copy(box, new Set(without), fetched);
  const { page, styles, missing } = await copy.make();
  if (scale < ratio) missing.push("It is so large that the picture is less sharp than the page.");

  const [width, height] = [Math.max(1, Math.floor(box.width * scale)), Math.max(1, Math.floor(box.height * scale))];
  const svg = `<svg xmlns="${SVG}" width="${width}" height="${height}" viewBox="0 0 ${box.width} ${box.height}"><style>${styles}</style><foreignObject x="${-box.x}" y="${-box.y}" width="${view.width}" height="${view.height}" style="overflow:visible">${page}</foreignObject></svg>`;
  const image = new Image();
  // Not a "blob:" address: Chrome counts what comes from one as foreign, and wouldn't give the picture out again.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  try { await image.decode(); } catch { throw problem("The browser couldn't draw a copy of this page. Its Content-Security-Policy may not allow the image that takes."); }
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = backdrop();
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((done, fail) => { try { canvas.toBlob(done, "image/png"); } catch (err) { fail(err); } }).catch(() => null);
  if (!blob) throw problem("This browser doesn't give out the picture it drew.");
  return { png: await blob.arrayBuffer(), shot: { width, height, viewport: view, ratio, box, missing } };
}

/** What is behind everything: the page's own colour, or the browser's. */
function backdrop(): string {
  for (const el of [document.documentElement, document.body]) {
    const colour = el && getComputedStyle(el).backgroundColor;
    if (colour && colour !== "transparent" && !/, 0\)$/.test(colour)) return colour;
  }
  return getComputedStyle(document.documentElement).colorScheme.trim() === "dark" ? "#121212" : "#ffffff";
}

class Copy {
  /** A document where nothing runs or loads, for the copies: a custom element in there is only a name. */
  private readonly inert = document.implementation.createHTMLDocument("");
  /** What each kind of element looks like when nobody styled it. */
  private readonly plain = new Map<string, Styles>();
  private blank?: HTMLIFrameElement;
  /** Has something on the picture in it. */
  private readonly seen = new Set<Element>();
  private readonly styled: { el: Element; css: string }[] = [];
  private readonly families = new Set<string>();
  private readonly later: Promise<void>[] = [];
  private readonly loaded = new Map<string, Promise<string | undefined>>();
  private readonly fragments = new Set<string>();
  private readonly count = { images: 0, frames: 0, canvases: 0, videos: 0, fonts: new Set<string>(), sheets: 0, closed: 0, cut: false };

  constructor(private readonly box: Box, private readonly without: Set<Element>, private readonly fetched: typeof fetch) {}

  async make(): Promise<{ page: string; styles: string; missing: string[] }> {
    const root = document.documentElement;
    const holder = this.inert.createElementNS(HTML, "div");
    // Offset by position, not by a transform: what is fixed to the window has to stay where it is.
    holder.setAttribute("style", `position:absolute;left:${-scrollX}px;top:${-scrollY}px;width:${root.clientWidth}px;height:${root.clientHeight}px`);
    try {
      this.look(root);
      // All at one moment, before anything is waited for.
      const page = this.element(root, undefined);
      if (page) holder.append(page);
      this.addFragments(holder);
    } finally { this.blank?.remove(); }

    await Promise.all(this.later);
    const fonts = await this.fonts();
    await Promise.all(this.styled.map(async (s) => s.el.setAttribute("style", await this.inlined(s.css, document.baseURI))));
    // XML can't hold these at all, not even escaped.
    const page = new XMLSerializer().serializeToString(holder).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");
    return { page, styles: fonts.replace(/&/g, "&amp;").replace(/</g, "&lt;"), missing: this.missing() };
  }

  private missing(): string[] {
    const { images, frames, canvases, videos, fonts, sheets, closed, cut } = this.count;
    return [
      images && `${text(images, "An image", "images")} of another site or that couldn't be loaded`,
      frames && text(frames, "An embedded page", "embedded pages"),
      canvases && `${text(canvases, "A canvas", "canvases")} that can't be read, or is empty when it is`,
      videos && text(videos, "A video", "videos"),
      fonts.size && `Fonts, so that text looks different: ${[...fonts].slice(0, 5).join(", ")}`,
      sheets && `Fonts of ${text(sheets, "a stylesheet", "stylesheets")} of another site`,
      closed && `The inside of ${text(closed, "an element that keeps it to itself", "elements that keep it to themselves")}`,
      cut && "A part of the page, which has too many elements",
    ].filter((x): x is string => !!x);
  }

  /** Finds what is on the picture. An element that isn't can have others in it that are. */
  private look(el: Element): boolean {
    if (this.without.has(el) || NOTHING.has(el.localName)) return false;
    const r = el.getBoundingClientRect();
    const { box } = this;
    let here = r.right > box.x && r.bottom > box.y && r.x < box.x + box.width && r.y < box.y + box.height && (r.width > 0 || r.height > 0);
    for (const child of el.shadowRoot?.children ?? []) here = this.look(child) || here;
    for (const child of el.children) here = this.look(child) || here;
    if (here && this.seen.size >= MOST) { this.count.cut = true; return false; }
    if (here) this.seen.add(el);
    return here;
  }

  // ── One element ────────────────────────────────────────────────────────

  private element(el: Element, around: Styles | undefined, shift = ""): Element | undefined {
    if (this.without.has(el) || el === this.blank || NOTHING.has(el.localName)) return undefined;
    const computed = getComputedStyle(el);
    if (computed.display === "none") return undefined;
    const styles = read(computed);
    const svg = el.namespaceURI === SVG;
    let tag = svg || el.namespaceURI === HTML ? el.localName : "span";
    const extra: string[] = [];
    let source: string | Promise<string | undefined> | undefined;

    if (!svg) {
      if (tag === "html" || tag === "body") tag = "div";
      else if (tag === "img" || tag === "canvas" || tag === "video") { source = this.pixels(el as HTMLImageElement); tag = "img"; }
      else if (["iframe", "object", "embed", "frame"].includes(tag)) { this.count.frames++; tag = "div"; extra.push("background:repeating-linear-gradient(45deg,#8883 0 8px,#8881 8px 16px)"); }
      // Drawn by the page with what is before and after it, which a real one can't have in it.
      else if (tag === "input" && computed.appearance === "none" && ["checkbox", "radio"].includes((el as HTMLInputElement).type)) tag = "span";
      else if (tag.includes("-") && !el.shadowRoot && !el.childNodes.length && this.seen.has(el)) this.count.closed++;
    }

    let out: Element;
    try { out = this.inert.createElementNS(svg ? SVG : HTML, tag); } catch { out = this.inert.createElementNS(HTML, tag = "span"); }
    if (svg) this.svgAttributes(el, out);
    else for (const { name, value } of el.attributes) if (KEEP.has(name) && tag !== "img") out.setAttribute(name, value);

    // It keeps its place, but what is in it doesn't matter. Not inside of a line, which would break elsewhere without it.
    const empty = !this.seen.has(el) && !/^(inline|contents|ruby)/.test(computed.display) && !svg;
    // With its height written down, the margin of what is last in it no longer reaches out below.
    if (!svg && /^(block|list-item)$/.test(computed.display)) {
      extra.push(`margin-bottom:${this.margin(el, "bottom")}px`);
      if (empty) extra.push(`margin-top:${this.margin(el, "top")}px`);
    }
    if (computed.position === "sticky") {
      const [x, y] = stuck(el as HTMLElement);
      extra.push(`position:relative;inset:auto;left:${x}px;top:${y}px`);
    }
    if (el !== document.documentElement && el !== document.body && /auto|scroll/.test(`${computed.overflowX} ${computed.overflowY}`)) {
      extra.push("overflow:hidden");
      // Scrollbars aren't drawn, but what is next to one stays as narrow as it is.
      const px = (name: string) => parseFloat(styles.get(name) ?? "") || 0;
      const { offsetWidth: w, offsetHeight: h, clientWidth, clientHeight } = el as HTMLElement;
      const [right, below] = [w - clientWidth - px("border-left-width") - px("border-right-width"), h - clientHeight - px("border-top-width") - px("border-bottom-width")];
      if (clientWidth && (right >= 1 || below >= 1)) extra.push(`box-sizing:border-box;width:${w}px;height:${h}px;padding-right:${px("padding-right") + right}px;padding-bottom:${px("padding-bottom") + below}px`);
    }
    try { if (el.matches(":modal, :popover-open")) extra.push("z-index:2147483647"); } catch { /* an older browser */ }
    if (shift && computed.position !== "fixed" && !svg) extra.push(`translate:${shift}`);
    // A checkbox isn't a text field, and a button that is turned off has colours of its own.
    const field = !svg && "disabled" in el ? `|${out.getAttribute("type") ?? ""}|${(el as HTMLInputElement).disabled ? "disabled" : ""}` : "";
    this.style(out, styles, around, svg ? `svg ${tag}` : `${tag}${field}`, extra);
    if (empty) return out;

    for (const name of styles.get("font-family")?.split(",") ?? []) this.families.add(family(name));
    if (tag === "img" && !svg) {
      if (typeof source === "string") out.setAttribute("src", source);
      else if (source) this.later.push(source.then((url) => { if (url) out.setAttribute("src", url); else this.count.images++; }));
      return out;
    }
    if (this.field(el, out)) return out;

    const scrolled = el !== document.documentElement && el !== document.scrollingElement && !svg && (el.scrollLeft || el.scrollTop) ? `${-el.scrollLeft}px ${-el.scrollTop}px` : "";
    this.pseudo(el, "::before", out, styles, scrolled);
    this.children(el.shadowRoot ?? el, out, styles, scrolled);
    this.pseudo(el, "::after", out, styles, scrolled);
    return out;
  }

  /** The margin that counts at one edge: its own, together with those of what begins or ends right there in it. */
  private margin(el: Element, side: "top" | "bottom"): number {
    const all: number[] = [];
    for (let at: Element | undefined = el; at; ) {
      const styles = getComputedStyle(at);
      if (at !== el && (!/^(block|list-item)$/.test(styles.display) || styles.float !== "none" || /absolute|fixed/.test(styles.position))) break;
      all.push(parseFloat(styles.getPropertyValue(`margin-${side}`)) || 0);
      const next: Element | null = side === "top" ? at.firstElementChild : at.lastElementChild;
      // If it had stayed inside, there would be a gap.
      at = next && Math.abs(next.getBoundingClientRect()[side] - at.getBoundingClientRect()[side]) < 0.1 ? next : undefined;
    }
    return Math.max(0, ...all) + Math.min(0, ...all);
  }

  private children(of: Element | ShadowRoot, out: Element, styles: Styles, shift: string): void {
    const assigned = of instanceof HTMLSlotElement ? of.assignedNodes() : [];
    for (const node of assigned.length ? assigned : of.childNodes) {
      if (node instanceof Element) {
        const copy = this.element(node, styles, shift);
        if (copy) out.append(copy);
      } else if (node.nodeType === Node.TEXT_NODE && node.nodeValue) {
        if (!shift || !node.nodeValue.trim()) { out.append(node.nodeValue); continue; }
        const [x, y] = shift.split(" ");
        const span = this.inert.createElementNS(HTML, "span");
        span.setAttribute("style", `position:relative;left:${x};top:${y}`);
        span.append(node.nodeValue);
        out.append(span);
      }
    }
  }

  /** What a person typed or chose, which is in no attribute. */
  private field(el: Element, out: Element): boolean {
    if (el instanceof HTMLInputElement) {
      if (!["checkbox", "radio"].includes(el.type)) out.setAttribute("value", el.type === "password" ? "•".repeat(el.value.length) : el.value);
      if (el.type === "password") out.setAttribute("type", "text");
      out.toggleAttribute("checked", el.checked);
      if (el.checked) out.setAttribute("checked", "checked");
      return out.localName === "input";
    }
    if (el instanceof HTMLTextAreaElement) { out.textContent = el.value; return true; }
    if (el instanceof HTMLSelectElement) {
      for (const option of el.multiple || el.size > 1 ? el.options : el.selectedOptions) {
        const copy = this.inert.createElementNS(HTML, "option");
        copy.textContent = option.label;
        if (option.selected) copy.setAttribute("selected", "selected");
        out.append(copy);
      }
      return true;
    }
    return false;
  }

  private pseudo(el: Element, which: "::before" | "::after", out: Element, around: Styles, shift: string): void {
    const computed = getComputedStyle(el, which);
    const { content } = computed;
    if (!content || content === "none" || content === "normal" || computed.display === "none") return;
    const span = this.inert.createElementNS(HTML, "span");
    const styles = read(computed);
    this.style(span, styles, around, "span", shift && computed.position !== "fixed" ? [`translate:${shift}`] : []);
    // Words, pictures, and counters, which only the browser knows the number of.
    for (const [part, words, url] of content.replace(/\s\/\s.*$/, "").matchAll(/"((?:[^"\\]|\\.)*)"|url\("?([^")]+)"?\)/g)) {
      if (words !== undefined) span.append(words.replace(/\\([0-9a-f]{1,6}) ?|\\(.)/gi, (_, hex, c) => (hex ? String.fromCodePoint(Math.min(0x10ffff, parseInt(hex, 16))) : c)));
      else if (part && url) {
        const img = this.inert.createElementNS(HTML, "img");
        this.later.push(this.load(url).then((data) => { if (data) img.setAttribute("src", data); else this.count.images++; }));
        span.append(img);
      }
    }
    for (const name of styles.get("font-family")?.split(",") ?? []) this.families.add(family(name));
    out.append(span);
  }

  // ── Styles ─────────────────────────────────────────────────────────────

  /**
   * Writes down what differs from an element nobody styled, or is inherited and
   * differs from the one around it. No more than that: a button whose border is
   * set, even to what it is, no longer looks like the system's.
   */
  private style(out: Element, styles: Styles, around: Styles | undefined, kind: string, extra: string[]): void {
    const plain = this.unstyled(kind);
    const flat = styles.get("transform") === "none" && (styles.get("rotate") ?? "none") === "none" && (styles.get("scale") ?? "none") === "none";
    let css = "";
    for (const [name, value] of styles) {
      if (value === plain.get(name) && (!around || !INHERITED.test(name) || value === around.get(name))) continue;
      if (flat && /^(transform|perspective)-origin$/.test(name)) continue;
      css += `${name}:${value};`;
    }
    this.styled.push({ el: out, css: css + extra.join(";") });
  }

  private unstyled(kind: string): Styles {
    const known = this.plain.get(kind);
    if (known) return known;
    const make = () => {
      if (!this.blank) {
        this.blank = document.createElement("iframe");
        for (const [name, value] of Object.entries({ position: "fixed", width: "0", height: "0", border: "0", visibility: "hidden" })) this.blank.style.setProperty(name, value, "important");
        document.documentElement.append(this.blank);
      }
      const doc = this.blank.contentDocument!;
      const [name = "", type, disabled] = kind.replace("svg ", "").split("|");
      const el = doc.createElementNS(kind.startsWith("svg ") ? SVG : HTML, name);
      if (type) el.setAttribute("type", type);
      if (disabled) el.setAttribute("disabled", "");
      doc.body.append(el);
      const styles = read(doc.defaultView!.getComputedStyle(el));
      el.remove();
      // The frame itself hides everything in it.
      styles.set("visibility", "visible");
      return styles;
    };
    let styles: Styles;
    // Without it everything is written down, which is only larger.
    try { styles = make(); } catch { styles = new Map(); }
    this.plain.set(kind, styles);
    return styles;
  }

  private async inlined(css: string, base: string): Promise<string> {
    const urls = new Set<string>();
    for (const [, url] of css.matchAll(URLS)) if (url) urls.add(url);
    if (!urls.size) return css;
    const data = new Map<string, string>();
    await Promise.all([...urls].map(async (url) => {
      const own = fragment(url);
      if (own) return void data.set(url, `#${own}`);
      const got = await this.load(new URL(url, base).href);
      if (!got) this.count.images++;
      data.set(url, got ?? "data:,");
    }));
    return css.replace(URLS, (_, url: string) => `url("${data.get(url)}")`);
  }

  // ── Pictures ───────────────────────────────────────────────────────────

  /** What an image, a canvas or a video shows now. */
  private pixels(el: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement): string | Promise<string | undefined> | undefined {
    if (!this.seen.has(el)) return undefined;
    const kind = el instanceof HTMLCanvasElement ? "canvases" : el instanceof HTMLVideoElement ? "videos" : "images";
    const [w, h] = el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight] : el instanceof HTMLImageElement ? [el.naturalWidth, el.naturalHeight] : [el.width, el.height];
    if (el instanceof HTMLImageElement) {
      if (el.currentSrc.startsWith("data:")) return el.currentSrc;
      // One that is broken on the page is broken on the picture.
      if (!el.complete || !w || !h) return undefined;
    }
    try {
      const shown = el.getBoundingClientRect();
      const shrink = Math.min(1, Math.max((shown.width * devicePixelRatio * 1.5) / w, (shown.height * devicePixelRatio * 1.5) / h));
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: Math.max(1, Math.round(w * shrink)), height: Math.max(1, Math.round(h * shrink)) });
      const empty = kind === "images" ? "" : canvas.toDataURL();
      canvas.getContext("2d")!.drawImage(el, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL();
      if (url === empty) this.count[kind]++;
      return url;
    } catch {
      if (el instanceof HTMLImageElement) return this.load(el.currentSrc);
      this.count[kind]++;
      return undefined;
    }
  }

  /** As a "data:" address. Nothing when the page may not have it. */
  private load(url: string): Promise<string | undefined> {
    if (url.startsWith("data:")) return Promise.resolve(url);
    let loading = this.loaded.get(url);
    if (!loading) this.loaded.set(url, loading = (async () => {
      try {
        const r = await this.fetched.call(window, url, { credentials: new URL(url).origin === location.origin ? "include" : "omit", cache: "force-cache", signal: AbortSignal.timeout(5000) });
        if (!r.ok) return undefined;
        const blob = await r.blob();
        if (blob.size > HEAVIEST) return undefined;
        return await new Promise<string | undefined>((done) => {
          const reader = new FileReader();
          reader.onload = () => done(String(reader.result));
          reader.onerror = () => done(undefined);
          reader.readAsDataURL(blob);
        });
      } catch { return undefined; }
    })());
    return loading;
  }

  private svgAttributes(el: Element, out: Element): void {
    for (const { localName, name, value } of el.attributes) {
      if (name === "style" || name === "class" || /^on/i.test(name) || !/^[a-z_][\w.-]*$/i.test(localName) || name.startsWith("xmlns")) continue;
      if (localName !== "href") { if (!name.includes(":")) out.setAttribute(name, value); continue; }
      const own = fragment(new URL(value, document.baseURI).href);
      if (own) { this.fragments.add(own); out.setAttribute("href", `#${own}`); }
      else if (el.localName === "image") this.later.push(this.load(new URL(value, document.baseURI).href).then((url) => { if (url) out.setAttribute("href", url); else this.count.images++; }));
    }
    for (const name of ["fill", "stroke", "filter", "mask", "clip-path"]) {
      const own = /url\(["']?#([^"')]+)/.exec(getComputedStyle(el).getPropertyValue(name))?.[1];
      if (own) this.fragments.add(own);
    }
  }

  /** Icons and gradients that are kept in one place and used in others. */
  private addFragments(holder: Element): void {
    const here = new Set([...holder.querySelectorAll("[id]")].map((el) => el.id));
    const defs = this.inert.createElementNS(SVG, "svg");
    defs.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    for (const id of this.fragments) {
      if (here.has(id) || defs.childNodes.length > 500) continue;
      const el = document.getElementById(id);
      if (!(el instanceof SVGElement)) continue;
      const copy = this.inert.importNode(el, true);
      for (const x of copy.querySelectorAll("script, foreignObject")) x.remove();
      defs.append(copy);
    }
    if (defs.childNodes.length) holder.prepend(defs);
  }

  // ── Fonts ──────────────────────────────────────────────────────────────

  /** The rules for the fonts in use, with the fonts in them. */
  private async fonts(): Promise<string> {
    const loaded = [...document.fonts].filter((f) => f.status === "loaded" && this.families.has(family(f.family)));
    if (!loaded.length) return "";
    const rules: { rule: CSSFontFaceRule; base: string }[] = [];
    const collect = (sheet: { cssRules: CSSRuleList }, base: string, depth = 0) => {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSFontFaceRule) rules.push({ rule, base });
        else if (rule instanceof CSSImportRule) { if (rule.styleSheet && depth < 5) one(rule.styleSheet, depth + 1); }
        else if ("cssRules" in rule && depth < 5) collect(rule as CSSGroupingRule, base, depth + 1);
      }
    };
    const foreign: string[] = [];
    const one = (sheet: CSSStyleSheet, depth = 0) => {
      try { collect(sheet, sheet.href ?? document.baseURI, depth); } catch { if (sheet.href) foreign.push(sheet.href); }
    };
    for (const sheet of [...document.styleSheets, ...(document.adoptedStyleSheets ?? [])]) one(sheet);

    const key = (f: { family: string; weight: string; style: string; unicodeRange: string }) => [family(f.family), f.weight.replace("normal", "400").replace("bold", "700") || "400", f.style || "normal", (f.unicodeRange || "U+0-10FFFF").replace(/\s/g, "").toUpperCase()].join("|");
    const wanted = new Map(loaded.map((f) => [key(f), family(f.family)]));
    const keyOf = (rule: CSSFontFaceRule) => key({ family: rule.style.getPropertyValue("font-family"), weight: rule.style.getPropertyValue("font-weight"), style: rule.style.getPropertyValue("font-style"), unicodeRange: rule.style.getPropertyValue("unicode-range") });
    // Services for fonts let everybody read their stylesheets, only not through the page's list of them.
    if (foreign.length && [...wanted.keys()].some((k) => !rules.some((r) => keyOf(r.rule) === k))) {
      await Promise.all(foreign.slice(0, 10).map(async (href) => {
        try {
          const r = await this.fetched.call(window, href, { credentials: "omit", signal: AbortSignal.timeout(5000) });
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(await r.text());
          collect(sheet, href);
        } catch { this.count.sheets++; }
      }));
    }

    const out = await Promise.all(rules.map(async ({ rule, base }) => {
      const name = wanted.get(keyOf(rule));
      const url = [...rule.style.getPropertyValue("src").matchAll(URLS)][0]?.[1];
      if (!name || !url) return "";
      const data = await this.load(new URL(url, base).href);
      if (!data) return "";
      wanted.delete(keyOf(rule));
      const more = ["font-family", "font-weight", "font-style", "font-stretch", "unicode-range", "size-adjust", "ascent-override", "descent-override", "line-gap-override"].map((p) => { const v = rule.style.getPropertyValue(p); return v && `${p}:${v};`; }).join("");
      return `@font-face{${more}src:url("${data}")}`;
    }));
    for (const name of wanted.values()) this.count.fonts.add(name);
    return out.join("");
  }
}

const URLS = /url\(\s*["']?((?:[^"')\\]|\\.)+)["']?\s*\)/g;
const family = (name: string) => name.trim().replace(/^["']|["']$/g, "").toLowerCase();

/** The name behind "#", when the address is something in this page. */
function fragment(url: string): string | undefined {
  if (url.startsWith("#")) return decode(url.slice(1));
  const [page, name] = url.split("#");
  return name && page === location.href.split("#")[0] ? decode(name) : undefined;
}
const decode = (name: string) => { try { return decodeURIComponent(name); } catch { return name; } };

function read(computed: CSSStyleDeclaration): Styles {
  const styles: Styles = new Map();
  for (const name of computed) if (!SKIP.test(name)) styles.set(name, computed.getPropertyValue(name));
  return styles;
}

/** How far a sticky element is from its own place. That takes unsticking it for a moment, in which nothing is drawn. */
function stuck(el: HTMLElement): [number, number] {
  if (!el.style) return [0, 0];
  const now = el.getBoundingClientRect();
  const before = el.getAttribute("style");
  el.style.setProperty("position", "static", "important");
  const own = el.getBoundingClientRect();
  if (before === null) el.removeAttribute("style");
  else el.setAttribute("style", before);
  return [now.x - own.x, now.y - own.y];
}
