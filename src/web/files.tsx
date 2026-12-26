/** The workspace's files: a tree, and an editor for one of them. */

import { indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { ChevronDown, ChevronRight, File as FileIcon, Folder, FolderOpen, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workspace } from "../shared/types.ts";
import { languageFor } from "./code.ts";
import { revOf } from "./repo.ts";
import { attempt, message, rpc } from "./store.ts";
import { toBase64 } from "./base64.ts";
import { Act, Empty, IconButton, Loading, Spinner, Toolbar } from "./ui.tsx";
import "./files.css";

type Entry = { name: string; dir: boolean; size: number };

export function FileTree({ w, open, current }: { w: Workspace; open(path: string): void; current?: string }) {
  const [folders, setFolders] = useState<Record<string, Entry[] | "loading">>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set([""]));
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
      return (
        <li key={full} role="none">
          <button type="button" role="treeitem" className="tree-row" aria-expanded={e.dir ? isOpen : undefined} aria-current={current === full} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => (e.dir ? toggle(full) : open(full))}>
            {e.dir ? <>{isOpen ? <ChevronDown className="chev" /> : <ChevronRight className="chev" />}{isOpen ? <FolderOpen /> : <Folder />}</> : <><i /><FileIcon /></>}
            <span>{e.name}</span>
          </button>
          {e.dir && isOpen && <ul role="group">{level(full, depth + 1)}</ul>}
        </li>
      );
    });
  };
  return (
    <div className="tree">
      <div className="section-title"><span>/workspace</span><IconButton icon={RefreshCw} label="Read again" onClick={() => expanded.forEach((p) => void load(p))} /></div>
      <ul role="tree">{level("", 0)}</ul>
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

/** What was typed and not saved, by workspace and file: going to another tab must not cost it. */
const unsaved = new Map<string, string>();

export function FileTab({ w, path, shown, place }: { w: Workspace; path: string; shown: boolean; /** Where in it to go. */ place?: Place }) {
  const holder = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(undefined);
  const [content, setContent] = useState<{ text?: string; image?: string; error?: string }>();
  const key = `${w.id} ${path}`;
  const [dirty, setDirty] = useState(() => unsaved.has(key));
  const save = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let url: string | undefined;
    let gone = false;
    rpc("file.read", { id: w.id, path }).then(({ data }) => {
      if (gone) return;
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const type = IMAGES[path.split(".").at(-1)!.toLowerCase()];
      if (type) return setContent({ image: (url = URL.createObjectURL(new Blob([bytes], { type }))) });
      if (bytes.subarray(0, 8000).includes(0)) return setContent({ error: "This file isn't text." });
      setContent({ text: new TextDecoder().decode(bytes) });
    }, (e) => !gone && setContent({ error: message(e) }));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [w.id, path]);

  useEffect(() => {
    if (content?.text === undefined) return;
    const language = languageFor(path);
    const editor = new EditorView({
      parent: holder.current!,
      state: EditorState.create({
        doc: unsaved.get(key) ?? content.text,
        extensions: [
          keymap.of([{ key: "Mod-s", run: () => { void save.current(); return true; } }, indentWithTab]),
          basicSetup,
          syntaxHighlighting(classHighlighter),
          placeField,
          language ?? [],
          EditorView.updateListener.of((u) => { if (u.docChanged) { unsaved.set(key, u.state.doc.toString()); setDirty(true); } }),
        ],
      }),
    });
    view.current = editor;
    return () => { editor.destroy(); view.current = undefined; };
  }, [content?.text]);
  // After the one above, so that a file that was just read has its editor.
  useEffect(() => { if (view.current && place?.line) goToLine(view.current, place.line); }, [place, content?.text]);

  save.current = async () => {
    const text = view.current!.state.doc.toString();
    if ((await attempt(() => rpc("file.write", { id: w.id, path, data: toBase64(new TextEncoder().encode(text)) }), "Saved")).ok && view.current?.state.doc.toString() === text) { unsaved.delete(key); setDirty(false); }
  };
  return (
    <div className="file-tab" hidden={!shown}>
      <Toolbar><span className="grow crumbs">{path.split("/").map((part, i, all) => <span key={i}>{part}{i < all.length - 1 && <ChevronRight />}</span>)}</span>{dirty && <Act kind="primary" run={() => save.current()}>Save</Act>}</Toolbar>
      {!content && <Loading />}
      {content?.error && <Empty>{content.error}</Empty>}
      {content?.image && <div className="fill center picture"><img src={content.image} alt={path} /></div>}
      {content?.text !== undefined && <div className="editor" ref={holder} />}
    </div>
  );
}
