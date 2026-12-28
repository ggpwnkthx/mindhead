---
description: Run the sprint check and the demonstration of a sprint and record the result
argument-hint: "[sprint-id]"
---
Run the check of one sprint. Change no source file in this session.

1. Find the sprint. If an argument is given, it is `${1:-}`. If the argument is empty, run `python3 docs/build/tools/plan.py next`, which must print `SPRINT-CHECK <sprint>`. If it prints a different word, stop and report the line.
2. Open the sprint file. `python3 docs/build/tools/plan.py status` shows which file belongs to the sprint: M2-S1 is `docs/build/m2-workspace/sprint-01.md`.
3. Run each command of the section Prerequisites. If one fails, stop and report it.
4. Run each command of the section Sprint check, in sequence. Record the last line of output and the exit code of each one.
5. Run the section Demonstration. Compare the output with `Expected`, line by line. Do not do a step that starts with `A person:`. Name it in your last message.
6. If all commands passed and the demonstration agrees with `Expected`:
   run `python3 docs/build/tools/plan.py sprint-done <sprint>`, then `git add -A && git commit -m "<sprint>: sprint check passed"`.
7. If a command failed or the demonstration differs: do not correct the code. Do the section "When a sprint check fails" of AGENTS.md:
   find the task whose test or script fails (if you cannot name one, the last task of the sprint), run `python3 docs/build/tools/plan.py question <task> "<one line>"`,
   and fill in the entry with the kind "check fails for an outside cause" or "card cannot be done as written", the command, and its first error line.
   Then run `python3 docs/build/tools/plan.py block <task> Q-<n>` and `git add -A && git commit -m "<sprint>: sprint check failed, Q-<n>"`. Do not run `sprint-done`.

End with a table: each command, its exit code, pass or fail. Then stop.
