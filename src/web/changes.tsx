/** What the agent changed, to read and to comment on, next to the agent itself. */

import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Columns2, Copy, Ellipsis, FileText, GitBranch, MessageSquarePlus, Rows3, SendHorizontal, Undo2, WrapText } from "lucide-react";
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { hunkRef, type HunkRef } from "../guest/hunks.ts";
import type { ReviewNote, Workspace } from "../shared/types.ts";
import { typeInto } from "./at-prompt.tsx";
import { type PaintedLine, paint, sideBySide, type Span } from "./code.ts";
import { type FileDiff, parseDiff } from "./diff.ts";
import { clearDraft, useDraft } from "./drafts.ts";
import { branchStatus } from "./repo.ts";
import { useRepoRead } from "./repo-view.tsx";
import { attempt, loadStored, message, plural, rpc, saveStored, sentWords, setPrefs, toast, useApp, usePrefs } from "./store.ts";
import { Act, Button, Confirm, copy, Empty, Hint, IconButton, isMod, keyName, Loading, Menu, Notice, Segmented, Toolbar } from "./ui.tsx";
import "./changes.css";

/** A file with more changed lines than this starts out folded. */
const LONG = 800;

// ── The diff, read by the agent’s page ────────────────────────────

export interface Diff { files: FileDiff[]; truncated: boolean; base?: string }

const readDiff = (id: string) => rpc("repo.diff", { id });

export function useDiff(w: Workspace): { diff?: Diff; error?: string; reload(): void } {
  const { result, error, reload } = useRepoRead(w, readDiff);
  const { text, truncated = false, base } = result?.data ?? {};
  const diff = useMemo(() => text === undefined ? undefined : { files: parseDiff(text), truncated, base }, [text, truncated, base]);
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
    set: (f, on) => setViewed((now) => {
      const next = on ? { ...now, [f.path]: fingerprint(f) } : { ...now };
      if (!on) delete next[f.path];
      saveStored(key, next);
      return next;
    }),
  };
}

// ── The tab ──────────────────────────────────────────────────────────────

type Hunk = FileDiff["hunks"][number];
interface Ctx { w: Workspace; readOnly: boolean; writing?: string; setWriting(key: string | undefined): void; restore(file: FileDiff, hunk: Hunk): Promise<void> }
const NoteContext = createContext<Ctx>(undefined!);

interface ChangesProps {
  w: Workspace;
  diff?: Diff;
  error?: string;
  reload(): void;
  reveal?: { path: string; n: number };
  viewed: ReturnType<typeof useViewed>;
  openFile(path: string): void;
  showBranch?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  index?(compactControls?: ReactNode): ReactNode;
  history?: ReactNode;
}

export function ChangesTab({ w, diff, error, reload, reveal, viewed, openFile, showBranch = true, readOnly = false, compact = false, index, history }: ChangesProps) {
  const { notes: allNotes } = useApp();
  const { diff: mode, wrap } = usePrefs();
  const notes = useMemo(() => readOnly ? [] : allNotes.filter((n) => n.workspaceId === w.id), [allNotes, readOnly, w.id]);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [writing, setWriting] = useState<string>();
  const [undoing, setUndoing] = useState<FileDiff>();
  const [removing, setRemoving] = useState<{ path: string; hunk: HunkRef }>();
  const list = useRef<HTMLDivElement>(null);
  const files = diff?.files ?? [];
  const isFolded = (f: FileDiff) => Object.hasOwn(folded, f.path) ? folded[f.path] : viewed.has(f) || f.additions + f.deletions > LONG;

  useEffect(() => {
    if (!reveal) return;
    setFolded((now) => ({ ...now, [reveal.path]: false }));
    const frame = requestAnimationFrame(() => list.current?.querySelector(`[data-path="${CSS.escape(reveal.path)}"]`)?.scrollIntoView({ block: "start", inline: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  const branch = branchStatus(w).branch;
  const branchLabel = showBranch && <span className="tab-branch" title={branch}><GitBranch aria-hidden="true" /><code>{branch}</code></span>;
  const allFolded = files.every(isFolded);
  const viewedCount = files.filter(viewed.has).length;
  const pending = notes.filter((n) => !n.sentAt);
  // One hunk goes back to what it was; the rest of the file stays as the agent left it.
  const restore = async (path: string, ref: HunkRef) => {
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
  // Taking a whole file away is asked about first, as undoing all of its changes is.
  const ask = async (file: FileDiff, hunk: Hunk) => {
    if (!diff?.base) { reload(); toast("The diff didn't name a base commit. Reload Changes before restoring.", { bad: true }); return; }
    const ref = hunkRef(hunk, diff.base);
    if (removes(file)) setRemoving({ path: file.path, hunk: ref });
    else await restore(file.path, ref);
  };
  const controls = !!files.length && <>
    <IconButton icon={allFolded ? ChevronsUpDown : ChevronsDownUp} label={allFolded ? "Unfold all" : "Fold all"} onClick={() => setFolded(Object.fromEntries(files.map((f) => [f.path, !allFolded])))} />
    <IconButton icon={WrapText} label="Wrap long lines" active={wrap} onClick={() => setPrefs({ wrap: !wrap })} />
    {!compact && <Segmented label="Diff layout" value={mode ?? "unified"} onChange={(diff) => setPrefs({ diff })} options={[{ value: "unified", label: "One column", icon: Rows3 }, { value: "split", label: "Side by side", icon: Columns2 }]} />}
  </>;
  return (
    <NoteContext value={{ w, readOnly, writing, setWriting, restore: ask }}>
      <div className={`changes ${compact ? "compact" : ""}`}>
        {(!compact || !index) && (!!files.length || branchLabel) && <Toolbar>
          {!!files.length && <span className="changes-progress">{viewedCount} of {files.length} viewed</span>}
          {branchLabel}<span className="grow" />{controls}
        </Toolbar>}
        <div className={`changes-content ${index ? "with-index" : ""}`}>
          {index && (compact
            ? index(controls)
            : <aside className="changes-rail" aria-label="Files and branch history">{index()}{history}</aside>)}
          <div className={`changes-files ${wrap ? "wrap" : ""}`} ref={list}>
            {!diff
              ? error
                ? <Empty title="Couldn’t read the changes" action={<Button onClick={reload}>Try again</Button>}>{error}</Empty>
                : <Loading>Reading the changes</Loading>
              : !files.length && <Empty title="No changes yet">Edits show up here while the agent makes them, committed or not.</Empty>}
            {diff && error && <Notice tone="failed">Couldn’t refresh the changes. <Button onClick={reload}>Try again</Button></Notice>}
            {diff?.truncated && <Notice>This is only the first part; the whole diff is too long to show.</Notice>}
            {files.map((f) => {
              const fold = isFolded(f);
              const mine = notes.filter((n) => n.path === f.path);
              return (
                <section key={f.path} className="file" data-path={f.path}>
                  <header>
                    <button type="button" className="file-name" aria-expanded={!fold} onClick={() => setFolded((now) => ({ ...now, [f.path]: !fold }))}>
                      {fold ? <ChevronRight /> : <ChevronDown />}
                      <FileName path={f.path} old={f.oldPath} />
                      {f.status !== "modified" && <em className={`tag ${f.status}`}>{f.status}</em>}
                    </button>
                    <Counts add={f.additions} del={f.deletions} />
                    <label className="viewed"><input type="checkbox" checked={viewed.has(f)} onChange={(e) => { viewed.set(f, e.target.checked); setFolded((now) => ({ ...now, [f.path]: e.target.checked })); }} />Viewed</label>
                    <Menu align="end" trigger={(p) => <IconButton icon={Ellipsis} label="More" {...p} />} items={[
                      ...(f.status !== "deleted" ? [{ label: "Open the file", icon: FileText, run: () => openFile(f.path) }] : []),
                      { label: "Copy its path", icon: Copy, run: () => void copy(f.path) },
                      ...(!readOnly ? ["line" as const, { label: "Undo its changes", icon: Undo2, danger: true, run: () => setUndoing(f) }] : []),
                    ]} />
                  </header>
                  {!fold && <div className="file-body"><FileBody file={f} mode={!compact && f.additions && f.deletions && mode === "split" ? "split" : "unified"} notes={mine} writing={writing} /></div>}
                </section>
              );
            })}
          </div>
          {compact && history}
        </div>
        {!readOnly && (files.length > 0 || pending.length > 0) && <Outbox w={w} notes={pending} />}
      </div>
      {undoing && <Confirm title="Undo its changes?" action="Undo changes" danger onClose={() => setUndoing(undefined)} run={async () => { const r = await attempt(() => rpc("repo.discard", { id: w.id, path: undoing.path })); if (r.ok) reload(); return r.ok; }}><p><code>{undoing.path}</code> goes back to how it was when the branch started.</p></Confirm>}
      {removing && <Confirm title="Remove this added file?" action="Remove file" danger onClose={() => setRemoving(undefined)} run={async () => { await restore(removing.path, removing.hunk); return true; }}><p><code>{removing.path}</code> wasn't there when the branch started.</p></Confirm>}
    </NoteContext>
  );
}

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
  const draft = `review ${w.id}`;
  const [text, setText] = useDraft(draft);
  const [adding, setAdding] = useState(false);
  const sending = useRef(false);
  const agent = app.harnesses.find((h) => h.id === w.harness)?.name ?? "the agent";
  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      if (!(await typeInto(w.id, (force) => rpc("note.send", { id: w.id, extra: text, force }), sentWords(`Sent to ${agent}`))).ok) return;
      clearDraft(draft, text);
      setAdding(false);
    } finally {
      sending.current = false;
    }
  };
  const ready = notes.length > 0 || text.trim() !== "";
  return (
    <form data-part="composer" className={`changes-outbox ${notes.length ? "has-notes" : ""}`} onSubmit={(e) => {
      e.preventDefault();
      if (ready) void send();
    }}>
      <span className="changes-note-count"><MessageSquarePlus aria-hidden="true" />{plural(notes.length, "note")}</span>
      {adding
        ? <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something for all of it" aria-label="Message about all the changes" onKeyDown={(e) => { if (e.key === "Escape") setAdding(false); }} />
        : <Button kind="ghost" aria-expanded={false} onClick={() => setAdding(true)}>{text ? "Edit your message" : "Add something for all of it"}</Button>}
      <Act icon={SendHorizontal} kind={ready ? "primary" : "plain"} disabled={!ready} run={send}>Send</Act>
    </form>
  );
}

// ── One file ─────────────────────────────────────────────────────────────

const FileBody = memo(function FileBody({ file, mode, notes }: { file: FileDiff; mode: "unified" | "split"; notes: ReviewNote[]; writing?: string }) {
  const hunks = useMemo(() => paint(file), [file]);
  if (file.binary) return <Hint>This file isn't text.</Hint>;
  if (!hunks.length) return <Hint>{file.status === "renamed" ? "Only its name changed." : "It's empty."}</Hint>;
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

/** An added file that is all in one hunk is gone once that is restored. */
const removes = (file: FileDiff) => file.status === "added" && file.hunks.length === 1;

/** Above a hunk: what it is in, and a quiet way to restore it. */
function HunkHead({ file, n, first, span }: { file: FileDiff; n: number; first: number; span: number }) {
  const { restore, readOnly } = useContext(NoteContext);
  const [busy, setBusy] = useState(false);
  const hunk = file.hunks[n]!;
  const text = hunk.header || (n || first > 1 ? "⋯" : "");
  if (readOnly && !text) return null;
  const whole = removes(file);
  const tip = whole ? "Remove this added file" : file.status === "deleted" ? "Bring this file back" : "Put these lines back as they were";
  return (
    <tr className={`gap ${text ? "" : "quiet"}`}>
      <td colSpan={span}>
        {text}
        {!readOnly && <button type="button" className="restore" disabled={busy} aria-label={whole ? tip : `Restore the change at line ${first}`} data-tip={tip} onClick={async () => { setBusy(true); await restore(file, hunk); setBusy(false); }}>{whole ? tip : "Restore"}</button>}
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
  const at = `${path}:${keyOf(line)}`;
  return <button type="button" className="note-btn" data-note={at} aria-label={`Note on line ${place(line).line}`} onClick={() => setWriting(at)}><MessageSquarePlus /></button>;
}

function UnifiedRow({ line, path }: { line: PaintedLine; path: string }) {
  const { setWriting, readOnly } = useContext(NoteContext);
  const start = () => setWriting(`${path}:${keyOf(line)}`);
  return (
    <tr className={line.kind}>
      <td className="num" data-n={line.old ?? ""} onClick={readOnly ? undefined : start} />
      <td className="num" data-n={line.new ?? ""} onClick={readOnly ? undefined : start}>{!readOnly && <NoteButton line={line} path={path} />}</td>
      <td className="code"><Code spans={line.spans} /></td>
    </tr>
  );
}

function Half({ line, side, path }: { line?: PaintedLine; side: "old" | "new"; path: string }) {
  const { setWriting, readOnly } = useContext(NoteContext);
  if (!line) return <><td className="num blank" /><td className="code blank" /></>;
  const kind = line.kind;
  const noted = !readOnly && (side === "new" || kind === "del");
  return <><td className={`num ${kind}`} data-n={side === "old" ? line.old : line.new} onClick={noted ? () => setWriting(`${path}:${keyOf(line)}`) : undefined}>{noted && <NoteButton line={line} path={path} />}</td><td className={`code ${kind}`}><Code spans={line.spans} /></td></>;
}

function Notes({ line, path, notes, span }: { line: PaintedLine; path: string; notes: ReviewNote[]; span: number }) {
  const { w, writing, setWriting } = useContext(NoteContext);
  const at = place(line);
  const here = notes.filter((n) => n.side === at.side && n.line === at.line);
  const row = useRef<HTMLTableRowElement>(null);
  const key = `${path}:${keyOf(line)}`;
  const open = writing === key;
  if (!here.length && !open) return null;
  return (
    <tr ref={row} className="notes"><td colSpan={span}>
      {here.map((n) => (
        <div key={n.id} className={`note ${n.sentAt ? "sent" : ""}`}>
          <p>{n.body.slice(0, 8000)}</p>
          <footer><span>{n.sentAt ? "Sent" : "Not sent yet"}</span><Button kind="ghost" onClick={() => void attempt(() => rpc("note.delete", { id: n.id }))}>{n.sentAt ? "Hide" : "Delete"}</Button></footer>
        </div>
      ))}
      {open && <Writer draft={`note ${w.id} ${path}:${keyOf(line)}`} onDone={async (body) => {
        if (body && !(await attempt(() => rpc("note.add", { workspaceId: w.id, path, ...at, code: line.text, body }))).ok) return false;
        row.current?.closest(".file")?.querySelector<HTMLElement>(`[data-note="${CSS.escape(key)}"]`)?.focus();
        setWriting(undefined);
        return true;
      }} />}
    </td></tr>
  );
}

function Writer({ draft, onDone }: { draft: string; onDone(body?: string): Promise<boolean> }) {
  const [body, setBody] = useDraft(draft);
  const saving = useRef(false);
  const done = async (text?: string) => {
    if (saving.current) return;
    saving.current = true;
    try {
      if (await onDone(text)) clearDraft(draft, body);
    } finally {
      saving.current = false;
    }
  };
  return (
    <div className="note writing">
      <textarea autoFocus rows={3} value={body} placeholder="What should change here?" aria-label="Note" onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); void done(); }
        if (e.key === "Enter" && (isMod(e) || e.ctrlKey) && body.trim()) { e.preventDefault(); void done(body.trim()); }
      }} />
      <footer><span /><Button kind="ghost" onClick={() => void done()}>Cancel</Button><Act kind="primary" disabled={!body.trim()} run={() => done(body.trim())} data-tip={keyName("Enter")}>Add note</Act></footer>
    </div>
  );
}
