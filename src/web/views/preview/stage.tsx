/** The page at the size of a phone, a tablet or a desktop, or as large as there is room. */

import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import "./stage.css";

export type Size = "fit" | "phone" | "tablet" | "desktop";
export const SIZES: Record<Size, { label: string; note?: string; width?: number; height?: number }> = {
  fit: { label: "Fit", note: "As large as there is room" },
  phone: { label: "Phone", note: "390 × 844", width: 390, height: 844 },
  tablet: { label: "Tablet", note: "820 × 1180", width: 820, height: 1180 },
  desktop: { label: "Desktop", note: "1440 × 900", width: 1440, height: 900 },
};

/**
 * What a page of that size gets in this room. The width is what a layout turns
 * on, so it is kept, and the page is drawn smaller where it doesn't fit. Its
 * height only gives way: a phone drawn to fit a low tab couldn't be read.
 */
export function fitted(size: Size, room: { width: number; height: number }): { width: number; height: number; scale: number } | undefined {
  const { width, height } = SIZES[size];
  if (!width || !height || room.width <= 0 || room.height <= 0) return undefined;
  const scale = Math.min(1, room.width / width);
  return { width, height: Math.max(1, Math.round(Math.min(height, room.height / scale))), scale };
}

function useRoom(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const look = () => setRoom((now) => (now.width === el.clientWidth && now.height === el.clientHeight ? now : { width: el.clientWidth, height: el.clientHeight }));
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return room;
}

export function Stage({ size, children }: { size: Size; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const room = useRoom(ref);
  const fit = fitted(size, room);
  // The same elements for every size: a frame that is moved in the document loads its page again.
  return (
    <div className={`preview-stage ${size === "fit" ? "" : "sized"}`}>
      {size !== "fit" && <p className="preview-size">{fit ? `${fit.width} × ${fit.height}${fit.scale < 1 ? `, drawn at ${Math.round(fit.scale * 100)}%` : ""}` : SIZES[size].note}</p>}
      <div className="preview-room" ref={ref}>
        <div className="preview-page" style={fit ? { width: fit.width, height: fit.height, transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined, marginLeft: Math.max(0, (room.width - fit.width * fit.scale) / 2) } : undefined}>{children}</div>
      </div>
    </div>
  );
}
