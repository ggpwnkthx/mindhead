/** Unified diffs for the demo's files, so that what the changes view shows and what the file view shows are the same text. */

export interface Change {
  path: string;
  /** Absent for a file that is new. */
  before?: string;
  /** Absent for a file that was deleted. */
  after?: string;
}

interface Op { kind: " " | "-" | "+"; text: string }

const lines = (text: string | undefined) => (text ? text.replace(/\n$/, "").split("\n") : []);

/** The longest common subsequence; the files here are a screen long. */
function ops(a: string[], b: string[]): Op[] {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const out: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ kind: " ", text: a[i]! }); i++; j++; }
    else if (i < a.length && (j === b.length || table[i + 1]![j]! >= table[i]![j + 1]!)) out.push({ kind: "-", text: a[i++]! });
    else out.push({ kind: "+", text: b[j++]! });
  }
  return out;
}

export function counts(change: Change): { additions: number; deletions: number } {
  const all = ops(lines(change.before), lines(change.after));
  return { additions: all.filter((o) => o.kind === "+").length, deletions: all.filter((o) => o.kind === "-").length };
}

const CONTEXT = 3;

function one(change: Change): string {
  const { path, before, after } = change;
  const all = ops(lines(before), lines(after));
  const near = all.map((_, i) => all.slice(Math.max(0, i - CONTEXT), i + CONTEXT + 1).some((o) => o.kind !== " "));
  const out = [`diff --git a/${path} b/${path}`];
  if (before === undefined) out.push("new file mode 100644");
  if (after === undefined) out.push("deleted file mode 100644");
  out.push(before === undefined ? "--- /dev/null" : `--- a/${path}`, after === undefined ? "+++ /dev/null" : `+++ b/${path}`);
  let oldAt = 1;
  let newAt = 1;
  for (let i = 0; i < all.length; ) {
    if (!near[i]) { oldAt++; newAt++; i++; continue; }
    let end = i;
    while (end < all.length && near[end]) end++;
    const hunk = all.slice(i, end);
    const oldCount = hunk.filter((o) => o.kind !== "+").length;
    const newCount = hunk.filter((o) => o.kind !== "-").length;
    out.push(`@@ -${oldCount ? oldAt : oldAt - 1},${oldCount} +${newCount ? newAt : newAt - 1},${newCount} @@`, ...hunk.map((o) => o.kind + o.text));
    oldAt += oldCount;
    newAt += newCount;
    i = end;
  }
  return `${out.join("\n")}\n`;
}

export const unified = (changes: Change[]): string => changes.map(one).join("");
