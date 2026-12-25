/** Reads a unified diff. */

export interface Line {
  kind: "context" | "add" | "del";
  text: string;
  old?: number;
  new?: number;
}

export interface FileDiff {
  path: string;
  oldPath?: string;
  status: "added" | "deleted" | "renamed" | "modified";
  binary: boolean;
  hunks: { header: string; lines: Line[] }[];
  additions: number;
  deletions: number;
}

/** Git puts names with odd characters in quotes, C style. */
export function name(raw: string): string {
  let text = raw.replace(/\t$/, "");
  if (text.startsWith('"')) {
    const bytes: number[] = [];
    const body = text.slice(1, -1);
    const encoder = new TextEncoder();
    for (let i = 0; i < body.length; i++) {
      if (body[i] !== "\\") { bytes.push(...encoder.encode(body[i]!)); continue; }
      const octal = /^[0-7]{3}/.exec(body.slice(i + 1))?.[0];
      if (octal) { bytes.push(Number.parseInt(octal, 8)); i += 3; continue; }
      bytes.push(({ n: 10, t: 9, r: 13 } as Record<string, number>)[body[i + 1]!] ?? body.charCodeAt(i + 1));
      i++;
    }
    text = new TextDecoder().decode(new Uint8Array(bytes));
  }
  return text.replace(/^[ab]\//, "");
}

export function parseDiff(text: string): FileDiff[] {
  const files: FileDiff[] = [];
  let file: FileDiff | undefined;
  let hunk: FileDiff["hunks"][number] | undefined;
  let left = 0;
  let right = 0;
  let oldRest = 0;
  let newRest = 0;
  for (const line of text.split("\n")) {
    // Inside a hunk the counts decide, so that a deleted "-- a/x" is not taken for a header.
    if (hunk && (oldRest > 0 || newRest > 0)) {
      const kind = line[0] === "+" ? "add" : line[0] === "-" ? "del" : "context";
      if (line[0] === "\\") continue;
      const entry: Line = { kind, text: line.slice(1) };
      if (kind !== "add") { entry.old = left++; oldRest--; }
      if (kind !== "del") { entry.new = right++; newRest--; }
      if (kind === "add") file!.additions++;
      if (kind === "del") file!.deletions++;
      hunk.lines.push(entry);
      continue;
    }
    if (line.startsWith("diff --git ")) {
      // Only a guess, for files without content; the lines below know better.
      const half = /^diff --git (?:a\/(.+) b\/\1|"?a\/.+? "?b\/(.+?)"?)$/.exec(line);
      file = { path: half?.[1] ?? half?.[2] ?? "", status: "modified", binary: false, hunks: [], additions: 0, deletions: 0 };
      hunk = undefined;
      files.push(file);
    } else if (!file) continue;
    else if (line.startsWith("@@")) {
      const [, a, ac, b, bc, title] = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/.exec(line) ?? [];
      left = Number(a);
      right = Number(b);
      oldRest = ac === undefined ? 1 : Number(ac);
      newRest = bc === undefined ? 1 : Number(bc);
      hunk = { header: title ?? "", lines: [] };
      file.hunks.push(hunk);
    } else if (line.startsWith("+++ ") && line !== "+++ /dev/null") file.path = name(line.slice(4));
    else if (line.startsWith("--- ") && line !== "--- /dev/null") file.path ||= name(line.slice(4));
    else if (line.startsWith("new file")) file.status = "added";
    else if (line.startsWith("deleted file")) file.status = "deleted";
    else if (line.startsWith("rename from ")) { file.status = "renamed"; file.oldPath = name(line.slice(12)); }
    else if (line.startsWith("rename to ")) file.path = name(line.slice(10));
    else if (line.startsWith("Binary files")) file.binary = true;
  }
  return files;
}
