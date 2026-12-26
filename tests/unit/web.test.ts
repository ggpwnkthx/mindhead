import { expect, test } from "bun:test";
import { difference, paint, sideBySide } from "../../src/web/code.ts";
import { parseDiff } from "../../src/web/diff.ts";

const changed = (a: string, b: string) => {
  const d = difference(a, b);
  return d && [a.slice(...d.a), b.slice(...d.b)];
};

test("what changed in a line is marked by the word, and only when the rest says something", () => {
  expect(changed("  return a - b;", "  return a + b;")).toEqual(["-", "+"]);
  expect(changed("const total = count(items);", "const totals = count(items);")).toEqual(["total", "totals"]);
  expect(changed("add(page, limit)", "add(page, limit, cursor)")).toEqual(["", ", cursor"]);
  expect(changed("the old text", "nothing alike here")).toBeUndefined();
});

const diff = parseDiff(`diff --git a/src/math.ts b/src/math.ts
index 1..2 100644
--- a/src/math.ts
+++ b/src/math.ts
@@ -1,4 +1,5 @@
 export function add(a: number, b: number) {
-  return a - b;
+  return a + b;
+  // done
 }
-const gone = 1;
 const kept = 2;
`)[0]!;

test("colours don't change the text, and changed words stand out", () => {
  const lines = paint(diff).flat();
  for (const l of lines) expect(l.spans.map((s) => s.text).join("")).toBe(l.text);
  expect(lines.flatMap((l) => l.spans.filter((s) => s.cls.includes("changed")).map((s) => s.text))).toEqual(["-", "+"]);
  expect(lines[0]!.spans.some((s) => s.cls.includes("tok-"))).toBe(true);
});

test("side by side: what was removed stands next to what replaced it", () => {
  const rows = sideBySide(diff.hunks[0]!.lines).map(({ left, right }) => [left?.text.trim(), right?.text.trim()]);
  expect(rows).toEqual([
    ["export function add(a: number, b: number) {", "export function add(a: number, b: number) {"],
    ["return a - b;", "return a + b;"],
    [undefined, "// done"],
    ["}", "}"],
    ["const gone = 1;", undefined],
    ["const kept = 2;", "const kept = 2;"],
  ]);
});

test("file addresses use the actual paths for quoted deletions, binary files and renames", () => {
  const face = "😀";
  const files = parseDiff(String.raw`diff --git "a/a/old\t${face}.tsx" "b/a/old\t${face}.tsx"
deleted file mode 100644
--- "a/a/old\t${face}.tsx"
+++ /dev/null
@@ -1 +0,0 @@
-old
diff --git "a/a/binary\tname" "b/a/binary\tname"
Binary files "a/a/binary\tname" and "b/a/binary\tname" differ
diff --git a/a/old.ts b/b/new.ts
similarity index 100%
rename from a/old.ts
rename to b/new.ts
`);
  expect(files.map((file) => file.path)).toEqual(["a/old\t😀.tsx", "a/binary\tname", "b/new.ts"]);
  expect(files[2]!.oldPath).toBe("a/old.ts");
});
