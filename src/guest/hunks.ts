/**
 * Putting back single hunks of the changes the window shows.
 *
 * That diff is the branch's base against the working tree, so restoring a hunk
 * means writing its old lines into the file as it is now: a patch of only that
 * hunk, cut from the same diff taken afresh and applied backwards. Nothing is
 * committed or reset, so what comes out is one more change for the agent or the
 * person to commit.
 *
 * The repository is handed in rather than imported, so that the window can name
 * a hunk the way this does, and so that tests can run this on a temporary one.
 */

import { withoutControls } from "../shared/plain.ts";
import { type Line, name } from "../web/diff.ts";

/** How a hunk is named: the base it was compared with, where it is, and what its lines say. */
export interface HunkRef { base: string; header: string; hash: string }

/** What restoring a hunk needs from the repository. */
export interface Tree {
  /** The diff of the whole branch, base against the working tree, as git writes it: the one the window shows. */
  diff(): Promise<{ bytes: Uint8Array; base: string }>;
  /** Puts a patch into the working tree, or takes it out again. It fails, changing nothing, if it doesn't fit. */
  apply(patch: Uint8Array, reverse: boolean): Promise<void>;
}

const HEAD = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const NEWLINE = encoder.encode("\n");

/** Short and steady: the same lines get the same name on both sides, whatever they are made of. Every code unit counts, both of a character that takes two. The window is sent the diff as plain text, so what it isn't shown is no part of the name. */
function hashOf(lines: string[]): string {
  let h = 0x811c9dc5;
  const text = lines.map((line) => `${withoutControls(line)}\n`).join("");
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** How the window names a hunk it has read. */
export function hunkRef(hunk: { header: string; lines: Line[] }, base: string): HunkRef {
  const old = hunk.lines.filter((l) => l.old !== undefined);
  const fresh = hunk.lines.filter((l) => l.new !== undefined);
  return {
    base,
    header: `@@ -${old[0]?.old ?? 0},${old.length} +${fresh[0]?.new ?? 0},${fresh.length} @@${hunk.header ? ` ${hunk.header}` : ""}`,
    hash: hashOf(hunk.lines.map((l) => `${l.kind === "add" ? "+" : l.kind === "del" ? "-" : " "}${l.text}`)),
  };
}

/** Only a file of the repository: no climbing out of it, and nothing of git's own. */
export function inside(path: unknown): boolean {
  return typeof path === "string" && path !== "" && !path.startsWith("/") && !path.includes("\0") && !path.split("/").some((part) => part === ".." || part === ".git");
}

function splitLines(bytes: Uint8Array): Uint8Array[] {
  const lines: Uint8Array[] = [];
  for (let at = 0; at < bytes.length; ) {
    let end = bytes.indexOf(10, at);
    if (end < 0) end = bytes.length;
    lines.push(bytes.subarray(at, end));
    at = end + 1;
  }
  return lines;
}

/** The same name on the other side, for a file that was renamed and is restored where it is now. */
const twin = (fresh: string) => (fresh.startsWith('"') ? `"a/${fresh.slice(3)}` : `a/${fresh}`);

/**
 * A patch of only that hunk, or nothing if the diff hasn't got it. The hunk's
 * lines are looked for by what they say, so a file that changed since the
 * window read it is noticed rather than patched by guess.
 */
export function hunkPatch(diff: Uint8Array, path: string, ref: HunkRef): Uint8Array | undefined {
  const [, oldStart, oldCount = "1"] = HEAD.exec(ref.header) ?? [];
  if (oldStart === undefined) return undefined;
  const lines = splitLines(diff);
  const blank = () => ({ git: "", old: "", fresh: "", mode: "", renamed: false });
  let head = blank();
  // What is still to come of the hunk being read, as git counts it: a line that starts with a
  // backslash is a note and counts for nothing.
  let oldRest = 0;
  let newRest = 0;
  let mine = false;
  let from = 0;
  let to = 0;
  let body: string[] = [];
  let found: { from: number; to: number; head: ReturnType<typeof blank> } | undefined;
  const settle = () => {
    if (!body.length) return;
    if (hashOf(body) === ref.hash) found = { from, to, head: { ...head } };
    body = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (oldRest > 0 || newRest > 0) {
      if (line[0] !== 0x5c) {
        if (line[0] !== 0x2b) oldRest--;
        if (line[0] !== 0x2d) newRest--;
        if (mine) { body.push(decoder.decode(line)); to = i + 1; }
      }
      continue;
    }
    // A note after the last line of a hunk belongs to that hunk, though git counts it for nothing.
    if (line[0] === 0x5c && body.length) { to = i + 1; continue; }
    const text = decoder.decode(line);
    if (text.startsWith("@@")) {
      settle();
      const [, a, ac, , bc] = HEAD.exec(text) ?? [];
      oldRest = ac === undefined ? 1 : Number(ac);
      newRest = bc === undefined ? 1 : Number(bc);
      from = i;
      // Earlier edits can shift working-tree line numbers, but the range in the
      // base still identifies which hunk was selected when two have the same text.
      mine = a === oldStart && (ac ?? "1") === oldCount
        && (name(head.fresh.slice(4)) === path || (head.fresh.endsWith("/dev/null") && name(head.old.slice(4)) === path));
      continue;
    }
    settle();
    // Above the first hunk of a file: which file it is.
    if (text.startsWith("diff --git ")) head = { ...blank(), git: text };
    else if (text.startsWith("--- ")) head.old = text;
    else if (text.startsWith("+++ ")) head.fresh = text;
    else if (text.startsWith("new file mode ") || text.startsWith("deleted file mode ")) head.mode = text;
    else if (text.startsWith("rename from ") || text.startsWith("rename to ")) head.renamed = true;
  }
  settle();
  if (!found || !found.head.old || !found.head.fresh) return undefined;
  // A renamed file is put back where it is now; moving it back is the whole file's business. The lines
  // git wrote are kept as they are, down to the tab it puts after a name with a space in it.
  const { head: of } = found;
  const old = of.renamed ? `--- ${twin(of.fresh.slice(4))}` : of.old;
  const parts: Uint8Array<ArrayBufferLike>[] = [of.renamed ? "" : of.git, of.mode, old, of.fresh].filter(Boolean).flatMap((text) => [encoder.encode(text), NEWLINE]);
  for (let i = found.from; i < found.to; i++) parts.push(lines[i]!, NEWLINE);
  const patch = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) for (const byte of part) patch[at++] = byte;
  return patch;
}

/** What was restored lately, by repository and by hunk, so that it can be undone. */
const undoable = new WeakMap<Tree, Map<string, Uint8Array>>();
const KEPT = 20;

/**
 * Restores a hunk, or with undo brings back what restoring it did. A hunk that
 * changed in the meantime is left alone, and said so; the rest of the file may.
 */
export async function restore(tree: Tree, p: { path: string; hunk: HunkRef; undo?: boolean }): Promise<void> {
  if (!inside(p.path)) throw new Error("only files in the workspace can be restored");
  if (!p.hunk?.base) throw new Error("The diff didn't name a base commit. Reload Changes before restoring.");
  const key = `${p.path}\0${p.hunk.base}\0${p.hunk.header}\0${p.hunk.hash}`;
  const late = undoable.get(tree) ?? new Map<string, Uint8Array>();
  undoable.set(tree, late);
  if (p.undo) {
    const patch = late.get(key);
    if (!patch) throw new Error("that was restored too long ago to undo; the file is as it is now");
    try { await tree.apply(patch, false); } catch { throw new Error("that part of the file changed since that was restored, so it can't be undone; nothing was changed"); }
    late.delete(key);
    return;
  }
  const { bytes, base } = await tree.diff();
  if (p.hunk.base !== base) throw new Error("The base commit has changed. Review the current diff before restoring.");
  const patch = hunkPatch(bytes, p.path, p.hunk);
  if (!patch) throw new Error("that hunk no longer matches the current diff. Nothing was changed.");
  try { await tree.apply(patch, true); } catch { throw new Error("that part of the file changed while that was being restored; nothing was changed"); }
  late.set(key, patch);
  if (late.size > KEPT) late.delete(late.keys().next().value!);
}
