# Rules for every work session

You build Mindhead from its specifications, one task card at a time.
You have no memory of earlier sessions. The files below are the memory.
Do exactly one task card in a session, then stop.

## Start of a session

```sh
git status --short
python3 docs/build/tools/plan.py next
```

The second command prints one line that starts with one of these words. Do what the line says.

| Word | Do this |
| --- | --- |
| `TASK <id>` | Do the working loop below for this task. |
| `RESUME <id>` | A session stopped in this task. Read the section Handover of `docs/build/progress.md`, then continue the loop at the step that is not done. |
| `SPRINT-CHECK <sprint>` | Run the sections Sprint check and Demonstration of the sprint file. If all pass: `python3 docs/build/tools/plan.py sprint-done <sprint>`, commit `<sprint>: sprint check passed`, stop. If one fails: write a question, stop. |
| `MILESTONE-DEMO <m>` | Run the exit demonstration of that milestone in `docs/build/roadmap.md`. If it passes: `python3 docs/build/tools/plan.py milestone-done <m>`, commit, stop. |
| `BLOCKED`, `NO-PLAN`, `COMPLETE` | Stop and tell the person the line. |

## The working loop for one task

1. Show the card: `python3 docs/build/tools/plan.py card <id>`. The card is your complete order.
   After the card, the command prints "Names from earlier cards": each name of the line `Uses` with its file and its signature. Use them as printed.
2. Record the start: `python3 docs/build/tools/plan.py start <id>`.
3. Read the requirements of the lines `Implements` and `Secondary`: `python3 docs/build/tools/plan.py req <ID> <ID> ...`.
   If both are `none` or absent, omit this command. Read what the line `Read` names: sections of `docs/specs/` or of `docs/build/conventions.md`.
4. Write the tests of the table `Tests` first, with exactly those names, and run them. They must fail.
   Exceptions: if the table is `(none)`, omit this step. If a step says that it comes before the tests (a fixture, a configuration file), do that step first.
5. Do the `Steps` in sequence.
6. Run the commands of `Acceptance` in sequence. Compare each one with its part of `Expected`. Correct the code until they agree.
   The last command is `bun run check`, and it must exit with 0. Only the cards M0-S1-T01 to M0-S1-T04 do not have it: the command does not exist before M0-S1-T05.
7. Read each line of `Done when`. Each one must be true.
8. Record the end: `python3 docs/build/tools/plan.py done <id>`.
9. Commit all: `git add -A && git commit -m "<id>: <card title>"`.
10. Stop. Write three lines: the task, the result of the last Acceptance command, the commit.

If a command fails three times for the same cause, do not try a fourth variant. Go to "When you cannot continue".

## What you can read and change

| You can | Which files |
| --- | --- |
| Change | The files of the line `Files`, and no other. `create` and `change` in that line are the permission, also for `tsconfig.json`, `biome.json`, `package.json` and `scripts/check-rules.ts`. |
| Change, besides `Files` | `docs/build/progress.md` and `docs/build/questions.md`, only through the commands of this file. `bun.lock`, only through `bun install` or `bun add`. Each file that `bun run format` changes. |
| Read | The files of the line `Files`, the files that the line `Uses` names, the test files of the table `Tests`, and what the line `Read` names. |
| Read, when a command fails | The file and the line that the error message names. |

Read no other part of `docs/specs/` and search no other source file. If the card does not give you a name, a path or a signature that you need, the card has a fault: go to "When you cannot continue".

## Commands

| Purpose | Command |
| --- | --- |
| Install the packages | `bun install --frozen-lockfile` |
| All checks before a commit | `bun run check` |
| Type check | `bun run typecheck` |
| Lint, format check and rule check | `bun run lint` |
| Correct the format | `bun run format` |
| Unit suite | `bun run test` |
| One test file | `bun test <path>` |
| One test | `bun test <path> -t "<start of the name>"` |
| End-to-end suite (needs an engine) | `bun run test:e2e` |
| One end-to-end file | `bun test tests/e2e/<file>` |
| Browser tests (need Chromium) | `bun run test:browser` |
| Product build to `dist/mindhead` | `bun run build` |
| Tests of a requirement or a sprint | `bun run trace <ID or sprint>` |
| Where a shared name is | `python3 docs/build/tools/plan.py names <name>` |

## Code rules

`docs/build/conventions.md` has each rule for code, with its reason. `bun run check` enforces most of them and names the rule that failed.
Read section 4 (names), section 5 (results, fail closed, text from outside, time) and section 6.2 (tests) in your first task of a sprint, and when a check names a rule.
Section 5.7 lists the names that each card uses without an entry in `Uses`: `Outcome`, `success`, `failure`, `unknown`, `Found`, `Secret`, `OutsideText`, `Clock`, `IdSource`, `assertNever`.

## Never

- Never do work that the card does not name. Write an idea for later into your last message, not into code.
- Never change a file below `docs/specs/`. Never change a sprint file, `roadmap.md`, `conventions.md`, `names.md` or this file.
- Never delete or skip a test, weaken an assertion or raise a time limit to make a check pass.
- Never write a real token, key or password into a file. Tests make random values.
- Never add a dependency that the sprint file does not name in `New dependencies`.
- Never use `git push`, `git reset --hard`, `git clean`, `git rebase` or `--no-verify`.
- Never contact a public server from a test. A program that needs one says so in the card (conventions section 6.7).
- Never guess when a requirement or a card is unclear, or when two texts disagree. See the next section.
- Never read or copy source code of an older Mindhead.

## When you cannot continue

1. Add an entry to `docs/build/questions.md` in the form that the file gives. It gets the next number `Q-<n>`.
2. Put the incomplete code of the task away, but keep `docs/build/`: `git stash push -u -m "<id> blocked" -- . ':!docs/build'`.
3. Record it: `python3 docs/build/tools/plan.py block <id> Q-<n>`.
4. Commit: `git add -A && git commit -m "<id>: blocked by Q-<n>"`.
5. Stop. The next session takes the next task that does not depend on this one.

## When a session must stop in the middle of a task

Replace the section Handover of `docs/build/progress.md` with at most 10 lines:
what is done, what is left, and the command that fails now with its first error line.
Commit with `git add -A && git commit -m "<id>: work in progress"`. Do not run `plan.py done`.
