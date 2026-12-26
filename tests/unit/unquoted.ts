import { expect } from "bun:test";

/** What is left of a message without what is quoted, read as Markdown does: a fence ends at one that is as long. */
export function unquoted(text: string): string {
  const out: string[] = [];
  let fence = "";
  for (const line of text.split("\n")) {
    const marks = /^(`{3,})(\w*)$/.exec(line);
    if (!fence && marks) fence = marks[1]!;
    else if (fence) { if (marks && !marks[2] && marks[1]!.length >= fence.length) fence = ""; }
    else out.push(line.replace(/(?<!`)(`+)(?!`)(.*?)(?<!`)\1(?!`)/g, ""));
  }
  expect(fence).toBe("");
  return out.join("\n");
}
