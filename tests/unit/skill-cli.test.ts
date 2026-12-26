/** What `mindhead skill add` reads from a folder on this machine. */

import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSkill } from "../../src/cli/skills.ts";

const home = mkdtempSync(join(tmpdir(), "mindhead-skill-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));

const write = (path: string, text: string, mode?: number) => {
  mkdirSync(join(home, path, ".."), { recursive: true });
  writeFileSync(join(home, path), text);
  if (mode) chmodSync(join(home, path), mode);
};
const text = (files: Record<string, string>, path: string) => Buffer.from(files[path]!, "base64").toString();

test("a folder is read by the paths below it, and what can be run is named", () => {
  write("notes/SKILL.md", "---\nname: notes\ndescription: Take notes.\n---\n");
  write("notes/references/a b.md", "see this");
  write("notes/bin/run", "#!/bin/sh\n", 0o755);
  write("notes/bin/keep", "plain");
  write("notes/.DS_Store", "junk");
  write("notes/.git/config", "junk");
  write("notes/node_modules/left-pad/index.js", "junk");
  mkdirSync(join(home, "notes/empty"), { recursive: true });
  const { files, exec } = readSkill(join(home, "notes"));
  expect(new Set(Object.keys(files))).toEqual(new Set(["SKILL.md", "bin/keep", "bin/run", "references/a b.md"]));
  expect(text(files, "references/a b.md")).toBe("see this");
  expect(text(files, "SKILL.md")).toContain("name: notes");
  expect(exec).toEqual(["bin/run"]);
});

test("one SKILL.md is a skill of one file", () => {
  write("single/SKILL.md", "# One");
  const expected = { files: { "SKILL.md": Buffer.from("# One").toString("base64") }, exec: [] };
  expect(readSkill(join(home, "single/SKILL.md"))).toEqual(expected);
  // A link to the top-level folder is taken as the folder.
  symlinkSync(join(home, "single"), join(home, "linked"));
  expect(readSkill(join(home, "linked"))).toEqual(expected);
});

test("what is missing or linked is said, and says what to do", () => {
  write("bare/notes.md", "no entry");
  expect(() => readSkill(join(home, "bare"))).toThrow("put a SKILL.md at the top");
  expect(() => readSkill(join(home, "bare/notes.md"))).toThrow("name the SKILL.md itself");
  expect(() => readSkill(join(home, "nowhere"))).toThrow("there is no");
  write("linked-in/SKILL.md", "# Notes");
  write("linked-in/elsewhere/target", "over there");
  symlinkSync(join(home, "linked-in/elsewhere/target"), join(home, "linked-in/target"));
  expect(() => readSkill(join(home, "linked-in"))).toThrow("copy target into the folder instead of linking to it");
});
