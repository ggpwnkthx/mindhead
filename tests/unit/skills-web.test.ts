import { expect, test } from "bun:test";
import { toBase64 } from "../../src/web/base64.ts";
import { addSkillFiles, changeSkillFile, composeSkill, fileText, folderSkill, keepLineEnds, parseSkill, removeSkillFile, setSkillProject, sizeOf, sizeText, SKILL_MD, type SkillFile, skillFileProblems, skillFiles, skillName, skillPut, skillTotals, textData } from "../../src/web/skills-data.ts";

const b64 = (text: string) => Buffer.from(text).toString("base64");
const raw = (...bytes: number[]) => toBase64(Uint8Array.from(bytes));
const filled = (size: number) => ({ path: "blob.bin", data: Buffer.alloc(size).toString("base64"), exec: false });
const md = "---\nname: notes\ndescription: Take notes.\n---\n# Notes\n";

const fields = (text: string) => Bun.YAML.parse(parseSkill(text, { id: "", description: "" }).yaml);

test("writing a skill quotes its name and description without touching the instructions", () => {
  const draft = { name: "007", description: `When a task says "ready": #go\nThen check café.`, body: "\n# Work\n\n---\n\nOne more thing.\n" };
  const text = composeSkill(draft);
  expect(fields(text)).toEqual({ name: draft.name, description: draft.description });
  const parsed = parseSkill(text, { id: draft.name, description: draft.description });
  expect(parsed).toMatchObject(draft);
  expect(composeSkill(parsed, parsed)).toBe(text);
  expect(() => parseSkill(`not frontmatter\n${text}`, { id: draft.name, description: draft.description })).toThrow("start SKILL.md");
});

test("editing a folder keeps its other frontmatter and separates the body at the first closing line", () => {
  const text = "\uFEFF---\r\nname: demo\r\ndescription: >-\r\n  when the task\r\n  needs a demo\r\nmetadata:\r\n  description: leave this alone\r\n---\r\n\r\n# Demo\r\n---\r\n";
  const source = parseSkill(text, { id: "demo", description: "when the task needs a demo" });
  expect(source.body).toBe("\r\n# Demo\r\n---\r\n");
  expect(composeSkill({ ...source, body: "New instructions" }, source)).toBe(text.replace(source.body, "New instructions"));
  const edited = composeSkill({ ...source, description: "say: hello", body: "New instructions" }, source);
  expect(fields(edited)).toEqual({ name: "demo", description: "say: hello", metadata: { description: "leave this alone" } });
  expect(edited).toContain("metadata:\r\n  description: leave this alone\r\n");
});

test("a description can change in flow style or when written below its key", () => {
  for (const yaml of ["{name: demo, 'description': before}", "name: demo\ndescription:\n  before"]) {
    const source = parseSkill(`---\n${yaml}\n---`, { id: "demo", description: "before" });
    const edited = composeSkill({ ...source, description: "after", body: "Go." }, source);
    expect(fields(edited)).toEqual({ name: "demo", description: "after" });
    expect(edited.endsWith("---\nGo.")).toBe(true);
  }
});

test("a folder's name is read from the name line of its frontmatter, and only from there", () => {
  expect(skillName("---\nname: review-changes\ndescription: Review.\n---\n# Review\n")).toBe("review-changes");
  expect(skillName("---\nname:\treview-changes\ndescription: Review.\n---")).toBe("review-changes");
  expect(skillName("\uFEFF---\r\nname: \"review-changes\"  # what the folder was called\r\ndescription: >-\r\n  when the task\r\n  needs it\r\nmetadata:\r\n  name: not this one\r\n---\r\n")).toBe("review-changes");
  expect(skillName("---\n'name': '007'\ndescription: Plain names that YAML reads as numbers.\n---\n")).toBe("007");
  for (const text of [
    "", "# Notes\nname: notes\n", "---\nname: notes", "not frontmatter\n---\nname: notes\n---\n",
    "---\ndescription: Take notes.\n---\nname: notes\n", "---\n  name: indented\ndescription: x\n---\n", "---\nname:\n  notes\n---\n",
    "---\nname: two words\n---\n", "---\nname: \"unclosed\n---\n", "---\nname:\n---\n", "---\nname: notes\n",
  ]) expect(skillName(text)).toBeUndefined();
});

const file = (path: string, data?: number[]) => ({ webkitRelativePath: path, arrayBuffer: async () => {
  if (!data) throw new Error(`tried to read ${path}`);
  return Uint8Array.from(data).buffer;
} });

test("a folder upload keeps binary bytes and relative paths but not noisy files", async () => {
  const chosen = [file("picked/SKILL.md", [42]), file("picked/references/icon.bin", [0, 127, 128, 255]), file("picked/.git/index"), file("picked/scripts/node_modules/dep/index.js"), file("picked/docs/.DS_Store"), file("picked/empty", [])];
  const list = Object.assign({ length: chosen.length }, Object.fromEntries(chosen.entries()));
  expect(await folderSkill(list)).toEqual({ files: { "SKILL.md": "Kg==", "references/icon.bin": "AH+A/w==", empty: "" }, exec: [] });
});

test("a folder upload needs one root with SKILL.md at its top", async () => {
  await expect(folderSkill([])).rejects.toThrow("choose a folder with SKILL.md at its top");
  await expect(folderSkill([file("picked/nested/SKILL.md")])).rejects.toThrow("choose a folder with SKILL.md at its top");
  await expect(folderSkill([file("picked/SKILL.md"), file("other/file")])).rejects.toThrow("choose one folder");
});

test("what skill.get gives comes back to skill.put with nothing lost", () => {
  const content = { "references/api.md": b64("# API\n"), "scripts/check.sh": b64("#!/bin/sh\n"), "logo.png": raw(0x89, 0x50, 0x4e, 0x47), [SKILL_MD]: b64(md) };
  expect(skillPut(skillFiles({ content, exec: ["scripts/check.sh"] }), md)).toEqual({ files: content, exec: ["scripts/check.sh"] });
  // An exec list that is out of order and has a repeat is the same set of files.
  expect(skillPut(skillFiles({ content, exec: ["scripts/check.sh", "logo.png", "scripts/check.sh"] }), md).exec).toEqual(["logo.png", "scripts/check.sh"]);
  expect(skillFiles({ content: { [SKILL_MD]: b64(md) }, exec: [] })).toEqual([]);
  expect(skillPut([], md)).toEqual({ files: { [SKILL_MD]: b64(md) }, exec: [] });
});

const two: [SkillFile, SkillFile] = [{ path: "check.sh", data: b64("#!/bin/sh\n"), exec: true }, { path: "api.md", data: b64("# API"), exec: false }];

test("renaming a file keeps what it holds and whether it can be run", () => {
  const renamed = changeSkillFile(two, 0, { path: "scripts/check.sh" });
  expect(renamed).toEqual([{ path: "scripts/check.sh", data: two[0].data, exec: true }, two[1]]);
  expect(skillPut(renamed, md).exec).toEqual(["scripts/check.sh"]);
  expect(two[0].path).toBe("check.sh");
  expect(changeSkillFile(two, 1, { exec: true })).toEqual([two[0], { ...two[1], exec: true }]);
});

test("removing a file takes it out of what is sent, the exec list with it", () => {
  expect(removeSkillFile(two, 0)).toEqual([two[1]]);
  expect(skillPut(removeSkillFile(two, 0), md)).toEqual({ files: { "api.md": two[1].data, [SKILL_MD]: b64(md) }, exec: [] });
  expect(skillPut(removeSkillFile(two, 1), md)).toEqual({ files: { "check.sh": two[0].data, [SKILL_MD]: b64(md) }, exec: ["check.sh"] });
});

test("adding a file under a path that is taken replaces that file, where it is and without its exec bit", () => {
  const added = addSkillFiles(two, [{ path: "check.sh", data: b64("new") }, { path: "notes.txt", data: b64("notes") }]);
  expect(added).toEqual({ files: [{ path: "check.sh", data: b64("new"), exec: false }, two[1], { path: "notes.txt", data: b64("notes"), exec: false }], replaced: ["check.sh"] });
  // Two picked under one name: the later one replaces the earlier one.
  expect(addSkillFiles([], [{ path: "a", data: "QQ==" }, { path: "a", data: "Qg==" }])).toEqual({ files: [{ path: "a", data: "Qg==", exec: false }], replaced: ["a"] });
  expect(addSkillFiles(two, [])).toEqual({ files: two, replaced: [] });
  expect(two[0].data).toBe(b64("#!/bin/sh\n"));
});

test("a path is refused in the server's words, and SKILL.md is not one of the files", () => {
  for (const path of ["", "/etc/passwd", "./file", "a//b", "a/", "x/../a", "..", "a\\b", "x\0y"]) {
    const why = `use a path inside the skill folder, not "${path}"`;
    expect(skillFileProblems([{ path, data: "", exec: false }])).toEqual([why]);
    expect(() => addSkillFiles([], [{ path, data: "" }])).toThrow(why);
  }
  const why = "SKILL.md is the instructions above, not one of the files";
  expect(skillFileProblems([{ path: SKILL_MD, data: "", exec: false }, { path: "scripts/SKILL.md", data: "", exec: false }])).toEqual([why, ""]);
  // Nothing is half added: the list stays as it was.
  expect(() => addSkillFiles(two, [{ path: "fine.md", data: "" }, { path: SKILL_MD, data: "" }])).toThrow(why);
  expect(two).toHaveLength(2);
  expect(skillFileProblems([{ path: "references/a b.md", data: "", exec: false }])).toEqual([""]);
});

test("a list is refused while two files share a path, or one is both a file and a folder", () => {
  const file = (path: string): SkillFile => ({ path, data: "", exec: false });
  expect(skillFileProblems([file("a.md"), file("scripts/check.sh"), file("references/api.md")])).toEqual(["", "", ""]);
  expect(skillFileProblems([file("a.md"), file("b.md"), file("a.md")])).toEqual(["two files are called a.md", "", "two files are called a.md"]);
  expect(skillFileProblems([file("scripts"), file("scripts/check.sh")])).toEqual(["use scripts as a file or a folder, not both", ""]);
  expect(skillFileProblems([file("scripts/check.sh"), file("scripts")])).toEqual(["", "use scripts as a file or a folder, not both"]);
});

test("the counts include SKILL.md, and a limit that is passed is named as the server names it", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `f${i}`, data: "", exec: false }));
  expect(skillTotals([], md)).toEqual({ files: 1, size: md.length, over: [] });
  expect(skillTotals([{ path: "a", data: toBase64(new Uint8Array(100)), exec: false }, { path: "b", data: toBase64(new Uint8Array(200)), exec: false }], "abc")).toEqual({ files: 3, size: 303, over: [] });
  expect(skillTotals(many(199), "")).toEqual({ files: 200, size: 0, over: [] });
  expect(skillTotals(many(200), "").over).toEqual(["keep a skill to 200 files or fewer"]);
  expect(skillTotals([filled(1024 * 1024)], "").over).toEqual([]);
  expect(skillTotals([filled(1024 * 1024 + 1)], "").over).toEqual(["keep blob.bin to 1 MB or less"]);
  expect(skillTotals([filled(1024 * 1024), filled(1024 * 1024), filled(1024 * 1024), filled(1024 * 1024)], "").over).toEqual([]);
  expect(skillTotals([filled(1024 * 1024), filled(1024 * 1024), filled(1024 * 1024), filled(1024 * 1024)], "x").over).toEqual(["keep a skill to 4 MB or less"]);
  expect(skillTotals([], "a".repeat(1024 * 1024 + 1)).over).toEqual(["keep SKILL.md to 1 MB or less"]);
});

test("only text can be edited here: valid UTF-8 without NUL bytes, up to 256 kB", () => {
  expect(fileText(b64("#!/bin/sh\necho 'café'\n"))).toBe("#!/bin/sh\necho 'café'\n");
  expect(fileText("")).toBe("");
  // A byte order mark stays in the text, so that opening a file doesn't change it.
  expect(fileText(raw(0xef, 0xbb, 0xbf, 0x61))).toBe("\uFEFFa");
  expect(fileText(raw(0x61, 0x00, 0x62))).toBeUndefined();
  expect(fileText(raw(0xc3, 0x28))).toBeUndefined();
  expect(fileText(raw(0x89, 0x50, 0x4e, 0x47))).toBeUndefined();
  const big = "a".repeat(256 * 1024);
  expect(sizeOf(b64(big))).toBe(256 * 1024);
  expect(fileText(b64(big))).toBe(big);
  expect(fileText(b64(`${big}a`))).toBeUndefined();
});

test("editing text keeps the file's own line ends, and sizes read as people expect", () => {
  const opened = fileText(b64("a\r\nb\r\n"))!;
  // The text area gives back what it shows: LF for every line end.
  const typed = opened.replace(/\r\n/g, "\n").replace("a", "A");
  const edited = changeSkillFile([{ path: "a.txt", data: textData(opened), exec: false }], 0, { data: textData(keepLineEnds(typed, opened)) });
  expect(edited[0]!.data).toBe(b64("A\r\nb\r\n"));
  expect(keepLineEnds("a\nb\n", "a\nb\n")).toBe("a\nb\n");
  // A file that mixes both is left as the text area gives it.
  expect(keepLineEnds("a\nb\n", "a\r\nb\n")).toBe("a\nb\n");
  expect([0, 1, 812, 1024, 41 * 1024, 1024 * 1024, 1_572_864].map(sizeText)).toEqual(["0 bytes", "1 byte", "812 bytes", "1 kB", "41 kB", "1.0 MB", "1.5 MB"]);
});

test("project toggles leave global skills alone and can leave a skill with nobody", () => {
  const projects = ["one", "two"];
  expect(setSkillProject("all", "one", false)).toBe("all");
  expect(setSkillProject("all", "one", true)).toBe("all");
  expect(setSkillProject(projects, "one", true)).toEqual(projects);
  expect(setSkillProject(projects, "three", true)).toEqual(["one", "two", "three"]);
  expect(setSkillProject(projects, "one", false)).toEqual(["two"]);
  expect(setSkillProject(["one"], "one", false)).toEqual([]);
  expect(setSkillProject([], "one", true)).toEqual(["one"]);
  expect(projects).toEqual(["one", "two"]);
});
