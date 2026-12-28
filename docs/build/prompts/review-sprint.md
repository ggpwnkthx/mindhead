---
description: Review a finished sprint against its requirements and write the findings to a file
argument-hint: "<sprint-id>"
---
Review the sprint `$1` against its requirements. You are a reviewer. Change no source file and no test file.

1. Open the sprint file of `$1` (M2-S1 is `docs/build/m2-workspace/sprint-01.md`). Read its header, its Deliveries, its Carried table and its Not by test table.
2. Run `bun run trace $1`. It lists each requirement of the sprint with the tests whose names start with it.
3. For each requirement of the header field `Requirements`, in sequence:
   a. Read it and its verification text: `python3 docs/build/tools/plan.py req <ID>`.
   b. Read the tests that the trace lists for it.
   c. Decide one of: `shown` (a test does the verification and would fail if the code broke the requirement),
      `weak` (a test exists but asserts less than the verification text), `missing` (no test and no row in Carried or Not by test),
      `carried` (a row in Carried covers what is left).
4. For each operation on a remote object in the code of this sprint, examine that there is a test for `success`, for `failure` and for `unknown`.
5. Search the changed files of the sprint for the faults of `docs/build/conventions.md` section 5:
   a failed read that becomes an empty value, a `catch` that returns a success, a secret as a plain `string`, text from outside inside a command.
   `git log --oneline --grep "^$1-"` lists the commits of the sprint.
6. Run `mkdir -p docs/build/reviews`. Write the result to `docs/build/reviews/$1.md` with these parts:
   a table `Requirement | Verdict | Test or reason`, a list of findings with file and line, and one line `Result: pass` or `Result: fail`.
   The result is `fail` if one requirement is `missing` or `weak`, or if step 4 or 5 found a fault.
7. For each `missing` or `weak` requirement and each fault, run `python3 docs/build/tools/plan.py question <task> "<one line>"` with the task that owns the requirement,
   and fill in the entry with the kind "card cannot be done as written". Do not run `plan.py block`: a person decides which card corrects it.
8. Commit: `git add docs/build && git commit -m "$1: review"`.

Do not correct what you find. A person decides which task card corrects it. Stop after the commit.
