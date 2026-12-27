import { describe, expect, test } from "bun:test";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dataFrom } from "../../src/web/quote.ts";
import { cropPixels, exportSize } from "../../src/web/views/preview/shot-export.ts";
import { pagePoint, shotMessage } from "../../src/web/views/preview/shot-message.ts";
import {
  actualPoints, addShape, commit, emptyHistory, hitTest, INKS, mark, markers, MAX_MARKERS, move, redo, removeShape,
  replaceShape, resize, undo, type Drawing, type Marker, type Shape,
} from "../../src/web/views/preview/shot-model.ts";
import type { Workspace } from "../../src/shared/types.ts";
import type { ToolProps } from "../../src/web/views/preview.tsx";
import { standIn } from "./fake-store.ts";
import { button, withView } from "./view-dom.ts";

let saveError: Error | undefined;
let notices: { text: string; undo?: () => void }[] = [];
standIn({
  toast: (text: string, opts?: { action?: { run(): void } }) => { notices.push({ text, undo: opts?.action?.run }); },
  useApp: () => ({ queued: {} }),
  rpc: async (method: string) => {
    if (method === "file.write" && saveError) throw saveError;
    return {};
  },
});
const { Screenshots } = await import("../../src/web/views/preview/shot.tsx");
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

const previewUrl = "http://localhost:5173/";
type TestWindow = Window & typeof globalThis;
const press = (root: ParentNode, label: string) => act(() => button(root, label).click());
const picture = (root: ParentNode) => root.querySelector<SVGSVGElement>(".shot-picture")!;
const key = (win: TestWindow, target: Element, name: string) =>
  act(() => target.dispatchEvent(new win.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));

/** `hold` keeps the pictures back until what it answers is called. */
async function withCaptures(check: (root: Document, win: TestWindow, capture: () => Promise<void>, hold: () => () => Promise<void>) => Promise<void>) {
  let number = 0;
  let held: Promise<void> | undefined;
  notices = [];
  const page = {
    connected: true,
    location: { url: previewUrl },
    capture: async () => {
      const width = 100 + ++number, height = 100;
      await held;
      return { width, height, viewport: { width, height }, png: new Blob(["PNG"]), box: { x: 0, y: 0, width, height }, ratio: 1, missing: [] };
    },
  } as unknown as ToolProps["page"];
  await withView(<Screenshots w={{ id: crypto.randomUUID() } as Workspace} port={5173} url={previewUrl} frame={{ current: null }} page={page} reload={() => {}} />, async (_, win) => {
    const root = win.document;
    const bitmap = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
    Object.defineProperty(globalThis, "createImageBitmap", { configurable: true, value: async () => ({ width: 100, height: 100, close() {} }) });
    // The browser PNG is covered by the preview browser test. These tests use the editor's real handoff.
    const canvas = win.HTMLCanvasElement.prototype;
    const { getContext, toBlob } = canvas;
    canvas.getContext = (() => ({ drawImage() {}, setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    canvas.toBlob = (done) => done(new Blob(["PNG"]));
    const capture = async () => {
      const dialog = root.querySelector("dialog");
      await press(dialog ?? root, "Take a screenshot");
      await act(() => root.querySelector<HTMLButtonElement>(".shot-actions button")!.click());
    };
    const hold = () => {
      let done = () => {};
      held = new Promise((resolve) => { done = resolve; });
      return () => act(async () => { held = undefined; done(); });
    };
    try { await check(root, win, capture, hold); }
    finally {
      Object.assign(canvas, { getContext, toBlob });
      if (bitmap) Object.defineProperty(globalThis, "createImageBitmap", bitmap);
      else Reflect.deleteProperty(globalThis, "createImageBitmap");
    }
  });
}

const trayWidths = (root: Document) => [...root.querySelectorAll(".shot-capture .list-note")]
  .map((row) => Number(row.textContent?.match(/(\d+) × 100/)?.[1]));
const draw = async (root: Document, win: TestWindow) => {
  await press(root, "Arrow");
  await key(win, picture(root), "Enter");
  await key(win, picture(root), "ArrowRight");
  await key(win, picture(root), "Enter");
};

const FULL = "The tray is full. Delete a capture before you take another.";
/** Captures that all have a drawing nobody sent, so none makes room. */
const drawings = async (count: number, root: Document, win: TestWindow, capture: () => Promise<void>) => {
  for (let n = 1; n <= count; n++) { await capture(); await draw(root, win); await press(root, "Close"); }
};

describe("the full capture tray", () => {
  test("a capture that is ready after its dialog was closed says what it removed, and that can be undone also after the next one", async () => {
    await withCaptures(async (root, _win, capture, hold) => {
      for (let n = 1; n <= 8; n++) { await capture(); await press(root, "Close"); }
      const ready = hold();
      await capture();
      await press(root, "Close");
      expect(notices).toEqual([]);
      await ready();
      expect(root.querySelector("dialog")).toBeNull();
      expect(notices.map((n) => n.text)).toEqual(["Capture 1 was removed to make room."]);
      await capture();
      // The editor says it itself.
      expect(notices).toHaveLength(1);
      await press(root, "View captures");
      expect(trayWidths(root)).toEqual([110, 109, 108, 107, 106, 105, 104, 103]);
      const shown = [...root.querySelectorAll<HTMLImageElement>(".shot-capture img")].map((img) => img.src);
      await act(async () => notices[0]!.undo!());
      expect(trayWidths(root)).toEqual([110, 109, 108, 107, 106, 105, 104, 103, 101]);
      // Its picture is there as well: the address it had is gone.
      const again = [...root.querySelectorAll<HTMLImageElement>(".shot-capture img")].map((img) => img.src);
      expect(again.slice(0, 8)).toEqual(shown);
      expect((await fetch(again[8]!)).ok).toBe(true);
      // The other one still has its own.
      await press(root, "Undo capture removal");
      expect(trayWidths(root)).toEqual([110, 109, 108, 107, 106, 105, 104, 103, 102, 101]);
      await act(async () => notices[0]!.undo!());
      expect(trayWidths(root)).toHaveLength(10);
    });
  });

  test("Undo keeps what was drawn since", async () => {
    await withCaptures(async (root, win, capture) => {
      for (let n = 1; n <= 9; n++) { await capture(); if (n < 9) await press(root, "Close"); }
      await press(root, "View captures");
      await press(root, "Open capture 1");
      expect(picture(root).getAttribute("viewBox")).toBe("0 0 102 100");
      await draw(root, win);
      await press(root, "Undo capture removal");
      await press(root, "View captures");
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
      await press(root, "Open capture 2");
      expect(picture(root).querySelector("polyline")).toBeTruthy();
    });
  });

  test("past its limit it takes no more: the keys and the button lead to it, and it says why", async () => {
    await withCaptures(async (root, win, capture) => {
      const keys = (code: string) => act(async () => { root.body.dispatchEvent(new win.KeyboardEvent("keydown", { code, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); });
      const camera = () => root.querySelector<HTMLButtonElement>(".shot-trigger button")!;
      await drawings(8, root, win, capture);
      expect(camera().getAttribute("aria-label")).toBe("Take a screenshot");
      await keys("KeyY");
      expect(picture(root).getAttribute("viewBox")).toBe("0 0 109 100");
      await press(root, "Close");
      expect(camera().getAttribute("aria-label")).toBe(FULL);
      for (const ask of [() => keys("KeyY"), () => keys("KeyU"), () => act(async () => camera().click())]) {
        expect(root.querySelector("dialog")).toBeNull();
        await ask();
        expect(root.querySelector("dialog [role=status]")?.textContent).toBe(FULL);
        expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
        await press(root, "Close");
      }
      await keys("KeyY");
      await press(root, "Delete capture 1");
      await press(root, "Close");
      expect(camera().getAttribute("aria-label")).toBe("Take a screenshot");
    });
  });

  test("replaces the oldest sent capture without a drawing and can undo while keeping the ninth available", async () => {
    await withCaptures(async (root, win, capture) => {
      for (let n = 1; n <= 8; n++) {
        await capture();
        if (n === 1) await draw(root, win);
        if (n === 3 || n === 4) await press(root, "Queue for the agent");
        else await press(root, "Close");
      }
      await capture();
      expect(picture(root).getAttribute("viewBox")).toBe("0 0 109 100");
      expect(root.querySelector(".shot-editor .notice")?.textContent).toContain("Capture 3 was removed to make room.");
      await press(root, "View captures");
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 102, 101]);
      await press(root, "Undo capture removal");
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
      expect(root.body.textContent).toContain(FULL);
    });
  });

  test("replaces the oldest eligible capture when none was sent without a drawing", async () => {
    await withCaptures(async (root, win, capture) => {
      for (let n = 1; n <= 8; n++) {
        await capture();
        if (n === 1 || n === 2) await draw(root, win);
        if (n === 2) await press(root, "Queue for the agent");
        else await press(root, "Close");
      }
      await capture();
      await press(root, "View captures");
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 101]);
    });
  });

  test("opens the ninth when all eight have unsent drawings and keeps it after an explicit deletion", async () => {
    await withCaptures(async (root, win, capture) => {
      await drawings(8, root, win, capture);
      await capture();
      expect(picture(root).getAttribute("viewBox")).toBe("0 0 109 100");
      expect(root.querySelector(".shot-editor .notice")?.textContent).toBe(FULL);
      await press(root, "View captures");
      expect(root.body.textContent).toContain(FULL);
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
      await press(root, "Delete capture 1");
      expect(trayWidths(root)).toEqual([109, 108, 107, 106, 105, 104, 103, 102]);
      expect(root.body.textContent).not.toContain(FULL);
    });
  });
});

describe("the screenshot editor", () => {
  test("starts with Arrow on a new capture", async () => {
    await withCaptures(async (root, _win, capture) => {
      await capture();
      expect(button(root, "Arrow").getAttribute("aria-pressed")).toBe("true");
    });
  });

  test("starts with Select when a capture has a drawing", async () => {
    await withCaptures(async (root, win, capture) => {
      await capture();
      await draw(root, win);
      await press(picture(root).closest("dialog")!, "View captures");
      await press(root, "Open capture 1");
      expect(button(root, "Select").getAttribute("aria-pressed")).toBe("true");
    });
  });

  test("focuses a new marker's note above the overall note and returns to the marker tool on Enter", async () => {
    await withCaptures(async (root, win, capture) => {
      await capture();
      await press(root, "Numbered marker");
      const board = picture(root);
      await key(win, board, "Enter");
      const note = root.querySelector('textarea[aria-label="Note for marker 1"]')!;
      const overall = root.querySelector('textarea[aria-label="Overall note"]')!;
      expect(root.activeElement).toBe(note);
      expect(note.compareDocumentPosition(overall) & win.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      await key(win, note, "Enter");
      expect(root.activeElement).toBe(board);
      expect(button(root, "Numbered marker").getAttribute("aria-pressed")).toBe("true");
    });
  });

  test("includes the server's reason when the PNG can't be saved", async () => {
    await withCaptures(async (root, _win, capture) => {
      await capture();
      saveError = new Error("disk full");
      try { await press(root, "Add to message"); }
      finally { saveError = undefined; }
      expect(root.querySelector('[role="alert"]')?.textContent).toBe("The PNG couldn't be saved (disk full). Try again, or download it.");
      expect(picture(root)).toBeTruthy();
    });
  });

  test("undoes deleting a capture and brings its drawing back", async () => {
    await withCaptures(async (root, win, capture) => {
      await capture();
      await draw(root, win);
      await press(picture(root).closest("dialog")!, "View captures");
      await press(root, "Delete capture 1");
      expect(trayWidths(root)).toEqual([]);
      expect(root.querySelector(".notice")?.textContent).toContain("Capture 1 was deleted.");
      await press(root, "Undo capture removal");
      expect(trayWidths(root)).toEqual([101]);
      await press(root, "Open capture 1");
      expect(picture(root).querySelector("polyline")).toBeTruthy();
    });
  });

  test("names the Black out tool in its tooltip and accessible name", async () => {
    await withCaptures(async (root, _win, capture) => {
      await capture();
      const tool = root.querySelector('button[aria-keyshortcuts="B"]')!;
      expect(tool.getAttribute("aria-label")).toBe("Black out");
      expect(tool.getAttribute("data-tip")).toStartWith("Black out");
    });
  });
});
