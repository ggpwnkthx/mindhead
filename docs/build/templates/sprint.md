# Template of a sprint file

A sprint file is `docs/build/<milestone directory>/sprint-<nn>.md`, with two digits: M2-S1 is `docs/build/m2-workspace/sprint-01.md`, and M6-S8b is `docs/build/m6-release/sprint-08b.md`.
Copy the block below. Keep each field name, each heading and their sequence exactly. `plan.py check` reads them.
Text in `<...>` is for you to replace.
Examine your file with `python3 docs/build/tools/plan.py check docs/build/<directory>/sprint-<nn>.md`. It must print `0 errors`.
`docs/build/m0-foundation/sprint-01.md` is a complete example.

````markdown
# <M2-S1> <Title, the same as in roadmap.md>

Milestone: <M2 workspace>
Sprint: <M2-S1>
Depends on: <M1-S5 | none>
Requirements: <ISO 1-24, 40, 43-44; DAT 20-29 | none>
Specifications: <docs/specs/isolation/containers.md, docs/specs/interfaces/data-model.md | none>
Tasks: <the number of cards in this file>
New dependencies: <name (reason), name (reason) | none>

## Goal

<Two or three sentences. What runs after this sprint that did not run before.>

## Prerequisites

<What must be true before the first task, as commands with their expected result.>

```sh
<bun run check>
<podman info --format '{{.Host.Security.Rootless}}'>
```

Expected: <exit code 0; `true`>.

## Deliveries

<The deliveries of roadmap.md, each with a number and the tasks that give it. You can make one more exact. You cannot remove one.>

- D1: <statement that a test or a command shows> (<M2-S1-T02, M2-S1-T03>)
- D2: <...>

## Tasks

<The task cards in the sequence of work, each one by templates/task.md.>

### <M2-S1-T01> <Title>

...

## Carried

<Requirements of this sprint with a part that cannot be shown before a later sprint. Write `None.` if there is none.>

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| <HST-42> | <The window shows each load value with the time of its read.> | <M4-S3> |

## Not by test

<Requirements of this sprint that an automatic test cannot show. Write `None.` if there is none.>

| Requirement | How it is verified |
| --- | --- |
| <TST-46> | <The workflow file runs on the build service. The demonstration step 4 shows the run.> |

## Sprint check

<Commands that show the whole sprint. All must pass before the sprint is checked off.>

```sh
bun run check
<bun run test:e2e>
bun run trace <M2-S1>
```

Expected: <each command exits with 0; `bun run trace` prints `0 requirements without a test`>.

## Demonstration

<A short procedure that a person can run and watch. It shows the deliveries end to end.>

```sh
<bun scripts/dev/<name>.ts>
```

Expected: <the lines that a person must see>.
````

## Rules for a sprint file

Header:

- `Requirements` is the same set as in `roadmap.md`, in the same short form. You cannot add or remove a requirement.
- `Tasks` is the number of cards. A sprint has 8 to 15 numbered cards (`T01` to `T15`). With the parts of split cards (`T04b`, `T04c`) it has at most 24.
  A sprint with `Requirements: none` has 3 to 15 numbered cards.
- `New dependencies` names each package that a card of this sprint adds, with the reason. It must be in the table of `conventions.md` section 2, or have a reason that a function of Bun cannot do it.

Coverage:

- Each requirement of `Requirements` is in the `Implements` line of at least one card.
- If a requirement has a part that cannot be shown in this sprint, a card implements what it can, and a row of `Carried` gives what is left and the later sprint that can show it.
  Use this rarely. Typical cases: "each client must show" before the window exists (the command line shows it now, the window part is carried to the M4 sprint with that page),
  a rule for a remote host before M3-S13, and a rule for the second engine before M3-S14.
- If a requirement cannot be shown now at all, it has only a `Carried` row and no card.
- A sprint has a card for each row of the Carried tables of earlier sprints that names it as the target.
  `python3 docs/build/tools/plan.py carried` lists each row with its target sprint and the card that takes it, or `OPEN`.
  `python3 docs/build/tools/plan.py carried --open` lists only the rows without a card, by target sprint.
  Such a card comes after the last card of the sprint's own work and before the demonstration card. It has the carried requirement in its line `Secondary` and in a test name. One card can take up to four rows of one subject.
- A carry sprint (`Requirements: none`) has only such cards and a demonstration card. Its cards have `Implements: none`.
- `Not by test` is for requirements about the project, a document or the build service. The row says what a person examines.

Sequence of the cards:

- The first card makes the smallest thing that runs end to end for the sprint, even if it is narrow. Later cards make it wider. Depth before breadth.
- A card depends only on earlier cards of the same sprint, and on all earlier sprints. A card that uses a name of a card of the same sprint has that card in `Depends on`.
- Put the end-to-end test of a behavior in the card that completes the behavior, not in a test card at the end.
- The last card of a sprint makes or extends the demonstration script and, in the last sprint of a milestone, the exit demonstration of `roadmap.md`.

Text:

- Plain technical English. Short sentences. Start a new line after a sentence when the line is longer than 120 characters. A table row and a list entry stay in one line.
- Use the technical names of `docs/specs/glossary.md`. Use the same name for the same thing in each card.
- Refer to a requirement by its identifier and to a specification by its path. Do not copy requirement text.
- Do not refer to source code of an older implementation, and do not tell the reader to copy from one.
- Do not name a product, a model or a maker of the tool that will execute the plan. Write "the executor".
- Do not decide technology. `conventions.md` has the decisions. If one is missing, ask the person who owns `conventions.md`.

Sprint check and demonstration:

- The sprint check always has `bun run check` and `bun run trace <sprint>`. It has `bun run test:e2e` if the sprint has an end-to-end test, and `bun run test:browser` if it has a browser test.
- The demonstration is one command, or at most 8 manual steps. `Expected:` gives the lines or the screen state that a person must see.
- The executor runs these sections after the last card: first Prerequisites, then Sprint check, then Demonstration. Write each command so that it runs without a dialog.
  A manual step that only a person can do (to look at a window) starts with the words `A person:`. The executor does not do it and names it in its last message, and the person does it before the review.
  If a command fails, the executor writes a question for the card whose test or script fails, and that card is open again (`AGENTS.md`, "When a sprint check fails").
  The last card of the sprint owns the demonstration script, so a failure of the demonstration goes to it.
