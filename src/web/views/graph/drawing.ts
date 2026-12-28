/** Where the cards of a plan stand and which way its lines go. Without a DOM, so that it can be tested. */

import type { Bounds, Point } from "./canvas.ts";
import { type Edge, familiesOf, type Plan } from "./layout.ts";

// A fixed drawing grid leaves room between cards for lines, even when text changes.
export const card = { width: 180, height: 94 };
/** The most cards one above the other in a column. A longer column goes on in another one beside it. */
export const MOST_ROWS = 8;
const columnGap = 54;
const rowGap = 24;
/** Between two lines side by side, from a card to the first of them, and what an arrow needs. */
const lane = 6;
const margin = 12;
const arrow = 14;
/** A gap grows with its lines up to this many. More of them stand closer together. */
const MOST_LANES = 12;
/** Origins leave and arrive a little lower than waiting, so that the two don't cover each other. */
const lower = 14;
const headingHeight = 40;
const aloneGap = 24;
/** What a window usually has for the graph, to choose the shape of the grid by. */
const usual = { width: 1200, height: 700 };

export interface Line { edge: Edge; path: Point[]; /** Between neighbouring columns: a curve through its four points. */ curve: boolean }

export interface Drawing {
  positions: Map<string, Bounds>;
  lines: Line[];
  /** The heading over the tasks on their own, if there are any. */
  heading?: Point & { count: number };
  width: number;
  height: number;
}

interface Cell { column: number; row: number }

/**
 * Cuts a layer into as few columns as the limit allows, of about the same
 * length, and between two families where that is possible.
 */
export function wrap(layer: readonly string[], family: (id: string) => string): string[][] {
  const out: string[][] = [];
  let rest = [...layer];
  for (let columns = Math.ceil(rest.length / MOST_ROWS); columns > 0; columns--) {
    const even = Math.ceil(rest.length / columns);
    const least = Math.max(1, rest.length - (columns - 1) * MOST_ROWS);
    const most = Math.min(MOST_ROWS, rest.length);
    let cut = even;
    for (let at = least, best = Infinity; at <= most; at++) {
      if (at < rest.length && family(rest[at - 1]!) === family(rest[at]!)) continue;
      if (Math.abs(at - even) < best) { best = Math.abs(at - even); cut = at; }
    }
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return out;
}

/**
 * The lines that run along one gap. Each gets a lane that no other has where
 * both are; those with the same key share theirs.
 */
class Channel {
  private spans = new Map<string, [number, number]>();
  private lanes = new Map<string, number>();
  count = 0;

  add(key: string, a: number, b: number): void {
    const [from, to] = this.spans.get(key) ?? [a, a];
    this.spans.set(key, [Math.min(from, a, b), Math.max(to, a, b)]);
  }

  settle(): void {
    const ends: number[] = [];
    for (const [key, [from, to]] of [...this.spans].sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1])) {
      let free = ends.findIndex((end) => end < from);
      if (free < 0) free = ends.length;
      ends[free] = to;
      this.lanes.set(key, free);
    }
    this.count = ends.length;
  }

  /** How wide its lanes are together. */
  get room(): number { return Math.max(0, Math.min(this.count, MOST_LANES) - 1) * lane; }

  at(key: string): number { return this.count > 1 ? (this.lanes.get(key)! / (this.count - 1)) * this.room : 0; }
}

const channels = (n: number) => Array.from({ length: n }, () => new Channel());

export function drawing(plan: Plan, visible: ReadonlySet<string>): Drawing {
  const edges = plan.edges.filter(({ from, to }) => visible.has(from) && visible.has(to));
  const family = familiesOf(edges);
  const columns = plan.layers.flatMap((layer) => wrap(layer.filter((id) => visible.has(id)), family));
  const rows = Math.max(0, ...columns.map((column) => column.length));
  // All columns share their rows, so that the gaps between rows go through from side to side.
  const cells = new Map<string, Cell>();
  const taken = new Set<string>();
  columns.forEach((ids, column) => ids.forEach((id, i) => {
    const row = i + Math.floor((rows - ids.length) / 2);
    cells.set(id, { column, row });
    taken.add(`${column} ${row}`);
  }));

  /*
   * A line to the next column is a curve in the gap between the two. One that
   * goes further runs along its own row if no card is in the way. Else it takes
   * the gap over or under the row it goes to, so it is never behind a card.
   */
  const clear = (row: number, from: number, to: number) => {
    for (let column = from; column < to; column++) if (taken.has(`${column} ${row}`)) return false;
    return true;
  };
  const leaving = channels(columns.length);
  const arriving = channels(columns.length + 1);
  const across = channels(rows + 1);
  // Rows and the gaps over them, as numbers in one order.
  const middle = (row: number) => 2 * row + 1;
  const routes = edges.map((edge) => {
    const from = cells.get(edge.from)!;
    const to = cells.get(edge.to)!;
    if (from.column === to.column && edge.cycle && edge.kind === "after") return { edge, from, to, how: "bend" as const };
    if (to.column > from.column && clear(from.row, from.column + 1, to.column)) return { edge, from, to, how: "straight" as const };
    const gap = to.row > from.row || (to.row === from.row && to.row > 0) ? to.row : to.row + 1;
    // Back to the left, it comes in from the right like a loop, where there is room for it.
    const back = to.column <= from.column;
    const enter = back ? to.column + 1 : to.column;
    const source = `${edge.kind} ${edge.from}`;
    const target = `${edge.kind} ${edge.to}`;
    leaving[from.column]!.add(source, middle(from.row), 2 * gap);
    arriving[enter]!.add(target, middle(to.row), 2 * gap);
    across[gap]!.add(source, from.column + 1, enter);
    return { edge, from, to, how: "around" as const, gap, enter, back, source, target };
  });
  for (const channel of [...leaving, ...arriving, ...across]) channel.settle();

  // Where each column and row begins, with room for the lines before it. `gapTop` is where the gap over a row begins.
  const xs: number[] = [];
  let x = 0;
  columns.forEach((_, column) => {
    xs.push(x);
    const out = leaving[column]!;
    const back = arriving[column + 1]!;
    x += card.width + Math.max(columnGap, 2 * margin + arrow + out.room + back.room + (out.count && back.count ? lane : 0));
  });
  const ys: number[] = [];
  const gapTop: number[] = [];
  let y = 0;
  for (let row = 0; row <= rows; row++) {
    const { count, room } = across[row]!;
    const outer = row === 0 || row === rows;
    gapTop.push(y);
    y += outer && !count ? 0 : Math.max(rowGap, 2 * margin + room);
    if (row < rows) {
      ys.push(y);
      y += card.height;
    }
  }
  const chains = { width: columns.length ? xs.at(-1)! + card.width : 0, height: rows ? y : 0 };
  const positions = new Map([...cells].map(([id, { column, row }]) => [id, { x: xs[column]!, y: ys[row]!, ...card }]));

  const lines = routes.map((route): Line => {
    const { edge } = route;
    const shift = edge.kind === "because" ? lower : 0;
    const from = positions.get(edge.from)!;
    const to = positions.get(edge.to)!;
    const start = { x: from.x + card.width, y: from.y + card.height / 2 + shift };
    const end = { x: to.x, y: to.y + card.height / 2 + shift };
    if (route.how === "bend") {
      const tip = { x: start.x, y: edge.from === edge.to ? end.y - 20 : end.y };
      return { edge, path: [start, { x: start.x + 20, y: start.y }, { x: start.x + 20, y: tip.y }, tip], curve: true };
    }
    if (route.how === "straight") {
      // The curve is in the last gap only, and what is before it runs along the empty places of its row.
      const turn = xs[route.to.column - 1]! + card.width;
      const mid = (turn + end.x) / 2;
      const curve = [{ x: turn, y: start.y }, { x: mid, y: start.y }, { x: mid, y: end.y }, end];
      return { edge, path: turn > start.x ? [start, ...curve] : curve, curve: true };
    }
    const out = start.x + margin + leaving[route.from.column]!.at(route.source);
    const along = gapTop[route.gap]! + margin + across[route.gap]!.at(route.source);
    const lanes = arriving[route.enter]!;
    const edgeOfGap = route.enter < columns.length ? xs[route.enter]! : x;
    const into = edgeOfGap - arrow - lanes.room + lanes.at(route.target);
    const last = route.back ? { x: to.x + card.width, y: end.y } : end;
    return { edge, path: [start, { x: out, y: start.y }, { x: out, y: along }, { x: into, y: along }, { x: into, y: last.y }, last], curve: false };
  });

  // Lines may use the gap after the last column.
  const right = lines.reduce((most, { path }) => path.reduce((far, point) => Math.max(far, point.x + margin), most), chains.width);
  const single = plan.alone.filter((id) => visible.has(id));
  if (!single.length) return { positions, lines, width: Math.max(1, right), height: Math.max(1, chains.height) };

  const heading = { x: 0, y: chains.height ? chains.height + 2 * aloneGap : 0, count: single.length };
  const top = heading.y + headingHeight;
  const step = card.width + aloneGap;
  const size = (n: number) => ({
    width: Math.max(right, n * step - aloneGap),
    height: top + Math.ceil(single.length / n) * (card.height + aloneGap) - aloneGap,
  });
  // As many side by side as makes the whole drawing largest when it is fitted.
  const fits = (n: number) => { const { width, height } = size(n); return Math.min(1, usual.width / width, usual.height / height); };
  let wide = Math.ceil(single.length / MOST_ROWS);
  for (let n = wide + 1; n <= single.length; n++) if (fits(n) > fits(wide)) wide = n;
  // Up to the width of the columns above, more of them cost nothing.
  wide = Math.max(wide, Math.min(single.length, Math.floor((right + aloneGap) / step)));
  single.forEach((id, i) => positions.set(id, {
    x: (i % wide) * step, y: top + Math.floor(i / wide) * (card.height + aloneGap), ...card,
  }));
  return { positions, lines, heading, ...size(wide) };
}

/** The line as an SVG path, with its corners rounded. */
export function svgPath({ path, curve }: Line): string {
  const at = (p: Point) => `${p.x},${p.y}`;
  if (curve) {
    const [a, b, c, d] = path.slice(-4) as [Point, Point, Point, Point];
    return `M${at(path[0]!)} ${path.length > 4 ? `H${a.x} ` : ""}C${at(b)} ${at(c)} ${at(d)}`;
  }
  let out = `M${at(path[0]!)}`;
  for (let i = 1; i < path.length - 1; i++) {
    const [before, corner, after] = [path[i - 1]!, path[i]!, path[i + 1]!];
    const radius = Math.min(8, Math.hypot(corner.x - before.x, corner.y - before.y) / 2, Math.hypot(after.x - corner.x, after.y - corner.y) / 2);
    const toward = (p: Point) => ({ x: corner.x + Math.sign(p.x - corner.x) * radius, y: corner.y + Math.sign(p.y - corner.y) * radius });
    out += ` L${at(toward(before))} Q${at(corner)} ${at(toward(after))}`;
  }
  return `${out} L${at(path.at(-1)!)}`;
}
