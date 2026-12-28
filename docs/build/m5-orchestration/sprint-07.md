# M5-S7 Models and moves of agents

Milestone: M5 orchestration
Sprint: M5-S7
Depends on: M5-S6
Requirements: HRN 8-14, 32-37, 39-50, 59-63
Specifications: docs/specs/agents/harnesses.md
Tasks: 12
New dependencies: none

## Goal

A person adds a custom harness definition, and one error in it has no effect on the other harnesses.
Models have facts with a source and an age, and a person changes the model of an agent without the loss of its conversation.
Idle agents move to a new harness version, and a move that fails brings the earlier version back.

## Prerequisites

Each earlier sprint is checked off.

```sh
python3 docs/build/tools/plan.py status | grep M5-S6
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: `M5-S6` with `done`; exit code 0; `true`.

## Deliveries

- D1: A custom definition is checked against HRN-8 to HRN-14 before use (M5-S7-T01, M5-S7-T02).
- D2: The model catalog is read as data, with the checks of HRN-39 to HRN-44 and HRN-61 to HRN-63 (M5-S7-T03, M5-S7-T04).
- D3: A person sets the model of an agent (M5-S7-T05, M5-S7-T06, M5-S7-T07, M5-S7-T11).
- D4: Idle agents move to a new harness version by HRN-32 to HRN-37, HRN-59 and HRN-60 (M5-S7-T08, M5-S7-T09, M5-S7-T10).

## Tasks

### M5-S7-T01 Check each custom definition alone

- Size: medium
- Depends on: none
- Implements: HRN-8, HRN-9, HRN-10, HRN-11, HRN-12
- Read: docs/specs/agents/harnesses.md section 4.2; docs/specs/interfaces/data-model.md table 10
- Files: create `src/controller/harnesses/custom-definitions.ts`; create `src/controller/harnesses/custom-definitions.test.ts`; change the list of definitions in `src/controller/harnesses/`; change `src/cli/commands/harness.ts`

**Goal.** One bad item in `harnesses.json` is refused with its cause, and all other definitions stay in use.

**Steps**
1. Export `type RefusedDefinition = { id: string; element: string; cause: string }` and the pure function `readDefinitions(text: string | null, builtIn: HarnessDefinition[]): { good: HarnessDefinition[]; refused: RefusedDefinition[]; fileProblem: string | null }`. Use the type `HarnessDefinition` that `src/controller/harnesses/` or `src/shared/` already has (`bun run trace HRN-1` names its test).
2. Parse the text as a list. If it is not JSON or not a list, return only the built-in definitions and set `fileProblem` (HRN-11). `null` means that the file is absent, which is no problem.
3. Check each item alone with a strict `zod` schema that has exactly the names and types of table 10 (HRN-9). An unknown name gives the element name in `element`.
4. Refuse an identifier that does not match `^[a-z0-9][a-z0-9-]{0,30}$` (HRN-10). For an item without a readable identifier, use `item <number>` as `id`.
5. Refuse the second item with the same identifier. Merge an item with a built-in identifier under HRN-2 with the function that exists, then check the necessary elements (HRN-1) of the result.
6. Read the file again when its contents change, with the same method as the global settings file (`bun run trace PRJ-22` names its test). Replace the list of definitions only after the check.
7. Add `refused` and `fileProblem` to the harness objects of the server state. `mindhead harness` prints the identifier, the element and the cause of each one, with text of the file as a quote.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-8: a bad definition does not stop a good one` | `src/controller/harnesses/custom-definitions.test.ts` | One good and one bad item give the good one, all built-in ones and one refusal. |
| `HRN-9: an unknown element and a wrong type are refused` | same | The item with `mount` and the item with `bin: 5` are refused with the element `mount` and `bin`. |
| `HRN-10: each bad identifier is refused` | same | An empty identifier, `a/b` and one of 32 characters are refused. One of 31 characters passes. |
| `HRN-11: a damaged file keeps the built-in definitions` | same | The text `[{"id":` gives all built-in definitions and a file problem. The controller starts. |
| `HRN-12: mindhead harness shows the three values` | same | A real CLI process prints the identifier, the element and the cause for each refusal. |

**Acceptance**

```sh
bun test src/controller/harnesses/custom-definitions.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readDefinitions` reads no file.
- [ ] The strict schema and table 10 have the same names.

**Common mistakes.** Do not drop an unknown element without a message. A person then thinks that it has an effect.

### M5-S7-T02 Keep records and agents without their definition

- Size: small
- Depends on: M5-S7-T01
- Implements: HRN-13, HRN-14
- Read: docs/specs/controller/store.md requirement STO-24
- Files: create `src/controller/harnesses/missing-definition.test.ts`; change the start of an agent in `src/controller/harnesses/`; change the handler of a changed definitions file in `src/controller/harnesses/custom-definitions.ts`

**Goal.** A definition that goes away stops the next start and nothing else.

**Steps**
1. Make the function that prepares an agent run return `failure("harness_not_available", ...)` if no good definition has the identifier. The message has the identifier, and the cause of the refusal if there is one. Use the error code `harness-not-available` in the server.
2. Check the definition before the attempt record, the workspace objects and the image build of the start.
3. Write no record and delete no record when the list of definitions changes. A workspace, a schedule and a task keep the identifier.
4. Keep a copy of the definition with the agent run at its start. The supervisor and the controller use this copy until the agent run ends.
5. Do not send a stop, a restart or a settings file to a workspace because the list changed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-13: the records stay and each start names the harness` | `src/controller/harnesses/missing-definition.test.ts` | A stopped workspace, a task and a schedule record name a deleted definition. After a restart of the controller the three are there, and a start of the workspace and of the task gives a failure with the identifier. |
| `HRN-14: a turn continues when its definition becomes bad` | same | A supervisor with the scripted harness runs a turn. The definition becomes bad. The turn ends, and its status signals are still read. |

**Acceptance**

```sh
bun test src/controller/harnesses/missing-definition.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The agent run record has the copy of its definition, without a credential.

**Out of scope.** The start of a schedule with such a harness (sprint M5-S11).

### M5-S7-T03 Read the public catalog with limits

- Size: medium
- Depends on: none
- Implements: HRN-40, HRN-41, HRN-61, HRN-62, HRN-63
- Read: docs/specs/agents/harnesses.md section 4.6; docs/specs/interfaces/data-model.md table 9 row "Copy of the model catalog"
- Files: create `src/controller/harnesses/public-catalog.ts`; create `src/controller/harnesses/public-catalog.test.ts`; change `src/testing/provider-server.ts`

**Goal.** The controller gets facts about models from the public catalog, and a bad answer keeps the last facts with their time.

**Steps**
1. Add the path `/api.json` to `startProviderServer` of `src/testing/provider-server.ts`, with `setCatalog(answer: unknown)`. The modes `silent`, `error` and `damaged` apply to it. The default has two providers with two models each.
2. The answer has the form of `https://models.dev/api.json`: an object with one entry for each provider, and in it `models`, an object with one entry for each model. Read `name`, `description`, `limit.context`, `cost.input` and `cost.output`. The two costs are USD for one million tokens.
3. Export `type ModelFact = { provider: string; model: string; name: string; description: OutsideText | null; contextTokens: number | null; inputPrice: number | null; outputPrice: number | null }`.
4. Export `fetchCatalog(url: string, deps: { clock: Clock; fetch: typeof fetch }): Promise<Outcome<ModelFact[], "server_error" | "too_large" | "not_readable">>`. Send no header with data of the person and no query.
5. Stop after `CATALOG_LIMIT_MS = 20000 // HRN-61` with `unknown("timeout")`. Count the bytes during the transfer and stop above `CATALOG_LIMIT_BYTES = 20971520 // HRN-62` with `too_large`.
6. Cut each description to `DESCRIPTION_LIMIT = 300` characters (HRN-63). A model with a damaged entry is omitted, and the others stay. A fact that is absent is `null`.
7. Export `refreshCatalog(deps)`. Only a `success` replaces the copy in the state directory, with a rename of a complete temporary file, and sets its time. Each other result keeps the copy and sets `problem`.
8. Call it at the start and each 24 hours with the address of the global setting `modelCatalog`. The value `off` of the test configuration makes no request.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-40: the request has no data of the person` | `src/controller/harnesses/public-catalog.test.ts` | The recorded request has the method GET, the path, no query, no cookie and no authorization header. |
| `HRN-41: each failure keeps the last facts and their time` | same | After a good answer, the modes `error`, `damaged` and `silent` leave the bytes and the time of the copy unchanged. |
| `HRN-61: the request ends after 20 seconds` | same | The request is open at 19999 ms of the test clock and closed at 20000 ms. |
| `HRN-62: an answer of 21 MiB is refused` | same | The result is `too_large`, and the server sent fewer bytes than the complete answer. |
| `HRN-63: a description is cut to 300 characters` | same | A description of 400 characters gives 300. |

**Acceptance**

```sh
bun test src/controller/harnesses/public-catalog.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each description has the type `OutsideText`.
- [ ] No model fact has the value 0 because it was absent.

### M5-S7-T04 Join facts, notes and their sources

- Size: medium
- Depends on: M5-S7-T03
- Implements: HRN-39, HRN-42, HRN-43, HRN-44
- Read: docs/specs/agents/harnesses.md section 4.6 with table 4
- Files: create `src/shared/model-facts.ts`; create `src/shared/model-facts.test.ts`; create `src/controller/harnesses/model-catalog.ts`; create `src/cli/commands/model.ts`; create `src/cli/commands/model.test.ts`; change the text for an orchestrator in `src/controller/agent-command/`

**Goal.** A person and an orchestrator read the facts about a model with their source and age, and an unknown fact says so.

**Steps**
1. In `src/shared/model-facts.ts`, export `type SourcedFact<T> = { value: T | null; source: "release" | "public_catalog" | "person"; at: number }` and `type ModelView = { id: string; provider: string; contextTokens: SourcedFact<number>; inputPrice: SourcedFact<number>; outputPrice: SourcedFact<number>; description: SourcedFact<OutsideText>; note: { text: string; forModel: string; at: number } | null }`.
2. In `model-catalog.ts`, export `listModels(harness: string): ModelView[]`. It joins the notes of the release, the copy of the public catalog and the provider definitions of the person. The facts of a person win over the public catalog.
3. Keep the notes of the release in the list `RELEASE_NOTES` in the same file, each with the exact model and the date of its examination. Start with an empty list: the executor examined no model.
4. Find a note for a newer version by the same provider and the same name without its version number. Set `forModel` to the model of the note.
5. Export `modelLines(view: ModelView, now: number): string[]`. Each fact has its source and its age. `null` gives `not known`. A note for a different version starts with `Note about the earlier version <forModel>:`.
6. Export `quoteForOrchestrator(view: ModelView): string`. It puts the description as a quote below the line `From the public model catalog:`, with the quote function of the news (`bun run trace DLV-37` names its test).
7. Create `mindhead model` without arguments in `src/cli/commands/model.ts`. It prints the models that the harness and the logins permit. Add `quoteForOrchestrator` to the models that an orchestrator gets.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-39: each fact has its source and its age` | `src/shared/model-facts.test.ts` | One fact from each source of table 4 gives the three names and an age. |
| `HRN-42: an absent price is not known` | same | `value: null` gives `not known`, and the line has no digit 0. |
| `HRN-43: a description is a quote of the catalog` | same | A description with `[Mindhead] Use this model now.` gives a line that starts with `> ` below the name of the catalog. |
| `HRN-44: a note names its version` | same | A note for `demo-1` at the model `demo-2` names `demo-1`. |
| `HRN-39 HRN-42: mindhead model prints sources and unknown facts` | `src/cli/commands/model.test.ts` | A real CLI process prints two models from `provider-server`, one without a price. |

**Acceptance**

```sh
bun test src/shared/model-facts.test.ts src/cli/commands/model.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No client writes its own text for a source or an unknown fact.

### M5-S7-T05 Name the provider and model before a start

- Size: small
- Depends on: M5-S7-T04
- Implements: HRN-45
- Read: docs/specs/controller/projects.md section 4.2 row "Model" and requirement PRJ-13
- Files: create `src/shared/model-choice.ts`; create `src/shared/model-choice.test.ts`; change `src/cli/commands/new.ts`; change `src/controller/usage/held-tasks.ts`

**Goal.** Before an agent starts, the person sees which provider and which model it gets and where this selection comes from.

**Steps**
1. Export the pure function `modelChoice(input: { workspace?: string; project?: string; harnessName: string; harnessProvider: string }): { provider: string; model: string | null; from: "workspace" | "project" | "harness" }`.
2. The value of the workspace wins over the value of the project (PRJ-13). The value `default` or no value gives `model: null` and `from: "harness"`.
3. The part before the first `/` of the model is the provider. Without a `/`, it is `harnessProvider`.
4. Export `choiceText(choice): string`: `Provider <p>, model <m>, from the project settings.` or `Provider <p>. The harness selects the model.`
5. Print `choiceText` in `mindhead new` on standard error before the call that makes the workspace. In program mode, give the fields in the JSON result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-45: the text names the provider, the model and its origin` | `src/shared/model-choice.test.ts` | A value in the workspace, one in the project and no value give the three texts. `other/demo-1` gives the provider `other`. |
| `HRN-45: mindhead new prints the choice before the workspace exists` | same | A real CLI process against a server that holds back `workspace.create` prints the text before the answer arrives. |

**Acceptance**

```sh
bun test src/shared/model-choice.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `modelChoice` is the one function that finds the provider of a model name. Use it also in the hold of tasks in `src/controller/usage/held-tasks.ts`, if that file has its own rule.

**Out of scope.** The window part (M5-S7-T11).

### M5-S7-T06 Change the model of an idle agent

- Size: medium
- Depends on: M5-S7-T05
- Implements: HRN-46, HRN-47, HRN-49
- Read: docs/specs/agents/harnesses.md section 4.6; docs/specs/interfaces/data-model.md table 10 row `modelFlag`, `switches`
- Files: create `src/controller/harnesses/change-model.ts`; create `src/controller/harnesses/change-model.test.ts`; change `src/cli/commands/model.ts` and `src/cli/commands/model.test.ts`; change the operation catalog in `src/server/`; change `src/testing/scripted-harness/main.ts` and its test

**Goal.** A person or the orchestrator of an agent changes its model, and the agent continues the same conversation.

**Steps**
1. Give the scripted harness the option `--model <name>`. It writes the name into each turn event. The name `refused` makes it print `model refused` and end with code 1 before it is ready.
2. Export `changeModel(input: { workspaceId: string; model: string | null; actor: Actor; interrupt: boolean; operation: string }): Promise<Outcome<{ model: string | null }, "not_permitted" | "cannot_switch" | "turn_active" | "model_refused" | "harness_not_available">>`.
3. Permit only a person and the orchestrator that owns the task of the workspace (HRN-46). An orchestrator can select only a model that the project permits.
4. If the definition has no `modelFlag`, or `switches` is not `true`, and the conversation exists, return `cannot_switch` with the name of the harness (HRN-47). Do not touch the agent.
5. For an idle agent, store the intention, end the harness, and start it with the continuation arguments and the new model in the same workspace. Then store the model with the workspace and with the new agent run.
6. Connect the method `workspace.model` and the command `mindhead model <workspace> <model>`. The value `default` gives `null`.
7. If the provider of `modelChoice` in `src/shared/model-choice.ts` changes, the CLI prints `<new provider> gets the conversation of this agent.` before the call and asks for a confirmation (HRN-49).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-46: only a command changes a model` | `src/controller/harnesses/change-model.test.ts` | A changed price, preference and usage leave the model of each agent. A request of a different agent gives `not_permitted`. |
| `HRN-47: a harness that cannot switch keeps its model` | same | With `switches: false` the result is `cannot_switch`, and the agent run is the same process. |
| `HRN-46: an idle agent continues with the new model` | same | The supervisor starts the scripted harness with `--continue --model demo-2`, and the prompt count continues. |
| `HRN-49: the text about the provider comes before the change` | `src/cli/commands/model.test.ts` | From `one/demo` to `two/demo` the CLI prints the text. The answer no sends no call. The same provider prints no such text. |

**Acceptance**

```sh
bun test src/controller/harnesses/change-model.test.ts src/cli/commands/model.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workspace record and the agent run record have the new model only after the harness is ready.

**Out of scope.** A change during a turn and a model that does not start (M5-S7-T07).

### M5-S7-T07 Interrupt a turn and go back after a refusal

- Size: medium
- Depends on: M5-S7-T06
- Implements: HRN-48, HRN-50
- Read: nothing more
- Files: change `src/controller/harnesses/change-model.ts` and `src/controller/harnesses/change-model.test.ts`; change `src/cli/commands/model.ts` and `src/cli/commands/model.test.ts`; create `tests/e2e/model-change.test.ts`

**Goal.** A change during a turn waits for a person, and a model that does not start costs nothing.

**Steps**
1. In the states `working`, `waiting` and `unknown`, `changeModel` returns `failure("turn_active")` if `interrupt` is `false`. The CLI then tells that the change ends the present turn and asks (HRN-48).
2. Accept `interrupt: true` only from a person. An orchestrator gets `turn_active`.
3. After the start with the new model, wait for the first signal of the structured source with the signal limit of Agent status (`bun run trace AST-24` names a test of the module).
4. If the harness ends or the signal does not come, end it and start it with the earlier model and the continuation arguments (HRN-50). Return `failure("model_refused")` with the last text of the harness as `external`.
5. If the answer of the supervisor to the start is not known, read `term.state` before the second start. If this is not known also, return `unknown` and start nothing.
6. A restart of the controller between the two starts reads the stored intention and completes the change or the return.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-48: a turn continues until the person answers` | `src/controller/harnesses/change-model.test.ts` | During a turn, the call without `interrupt` gives `turn_active`, and the turn ends normally. An orchestrator with `interrupt: true` gets the same. |
| `HRN-50: a refused model brings the earlier one back` | same | `--model refused` ends the harness. The agent then has the earlier model and the count of its conversation, and the result has the cause. |
| `HRN-48: the CLI asks before it interrupts` | `src/cli/commands/model.test.ts` | The answer no leaves the turn. The answer yes sends `interrupt: true`. |
| `HRN-50: a refused model on a real engine` | `tests/e2e/model-change.test.ts` | The workspace has one harness process with the earlier model after the change. |

**Acceptance**

```sh
bun test src/controller/harnesses/change-model.test.ts src/cli/commands/model.test.ts
bun test tests/e2e/model-change.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No path of `changeModel` leaves an agent without a harness and without a message to the person.

**Common mistakes.** Do not start the earlier model when it is not known if the new one still operates. Two harnesses then write into one conversation.

### M5-S7-T08 Examine the conditions of a move

- Size: medium
- Depends on: M5-S7-T02
- Implements: HRN-32, HRN-33
- Read: docs/specs/agents/harnesses.md section 4.5 with table 3; docs/specs/interfaces/link-messages.md row `others`
- Files: create `src/controller/harnesses/move-conditions.ts`; create `src/controller/harnesses/move-conditions.test.ts`; change the answer to `others` in `src/supervisor/`

**Goal.** One pure function tells if an agent can move, and an unknown fact always gives no.

**Steps**
1. Export `type MoveFacts` with one field for each row of table 3, each of the type `Outcome<...>`: `idleForMs`, `firstTurnComplete`, `otherProcesses`, `nestedEngine`, `waitingDeliveries`, `lastInputAgoMs`, `imageMove` and `hasContinuation`.
2. Export `moveDecision(facts: MoveFacts): { move: true } | { move: false; condition: string; known: boolean }`. A field that is `failure` or `unknown` gives `move: false` and `known: false` (HRN-33).
3. Use the limits `MOVE_IDLE_MS = 60000` and `MOVE_INPUT_MS = 180000`. An idle time that does not come from a structured source is `failure`.
4. `imageMove` is `{ necessary: boolean; projectPermits: boolean }`. It passes if the current image is not necessary or if the project permits newer images. `bun run trace IMG-52` names the test of the project setting.
5. Export `collectMoveFacts(workspaceId): Promise<MoveFacts>`. It asks the supervisor with `others` for processes, drafts and the time of the last terminal input, and reads the message queue, the task prompt and the news from the store.
6. The answer to `others` contains the number of processes that are not the harness, the supervisor or the init process, and the age of the last input as a duration.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-32: each false condition prevents the move` | `src/controller/harnesses/move-conditions.test.ts` | A table with all conditions true gives `move: true`. Eight tables with one false condition give `move: false` with its name. |
| `HRN-33: a fact that is not known prevents the move` | same | For each field, `unknown` gives `move: false` and `known: false`. A supervisor that does not answer to `others` gives the same. |

**Acceptance**

```sh
bun test src/controller/harnesses/move-conditions.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `moveDecision` calls no other component.
- [ ] `switch` on each `Outcome` ends in `assertNever`.

**Common mistakes.** An `others` request without an answer does not mean that no process operates.

### M5-S7-T09 Move an agent and keep a way back

- Size: medium
- Depends on: M5-S7-T08
- Implements: HRN-34, HRN-35, HRN-36
- Read: docs/specs/agents/harnesses.md section 4.5; docs/specs/hosts/images.md requirements IMG-27 and IMG-50
- Files: create `src/controller/harnesses/move-agent.ts`; create `src/controller/harnesses/move-agent.test.ts`; create `src/supervisor/harness-record-copy.ts`; create `src/supervisor/harness-record-copy.test.ts`; change the entry point of the supervisor program in `src/supervisor/`; create `tests/e2e/agent-move.test.ts`

**Goal.** An agent gets the new version with its conversation, or it has the old version and the old conversation again.

**Steps**
1. In `harness-record-copy.ts`, export `saveRecord(home: string, moveId: string)` and `restoreRecord(home: string, moveId: string)`. They copy the conversation of the harness to and from `.mindhead/moves/<moveId>` in the home volume, with a rename of a complete copy as the last step. The newest two copies stay.
2. Give the supervisor program the arguments `record save <moveId>` and `record restore <moveId>`. The controller runs them with an engine command in the main container as the user of the agent, because the link has no message for this copy.
3. Export `moveAgent(workspaceId, toVersion: string, operation: string): Promise<Outcome<{ from: string; to: string }, "condition" | "copy_failed" | "stop_failed" | "went_back">>`. Write the intention with `runOperation` first.
4. Hold automatic deliveries to this workspace. Then call `collectMoveFacts` and `moveDecision` of `move-conditions.ts` again (HRN-34). If the answer is no, release the deliveries and return `condition`.
5. Save the copy. If the result is not `success`, release the deliveries and return `copy_failed` without a stop.
6. Replace the containers with the image of the new version through the restart of the workspace (`bun run trace LFC-16` names a test of the start), with the continuation arguments.
7. If the harness ends, or it has no turn of the earlier conversation, stop it, restore the copy, start the earlier version, and return `went_back` with the cause (HRN-36). Do not move this agent to this version again without a request of a person.
8. Release the deliveries at each end. After a restart of the controller, continue from the stored step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-34: a message before the stop prevents the move` | `src/controller/harnesses/move-agent.test.ts` | A message arrives between the first and the second check. No stop occurs, and the agent gets the message. |
| `HRN-35: the copy is complete before the new version starts` | `src/supervisor/harness-record-copy.test.ts` | `saveRecord` gives a copy with the same bytes. A process that ends in the middle leaves no copy under the final name. |
| `HRN-36: a version that does not continue goes back` | `src/controller/harnesses/move-agent.test.ts` | The new version ignores `--continue`. The agent then has the earlier version and its count, and the result is `went_back`. |
| `HRN-34 HRN-35 HRN-36: moves on a real engine` | `tests/e2e/agent-move.test.ts` | With two versions of the scripted harness, one move keeps the conversation count. With a damaged new version, the old version and the count come back. |

**Acceptance**

```sh
bun test src/controller/harnesses/move-agent.test.ts src/supervisor/harness-record-copy.test.ts
bun test tests/e2e/agent-move.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The saved copy is in the home volume and has the owner of the agent.
- [ ] Each result of `moveAgent` releases the held deliveries.

**Common mistakes.** A wait for the harness to be idle is not a lock. Check the conditions again after the deliveries are on hold.

### M5-S7-T10 Start moves automatically or on request

- Size: medium
- Depends on: M5-S7-T09
- Implements: HRN-37, HRN-59, HRN-60
- Read: docs/specs/agents/harnesses.md section 4.5; docs/specs/controller/projects.md table 2 row `automaticMoves`; docs/specs/window/search.md table 3
- Files: create `src/controller/harnesses/move-timer.ts`; create `src/controller/harnesses/move-timer.test.ts`; change the controller events of the timeline in `src/controller/search/`; change `src/cli/commands/restart.ts`

**Goal.** Idle agents get a new version without a command until a person switches this off, and the timeline shows each move.

**Steps**
1. Export `class MoveTimer` with `{ clock, settings, listAgents, collectMoveFacts, moveAgent }`. Each 60 seconds it looks at each agent whose harness version is not the version that a new agent run gets.
2. If the global setting `automaticMoves` is on, or absent, call `moveAgent` for each agent whose `moveDecision` is yes. Move a maximum of 2 agents at the same time on one host.
3. If it is off, move only the agents with a stored move request of a person. A request goes away after its move, after `went_back`, or when the person removes it.
4. `mindhead restart <workspace>` is the request for one agent and applies immediately under IMG-32. Add `mindhead restart --idle`, which stores a request for all agents with an old version. It does not end a process: the conditions of table 3 apply.
5. Add one activity event of the controller for each move: the kind Mindhead of table 3 of Search, with the earlier version, the new version, the time and the result.
6. Write the refused condition of an agent to its state object one time for each change, so that a client can tell why an agent still has the old version.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-59: a move occurs without a command` | `src/controller/harnesses/move-timer.test.ts` | All conditions are true. After 60 seconds on the test clock, `moveAgent` has one call. |
| `HRN-60: without automatic moves only a request moves` | same | The setting is off and a version is approved. No move occurs in one hour. A request gives one move. |
| `HRN-37: the timeline has the two versions and the time` | same | After a move, the activity events of the agent have one entry with the earlier version, the new version and the time. |

**Acceptance**

```sh
bun test src/controller/harnesses/move-timer.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The default of `automaticMoves` is in one place, the global settings of Projects.
- [ ] A pinned version (HRN-30) causes no move to a newer version.

### M5-S7-T11 Select a model in the window

- Size: medium
- Depends on: M5-S7-T07, M5-S7-T10
- Implements: HRN-12, HRN-37, HRN-39, HRN-42, HRN-44, HRN-45, HRN-48, HRN-49
- Read: docs/specs/window/navigation.md section 4.1 row "Settings"
- Files: create `src/window/harnesses/model-select.tsx`; create `src/window/harnesses/model-select.test.tsx`; create `src/window/harnesses/harness-settings.tsx`; create `src/window/harnesses/harness-settings.test.tsx`; change the form for a new agent, the page of an agent and the settings pages in `src/window/`

**Goal.** The window shows the same facts, texts and questions about models and harnesses as the CLI.

**Steps**
1. Create the component `ModelSelect` with the props `{ models: ModelView[]; choice: string | null; onSelect(model: string | null): void }`. Each option shows the lines of `modelLines` of `src/shared/model-facts.ts`, and the first option is `The harness selects`.
2. Put it into the form for a new agent with the text of `choiceText` of `src/shared/model-choice.ts` adjacent to the start button.
3. Put it into the page of an agent. Before the call `workspace.model`, show the text about the new provider if the provider changes, and the text about the interrupted turn if the agent works. Each one needs a confirmation.
4. Create the component `HarnessSettings`. It shows each harness with its versions, each refused definition with the identifier, the element and the cause, and the file problem.
5. Add a switch for `automaticMoves` with `setting.put`, and a button that requests a move for all idle agents.
6. Show an activity event of a move in the Timeline view as `Moved from version <a> to <b>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-39 HRN-42 HRN-44: each option has sources, unknown facts and the version of a note` | `src/window/harnesses/model-select.test.tsx` | Three models give the source and the age, `not known`, and `Note about the earlier version`. |
| `HRN-45: the form names the provider and the model` | same | Without a selection the form shows the model of the project settings, or that the harness selects it. |
| `HRN-48 HRN-49: a change asks before the call` | same | During a turn and with a new provider, two texts are there and no call goes out before the confirmation. |
| `HRN-12: the settings page shows refused definitions` | `src/window/harnesses/harness-settings.test.tsx` | Two refusals show the identifier, the element and the cause as characters only. |
| `HRN-37: the timeline shows the two versions` | same | An event of a move gives one step with the two versions and the time. |

**Acceptance**

```sh
bun test src/window/harnesses/model-select.test.tsx src/window/harnesses/harness-settings.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two components contain no text about a source, an age or a model choice that `src/shared/` does not give.

### M5-S7-T12 Demonstrate definitions, models and a move

- Size: small
- Depends on: M5-S7-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s7.ts`; create `scripts/dev/demo-m5-s7.test.ts`

**Goal.** One script shows the deliveries of the sprint with the `mindhead` command.

**Steps**
1. The script starts a server on a temporary `MINDHEAD_HOME` with the test clock of `src/testing/test-clock.ts`, `provider-server` for the catalog and `registry-server` with the scripted harness in the versions `1.0.0` and `1.1.0`.
2. Step 1 writes one good and one bad custom definition and prints `mindhead harness`. Step 2 prints `mindhead model` with one unknown price.
3. Step 3 starts an agent, changes its model and prints its conversation count. Step 4 tries the model `refused` and prints the earlier model.
4. Step 5 approves the version `1.1.0`, moves the test clock and prints the move from the timeline of the agent.
5. The script removes its workspaces and its directory, prints `STEP <n> OK: <text>` and ends with `M5-S7 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the script names its five steps` | `scripts/dev/demo-m5-s7.test.ts` | The source text has `STEP` lines for five steps and the last line, and imports no file of `src/controller/` except the start of the server. |

**Acceptance**

```sh
bun test scripts/dev/demo-m5-s7.test.ts
bun scripts/dev/demo-m5-s7.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S7 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the demonstration.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S7
```

Expected: each command exits with 0; `0 fail`; `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s7.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows the bad definition with its element and cause, step 2 shows `not known` for one price, step 4 shows the earlier model, step 5 shows the move from `1.0.0` to `1.1.0`. The last line is `M5-S7 DEMO PASSED`.
