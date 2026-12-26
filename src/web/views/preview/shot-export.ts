import { actualPoints, arrowHead, bottom, center, FONT, MASK, OUTLINE, right, strokeFor, type Box, type Drawing, type Point, type Shape } from "./shot-model.ts";

// Four million RGBA pixels leave room for PNG overhead and base64 in file.write.
export function exportSize(width: number, height: number) {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const scale = Math.min(1, 2400 / Math.max(w, h), Math.sqrt(4_000_000 / (w * h)));
  return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
}

export const pngOf = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => {
  canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser couldn't make the PNG.")), "image/png");
});

function trace(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
}

function draw(ctx: CanvasRenderingContext2D, shape: Shape, stroke: number) {
  const { box: b, ink } = shape;
  const c = center(b);
  ctx.beginPath();
  switch (shape.kind) {
    case "arrow": case "freehand": {
      const points = actualPoints(shape);
      trace(ctx, points);
      if (shape.kind === "arrow") trace(ctx, arrowHead(points[0]!, points[1]!, stroke * 4));
      break;
    }
    case "rectangle": ctx.rect(b.x, b.y, b.width, b.height); break;
    case "ellipse": case "marker": ctx.ellipse(c.x, c.y, b.width / 2, b.height / 2, 0, 0, 2 * Math.PI); break;
    case "redact": return;
    case "text": {
      if (!shape.text) return;
      ctx.save();
      ctx.font = `bold ${b.height * .78}px ${FONT}`;
      ctx.textBaseline = "middle";
      ctx.translate(b.x, c.y);
      const width = ctx.measureText(shape.text).width || 1;
      ctx.scale(b.width / width, 1);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = stroke * 1.5;
      ctx.strokeText(shape.text, 0, 0);
      ctx.fillStyle = ink;
      ctx.fillText(shape.text, 0, 0);
      ctx.restore();
      return;
    }
  }
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.lineWidth = stroke * 2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  if (shape.kind === "marker") {
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.font = `bold ${b.height * .6}px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = OUTLINE;
    ctx.fillText(String(shape.number), c.x, c.y);
    ctx.textAlign = "start";
    return;
  }
  ctx.lineWidth = stroke;
  ctx.strokeStyle = ink;
  ctx.stroke();
}

export function cropPixels(crop: Box | undefined, width: number, height: number): Box {
  if (!crop) return { x: 0, y: 0, width, height };
  const x = Math.min(width - 1, Math.ceil(crop.x)), y = Math.min(height - 1, Math.ceil(crop.y));
  return { x, y, width: Math.max(1, Math.floor(right(crop)) - x), height: Math.max(1, Math.floor(bottom(crop)) - y) };
}

export async function exportPng(png: Blob, drawing: Drawing): Promise<Blob> {
  const img = await createImageBitmap(png);
  try {
    const crop = cropPixels(drawing.crop, img.width, img.height);
    const size = exportSize(crop.width, crop.height);
    const sx = size.width / crop.width, sy = size.height / crop.height;
    const canvas = Object.assign(document.createElement("canvas"), size);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("The browser couldn't draw the PNG.");
    ctx.drawImage(img, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height);
    // Overwrite every pixel the mask touches, including edges when scaled down.
    ctx.fillStyle = MASK;
    for (const s of drawing.shapes) {
      if (s.kind !== "redact") continue;
      const x = Math.floor((s.box.x - crop.x) * sx), y = Math.floor((s.box.y - crop.y) * sy);
      ctx.fillRect(x, y, Math.ceil((right(s.box) - crop.x) * sx) - x, Math.ceil((bottom(s.box) - crop.y) * sy) - y);
    }
    ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
    const stroke = strokeFor(img.width, img.height);
    for (const shape of drawing.shapes) draw(ctx, shape, stroke);
    return await pngOf(canvas);
  } finally { img.close(); }
}
