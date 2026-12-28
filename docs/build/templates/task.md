# Template of a task card

Copy the block below into the section `## Tasks` of a sprint file.
Keep each field name, each bold part name and their sequence exactly. `plan.py check` reads them.
Text in `<...>` is for you to replace. Lines that start with `<!--` are advice: delete them.

```markdown
### <M2-S1-T03> <Title: a verb first, 3 to 8 words>

- Size: <small | medium>
- Depends on: <M2-S1-T02, M2-S1-T01 | none>
- Implements: <ISO-1, ISO-2, ISO-3 | none>
- Read: <docs/specs/isolation/containers.md section 4 "Process privileges"; docs/build/conventions.md section 5.1 | nothing more>
- Files: <create `src/controller/containers/main-container.ts`; create `src/controller/containers/main-container.test.ts`; change `src/controller/containers/options.ts`>

**Goal.** <One or two sentences: what exists after the task and why. No history.>

**Steps**
1. <One concrete action in one sentence. Name the file, the exported name and its signature.>
2. <...>

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `<ISO-1 ISO-2: the main container runs as 59000 with a read-only root>` | `<path of the test file>` | <the condition, the action and the result, from the verification text> |

**Acceptance**

```sh
<bun test src/controller/containers/main-container.test.ts>
<bun run check>
```

Expected: <what each command prints or returns, for example "6 pass, 0 fail" and "exit code 0">.

**Done when**
- [ ] <a fact that a reader can examine in one look, for example "`createMainContainer` returns `unknown` when the engine does not answer">
- [ ] <...>

**Out of scope.** <What a reader could think belongs here, and the task that has it. Omit the line if there is nothing.>

**Common mistakes.** <One to three mistakes that are probable here, each with the correct way. Omit the line if there is nothing.>
```

## Rules for a card

Size and limits:

- A card has at most 70 lines, from its `###` line to its last line. A longer card is two cards.
- `small`: 1 to 3 files, about 150 changed lines with tests. `medium`: up to 6 files, about 400 changed lines with tests. There is no `large`: split it.
- At most 8 steps. At most 8 requirements in `Implements`, or 12 if they are one list of similar values (for example twelve fields of one record).
- One objective. If the goal needs the word "and" between two results, make two cards.

Self-contained:

- The executor sees the card, `AGENTS.md`, and the specification text that `Implements` and `Read` name. It sees no other card.
  Thus write each name, path, signature and value into the card. Do not write "as in the task before".
- Name an exported function or type of an earlier task with its file path and signature, in one step line.
- Do not copy requirement text into the card. The executor reads it with `plan.py req`. Give only the identifiers.
  Exception: a value that the steps need (a path, a limit, a mode) can be in a step, with its identifier.
- `Read` names sections of concepts by their heading. Name the smallest part that is enough. Write `nothing more` if `Implements` is enough.
- Do not name a file of an older implementation.

Steps:

- A step is an action with a result that can be seen: "Create ... with ...", "Add the case ... to ...", "Make ... return `unknown` when ...".
- Give the decision, not the question. Not "choose a suitable limit", but "use `OUTPUT_LIMIT_BYTES = 1048576` (TRN-23)".
- Give the three results where the card has a remote operation: what gives `success`, what gives `failure` with which `reason`, what gives `unknown`.
- Do not write a step for what `AGENTS.md` already orders (tests first, `bun run check`, commit, progress).

Tests:

- Each requirement of `Implements` is at the start of at least one test name. One test can show more than one requirement.
- A test name is `<identifiers with spaces>: <what the test asserts>`, and the executor uses it unchanged.
- `Asserts` follows the verification text of section 6 of the specification. Say what the test sets up, does and expects.
- Give the kind by the path: `src/**` is a unit test, `tests/e2e/` needs an engine, `tests/browser/` needs a browser.
- A card with `Implements: none` (tools, build, refactor) can have an empty table, but its `Acceptance` must still be commands.

Acceptance:

- Only commands with a pass or fail result. The narrow command first, then `bun run check`.
- A card with an end-to-end test also has `bun test tests/e2e/<file>`.
- `Expected:` gives the visible result of each command. Do not write "works" or "looks correct".

Done when:

- Two to five items, as `- [ ]`. Each one is a fact about the code or its behavior that the tests could miss
  (a file exists, a name is exported, a constant has its requirement comment, no second form of a thing).
- Do not repeat what holds for each task (`bun run check` passes, the commit exists). `AGENTS.md` has those.
- The executor does not tick the boxes. The plan tool records the task.

Out of scope and common mistakes:

- Use `Out of scope` when the next card continues the subject, so that the executor stops at the border.
- Use `Common mistakes` for the faults that the design rules name: a failure read as absent, a missing `unknown` case,
  a default value after an error, a secret in a log, a sleep in a test, a second name for one thing.
