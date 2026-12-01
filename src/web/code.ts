/** Languages: for the editor, and for colouring diffs line by line. */

import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { go as golang } from "@codemirror/lang-go";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { php } from "@codemirror/lang-php";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import { csharp, kotlin } from "@codemirror/legacy-modes/mode/clike";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { classHighlighter, highlightCode } from "@lezer/highlight";
import type { FileDiff, Line } from "./diff.ts";

const stream = (parser: StreamParser<unknown>) => () => new LanguageSupport(StreamLanguage.define(parser));
const LANGUAGES: [RegExp, () => LanguageSupport][] = [
  [/\.(ts|mts|cts)$/, () => javascript({ typescript: true })],
  [/\.tsx$/, () => javascript({ typescript: true, jsx: true })],
  [/\.(js|mjs|cjs|jsx)$/, () => javascript({ jsx: true })],
  [/\.(json|jsonc|webmanifest)$|\.lock$/, json],
  [/\.(css|scss|less)$/, css],
  [/\.(html?|svg|xml|vue|svelte)$/, html],
  [/\.(md|mdx|markdown)$/, () => markdown()],
  [/\.pyi?$/, python],
  [/\.rs$/, rust],
  [/\.go$/, golang],
  [/\.ya?ml$/, yaml],
  [/\.sql$/, () => sql()],
  [/\.(c|h|cc|cpp|hpp|cxx)$/, cpp],
  [/\.java$/, java],
  [/\.php$/, () => php()],
  [/\.cs$/, stream(csharp)],
  [/\.kts?$/, stream(kotlin)],
  [/\.rb$|(^|\/)(Gemfile|Rakefile)$/, stream(ruby)],
  [/\.swift$/, stream(swift)],
  [/\.toml$/, stream(toml)],
  [/(^|\/)(Dockerfile|Containerfile)[^/]*$|\.(Dockerfile|Containerfile)$/, stream(dockerFile)],
  [/\.(sh|bash|zsh|env)$|(^|\/)\.(bashrc|profile|env[^/]*)$/, stream(shell)],
];
const cache = new Map<RegExp, LanguageSupport>();

export function languageFor(path: string): LanguageSupport | undefined {
  const found = LANGUAGES.find(([pattern]) => pattern.test(path));
  if (!found) return undefined;
  let support = cache.get(found[0]);
  if (!support) cache.set(found[0], (support = found[1]()));
  return support;
}

export interface Span { text: string; cls: string }

function colour(lines: string[], path: string): Span[][] {
  const language = languageFor(path);
  // Minified files and the like: colour costs more than it gives.
  if (!language || lines.length > 4000 || lines.some((l) => l.length > 2000)) return lines.map((text) => [{ text, cls: "" }]);
  const code = lines.join("\n");
  const out: Span[][] = [[]];
  highlightCode(code, language.language.parser.parse(code), classHighlighter, (text, cls) => out.at(-1)!.push({ text, cls }), () => out.push([]));
  return out;
}

/** Which part of a changed line is really different, or nothing if that says little. */
export function difference(a: string, b: string): { a: [number, number]; b: [number, number] } | undefined {
  let start = 0;
  const max = Math.min(a.length, b.length);
  while (start < max && a[start] === b[start]) start++;
  let end = 0;
  while (end < max - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  // Whole words read better than single letters.
  const word = /\w/;
  while (start > 0 && word.test(a[start - 1]!) && (word.test(a[start] ?? "") || word.test(b[start] ?? ""))) start--;
  while (end > 0 && word.test(a[a.length - end]!) && (word.test(a[a.length - end - 1] ?? "") || word.test(b[b.length - end - 1] ?? ""))) end--;
  const same = a.slice(0, start).trim().length + a.slice(a.length - end).trim().length;
  if (same < Math.max(a.trim().length, b.trim().length) * 0.35) return undefined;
  return { a: [start, a.length - end], b: [start, b.length - end] };
}

function mark(spans: Span[], [from, to]: [number, number]): Span[] {
  if (from >= to) return spans;
  const out: Span[] = [];
  let at = 0;
  for (const { text, cls } of spans) {
    const cuts = [0, from - at, to - at, text.length].map((n) => Math.max(0, Math.min(n, text.length)));
    for (let i = 0; i < 3; i++) if (cuts[i + 1]! > cuts[i]!) out.push({ text: text.slice(cuts[i], cuts[i + 1]), cls: i === 1 ? `${cls} changed` : cls });
    at += text.length;
  }
  return out;
}

export type PaintedLine = Line & { spans: Span[] };

/** The hunks of a file with colours, and with the changed words marked. */
export function paint(file: FileDiff): PaintedLine[][] {
  return file.hunks.map(({ lines }) => {
    const side = (skip: Line["kind"]) => {
      const mine = lines.filter((l) => l.kind !== skip);
      const spans = colour(mine.map((l) => l.text), file.path);
      return new Map(mine.map((l, i) => [l, spans[i] ?? [{ text: l.text, cls: "" }]]));
    };
    const [before, after] = [side("add"), side("del")];
    const painted = new Map<Line, Span[]>(lines.map((l) => [l, (l.kind === "del" ? before : after).get(l)!]));
    for (const { dels, adds } of blocks(lines)) {
      for (let i = 0; i < Math.min(dels.length, adds.length); i++) {
        const d = difference(dels[i]!.text, adds[i]!.text);
        if (!d) continue;
        painted.set(dels[i]!, mark(painted.get(dels[i]!)!, d.a));
        painted.set(adds[i]!, mark(painted.get(adds[i]!)!, d.b));
      }
    }
    return lines.map((l) => ({ ...l, spans: painted.get(l)! }));
  });
}

function blocks(lines: Line[]): { dels: Line[]; adds: Line[] }[] {
  const out: { dels: Line[]; adds: Line[] }[] = [];
  let block: { dels: Line[]; adds: Line[] } | undefined;
  for (const l of lines) {
    if (l.kind === "context") { block = undefined; continue; }
    if (!block || (l.kind === "del" && block.adds.length)) out.push((block = { dels: [], adds: [] }));
    (l.kind === "del" ? block.dels : block.adds).push(l);
  }
  return out;
}

/** Rows for two columns: what was removed next to what came in its place. */
export function sideBySide<T extends Line>(lines: T[]): { left?: T; right?: T }[] {
  const rows: { left?: T; right?: T }[] = [];
  let dels: T[] = [];
  let adds: T[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(dels.length, adds.length); i++) rows.push({ left: dels[i], right: adds[i] });
    dels = [];
    adds = [];
  };
  for (const l of lines) {
    if (l.kind === "del") { if (adds.length) flush(); dels.push(l); }
    else if (l.kind === "add") adds.push(l);
    else { flush(); rows.push({ left: l, right: l }); }
  }
  flush();
  return rows;
}
