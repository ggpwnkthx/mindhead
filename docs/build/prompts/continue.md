---
description: Continue the task that an earlier session did not complete
---
An earlier session stopped in the middle of a task. Continue that task and complete it.

1. Run `git status --short` and `git log --oneline -5`.
2. Run `python3 docs/build/tools/plan.py next`. The line must start with `RESUME`. If it does not, do what the line says, as in AGENTS.md, and ignore the steps below.
3. Read the section Handover of `docs/build/progress.md`.
4. Show the card: `python3 docs/build/tools/plan.py card <id>`.
5. Find out what is done. Run the commands of `Acceptance` of the card and read the result. Do not trust the Handover more than the commands.
6. Continue the working loop of AGENTS.md at the first step that is not done. Do not run `plan.py start` again. Run `python3 docs/build/tools/plan.py verify <id>` again: it is step 3 of the loop and changes nothing.
7. When the task is complete, set the section Handover of `docs/build/progress.md` back to the one line `- (empty)`, then do steps 9 to 11 of the loop.

If the files are in a state that you cannot understand, do not delete them.
Put them away with `git stash push -u -m "<id> unclear state" -- . ':!docs/build'` and start the card again at step 3 of the loop.

Stop after this one task. Do not start the next one.
