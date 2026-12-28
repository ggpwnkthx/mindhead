# Procedure of the hardening pass

You harden the task cards of some sprint files. Other writers harden the other files at the same time.
After the pass, an executor with no memory, no search and a low-cost model must be able to do each card from the output of `python3 docs/build/tools/plan.py card <id>` alone.
`docs/build/review/reading-test-1.md` shows what such an executor could not do with the cards as they are. Read it one time.

## 1. What you have

| File | Use |
| --- | --- |
| `docs/build/templates/task.md` | The form of a card and each rule. It is the law. This file is only the procedure. |
| `docs/build/templates/sprint.md` | The form of a sprint file. |
| `docs/build/names.md` | The one path and name of each thing that more than one sprint uses, and the wrong names in use. |
| `docs/build/conventions.md` | The decisions. New: sections 5.1 (eight causes, `externalText`), 5.7, 6.5, 6.7, 7 and 10. |
| `docs/build/roadmap.md` | The requirements of each sprint. New: the sections "Parts that an early sprint makes and a later sprint extends" and "Checks by a person". |
| `docs/build/review/carried-open.md` | The rows of the Carried tables that have no card in their target sprint, by target sprint. |
| `python3 docs/build/tools/plan.py check --local <your files>` | Your work list: each error, by card, with its fix. |
| `python3 docs/build/tools/plan.py names <text>` | Where a name is: file, signature, giving card, using cards. |
| `python3 docs/build/tools/plan.py card <id>` | The card as the executor gets it, with the names of `Uses`. |

Three sprint files show the standard. Read them before you start:

- `docs/build/m0-foundation/sprint-01.md`: all 14 cards, 0 errors.
- `docs/build/m3-agent/sprint-05.md`: the cards M3-S5-T04, M3-S5-T04b and M3-S5-T04c (section 4).
- `docs/build/m6-release/sprint-07.md`: the cards M6-S7-T02 to M6-S7-T02d (section 4).

## 2. Order of work

Do the sprint files in the sequence of `roadmap.md`. In one file, do the cards from the first to the last: a card uses what the cards before it give.

For each sprint file:

1. Run `python3 docs/build/tools/plan.py check --local <file>` and read the errors of the file `(the file)` first: header, requirements, coverage.
   If the header has a requirement that no card implements, or a card implements one that the header does not have, see section 8 (moved requirements).
2. For each card, in sequence, do the eight steps of section 3.
3. Add the cards for the carried rows of this sprint (section 6).
4. Set `Tasks:` in the header to the number of cards, with the parts.
5. Run the check again until it prints `0 errors` for the file. Read the list "To confirm after the merge" and put it into your report (section 7).

## 3. The eight steps for one card

1. **Files.** Make each entry `create`, `change` or `delete` with one exact path in backticks. No "the module that ...", no directory alone, no "and", no "if it is absent".
   Find the path: `plan.py names <text>`, `names.md`, or the `Files` lines of the earlier cards (`grep -n "<file name>" docs/build/m*/sprint-*.md`). Use `create` only in the first card that makes the file.
   Add each file that a step changes. If a step only reads a file, the name that it reads goes into `Uses`.
2. **Wrong names.** Replace each name that the check reports as `wrong-name` (section 5).
3. **Gives.** Write one entry for each exported name, file, method, command or message of this card that a later card uses, with its file and its full signature.
   To find the later uses: `grep -n "<name>" docs/build/m*/sprint-*.md`. If no later card uses a name, do not give it. If the card gives nothing: `- Gives: none`.
   Take the signature from the step text. If the step has only a part of it (`startGitServer(root: string)` without a result type), complete it now: you decide it, by the rules of `conventions.md` section 5.
   Then remove the long signature from the step, and say in the step what the name does.
4. **Uses.** Write one entry for each name from an earlier card that a step or a test of this card needs. Copy the entry from `Gives` of that card, character for character, and add the card in brackets.
   Replace each "of M2-S6", "the receiver of link events", "(to find it, `bun run trace ...`)" and "the file that ..." in the steps by the name, and put the name into `Uses`.
   The names of `conventions.md` section 5.7 need no entry.
5. **Steps.** One action in one step, at most 400 characters. Give each decision: the exact value, the exact text of each message that a test compares, the three results of each remote operation.
   Remove steps that `AGENTS.md` orders ("write the test first", "show the failure first", "run the check"). Keep a real instruction of that kind only as a `Common mistakes` line.
6. **Tests.** Each row has a name, an exact file (or `same`), and an assertion with the exact value: the text, the number, the exit code, the name of the field.
   An identifier at the start of a test name is in `Implements`, or you add it to the new line `Secondary` (after `Implements`).
   Say in the assertion, or in a step, how the test makes its condition: which stand-in, which function of it, which value. An executor cannot invent "the state changes during the paste".
7. **Acceptance.** One result in `Expected` for each command, with `;` between them. The last command is `bun run check`.
   For `bun test <files>` the result is `<n> pass`, `0 fail`, where `<n>` is the number that the check prints: the test rows of these files in this card and in the earlier cards.
8. **Size.** If the check reports `size` or `lines`, split the card (section 3.1). Then run `plan.py card <id>` and read the output as the executor: is there a name, a path, a value or a text that you would have to search for or guess? Then it is not done.

### 3.1 How to split a card

`templates/task.md` has the limits: a small card has at most 3 source files of 1 component, 6 steps, 4 requirements and 5 tests; a medium card at most 5 source files of 2 components, 8 steps, 8 requirements and 8 tests. Each card has at most 80 lines, and at most 12 entries in `Gives` and in `Uses`.

- Split at the border of a component, the lower layer first: `src/shared`, then `src/supervisor`, then `src/controller`, then `src/server`, then `src/cli` or `src/window`, then the end-to-end test. Or split by groups of requirements.
- The first part keeps the identifier. The next parts get the letters `b`, `c`, `d`: `M3-S5-T04b`. Never give a card a new number: other cards name it in `Depends on`.
- Each part depends on the part before it. Each part has its own tests and its own Acceptance, and `bun run check` passes after each part.
- Each requirement stays in `Implements` of exactly the part that shows it. A part that shows a requirement of a different part in one more test has it in `Secondary`.
- A sprint has at most 15 numbered cards and at most 24 cards with the parts. If a sprint would pass 24, say so in your report and split no more.

## 4. The two worked cards

### M3-S5-T04, now three cards

The reading test (items 9 to 14) found: types without a path (`AgentRun`, the request), a field that two cards name differently (`authorization` and `force`), a file that the steps change and `Files` does not have, tests that assert terminal bytes on a function without a terminal, texts that are not exact, a count of tests that is wrong, and one step with four actions.

| Fault | Repair, and where you see it |
| --- | --- |
| One card changes the supervisor, the controller, the command line and an end-to-end test | Three cards at the component borders: `T04` (supervisor), `T04b` (controller), `T04c` (command line and end-to-end test). Each has `bun run check` at its end. |
| `checkInput(run: AgentRun, request, terminalId)`: two types are not known | `checkInput(state: MachineState, request: { authorization?: string }, terminalId: string)`. `MachineState` is in `Uses` with its file, its full type and the card `M3-S4-T03`. |
| The executor cannot know how `Deliveries` gets the state and the terminal | The earlier cards T01 and T02 got `Gives` entries for `DeliveryDeps` and `Deliveries`. T04 copies them into `Uses`. A hardening writer adds the `Gives` of an earlier card of the same file when a later card needs it. |
| "send the identifier as `force`" against the field `authorization` | T01 says it one time: the parameter `force` of `agent.say` goes into the field `authorization` of the link request. T04c has the entry `agent.say({ id: string; text: string; force?: string }): Delivery` in `Uses`. |
| "names the question" | The exact texts: `The harness asks: "<question>". Terminal: <terminalId>.` in a step of T04b, and a test that compares one complete message. |
| Tests for bytes in a file that has no terminal | The pure function has its two tests in `input-check.test.ts`. The three tests for bytes are in `deliver.test.ts`, and each assertion says what the test function `write` does and what it counts. |
| "its list has the 5 tests of this card" | `14 pass`, `0 fail`: the rows of the two files up to this card. The check gave the number. |
| DLV-17 was in a test name of a card that did not show it fully | `Implements: DLV-17` is in T04b, which makes the controller check. T04 has `Secondary: DLV-17` for its one test. |

### M6-S7-T02, now four cards

The reading test (items 27 to 33) found: `change the module that a failed attack shows`, no named function that starts two workspaces or lets an agent run a command, addresses and ports that are not given, a resolver stand-in without an interface, `THR-31` in test names without `Implements`, and assertions without an observation.

| Fault | Repair, and where you see it |
| --- | --- |
| No helper for "two workspaces" and "the agent runs" | `T02` makes them first: `startAttackPair`, `runAsAgent`, `attackResult` in `src/testing/attack-pair.ts`, with their signatures in `Gives` and a small end-to-end test of their own. |
| A helper of an earlier sprint lacks an option | `T02` has `change src/testing/scripted-workspace.ts` in `Files` and gives `startScriptedWorkspace` again with the full new signature. `names.md` names the card in "Extended in". |
| `change the module that a failed attack shows` | Removed. A test card changes no product file. If an attack succeeds, the executor writes a question: that is a fault of an earlier card. `Done when` of `T02d` says it. |
| Seven attacks in one card | `T02b` (data: T-11, T-12), `T02c` (network: T-13, T-5), `T02d` (gate: T-6, T-42). |
| "each address of workspace 1", "a server", "fails" | The exact commands (`curl ... -w '%{http_code}'`), the port 8000, where the addresses come from (`listContainers`), and the local function `connectResult` with the exit codes 7 and 28 and the code `403`. |
| `changing-resolver.ts` without an interface; no way to point the gate at it | `makeChangingResolver(first, later)` gives the function `resolve` that `startProxy` of M2-S3-T08 takes as a parameter. The test runs the real proxy in the process. No container, no new setting of the product. |
| `THR-31` in each test name | `Secondary: THR-31` in the four cards. M6-S7-T01 has it in `Implements`. |
| T-5 lacked `open`, T-13 had it | `T02c` has one test for each mode, and its `Out of scope` says why T-5 has no test in the mode `open`. |
| `6 pass` for 7 rows of two files | `bun test ... -t "T-13"` gives `3 pass`; the file gives `8 pass` (3 rows of T02b and 5 of T02c). |

Both cards use names of earlier sprints that are not yet hardened (`E2eTarget`, `readEngine`, `listContainers`, `startProxy`, `MachineState`, `lastAgentStatus`).
Their entries in `Uses` say what the card needs. The check lists them under "To confirm after the merge". Section 7 says what to do with such names.

## 5. Wrong names

`names.md` has, for each shared thing, the column "Not": the names and paths that some cards use for it. The check reports each one as `wrong-name` and names the row.

1. Replace the path and each exported name by those of the row. A wrong path that ends with `/` is a directory: move each file of it to the place that the row gives (`src/server/calls/harness.ts` becomes a part of `src/controller/harnesses/calls.ts`, with `harnessHandlers(controller)`).
2. If your card is the one in "Made in", it creates the file and gives the names with the signatures of the row. If the row has a name without a signature, you write the signature in `Gives`.
3. If your card is not the one in "Made in", it says `change` (or only uses the name). A second helper for the same thing is removed, not kept: `startWindowServer` becomes `BrowserTarget.open({ parts })`, `HostOutcome<T, R>` becomes `Outcome<T, R>` with `externalText`.
4. `CATALOG` is wrong in two places: the list of the server methods is `METHODS` in `src/shared/api/method.ts`, and the catalog of the link methods is `LINK_CATALOG` in `src/shared/link/catalog.ts`. `Handlers` of the link session is `LinkHandlers`. The interface of the chat readers is `ChatRecordReader`.
5. If you find one more thing that two sprints name differently and `names.md` does not have: use the name of the earlier sprint, and put the case into your report. Do not edit `names.md`.

## 6. Carried rows

`docs/build/review/carried-open.md` has a section for each target sprint. For each of your sprints:

1. A row whose last column names a card: read that card. If a test of it shows the row, add the requirement to `Secondary` of the card and to the start of the name of that test. If not, treat the row as the next case.
2. A row with `none: add a card`: write a card. One card takes up to four rows of one subject (one page, one command, one function). It has `Implements: none`, the requirements in `Secondary`, and one test for each row whose name starts with the requirement.
   Put such cards after the last card of the sprint's own work and before the demonstration card, with the next free numbers. The demonstration card stays the last and gets the new cards in `Depends on` only if its script shows them.
3. The carry sprints (M2-S11, M3-S15, M3-S16, M4-S12, M4-S13, M5-S12, M6-S8b) have only a skeleton file. Write their cards from their sections of `carried-open.md`, then a last card with the demonstration script that the skeleton names, and make the Deliveries exact with the card identifiers.
4. A window page or view that you add goes into the page list of the accessibility tests: the card has `change src/testing/window-pages.ts` in `Files`.
5. Do not change the Carried table of the source sprint, unless that file is yours and the row is wrong. If a row cannot be shown in its target sprint, say so in your report.
6. M6-S9: the rows for M6-S9 and each row of the section "Checks by a person" of `roadmap.md` become steps of `docs/release/checklist.md` (card M6-S9-T13), and one test compares the checklist with that list.

`python3 docs/build/tools/plan.py carried | grep -- '-> <sprint> '` shows the rows of one sprint with the card that the tool found for each, or `OPEN`.

## 7. Names of sprints that are not yours

`check --local <your files>` examines your cards against each other fully. A `Uses` entry whose giving card is in a file of a different writer is compared with `names.md` only, and is listed under "To confirm after the merge".

- The giving card is the first card that creates the file of the name (`plan.py names <name>`, or `grep -n "create \`<path>\`" docs/build/m*/sprint-*.md`).
- If `names.md` has the signature: copy it. Then nothing is left to confirm.
- If not: read the step of the giving card and write the signature that it implies, completed by the rules of section 3 step 3. The writer of that card does the same from the same text.
- If no earlier card makes what your card needs (as `lastAgentStatus` in M3-S5-T04b): name the earliest card that has the data, write the signature that you need, and put the case into your report under "Requested from other sprints".
- Never solve it with a second helper of your own, and never with "find the export".
- After the merge, one pass makes the two sides equal. The rule is: `names.md` wins, then the `Gives` of the giving card. The using card copies.

## 8. Decisions of the frame that change cards

These changes come from `conventions.md`, `names.md` and `roadmap.md`. The check reports most of them. The writer of the named sprint makes them.

| Sprint | Change |
| --- | --- |
| M1-S1 | `HostOutcome`, `HostCause`, `hostFailure`, `hostUnknown` and `host-outcome.ts` go away: `Outcome` has `externalText`, and `UnknownCause` has the causes of table 1 (`conventions.md` 5.1). `runEngineCommand` is `readEngine` and `changeEngine`. |
| M1-S3 | M1-S3-T02 also creates `src/testing/public-access.ts` with `requirePublicAccess` (`conventions.md` 6.7). Each program of the cards M3-S6-T01, T13, T14, M3-S7-T01, M5-S9-T11 and of M6-S9 that contacts a public server calls it first, and its Acceptance command sets `MINDHEAD_ALLOW_PUBLIC=1`. |
| M2-S1, M2-S9 | DAT-24 is now a requirement of M2-S9. The ownership volume: `conventions.md` 10.2. `M2-S9-T02b` (new, moved from M6-S4) makes the machine identifier, and M2-S9-T03 uses it. |
| M2-S3, M2-S5, M3-S3, M5-S1 | The program for containers has the entry `src/container/main.ts` (`conventions.md` 10.3): M2-S3-T02 creates it and `runSupervisorProgram`; M3-S3-T06 creates `src/agentcmd/main.ts` with `runAgentProgram`; M5-S1-T02 makes no `dist/mindhead-agent`. M0-S1 is not changed: the row for `src/container/` of the import table is added to `scripts/check-rules.ts` by M2-S3-T02. |
| M2-S5, M2-S6 | `LINK_CATALOG`, `LinkHandlers`; `requestChange` and `requestRead` are in `src/controller/transport/workspace-link.ts`. CMP-9 is now in M5-S1, LNK-30 in M3-S7. |
| M3-S1, M3-S2, M4-S1 | The method definitions, handlers and the command table have the one place of `names.md`. M3-S2-T09 creates `src/shared/effect.ts`. M4-S1 changes `method.ts`, it does not create a second catalog. CMP-17, CMP-40, CMP-43 and API-4 are now in M4-S2. |
| M3-S5 | M3-S5-T14 has no option `--revision` (`conventions.md` 10.4). CLI-22 is now in M5-S10. T01 to T03 have `Gives` already; complete their other lines. |
| M3-S11, M3-S12 | SNP-30 is now in M3-S12. New carried rows SNP-27 and SNP-28 for M3-S12. The snapshot code uses `runSafeGit`, `buildTrees` and `takeCheckpoint` of M3-S10-T09. |
| M4-S2, M4-S3 | `ConnectionStatus` is made in M4-S2-T04. M4-S3-T01 gives the list `PAGES`; M4-S3-T03 creates `src/window/navigation/dialog.tsx`; M4-S3-T11 creates `src/window/navigation/view-preferences.ts`. |
| M4-S12, M5-S12, M6-S8b | The Environment view: M4-S12 makes it with the network and the isolation, M5-S12 adds the skills, M6-S8b the devices. M4-S12 must exist before M6-S2-T14 registers its panel. |
| M5-S6 to M5-S11, M6-S1, M6-S2 | The window cards M5-S6-T13, M5-S7-T11, M5-S8-T14, M5-S10-T10, M5-S11-T10, M6-S1-T14 and M6-S2-T14 use `registerSettingsPart` and `SETTING_PLACES` of M4-S3-T11. |
| M6-S4, M6-S5 | The card of the machine identifier left M6-S4: the old M6-S4-T12 is now T11 and T13 is T12. M6-S4-T07 changes `src/shared/tar.ts` (`makeTar` of M1-S1-T13), it makes no `writeTar`. CLI-63 is now in M6-S5. |
| M6-S6 | Tests of real time: `conventions.md` 6.2. The reference workload uses the stand-ins of 6.5 and has none of its own. |
| M6-S9 | The list "Checks by a person" of `roadmap.md`, and the release gate for the real trials (new delivery of M6-S9 in `roadmap.md`). |

A requirement that moved is reported as `ids` (the old sprint still has it in a card) and as `coverage` (the new sprint has no card for it). In the old sprint: move it from `Implements` to `Secondary` if a test of the card keeps its name, else remove it. In the new sprint: add it to `Implements` of the card that shows it.

## 9. What you do not touch

- `docs/specs/`, and each file outside `docs/build/`.
- The frame: `README.md`, `AGENTS.md`, `conventions.md`, `names.md`, `roadmap.md`, `milestones.md`, `progress.md`, `questions.md`, `spec-gaps.md`, `templates/`, `prompts/`, `tools/`, and the files of `review/`. If one of them is wrong, say so in your report.
  Do not run `plan.py milestones` and do not make `carried-open.md` again: one pass does it after the merge.
- Sprint files of other writers, and `m0-foundation/sprint-01.md`.
- The requirements of a sprint header and of `roadmap.md`. The identifier and the title of a card (a split adds letters; a new card gets the next free number).
- The meaning of a card. You make it exact, you do not design it again. If a card is wrong (two cards contradict, a step cannot work), repair the smaller side and say so in your report.
- The rules that stay: no card names the tool or the model that executes the plan, or their makers. No card depends on or mentions an older implementation. A literal value of the harness of the first complete case comes from the facts file or a fixture, never from memory (`conventions.md` 10.1).
- A value that the specifications lack: keep it, with the words "addition to the specification" in the step, and list it in your report for `spec-gaps.md`.

## 10. Commands that must pass, and your report

```sh
python3 docs/build/tools/plan.py check --local <your sprint files>
python3 docs/build/tools/plan_test.py
git diff --stat -- docs/specs src
```

Expected: `<n> sprint files examined, 0 errors` (a number "to confirm after the merge" is permitted); `33 cases, 0 failed`; no output.

The check of all files (`plan.py check` without a file) still has the errors of the other writers. That is expected.

Your report has, in this sequence: the sprints and the number of cards before and after; the cards that you split; the carried rows that you could not place; the list "To confirm after the merge" by giving card; "Requested from other sprints"; new additions to the specifications; faults of the frame.
