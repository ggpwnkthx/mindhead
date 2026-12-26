/**
 * Reads the Markdown agents write into plain data. What an agent says is
 * untrusted: there is no HTML in what comes out, only text and a few kinds of
 * parts around it, and a link is only a link if it leads to the web, to a mail
 * address or to a file. HTML in the text stays text.
 *
 * It knows what agents use, not all of CommonMark: there is no indented code,
 * no link references and no lazy quotes. A line break stays one, as in any chat.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong" | "em" | "del"; children: Inline[] }
  /** `href` leads out of Mindhead. */
  | { type: "link"; href: string; children: Inline[] }
  /** A file of the workspace, by its path in there. */
  | { type: "file"; path: string; line?: number; children: Inline[] };

export type Align = "left" | "center" | "right" | undefined;
export type Block =
  | { type: "p"; children: Inline[] }
  | { type: "heading"; level: number; children: Inline[] }
  | { type: "code"; lang: string; text: string }
  | { type: "quote"; children: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: { done?: boolean; children: Block[] }[] }
  | { type: "table"; align: Align[]; head: Inline[][]; rows: Inline[][][] }
  | { type: "hr" };

/** More than an agent says at once. The server cuts at 20,000. */
const MAX_TEXT = 40_000;
/** How deep quotes, lists and marks may be in each other. Deeper ones are shown as they were written. */
const MAX_DEPTH = 8;
const MAX_COLUMNS = 24;

// ── Links ────────────────────────────────────────────────────────────────

/** Where a link may lead. The browser's own reading of it decides, since it sees through spaces, case and control characters. */
export function safeHref(raw: string): string | undefined {
  const url = URL.parse(raw.trim());
  return url && ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
}

/** A path in the workspace and the line in it, if that is what this is. `undefined` for anything with a scheme, a place in a page, and what is outside. */
export function filePath(raw: string): { path: string; line?: number } | undefined {
  let path = raw.trim();
  try { path = decodeURIComponent(path); } catch { /* a percent sign in its name */ }
  // "src/a.ts:12" and "src/a.ts#L12" are places in it. Of "12-20" and "12:5" it is the first number.
  const at = /#L(\d{1,9})(?!\d).*$|:(\d{1,9})(?:[:-]\d+)*$/.exec(path);
  const line = Number(at?.[1] ?? at?.[2]) || undefined;
  path = path.replace(/#L\d+.*$|:\d+(?:[:-]\d+)*$/, "").replace(/^\/workspace\//, "").replace(/^\.\//, "");
  if (!path || path.length > 500 || /^[/~#?\\]|[\x00-\x1f\x7f]|^[a-z][a-z\d+.-]*:/i.test(path)) return undefined;
  return path.split("/").some((part) => part === ".." || part === "") ? undefined : { path, ...(line && { line }) };
}

// ── Inside a line ────────────────────────────────────────────────────────

const MARKS = [["**", "strong"], ["__", "strong"], ["~~", "del"], ["*", "em"], ["_", "em"]] as const;
const WORD = /[\p{L}\p{N}]/u;
const SPECIAL = /[\\`*_~[!<h]/g;

export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let plain = "";
  const add = (part: Inline) => { if (plain) out.push({ type: "text", text: plain }); plain = ""; out.push(part); };
  // Where looking for an end was in vain: from there on it always is. Without this, a long row of openings takes the square of its length.
  const never = new Map<string, number>();
  const nothing = (mark: string, from: number) => from >= (never.get(mark) ?? Infinity);
  let i = 0;
  while (i < text.length) {
    SPECIAL.lastIndex = i;
    const next = SPECIAL.exec(text)?.index ?? text.length;
    plain += text.slice(i, next);
    i = next;
    if (i >= text.length) break;
    const c = text[i]!;

    if (c === "\\" && /[!-/:-@[-`{-~]/.test(text[i + 1] ?? "")) { plain += text[i + 1]; i += 2; continue; }

    if (c === "`") {
      const ticks = /^`+/.exec(text.slice(i, i + 64))![0];
      const end = nothing(ticks, i) ? -1 : closingTicks(text, i + ticks.length, ticks.length);
      if (end < 0) { never.set(ticks, Math.min(i, never.get(ticks) ?? i)); plain += ticks; i += ticks.length; continue; }
      const code = text.slice(i + ticks.length, end);
      // One space at each side is there to keep a backtick away from the marks.
      add({ type: "code", text: /^ .*[^ ].* $/s.test(code) ? code.slice(1, -1) : code });
      i = end + ticks.length;
      continue;
    }

    if (depth < MAX_DEPTH && (c === "[" || (c === "!" && text[i + 1] === "["))) {
      const link = readLink(text, c === "!" ? i + 1 : i);
      if (link) {
        const children = parseInline(link.text, depth + 1);
        const href = safeHref(link.target);
        const file = href ? undefined : filePath(link.target);
        // A picture isn't loaded: that would tell somebody that it was looked at. It becomes a link to it.
        if (href) add({ type: "link", href, children: children.length ? withoutLinks(children) : [{ type: "text", text: href }] });
        else if (file) add({ type: "file", ...file, children: children.length ? withoutLinks(children) : [{ type: "text", text: file.path }] });
        // It leads somewhere it shouldn't. What it says is shown, and where it wanted to go.
        else { plain += text.slice(i, link.end); }
        i = link.end;
        continue;
      }
    }

    if (c === "<" || c === "h") {
      const found = c === "<" ? /^<((?:https?:\/\/|mailto:)[^\s<>]{1,2000})>/.exec(text.slice(i, i + 2100)) : !WORD.test(text[i - 1] ?? "") ? /^(https?:\/\/[^\s<>`"]{1,2000})/.exec(text.slice(i, i + 2100)) : null;
      const raw = found && (c === "<" ? found[1]! : withoutTail(found[1]!));
      const href = raw && safeHref(raw);
      if (href) { add({ type: "link", href, children: [{ type: "text", text: raw }] }); i += c === "<" ? found[0].length : raw.length; continue; }
      plain += c;
      i++;
      continue;
    }

    const mark = depth < MAX_DEPTH ? MARKS.find(([m]) => text.startsWith(m, i)) : undefined;
    if (mark) {
      const [sign, type] = mark;
      const at = i + sign.length;
      // snake_case_names and 2*3*4 aren't emphasis.
      const opens = !/\s/.test(text[at] ?? " ") && !(sign[0] === "_" && WORD.test(text[i - 1] ?? ""));
      const end = !opens || nothing(sign, at) ? -1 : closingMark(text, at, sign);
      if (end > at) {
        add({ type, children: parseInline(text.slice(at, end), depth + 1) });
        i = end + sign.length;
        continue;
      }
      if (opens) never.set(sign, Math.min(at, never.get(sign) ?? at));
      plain += sign;
      i = at;
      continue;
    }
    plain += c;
    i++;
  }
  if (plain) out.push({ type: "text", text: plain });
  return out;
}

function closingTicks(text: string, from: number, n: number): number {
  for (let at = text.indexOf("`", from); at >= 0; ) {
    let end = at;
    while (text[end] === "`") end++;
    if (end - at === n) return at;
    at = text.indexOf("`", end);
  }
  return -1;
}

function closingMark(text: string, from: number, sign: string): number {
  for (let at = from; at < text.length; at++) {
    const c = text[at];
    if (c === "\\") { at++; continue; }
    // Marks in code aren't marks.
    if (c === "`") {
      const ticks = /^`+/.exec(text.slice(at, at + 64))![0].length;
      const end = closingTicks(text.slice(0, at + 2000), at + ticks, ticks);
      at = (end < 0 ? at : end) + ticks - 1;
      continue;
    }
    if (c !== sign[0]) continue;
    let end = at;
    while (text[end] === c) end++;
    const run = end - at;
    // A single sign isn't closed by a double one, which belongs to something inside.
    const fits = sign.length === 1 ? run % 2 === 1 : run >= 2;
    if (fits && at > from && !/\s/.test(text[at - 1]!) && !(c === "_" && WORD.test(text[end] ?? ""))) return end - sign.length;
    at = end - 1;
  }
  return -1;
}

/** `[words](where)`, with brackets in the words and in the address as long as they come in pairs. */
function readLink(text: string, from: number): { text: string; target: string; end: number } | undefined {
  const close = pair(text, from, "[", "]", 1000);
  if (close < 0 || text[close + 1] !== "(") return undefined;
  const end = pair(text, close + 1, "(", ")", 2100);
  if (end < 0) return undefined;
  const target = text.slice(close + 2, end).trim().replace(/\s+(?:"[^"]*"|'[^']*')$/, "").replace(/^<(.*)>$/, "$1");
  return target ? { text: text.slice(from + 1, close), target, end: end + 1 } : undefined;
}

function pair(text: string, from: number, open: string, close: string, max: number): number {
  let depth = 0;
  for (let i = from; i < Math.min(text.length, from + max); i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (c === "\n" && text[i + 1] === "\n") return -1;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return i;
  }
  return -1;
}

/** What ends a sentence isn't part of the address in it, nor is a bracket that was opened before it. */
function withoutTail(url: string): string {
  for (;;) {
    const last = url.at(-1)!;
    const cut = /[.,:;!?'*_~]/.test(last) || (last === ")" && url.split("(").length < url.split(")").length) || (last === "]" && url.split("[").length < url.split("]").length);
    if (!cut || url.length < 9) return url;
    url = url.slice(0, -1);
  }
}

/** A link in a link has no meaning, and a browser wouldn't have it. */
function withoutLinks(parts: Inline[]): Inline[] {
  return parts.flatMap((p): Inline[] => (p.type === "link" || p.type === "file" ? withoutLinks(p.children) : "children" in p ? [{ ...p, children: withoutLinks(p.children) }] : [p]));
}

// ── Lines ────────────────────────────────────────────────────────────────

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?: +|$)(.*)$/;
const DIVIDER = /^ {0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

export function parseMarkdown(text: string): Block[] {
  return blocks(text.slice(0, MAX_TEXT).replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/^[\t ]+/, (room) => room.replaceAll("\t", "    "))), 0);
}

function blocks(lines: string[], depth: number): Block[] {
  const out: Block[] = [];
  let words: string[] = [];
  const flush = () => { if (words.length) out.push({ type: "p", children: parseInline(words.join("\n").trim()) }); words = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) { flush(); continue; }

    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const [, marks, info] = fence;
      const indent = /^ */.exec(line)![0].length;
      const body: string[] = [];
      // One that is never closed goes to the end: the agent is still writing, or was cut off.
      for (i++; i < lines.length && !(lines[i]!.trim().startsWith(marks!) && !lines[i]!.trim().replaceAll(marks![0]!, "")); i++) body.push(lines[i]!.replace(new RegExp(`^ {0,${indent}}`), ""));
      out.push({ type: "code", lang: info!.trim().split(/[\s,{]/)[0]!.slice(0, 40), text: body.join("\n") });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) { flush(); out.push({ type: "heading", level: heading[1]!.length, children: parseInline(heading[2] ?? "") }); continue; }
    if (RULE.test(line)) { flush(); out.push({ type: "hr" }); continue; }

    if (QUOTE.test(line) && depth < MAX_DEPTH) {
      flush();
      const inner: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]!); i++) inner.push(lines[i]!.replace(QUOTE, ""));
      i--;
      out.push({ type: "quote", children: blocks(inner, depth + 1) });
      continue;
    }

    const item = ITEM.exec(line);
    // In the middle of a text, "1986. A year" isn't a list.
    if (item && depth < MAX_DEPTH && (!words.length || !/^\d/.test(item[2]!) || /^1[.)]/.test(item[2]!))) {
      flush();
      const [list, next] = readList(lines, i, depth);
      out.push(list);
      i = next - 1;
      continue;
    }

    if (line.includes("|") && !words.length && DIVIDER.test(lines[i + 1] ?? "") && lines[i + 1]!.includes("-")) {
      const head = cells(line);
      const align = cells(lines[i + 1]!).map((c): Align => (c.endsWith(":") ? (c.startsWith(":") ? "center" : "right") : c.startsWith(":") ? "left" : undefined));
      if (head.length === align.length) {
        const rows: Inline[][][] = [];
        for (i += 2; i < lines.length && lines[i]!.includes("|"); i++) {
          const row = cells(lines[i]!);
          rows.push(head.map((_, n) => parseInline(row[n] ?? "")));
        }
        i--;
        out.push({ type: "table", align, head: head.map((c) => parseInline(c)), rows });
        continue;
      }
    }
    words.push(line.trimStart());
  }
  flush();
  return out;
}

function readList(lines: string[], from: number, depth: number): [Block, number] {
  const first = ITEM.exec(lines[from]!)!;
  const base = first[1]!.length;
  const ordered = /\d/.test(first[2]!);
  const items: { done?: boolean; children: Block[] }[] = [];
  let i = from;
  while (i < lines.length) {
    const item = ITEM.exec(lines[i]!);
    if (!item || item[1]!.length < base || item[1]!.length > base + 3 || /\d/.test(item[2]!) !== ordered || RULE.test(lines[i]!)) break;
    const own = item[1]!.length + item[2]!.length + 1;
    const task = /^\[([ xX])\] +(.*)$/.exec(item[3]!);
    const body = [task ? task[2]! : item[3]!];
    for (i++; i < lines.length; i++) {
      const line = lines[i]!;
      const room = /^ */.exec(line)![0].length;
      if (!line.trim()) {
        // An empty line belongs to it if what comes after does.
        const after = lines.slice(i + 1, i + 20).find((l) => l.trim());
        if (after === undefined || /^ */.exec(after)![0].length < Math.min(own, base + 2)) break;
        body.push("");
      } else if (room > base && (room >= own || ITEM.test(line) || room >= base + 2)) body.push(line.slice(Math.min(room, own)));
      else if (ITEM.test(line) || FENCE.test(line) || HEADING.test(line) || QUOTE.test(line) || RULE.test(line)) break;
      // The text goes on without being moved in.
      else if (body.at(-1)?.trim()) body.push(line);
      else break;
    }
    items.push({ ...(task ? { done: task[1] !== " " } : {}), children: blocks(body, depth + 1) });
    // Items with an empty line in between are still one list.
    let next = i;
    while (next < lines.length && !lines[next]!.trim()) next++;
    const more = next > i && next < lines.length ? ITEM.exec(lines[next]!) : null;
    if (more && more[1]!.length >= base && more[1]!.length <= base + 3 && /\d/.test(more[2]!) === ordered) i = next;
  }
  return [{ type: "list", ordered, start: ordered ? Number.parseInt(first[2]!) : 1, items }, i];
}

/** A row of a table. A bar in code or after a backslash is part of the text. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cell = "";
  let code = false;
  for (const [i, c] of [...line.trim().replace(/^\|/, "")].entries()) {
    if (c === "`") code = !code;
    if (c === "|" && !code && !(i > 0 && cell.endsWith("\\"))) { out.push(cell.trim()); cell = ""; }
    else cell = c === "|" && cell.endsWith("\\") ? `${cell.slice(0, -1)}|` : cell + c;
  }
  if (cell.trim()) out.push(cell.trim());
  return out.slice(0, MAX_COLUMNS);
}
