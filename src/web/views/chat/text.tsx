/** Draws what markdown.ts read, and code. Everything ends up as text in elements that are made here; nothing of an agent's is ever HTML. */

import { Copy } from "lucide-react";
import { createElement, memo, useMemo, type ReactNode } from "react";
import { paint, type PaintedLine } from "../../code.ts";
import type { FileDiff } from "../../diff.ts";
import { followLink } from "../../ports.tsx";
import { attempt } from "../../store.ts";
import { copy, IconButton } from "../../ui.tsx";
import { openTab } from "../kit.ts";
import { type Block, filePath, type Inline, parseMarkdown } from "./markdown.ts";

export const copyText = (text: string) => void attempt(() => copy(text), "Copied");

/** What agents call a language, where that isn't how its files end. */
const ENDINGS: Record<string, string> = { typescript: "ts", javascript: "js", python: "py", python3: "py", bash: "sh", shell: "sh", console: "sh", "shell-session": "sh", zsh: "sh", rust: "rs", golang: "go", ruby: "rb", kotlin: "kt", csharp: "cs", "c#": "cs", "c++": "cpp", markdown: "md", yml: "yaml", jsonl: "json", json5: "json", text: "txt", plaintext: "txt" };

/** A name that code.ts knows the language by. */
export function nameFor(lang: string): string {
  const l = lang.toLowerCase();
  if (l === "dockerfile" || l === "containerfile") return "Dockerfile";
  // Some write the file's own name there.
  return /[./]/.test(l) ? lang : `x.${ENDINGS[l] ?? l}`;
}

export function Spans({ line }: { line: PaintedLine }) {
  return <>{line.spans.map((s, i) => (s.cls ? <span key={i} className={s.cls}>{s.text}</span> : s.text))}</>;
}

/** The lines of a change, without numbers: an agent's edit doesn't say where in the file it was. */
export function Change({ file }: { file: FileDiff }) {
  const hunks = useMemo(() => paint(file), [file]);
  return (
    <div className="chat-change">
      {hunks.map((lines, i) => (
        <div key={i}>
          {(i > 0 || file.hunks[i]!.header) && <p>{file.hunks[i]!.header || "⋯"}</p>}
          {lines.map((l, n) => <div key={n} className={l.kind}><i aria-label={l.kind === "add" ? "added" : l.kind === "del" ? "removed" : undefined}>{l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}</i><Spans line={l} /></div>)}
        </div>
      ))}
    </div>
  );
}

/** With the colours of the editor. `label` says what it is where that isn't clear. */
export const Code = memo(function Code({ text, lang = "", label }: { text: string; lang?: string; label?: string }) {
  const lines = useMemo(() => {
    const kind = (l: string) => (lang !== "diff" ? "context" as const : l.startsWith("+") ? "add" as const : l.startsWith("-") ? "del" as const : "context" as const);
    return paint({ path: nameFor(lang), status: "modified", binary: false, additions: 0, deletions: 0, hunks: [{ header: "", lines: text.split("\n").map((l) => ({ kind: "context" as const, text: l })) }] })[0]!.map((l) => ({ ...l, kind: kind(l.text) }));
  }, [text, lang]);
  return (
    <div className="chat-code">
      <header><span>{label ?? lang}</span><IconButton icon={Copy} label="Copy the code" onClick={() => copyText(text)} /></header>
      <pre tabIndex={0}>{lines.map((l, i) => <span key={i} className={l.kind === "context" ? undefined : l.kind}><Spans line={l} />{i < lines.length - 1 && "\n"}</span>)}</pre>
    </div>
  );
});

/** Something in backticks that can only be a file: with a folder, and with an ending. */
const looksLikeFile = (text: string) => (/^(?:\/workspace\/)?[\w@.+-]+(?:\/[\w@.+()[\]-]+)*\/[\w@.+()[\]-]*\.[a-z]\w{0,9}(?::\d+(?:[:-]\d+)*)?$/i.test(text) ? filePath(text) : undefined);

export function FileLink({ id, path, line, children }: { id: string; path: string; line?: number; children?: ReactNode }) {
  return <button type="button" className="link chat-file" title={`Open ${path}${line ? `, line ${line}` : ""}`} onClick={() => openTab(id, { tab: "file", path, line })}>{children ?? path}</button>;
}

/** `id` is the workspace's: its files and its ports are what a link in there means. Text that isn't from a workspace has none, and names no file. */
export const Markdown = memo(function Markdown({ id, text }: { id?: string; text: string }) {
  const parts = useMemo(() => parseMarkdown(text), [text]);
  return <div className="chat-md">{parts.map((b, i) => <BlockView key={i} id={id} block={b} />)}</div>;
});

function BlockView({ id, block: b }: { id?: string; block: Block }): ReactNode {
  switch (b.type) {
    case "p": return <p><Inlines id={id} parts={b.children} /></p>;
    // The page and what is on it have the first levels.
    case "heading": return createElement(`h${Math.min(6, b.level + 2)}`, { className: `level-${Math.min(3, b.level)}` }, <Inlines id={id} parts={b.children} />);
    case "code": return <Code text={b.text} lang={b.lang} />;
    case "quote": return <blockquote>{b.children.map((c, i) => <BlockView key={i} id={id} block={c} />)}</blockquote>;
    case "hr": return <hr />;
    case "list": {
      const items = b.items.map((item, i) => (
        <li key={i} className={item.done === undefined ? undefined : "task"}>
          {item.done !== undefined && <input type="checkbox" checked={item.done} readOnly disabled aria-label={item.done ? "Done" : "Not done"} />}
          {/* Items of one line stand close together. */}
          {item.children.map((c, n) => (n === 0 && c.type === "p" ? <Inlines key={n} id={id} parts={c.children} /> : <BlockView key={n} id={id} block={c} />))}
        </li>
      ));
      return b.ordered ? <ol start={b.start}>{items}</ol> : <ul>{items}</ul>;
    }
    case "table": return (
      <div className="chat-table" tabIndex={0} role="region" aria-label="Table"><table>
        <thead><tr>{b.head.map((c, i) => <th key={i} style={{ textAlign: b.align[i] }}><Inlines id={id} parts={c} /></th>)}</tr></thead>
        <tbody>{b.rows.map((row, r) => <tr key={r}>{row.map((c, i) => <td key={i} style={{ textAlign: b.align[i] }}><Inlines id={id} parts={c} /></td>)}</tr>)}</tbody>
      </table></div>
    );
  }
}

function Inlines({ id, parts }: { id?: string; parts: Inline[] }): ReactNode {
  return parts.map((p, i) => {
    switch (p.type) {
      case "text": return p.text;
      case "code": { const file = id && looksLikeFile(p.text); return file ? <FileLink key={i} id={id!} {...file}><code>{p.text}</code></FileLink> : <code key={i}>{p.text}</code>; }
      case "strong": return <strong key={i}><Inlines id={id} parts={p.children} /></strong>;
      case "em": return <em key={i}><Inlines id={id} parts={p.children} /></em>;
      case "del": return <del key={i}><Inlines id={id} parts={p.children} /></del>;
      case "file": return id ? <FileLink key={i} id={id} path={p.path} line={p.line}><Inlines id={id} parts={p.children} /></FileLink> : <Inlines key={i} parts={p.children} />;
      // Its real address shows, since the words can say another one. "localhost" is the agent's, as in its terminal.
      case "link": return <a key={i} href={p.href} title={p.href} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (id && p.href.startsWith("http")) { e.preventDefault(); followLink(id, p.href); } }}><Inlines id={id} parts={p.children} /></a>;
    }
  });
}
