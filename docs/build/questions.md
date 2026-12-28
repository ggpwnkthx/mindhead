# Questions

The executor writes a question here when it cannot continue a task without a guess.
A person writes the answer below the question and then runs `python3 docs/build/tools/plan.py unblock <task>`.
If the answer changes a card, the person changes the sprint file before the unblock.
If the answer shows a fault in a specification, the person corrects `docs/specs/` and its `decisions.md`. The executor never does.

Rules for an entry:

- One question in one entry. Number the entries in sequence: `Q-1`, `Q-2`.
- Quote the exact text that is unclear or that disagrees, with its file and identifier.
- Give the options that you see, and the one that you would take. Do not act on it.
- Add new entries at the end of the file. Do not change an old entry.

Entry form:

```markdown
## Q-<n> <one line that names the problem>

- Task: <task-id>
- Date: <YYYY-MM-DD>
- Kind: unclear requirement | texts disagree | card cannot be done as written | check fails for an outside cause | missing tool or access
- Where: <file and requirement identifier or card part>
- Quote: "<the exact text>"
- Problem: <two sentences at most>
- Options: (a) <...> (b) <...>
- Proposal: <a or b, with one line of reason>
- Evidence: <the command and the first error line, if there is one>
- Status: open

Answer: <a person writes here, then sets Status to answered>
```

## Entries

(none)
