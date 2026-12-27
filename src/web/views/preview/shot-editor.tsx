import { Clipboard, Download, ListPlus, PencilLine, Send } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { withoutControls } from "../../../shared/plain.ts";
import { toBase64 } from "../../base64.ts";
import type { Screenshot } from "../../preview-bridge.ts";
import type { Say } from "../../say.ts";
import { rpc, toast } from "../../store.ts";
import { Button, Dialog, Field, Hint, Notice } from "../../ui.tsx";
import { insertIntoComposer } from "../chat/composer.ts";
import { sendWords } from "./picks.tsx";
import { ShotDrawing } from "./shot-drawing.tsx";
import { exportPng } from "./shot-export.ts";
import { captureWords, shotMessage, type Method } from "./shot-message.ts";
import {
  addShape, between, bottom, center, clamp, commit, hitTest, INKS, inside, mark, markers, MAX_LABEL,
  MAX_MARKERS, MAX_NOTE, MAX_POINTS, MAX_SHAPES, move, OUTLINE, redo, removeShape, replaceShape, resize, right,
  strokeFor, undo, type Drawing, type ElementAt, type History, type Point, type Shape, type Tool,
} from "./shot-model.ts";
import { ShotToolbar, TOOLS } from "./shot-toolbar.tsx";
import "./shot-editor.css";

export interface Shot {
  id: string;
  picture: Screenshot;
  src: string;
  url: string;
  method: Method;
  /** When it was taken. */
  at: number;
  history: History;
  /** The drawing that last went out or was queued. */
  sent?: Drawing;
  note: string;
  /** The bridge picked the element this picture is of. */
  picked?: ElementAt;
}

type Gesture = {
  start: Point; end: Point; trail: Point[]; id: string; pointer?: number;
  shape?: Shape; resize?: boolean;
  /** Nothing was hit: the picture itself is moved, which a finger can't do otherwise. Where it was scrolled to, and where the pointer went down on the screen. */
  pan?: { left: number; top: number; x: number; y: number };
};

type Action = "copy" | "download" | "add" | "send";
/** In the home folder and not in the repository, so that it is never among the agent's changes. The agent can read it there. */
const newPath = () => `/home/agent/.mindhead/screenshots/${crypto.randomUUID()}.png`;

function imageDownload(png: Blob) {
  const url = URL.createObjectURL(png);
  const link = Object.assign(document.createElement("a"), { href: url, download: "preview.png" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ShotEditor({ shot, say, workspace, update, onClose, onTray, canRetry, onRetry, trayNotice }: {
  shot: Shot; say: Say; workspace: string; update(shot: Shot): void; onClose(): void; onTray(): void;
  canRetry: boolean; onRetry?(): void; trayNotice?: ReactNode;
}) {
  const [tool, setTool] = useState<Tool>(() => shot.history.now.shapes.length ? "select" : "arrow");
  const [ink, setInk] = useState<Shape["ink"]>(INKS[0].value);
  const [zoom, setZoom] = useState(100);
  const [selectedId, setSelected] = useState<string>();
  const [cursor, setCursor] = useState<Point>();
  const [gesture, setGesture] = useState<Gesture>();
  const [busy, setBusy] = useState<Action>();
  const [error, setError] = useState("");
  const [path, setPath] = useState(newPath);
  const board = useRef<SVGSVGElement>(null);
  const textField = useRef<HTMLInputElement>(null);
  const markerField = useRef<HTMLTextAreaElement>(null);
  const newMarker = useRef<string>(undefined);
  const writing = useRef<string>(undefined);
  const latest = useRef(shot);
  latest.current = shot;
  const running = useRef(false);
  const [fit, setFit] = useState(1);
  const wrap = useRef<HTMLDivElement>(null);
  const { width, height } = shot.picture;
  const { history } = shot;
  const stroke = strokeFor(width, height);
  const scale = fit * zoom / 100;
  const unit = 1 / scale;
  const marks = markers(history.now);
  const selected = history.now.shapes.find((s) => s.id === selectedId);
  const change = (next: Partial<Shot>) => {
    latest.current = { ...latest.current, ...next };
    update(latest.current);
  };
  const edit = (next: Drawing) => change({ history: commit(latest.current.history, next) });
  const changeHistory = (op: typeof undo) => {
    setGesture(undefined);
    change({ history: op(latest.current.history) });
  };
  const remove = () => { if (selected) { edit(removeShape(history.now, selected.id)); setSelected(undefined); } };
  useEffect(() => {
    focusPicture();
  }, []);
  useEffect(() => {
    const el = wrap.current!;
    const measure = () => {
      // Zoom can add scrollbars. Fit uses the room the picture has before zooming.
      const box = el.getBoundingClientRect();
      const border = window.getComputedStyle(el);
      const availableWidth = box.width - parseFloat(border.borderLeftWidth) - parseFloat(border.borderRightWidth);
      const availableHeight = box.height - parseFloat(border.borderTopWidth) - parseFloat(border.borderBottomWidth);
      setFit(Math.min(1, Math.max(0, availableWidth) / width || 1, Math.max(0, availableHeight) / height || 1));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el, { box: "border-box" });
    return () => watcher.disconnect();
  }, [width, height]);
  useLayoutEffect(() => {
    if (newMarker.current && selected?.id === newMarker.current) {
      newMarker.current = undefined;
      markerField.current?.focus({ preventScroll: true });
      markerField.current?.scrollIntoView({ block: "nearest" });
    }
    if (tool === "select" && selected?.kind === "text" && !selected.text) textField.current?.focus();
  }, [tool, selected?.id]);

  function focusPicture() {
    board.current?.focus({ preventScroll: true });
    wrap.current!.closest(".dialog-body")!.scrollTop = 0;
  }

  const pick = (next: Tool) => {
    setGesture(undefined);
    setError("");
    setTool(next);
    focusPicture();
    setCursor(center({ x: 0, y: 0, width, height }));
  };
  const color = (next: Shape["ink"]) => {
    setInk(next);
    if (tool === "select" && selected && next !== selected.ink) edit(replaceShape(history.now, { ...selected, ink: next }));
  };

  const start = (p: Point, pointer?: number): Gesture | undefined => {
    const base = { start: p, end: p, trail: [p], id: crypto.randomUUID(), pointer };
    if (tool === "select") {
      const handle = selected && Math.hypot(right(selected.box) - p.x, bottom(selected.box) - p.y) <= unit * 12;
      const shape = handle ? selected : hitTest(history.now.shapes, p, Math.max(unit * 6, stroke * 2), stroke);
      setSelected(shape?.id);
      return shape ? { ...base, shape, resize: !!handle } : undefined;
    }
    if (tool !== "crop" && (history.now.shapes.length >= MAX_SHAPES || (tool === "marker" && marks.length >= MAX_MARKERS))) {
      setError(tool === "marker" && marks.length >= MAX_MARKERS ? "Ten numbered markers fit in a screenshot. Delete one to add another." : "The screenshot is full. Delete an annotation to add another.");
      return undefined;
    }
    setError("");
    return base;
  };

  const draft = (g: Gesture): Shape | undefined => {
    const dx = g.end.x - g.start.x, dy = g.end.y - g.start.y;
    if (tool === "select" && g.shape) {
      return g.resize ? resize(g.shape, dx, dy, width, height) : move(g.shape, dx, dy, width, height);
    }
    if (tool === "select" || tool === "crop") return undefined;
    const shape = mark(tool, { id: g.id, ink }, g.start, g.end, g.trail, history.now, stroke * 9);
    if (shape.kind !== "text" && shape.kind !== "marker") return shape;
    return move(shape, 0, 0, width, height);
  };

  const finish = (g: Gesture) => {
    setGesture(undefined);
    if (tool === "crop") {
      const crop = between(g.start, g.end);
      if (crop.width >= 2 && crop.height >= 2) edit({ ...history.now, crop });
      return;
    }
    const s = draft(g);
    if (!s) return;
    if (tool === "select") {
      if (g.end.x === g.start.x && g.end.y === g.start.y) return;
      edit(replaceShape(history.now, s));
    } else {
      if ((s.kind === "rectangle" || s.kind === "ellipse" || s.kind === "redact") && (s.box.width < 2 || s.box.height < 2)) return;
      if ((s.kind === "arrow" || s.kind === "freehand") && Math.max(s.box.width, s.box.height) < 2) return;
      if (tool === "marker") newMarker.current = s.id;
      edit(addShape(history.now, s));
      setSelected(s.id);
      if (tool === "text") setTool("select");
    }
  };

  const point = (e: PointerEvent<SVGSVGElement>): Point => {
    const b = e.currentTarget.getBoundingClientRect();
    return inside({ x: (e.clientX - b.left) * width / b.width, y: (e.clientY - b.top) * height / b.height }, width, height);
  };
  const extend = (g: Gesture, p: Point): Gesture => ({
    ...g, end: p,
    trail: tool === "freehand" && g.trail.length < MAX_POINTS && Math.hypot(g.end.x - p.x, g.end.y - p.y) >= unit ? [...g.trail, p] : g.trail,
  });

  const boardKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const p = cursor ?? center({ x: 0, y: 0, width, height });
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const step = unit * (e.shiftKey && tool !== "select" ? 1 : 10);
      const dx = dir[0]! * step, dy = dir[1]! * step;
      if (tool === "select" && selected) {
        const next = e.shiftKey ? resize(selected, dx, dy, width, height) : move(selected, dx, dy, width, height);
        edit(replaceShape(history.now, next));
      } else {
        const next = inside({ x: p.x + dx, y: p.y + dy }, width, height);
        setCursor(next);
        if (gesture) setGesture(extend(gesture, next));
        const rect = e.currentTarget.getBoundingClientRect(), room = wrap.current!.getBoundingClientRect();
        const x = rect.left + next.x * scale, y = rect.top + next.y * scale;
        wrap.current!.scrollBy(x < room.left ? x - room.left : Math.max(0, x - room.right + 8), y < room.top ? y - room.top : Math.max(0, y - room.bottom + 8));
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (gesture) finish(extend(gesture, p));
      else {
        const begun = start(p);
        if (begun && (tool === "text" || tool === "marker")) finish(begun);
        else if (tool !== "select") setGesture(begun);
      }
    }
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && gesture) { e.preventDefault(); e.stopPropagation(); setGesture(undefined); return; }
    if ((e.target as Element).closest("input,textarea,select,[contenteditable]")) return;
    const key = e.key.toUpperCase();
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (key === "Z" || key === "Y")) {
      e.preventDefault();
      changeHistory(key === "Y" || e.shiftKey ? redo : undo);
    } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      const choice = (Object.keys(TOOLS) as Tool[]).find((t) => TOOLS[t].key === key);
      if (choice) { e.preventDefault(); pick(choice); }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
    }
  };

  const writeShape = (s: Shape) => {
    const current = latest.current.history;
    const drawing = replaceShape(current.now, s);
    change({ history: writing.current === s.id ? { ...current, now: drawing } : commit(current, drawing) });
    writing.current = s.id;
  };

  const composed = () => {
    const s = latest.current;
    return shotMessage({ page: s.picture, url: s.url, path, method: s.method, note: s.note, drawing: s.history.now, element: s.picked });
  };

  const handOff = async (action: Action) => {
    if (running.current) return;
    running.current = true;
    setBusy(action);
    setError("");
    const text = composed();
    const png = exportPng(shot.picture.png, shot.history.now);
    let saved = false;
    try {
      if (action === "copy") {
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
          void png.catch(() => {});
          throw new Error("Image copy isn't available in this browser. Download the PNG instead.");
        }
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        toast("Copied screenshot");
      } else if (action === "download") imageDownload(await png);
      else {
        await rpc("file.write", { id: workspace, path, data: toBase64(new Uint8Array(await (await png).arrayBuffer())) });
        saved = true;
        if (action === "send") {
          // Lined up is said already.
          const now = say.now;
          if (!await say.send(text)) throw new Error("The message couldn't be sent.");
          change({ sent: shot.history.now });
          if (now) toast("Sent to the agent");
        }
        setPath(newPath());
        // It is still among the captures. Left open, it would look as if it had not gone out.
        onClose();
        // After the dialog has gone, which gives the keyboard back to where it was.
        if (action === "add") setTimeout(() => insertIntoComposer(workspace, text));
      }
    } catch (err) {
      void png.catch(() => {});
      if (action === "copy") setError("The browser couldn't copy the image. Download the PNG instead.");
      else if (action === "download") setError("The PNG couldn't be downloaded. Try again.");
      else if (saved) setError("The PNG was saved, but the message couldn't be sent. Try again.");
      else {
        const reason = err instanceof Error ? withoutControls(err.message.slice(0, 500)).trim() : "";
        setError(`The PNG couldn't be saved${reason ? ` (${reason})` : ""}. Try again, or download it.`);
      }
    } finally { running.current = false; setBusy(undefined); }
  };

  const preview = gesture && draft(gesture);
  const drawn = preview ? (gesture.shape ? replaceShape(history.now, preview).shapes : [...history.now.shapes, preview]) : history.now.shapes;
  const crop = tool === "crop" && gesture ? between(gesture.start, gesture.end) : history.now.crop;
  const open = () => { if (!running.current) onClose(); };
  const labelled = selected?.kind === "text";
  const actions = <div className="shot-editor-actions">
    <span className="grow muted">{say.why}</span>
    <Button icon={Clipboard} busy={busy === "copy"} disabled={!!busy} onClick={() => void handOff("copy")}>Copy PNG</Button>
    <Button icon={Download} busy={busy === "download"} disabled={!!busy} onClick={() => void handOff("download")}>Download</Button>
    <Button icon={PencilLine} busy={busy === "add"} disabled={!!busy} data-tip="Saves the picture and puts this into the message box, to go on writing" onClick={() => void handOff("add")}>Add to message</Button>
    <Button icon={say.now ? Send : ListPlus} kind="primary" busy={busy === "send"} disabled={!!busy} onClick={() => void handOff("send")}>{sendWords(say)}</Button>
  </div>;
  return <Dialog title="Annotate screenshot" size="full" onClose={open} footer={
    <div className="shot-editor-footer">
      {error && <Notice tone="failed">{error}</Notice>}
      {actions}
    </div>
  }>
    <div className="shot-editor" onKeyDown={keys} style={{ "--ink-outline": OUTLINE } as CSSProperties}>
      <div className="shot-meta">
        <span>{captureWords[shot.method]} · {shot.picture.viewport.width} × {shot.picture.viewport.height}</span>
        <Button kind="ghost" onClick={onTray} disabled={!!busy}>View captures</Button>
      </div>
      {trayNotice}
      {shot.picture.missing.length > 0 && <Notice>
        <details><summary>The page capture is incomplete.</summary><ul>{shot.picture.missing.map((m, i) => <li key={i}>{m}</li>)}</ul></details>
        {canRetry && <Button onClick={onRetry} disabled={!!busy}>Share this tab instead</Button>}
      </Notice>}
      <ShotToolbar {...{ tool, ink, zoom, pick, color, remove }} canUndo={!!history.past.length} canRedo={!!history.future.length} canDelete={!!selected}
        magnify={(n) => setZoom(Math.round(clamp(n, 50, 400)))} undo={() => changeHistory(undo)} redo={() => changeHistory(redo)} />
      <div className="shot-surface" ref={wrap} style={{ aspectRatio: `${width} / ${height}`, "--picture-height": `${height + 2}px` } as CSSProperties}>
        <svg className="shot-picture" data-tool={tool} ref={board} viewBox={`0 0 ${width} ${height}`} width={width * scale} height={height * scale}
          tabIndex={0} role="application" aria-label="Screenshot drawing area" aria-describedby="shot-keys"
          onKeyDown={boardKey} onBlur={() => { setCursor(undefined); setGesture(undefined); }}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            e.preventDefault();
            e.currentTarget.focus({ preventScroll: true });
            setCursor(undefined);
            const { scrollLeft: left, scrollTop: top } = wrap.current!, p = point(e);
            const g = start(p, e.pointerId) ?? (tool === "select" ? { start: p, end: p, trail: [], id: "", pointer: e.pointerId, pan: { left, top, x: e.clientX, y: e.clientY } } : undefined);
            if (g) e.currentTarget.setPointerCapture(e.pointerId);
            setGesture(g);
          }}
          onPointerMove={(e) => {
            if (gesture?.pointer !== e.pointerId) return;
            const { pan } = gesture;
            if (pan) wrap.current!.scrollTo(pan.left + pan.x - e.clientX, pan.top + pan.y - e.clientY);
            else setGesture(extend(gesture, point(e)));
          }}
          onPointerUp={(e) => {
            if (gesture?.pointer !== e.pointerId) return;
            if (gesture.pan) setGesture(undefined);
            else finish(extend(gesture, point(e)));
          }}
          onLostPointerCapture={(e) => { if (gesture?.pointer === e.pointerId) setGesture(undefined); }}>
          <image href={shot.src} width={width} height={height} />
          <ShotDrawing {...{ width, height, stroke, crop, cursor, unit }} shapes={drawn} selected={tool === "select" ? preview ?? selected : undefined} />
        </svg>
      </div>
      {marks.length > 0 && <ol className="shot-notes" aria-label="Numbered notes">{marks.map((s) => {
        return <li key={s.id}>
          <Button kind="ghost" aria-label={`Select marker ${s.number}`} aria-pressed={selectedId === s.id} onClick={() => { pick("select"); setSelected(s.id); setCursor(center(s.box)); }}>{s.number}</Button>
          <Field label={`Note for marker ${s.number}`}>
            <textarea ref={selectedId === s.id ? markerField : undefined} aria-label={`Note for marker ${s.number}`} rows={1} maxLength={MAX_NOTE}
              value={s.note} onBlur={() => { writing.current = undefined; }} onChange={(e) => writeShape({ ...s, note: e.target.value })}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                focusPicture();
              }} />
          </Field>
        </li>;
      })}</ol>}
      <details className="shot-keys" id="shot-keys"><summary>Drawing with the keyboard</summary><Hint>
        Choose a tool. In the picture, use the arrow keys and Enter to place a mark or start and finish a shape. In Select, Enter picks a shape, the arrows move it, Shift with the arrows resizes it, and Delete removes it. Escape cancels a drawing in progress.
      </Hint></details>
      {history.now.crop && <Button kind="ghost" className="shot-uncrop" onClick={() => edit({ ...history.now, crop: undefined })}>Clear crop</Button>}
      {labelled && <Field label="Text label"><input ref={textField} aria-label="Text label" value={selected.text} maxLength={MAX_LABEL} onBlur={() => { writing.current = undefined; }}
        onChange={(e) => {
          const text = e.target.value;
          const box = { ...selected.box, width: Math.min(width, Math.max(selected.box.height, Array.from(text).length * selected.box.height * .43)) };
          writeShape(move({ ...selected, text, box }, 0, 0, width, height));
        }} /></Field>}
      <Field label="Overall note"><textarea aria-label="Overall note" rows={2} maxLength={MAX_NOTE} value={shot.note} onChange={(e) => change({ note: e.target.value })} /></Field>
      <details className="shot-message"><summary>What the agent gets</summary><pre>{composed()}</pre></details>
    </div>
  </Dialog>;
}
