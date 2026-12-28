# Build plan

This directory tells how to build Mindhead from an empty source tree.
`docs/specs/` says what the product must do. This plan says in which sequence to build it and how to show that each part works.
The plan has 7 milestones and 71 sprints. `milestones.md` has the number of task cards of each sprint.

The plan is written for an executor that works in a terminal, reads and edits files, runs commands, and has no memory between sessions.
Thus each task is one card, each check is a command with a pass or fail result, and all progress is in files.
A card names each file and each name of earlier cards that it needs. During the build the source files that it names are the reference, not the text of the card.
The section "What was tested, and what to expect" says how far the cards were examined.

## Files

Read them in this sequence.

| File | Contents | Who reads it |
| --- | --- | --- |
| `README.md` | This file | A person, one time |
| `AGENTS.md` | The standing rules of each work session: the loop for one task, the commands, what never to do | The executor, at the start of each session |
| `milestones.md` | One page: for each milestone its goal, its deliveries, its exit demonstration and its sprints with the number of cards | A person |
| `conventions.md` | The technology decisions: stack, layout, naming, result type, test kinds, stand-ins, and the decisions for more than one milestone | The executor when a card names a section. Each writer of a sprint file, fully |
| `names.md` | The one path and the one name of each thing that more than one sprint uses | Each writer of a sprint file. The plan tool |
| `spec-gaps.md` | What the plan had to add because the specifications lack it, with the value chosen | A person who owns the specifications |
| `roadmap.md` | The milestones with their exit demonstrations, the sprints with their requirements and deliveries, and what is deferred | A person. Each writer of a sprint file |
| `templates/sprint.md`, `templates/task.md` | The exact form of a sprint file and of a task card, with the rules | Each writer of a sprint file |
| `m<n>-<name>/sprint-<nn>.md` | One sprint: header, deliveries, the task cards, the sprint check, the demonstration | The executor, one card at a time |
| `progress.md` | Which milestones, sprints and tasks are done, and a handover note | The plan tool. The executor through the tool |
| `questions.md` | What the executor could not decide, and the answers of a person | The executor writes. A person answers |
| `prompts/` | Five prompt templates that a person gives to the executor: `next-task`, `continue`, `prepare-sprint`, `sprint-check`, `review-sprint` | A person |
| `tools/plan.py`, `tools/plan_test.py` | The plan tool: next action, one card with its types, the comparison of a card with the source, requirement text, the names, the carried rows, progress records, questions, the check. And the test of the tool | All |
| `review/` | The reading test of the plan, the notes of the writers, the procedure of the hardening pass and the carried rows without a card | Each writer of the hardening pass |
| `reviews/` | The result of each sprint review (made by `prompts/review-sprint.md`) | A person |

`m0-foundation/sprint-01.md` is the example that shows the standard for all sprint files.

## Setup by a person, one time

1. Make the build tree: a new git repository, or a new branch without the old source code. It contains only `docs/specs/` and `docs/build/`.
2. Copy the context file to the root: `cp docs/build/AGENTS.md AGENTS.md`. The executor must load it at the start of each session.
3. Make the files of `docs/build/prompts/` available as prompt templates of your executor, by a copy or a link into the directory where it looks for them.
4. Give the machine what the milestones need:

| From | The machine needs |
| --- | --- |
| M0 | Ubuntu 24.04 x64, `git`, `python3`, Bun 1.3.5 or newer, network access to the package registry |
| M1 | Rootless Podman 4.9 or newer: `podman info` must pass for the build user |
| M3-S13 | `openssh-server` (only the program `sshd`; no service must run) |
| M3-S14 | Docker 27.1 or newer, and the build user can run `docker` |
| M4 | A Chromium browser |
| M6 | A second, new Ubuntu 24.04 machine for the exit demonstration, and the accounts of the project owner for the real-model test |

5. Commit. Then run `python3 docs/build/tools/plan.py next`. It must print `TASK M0-S1-T01`.

## How to work through the plan

One session does one task card. A new session for each card keeps the context short.

1. Start the executor at the root of the build tree and give it the prompt `next-task`.
2. It runs `plan.py next`, shows the card, compares the card with the source (`plan.py verify`), does the card, runs the checks, records the task, commits, and stops.
3. Read its three last lines. Repeat from step 1.

Each sprint after the first starts with one preparation session, and ends with one sprint check and one review:
`PREPARE`, then the tasks, then `SPRINT-CHECK`, then the review.

You can run this in a loop without a person. The loop must stop when the next action is not a task:

```sh
while python3 docs/build/tools/plan.py next | grep -q '^TASK\|^RESUME'; do
  <start the executor without a dialog, with the text of docs/build/prompts/next-task.md>
done
python3 docs/build/tools/plan.py next
```

What the last line then says, and what to do:

| Line | Do this |
| --- | --- |
| `RESUME <task>` | A session stopped in the middle. Give the prompt `continue`. |
| `PREPARE <sprint>` | Give the prompt `prepare-sprint`. A stronger model than the one that does the cards is useful for this one session, or do it yourself. Then read the new entries of `questions.md` and answer them. |
| `SPRINT-CHECK <sprint>` | Give the prompt `sprint-check`. The executor runs the sprint check and the demonstration. If they pass, it checks the sprint off. If one fails, it writes a question and opens the task again. Do each step of the demonstration that starts with `A person:` yourself. Then give `review-sprint <sprint>`, best to a stronger reviewer, and read `reviews/<sprint>.md`. |
| `MILESTONE-DEMO <m>` | Run the exit demonstration of that milestone in `roadmap.md` yourself and watch it. The executor does not run it. Then run `plan.py milestone-done <m>` and commit. |
| `BLOCKED <sprint>` | Read `questions.md`. Write each answer. If an answer changes a card, change the sprint file. Run `plan.py unblock <task>` for each answered task. |
| `NO-PLAN <sprint>` | The sprint file is missing. Write it from the templates. |
| `COMPLETE` | Nothing is left. |

A sprint is checked off when its sprint check passes and its demonstration shows the expected result. The executor records this with `plan.py sprint-done`.
The review comes after that and does not stop the next sprint. A review with `Result: fail` adds questions. You decide for each one which card corrects it:
answer the question, then run `plan.py block <task> Q-<n>` and `plan.py unblock <task>`, and `plan.py next` gives that task again.
A milestone is done when each review of its sprints has `Result: pass`, and a person ran its exit demonstration and saw the expected result.

## Why each sprint has a preparation

The cards were written before one line of the source existed. A card says which names of earlier cards it uses, with their signatures.
The earlier cards were done by an executor that had to make its own small decisions, so a real signature can differ from the text of a later card,
and a card can call a member or a test helper that its line `Uses` does not list.
Two rules handle this, and both make the source the reference:

- In each task, the executor runs `plan.py verify <task>` after it has shown the card. For each `Uses` entry the command prints `FOUND` with the declaration lines of the file,
  `DIFFERENT` when the parameters or the members in the file are not those of the card (the file wins), or `ABSENT FILE` or `ABSENT NAME`.
  A name that is absent is never invented: the executor writes a question, because an earlier card is not complete.
- Before the first card of each sprint except M0-S1, `plan.py next` prints `PREPARE <sprint>`. In that session the executor, or a person, runs `plan.py verify <sprint>`,
  corrects the `Uses` lines of the cards of the sprint to what the source exports, fills in what a card leaves open where the specification or the source decides it,
  and writes one question for each behavior that neither decides. `plan.py prepare-done <sprint>` records it in `progress.md`, and only if the sprint file still passes `plan.py check`.

The preparation is the one case in which a sprint file changes during the build. It changes only the cards of its own sprint, and in them only
the entries of `Uses`, the text of steps, the `Asserts` cells and the line `Read`. An entry that it took from the source ends with `(<card>, source)`.
The effect for you: the questions of a sprint arrive together, before its first card, and not one by one in the middle of the work.

## What was tested, and what to expect

- `plan.py check` examines the form of each card and the contract between cards: each `Uses` entry against the `Gives` entry of its card. `plan.py check` prints how many errors are left.
- The check also counts warnings that are not errors: placeholders in angle brackets in a table `Tests`, verbs as "names" or "shows" without the exact text, and `Gives` entries that refer to the members of an earlier card in free text.
  It also counts the type names inside signatures that no card gives (`plan.py types`). Run `plan.py check` to see the present numbers.
- Two times, an executor of the kind that the plan is written for read cards and judged them, without source code. `review/reading-test-1.md` and `review/reading-test-2.md` have its reports.
  In the second test, after the hardening of all cards, it judged 2 of 12 cards from the middle of the plan as doable from the card alone.
- A large part of its findings were types and members that a card uses and does not show. In the test no source existed. In the build the files exist, and `plan.py card`, `plan.py verify` and the preparation show them.
  The other findings are real gaps of the cards: a behavior that a card leaves open (which text, which mapping, which sequence, what after a failure), and loose words in tests. The known cases and their patterns were corrected. More of them are in cards that no test read.
- No card of this plan was executed. No sprint check and no demonstration was run. The build itself is the first test of the plan.

Thus expect questions in each sprint, most of them in its preparation. A question is the correct result when a card leaves a behavior open: the executor must not guess.
Expect also that an answer changes a card, and that a card of a later milestone needs more corrections than an early one, because more source stands between its writing and its execution.

## The plan tool

```sh
python3 docs/build/tools/plan.py next                  # the next action
python3 docs/build/tools/plan.py card M2-S1-T03        # one task card, the header of its sprint, the names of its line Uses, and the types inside their signatures
python3 docs/build/tools/plan.py verify M2-S1-T03      # each Uses entry of the card against the source: FOUND, DIFFERENT, ABSENT FILE, ABSENT NAME, FILE ONLY
python3 docs/build/tools/plan.py verify M2-S1          # the same for all cards of a sprint, in short form
python3 docs/build/tools/plan.py req ISO-7 ISO-9       # requirement text and verification text
python3 docs/build/tools/plan.py status                # done and open tasks of each sprint
python3 docs/build/tools/plan.py question M2-S1-T03 "The limit is not given"   # add an entry to questions.md; prints Q-<n>
python3 docs/build/tools/plan.py names workspaceNames  # where a shared name is: file, signature, giving card, using cards
python3 docs/build/tools/plan.py types                 # the type names inside signatures that no card gives, for each milestone
python3 docs/build/tools/plan.py carried               # each row of the Carried tables with its target sprint and the card that takes it, or OPEN
python3 docs/build/tools/plan.py carried --open        # only the rows without a card, as the text of review/carried-open.md
python3 docs/build/tools/plan.py milestones            # write the card counts into milestones.md
python3 docs/build/tools/plan.py check                 # examine roadmap.md and all sprint files; counts of errors, warnings and types
python3 docs/build/tools/plan.py check <sprint-file>   # the errors of one file, by card, each with its fix
python3 docs/build/tools/plan.py check <sprint-file> --warnings   # also the warnings of that file
python3 docs/build/tools/plan_test.py                  # the test of the tool: the check, the warnings, verify with a temporary tree, the preparation
```

The commands `start`, `done`, `block`, `unblock`, `prepare-done`, `sprint-done` and `milestone-done` write `progress.md`, and `question` writes `questions.md`. `AGENTS.md` says when the executor uses them.
`check` shows that each requirement of `docs/specs/` is in exactly one sprint or deferred, and that each sprint file has the form of the templates.
It also shows the contract between cards: each name that a card uses is given by an earlier card with the same file and signature,
each file is an exact path, each test has an exact file and its requirement, the size of each card is in its limits, and each command has an expected result.
It does not show that a card decides each behavior. A warning is a counted sign of such a gap, not an error.
`verify` reads the source with a text search, not with a parser. `FILE ONLY` means that the name is not an export name (a command, a message) and the search did not find its text: the file exists, and the reader opens it.

## How to write a sprint file

1. Read `conventions.md`, `names.md`, `templates/sprint.md`, `templates/task.md` and the example `m0-foundation/sprint-01.md`.
2. Read the entry of your sprint in `roadmap.md`, and the entries of the sprints before and after it, to see the borders.
3. Read the specifications of the entry fully: concepts, requirements and verification.
4. Write the cards. The first card makes the narrowest thing that runs end to end. Each card names its tests by requirement.
5. Run `python3 docs/build/tools/plan.py check docs/build/<directory>/sprint-<nn>.md` until it prints `0 errors`.
6. Run the check with `--warnings` for your file, and correct each warning in a card that you wrote or changed.
7. Read each card one time as the executor: with only the output of `plan.py card <id>`, `AGENTS.md` and the named specification text, is each step clear without a question and without a search?
   Does each step say which text, which mapping, which sequence and which result after a failure? Is each helper that a test calls in `Uses`?

A writer changes only the sprint files of their own milestone. `roadmap.md`, `conventions.md`, `names.md`, `AGENTS.md`, `progress.md` and the templates stay as they are.
During the build no sprint file changes, with one exception: the preparation of a sprint changes the cards of that sprint (section "Why each sprint has a preparation"), and a person changes a card when the answer to a question needs it.
If a border between two sprints is wrong, or a decision is missing in `conventions.md`, tell the owner of this directory. Do not solve it in a card.

## Rules of the plan

- The plan refers to the specifications by path and requirement identifier. It does not copy their text. If the two disagree, the specification is correct.
- The plan does not depend on an older implementation, and no card tells a reader to copy from one.
- The plan never names the tool or the model that executes it, or their makers (conventions section 10.1).
- Depth before breadth (design rule 15): the local host, rootless Podman and the scripted harness work end to end first.
  The harness of the first complete case comes in M3-S6, the remote host in M3-S13, rootful Docker in M3-S14.
- Each requirement has a test whose name starts with its identifier. `bun run trace` lists them.
- Items outside the first complete case are in the section Deferred of `roadmap.md`.
- `AGENTS.md` has the rules of the executor. This file does not repeat them.
