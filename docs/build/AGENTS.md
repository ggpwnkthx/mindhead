# Rules for every work session

You build Mindhead from its specifications, one task card at a time.
You have no memory of earlier sessions. The files below are the memory.
Do exactly one row of the table below in a session, then stop.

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
| `PREPARE <sprint>` | Do `docs/build/prompts/prepare-sprint.md` for this sprint: compare its cards with the source, correct them, record it, commit, stop. |
| `SPRINT-CHECK <sprint>` | You run it. Run the sections Prerequisites, Sprint check and Demonstration of the sprint file, in this sequence. A step that only a person can do (to look at a window) is not yours: name it in your last message. If all pass: `python3 docs/build/tools/plan.py sprint-done <sprint>`, commit `<sprint>: sprint check passed`, stop. If one fails: see "When a sprint check fails". |
| `MILESTONE-DEMO <m>` | Stop and tell the person the line. A person runs the exit demonstration and `plan.py milestone-done <m>`. |
| `BLOCKED`, `NO-PLAN`, `COMPLETE` | Stop and tell the person the line. |

## The working loop for one task

1. Show the card: `python3 docs/build/tools/plan.py card <id>`. The card is your complete order.
   After the card come "Names from earlier cards" (each name of the line `Uses`, as the plan has it) and "Types of these signatures".
2. Record the start: `python3 docs/build/tools/plan.py start <id>`.
3. Compare the card with the source: `python3 docs/build/tools/plan.py verify <id>`. For each entry of `Uses` the real file is the reference, not the card.
   `FOUND`, `DIFFERENT`, `FILE ONLY`: open that file and use what it exports. Where the card and the file differ, the file wins.
   `ABSENT FILE`, `ABSENT NAME`: an earlier card that is done did not make it. Do not make it yourself. Go to "When you cannot continue".
4. Read the requirements of the lines `Implements` and `Secondary`: `python3 docs/build/tools/plan.py req <ID> <ID> ...`.
   If both are `none` or absent, omit this command. Read what the line `Read` names.
5. Write the tests of the table `Tests` first, with exactly those names, and run them. They must fail.
   Exceptions: if the table is `(none)`, omit this step. If a step says that it comes before the tests (a fixture, a configuration file), do that step first.
6. Do the `Steps` in sequence.
7. Run the commands of `Acceptance` in sequence. Compare each one with its part of `Expected`. Correct the code until they agree.
   The last command is `bun run check`, and it must exit with 0. Only the cards M0-S1-T01 to M0-S1-T04 do not have it: the command does not exist before M0-S1-T05.
8. Read each line of `Done when`. Each one must be true.
9. Record the end: `python3 docs/build/tools/plan.py done <id>`.
10. Commit all: `git add -A && git commit -m "<id>: <card title>"`.
11. Stop. Write three lines: the task identifier, the last line of the last Acceptance command, the commit hash. A fourth line `Idea: ...` is permitted.

If a command fails three times for the same cause, do not try a fourth variant. Go to "When you cannot continue".

## What you can read and change

| You can | Which files |
| --- | --- |
| Change | The files of the line `Files`, and no other. `create` and `change` in that line are the permission, also for `tsconfig.json`, `biome.json`, `package.json` and `scripts/check-rules.ts`. |
| Change, besides `Files` | `bun.lock`, only through `bun install` or `bun add`. Each file that `bun run format` changes. `docs/build/progress.md` and `docs/build/questions.md`: the commands of `plan.py` write them. By hand you write only the lines of your own entry in `questions.md` and the section Handover of `progress.md`. |
| Change, only in a `PREPARE` session | The cards of that sprint in its sprint file, as `docs/build/prompts/prepare-sprint.md` permits. |
| Read | Every file that the line `Files` or the line `Uses` names, and the files from which they import a type. The test files of the table `Tests`. What the line `Read` names. `docs/build/conventions.md`: sections 4, 5 and 6.2, and each section that a card or a check names. |
| Read, when a command fails | The file and the line that the error message names. |

Read no other part of `docs/specs/` and search no other source file.
If the card and these files do not give you a name, a path, a signature or a behavior that you need, the card has a fault: go to "When you cannot continue".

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
Section 5.7 has the names that each card uses without an entry in `Uses`: `Outcome`, `UnknownCause`, `Found`, `success`, `failure`, `unknown`, `found`, `ABSENT`, `Bug`, `assertNever`, `Secret`, `parseSecret`, `OutsideText`, `OutsideSource`, `outsideText`, `Clock`, `IdSource`.

## Never

- Never do work that the card does not name. An idea for later goes into the line `Idea:` of your last message, not into code.
- Never change a file below `docs/specs/`. Never change `roadmap.md`, `conventions.md`, `names.md` or this file.
  Never change a sprint file. The one exception is a `PREPARE` session, for the cards of its sprint.
- Never delete or skip a test, weaken an assertion or raise a time limit to make a check pass.
- Never write a real token, key or password into a file. Tests make random values.
- Never add a dependency that the sprint file does not name in `New dependencies`.
- Never use `git push`, `git reset --hard`, `git clean`, `git rebase` or `--no-verify`.
- Never contact a public server from a test. A program that needs one says so in the card (conventions section 6.7).
- Never guess when a text is unclear or two texts disagree. Never invent a name, a type or a behavior that the card, the source and the named specification text do not give. See the next section.
- Never use source code from outside the build tree. The only sources are `docs/specs/`, `docs/build/` and the files that earlier cards made.

## When you cannot continue

1. Add a question: `python3 docs/build/tools/plan.py question <id> "<one line that names the problem>"`. It prints the number `Q-<n>` and adds the entry to the end of `docs/build/questions.md`. Fill in the lines of that entry there.
2. Put the incomplete code of the task away, but keep `docs/build/`: `git stash push -u -m "<id> blocked" -- . ':!docs/build'`.
3. Record it: `python3 docs/build/tools/plan.py block <id> Q-<n>`.
4. Commit: `git add -A && git commit -m "<id>: blocked by Q-<n>"`.
5. Stop. The next session takes the next task that does not depend on this one.

## When a sprint check fails

Do not correct the code. Find the task: the card of the sprint file whose table `Tests` has the test that fails, or whose `Files` has the script that fails.
If you cannot name one task, take the last task of the sprint. Then do steps 1, 3, 4 and 5 of "When you cannot continue" with that task identifier.
The question has the command and its first error line. After the answer, `plan.py next` gives that task again.

## When a session must stop in the middle of a task

Replace the section Handover of `docs/build/progress.md` with at most 10 lines:
what is done, what is left, and the command that fails now with its first error line.
Commit with `git add -A && git commit -m "<id>: work in progress"`. Do not run `plan.py done`.
