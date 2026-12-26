import type { PickedElement } from "../../../shared/preview.ts";

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export type ShapeKind = "arrow" | "rectangle" | "ellipse" | "freehand" | "text" | "marker" | "redact";
export type Tool = "select" | ShapeKind | "crop";
export const INKS = [
  { label: "Yellow", value: "#ffdf54" },
  { label: "Coral", value: "#ff6868" },
  { label: "Sky", value: "#6bd8ff" },
  { label: "Mint", value: "#6df0a7" },
  { label: "White", value: "#fff" },
] as const;
export const OUTLINE = "#14171a";
export const MASK = "#111";
export const FONT = "system-ui, sans-serif";
export const MAX_MARKERS = 10;
export const MAX_SHAPES = 80;
export const MAX_POINTS = 512;
export const MAX_NOTE = 1000;
export const MAX_LABEL = 80;
const MAX_HISTORY = 50;

type Base = { id: string; box: Box; ink: (typeof INKS)[number]["value"] };
export type Shape = Base & (
  | { kind: "arrow" | "freehand"; points: Point[] }
  | { kind: "rectangle" | "ellipse" | "redact" }
  | { kind: "text"; text: string }
  | { kind: "marker"; number: number; note: string }
);
export type Marker = Extract<Shape, { kind: "marker" }>;
export type ElementAt = Pick<PickedElement, "selector" | "hosts" | "source">;

export interface Drawing { shapes: Shape[]; crop?: Box }
export interface History { past: Drawing[]; now: Drawing; future: Drawing[] }
export const emptyHistory = (): History => ({ past: [], now: { shapes: [] }, future: [] });

export function commit(h: History, now: Drawing): History {
  return now === h.now ? h : { past: [...h.past, h.now].slice(-MAX_HISTORY), now, future: [] };
}

export function undo(h: History): History {
  const now = h.past.at(-1);
  return now ? { past: h.past.slice(0, -1), now, future: [h.now, ...h.future] } : h;
}

export function redo(h: History): History {
  const [now, ...future] = h.future;
  return now ? { past: [...h.past, h.now], now, future } : h;
}

export const markers = (d: Drawing): Marker[] => d.shapes.filter((s): s is Marker => s.kind === "marker").sort((a, b) => a.number - b.number);
export function addShape(d: Drawing, shape: Shape): Drawing {
  if (d.shapes.length >= MAX_SHAPES || (shape.kind === "marker" && markers(d).length >= MAX_MARKERS)) return d;
  return { ...d, shapes: [...d.shapes, shape] };
}

export const replaceShape = (d: Drawing, shape: Shape): Drawing => ({ ...d, shapes: d.shapes.map((s) => s.id === shape.id ? shape : s) });
export const removeShape = (d: Drawing, id: string): Drawing => ({ ...d, shapes: d.shapes.filter((s) => s.id !== id) });
export const clamp = (n: number, min: number, max: number) => Math.min(Math.max(min, n), max);
export const between = (a: Point, b: Point): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
export const right = (b: Box) => b.x + b.width;
export const bottom = (b: Box) => b.y + b.height;
export const center = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export const contains = (b: Box, p: Point, t = 0) => p.x >= b.x - t && p.x <= right(b) + t && p.y >= b.y - t && p.y <= bottom(b) + t;
export const inside = (p: Point, w: number, h: number): Point => ({ x: clamp(p.x, 0, w), y: clamp(p.y, 0, h) });

/** Stroke points are relative to the box, so moving and resizing all tools work alike. */
export const actualPoints = (s: Extract<Shape, { points: Point[] }>): Point[] => s.points.map((p) => ({ x: s.box.x + p.x * s.box.width, y: s.box.y + p.y * s.box.height }));
export function mark(kind: ShapeKind, base: Omit<Base, "box">, start: Point, end: Point, trail: Point[], d: Drawing, size: number): Shape {
  switch (kind) {
    case "text": return { ...base, kind, text: "", box: { ...start, width: size * 6, height: size } };
    case "marker": {
      const numbers = new Set(markers(d).map((s) => s.number));
      let number = 1;
      while (numbers.has(number)) number++;
      return { ...base, kind, number, note: "", box: { x: start.x - size / 2, y: start.y - size / 2, width: size, height: size } };
    }
    case "arrow": case "freehand": {
      const points = kind === "arrow" ? [start, end] : [...trail, end];
      const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
      const box = between({ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) });
      box.width = Math.max(1, box.width);
      box.height = Math.max(1, box.height);
      return { ...base, kind, box, points: points.map((p) => ({ x: (p.x - box.x) / box.width, y: (p.y - box.y) / box.height })) };
    }
    default: return { ...base, kind, box: between(start, end) };
  }
}

export function move<T extends Shape>(s: T, dx: number, dy: number, w: number, h: number): T {
  const { box } = s;
  return { ...s, box: { ...box, x: clamp(box.x + dx, Math.min(0, w - box.width), Math.max(0, w - box.width)), y: clamp(box.y + dy, Math.min(0, h - box.height), Math.max(0, h - box.height)) } };
}

export function resize<T extends Shape>(s: T, dx: number, dy: number, w: number, h: number): T {
  const { box } = s;
  const width = clamp(box.width + dx, 1, w - box.x);
  const height = clamp(box.height + dy, 1, h - box.y);
  return { ...s, box: { ...box, width, height } };
}

function distance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const along = dx || dy ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1) : 0;
  return Math.hypot(p.x - a.x - along * dx, p.y - a.y - along * dy);
}

export function arrowHead(a: Point, b: Point, size: number): Point[] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const wing = (turn: number) => ({ x: b.x - Math.cos(angle + turn) * size, y: b.y - Math.sin(angle + turn) * size });
  return [wing(.55), b, wing(-.55)];
}

function nearLine(p: Point, points: Point[], t: number): boolean {
  return points.some((b, i) => i > 0 && distance(p, points[i - 1]!, b) <= t);
}

export function hitTest(shapes: Shape[], p: Point, tolerance: number, stroke: number): Shape | undefined {
  return shapes.findLast((s) => {
    const { box } = s;
    if (s.kind === "arrow" || s.kind === "freehand") {
      const points = actualPoints(s);
      return nearLine(p, points, tolerance) || (s.kind === "arrow" && nearLine(p, arrowHead(points[0]!, points[1]!, stroke * 4), tolerance));
    }
    if (!contains(box, p, tolerance)) return false;
    if (s.kind === "ellipse" || s.kind === "marker") {
      const c = center(box);
      return Math.hypot((p.x - c.x) / (box.width / 2 + tolerance), (p.y - c.y) / (box.height / 2 + tolerance)) <= 1;
    }
    return true;
  });
}

export const strokeFor = (width: number, height: number) => clamp(Math.min(width, height) / 210, 2, 20);
