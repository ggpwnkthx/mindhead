---
description: Prepare a sprint before its first task: compare its cards with the source and correct them
argument-hint: "[sprint-id]"
---
Prepare one sprint. Write no source file and no test file. Change only the cards of this sprint, in its sprint file.
The cards were written before the source existed. Now the files of the earlier sprints exist, and they are the reference.

1. Find the sprint. If an argument is given, it is `${1:-}`. If the argument is empty, run `python3 docs/build/tools/plan.py next`, which must print `PREPARE <sprint>`. If it prints a different word, stop and report the line.
2. Run `git status --short`. If the sprint file has changes that are not committed, an earlier preparation stopped: keep them, read the section Handover of `docs/build/progress.md`, and continue.
3. Run `python3 docs/build/tools/plan.py verify <sprint>`. For each card it prints each entry of `Uses` that is not `FOUND`, and the types of the signatures that are not in the source.
   A line with "no fault now" needs no action: a card of this sprint will make that name.
4. Do steps a to e for each card of the sprint, in the sequence of the file.
   a. Show it: `python3 docs/build/tools/plan.py card <id>`. If step 3 printed a line for the card, run `python3 docs/build/tools/plan.py verify <id>`: it prints the declarations.
   b. `DIFFERENT`: open the file. Replace the signature of the `Uses` entry with the declaration of the file, in one line: the head of a function, or the type with the members that the card calls.
      End the entry with `(<card>, source)` in place of `(<card>)`. Correct each step and each `Asserts` cell that has the old parameter or member.
   c. `ABSENT FILE` or `ABSENT NAME` of a card that is done: search for it with `grep -rn "<name>" src scripts tests`.
      If the thing exists in a different file or with a different name, correct the entry and the steps, and end the entry with `(<card>, source)`. If it does not exist, the card gets a question (step 5).
   d. A type that no card gives, a member of a type, or a helper of a test, which a step or a test calls and which no entry shows: open the file that `Uses` or `Files` names and find it there, or in the file that it is imported from.
      Add the member to the signature of the entry of its type, or add an entry for the type or the helper. The card of a new entry is the card that made the file: `verify` prints it, and so does `git log --diff-filter=A --format=%s -- <file>`.
      End each such entry with `(<card>, source)`.
   e. Read each step and each row of the table `Tests`, and look for what the card leaves open:
      which text a message has, which value maps to which, in which sequence things happen, which result and which text follow a failure,
      a placeholder in angle brackets, a verb as "names" or "shows" without the exact text (`python3 docs/build/tools/plan.py check <sprint-file> --warnings` lists the last two).
      For each one, look in this sequence: the requirement text (`python3 docs/build/tools/plan.py req <ID>`), the sections that the line `Read` names, the source files that `Uses` names.
      If one of them decides it, write the decision into the step or the `Asserts` cell, with the identifier or the file that decides it. If none decides it, the card gets a question (step 5).
5. A question: `python3 docs/build/tools/plan.py question <id> "<one line>"`, one entry for each open behavior, with the kind "card cannot be done as written". Fill in the lines of the entry.
   Then `python3 docs/build/tools/plan.py block <id> Q-<n>` with the number of the first question of the card. Go on with the next card. Do not stop at the first question.
6. Run `python3 docs/build/tools/plan.py check <sprint-file>`. It must print `0 errors`. Correct what you changed until it does.
7. Run `python3 docs/build/tools/plan.py prepare-done <sprint>`, then `git add docs/build && git commit -m "<sprint>: prepared"`.

What you can change in a card: the entries of `Uses`, the text of a step, an `Asserts` cell, the line `Read`.
What you cannot change: the identifier, the title, `Depends on`, `Implements`, `Secondary`, `Files`, `Gives`, a test name, the number of test rows, `Acceptance`. Cards of later sprints depend on them.
If a card is wrong in one of these, it gets a question.

Rules for this session:

- Never decide a behavior yourself. Write what the specification or the source says, or write a question. An answer costs a person a minute. A wrong guess costs a card.
- Change no card of a different sprint, no other file of `docs/build/` by hand, and no file below `docs/specs/`.
- If the session gets too long, write the last card that you completed into the section Handover of `docs/build/progress.md`,
  commit with `git add docs/build && git commit -m "<sprint>: preparation in progress"`, and stop. Do not run `prepare-done`. The next session continues at step 2.

End with a table: each card, and one of `not changed`, `corrected` with the number of entries, `blocked by Q-<n>`. Then stop. Do not start the first task.
