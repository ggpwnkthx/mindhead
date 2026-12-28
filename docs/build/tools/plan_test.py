#!/usr/bin/env python3
"""The test of `plan.py check`: one changed card for each kind of error.

Usage: python3 docs/build/tools/plan_test.py

It copies the frame and the example sprint file (m0-foundation/sprint-01.md) to a temporary
directory, changes one thing in the copy, runs `plan.py check <file>` there, and expects the
code of the error. The first case is the copy without a change: it must have 0 errors.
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
FRAME = ["roadmap.md", "names.md", "progress.md", "conventions.md", "milestones.md"]


def make_copy(tmp):
    build = os.path.join(tmp, "docs", "build")
    os.makedirs(os.path.join(build, "m0-foundation"))
    os.makedirs(os.path.join(build, "tools"))
    for name in FRAME:
        if os.path.exists(os.path.join(BUILD, name)):
            shutil.copy(os.path.join(BUILD, name), os.path.join(build, name))
    shutil.copy(os.path.join(BUILD, "tools", "plan.py"), os.path.join(build, "tools", "plan.py"))
    shutil.copy(os.path.join(ROOT, SPRINT), os.path.join(tmp, SPRINT))
    os.symlink(os.path.join(ROOT, "docs", "specs"), os.path.join(tmp, "docs", "specs"))


def run_check(tmp):
    out = subprocess.run([sys.executable, os.path.join(tmp, "docs", "build", "tools", "plan.py"),
                          "check", os.path.join(tmp, SPRINT)], capture_output=True, text=True)
    return out.returncode, out.stdout + out.stderr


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
    ("a wrong name of names.md", "wrong-name",
     sub("1. Create `biome.json` with", "1. Do not use `HostOutcome`. Create `biome.json` with")),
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
    ("a card of more than 80 lines", "lines",
     sub("**Common mistakes.** Do not switch off a recommended rule to make a file pass. Correct the file.",
         "**Common mistakes.** Do not switch off a recommended rule to make a file pass. Correct the file." + "\nOne more line." * 60)),
]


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
        with open(path, "w", encoding="utf-8") as f:
            f.write(original)
    print("%d cases, %d failed" % (len(CASES) + 1, failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
