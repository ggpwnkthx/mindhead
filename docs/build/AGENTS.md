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
2. Record the start: `python3 docs/build/tools/plan.py start <id>`.
3. Read the requirements of the line `Implements`: `python3 docs/build/tools/plan.py req <ID> <ID> ...`.
   Read the sections that the line `Read` names. Read no other part of `docs/specs/`.
4. Write the tests of the table `Tests` first, with exactly those names. Run them. They must fail.
5. Do the `Steps` in sequence. Change only the files of the line `Files`.
6. Run the commands of `Acceptance`. Compare with `Expected`. Correct the code until they agree.
7. Run `bun run check`. It must exit with 0. Omit this step only if the card says that the command does not exist yet.
8. Read each line of `Done when`. Each one must be true.
9. Record the end: `python3 docs/build/tools/plan.py done <id>`.
10. Commit all: `git add -A && git commit -m "<id>: <card title>"`.
11. Stop. Write three lines: the task, the result of `bun run check`, the commit.

If a command fails three times for the same cause, do not try a fourth variant. Go to "When you cannot continue".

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

## Stack and layout

TypeScript (strict) on Bun. Tests with `bun test`. Lint with Biome. Store: SQLite (`bun:sqlite`). Window: React.
`docs/build/conventions.md` has each decision. Read its section when a card names it.

| Directory | Contents |
| --- | --- |
| `src/shared/` | types and pure functions for all components. No file, process or network access. |
| `src/controller/<specification>/` | the controller, one directory for each specification |
| `src/supervisor/` | the program in the main container |
| `src/server/` | the HTTP and WebSocket interface |
| `src/window/<specification>/` | the window in the browser |
| `src/cli/` | the `mindhead` command of a person |
| `src/agentcmd/` | the `mindhead` command of an agent |
| `src/testing/` | test helpers and stand-ins |
| `tests/e2e/`, `tests/browser/`, `tests/perf/` | tests that need an engine or a browser |
| `images/`, `scripts/` | image definitions, build and check tools |

## Code rules

- A function that uses a host, an engine, a container, a supervisor, a service or a child process returns `Promise<Outcome<T>>` from `src/shared/outcome.ts`. It does not throw.
- Handle `success`, `failure` and `unknown` with `switch (r.kind)` and `default: return assertNever(r)`.
- A failed or unknown read is never "absent", `[]`, `null`, `0`, `false` or `"stopped"`.
- A security check continues only on `success`. An empty or absent secret gives no access. Use the type `Secret`.
- Text from an agent, a repository, a skill, a web page or a service is `OutsideText`. It is never a command, a path or a prompt of Mindhead.
- Get the time from `Clock` and identifiers from `IdSource`. A test does not sleep.
- A test name starts with its requirement identifiers: `"ISO-7 ISO-9: unshare fails for the agent"`.
- Use the technical names of `docs/specs/glossary.md` in code.
- Each limit is a named constant with its unit and its requirement in a comment.

## Never

- Never do work that the card does not name. Write an idea for later into your last message, not into code.
- Never change a file below `docs/specs/`. Never change a sprint file, `roadmap.md`, `conventions.md` or this file.
- Never delete or skip a test, weaken an assertion or raise a time limit to make a check pass.
- Never change `scripts/check-rules.ts`, `tsconfig.json` or `biome.json` to make your code pass, unless the card says so.
- Never write a real token, key or password into a file. Tests make random values.
- Never add a dependency that the sprint file does not name in `New dependencies`.
- Never use `git push`, `git reset --hard`, `git clean`, `git rebase` or `--no-verify`.
- Never contact a public server from a test.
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

## Last reminder

One card, then stop. Tests first. `bun run check` must pass. No guess: write a question.
