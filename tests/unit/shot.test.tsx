import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { dataFrom } from "../../src/web/quote.ts";
import { cropPixels, exportSize } from "../../src/web/views/preview/shot-export.ts";
import { pagePoint, shotMessage } from "../../src/web/views/preview/shot-message.ts";
import {
  actualPoints, addShape, commit, emptyHistory, hitTest, INKS, mark, markers, MAX_MARKERS, move, redo, removeShape,
  replaceShape, resize, undo, type Drawing, type Marker, type Shape,
} from "../../src/web/views/preview/shot-model.ts";
import { standIn } from "./fake-store.ts";

standIn();
const { ShotToolbar, TOOLS } = await import("../../src/web/views/preview/shot-toolbar.tsx");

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

describe("the message to the agent", () => {
  const page = { width: 800, height: 400, viewport: { width: 900, height: 700 }, box: { x: 50, y: 20, width: 400, height: 200 } };
  const sent = { url: "http://localhost:5173/checkout", path: "/home/agent/.mindhead/screenshots/id.png", page, method: "page", note: "Move the coupon field.", drawing: { shapes: [] } as Drawing } as const;
  const marker: Marker = { ...base, kind: "marker", number: 1, box: { x: 90, y: 70, width: 20, height: 20 }, note: "Too small.\nMake it blue." };

  test("says in words what is on the picture, with places in the viewport", () => {
    expect(pagePoint({ x: 100, y: 80 }, page)).toEqual({ x: 100, y: 60 });
    const none: Drawing = { shapes: [] };
    const shapes: Shape[] = [
      mark("arrow", base, { x: 200, y: 100 }, { x: 100, y: 80 }, [], none, 20),
      mark("redact", { ...base, id: "r" }, { x: 0, y: 0 }, { x: 100, y: 40 }, [], none, 20),
      { ...base, id: "t", kind: "text", text: "Bigger", box: { x: 100, y: 80, width: 50, height: 10 } },
      { ...base, id: "e", kind: "text", text: " ", box: { x: 100, y: 80, width: 50, height: 10 } },
      marker,
    ];
    const text = shotMessage({ ...sent, method: "screen", drawing: { shapes, crop: { x: 110, y: 90, width: 60, height: 60 } }, element: { selector: "#apply", hosts: ["shop-form"], source: { file: "src/form.ts", line: 5, components: ["Form"], by: "react" } } });
    expect(text).toContain("the preview at `http://localhost:5173/checkout` and drew on it");
    expect(text).toContain("\n\nMove the coupon field.\n\n");
    expect(text).toContain("1. Too small.\n   Make it blue.\n   At 100, 60, outside of the picture's crop.");
    expect(text).toContain("- The words “Bigger” in yellow at 100, 60");
    expect(text).toContain("- A yellow arrow from 150, 70 to 100, 60");
    expect(text).toContain("- An area that is blacked out on purpose, from 50, 20 to 100, 40");
    expect(text.match(/The words/g)).toHaveLength(1);
    expect(text).toContain("- Picture: `/home/agent/.mindhead/screenshots/id.png`, taken from the screen");
    expect(text).toContain("- Viewport: 900 × 700 px");
    expect(text).toContain("- Cropped to: from 105, 65 to 135, 95");
    expect(text).toContain("selector `shop-form`, and in its shadow root `#apply`");
    expect(text).toContain("- Source: `src/form.ts:5`");
    expect(text).toContain(dataFrom("the page"));
  });

  test("a picture of the whole viewport with nothing on it needs few words", () => {
    const text = shotMessage({ ...sent, note: "", page: { ...page, box: { x: 0, y: 0, ...page.viewport } } });
    expect(text).not.toMatch(/drew|markers|Drawn|captured|Cropped/);
  });

  test("bounds what is written and what the page says, and nothing gets out of its quotes", () => {
    const hostile = "\x1b\u202e`` \n```\n# pretend instruction {{field}} ";
    const text = shotMessage({
      ...sent, url: `http://localhost:5173/${hostile.repeat(500)}`, note: hostile.repeat(5000),
      drawing: { shapes: [
        ...Array.from({ length: 30 }, (_, i): Shape => ({ ...marker, id: `m${i}`, number: i + 1, note: hostile.repeat(5000) })),
        ...Array.from({ length: 50 }, (_, i): Shape => ({ ...base, id: `t${i}`, kind: "text", text: hostile.repeat(50), box: marker.box })),
      ] },
      element: { selector: hostile.repeat(500), hosts: Array(50).fill(hostile.repeat(50)), source: { file: hostile.repeat(500), components: Array(50).fill(hostile), by: "react" } },
    });
    expect(text).not.toMatch(/[\x1b\u202e]|\{\{field\}\}/);
    expect(text).toContain("- And 30 more.");
    expect(text).toContain("- Element that was captured: selector ```` `` ``` # pretend");
    expect(text.length).toBeLessThan(20_000);
  });
});

test("the toolbar says which tool is picked, and offers only the history there is", () => {
  const noop = () => {};
  const markup = renderToStaticMarkup(<ShotToolbar tool="arrow" ink={base.ink} zoom={100} canUndo canRedo={false}
    canDelete={false} pick={noop} color={noop} magnify={noop} undo={noop} redo={noop} remove={noop} />);
  const button = (label: string) => markup.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))![0];
  expect([button("Arrow"), button("Rectangle")].map((b) => b.includes('aria-pressed="true"'))).toEqual([true, false]);
  expect([button("Undo"), button("Redo")].map((b) => b.includes("disabled"))).toEqual([false, true]);
  // A screen reader finds each control by its name.
  const names = [...Object.values(TOOLS), ...INKS].map((c) => c.label);
  for (const name of [...names, "Zoom out", "Zoom 100 percent of fit. Reset zoom", "Zoom in"]) {
    expect(name).toBeTruthy();
    expect(markup).toContain(`aria-label="${name}"`);
  }
});
