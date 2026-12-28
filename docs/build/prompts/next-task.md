---
description: Do the next open task card of the build plan, then stop
---
Do exactly one task of the build plan.

1. Run `git status --short`. If it lists changes that are not yours, stop and report them.
2. Run `python3 docs/build/tools/plan.py next`.
3. If the line starts with `TASK`, do the working loop of AGENTS.md for that task, from step 1 to step 11.
4. If the line starts with a different word, do what the table "Start of a session" of AGENTS.md says for that word.

Rules for this session:

- The card is the complete order. Do not do more than the card.
- Run `python3 docs/build/tools/plan.py verify <id>` after the card is shown. For each name of the line `Uses`, the file in the source is the reference.
- Write the tests of the card first, with the names that the card gives.
- If something is unclear or two texts disagree, do not guess. Follow "When you cannot continue" of AGENTS.md.
- End with three lines: the task identifier, the last line of the last Acceptance command, and the commit hash.

Stop after one task. Do not start the next one.
