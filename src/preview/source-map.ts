/** From a place in the code as the browser runs it to the place in the file somebody wrote, as far as the server gives out source maps. */

interface Place { file: string; line?: number; column?: number }
interface SourceMap { mappings?: string; sources?: (string | null)[]; sourceRoot?: string; sections?: { offset: { line: number; column: number }; map: SourceMap }[] }

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
/** Of a script or its map. Larger ones aren't worth the wait. */
const MOST = 30 * 1024 * 1024;

/** Lines and columns count from 1, as in a stack. Nothing when the map doesn't say. */
export function original(map: SourceMap, line: number, column: number): Place | undefined {
  if (map.sections) {
    const s = map.sections.filter(({ offset: o }) => o.line < line - 1 || (o.line === line - 1 && o.column <= column - 1)).at(-1);
    return s && original(s.map, line - s.offset.line, s.offset.line === line - 1 ? column - s.offset.column : column);
  }
  // Each number is the difference to the one before it, so all lines before count, too.
  let [source, at, col] = [0, 0, 0];
  let found: Place | undefined;
  const lines = (map.mappings ?? "").split(";", line);
  if (lines.length < line) return undefined;
  for (const [i, segments] of lines.entries()) {
    let here = 0;
    for (const segment of segments ? segments.split(",") : []) {
      const n = numbers(segment);
      here += n[0] ?? 0;
      if (i === line - 1 && here > column - 1) return found;
      if (n.length < 4) continue;
      source += n[1]!; at += n[2]!; col += n[3]!;
      const file = map.sources?.[source];
      if (i === line - 1 && file) found = { file: (map.sourceRoot ? `${map.sourceRoot.replace(/\/$/, "")}/` : "") + file, line: at + 1, column: col + 1 };
    }
  }
  return found;
}

function numbers(segment: string): number[] {
  const out: number[] = [];
  let [value, shift] = [0, 0];
  for (const c of segment) {
    const digit = DIGITS.indexOf(c);
    value |= (digit & 31) << shift;
    shift += 5;
    if (digit & 32) continue;
    out.push(value & 1 ? -(value >>> 1) : value >>> 1);
    [value, shift] = [0, 0];
  }
  return out;
}

/** The file for a place in a script of this page. Without a map only what the script's address says, and no line: it would be the wrong one. */
export async function written(url: string, line: number, column: number, fetched: typeof fetch): Promise<Place | undefined> {
  const script = new URL(url);
  if (script.origin !== location.origin) return undefined;
  const get = async (from: string) => {
    const r = await fetched.call(window, from, { cache: "force-cache", signal: AbortSignal.timeout(3000) });
    const text = r.ok ? await r.text() : "";
    return text.length < MOST ? text : "";
  };
  try {
    // The last one: a bundle can have others in its strings.
    const named = [...(await get(url)).matchAll(/\/\/[#@] ?sourceMappingURL=(\S+)/g)].at(-1)?.[1];
    if (named) {
      const at = new URL(named, url);
      const map = JSON.parse(at.protocol === "data:" ? inline(named) : at.origin === location.origin ? await get(at.href) : "{}") as SourceMap;
      const found = original(map, line, column);
      if (found) return { ...found, file: plainPath(found.file, at.protocol === "data:" ? url : at.href) };
    }
  } catch { /* no map, or one that can't be read */ }
  return /\.([cm]?[jt]sx?|vue|svelte|astro)$/.test(script.pathname) && !/\/(_next|assets|static|chunks?)\//.test(script.pathname) ? { file: plainPath(url, url) } : undefined;
}

/** Decoded by hand: a policy may not let the page load "data:" addresses. */
function inline(url: string): string {
  const [head = "", ...rest] = url.split(",");
  const data = rest.join(",");
  return /;base64$/i.test(head) ? new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))) : decodeURIComponent(data);
}

/** "http://localhost:5173/src/app.tsx?t=1" and "webpack://shop/./src/app.tsx" are src/app.tsx. */
export function plainPath(file: string, base: string): string {
  if (/^webpack(-internal)?:/.test(file)) return file.replace(/^webpack(-internal)?:\/\/[^/]*\/+(\([\w-]+\)\/)?(\.\/)?/, "").replace(/\?.*$/, "");
  try {
    const url = new URL(file, base);
    const path = decodeURIComponent(url.pathname);
    if (url.protocol === "file:") return path;
    return new URL(base).origin === url.origin ? path.replace(/^\/(@fs(?=\/))?/, "") : file;
  } catch { return file; }
}
