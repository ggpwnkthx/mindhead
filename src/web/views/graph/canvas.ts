import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

export interface Point { x: number; y: number }
export interface Bounds extends Point { width: number; height: number }
interface Camera extends Point { scale: number }

// Keep placements through tab changes until the window is reloaded.
const placements = new Map<string, Camera>();
export function resetCamera(projectId: string) { placements.delete(projectId); }

const padding = 16;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const center = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function fit(bounds: Bounds, width: number, height: number, readable = false): Camera {
  const floor = readable ? (width < 500 ? 1 : 0.75) : 0.001;
  const scale = Math.max(floor, Math.min(1, (width - 2 * padding) / bounds.width, (height - 2 * padding) / bounds.height));
  return {
    scale,
    x: Math.max(padding, (width - bounds.width * scale) / 2) - bounds.x * scale,
    y: Math.max(padding, (height - bounds.height * scale) / 2) - bounds.y * scale,
  };
}

function zoomAt(camera: Camera, factor: number, from: Point, to = from): Camera {
  const scale = Math.max(0.001, Math.min(2, camera.scale * factor));
  const ratio = scale / camera.scale;
  return { scale, x: to.x + (camera.x - from.x) * ratio, y: to.y + (camera.y - from.y) * ratio };
}

export function useCanvas(projectId: string, visible: Bounds) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [placed, setPlaced] = useState(() => placements.get(projectId));
  const camera = placed ?? fit(visible, size.width, size.height, true);
  const points = useRef(new Map<number, { start: Point; last: Point }>());
  const dragging = useRef(false);
  const [grabbing, setGrabbing] = useState(false);

  useLayoutEffect(() => {
    if (placed) placements.set(projectId, placed);
  }, [projectId, placed]);

  useLayoutEffect(() => {
    const el = ref.current!;
    const resize = () => {
      if (el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);

  const change = (update: (current: Camera) => Camera) => setPlaced((now) => update(now ?? camera));
  const viewCenter = { x: size.width / 2, y: size.height / 2 };
  const zoom = (factor: number) => change((now) => zoomAt(now, factor, viewCenter));
  const fitView = () => setPlaced(fit(visible, size.width, size.height));

  useLayoutEffect(() => {
    const el = ref.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const at = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      change((now) => zoomAt(now, Math.exp(-delta * 0.002), at));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [camera.x, camera.y, camera.scale]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || points.current.size === 2) return;
    if (!points.current.size) dragging.current = false;
    const at = { x: e.clientX, y: e.clientY };
    points.current.set(e.pointerId, { start: at, last: at });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const pointer = points.current.get(e.pointerId);
    if (!pointer) return;
    const at = { x: e.clientX, y: e.clientY };
    const other = [...points.current].find(([id]) => id !== e.pointerId)?.[1].last;
    if (!dragging.current && !other && distance(pointer.start, at) < 5) return;
    dragging.current = true;
    setGrabbing(true);
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    const last = pointer.last;
    pointer.last = at;
    if (!other) {
      change((now) => ({ ...now, x: now.x + at.x - last.x, y: now.y + at.y - last.y }));
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const local = ({ x, y }: Point) => ({ x: x - rect.left, y: y - rect.top });
    const factor = Math.max(1, distance(at, other)) / Math.max(1, distance(last, other));
    change((now) => zoomAt(now, factor, local(center(last, other)), local(center(at, other))));
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    points.current.delete(e.pointerId);
    if (!points.current.size) setGrabbing(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const deltas = new Map([
      ["ArrowLeft", { x: 64, y: 0 }], ["ArrowRight", { x: -64, y: 0 }],
      ["ArrowUp", { x: 0, y: 64 }], ["ArrowDown", { x: 0, y: -64 }],
    ]);
    const move = deltas.get(e.key);
    if (move) change((now) => ({ ...now, x: now.x + move.x, y: now.y + move.y }));
    else if (e.key === "+" || e.key === "=") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    else if (e.key === "0") fitView();
    else return;
    e.preventDefault();
  }

  function reveal(node: Bounds) {
    change((now) => {
      const scale = Math.max(0.9, now.scale);
      const { x, y } = now;
      if (scale === now.scale && x + node.x * scale >= padding && y + node.y * scale >= padding
        && x + (node.x + node.width) * scale <= size.width - padding
        && y + (node.y + node.height) * scale <= size.height - 4 * padding) return now;
      return { scale, x: viewCenter.x - (node.x + node.width / 2) * scale, y: viewCenter.y - (node.y + node.height / 2) * scale };
    });
  }

  return {
    ref, camera, zoom, fitView, grabbing, reveal,
    events: {
      onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end,
      onLostPointerCapture: (e: PointerEvent<HTMLDivElement>) => { if (e.target === e.currentTarget) end(e); },
      onPointerLeave: (e: PointerEvent<HTMLDivElement>) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) end(e);
      },
      onClickCapture: (e: MouseEvent<HTMLDivElement>) => {
        if (e.detail && dragging.current) e.stopPropagation();
      },
      onKeyDown,
    },
  };
}
