/** The workspace's files: a tree, and an editor for one of them. */

import { indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { ChevronDown, ChevronRight, File as FileIcon, Folder, FolderOpen, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import type { Workspace } from "../shared/types.ts";
import { languageFor } from "./code.ts";
import { revOf } from "./repo.ts";
import { attempt, message, rpc } from "./store.ts";
import { toBase64 } from "./base64.ts";
import { Act, Button, Confirm, Dialog, Empty, IconButton, Loading, Notice, Spinner, Toolbar } from "./ui.tsx";
import "./files.css";

type Entry = { name: string; dir: boolean; size: number };

/** What was typed and not saved, by workspace and file: going to another tab must not cost it. The tree marks it. */
type Draft = { text: string; base: string };
const unsaved = new Map<string, Draft>();

function warnBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault();
  e.returnValue = true;
}

export function changedOnDisk(draft: Draft, disk: string | null) {
  return disk !== draft.base && disk !== draft.text;
}
const watching = new Set<() => void>();
let version = 0;
const watch = (tell: () => void) => (watching.add(tell), () => void watching.delete(tell));
const keyOf = (workspaceId: string, path: string) => `${workspaceId} ${path}`;

/** `undefined` once the file has what was typed, or it was given up. */
export function keepUnsaved(workspaceId: string, path: string, draft: Draft | undefined): void {
  const key = keyOf(workspaceId, path);
  const had = unsaved.has(key);
  if (draft === undefined) unsaved.delete(key);
  else unsaved.set(key, draft);
  if (had === unsaved.has(key)) return;
  if (typeof window !== "undefined") {
    if (!unsaved.size) window.removeEventListener("beforeunload", warnBeforeUnload);
    else if (unsaved.size === 1 && !had) window.addEventListener("beforeunload", warnBeforeUnload);
  }
  version++;
  for (const tell of watching) tell();
}

/** Which files of a workspace have something that isn't saved. */
function useUnsaved(workspaceId: string): string[] {
  const read = () => version;
  useSyncExternalStore(watch, read, read);
  const head = keyOf(workspaceId, "");
  return [...unsaved.keys()].filter((k) => k.startsWith(head)).map((k) => k.slice(head.length));
}

/** The folders that are open in each workspace's tree, so that it is as it was left. */
const unfolded = new Map<string, Set<string>>();

const parents = (path: string) => path.split("/").slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join("/"));

/** Up and down go along what is in sight, right opens a folder or steps into it, left closes it or steps out. */
function treeKeys(e: KeyboardEvent<HTMLUListElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')];
  const now = e.target as HTMLElement;
  const at = all.indexOf(now);
  const open = now.getAttribute("aria-expanded");
  let to: HTMLElement | null | undefined;
  if (e.key === "ArrowDown") to = all[at + 1];
  else if (e.key === "ArrowUp") to = all[at - 1];
  else if (e.key === "Home") to = all[0];
  else if (e.key === "End") to = all.at(-1);
  else if (e.key === "ArrowRight" && open === "false") now.click();
  else if (e.key === "ArrowRight" && open === "true") to = all[at + 1];
  else if (e.key === "ArrowLeft" && open === "true") now.click();
  else if (e.key === "ArrowLeft") to = now.closest('[role="group"]')?.parentElement?.querySelector<HTMLElement>('[role="treeitem"]');
  else return;
  e.preventDefault();
  to?.focus();
}

export function FileTree({ w, open, current }: { w: Workspace; open(path: string): void; current?: string }) {
  const [folders, setFolders] = useState<Record<string, Entry[] | "loading">>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["", ...(unfolded.get(w.id) ?? []), ...(current ? parents(current) : [])]));
  useEffect(() => void unfolded.set(w.id, expanded), [w.id, expanded]);
  const changed = useUnsaved(w.id);
  const latest = useRef(new Map<string, object>());
  const load = useCallback(async (path: string) => {
    const request = {};
    latest.current.set(path, request);
    const r = await attempt(() => rpc("file.list", { id: w.id, path: path || "." }));
    if (latest.current.get(path) !== request) return;
    latest.current.delete(path);
    setFolders((now) => ({ ...now, [path]: r.ok ? r.value : [] }));
  }, [w.id]);
  // What is open is read again when the agent changed something.
  const mark = revOf(w);
  useEffect(() => { for (const path of expanded) void load(path); }, [load, mark]);
  // Somebody was sent to a file: the folders down to it open.
  useEffect(() => {
    const closed = current ? parents(current).filter((p) => !expanded.has(p)) : [];
    if (!closed.length) return;
    setExpanded(new Set([...expanded, ...closed]));
    for (const path of closed) void load(path);
  }, [current]);

  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) next.delete(path);
    else { next.add(path); void load(path); }
    setExpanded(next);
  };
  const level = (path: string, depth: number) => {
    const entries = folders[path];
    if (!entries) return depth ? null : <Spinner />;
    if (entries === "loading") return null;
    return entries.map((e) => {
      const full = path ? `${path}/${e.name}` : e.name;
      const isOpen = expanded.has(full);
      // A folder that is closed says that there is something in it.
      const dot = e.dir ? !isOpen && changed.some((p) => p.startsWith(`${full}/`)) : changed.includes(full);
      return (
        <li key={full} role="none">
          <button type="button" role="treeitem" className="tree-row" aria-expanded={e.dir ? isOpen : undefined} aria-current={current === full} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => (e.dir ? toggle(full) : open(full))}>
            {e.dir ? <>{isOpen ? <ChevronDown className="chev" /> : <ChevronRight className="chev" />}{isOpen ? <FolderOpen /> : <Folder />}</> : <><i /><FileIcon /></>}
            <span>{e.name}</span>
            {dot && <b className="tree-unsaved" role="img" aria-label={e.dir ? "Has changes that aren't saved" : "Changes that aren't saved"}>•</b>}
          </button>
          {e.dir && isOpen && <ul role="group">{level(full, depth + 1)}</ul>}
        </li>
      );
    });
  };
  return (
    <div className="tree">
      <div className="section-title"><span>/workspace</span><IconButton icon={RefreshCw} label="Read again" onClick={() => expanded.forEach((p) => void load(p))} /></div>
      <ul role="tree" aria-label="Files" onKeyDown={treeKeys}>{level("", 0)}</ul>
    </div>
  );
}

const IMAGES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon" };

/** A line of a file that somebody was sent to. A new object each time, so that the same line can be gone to again. */
export interface Place { path: string; line?: number }

const mark = StateEffect.define<number>();
const marked = Decoration.line({ class: "cm-place" });
/** The line somebody was sent to. The mark stays with it while the text above it changes. */
const placeField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    const to = tr.effects.find((e) => e.is(mark));
    return to ? Decoration.set(marked.range(to.value)) : marks.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** A line that the file no longer has is its last one: it was longer when somebody wrote the number down. */
function goToLine(view: EditorView, line: number): void {
  const { from } = view.state.doc.line(Math.min(Math.max(1, Math.trunc(line)), view.state.doc.lines));
  view.dispatch({ selection: { anchor: from }, effects: [mark.of(from), EditorView.scrollIntoView(from, { y: "center" })] });
}

export function FileTab({ w, path, shown, place }: { w: Workspace; path: string; shown: boolean; /** Where in it to go. */ place?: Place }) {
  const holder = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(undefined);
  const [content, setContent] = useState<{ text?: string; image?: string; error?: string }>();
  const key = keyOf(w.id, path);
  const dirty = useUnsaved(w.id).includes(path);
  /** What the file has, as it was last read or written. */
  const disk = useRef<string>(undefined);
  const [asking, setAsking] = useState(false);
  const [conflict, setConflict] = useState<string | null>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const save = useRef<(approved?: string | null) => Promise<void>>(async () => {});

  useEffect(() => {
    let url: string | undefined;
    let gone = false;
    rpc("file.read", { id: w.id, path }).then(({ data }) => {
      if (gone) return;
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const type = IMAGES[path.split(".").at(-1)!.toLowerCase()];
      if (type) return setContent({ image: (url = URL.createObjectURL(new Blob([bytes], { type }))) });
      if (bytes.subarray(0, 8000).includes(0)) return setContent({ error: "This file isn't text." });
      const text = new TextDecoder().decode(bytes);
      disk.current = text;
      if (unsaved.get(key)?.text === text) keepUnsaved(w.id, path, undefined);
      setContent({ text });
    }, (e) => {
      if (gone) return;
      // The file may be gone. What was typed into it is still here, to be saved again.
      disk.current = undefined;
      setContent({ error: message(e), text: unsaved.get(key)?.text });
    });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [w.id, path]);

  useEffect(() => {
    if (content?.text === undefined) return;
    const language = languageFor(path);
    const editor = new EditorView({
      parent: holder.current!,
      state: EditorState.create({
        doc: unsaved.get(key)?.text ?? content.text,
        extensions: [
          keymap.of([{ key: "Mod-s", run: () => { void save.current(); return true; } }, indentWithTab]),
          basicSetup,
          syntaxHighlighting(classHighlighter),
          placeField,
          language ?? [],
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return;
            const now = u.state.doc.toString();
            const base = unsaved.get(key)?.base ?? disk.current;
            keepUnsaved(w.id, path, now === disk.current || base === undefined ? undefined : { text: now, base });
          }),
        ],
      }),
    });
    view.current = editor;
    return () => { editor.destroy(); view.current = undefined; };
  }, [content?.text]);
  // After the one above, so that a file that was just read has its editor.
  useEffect(() => { if (view.current && place?.line) goToLine(view.current, place.line); }, [place, content?.text]);

  save.current = async (approved) => {
    const draft = unsaved.get(key);
    if (!draft || !view.current || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const read = await attempt(async () => {
        const file = await rpc("file.read", { id: w.id, path }).catch(error => {
          // Only an absent file can be recreated. Other read failures must block the write.
          if (/\bENOENT\b/.test(message(error))) return null;
          throw error;
        });
        if (!file) return null;
        const bytes = Uint8Array.from(atob(file.data), c => c.charCodeAt(0));
        if (bytes.subarray(0, 8000).includes(0)) throw new Error("This file isn't text.");
        return new TextDecoder().decode(bytes);
      });
      if (!read.ok || !view.current || !unsaved.has(key)) return;
      const latest = read.value;
      disk.current = latest ?? undefined;
      if (changedOnDisk(draft, latest) && approved !== latest) {
        setConflict(latest);
        return;
      }
      const { text } = draft;
      if (latest !== text && !(await attempt(() => rpc("file.write", { id: w.id, path, data: toBase64(new TextEncoder().encode(text)) }), "Saved")).ok) return;
      disk.current = text;
      setConflict(undefined);
      if (content?.error) setContent({ text: content.text });
      // A later edit starts from the version just written, even after leaving the tab.
      const now = view.current?.state.doc.toString() ?? unsaved.get(key)?.text;
      keepUnsaved(w.id, path, now === undefined || now === text ? undefined : { text: now, base: text });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const discard = async () => {
    const editor = view.current;
    if (editor && disk.current !== undefined) editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: disk.current } });
    else setContent({ error: content?.error });
    keepUnsaved(w.id, path, undefined);
    return true;
  };
  const draft = unsaved.get(key);
  return (
    <div className="file-tab" hidden={!shown}>
      <Toolbar><span className="grow crumbs">{path.split("/").map((part, i, all) => <span key={i}>{part}{i < all.length - 1 && <ChevronRight />}</span>)}</span>{dirty && <><Button kind="ghost" disabled={saving} onClick={() => setAsking(true)}>Discard</Button><Button kind="primary" busy={saving} disabled={content?.text === undefined} onClick={() => void save.current()}>Save</Button></>}</Toolbar>
      {draft && disk.current !== undefined && changedOnDisk(draft, disk.current) && <Notice>The file changed on disk. Your draft is shown below.</Notice>}
      {conflict !== undefined && <Dialog title="The file changed on disk" onClose={() => { if (!saving) setConflict(undefined); }}
        footer={<>
          <Button disabled={saving} onClick={() => setConflict(undefined)}>Cancel</Button>
          {conflict !== null && <Button disabled={saving} onClick={() => { void discard(); setConflict(undefined); }}>Take theirs</Button>}
          <Act kind="danger" run={() => save.current(conflict)}>Keep mine</Act>
        </>}>
        {conflict === null ? <p>{path} was deleted. Keep mine recreates it from your draft.</p>
          : <p>Keep mine overwrites {path}. Take theirs replaces your draft with the file on disk.</p>}
      </Dialog>}
      {asking && <Confirm title="Discard what you typed?" action="Discard" danger onClose={() => setAsking(false)} run={discard}><p>{path} goes back to what the file has.</p></Confirm>}
      {!content && <Loading />}
      {content?.error && (content.text === undefined ? <Empty>{content.error}</Empty> : <Notice tone="failed">{content.error}. What you typed is below.</Notice>)}
      {content?.image && <div className="fill center picture"><img src={content.image} alt={path} /></div>}
      {content?.text !== undefined && <div className="editor" ref={holder} />}
    </div>
  );
}
