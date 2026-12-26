import { useId } from "react";
import { actualPoints, arrowHead, bottom, center, FONT, MASK, OUTLINE, right, type Box, type Point, type Shape } from "./shot-model.ts";

const coordinates = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(" ");

function Drawn({ shape: s, stroke }: { shape: Shape; stroke: number }) {
  const c = center(s.box), { x, y, width, height } = s.box;
  if (s.kind === "redact") return <rect {...s.box} fill={MASK} />;
  if (s.kind === "marker") return <g>
    <ellipse cx={c.x} cy={c.y} rx={width / 2} ry={height / 2} fill={s.ink} stroke={OUTLINE} strokeWidth={stroke * 2} />
    <text x={c.x} y={c.y} fill={OUTLINE} fontFamily={FONT} fontSize={height * .6} fontWeight="bold" dominantBaseline="central" textAnchor="middle">{s.number}</text>
  </g>;
  if (s.kind === "text") return s.text && <text x={x} y={c.y} fill={s.ink} fontFamily={FONT} fontSize={height * .78}
    fontWeight="bold" dominantBaseline="central" lengthAdjust="spacingAndGlyphs" textLength={width}
    stroke={OUTLINE} strokeWidth={stroke * 1.5} paintOrder="stroke">{s.text}</text>;
  let geometry;
  if (s.kind === "arrow" || s.kind === "freehand") {
    const pts = actualPoints(s);
    geometry = <><polyline points={coordinates(pts)} />{s.kind === "arrow" && <polyline points={coordinates(arrowHead(pts[0]!, pts[1]!, stroke * 4))} />}</>;
  } else if (s.kind === "ellipse") geometry = <ellipse cx={c.x} cy={c.y} rx={width / 2} ry={height / 2} />;
  else geometry = <rect {...s.box} />;
  return <g fill="none" strokeLinejoin="round" strokeLinecap="round">
    <g stroke={OUTLINE} strokeWidth={stroke * 2}>{geometry}</g>
    <g stroke={s.ink} strokeWidth={stroke}>{geometry}</g>
  </g>;
}

export function ShotDrawing({ shapes, selected, crop, cursor, width, height, stroke, unit }: {
  shapes: Shape[]; selected?: Shape; crop?: Box; cursor?: Point;
  width: number; height: number; stroke: number; unit: number;
}) {
  const mask = useId();
  const line = (p: Point) => `M ${p.x - unit * 7} ${p.y} h ${unit * 14} M ${p.x} ${p.y - unit * 7} v ${unit * 14}`;
  return <g aria-hidden="true" pointerEvents="none">
    {shapes.filter((s) => s.kind === "redact").map((s) => <Drawn key={s.id} shape={s} stroke={stroke} />)}
    {shapes.filter((s) => s.kind !== "redact").map((s) => <Drawn key={s.id} shape={s} stroke={stroke} />)}
    {crop && <>
      <mask id={mask}><rect width={width} height={height} fill="white" /><rect {...crop} fill="black" /></mask>
      <rect width={width} height={height} fill={OUTLINE} opacity=".54" mask={`url(#${mask})`} />
      <rect {...crop} className="shot-guides" fill="none" strokeWidth={unit * 2} strokeDasharray={`${unit * 5} ${unit * 3}`} />
    </>}
    {selected && <g className="shot-guides" strokeWidth={unit * 1.5}>
      <rect {...selected.box} fill="none" strokeDasharray={`${unit * 4} ${unit * 3}`} />
      <rect x={right(selected.box) - unit * 4} y={bottom(selected.box) - unit * 4} width={unit * 8} height={unit * 8} fill="white" />
    </g>}
    {cursor && <><path d={line(cursor)} stroke={OUTLINE} strokeWidth={unit * 4} /><path d={line(cursor)} stroke="white" strokeWidth={unit * 2} /></>}
  </g>;
}
