/** The workspace's files: a tree, and an editor for one of them. */

import { indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { ChevronDown, ChevronRight, File as FileIcon, Folder, FolderOpen, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workspace } from "../shared/types.ts";
import { languageFor } from "./code.ts";
import { revOf } from "./repo.ts";
import { attempt, message, rpc } from "./store.ts";
import { toBase64 } from "./base64.ts";
import { Act, IconButton, Spinner } from "./ui.tsx";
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

export function FileTab({ w, path, shown }: { w: Workspace; path: string; shown: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(undefined);
  const [content, setContent] = useState<{ text?: string; image?: string; error?: string }>();
  const [dirty, setDirty] = useState(false);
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
        doc: content.text,
        extensions: [
          keymap.of([{ key: "Mod-s", run: () => { void save.current(); return true; } }, indentWithTab]),
          basicSetup,
          syntaxHighlighting(classHighlighter),
          language ?? [],
          EditorView.updateListener.of((u) => { if (u.docChanged) setDirty(true); }),
        ],
      }),
    });
    view.current = editor;
    return () => editor.destroy();
  }, [content?.text]);

  save.current = async () => {
    const text = view.current!.state.doc.toString();
    if ((await attempt(() => rpc("file.write", { id: w.id, path, data: toBase64(new TextEncoder().encode(text)) }), "Saved")).ok) setDirty(false);
  };
  return (
    <div className="file-tab" hidden={!shown}>
      <div className="toolbar"><span className="grow crumbs">{path.split("/").map((part, i, all) => <span key={i}>{part}{i < all.length - 1 && <ChevronRight />}</span>)}</span>{dirty && <Act kind="primary" run={() => save.current()}>Save</Act>}</div>
      {!content && <div className="fill center"><Spinner /></div>}
      {content?.error && <div className="fill center"><p className="muted">{content.error}</p></div>}
      {content?.image && <div className="fill center picture"><img src={content.image} alt={path} /></div>}
      {content?.text !== undefined && <div className="editor" ref={holder} />}
    </div>
  );
}
