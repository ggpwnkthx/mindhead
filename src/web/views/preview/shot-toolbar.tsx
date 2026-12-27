import { ArrowUpRight, Circle, Crop, Hash, Minus, MousePointer2, Pencil, Plus, Redo2, RectangleHorizontal, Square, Trash2, Type, Undo2 } from "lucide-react";
import { IconButton, Toolbar } from "../../ui.tsx";
import { INKS, type Shape, type Tool } from "./shot-model.ts";
import "./shot-toolbar.css";

export const TOOLS = {
  select: { label: "Select", key: "V", icon: MousePointer2 },
  arrow: { label: "Arrow", key: "A", icon: ArrowUpRight },
  rectangle: { label: "Rectangle", key: "R", icon: Square },
  ellipse: { label: "Ellipse", key: "E", icon: Circle },
  freehand: { label: "Freehand", key: "P", icon: Pencil },
  text: { label: "Text label", key: "T", icon: Type },
  marker: { label: "Numbered marker", key: "M", icon: Hash },
  redact: { label: "Black out", key: "B", icon: RectangleHorizontal },
  crop: { label: "Crop", key: "C", icon: Crop },
} satisfies Record<Tool, { label: string; key: string; icon: typeof Square }>;

export function ShotToolbar({ tool, ink, zoom, canUndo, canRedo, canDelete, pick, color, magnify, undo, redo, remove }: {
  tool: Tool; ink: Shape["ink"]; zoom: number; canUndo: boolean; canRedo: boolean; canDelete: boolean;
  pick(tool: Tool): void; color(ink: Shape["ink"]): void; magnify(zoom: number): void;
  undo(): void; redo(): void; remove(): void;
}) {
  return <div className="shot-toolbar">
    <Toolbar>
      <div role="group" aria-label="Drawing tools" className="shot-tools">
        {Object.entries(TOOLS).map(([kind, t]) => <IconButton key={kind} icon={t.icon} label={t.label} keys={t.key}
          className={kind === "redact" ? "shot-black-out" : undefined} aria-keyshortcuts={t.key} active={kind === tool} onClick={() => pick(kind as Tool)} />)}
      </div>
      <div role="group" aria-label="Edit drawing" className="shot-tools">
        <IconButton icon={Undo2} label="Undo" disabled={!canUndo} onClick={undo} />
        <IconButton icon={Redo2} label="Redo" disabled={!canRedo} onClick={redo} />
        <IconButton icon={Trash2} label="Delete selected annotation" keys="Delete" disabled={!canDelete} onClick={remove} />
      </div>
    </Toolbar>
    <Toolbar>
      <div role="group" aria-label="Annotation colours" className="shot-tools">
        {INKS.map(({ label, value }) => <button key={value} type="button" className="icon-btn shot-ink"
          aria-label={label} data-tip={label} aria-pressed={value === ink} onClick={() => color(value)}><span style={{ backgroundColor: value }} /></button>)}
      </div>
      <div role="group" aria-label="Zoom" className="shot-tools">
        <IconButton icon={Minus} label="Zoom out" disabled={zoom <= 50} onClick={() => magnify(zoom / 1.25)} />
        <button type="button" className="btn ghost shot-zoom" aria-label={`Zoom ${zoom} percent of fit. Reset zoom`} data-tip="Fit to window" onClick={() => magnify(100)}>{zoom === 100 ? "Fit" : `${zoom}%`}</button>
        <IconButton icon={Plus} label="Zoom in" disabled={zoom >= 400} onClick={() => magnify(zoom * 1.25)} />
      </div>
    </Toolbar>
  </div>;
}
