import { askedOf } from "../../../shared/snippets.ts";
import type { Task, Workspace } from "../../../shared/types.ts";
import { parseDiff, type FileDiff } from "../../diff.ts";

export function suggestions(agents: Workspace[], tasks: Task[]) {
  const groups = new Map<string, { label: string; ids: string[] }>();
  const assigned = new Set(tasks.map(t => t.workspaceId).filter(Boolean));
  function add(key: string, label: string, id: string) {
    if (!groups.has(key)) groups.set(key, { label, ids: [] });
    groups.get(key)!.ids.push(id);
  }
  for (const w of agents) {
    const prompt = askedOf(w);
    if (prompt) add("prompt:" + prompt, "Same prompt · " + (prompt.length > 42 ? prompt.slice(0, 42).replace(/\s+\S*$/, "") + "…" : prompt), w.id);
    if (assigned.has(w.id)) {
      const lead = w.parentId ?? agents.find(a => a.role)?.id;
      if (lead) add("tasks:" + lead, "Tasks of " + (agents.find(a => a.id === lead)?.name ?? lead), w.id);
    }
  }
  return [...groups.values()].filter(g => g.ids.length >= 2);
}

export function union(columns: (Patch[] | undefined)[]) {
  const rows = new Map<string, (Patch | undefined)[]>();
  columns.forEach((files, index) => {
    for (const f of files ?? []) {
      if (!rows.has(f.path)) rows.set(f.path, Array(columns.length).fill(undefined));
      rows.get(f.path)![index] = f;
    }
  });
  return [...rows].map(([path, files]) => ({ path, files, count: files.filter(Boolean).length }))
    .sort((a, b) => b.count - a.count || a.path.localeCompare(b.path));
}

/** `special`: a link or a submodule, which has no text of its own. */
export interface Patch extends FileDiff { unsafe: boolean; special?: boolean }

// parseDiff leaves out the range counts and final newline markers. Keep track
// of those before trusting that we have both sides of each hunk.
export function patches(text: string, truncated = false): Patch[] {
  if (text.length >= 4 * 1024 * 1024 || text.split("\n", 50001).length > 50000)
    throw new Error("Too many changes to compare here. Review this agent separately.");
  const files: Patch[] = [];
  for (const part of text.split(/^(?=diff --git )/m)) {
    if (/^(?:diff --git|--- |\+\+\+ |rename ).{8192}/m.test(part))
      throw new Error("A file name is too long. Review this agent separately.");
    const f = parseDiff(part)[0];
    if (!f) continue;
    const ranges = [...part.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)];
    const unsafe = truncated || part.includes("\uFFFD") || !part.endsWith("\n") || /^\\|^(old|new) mode |^index .* 160000/m.test(part)
      || ranges.length !== f.hunks.length || ranges.some((r, i) => {
        const lines = f.hunks[i]!.lines;
        if (f.status === "added" && (r[1] !== "0" || r[2] !== "0" || r[3] !== "1" || ranges.length !== 1)) return true;
        return lines.filter(l => l.old !== undefined).length !== Number(r[2] ?? 1)
          || lines.filter(l => l.new !== undefined).length !== Number(r[4] ?? 1);
      });
    const special = /^(?:(?:new|deleted) file mode|(?:old|new) mode|index \S+) 1[26]0000$/m.test(part);
    files.push({ ...f, unsafe, special });
  }
  const seen = new Set<string>();
  for (const f of files) {
    if (seen.has(f.path)) throw new Error("A path appears twice. Review this agent separately.");
    seen.add(f.path);
  }
  return files;
}

export type Edit = { sign: " " | "+" | "-" | "@"; text: string };

/** A file's diff as rows. */
export function lines(file: FileDiff): Edit[] {
  return file.hunks.flatMap(h => [
    { sign: "@" as const, text: "@@ -" + (h.lines.find(l => l.old)?.old ?? 0) + " +" + (h.lines.find(l => l.new)?.new ?? 0) + " @@ " + h.header },
    ...h.lines.map((l): Edit => ({ sign: l.kind === "add" ? "+" : l.kind === "del" ? "-" : " ", text: l.text })),
  ]);
}

/** The same diff read the other way. What is taken away still comes before what is added. */
export function reversed(file: FileDiff): FileDiff {
  return { ...file, additions: file.deletions, deletions: file.additions, hunks: file.hunks.map(h => {
    const out: FileDiff["hunks"][number]["lines"] = [];
    let added: typeof out = [];
    for (const l of h.lines) {
      const turned = { ...l, old: l.new, new: l.old };
      if (l.kind === "del") { added.push({ ...turned, kind: "add" }); continue; }
      if (l.kind === "context") { out.push(...added); added = []; }
      out.push(l.kind === "add" ? { ...turned, kind: "del" } : turned);
    }
    return { ...h, lines: [...out, ...added] };
  }) };
}

export interface Side { name: string; files: Patch[]; truncated: boolean }

/** The name a file has after this agent renamed it, unless the agent put another in its place. */
export const renamed = (files: Patch[], path: string) => files.some(f => f.path === path) ? undefined : files.find(f => f.oldPath === path)?.path;

/** What there is to compare at a path: a sentence, the lines if they are known already, or `read` when both versions have to be read. */
export interface Match { words?: string; edits?: Edit[]; read?: true }

/**
 * A is what is taken away and B what is added. Both changes are counted from
 * the same commit, so an agent without one has the file as that commit does,
 * and the other's own diff is the comparison.
 */
export function match(path: string, a: Side, b: Side, sameBase: boolean): Match {
  if (!sameBase) return { words: `${a.name} and ${b.name} didn't start from the same known commit, so their versions can't be compared directly.` };
  const [x, y] = [a, b].map(s => ({ ...s, patch: s.files.find(f => f.path === path), to: renamed(s.files, path)?.slice(0, 300) })) as [Found, Found];
  if ([x, y].some(s => s.truncated && !s.patch && !s.to)) return { words: "Only part of the changes arrived, so it isn't known what both agents did to this file." };
  if (x.patch?.status === "deleted" && y.patch?.status === "deleted") return { words: "Both agents deleted this file." };
  if ([x, y].some(s => s.to || s.patch && (s.patch.status === "deleted" || s.patch.binary || s.patch.special))) return { words: sentence(x, y) + " " + sentence(y, x) };
  if (x.patch && y.patch) return { words: x.patch.oldPath === y.patch.oldPath ? undefined : [x, y].filter(s => s.patch!.oldPath).map(s => sentence(s)).join(" "), read: true };
  const [one, other] = x.patch ? [x, y] : [y, x];
  if (!one.patch) return { words: "Neither of these two changed this file." };
  if (one.patch.oldPath) return { words: sentence(one) + " " + sentence(other, one) };
  const edits = lines(one === x ? reversed(one.patch) : one.patch);
  return {
    words: (one.patch.status === "added" ? `Only ${one.name} added this file.` : `Only ${one.name} changed this file. ${other.name} has it as it was when they started.`)
      + (one.truncated ? " Only part of its changes arrived, so there may be more." : ""),
    ...edits.length ? { edits } : {},
  };
}

type Found = Side & { patch?: Patch; to?: string };

/** What an agent did to a file. One that did nothing is described by what the other did. */
function sentence({ name, files, patch, to }: Found, other?: Found): string {
  if (to) return `${name} renamed this file to ${to}.`;
  if (patch?.status === "deleted") return `${name} deleted this file.`;
  if (patch?.binary) return `${name}'s version is a binary file.`;
  if (patch?.special) return `${name}'s version is a link or a submodule.`;
  if (patch?.oldPath) return `${name} renamed ${patch.oldPath.slice(0, 300)} to this name.`;
  if (patch) return `${name} ${patch.status === "added" ? "added" : "changed"} this file.`;
  const from = other?.patch?.oldPath;
  if (from && !renamed(files, from) && files.find(f => f.path === from)?.status !== "deleted") return `${name} still has it as ${from.slice(0, 300)}.`;
  return from || other?.patch?.status === "added" ? `${name} doesn't have it.` : `${name} didn't change it.`;
}

// For files that are too large to be read whole. Only compare ranges covering
// exactly the same source lines. Outside those ranges both results still have
// the same unchanged text.
export function against(a?: Patch, b?: Patch, sameBase = true): Edit[] | string {
  if (!sameBase) return "A direct comparison needs the same known base.";
  if (!a || !b) return "Both agents need a change to this file.";
  if (a.binary || b.binary) return "Binary files have no lines to compare.";
  if (a.unsafe || b.unsafe) return "The changes may be incomplete or include file metadata. Review them side by side.";
  if (a.path !== b.path || a.status !== b.status || !["added", "modified"].includes(a.status) || !a.hunks.length)
    return "A direct comparison needs two new files or two edits to the same file.";
  const mismatch = "The changes cover different parts of the original file. Review them side by side.";
  if (a.hunks.length !== b.hunks.length) return mismatch;
  const edits: Edit[] = [];
  let budget = 1000000;
  let remaining = 1500;
  for (const [i, h] of a.hunks.entries()) {
    const other = b.hunks[i]!;
    const left = h.lines.filter(l => l.old !== undefined);
    const right = other.lines.filter(l => l.old !== undefined);
    if ((!left.length && a.status !== "added") || left.length !== right.length ||
      left.some((l, j) => l.old !== right[j]!.old || l.text !== right[j]!.text)) return mismatch;
    const x = h.lines.filter(l => l.new !== undefined);
    const y = other.lines.filter(l => l.new !== undefined);
    budget -= (x.length + 1) * (y.length + 1);
    if (budget < 0 || x.length + y.length > 2000) return "Too many lines to compare directly.";
    if (x.length === y.length && x.every((l, j) => l.text === y[j]!.text)) continue;
    remaining -= x.length + y.length + 1;
    if (remaining < 0 || [...x, ...y].some(l => l.text.length > 2000)) return "Too much text to compare directly.";
    edits.push({ sign: "@", text: "A line " + (x[0]?.new ?? "—") + " · B line " + (y[0]?.new ?? "—") });
    // Longest common subsequence of the two results, bounded above.
    const lengths = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let p = x.length - 1; p >= 0; p--) for (let q = y.length - 1; q >= 0; q--) {
      lengths[p]![q] = x[p]!.text === y[q]!.text ? 1 + lengths[p + 1]![q + 1]! : Math.max(lengths[p + 1]![q]!, lengths[p]![q + 1]!);
    }
    let p = 0, q = 0;
    while (p < x.length || q < y.length) {
      if (p < x.length && x[p]!.text === y[q]?.text) {
        edits.push({ sign: " ", text: x[p++]!.text });
        q++;
      } else if (p < x.length && (q === y.length || lengths[p + 1]![q]! >= lengths[p]![q + 1]!))
        edits.push({ sign: "-", text: x[p++]!.text });
      else edits.push({ sign: "+", text: y[q++]!.text });
    }
  }
  return edits;
}
