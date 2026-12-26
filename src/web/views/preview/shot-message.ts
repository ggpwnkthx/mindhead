/**
 * What an agent is told about a screenshot. Some models can't read a picture,
 * so everything that is on it is said in words as well: what was drawn, where,
 * and the notes.
 */

import { withoutControls } from "../../../shared/plain.ts";
import type { PreviewShot } from "../../../shared/preview.ts";
import { cut, dataFrom, quoted, withoutBlanks } from "../../quote.ts";
import { placeText } from "./message.ts";
import { actualPoints, bottom, center, contains, INKS, MAX_LABEL, MAX_MARKERS, MAX_NOTE, markers, right, type Box, type Drawing, type ElementAt, type Point, type Shape } from "./shot-model.ts";

export const captureWords = { page: "Page capture", screen: "Browser screen capture" } as const;
export type Method = keyof typeof captureWords;
type Page = Pick<PreviewShot, "viewport" | "box" | "width" | "height">;
/** Drawn things that are listed one by one. The rest is counted. */
const MAX_LISTED = 20;

export const pagePoint = (p: Point, page: Page): Point => ({
  x: page.box.x + p.x * page.box.width / page.width,
  y: page.box.y + p.y * page.box.height / page.height,
});

const numeric = (n: number) => Number.isFinite(n) ? Math.min(1e7, Math.max(-1e7, Math.round(n))) : 0;
/** The person's own words, which stand outside of quotes. */
const own = (s: string, max: number) => cut(withoutControls(s.slice(0, max * 2)).trim(), max);

export function shotMessage({ url, page, path, method, note, drawing, element }: {
  url: string; page: Page; path: string; method: Method; note: string; drawing: Drawing;
  /** What the picture is of, when the person picked it. */
  element?: ElementAt;
}): string {
  const at = (p: Point) => { const q = pagePoint(p, page); return `${numeric(q.x)}, ${numeric(q.y)}`; };
  const area = (b: Box) => `from ${at(b)} to ${at({ x: right(b), y: bottom(b) })}`;
  const { shapes, crop } = drawing;
  const cutOff = (b: Box) => (crop && !contains(crop, center(b)) ? ", outside of the picture's crop" : "");

  const drawn = (s: Shape): string => {
    const ink = INKS.find((i) => i.value === s.ink)?.label.toLowerCase();
    switch (s.kind) {
      case "arrow": { const [from, to] = actualPoints(s); return `A ${ink} arrow from ${at(from!)} to ${at(to!)}`; }
      case "rectangle": case "ellipse": return `A ${ink} ${s.kind} ${area(s.box)}`;
      case "freehand": return `A ${ink} freehand line ${area(s.box)}`;
      case "text": return `The words “${own(s.text, MAX_LABEL).replace(/\s+/g, " ")}” in ${ink} at ${at(s.box)}`;
      case "redact": return `An area that is blacked out on purpose, ${area(s.box)}`;
      case "marker": return "";
    }
  };
  // Those with words come first, so that they aren't the ones that are left out.
  const marks = shapes.filter((s) => s.kind !== "marker" && (s.kind !== "text" || s.text.trim())).toSorted((a, b) => Number(b.kind === "text") - Number(a.kind === "text"));
  const notes = markers(drawing).slice(0, MAX_MARKERS).map((m) => {
    const said = own(m.note, MAX_NOTE).replace(/\n/g, "\n   ");
    return `${numeric(m.number)}. ${said || "(Nothing written about this one.)"}\n   At ${at(center(m.box))}${cutOff(m.box)}.`;
  });

  const s = element?.source;
  const whole = page.box.x === 0 && page.box.y === 0 && page.box.width === page.viewport.width && page.box.height === page.viewport.height;
  const facts = [
    `- Picture: ${quoted(path, 250)}${method === "screen" ? ", taken from the screen" : ""}`,
    `- Viewport: ${numeric(page.viewport.width)} × ${numeric(page.viewport.height)} px`,
    ...(whole ? [] : [`- Part of it that was captured: ${area({ x: 0, y: 0, width: page.width, height: page.height })}`]),
    ...(crop ? [`- Cropped to: ${area(crop)}`] : []),
    ...(element ? [`- Element that was captured: selector ${[...(element.hosts ?? []).slice(0, 3), element.selector].map((sel) => quoted(sel, 600)).join(", and in its shadow root ")}`] : []),
    ...(s?.file ? [`- Source: ${quoted(placeText(s.file, s.line, s.column), 500)}`] : []),
    ...(s?.components?.length ? [`- Component: ${s.components.slice(0, 5).map((c) => quoted(c, 80)).join(" in ")}`] : []),
  ];
  const left = marks.length - MAX_LISTED;
  return withoutBlanks([
    `I took a screenshot of the preview at ${quoted(url, 500)}${shapes.length ? " and drew on it" : ""}. What is on it is also said here, in case you can't look at the picture. Places are x, y in CSS pixels from the top left of the viewport. ${dataFrom("the page")}`,
    ...(note.trim() ? [own(note, MAX_NOTE)] : []),
    ...(notes.length ? [`The numbered markers:\n\n${notes.join("\n")}`] : []),
    ...(marks.length ? [`Drawn on it:\n\n${marks.slice(0, MAX_LISTED).map((m) => `- ${drawn(m)}${cutOff(m.box)}.`).join("\n")}${left > 0 ? `\n- And ${left} more.` : ""}`] : []),
    facts.join("\n"),
  ].join("\n\n"));
}
