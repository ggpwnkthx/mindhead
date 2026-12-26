/** What the agent changed, to read and to comment on, next to the agent itself. */

import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Columns2, Copy, Ellipsis, FileText, GitBranch, MessageSquarePlus, Rows3, SendHorizontal, Undo2, WrapText } from "lucide-react";
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import { hunkRef } from "../guest/hunks.ts";
import type { ReviewNote, Workspace } from "../shared/types.ts";
import { type PaintedLine, paint, sideBySide, type Span } from "./code.ts";
import { type FileDiff, parseDiff } from "./diff.ts";
import { branchStatus } from "./repo.ts";
import { useRepoRead } from "./repo-view.tsx";
import { attempt, loadStored, message, plural, rpc, saveStored, setPrefs, toast, useApp, usePrefs } from "./store.ts";
import { Act, Button, Confirm, copy, IconButton, keyName, Menu, Segmented, Spinner, isMod } from "./ui.tsx";
import "./changes.css";

/** A file with more changed lines than this starts out folded. */
const LONG = 800;

// ── The diff, shared by the panel and the tab ────────────────────────────

export interface Diff { files: FileDiff[]; truncated: boolean }

const readDiff = (id: string) => rpc("repo.diff", { id });

export function useDiff(w: Workspace): { diff?: Diff; error?: string; reload(): void } {
  const { result, error, reload } = useRepoRead(w, readDiff);
  const text = result?.data.text;
  const truncated = result?.data.truncated ?? false;
  const diff = useMemo(() => text === undefined ? undefined : { files: parseDiff(text), truncated }, [text, truncated]);
  return { diff, error, reload };
}

/** What a file's changes are, in short, so that "viewed" ends when they change. */
export function fingerprint(file: FileDiff): string {
  let h = 5381;
  for (const hunk of file.hunks) for (const l of hunk.lines) if (l.kind !== "context") for (let i = 0; i < l.text.length; i++) h = ((h * 33) ^ l.text.charCodeAt(i)) >>> 0;
  return `${file.status}:${file.additions}:${file.deletions}:${h.toString(36)}`;
}

export function useViewed(id: string): { has(f: FileDiff): boolean; set(f: FileDiff, on: boolean): void } {
  const key = `viewed.${id}`;
  const [viewed, setViewed] = useState<Record<string, string>>(() => loadStored(key, {}));
  return {
    has: (f) => viewed[f.path] === fingerprint(f),
    set: (f, on) => setViewed((now) => { const next = { ...now }; if (on) next[f.path] = fingerprint(f); else delete next[f.path]; saveStored(key, next); return next; }),
  };
}

// ── The tab ──────────────────────────────────────────────────────────────

type Hunk = FileDiff["hunks"][number];
interface Ctx { w: Workspace; writing?: string; setWriting(key: string | undefined): void; restore(path: string, hunk: Hunk): Promise<void> }
const NoteContext = createContext<Ctx>(undefined!);

export function ChangesTab({ w, diff, error, reload, reveal, viewed, openFile, showBranch = true }: { w: Workspace; diff?: Diff; error?: string; reload(): void; reveal?: { path: string; n: number }; viewed: ReturnType<typeof useViewed>; openFile(path: string): void; showBranch?: boolean }) {
  const app = useApp();
  const { diff: mode, wrap } = usePrefs();
  const notes = app.notes.filter((n) => n.workspaceId === w.id);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [writing, setWriting] = useState<string>();
  const [undoing, setUndoing] = useState<FileDiff>();
  const list = useRef<HTMLDivElement>(null);
  const files = diff?.files ?? [];
  const isFolded = (f: FileDiff) => folded[f.path] ?? (viewed.has(f) || f.additions + f.deletions > LONG);

  useEffect(() => {
    if (!reveal) return;
    setFolded((now) => ({ ...now, [reveal.path]: false }));
    requestAnimationFrame(() => list.current?.querySelector(`[data-path="${CSS.escape(reveal.path)}"]`)?.scrollIntoView({ block: "start" }));
  }, [reveal]);

  const branch = branchStatus(w).branch;
  const branchLabel = showBranch && <span className="tab-branch" title={branch}><GitBranch aria-hidden="true" /><code>{branch}</code></span>;
  if (!diff || !files.length) return (
    <div className="changes">
      {branchLabel && <div className="toolbar">{branchLabel}</div>}
      <div className="fill center">{!diff
        ? error ? <p className="muted">{error}</p> : <Spinner>Reading the changes</Spinner>
        : <div className="nothing"><h3>No changes yet</h3><p>Edits show up here while the agent makes them, committed or not.</p></div>}
      </div>
    </div>
  );
  const allFolded = files.every(isFolded);
  // One hunk goes back to what it was; the rest of the file stays as the agent left it.
  const restore = async (path: string, hunk: Hunk) => {
    const ref = hunkRef(hunk);
    const undo = async () => { await attempt(() => rpc("repo.restore", { id: w.id, path, hunk: ref, undo: true }), "The change is back"); reload(); };
    try {
      await rpc("repo.restore", { id: w.id, path, hunk: ref });
      reload();
      toast(`Restored a change in ${path}`, { action: { label: "Undo", run: () => void undo() } });
    } catch (err) {
      // What was looked at may be old by now, so show the file as it is.
      reload();
      toast(message(err), { bad: true });
    }
  };
  return (
    <NoteContext value={{ w, writing, setWriting, restore }}>
      <div className="changes">
        <div className="toolbar">
          <span className="file-count">{plural(files.length, "file")} <Counts add={sum(files, "additions")} del={sum(files, "deletions")} /></span>
          {branchLabel}<span className="grow" />
          <IconButton icon={allFolded ? ChevronsUpDown : ChevronsDownUp} label={allFolded ? "Unfold all" : "Fold all"} onClick={() => setFolded(Object.fromEntries(files.map((f) => [f.path, !allFolded])))} />
          <IconButton icon={WrapText} label="Wrap long lines" active={wrap} onClick={() => setPrefs({ wrap: !wrap })} />
          <Segmented label="Diff layout" value={mode} onChange={(diff) => setPrefs({ diff })} options={[{ value: "unified", label: "One column", icon: Rows3 }, { value: "split", label: "Side by side", icon: Columns2 }]} />
        </div>
        <div className={`files ${wrap ? "wrap" : ""}`} ref={list}>
          {diff.truncated && <p className="notice">This is only the first part; the whole diff is too long to show.</p>}
          {files.map((f) => {
            const fold = isFolded(f);
            const mine = notes.filter((n) => n.path === f.path);
            return (
              <section key={f.path} className="file" data-path={f.path}>
                <header>
                  <button type="button" className="file-name" aria-expanded={!fold} onClick={() => setFolded({ ...folded, [f.path]: !fold })}>
                    {fold ? <ChevronRight /> : <ChevronDown />}
                    <FileName path={f.path} old={f.oldPath} />
                    {f.status !== "modified" && <em className={`tag ${f.status}`}>{f.status}</em>}
                  </button>
                  <Counts add={f.additions} del={f.deletions} />
                  <label className="viewed"><input type="checkbox" checked={viewed.has(f)} onChange={(e) => { viewed.set(f, e.target.checked); setFolded({ ...folded, [f.path]: e.target.checked }); }} />Viewed</label>
                  <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="More" {...p} />} items={[
                    ...(f.status !== "deleted" ? [{ label: "Open the file", icon: FileText, run: () => openFile(f.path) }] : []),
                    { label: "Copy its path", icon: Copy, run: () => void copy(f.path) },
                    "line",
                    { label: "Undo its changes", icon: Undo2, danger: true, run: () => setUndoing(f) },
                  ]} />
                </header>
                {!fold && <div className="file-body"><FileBody file={f} mode={f.additions && f.deletions ? mode : "unified"} notes={mine} writing={writing} /></div>}
              </section>
            );
          })}
        </div>
        <Outbox w={w} notes={notes.filter((n) => !n.sentAt)} />
      </div>
      {undoing && <Confirm title="Undo its changes?" action="Undo changes" danger onClose={() => setUndoing(undefined)} run={async () => { const r = await attempt(() => rpc("repo.discard", { id: w.id, path: undoing.path })); if (r.ok) reload(); return r.ok; }}><p><code>{undoing.path}</code> goes back to how it was when the branch started.</p></Confirm>}
    </NoteContext>
  );
}

const sum = (files: FileDiff[], key: "additions" | "deletions") => files.reduce((n, f) => n + f[key], 0);

export function Counts({ add, del }: { add: number; del: number }) {
  return <span className="counts">{add > 0 && <ins>+{add}</ins>}{del > 0 && <del>−{del}</del>}</span>;
}

/** The name first, because that's what one looks for; where it is comes after. */
export function FileName({ path, old }: { path: string; old?: string }) {
  const at = path.lastIndexOf("/");
  return <span className="path" title={old ? `${old} → ${path}` : path}><b>{path.slice(at + 1)}</b>{at > 0 && <span>{path.slice(0, at)}</span>}</span>;
}

/** Notes wait here until they're sent, together with whatever else there is to say. */
function Outbox({ w, notes }: { w: Workspace; notes: ReviewNote[] }) {
  const app = useApp();
  const [text, setText] = useState("");
  const agent = app.harnesses.find((h) => h.id === w.harness)?.name ?? "the agent";
  const send = async () => { if ((await attempt(() => rpc("note.send", { id: w.id, extra: text }), `Sent to ${agent}`)).ok) setText(""); };
  const ready = notes.length > 0 || text.trim() !== "";
  return (
    <div className={`outbox ${notes.length ? "has" : ""}`}>
      {notes.length > 0 && <span className="pill"><MessageSquarePlus />{plural(notes.length, "note")}</span>}
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={notes.length ? "Add something for all of it" : `Tell ${agent} what to change, or click a line`} aria-label="Message to the agent" onKeyDown={(e) => { if (e.key === "Enter" && ready) void send(); }} />
      <Act icon={SendHorizontal} kind={ready ? "primary" : "plain"} disabled={!ready} run={send}>{notes.length ? `Send ${plural(notes.length, "note")}` : "Send"}</Act>
    </div>
  );
}

// ── One file ─────────────────────────────────────────────────────────────

const FileBody = memo(function FileBody({ file, mode, notes }: { file: FileDiff; mode: "unified" | "split"; notes: ReviewNote[]; writing?: string }) {
  const hunks = useMemo(() => paint(file), [file]);
  if (file.binary) return <p className="muted pad">This file isn't text.</p>;
  if (!hunks.length) return <p className="muted pad">{file.status === "renamed" ? "Only its name changed." : "It's empty."}</p>;
  const span = mode === "unified" ? 3 : 4;
  return (
    <table className={`diff ${mode}`}>
      <colgroup>{mode === "unified" ? <><col className="num" /><col className="num" /><col /></> : <><col className="num" /><col className="half" /><col className="num" /><col className="half" /></>}</colgroup>
      {hunks.map((lines, i) => (
        <tbody key={i} className="hunk">
          <HunkHead file={file} n={i} first={lines[0]?.new ?? 1} span={span} />
          {mode === "unified"
            ? lines.flatMap((l) => [<UnifiedRow key={keyOf(l)} line={l} path={file.path} />, <Notes key={`n${keyOf(l)}`} line={l} path={file.path} notes={notes} span={span} />])
            : sideBySide(lines).flatMap(({ left, right }, r) => [
                <tr key={`${i}.${r}`}>
                  <Half line={left} side="old" path={file.path} />
                  <Half line={right} side="new" path={file.path} />
                </tr>,
                ...(left && left.kind === "del" ? [<Notes key={`l${i}.${r}`} line={left} path={file.path} notes={notes} span={span} />] : []),
                ...(right ? [<Notes key={`r${i}.${r}`} line={right} path={file.path} notes={notes} span={span} />] : []),
              ])}
        </tbody>
      ))}
    </table>
  );
});

/** Above a hunk: what it is in, and a quiet way to restore it. */
function HunkHead({ file, n, first, span }: { file: FileDiff; n: number; first: number; span: number }) {
  const { restore } = useContext(NoteContext);
  const [busy, setBusy] = useState(false);
  const hunk = file.hunks[n]!;
  const text = hunk.header || (n || first > 1 ? "⋯" : "");
  return (
    <tr className={`gap ${text ? "" : "quiet"}`}>
      <td colSpan={span}>
        {text}
        <button type="button" className="restore" disabled={busy} aria-label={`Restore the change at line ${first}`} data-tip="Put these lines back as they were" onClick={async () => { setBusy(true); await restore(file.path, hunk); setBusy(false); }}>Restore</button>
      </td>
    </tr>
  );
}

const place = (l: PaintedLine) => (l.kind === "del" ? { side: "old" as const, line: l.old! } : { side: "new" as const, line: l.new! });
const keyOf = (l: PaintedLine) => { const p = place(l); return `${p.side}${p.line}`; };

function Code({ spans }: { spans: Span[] }) {
  return <>{spans.map((s, i) => (s.cls ? <span key={i} className={s.cls}>{s.text}</span> : s.text))}{!spans.some((s) => s.text) && " "}</>;
}

function NoteButton({ line, path }: { line: PaintedLine; path: string }) {
  const { setWriting } = useContext(NoteContext);
  return <button type="button" className="note-btn" aria-label={`Note on line ${place(line).line}`} onClick={() => setWriting(`${path}:${keyOf(line)}`)}><MessageSquarePlus /></button>;
}

function UnifiedRow({ line, path }: { line: PaintedLine; path: string }) {
  const { setWriting } = useContext(NoteContext);
  const start = () => setWriting(`${path}:${keyOf(line)}`);
  return (
    <tr className={line.kind}>
      <td className="num" data-n={line.old ?? ""} onClick={start} />
      <td className="num" data-n={line.new ?? ""} onClick={start}><NoteButton line={line} path={path} /></td>
      <td className="code"><Code spans={line.spans} /></td>
    </tr>
  );
}

function Half({ line, side, path }: { line?: PaintedLine; side: "old" | "new"; path: string }) {
  const { setWriting } = useContext(NoteContext);
  if (!line) return <><td className="num blank" /><td className="code blank" /></>;
  const kind = line.kind;
  const noted = side === "new" || kind === "del";
  return <><td className={`num ${kind}`} data-n={side === "old" ? line.old : line.new} onClick={noted ? () => setWriting(`${path}:${keyOf(line)}`) : undefined}>{noted && <NoteButton line={line} path={path} />}</td><td className={`code ${kind}`}><Code spans={line.spans} /></td></>;
}

function Notes({ line, path, notes, span }: { line: PaintedLine; path: string; notes: ReviewNote[]; span: number }) {
  const { w, writing, setWriting } = useContext(NoteContext);
  const at = place(line);
  const here = notes.filter((n) => n.side === at.side && n.line === at.line);
  const open = writing === `${path}:${keyOf(line)}`;
  if (!here.length && !open) return null;
  return (
    <tr className="notes"><td colSpan={span}>
      {here.map((n) => (
        <div key={n.id} className={`note ${n.sentAt ? "sent" : ""}`}>
          <p>{n.body}</p>
          <footer><span>{n.sentAt ? "Sent" : "Not sent yet"}</span><Button kind="ghost" onClick={() => void attempt(() => rpc("note.delete", { id: n.id }))}>{n.sentAt ? "Hide" : "Delete"}</Button></footer>
        </div>
      ))}
      {open && <Writer onDone={async (body) => {
        if (body && !(await attempt(() => rpc("note.add", { workspaceId: w.id, path, ...at, code: line.text, body }))).ok) return;
        setWriting(undefined);
      }} />}
    </td></tr>
  );
}

function Writer({ onDone }: { onDone(body?: string): Promise<void> }) {
  const [body, setBody] = useState("");
  return (
    <div className="note writing">
      <textarea autoFocus rows={3} value={body} placeholder="What should change here?" aria-label="Note" onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => {
        if (e.key === "Escape") void onDone();
        if (e.key === "Enter" && (isMod(e) || e.ctrlKey) && body.trim()) { e.preventDefault(); void onDone(body.trim()); }
      }} />
      <footer><span /><Button kind="ghost" onClick={() => void onDone()}>Cancel</Button><Act kind="primary" disabled={!body.trim()} run={() => onDone(body.trim())} data-tip={keyName("Enter")}>Add note</Act></footer>
    </div>
  );
}
