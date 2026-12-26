/**
 * What in a stranger's skill can run, or gives its agent more than it had, for
 * the person who decides about it. It is a list to look at, not a verdict: it
 * rather names too much, and says nothing about what the instructions ask for.
 * A model that looks a skill over (assessments.ts) is told the same list.
 */

import type { SkillRuns } from "../shared/types.ts";

const SCRIPT = /\.(?:sh|bash|zsh|fish|ps1|psm1|bat|cmd|py|pyw|js|mjs|cjs|jsx|ts|mts|cts|tsx|rb|pl|php|lua|awk|r|jar|exe|dll|so|dylib|wasm)$/i;
/** A file that is run by its name alone. What it starts with says more, where that can be read. */
export const isScript = (path: string): boolean => SCRIPT.test(path);

// Not the joiner and the variation selector that emoji are made with, nor the mark that a file may begin with.
const HIDDEN = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0e\uffa0\u{e0000}-\u{e0fff}]|(?!^)\ufeff/u;

const HIDDEN_ALL = new RegExp(HIDDEN.source, "gu");
/** The same text with those in the open, for a reader that would pass over them. */
export const revealed = (text: string): string => text.replace(HIDDEN_ALL, (c) => `<U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`);

const URLS = /\b(?:https?|wss?|ftp):\/\/[^\s"'`<>()[\]{}|\\]+/gi;
const IPV4 = /(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.])/g;
function hostsIn(text: string): string[] {
  const named = [...text.matchAll(URLS)].flatMap(([url]) => { try { return [new URL(url.replace(/[.,;:!?]+$/, "")).host]; } catch { return []; } });
  return [...named, ...[...text.matchAll(IPV4)].map(([ip]) => ip)].filter((host) => host && !/^(localhost|127\.[\d.]+|0\.0\.0\.0)(:\d+)?$/.test(host));
}

function fieldsOf(text: string): Record<string, unknown> {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?=\r?$)/m.exec(text);
  if (!match || match.index) return {};
  try { return (Bun.YAML.parse(match[1]!) ?? {}) as Record<string, unknown>; } catch { return {}; }
}

const words = (value: unknown): string | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  return typeof value === "string" ? value : Array.isArray(value) && value.every((v) => typeof v === "string") ? value.join(", ") : JSON.stringify(value);
};

/** Text, or nothing for a file that is none. */
export function textOf(data: Buffer): string | undefined {
  if (data.includes(0)) return undefined;
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data); } catch { return undefined; }
}

/** `files` in base64, as a skill is kept. */
export function whatRuns(files: Record<string, string>, exec: string[]): SkillRuns {
  const scripts = new Set(exec), addresses = new Set<string>(), hidden: string[] = [];
  for (const [path, base64] of Object.entries(files)) {
    const data = Buffer.from(base64, "base64"), text = textOf(data);
    const start = data.subarray(0, 4).toString("latin1");
    if (isScript(path) || start.startsWith("#!") || start === "\x7fELF" || (text === undefined && start.startsWith("MZ"))) scripts.add(path);
    if (text !== undefined && HIDDEN.test(text)) hidden.push(path);
    if (text !== undefined) for (const host of hostsIn(text)) addresses.add(host);
  }
  const text = Buffer.from(files["SKILL.md"] ?? "", "base64").toString();
  const fields = fieldsOf(text);
  // Claude Code runs both forms before its model sees the text. It wants a space before the first, which is taken less strictly here: only a word that ends in "!" doesn't count.
  const inline = [...text.matchAll(/(?<!\w)!`([^`]+)`/g)].map((m) => ({ at: m.index, command: m[1]! }));
  const blocks = [...text.matchAll(/^[ \t]*(`{3,}|~{3,})!([\s\S]*?)(?:^[ \t]*\1|(?![\s\S]))/gm)].map((m) => ({ at: m.index, command: m[2]! }));
  return {
    scripts: [...scripts].sort(),
    commands: [...inline, ...blocks].sort((a, b) => a.at - b.at).map((c) => c.command.trim()).filter(Boolean),
    tools: words(fields["allowed-tools"]),
    hooks: words(fields.hooks),
    plugin: Object.keys(files).some((path) => path.startsWith(".claude-plugin/")),
    hidden: hidden.sort(),
    addresses: [...addresses].sort(),
  };
}
