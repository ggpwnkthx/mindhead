# Build plan

This directory tells how to build Mindhead from an empty source tree.
`docs/specs/` says what the product must do. This plan says in which sequence to build it and how to show that each part works.
The plan has 7 milestones and 71 sprints. `milestones.md` has the number of task cards of each sprint.

The plan is written for an executor that works in a terminal, reads and edits files, runs commands, and has no memory between sessions.
Thus each task is one card that is complete in itself, each check is a command with a pass or fail result, and all progress is in files.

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
| `prompts/` | Four prompt templates that a person gives to the executor | A person |
| `tools/plan.py`, `tools/plan_test.py` | The plan tool: next action, one card, requirement text, the names, the carried rows, progress records, the check. And the test of its check | All |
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
2. It runs `plan.py next`, does the card, runs the checks, records the task, commits, and stops.
3. Read its three last lines. Repeat from step 1.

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
| `SPRINT-CHECK <sprint>` | Give the prompt `sprint-check`. Then give `review-sprint <sprint>`, best to a stronger reviewer, and read `reviews/<sprint>.md`. |
| `MILESTONE-DEMO <m>` | Run the exit demonstration of that milestone in `roadmap.md` yourself and watch it. Then run `plan.py milestone-done <m>` and commit. |
| `BLOCKED <sprint>` | Read `questions.md`. Write each answer. Run `plan.py unblock <task>` for each answered task. |
| `NO-PLAN <sprint>` | The sprint file is missing. Write it from the templates. |
| `COMPLETE` | Nothing is left. |

A sprint is done when its sprint check passes, its demonstration shows the expected result, and its review has `Result: pass`.
A milestone is done when a person ran its exit demonstration and saw the expected result.

## The plan tool

```sh
python3 docs/build/tools/plan.py next                  # the next action
python3 docs/build/tools/plan.py card M2-S1-T03        # one task card, the header of its sprint, and the names of its line Uses
python3 docs/build/tools/plan.py req ISO-7 ISO-9       # requirement text and verification text
python3 docs/build/tools/plan.py status                # done and open tasks of each sprint
python3 docs/build/tools/plan.py names workspaceNames  # where a shared name is: file, signature, giving card, using cards
python3 docs/build/tools/plan.py carried --open        # the rows of the Carried tables that have no card in their target sprint
python3 docs/build/tools/plan.py milestones            # write the card counts into milestones.md
python3 docs/build/tools/plan.py check                 # examine roadmap.md and all sprint files
python3 docs/build/tools/plan.py check <sprint-file>   # the errors of one file, by card, each with its fix
python3 docs/build/tools/plan_test.py                  # the test of the check: one changed card for each kind of error
```

The commands `start`, `done`, `block`, `unblock`, `sprint-done` and `milestone-done` write `progress.md`. `AGENTS.md` says when the executor uses them.
`check` shows that each requirement of `docs/specs/` is in exactly one sprint or deferred, and that each sprint file has the form of the templates.
It also shows that each card can stand alone: each name that a card uses is given by an earlier card with the same file and signature,
each file is an exact path, each test has an exact file and its requirement, the size of each card is in its limits, and each command has an expected result.

## How to write a sprint file

1. Read `conventions.md`, `names.md`, `templates/sprint.md`, `templates/task.md` and the example `m0-foundation/sprint-01.md`.
2. Read the entry of your sprint in `roadmap.md`, and the entries of the sprints before and after it, to see the borders.
3. Read the specifications of the entry fully: concepts, requirements and verification.
4. Write the cards. The first card makes the narrowest thing that runs end to end. Each card names its tests by requirement.
5. Run `python3 docs/build/tools/plan.py check docs/build/<directory>/sprint-<nn>.md` until it prints `0 errors`.
6. Read each card one time as the executor: with only the output of `plan.py card <id>`, `AGENTS.md` and the named specification text, is each step clear without a question and without a search?

A writer changes only the sprint files of their own milestone. `roadmap.md`, `conventions.md`, `names.md`, `AGENTS.md`, `progress.md` and the templates stay as they are.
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
