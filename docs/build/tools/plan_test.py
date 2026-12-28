#!/usr/bin/env python3
"""The test of the plan tool.

Usage: python3 docs/build/tools/plan_test.py

Part 1, `plan.py check`: it copies the frame and the example sprint file (m0-foundation/sprint-01.md)
to a temporary directory, changes one thing in the copy, runs `plan.py check <file>` there, and expects
the code of the error. The first case is the copy without a change: it must have 0 errors.
Part 2, warnings: a changed card gives a warning with its code, and the check still exits with 0.
Part 3, the commands of a build: `card`, `types`, `verify` (in a tree without `src/` and with source
files that the test writes), `question`, `next` with the preparation of a sprint, `prepare-done`.
Only the standard library. It changes no file of the plan.
"""
import os
import shutil
import subprocess
import sys
import tempfile

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(BUILD))
SPRINT = os.path.join("docs", "build", "m0-foundation", "sprint-01.md")
SPRINT2 = os.path.join("docs", "build", "m0-foundation", "sprint-02.md")
FRAME = ["roadmap.md", "names.md", "progress.md", "conventions.md", "milestones.md", "questions.md"]


def make_copy(tmp):
    build = os.path.join(tmp, "docs", "build")
    os.makedirs(os.path.join(build, "m0-foundation"))
    os.makedirs(os.path.join(build, "tools"))
    for name in FRAME:
        if os.path.exists(os.path.join(BUILD, name)):
            shutil.copy(os.path.join(BUILD, name), os.path.join(build, name))
    shutil.copy(os.path.join(BUILD, "tools", "plan.py"), os.path.join(build, "tools", "plan.py"))
    shutil.copy(os.path.join(ROOT, SPRINT), os.path.join(tmp, SPRINT))
    shutil.copy(os.path.join(ROOT, SPRINT2), os.path.join(tmp, SPRINT2))
    os.symlink(os.path.join(ROOT, "docs", "specs"), os.path.join(tmp, "docs", "specs"))


def run_plan(tmp, *args):
    out = subprocess.run([sys.executable, os.path.join(tmp, "docs", "build", "tools", "plan.py")] + list(args),
                         capture_output=True, text=True)
    return out.returncode, out.stdout + out.stderr


def run_check(tmp, *more):
    return run_plan(tmp, "check", os.path.join(tmp, SPRINT), *more)


def sub(old, new, count=1):
    def change(text):
        if text.count(old) < 1:
            raise AssertionError("the text to change is not in the example: %r" % old[:60])
        return text.replace(old, new, count)
    return change



# (name of the case, expected error code, change of the sprint file)
CASES = [
    ("a card without the line Gives", "field",
     sub("- Gives: none\n- Uses: none\n\n**Goal.** `bun run lint` refuses a format fault", "- Uses: none\n\n**Goal.** `bun run lint` refuses a format fault")),
    ("a card without the part Done when", "part",
     sub("**Done when**\n- [ ] `biome.json` has", "- [ ] `biome.json` has")),
    ("a dependency on a later card", "depends",
     sub("- Depends on: M0-S1-T02\n", "- Depends on: M0-S1-T09\n")),
    ("a requirement that the sprint does not have", "ids",
     sub("- Implements: TST-28, TST-29", "- Implements: TST-28, TST-29, ISO-1")),
    ("a small card with eight steps", "size",
     sub("- Size: medium\n- Depends on: M0-S1-T04", "- Size: small\n- Depends on: M0-S1-T04")),
    ("a step that is too long", "steps",
     sub("1. Run `bun --version` and write its output as the only line of `.bun-version`.",
         "1. Run `bun --version` and write its output as the only line of `.bun-version`. " + "Then read the file again. " * 20)),
    ("a Files entry that is not a path", "files-path",
     sub("- Files: create `biome.json`\n", "- Files: create `biome.json`; change the module that the lint names\n")),
    ("a Files entry that is a directory", "files-path",
     sub("- Files: create `biome.json`\n", "- Files: create `biome.json`; change `src/shared/`\n")),
    ("a file that is created two times", "files-twice",
     sub("- Files: create `biome.json`\n", "- Files: create `biome.json`; create `tsconfig.json`\n")),
    ("a file that is changed before a card creates it", "files-nocreate",
     sub("- Files: create `biome.json`\n", "- Files: create `biome.json`; change `scripts/trace.ts`\n")),
    ("a step that names a file outside Files", "files-missing",
     sub("4. Run `bun run format`, then `bun run lint`.", "4. Add one line to `src/cli/other.ts`. Run `bun run format`, then `bun run lint`.")),
    ("a Gives entry without a signature", "names-form",
     sub("  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string`\n  - `tsconfig.json`", "  - `PRODUCT_VERSION` in `src/shared/version.ts`\n  - `tsconfig.json`")),
    ("a Gives entry for a file that Files does not have", "gives-file",
     sub("  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string`\n  - `tsconfig.json`", "  - `PRODUCT_VERSION` in `src/shared/versions.ts`: `const PRODUCT_VERSION: string`\n  - `tsconfig.json`")),
    ("a name that two cards give in two files", "gives-twice",
     sub("  - `setUpIsolation` in `src/testing/isolation.ts`: `setUpIsolation(): string`", "  - `setUpIsolation` in `src/testing/isolation.ts`: `setUpIsolation(): string`\n  - `PRODUCT_VERSION` in `src/testing/isolation.ts`: `const PRODUCT_VERSION: string`")),
    ("a shared name with a signature that names.md does not have", "names-md",
     sub("`class TestClock implements Clock { constructor(start: number); advance(ms: number): void }`", "`class TestClock implements Clock { advance(ms: number): void }`")),
    ("a Uses entry of a card that does not exist", "uses-card",
     sub("Finding[]` (M0-S1-T10)\n  - `package.json`", "Finding[]` (M0-S1-T19)\n  - `package.json`")),
    ("a Uses entry of a card that is not in Depends on", "uses-order",
    
     sub("- Uses:\n  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)",
         "- Uses:\n  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)\n  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)")),
    ("a Uses entry without a Gives entry in that card", "uses-nogive",
     sub("Finding[]` (M0-S1-T10)\n  - `package.json`", "Finding[]` (M0-S1-T12)\n  - `package.json`")),
    ("a Uses entry with a different signature", "uses-sig",
     sub("  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)\n  - `package.json`",
         "  - `checkSource` in `scripts/check-rules.ts`: `checkSource(text: string): Finding[]` (M0-S1-T10)\n  - `package.json`")),
    ("a step that uses a given name without a Uses entry", "uses-missing",
     sub("  - `makeDirectories` in `src/controller/installation/directories.ts`: `makeDirectories(dirs: MindheadDirectories): Promise<Outcome<MindheadDirectories, \"not_a_directory\" | \"no_permission\">>` (M0-S1-T12)\n", "")),
    ("a test without an exact file", "tests-file",
     sub("| `TST-29: an unchecked index access fails the type check` | same |", "| `TST-29: an unchecked index access fails the type check` | the test file |")),
    ("a test name with a requirement outside Implements and Secondary", "tests-ids",
     sub("| `TST-29: a method without override fails the type check`", "| `TST-29 ISO-7: a method without override fails the type check`")),
    ("a requirement of Implements without a test", "tests-ids",
    
     sub("- Implements: TST-46\n", "- Implements: TST-46, TST-1\n")),
    ("an assertion that is not exact", "tests-vague",
     sub("| The output for `override.ts` contains `TS4114`. |", "| The check works correctly for `override.ts`. |")),
    ("a count of tests that differs from the table", "tests-count",
     sub("Expected: exit code 0; `5 pass`, `0 fail`.", "Expected: exit code 0; `4 pass`, `0 fail`.")),
    ("a command without an expected result", "acceptance",
     sub("Expected: `2 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M0-S1 DEMO PASSED`; exit code 0.",
         "Expected: `2 pass`, `0 fail`; exit code 0.")),
    ("an Acceptance that does not end with the check", "acceptance",
     sub("bun test scripts/workflows.test.ts\nbun scripts/dev/demo-m0-s1.ts\nbun run check\n", "bun run check\nbun test scripts/workflows.test.ts\nbun scripts/dev/demo-m0-s1.ts\n")),
    ("a requirement of the sprint that no card implements", "coverage",
    
     sub("- Implements: TST-46\n", "- Implements: none\n")),
    ("a header that differs from roadmap.md", "head",
     sub("Requirements: INS 7-10; TST 1-9, 28-29, 36-37, 46", "Requirements: INS 7-10; TST 1-9, 28-29, 36-37")),
    ("a Carried row with a target that is not a later sprint", "carried",
     sub("| M1-S5 |\n", "| M0-S1 |\n")),
    ("a Gives entry that extends a type in free text", "gives-extends",
     sub("`const PRODUCT_VERSION: string`", "`const PRODUCT_VERSION: string (and the fields of M0-S1-T01)`", 99)),
    ("a Gives entry that adds to a card which does not give the name", "gives-extends",
     sub("`const PRODUCT_VERSION: string`", "`const PRODUCT_VERSION: string // adds to M0-S1-T01`", 99)),
    ("a card of more than 80 lines", "lines",
     sub("**Common mistakes.** Do not switch off a recommended rule to make a file pass. Correct the file.",
         "**Common mistakes.** Do not switch off a recommended rule to make a file pass. Correct the file." + "\nOne more line." * 60)),
]


USES_OLD = "  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)\n  - `package.json`"

# (name of the case, expected warning code, change of the sprint file). `!code` means: no warning with this code.
# In each case the check must exit with 0: a warning is not an error.
WARNING_CASES = [
    ("a placeholder in the table Tests", "test-placeholder",
     sub("| The output for `override.ts` contains `TS4114`. |", "| The output for `override.ts` contains `<the message>`. |")),
    ("a loose verb without an exact text", "test-loose",
     sub("| The output for `override.ts` contains `TS4114`. |", "| The output for override.ts tells the cause. |")),
    ("a loose verb with its exact text is no warning", "!test-loose",
     sub("| The output for `override.ts` contains `TS4114`. |", "| The output for `override.ts` shows `TS4114`. |")),
    ("a placeholder for a value of the run is no warning", "!test-placeholder",
     sub("| The output for `override.ts` contains `TS4114`. |", "| The output for `override.ts` contains `<path>` and `<name of the workspace>`. |")),
    ("a failure without the text of its message", "failure-text",
     sub("4. Run `bun run format`, then `bun run lint`.", "4. An empty file gives `failure(\"empty\", ...)`. Run `bun run format`, then `bun run lint`.")),
    ("a failure with the text of its message is no warning", "!failure-text",
     sub("4. Run `bun run format`, then `bun run lint`.", "4. An empty file gives `failure(\"empty\", \"The file is empty.\")`. Run `bun run format`, then `bun run lint`.")),
    ("a Uses entry that a preparation took from the source", "!",
     sub(USES_OLD, USES_OLD.replace("path: string, text: string", "text: string").replace("(M0-S1-T10)", "(M0-S1-T10, source)"))),
]

CHECK_RULES = """import { readFileSync } from "node:fs";

export type Finding = { path: string; line: number; rule: string; message: string };

export function checkSource(%s): Finding[] {
  return [];
}
"""
DIRECTORIES = """export type MindheadDirectories = {
  config: string;
  state: string;
  %s
  controlSockets: string;
};

export async function makeDirectories(
  dirs: MindheadDirectories,
): Promise<MindheadDirectories> {
  return dirs;
}
%s"""
RESOLVE = """
export function resolveDirectories(
  env: Record<string, string | undefined>,
  homeDir: string,
  tmpDir: string,
  userId: number,
): MindheadDirectories {
  throw new Error("x");
}
"""


COUNT = [0]


def write(tmp, path, text):
    full = os.path.join(tmp, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(text)


def expect(results, name, ok, out):
    COUNT[0] += 1
    if ok:
        print("ok    %s" % name)
    else:
        results.append(name)
        print("FAIL  %s:" % name)
        print("\n".join("      " + line for line in out.splitlines()[:60]))


def build_cases(tmp):
    """Part 3. Returns the names of the failed cases."""
    bad = []
    rules, dirs = "scripts/check-rules.ts", "src/controller/installation/directories.ts"

    code, out = run_plan(tmp, "card", "M0-S1-T14")
    expect(bad, "card prints the types inside the signatures, with file and giving card",
           code == 0 and "Types of these signatures" in out
           and "MindheadDirectories  in %s  (made by M0-S1-T12)" % dirs in out
           and out.count("type MindheadDirectories = {") == 1, out)

    code, out = run_plan(tmp, "types")
    expect(bad, "types prints the count of each milestone", code == 0 and "M0: " in out and "All: " in out, out)

    code, out = run_plan(tmp, "verify", "M0-S1-T14")
    expect(bad, "verify of a card in a tree without src/: each entry is absent, no crash",
           code == 0 and "Traceback" not in out and "no directory src/ yet" in out
           and "0 FOUND" in out and "ABSENT FILE makeDirectories" in out, out)
    code, out = run_plan(tmp, "verify", "M0-S1")
    expect(bad, "verify of a sprint in a tree without src/",
           code == 0 and "Traceback" not in out and "M0-S1: " in out and "0 FOUND, 0 DIFFERENT" in out, out)

    write(tmp, rules, CHECK_RULES % "path: string, text: string")
    write(tmp, dirs, DIRECTORIES % ("data: string;", RESOLVE))
    write(tmp, "package.json", "{}\n")
    code, out = run_plan(tmp, "verify", "M0-S1-T14")
    expect(bad, "verify: FOUND with the declaration lines of a function over more than one line, and of a file",
           code == 0 and "FOUND       makeDirectories" in out and "dirs: MindheadDirectories," in out
           and "FOUND       resolveDirectories" in out and "FOUND       package.json" in out
           and "ABSENT FILE .bun-version" in out and "\nDIFFERENT" not in out, out)
    expect(bad, "verify: the type inside a signature is found in the source, with its lines",
           "FOUND       MindheadDirectories  %s  (M0-S1-T12)" % dirs in out and "controlSockets: string;" in out, out)

    write(tmp, rules, CHECK_RULES % "path: string, text: string, strict: boolean")
    write(tmp, dirs, DIRECTORIES % ("", ""))
    code, out = run_plan(tmp, "verify", "M0-S1-T14")
    expect(bad, "verify: DIFFERENT for a parameter list that differs, and the file wins",
           code == 0 and "DIFFERENT   checkSource" in out and "(path, text, strict)" in out and "The file wins" in out, out)
    expect(bad, "verify: ABSENT NAME for a name that the file does not export",
           "ABSENT NAME resolveDirectories" in out and "M0-S1-T12 is done and must give it" not in out
           and "progress.md does not record M0-S1-T12 as done" in out, out)
    expect(bad, "verify: DIFFERENT for a member that the file does not have",
           "DIFFERENT   MindheadDirectories" in out and "members in the card that the file does not have: data" in out, out)

    progress = os.path.join(tmp, "docs", "build", "progress.md")
    before = open(progress, encoding="utf-8").read()
    with open(progress, "a", encoding="utf-8") as f:
        f.write("2030-01-01 M0-S1-T12 done\n")
    code, out = run_plan(tmp, "verify", "M0-S1-T14")
    expect(bad, "verify: an absent name of a card that progress.md records as done is a fault",
           "M0-S1-T12 is done and must give it: stop and write a question" in out, out)
    code, out = run_plan(tmp, "verify", "M0-S2")
    expect(bad, "verify: an earlier sprint without a record is no fault",
           "M0-S1-T09 is done and must" not in out and "does not record M0-S1-" in out, out)
    with open(progress, "w", encoding="utf-8") as f:
        f.write(before)

    write(tmp, rules, (CHECK_RULES % "path: string, text: string").replace("export function", "function"))
    code, out = run_plan(tmp, "verify", "M0-S1-T14")
    expect(bad, "verify: a declaration without export is ABSENT NAME",
           "ABSENT NAME checkSource" in out and "without `export`" in out, out)
    write(tmp, rules, CHECK_RULES % "path: string, text: string")
    code, out = run_plan(tmp, "verify", "M0-S1")
    expect(bad, "verify of a sprint: the short form with the counts",
           code == 0 and "== M0-S1-T14" in out and "FOUND       checkSource" not in out
           and "ABSENT NAME resolveDirectories" in out and " FOUND, " in out and "== M0-S1-T01" not in out, out)

    code, out = run_plan(tmp, "question", "M0-S1-T02", "The", "limit", "is", "not", "given")
    code2, out2 = run_plan(tmp, "question", "M0-S1", "The check fails")
    text = open(os.path.join(tmp, "docs", "build", "questions.md"), encoding="utf-8").read()
    expect(bad, "question adds numbered entries to questions.md",
           code == 0 and out.startswith("Q-1\n") and out2.startswith("Q-2\n")
           and "## Q-1 The limit is not given\n" in text and "- Task: M0-S1\n" in text and "(none)" not in text, out + out2)

    # the preparation of a sprint
    progress = os.path.join(tmp, "docs", "build", "progress.md")
    code, out = run_plan(tmp, "next")
    expect(bad, "next: the first sprint has no preparation", out.startswith("TASK M0-S1-T01 "), out)
    text = open(progress, encoding="utf-8").read()
    with open(progress, "w", encoding="utf-8") as f:
        f.write(text.replace("- [ ] M0-S1 ", "- [x] M0-S1 "))
    code, out = run_plan(tmp, "next")
    expect(bad, "next: PREPARE before the first card of the second sprint", out.startswith("PREPARE M0-S2 "), out)
    sprint2 = os.path.join(tmp, SPRINT2)
    original = open(sprint2, encoding="utf-8").read()
    with open(sprint2, "w", encoding="utf-8") as f:
        f.write(original.replace("- Size: small", "- Size: large", 1))
    code, out = run_plan(tmp, "prepare-done", "M0-S2")
    code2, out2 = run_plan(tmp, "next")
    expect(bad, "prepare-done refuses a sprint file that does not pass the check",
           code == 2 and "errors after the preparation" in out and out2.startswith("PREPARE M0-S2 "), out + out2)
    with open(sprint2, "w", encoding="utf-8") as f:
        f.write(original)
    code, out = run_plan(tmp, "prepare-done", "M0-S2")
    code2, out2 = run_plan(tmp, "next")
    code3, out3 = run_plan(tmp, "prepare-done", "M0-S2")
    expect(bad, "prepare-done records the preparation, and next gives the first card",
           code == 0 and out.startswith("OK M0-S2 prepared") and out2.startswith("TASK M0-S2-T01 ")
           and "M0-S2 prepared" in open(progress, encoding="utf-8").read() and code3 == 2, out + out2 + out3)
    return bad


def main():
    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        make_copy(tmp)
        path = os.path.join(tmp, SPRINT)
        original = open(path, encoding="utf-8").read()
        code, out = run_check(tmp)
        if code != 0 or "0 errors" not in out:
            print("FAIL  the example without a change must have 0 errors")
            print(out)
            return 1
        print("ok    the example without a change has 0 errors")
        for name, want, change in CASES:
            try:
                changed = change(original)
            except AssertionError as e:
                print("FAIL  %s: %s" % (name, e))
                failed += 1
                continue
            with open(path, "w", encoding="utf-8") as f:
                f.write(changed)
            code, out = run_check(tmp)
            if code == 1 and "[%s]" % want in out:
                print("ok    %-70s [%s]" % (name, want))
            else:
                failed += 1
                print("FAIL  %s: expected [%s], got exit code %d and:" % (name, want, code))
                print("\n".join("      " + line for line in out.splitlines()[:12]))
        for name, want, change in WARNING_CASES:
            with open(path, "w", encoding="utf-8") as f:
                f.write(change(original))
            code, out = run_check(tmp, "--warnings")
            if want.startswith("!"):
                good = code == 0 and "0 errors" in out and "WARNING [%s" % want[1:] not in (out if want != "!" else out.replace("WARNING [test-placeholder]", "").replace("WARNING [failure-text]", ""))
            else:
                good = code == 0 and "0 errors" in out and "WARNING [%s]" % want in out
            if good:
                print("ok    %-70s %s" % (name, "no warning" if want.startswith("!") else "warning [%s]" % want))
            else:
                failed += 1
                print("FAIL  %s: expected exit code 0 and %s, got exit code %d and:" % (name, want or "no warning", code))
                print("\n".join("      " + line for line in out.splitlines()[:12]))
        with open(path, "w", encoding="utf-8") as f:
            f.write(original)
        bad = build_cases(tmp)
        failed += len(bad)
    print("%d cases, %d failed" % (len(CASES) + 1 + len(WARNING_CASES) + COUNT[0], failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
