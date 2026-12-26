/**
 * The harnesses' status lines, read from what they really drew: Claude Code
 * 2.1.358, Codex 0.180.0, Gemini CLI 0.74.1, Qwen Code 0.32.0, Pi 1.12.0, Copilot
 * CLI 1.0.129, OpenCode 1.19.6 and Crush 1.2.1, each with a made-up model that
 * runs one command and then writes. Only the paths in the screens were changed.
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { hasStatusLine, MAX_STATUS, statusLine } from "../../src/guest/status-line.ts";

const screens = (harness: string): Record<string, string> => Object.fromEntries(readFileSync(new URL(`../fixtures/screens/${harness}.txt`, import.meta.url), "utf8").split(/^#{8} /m).slice(1).map((part) => [part.slice(0, part.indexOf("\n")), part.slice(part.indexOf("\n") + 1)]));
const read = (harness: string) => Object.fromEntries(Object.entries(screens(harness)).map(([name, screen]) => [name, statusLine(harness, screen)]));

test("Claude Code: its spinner's word with the time and the tokens, and nothing once the turn is over", () => {
  expect(read("claude")).toEqual({ working: "Orbiting… (1m 1s · ↓ 461 tokens)", command: "Grooving… (7s · ↓ 38 tokens)", begins: "Orbiting…", narrow: "Orbiting… (1m 14s · ↓ 511 tokens)", idle: undefined });
});

test("Claude Code: the todo it is at, with the list under it, and an older version's key left out", () => {
  const { working } = screens("claude");
  const todo = working!.replace(/^. Orbiting….*$/m, "✶ Fixing the parser… (2m 10s · ↓ 3.1k tokens · esc to interrupt)\n  ⎿  ☒ Read the parser\n     ☐ Fix the parser");
  expect(statusLine("claude", todo)).toBe("Fixing the parser… (2m 10s · ↓ 3.1k tokens)");
});

test("Codex: what it is at with the time, from above its box, and nothing while it writes or is done", () => {
  expect(read("codex")).toEqual({ command: "Working (8s)", thinking: "I look at it. (8s)", answering: undefined, idle: undefined });
  const { command } = screens("codex");
  expect(statusLine("codex", command!.replace("(8s", "(1m 02s"))).toBe("Working (1m 02s)");
  expect(statusLine("codex", command!.replace("\n› Ask Codex", "\n• Queued follow-up inputs\n  ↳ Then the lexer\n\n› Ask Codex"))).toBe("Working (8s)");
});

test("Gemini, Qwen Code, Pi and Copilot: their own lines, without keys and tips", () => {
  expect(read("gemini")).toEqual({ working: "Thinking... (1m 1s)", command: expect.stringMatching(/^Thinking\.\.\. \(\d+s\)$/), idle: undefined });
  expect(statusLine("gemini", screens("gemini").working!.replace("Thinking...", "Reading the Parser"))).toBe("Reading the Parser (1m 1s)");
  expect(read("qwen")).toEqual({ working: "Working (16s · ↓ 47 tokens)", tip: expect.stringMatching(/^Working \(1m \d+s · ↓ \d+ tokens\)$/), idle: undefined });
  expect(read("pi")).toEqual({ working: "Working", idle: undefined });
  expect(read("copilot")).toEqual({ working: "Working", begins: "Working", idle: undefined });
});

test("harnesses without a line that says something have none, and neither has one nobody knows", () => {
  for (const id of ["opencode", "crush"]) {
    expect(hasStatusLine(id)).toBe(false);
    for (const screen of Object.values(screens(id))) expect(statusLine(id, screen)).toBeUndefined();
  }
  expect(statusLine("bash", screens("claude").working!)).toBeUndefined();
  expect(statusLine("constructor", "x")).toBeUndefined();
});

test("what looks like a status line in the conversation isn't one", () => {
  const { idle } = screens("claude");
  // What a tool put out, and what the agent said, further up on the same screen.
  expect(statusLine("claude", idle!.replace("● I will", "✽ Orbiting… (9s)\n● I will"))).toBeUndefined();
  const done = screens("codex").idle!;
  expect(statusLine("codex", done.replace("• I will", "• Working (3s • esc to interrupt)\n\n• I will"))).toBeUndefined();
  expect(statusLine("claude", "")).toBeUndefined();
});

test("it is plain text of a bounded length", () => {
  const { working } = screens("claude");
  const said = statusLine("claude", working!.replace("Orbiting", `Fix\x1b[31m \u202eit\x07 ${"x".repeat(500)}`))!;
  expect(said).toHaveLength(MAX_STATUS);
  expect(said).toStartWith("Fix[31m it xxx");
});
