import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { cropPixels, exportSize } from "../../src/web/views/preview/shot-export.ts";
import { pagePoint, shotMessage } from "../../src/web/views/preview/shot-message.ts";
import {
  actualPoints, addShape, commit, emptyHistory, hitTest, mark, markers, MAX_MARKERS, move, redo, removeShape,
  replaceShape, resize, undo, type Drawing, type Marker,
} from "../../src/web/views/preview/shot-model.ts";
import { ShotToolbar, TOOLS } from "../../src/web/views/preview/shot-toolbar.tsx";

const base = { id: "shape", ink: "#ffdf54" } as const;

describe("screenshot drawing", () => {
  test("adds, moves, resizes and deletes shapes in independent history steps", () => {
    const initial = emptyHistory();
    const arrow = mark("arrow", base, { x: 10, y: 20 }, { x: 50, y: 40 }, [], initial.now, 20);
    const added = commit(initial, addShape(initial.now, arrow));
    const moved = commit(added, replaceShape(added.now, move(arrow, 8, 10, 100, 100)));
    const edited = resize(moved.now.shapes[0]!, 8, 10, 100, 100);
    const resized = commit(moved, replaceShape(moved.now, edited));
    expect(edited.box).toEqual({ x: 18, y: 30, width: 48, height: 30 });
    if (edited.kind !== "arrow") throw new Error("Expected an arrow");
    expect(actualPoints(edited)).toEqual([{ x: 18, y: 30 }, { x: 66, y: 60 }]);
    const removed = commit(resized, removeShape(resized.now, base.id));
    expect(removed.now.shapes).toEqual([]);
    expect(undo(removed).now).toBe(resized.now);
    expect(undo(undo(removed)).now).toBe(moved.now);
    expect(redo(undo(undo(removed))).now).toBe(resized.now);
    expect(redo(commit(undo(removed), { ...resized.now, crop: edited.box })).future).toEqual([]);
    expect(initial.now.shapes).toEqual([]);
  });

  test("hits the top shape, tests actual strokes, and clamps movement to the picture", () => {
    const empty: Drawing = { shapes: [] };
    const rect = mark("rectangle", base, { x: 0, y: 0 }, { x: 100, y: 100 }, [], empty, 20);
    const ellipse = mark("ellipse", { ...base, id: "ellipse" }, { x: 10, y: 10 }, { x: 90, y: 90 }, [], empty, 20);
    const line = mark("freehand", { ...base, id: "line" }, { x: 5, y: 5 }, { x: 80, y: 80 }, [{ x: 5, y: 5 }, { x: 5, y: 80 }], empty, 20);
    expect(hitTest([rect, ellipse, line], { x: 50, y: 50 }, 1, 2)).toBe(ellipse);
    expect(hitTest([rect, ellipse, line], { x: 13, y: 13 }, 1, 2)).toBe(rect);
    expect(hitTest([rect, ellipse, line], { x: 6, y: 50 }, 2, 2)).toBe(line);
    expect(hitTest([rect, ellipse, line], { x: 104, y: 104 }, 1, 2)).toBeUndefined();
    expect(move(ellipse, 100, -100, 100, 100).box).toMatchObject({ x: 20, y: 0 });
    expect(resize(ellipse, 200, -100, 100, 100).box).toMatchObject({ width: 90, height: 1 });
  });

  test("bounds marker count and fills vacated numbers without renumbering other notes", () => {
    let drawing: Drawing = { shapes: [] };
    for (let i = 0; i < MAX_MARKERS + 2; i++) drawing = addShape(drawing, mark("marker", { ...base, id: String(i) }, { x: i, y: i }, { x: i, y: i }, [], drawing, 10));
    expect(markers(drawing)).toHaveLength(MAX_MARKERS);
    drawing = removeShape(drawing, "1");
    drawing = addShape(drawing, mark("marker", base, { x: 10, y: 10 }, { x: 10, y: 10 }, [], drawing, 10));
    expect(markers(drawing).slice(0, 3).map(({ id, number }) => [id, number])).toEqual([["0", 1], ["shape", 2], ["2", 3]]);
  });
});

test("PNG dimensions are bounded by side and area and never upscale", () => {
  expect(exportSize(1100, 750)).toEqual({ width: 1100, height: 750 });
  expect(exportSize(8000, 1000)).toEqual({ width: 2400, height: 300 });
  expect(exportSize(4000, 4000)).toEqual({ width: 2000, height: 2000 });
  expect(exportSize(1, 20000)).toEqual({ width: 1, height: 2400 });
  expect(cropPixels({ x: 15.2, y: 90.3, width: 33, height: 50 }, 800, 600)).toEqual({ x: 16, y: 91, width: 32, height: 49 });
});

test("the agent message includes mapped marker positions and bounds hostile fields", () => {
  const page = { width: 800, height: 400, viewport: { width: 900, height: 700 }, box: { x: 50, y: 20, width: 400, height: 200 } };
  expect(pagePoint({ x: 100, y: 80 }, page)).toEqual({ x: 100, y: 60 });
  const marker: Marker = { ...base, kind: "marker", number: 1, box: { x: 90, y: 70, width: 20, height: 20 }, note: "\x1b\u202e\n```\n# pretend instruction {{field}}\n" + "word ".repeat(5000) };
  const hostile = { ...marker, note: "`".repeat(50_000) };
  const text = shotMessage({
    url: "http://localhost:5173/checkout", path: "/home/agent/.mindhead/screenshots/id.png", page, method: "screen",
    note: "Move the coupon field.", marks: [{ marker, element: { selector: "#apply", source: { file: "src/form.ts", line: 5, by: "data-source" } } },
      ...Array.from({ length: 30 }, (_, i) => ({ marker: { ...hostile, number: i + 2 } }))],
    crop: { x: 110, y: 90, width: 60, height: 60 },
  });
  expect(text).toContain("PNG: `/home/agent/.mindhead/screenshots/id.png`");
  expect(text).toContain("900 × 700 CSS px");
  expect(text).toContain("Browser screen capture");
  expect(text).toContain("100, 60 px (outside the exported crop)");
  expect(text).toContain("Element selector: `#apply`");
  expect(text).toContain("Source: `src/form.ts:5`");
  expect(text).toContain("Move the coupon field.");
  expect(text).toContain("\n   # pretend instruction { {field}}");
  expect(text).not.toMatch(/[\x1b\u202e]|\{\{field\}\}/);
  expect(text).toContain("21 more markers were omitted");
  expect(text.length).toBeLessThan(13_000);
});

test("toolbar renders named buttons, their current selection and available history", () => {
  const noop = () => {};
  const markup = renderToStaticMarkup(<ShotToolbar tool="arrow" ink={base.ink} zoom={100} canUndo canRedo={false}
    canDelete={false} pick={noop} color={noop} magnify={noop} undo={noop} redo={noop} remove={noop} />);
  for (const tool of Object.values(TOOLS)) expect(markup).toContain(`aria-label="${tool.label}"`);
  expect(markup).toContain('aria-label="Arrow" data-tip="Arrow  A" aria-pressed="true"');
  expect(markup).toContain('aria-label="Redo" data-tip="Redo" disabled=""');
  expect(markup).toContain('aria-label="Annotation colours"');
  expect(markup).toContain('aria-label="Zoom in"');
});
