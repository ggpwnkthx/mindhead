/**
 * From what a page says about its code to a file of the workspace.
 *
 * A stack has the addresses the browser loaded the code from, and a framework
 * has paths of its own. Both are claims of the page: a path only counts once
 * the workspace says that there is such a file.
 */

import { useMemo } from "react";
import type { Workspace } from "../../../shared/types.ts";
import { plainPath } from "../../../preview/source-map.ts";
import { revOf } from "../../repo.ts";
import { rpc } from "../../store.ts";

export interface Entry { name: string; dir: boolean }
export type List = (folder: string) => Promise<Entry[]>;

/** Where a web project often is, when it isn't at the top of the repository. */
const GROUPS = ["packages", "apps", "services"];
/** What is made from the code rather than being it, and what isn't the project's. */
const NOT_CODE = /^(node_modules|dist|build|out|target|vendor|coverage|\..*)$/;
/** Folders of one level that are looked into. */
const MOST = 12;

/** The path that an address or a path in a stack stands for. `origin` is the page's own. */
export function pathOf(at: string, origin: string): string | undefined {
  if (at.length > 2000) return undefined;
  let path = plainPath(at, `${origin}/`);
  // Still an address: another site's code, or a "blob:".
  if (/^[a-z][\w+.-]+:/i.test(path)) return undefined;
  path = path.replace(/[?#].*$/, "").replace(/^\/+workspace\//, "").replace(/^(\.?\/)+/, "").replace(/^workspace\/(?=\w)/, "");
  const parts = path.split("/");
  if (parts.some((p) => !p || p === "." || p === ".." || p === "node_modules" || /[\\\x00-\x1f]/.test(p))) return undefined;
  if (/^(@|_next$|__mindhead$)/.test(parts[0]!) || !/\.\w+$/.test(parts.at(-1)!)) return undefined;
  return path;
}

/** Looks for the file, at the top and in the usual places below. */
export async function locate(path: string, list: List): Promise<string | undefined> {
  // Folder by folder, so that nothing is asked about what isn't there.
  const isThere = async (full: string) => {
    const parts = full.split("/");
    for (const [i, name] of parts.entries()) {
      const found = (await list(parts.slice(0, i).join("/"))).find((e) => e.name === name);
      if (!found || found.dir !== i < parts.length - 1) return false;
    }
    return true;
  };
  const folders = async (at: string) => (await list(at)).filter((e) => e.dir && !NOT_CODE.test(e.name)).slice(0, MOST).map((e) => e.name);
  if (await isThere(path)) return path;
  const top = await folders("");
  const below = await Promise.all(GROUPS.filter((g) => top.includes(g)).map(async (g) => (await folders(g)).map((name) => `${g}/${name}`)));
  for (const root of [...new Set(["public", "static", ...top, ...below.flat()])]) if (await isThere(`${root}/${path}`)) return `${root}/${path}`;
  return undefined;
}

export interface Places {
  /** The file of the workspace, for an address or a path from the page. */
  find(at: string): Promise<string | undefined>;
}

/** Asks the workspace, each folder and each place once, until its files are different. */
export function usePlaces(w: Workspace, origin: string): Places {
  const rev = revOf(w);
  return useMemo(() => {
    const folders = new Map<string, Promise<Entry[]>>();
    const found = new Map<string, Promise<string | undefined>>();
    const list: List = (folder) => {
      let entries = folders.get(folder);
      if (!entries) folders.set(folder, entries = rpc("file.list", { id: w.id, path: folder || "." }).then((l) => l ?? [], () => []));
      return entries;
    };
    return {
      find(at) {
        const path = pathOf(at, origin);
        if (!path) return Promise.resolve(undefined);
        let place = found.get(path);
        // A page can make up as many as it likes.
        if (!place) { if (found.size >= 300) return Promise.resolve(undefined); found.set(path, place = locate(path, list)); }
        return place;
      },
    };
  }, [w.id, rev, origin]);
}

// ── Stacks ───────────────────────────────────────────────────────────────

export interface Frame {
  text: string;
  /** What stands before, at and after the place in it. */
  parts?: [before: string, at: string, after: string];
  url?: string;
  line?: number;
  column?: number;
}

/** The lines of a stack, as Chrome, Firefox and Safari write them. */
export function framesOf(stack: string, max = 60): Frame[] {
  return stack.split("\n").slice(0, max).map((raw) => {
    const text = raw.slice(0, 1000).trimEnd();
    const m = /((?:https?|file|webpack[\w-]*):\/\/[^\s()]+?):(\d{1,9})(?::(\d{1,9}))?(?=\)?\s*$)/.exec(text);
    if (!m) return { text };
    return { text, parts: [text.slice(0, m.index), m[0], text.slice(m.index + m[0].length)], url: m[1]!, line: Number(m[2]), ...(m[3] ? { column: Number(m[3]) } : {}) };
  });
}
