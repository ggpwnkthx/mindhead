/**
 * Logins as they arrive in a workspace.
 *
 * The controller sends them; nothing is ever sent back by itself. They are
 * written where the harness looks for them, by renaming a finished file
 * into place, so that a program that reads it meanwhile sees the old one or
 * the new one. A stopped workspace keeps none: it gets them again when it
 * starts.
 */

import { closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

interface Part { file: string; at: string; value: unknown }
export interface Given { id: string; rev: string; files: Record<string, string>; settings?: Record<string, unknown>; parts?: Part[] }

const MAX = 256 * 1024;
const KEPT = ".mindhead/logins.json";

export class Logins {
  /** What was sent, by login: its revision, its files, and which Mindhead sent it. */
  private have: Record<string, { rev: string; files: string[]; parts?: Omit<Part, "value">[]; by: string }>;

  constructor(private readonly home: string) {
    try { this.have = JSON.parse(readFileSync(join(home, KEPT), "utf8")); } catch { this.have = {}; }
  }

  /**
   * From now on these, and no others from the same Mindhead: a second one may be
   * looking after this workspace, too. One that is there already is left as
   * the harness has it.
   */
  put(by: string, logins: Given[]): void {
    for (const [id, { files, parts = [], by: from }] of Object.entries(this.have)) {
      if (from !== by && !logins.some((l) => l.id === id)) continue;
      const next = logins.find((l) => l.id === id);
      for (const file of files) if (!next || !(file in next.files)) rmSync(join(this.home, file), { force: true });
      for (const part of parts) if (!next?.parts?.some((p) => p.file === part.file && p.at === part.at)) this.setPart({ ...part, value: undefined });
      if (!next) delete this.have[id];
    }
    for (const { id, rev, files, settings, parts = [] } of logins) {
      const paths = Object.keys(files);
      if (this.have[id]?.rev !== rev || paths.some((path) => !existsSync(join(this.home, path))) || parts.some((part) => this.part(part) === undefined)) {
        for (const path of paths) this.write(path, Buffer.from(files[path]!, "base64"));
        for (const part of parts) this.setPart(part);
        this.have[id] = { rev, files: paths, ...(parts.length ? { parts: parts.map(({ file, at }) => ({ file, at })) } : {}), by };
      }
      for (const [path, wanted] of Object.entries(settings ?? {})) this.merge(path, wanted);
    }
    this.write(KEPT, JSON.stringify(this.have));
  }

  /** Is there a login of this harness that came from a sign-in in here? */
  own(file: string, ready: RegExp): boolean {
    return !Object.values(this.have).some((l) => l.files.includes(file)) && ready.test(this.read(file)?.toString("utf8") ?? "");
  }

  /** The workspace stops: what was sent doesn't stay on its volume. */
  clear(): void {
    for (const { files, parts = [] } of Object.values(this.have)) {
      for (const file of files) rmSync(join(this.home, file), { force: true });
      for (const part of parts) this.setPart({ ...part, value: undefined });
    }
  }

  look(files: string[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const file of files) {
      const data = this.read(file);
      if (data) out[file] = data.toString("base64");
    }
    return out;
  }

  /** Files in the home folder that are newer than this, and could be a login. */
  changed(since: number): { path: string; size: number }[] {
    const out: { path: string; size: number; at: number }[] = [];
    const visit = (dir: string, depth: number) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth < 6 && !/^(\.cache|\.mindhead|\.tmp|node_modules|_cacache|_logs|logs|cache|Cache)$/.test(entry.name)) visit(path, depth + 1);
        } else if (entry.isFile() && !/(_history|\.log|\.lock|-wal|-shm)$/.test(entry.name)) {
          const st = lstatSync(path);
          if (st.mtimeMs > since && st.size > 0 && st.size <= MAX) out.push({ path: relative(this.home, path), size: st.size, at: st.mtimeMs });
        }
      }
    };
    try { visit(this.home, 0); } catch { /* it changes while we look */ }
    return out.sort((a, b) => b.at - a.at).slice(0, 100).map(({ path, size }) => ({ path, size }));
  }

  private read(file: string): Buffer | undefined {
    const path = join(this.home, file);
    try {
      const st = lstatSync(path);
      if (!st.isFile() || !st.size || st.size > MAX) return undefined;
      const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
      try { return readFileSync(fd); } finally { closeSync(fd); }
    } catch {
      return undefined;
    }
  }

  private write(file: string, data: string | Buffer): void {
    const path = join(this.home, file);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const temp = `${path}.mindhead-${process.pid}`;
    writeFileSync(temp, data, { mode: 0o600 });
    renameSync(temp, path);
  }

  private json(file: string): any {
    try { return JSON.parse(readFileSync(join(this.home, file), "utf8")); } catch { return undefined; }
  }

  private part({ file, at }: Omit<Part, "value">): unknown {
    return at.split(".").reduce((v, key) => v?.[key], this.json(file));
  }

  /** A login's own place in a file that has others next to it. Without a value it's taken out. */
  private setPart({ file, at, value }: Part): void {
    const now = this.json(file);
    if (value === undefined && this.part({ file, at }) === undefined) return;
    const set = (v: any, [key, ...rest]: string[]): any => {
      const { [key!]: old, ...others } = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      const next = rest.length ? set(old, rest) : value;
      return next === undefined ? others : { ...others, [key!]: next };
    };
    this.write(file, `${JSON.stringify(set(now, at.split(".")), null, 2)}\n`);
  }

  private merge(file: string, wanted: unknown): void {
    const now = this.json(file) ?? {};
    const next = JSON.stringify(merged(now, wanted), null, 2);
    if (next !== JSON.stringify(now, null, 2)) this.write(file, `${next}\n`);
  }
}

function merged(a: any, b: any): any {
  const plain = (x: any) => x && typeof x === "object" && !Array.isArray(x);
  if (!plain(a) || !plain(b)) return b;
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => [key, key in b ? merged(a[key], b[key]) : a[key]]));
}
