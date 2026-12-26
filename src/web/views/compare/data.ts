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
    const prompt = w.prompt?.trim();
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

export interface Patch extends FileDiff { unsafe: boolean }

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
    files.push({ ...f, unsafe });
  }
  const seen = new Set<string>();
  for (const f of files) {
    if (seen.has(f.path)) throw new Error("A path appears twice. Review this agent separately.");
    seen.add(f.path);
  }
  return files;
}

export type Edit = { sign: " " | "+" | "-" | "@"; text: string };

// Only compare ranges covering exactly the same source lines. Outside
// those ranges both results still have the same unchanged text.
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
