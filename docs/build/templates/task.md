# Template of a task card

Copy the block below into the section `## Tasks` of a sprint file.
Keep each field name, each bold part name and their sequence exactly. `plan.py check` reads them.
Text in `<...>` is for you to replace.
`docs/build/m0-foundation/sprint-01.md` has 14 cards in this form.

```markdown
### <M2-S1-T03> <Title: a verb first, 3 to 8 words>

- Size: <small | medium>
- Depends on: <M2-S1-T02, M2-S1-T01 | none>
- Implements: <ISO-1, ISO-2, ISO-3 | none>
- Secondary: <ISO-5, DAT-20>
- Read: <docs/specs/isolation/containers.md section 4 "Process privileges"; docs/build/conventions.md section 6.5 | nothing more>
- Files: <create `src/controller/containers/main-container.ts`; create `src/controller/containers/main-container.test.ts`; change `src/controller/containers/options.ts`>
- Gives:
  - `<mainContainerSpec>` in `<src/controller/containers/main-container.ts>`: `<mainContainerSpec(workspace: WorkspaceRecord, image: string): ContainerSpec>`
- Uses:
  - `<ContainerSpec>` in `<src/controller/containers/options.ts>`: `<type ContainerSpec = { name: string; image: string; options: string[]; network: NetworkChoice }>` (<M2-S1-T02>)

**Goal.** <One or two sentences: what exists after the task and why. No history.>

**Steps**
1. <One action in one sentence. Name the file and the exported name.>
2. <...>

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `<ISO-1 ISO-2: the main container runs as 59000 with a read-only root>` | `<src/controller/containers/main-container.test.ts>` | <what the test sets up, what it does, and the exact value that it compares> |
| `<ISO-3: ...>` | same | <...> |

**Acceptance**

```sh
<bun test src/controller/containers/main-container.test.ts>
bun run check
```

Expected: <`2 pass`, `0 fail`>; exit code 0.

**Done when**
- [ ] <a fact that a reader can examine in one look, for example "`mainContainerSpec` reads no file">
- [ ] <...>

**Out of scope.** <What a reader could think belongs here, and the task that has it. Omit the line if there is nothing.>

**Common mistakes.** <One to three mistakes that are probable here, each with the correct way. Omit the line if there is nothing.>
```

`- Secondary:` is the only line that a card can omit. Write `none` in `Gives` or `Uses` when the list is empty: `- Gives: none`.

## What the executor has

The executor sees the card, `AGENTS.md`, `conventions.md` sections 4 and 5, the requirement text of `Implements` and `Secondary`,
the sections of `Read`, and the files that `Files` and `Uses` name. It sees no other card and it does not search.
Thus each thing that a step needs has its exact path and its signature in the card. `plan.py check` examines this as far as a tool can.

## Size

`plan.py check` counts these. There is no `large`.

| | small | medium |
| --- | --- | --- |
| Files without test files (`*.test.ts`, `*.test.tsx`) and without files below a `fixtures/` directory | 1 to 3 | at most 5 |
| Components: different directories of `src/shared`, `src/controller`, `src/supervisor`, `src/server`, `src/window`, `src/cli`, `src/agentcmd` in `Files` | 1 | at most 2 |
| Steps | at most 6 | at most 8 |
| Requirements in `Implements` | at most 4 | at most 8 |
| Rows of the table Tests | at most 5 | at most 8 |

For each card: at most 80 lines, at most 400 characters in one step, at most 12 entries in `Gives` and 12 in `Uses`, at most 300 characters in a signature.
`src/testing/`, `tests/`, `scripts/` and `images/` are not components.

### How to split a card

A card above a limit becomes two to four cards. Do not shorten the text to get below a limit.

1. Split at the border of a component, the lower layer first: `src/shared`, then `src/supervisor` or `src/controller`, then `src/server`, then `src/cli`, `src/agentcmd` or `src/window`.
   The end-to-end test or browser test goes into the last part. Each part has a test of its own that passes at its end.
2. If the card has one component, split by requirement: each part implements a group of requirements that one test file shows.
3. The first part keeps the identifier. The next parts get the letters `b`, `c` and `d`: `M3-S5-T04`, `M3-S5-T04b`. No other card gets a new identifier.
4. Each part is a complete card. Part `b` has the first part in `Depends on` and takes what it needs from it through `Uses`.
   A card of the sprint that had the old card in `Depends on` gets the last part.
5. Each requirement is in `Implements` of exactly one part. A second part that shows more of it has it in `Secondary`.
6. Correct the header field `Tasks` and the card lists in `## Deliveries`. A sprint has at most 15 numbered cards and at most 24 cards with the parts.

## Files

- Each entry is `create`, `change` or `delete`, then one exact path in backticks, then if necessary a short note in parentheses: ``change `package.json` (script `lint`)``.
- No directory, no pattern with `*`, no "the module that ...", no "or". A list in braces is permitted: `` `src/testing/fixtures/typecheck/{absent,index}.ts` ``.
- `create` is for a path that no earlier card creates. `change` and `delete` are for a path that an earlier card creates.
  If that card is in the same sprint, it is in `Depends on`.
- Each file that a step or a test changes is in `Files`, also `package.json`, `bun.lock`, a workflow file and the test file.
- If you do not know the path of a thing from an earlier card, look in `docs/build/names.md`, then run `python3 docs/build/tools/plan.py names <text>`.
- A move is `delete` of the old path and `create` of the new path.

## Gives and Uses

`Gives` lists the names that this card makes or changes and that a later card needs. `Uses` lists the names from earlier cards that this card needs.
The two lines are the contract between cards. The tool builds one registry from them: `python3 docs/build/tools/plan.py names`.

Form of one entry, in one line:

```text
  - `name` in `path`: `signature`                  (Gives)
  - `name` in `path`: `signature` (M2-S1-T02)      (Uses: the card that gives it)
```

What a name is, and its signature:

| Thing | Name | Signature |
| --- | --- | --- |
| Function | `runProgram` | The full head: `runProgram(argv: string[], options?: { timeoutMs?: number }): Promise<Outcome<RunResult, "not_found">>` |
| Type with at most 6 fields, union | `RunResult` | The full type: `type RunResult = { exitCode: number; stdout: string; stderr: string }` |
| Larger type, interface, class | `Clock` | The head and the members that other cards call: `interface Clock { now(): number; after(ms: number, run: () => void): () => void }` |
| Type of a table of a specification | `WorkspaceRecord` | The head and the table: `type WorkspaceRecord // the fields of table 4 of docs/specs/interfaces/data-model.md` |
| Constant | `OUTPUT_LIMIT_BYTES` | With its value: `const OUTPUT_LIMIT_BYTES = 1048576` |
| React component | `SignView` | With its properties: `SignView(props: { sign: Sign; cause?: string }): ReactNode` |
| Server method, link message | `agent.say` | Parameters and result: `agent.say({ id: string; text: string }): Delivery`. The path is the file with its schema |
| Command of the CLI or of an agent | `mindhead send` | The syntax line: `mindhead send <workspace> <text> [--force]`. The path is the file with its `run` |
| File that is used as a file (script, fixture, image definition, program of a stand-in) | the path | Omit `` in `path` ``. The signature is the command that runs it, or one line that says what it holds: `sh scripts/e2e/sshd-start.sh` |

Rules:

- `Gives`: the path is in `Files` of the card. Give a name only if a later card needs it, and each name that a later card needs.
- `Uses`: copy the entry from `Gives` of the giving card, character for character, and add the card. `plan.py check` compares them.
  The giving card is in an earlier sprint, or it is in `Depends on` (directly or through other cards).
- One name is one thing in the whole plan. Two cards never give the same name in two files.
- A card that changes a signature (a new parameter, a new member, a new value of a union) has the name in `Gives` again, with the full new signature.
  Later cards copy the newest one. A card that only adds an entry to a list or a table (a command to `COMMANDS`, a method, a row) changes no signature and gives the new entry under its own name.
- Each name of the registry that a step or a test of the card has in backticks is in `Uses`. The tool examines this.
- These names need no entry, each card can use them: `Outcome`, `UnknownCause`, `Found`, `success`, `failure`, `unknown`, `found`, `ABSENT`, `Bug`, `assertNever`,
  `Secret`, `parseSecret`, `OutsideText`, `OutsideSource`, `outsideText`, `Clock`, `IdSource`. `conventions.md` section 5.7 has their signatures.
- A shared name of `docs/build/names.md` has the path and the signature of that file, and the card that the file names gives it.
- Do not write "find the export", "if it has a different name, use that" or "the file that ...". Find it yourself and write it down.

## Steps

- A step is one action with a result that can be seen: "Create ... with ...", "Add the case ... to ...", "Make ... return `unknown` when ...".
- A step that makes an exported name says what the name does. Its signature is in `Gives` and is not repeated in the step, unless the step explains a parameter.
- Give the decision, not the question. Not "choose a suitable limit", but "use `OUTPUT_LIMIT_BYTES = 1048576` (TRN-23)".
- Give the three results where the card has a remote operation: what gives `success`, what gives `failure` with which `reason`, what gives `unknown`.
- Give the exact text of each message, question and output line that a test compares.
- Each file path in a step is in `Files`, or is the path of a `Uses` entry. Write a path that is only test data as a text in quotes: `checkSource("src/a.ts", text)`.
- Do not copy requirement text. The executor reads it with `plan.py req`. A value that a step needs (a path, a limit, a mode) is in the step, with its identifier.
- Do not write a step for what `AGENTS.md` orders: tests first, the run of the commands, the commit, the progress record.
- Do not name a file of an older implementation.

## Tests

- A test name is `<identifiers with spaces>: <what the test asserts>`. The executor uses it unchanged. Two tests never have the same name.
- Each requirement of `Implements` is at the start of at least one test name.
- An identifier at the start of a test name is in `Implements` or in `Secondary`, and each identifier of `Secondary` is in a test name.
  `Secondary` is for a requirement that a test of this card shows in part, and that a different card or sprint has in `Implements`:
  a requirement that an earlier sprint carried to this sprint, or one that a neighbor card implements.
- A card with `Implements: none` and no `Secondary` has test names without identifiers, or the row `| (none) | | The commands of Acceptance show the result. |`.
- `File` is the exact path in backticks, or `same` for the path of the row above. The path is in `Files`.
- `Asserts` says what the test sets up, what it does, and the exact value that it compares: a text in backticks, a number, an exit code, a name.
  Not "works", "correctly", "properly", "as expected", "names the cause". Write the text that names the cause.
- Give the kind by the path: `src/**` is a unit test, `tests/e2e/` needs an engine, `tests/browser/` needs a browser.

## Acceptance

- Only commands with a result that passes or fails. One command in one line. The narrow commands first.
- The last command is `bun run check`. Only M0-S1-T01 to M0-S1-T04 omit it, because the command cannot pass before M0-S1-T05.
- `Expected:` has one result for each command, in the same sequence, with `;` between the results.
- The result of a `bun test <files>` command is `<n> pass`, `0 fail`. `<n>` is the number of all test rows of these files in the plan up to this card:
  the rows of this card and the rows of earlier cards for the same files. `plan.py check` gives the number.
  With `-t "<text>"` it is the number of those rows whose name contains the text.
- A card with an end-to-end test has `bun test tests/e2e/<file>`, a card with a browser test `bun test tests/browser/<file>`.

## Done when, Out of scope, Common mistakes

- `Done when`: two to five items, as `- [ ]`. Each one is a fact about the code that the tests could miss
  (a name is exported from one place only, a constant has its requirement comment, no second form of a thing).
  Do not repeat what holds for each task. The executor does not tick the boxes.
- `Out of scope`: use it when a later card continues the subject, so that the executor stops at the border. Name that card.
- `Common mistakes`: the faults that the design rules name: a failure read as absent, a missing `unknown` case,
  a default value after an error, a secret in a log, a sleep in a test, a second name for one thing.
