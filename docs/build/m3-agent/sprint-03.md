# M3-S3 Scripted harness and agent start

Milestone: M3 agent
Sprint: M3-S3
Depends on: M3-S2
Requirements: AST 1-8, 16-23; HRN 1-7, 64-66; TST 11
Specifications: docs/specs/agents/agent-status.md, docs/specs/agents/harnesses.md, docs/specs/quality/testing.md
Tasks: 19
New dependencies: none

## Goal

A workspace has an agent. `mindhead new "<task>"` starts the harness of the project in the agent terminal with the task prompt.
The harness tells its turns to the supervisor, and `mindhead ls` shows `working`, `idle` or `exited`.
All tests use the scripted harness, which does exactly the commands of its prompt and contacts no service.

## Prerequisites

```sh
bun run check
bun run trace M3-S2
bun test tests/e2e/command-line.test.ts
```

Expected: exit code 0 for each command; the trace prints `0 requirements without a test`.

## Deliveries

- D1: The scripted harness of conventions.md is a harness definition for tests, and the lifecycle tests use it (M3-S3-T02, M3-S3-T02b, M3-S3-T03, M3-S3-T04).
- D2: The controller starts a harness only from a complete definition and takes no container option from it (M3-S3-T01, M3-S3-T02c, M3-S3-T02d, M3-S3-T03, M3-S3-T10, M3-S3-T10b).
- D3: The supervisor starts the agent in a terminal, and the agent has a state with its data (M3-S3-T03, M3-S3-T03b, M3-S3-T05, M3-S3-T08, M3-S3-T08b, M3-S3-T08c, M3-S3-T09, M3-S3-T09b).
- D4: Turn events from the structured source of the harness change the state (M3-S3-T06, M3-S3-T07, M3-S3-T08).

## Tasks

### M3-S3-T01 Read and check harness definitions

- Size: medium
- Depends on: none
- Implements: HRN-1, HRN-2, HRN-3
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md table 10
- Files: change `src/shared/harness-definition.ts`; create `src/shared/harness-definition.test.ts`; create `src/controller/harnesses/definitions.ts`; create `src/controller/harnesses/definitions.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `missingElement` in `src/shared/harness-definition.ts`: `missingElement(definition: HarnessDefinition): string | undefined`
  - `hasStructuredSource` in `src/shared/harness-definition.ts`: `hasStructuredSource(definition: HarnessDefinition): boolean`
  - `BuiltInHarness` in `src/controller/harnesses/definitions.ts`: `type BuiltInHarness = { definition: HarnessDefinition; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }`
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]`
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }`
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }`
  - `loadHarnesses` in `src/controller/harnesses/definitions.ts`: `loadHarnesses(builtIn: BuiltInHarness[], path: string): Promise<HarnessSet>`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>`
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet`
- Uses:
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles // the paths serverContact, harnessDefinitions, logFile(name) and the other rows of table 9` (M0-S3-T12)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `harnessDefinitionSchema` in `src/shared/harness-definition.ts`: `const harnessDefinitionSchema: z.ZodType<HarnessDefinition>` (M0-S3-T13)
  - `HarnessDefinition` in `src/shared/harness-definition.ts`: `type HarnessDefinition // z.infer of harnessDefinitionSchema: the names and types of table 10 of docs/specs/interfaces/data-model.md; only id is not optional` (M0-S3-T13)
  - `readHarnessFile` in `src/controller/data-model/harness-file.ts`: `readHarnessFile(path: string): Promise<Outcome<HarnessFile, "not_readable" | "not_a_list">>` (M0-S3-T13)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink }): Promise<Outcome<Controller, string>>` (M3-S1-T08b)

**Goal.** The controller has a checked set of harness definitions, and a start from an incomplete one is refused with the name of the element.

**Steps**
1. The schema `harnessDefinitionSchema` and the type `HarnessDefinition` are in `harness-definition.ts`. Do not make a second schema.
2. In the same file, export `missingElement`. It returns the name of the first absent element of this list: `id`; `install` if `npm` and `install` are absent; `bin`; `args`; `prompt`. Else it returns `undefined`. Export `hasStructuredSource`, which is `true` if `status` is there.
3. In `definitions.ts`, export `BUILT_IN_HARNESSES` with one entry, `shell`: `install: "true"`, `bin: "bash"`, `args: ["-l"]`, `prompt: { via: "type" }`, no `status`, an empty `updateOff` and `fixtures: "incomplete"`. The first real harness comes in M3-S6.
4. Export `loadHarnesses`. It reads the file with `readHarnessFile`. A `KnownHarness` has the elements of its definition as its own fields. An item with the identifier of a built-in definition replaces only the elements that it has (HRN-2); `builtIn` stays `true`. An item with a new identifier gives an entry with `builtIn: false`, an empty `updateOff` and `incomplete`.
5. Each entry of `refused` of the file, with its `item` as `id`, and an item with a `missingElement` after the merge, goes into `refused` with its element. A `failure` of `readHarnessFile` gives one entry in `refused` with the identifier `harnesses.json`, and all built-in definitions stay.
6. `get` gives `harness-not-known` for an identifier in no list, and `harness-not-complete` for one in `refused`, with the message `The harness <id> has no element <element>.`
7. In `start-controller.ts`, add the option `builtInHarnesses` with `BUILT_IN_HARNESSES` as its default. Load the set from the path `harnessDefinitions` of `controllerFiles`, and put it into the new field `harnesses` of `Controller`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-1: a definition without a necessary element is refused with its name` | `src/controller/harnesses/definitions.test.ts` | For each of `install`, `bin`, `args` and `prompt`, one custom definition without it: `get` gives `failure` with `harness-not-complete`, and the message ends with `has no element <element>.` |
| `HRN-2: a custom definition replaces only its own elements` | same | A built-in definition of the test with `args`, `bin`, `secrets` and `skills`, and an item with the same identifier and `args: ["new"]`: `args` is `["new"]`, and the three other elements are equal to the built-in ones. |
| `HRN-3: a mount or a capability in a definition is refused` | same | Items with `mounts`, `capabilities` and `privileged` each give one entry in `refused` with this name as the `element`. `get` of a good item in the same file gives `success`. |
| `HRN-1: the schema accepts each name of table 10` | `src/shared/harness-definition.test.ts` | `missingElement` of a definition with each name of table 10 is `undefined`. `harnessDefinitionSchema` refuses `bin: 5`, and the path of the error is `["bin"]`. |

**Acceptance**

```sh
bun test src/controller/harnesses/definitions.test.ts src/shared/harness-definition.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No type below `src/controller/containers/` has a field that comes from a harness definition.
- [ ] Each reader of a definition uses `HarnessSet`.

**Out of scope.** The rules HRN-8 to HRN-14 for a damaged file and for a definition that disappears (M5-S7). The definition of the first complete case (M3-S6).

### M3-S3-T02 Write the scripted harness program

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 7; docs/specs/quality/testing.md section 4 "The scripted harness"
- Files: create `src/testing/scripted-harness/main.ts`; create `src/testing/scripted-harness/main.test.ts`; create `src/testing/scripted-harness/record.ts`; create `src/testing/scripted-harness/input-field.ts`
- Gives:
  - `RecordLine` in `src/testing/scripted-harness/record.ts`: `type RecordLine = { at: number; type: "prompt" | "output" | "turn-start" | "turn-end"; n: number; text?: string; background?: number }`
  - `appendRecord` in `src/testing/scripted-harness/record.ts`: `appendRecord(path: string, line: RecordLine): void`
  - `readRecord` in `src/testing/scripted-harness/record.ts`: `readRecord(path: string): RecordLine[]`
  - `InputField` in `src/testing/scripted-harness/input-field.ts`: `class InputField { feed(bytes: Uint8Array): { submitted: string[]; interrupted: boolean }; show(): string }`
- Uses: none

**Goal.** A program takes the place of a harness and its model, and does exactly the command lines of its prompt.

**Steps**
1. In `input-field.ts`, export `InputField`. `feed` reads the bytes of a raw terminal. A bracketed paste (`ESC [ 200 ~` to `ESC [ 201 ~`) goes into the field with its line feeds, and the next 0x0D submits the field. Typed lines without a paste are one prompt that ends at an empty line. 0x03 clears the field and gives `interrupted`.
2. `show` gives the last line: `scripted> `, then `ESC ] 133 ; B BEL`, then the text of the field. For more than 1000 characters it shows `[Pasted <n> characters]` in place of the text.
3. In `record.ts`, export `appendRecord` and `readRecord`. The file is `record.jsonl` in `SCRIPTED_HOME`, or in `/home/agent/.scripted` without this variable, with one JSON object on each line.
4. `main.ts` takes the first prompt from its last argument after `--`. Without one, it waits for input. It sets raw mode and sends `ESC [ ? 2004 h`. With `--continue`, it continues the count of the record, and exits with 1 without a record. It imports only `node:` modules and the two files.
5. For each prompt, run each line that starts with `$ ` with `sh -c` in the present directory and print its output. Print each other line without an effect. Then print `MINDHEAD-SCRIPTED-DONE <n>`. Write a `RecordLine` for each prompt, output, start and end of a turn. 0x03 ends the command that runs, and the turn.
6. At each event, give `mindhead hook` one JSON object on standard input and ignore its failure: `{ "event": <word>, "at": <ms> }`. Words: `ready`, `turn-start`, `turn-end`, `prompt-open` (with `prompt`, an identifier, and `text`) and `prompt-answer` (with `prompt`). `turn-end` has `background`, the number of processes of its commands that still run, and `text`, the last 1000 characters of output.
7. `$ !ask <text>` prints `? <text> [y/n]`, sends `prompt-open`, reads one key, sends `prompt-answer` and prints `answer: <key>`. `$ !exit <code>` ends the program with this code.
8. At its start, write the file `updated` next to the record, unless `SCRIPTED_UPDATE` is `off`. This stands for the update function of a real harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the scripted harness runs only the lines with a dollar sign` | `src/testing/scripted-harness/main.test.ts` | The test starts `bun main.ts -- <prompt>` in a pseudo terminal of `Bun.spawn` with `SCRIPTED_HOME` in a temporary directory. The prompt `$ echo hi` with the second line `rm x` prints `hi`, `rm x` and `MINDHEAD-SCRIPTED-DONE 1`. The file `x` stays. |
| `a pasted text and Enter are the next prompt` | same | After a bracketed paste of `$ echo a` and `$ echo b`, the record has no second `prompt`. After 0x0D, the output has `MINDHEAD-SCRIPTED-DONE 2`. |
| `the harness continues its count from the record` | same | After two prompts and the end of the program, a start with `--continue` and one more prompt prints `MINDHEAD-SCRIPTED-DONE 3`. With an empty `SCRIPTED_HOME`, `--continue` gives the exit code 1. |
| `each turn gives its events in sequence` | same | A shell file `mindhead`, first in `PATH`, appends its standard input to a file. The events of one prompt are `ready`, `turn-start`, `turn-end`. With `$ !ask go`, the file has `prompt-open` with the text `go`, and `prompt-answer` after the key `y`. |

**Acceptance**

```sh
bun test src/testing/scripted-harness/main.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The program opens no network connection.
- [ ] `main.ts` imports no file outside `src/testing/scripted-harness/`.

**Out of scope.** The directives of the later sprints in the table of conventions.md section 7. The definition and the build (M3-S3-T02b).

**Common mistakes.** Do not read the prompt line by line from a cooked terminal. The delivery of M3-S5 needs a real input field with a paste.

### M3-S3-T02b Define and build the scripted harness

- Size: small
- Depends on: M3-S3-T01, M3-S3-T02
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 7
- Files: create `src/testing/scripted-harness/definition.ts`; create `src/testing/scripted-harness/definition.test.ts`; change `src/testing/e2e-target.ts`
- Gives:
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>`
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>`
  - `SCRIPTED` in `src/testing/scripted-harness/definition.ts`: `const SCRIPTED: BuiltInHarness`
- Uses:
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles // the paths serverContact, harnessDefinitions, logFile(name) and the other rows of table 9` (M0-S3-T12)
  - `BuiltInHarness` in `src/controller/harnesses/definitions.ts`: `type BuiltInHarness = { definition: HarnessDefinition; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `loadHarnesses` in `src/controller/harnesses/definitions.ts`: `loadHarnesses(builtIn: BuiltInHarness[], path: string): Promise<HarnessSet>` (M3-S3-T01)
  - `missingElement` in `src/shared/harness-definition.ts`: `missingElement(definition: HarnessDefinition): string | undefined` (M3-S3-T01)
  - `hasStructuredSource` in `src/shared/harness-definition.ts`: `hasStructuredSource(definition: HarnessDefinition): boolean` (M3-S3-T01)

**Goal.** Each end-to-end test target has the scripted harness as a harness definition.

**Steps**
1. In `definition.ts`, export `SCRIPTED`, the definition without its program, for a test that starts no harness. Export `buildScripted`. It builds the program of M3-S3-T02 to one file with `Bun.build` and `target: "bun"`, one time for each process.
2. It returns `SCRIPTED` with a `seed`. The definition `scripted` has `install: "true"`, `bin: "bun"`, `args: ["/home/agent/.scripted/main.js"]`, `prompt: { via: "arg" }`, `resume: ["--continue"]`, `status: "generic"`, and only in the result of `buildScripted` `seed` with the built text at `/home/agent/.scripted/main.js`, `updateOff.env` with `SCRIPTED_UPDATE` as `off`, and `fixtures: "complete"`.
3. Export `writeScriptedDefinition`. It writes the same definition, with `SCRIPTED_UPDATE` in its `env`, as the only item of the file `harnessDefinitions` of `controllerFiles`, for a server that runs as its own process.
4. In `e2e-target.ts`, call `writeScriptedDefinition` for the `home` of each target before the tests of the target.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the scripted definition is complete` | `src/testing/scripted-harness/definition.test.ts` | For `SCRIPTED` and the result of `buildScripted()`, `missingElement` of the definition is `undefined` and `hasStructuredSource` is `true`. Only the second one has `seed`. |
| `a controller reads the scripted definition from its file` | same | After `writeScriptedDefinition`, `loadHarnesses([], <path>)` gives `success` for `get("scripted")` and an empty `refused`. |
| `the built file runs without the source tree` | same | The text of `seed`, written into an empty temporary directory, runs with `bun <file> -- "$ echo hi"` in a pseudo terminal and prints `MINDHEAD-SCRIPTED-DONE 1`. |

**Acceptance**

```sh
bun test src/testing/scripted-harness/definition.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `BUILT_IN_HARNESSES` does not contain `scripted`. Only tests and demonstrations add it.

**Out of scope.** The start of the harness in a workspace (M3-S3-T03).

### M3-S3-T02c Make the start command from a harness definition

- Size: medium
- Depends on: M3-S3-T02b
- Implements: none
- Secondary: HRN-5, HRN-6
- Read: docs/specs/agents/harnesses.md section 4.1; docs/specs/workspaces/lifecycle.md section 4.6
- Files: create `src/controller/harnesses/start-command.ts`; create `src/controller/harnesses/start-command.test.ts`; change `src/controller/lifecycle/agent-start.ts`; change `src/controller/lifecycle/agent-start.test.ts`; change `src/controller/lifecycle/lost-answer.ts`
- Gives:
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(taskPrompt: string): string[]; resume(): string[]; promptRoute: "argument" | "terminal"; env: Record<string, string>; files: Record<string, string>; statusInterface?: string }`
  - `isAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `isAgentTerminal(terminal: string): boolean`
  - `makeAgentCommands` in `src/controller/harnesses/start-command.ts`: `makeAgentCommands(harness: KnownHarness): AgentCommands`
  - `buildStartCommand` in `src/controller/harnesses/start-command.ts`: `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }`
- Uses:
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: StartContext, commands: AgentCommands, argv: string[]): Promise<Outcome<true>>` (M2-S7-T11)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }` (M2-S7-T11)

**Goal.** The start of an agent takes its command, its environment and its terminal identifier from the harness definition.

**Steps**
1. In `agent-start.ts`, add `files` and `statusInterface` to `AgentCommands`. The tests of M2-S7 give empty `files`.
2. In `start-command.ts`, export the pure function `buildStartCommand`. `argv` has `bin`, `args` and `updateOff.args`, then `modelFlag` and `model` if the two are there, then the arguments of `resume` if `resume` is `true`, then the prompt. `env` has `env` of the definition and then `updateOff.env`.
3. The route `arg` adds `--` and the prompt as the last argument. The route `flag` adds one argument `<flag>=<prompt>`. The route `type` adds no argument and gives the prompt in `typed`; M3-S5 types it. Thus a prompt that starts with a hyphen is never an option (HRN-5). Without `prompt`, no route adds anything.
4. Export `makeAgentCommands`. `first(text)` and `resume()` are the `argv` of `buildStartCommand`. `files` is `seed`, `statusInterface` is `status`, and `promptRoute` is `terminal` for the route `type`. A definition without `resume` gives for `resume()` the same arguments as a start without a prompt.
5. In `openAgentTerminal`, use a new terminal identifier `agent-<10 digits of the operation identifier>` in place of `agent` for each new agent run. A repeat of the same operation keeps its identifier.
6. In `agent-start.ts`, export `isAgentTerminal`. It is `true` for `agent` and for each identifier that starts with `agent-`. Use it at each place in `src/controller/lifecycle/` that looks for the terminal `agent`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-5: a task prompt with a hyphen is text` | `src/controller/harnesses/start-command.test.ts` | `first("--help me with the tests")` ends with `"--", "--help me with the tests"` for `arg`, and with the one argument `--prompt=--help me with the tests` for the flag `--prompt`. |
| `HRN-6: each start has the settings that switch the update function off` | same | With `updateOff: { args: ["--no-update"], env: { U: "off" } }`, `first("x")` and `resume()` each contain `--no-update`, and `env.U` is `off`. The same is true for `buildStartCommand` with `model: "m"`, whose `argv` has `--model`, `m` for `modelFlag: "--model"`. |
| `HRN-5: a typed prompt is not an argument` | same | For the route `type`, `first("x")` does not contain `x`, `promptRoute` is `terminal`, and `buildStartCommand` gives `typed: "x"`. |
| `HRN-6: the environment goes to the terminal of the agent` | `src/controller/lifecycle/agent-start.test.ts` | `openAgentTerminal` with `env: { U: "off" }` gives one `term.open` with this `env` and a `terminal` that matches `^agent-[0-9a-f]{10}$`. A second agent run has a different identifier. |

**Acceptance**

```sh
bun test src/controller/harnesses/start-command.test.ts src/controller/lifecycle/agent-start.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `agent-start.ts` names no harness.
- [ ] The identifier of an agent terminal is never used for a second agent run.

**Out of scope.** The files of `files` (M3-S3-T02d). The change of a model and `switches` (M5-S7).

**Common mistakes.** Do not join the arguments into one text for a shell. Each one stays one entry of `argv`.

### M3-S3-T02d Write the first files of a harness

- Size: medium
- Depends on: M3-S3-T02c
- Implements: none
- Secondary: HRN-6
- Read: docs/specs/agents/harnesses.md section 4.1, table 1 row "Environment and files"
- Files: change `src/supervisor/files.ts`; change `src/supervisor/files.test.ts`; change `src/controller/lifecycle/agent-start.ts`; change `src/controller/lifecycle/agent-start.test.ts`
- Gives:
  - `writeAgentFiles` in `src/controller/lifecycle/agent-start.ts`: `writeAgentFiles(link: WorkspaceLink, files: Record<string, string>): Promise<Outcome<true>>`
- Uses:
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; request(method: string, params: unknown): Promise<Outcome<unknown>>; sendFrame(frame: Frame): Outcome<true, "link_down">; status(): LinkStatus }` (M2-S5-T07)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `openInside` in `src/supervisor/workspace-path.ts`: `openInside(roots: string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>` (M2-S6-T10)
  - `fs.write` in `src/supervisor/files.ts`: `fs.write({ op: string; path: string; contents: string; saveVersion: string | "absent" }): { path: string; version: string }` (M2-S6-T11)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: StartContext, commands: AgentCommands, argv: string[]): Promise<Outcome<true>>` (M2-S7-T11)

**Goal.** The settings files of a harness definition are in the home volume before the harness starts, and a file that the agent changed stays.

**Steps**
1. In `src/supervisor/files.ts`, let `fs.write` with `saveVersion: "absent"` make the absent directories of the path, with the mode `0755`. Each step goes through `openInside`, so that a link to a directory outside `/workspace` and `/home/agent` gives the present refusal.
2. In `agent-start.ts`, export `writeAgentFiles`. For each entry of `files`, send `fs.write` with `requestChange`, the contents in Base64 and `saveVersion: "absent"`.
3. The answer `version_changed` means that the file is there. It counts as a success, and the file stays. Each other `failure` and each `unknown` ends the function with this result.
4. Call `writeAgentFiles` in `openAgentTerminal` before the mark `asked` is stored. A result other than `success` ends the start without a `term.open`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-6: a settings file gets its absent directories` | `src/supervisor/files.test.ts` | `fs.write` of `<root>/a/b/c.txt` with `saveVersion: "absent"` gives `success`, and the file has the contents. With `a` as a link to a directory outside the roots, it gives `failure` and makes nothing there. |
| `HRN-6: the files are there before the command` | `src/controller/lifecycle/agent-start.test.ts` | With two entries in `files`, `received()` of the test supervisor has two `fs.write` before the `term.open`. With the answer `version_changed` for one, the `term.open` still follows. |
| `HRN-6: a file that was not written stops the start` | same | The answer `no_space` for one `fs.write` gives `failure`, no `term.open`, and the mark `none`. |

**Acceptance**

```sh
bun test src/supervisor/files.test.ts src/controller/lifecycle/agent-start.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file of a definition goes to a path outside `/home/agent`.

**Out of scope.** The settings with a credential (M3-S7).

### M3-S3-T03 Start the agent of a workspace

- Size: medium
- Depends on: M3-S3-T02d
- Implements: HRN-5, HRN-6
- Secondary: TST-11
- Read: docs/specs/workspaces/lifecycle.md sections 4.5 step 8, 4.6 and 4.7; docs/specs/agents/harnesses.md section 4.1
- Files: create `src/controller/harnesses/start-agent.ts`; create `src/controller/harnesses/start-agent.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; create `src/testing/scripted-workspace.ts`; create `tests/e2e/agent.test.ts`
- Gives:
  - `ScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `type ScriptedWorkspace = { id: string; name: string; home: string; client: ApiClient; exec(argv: string[]): Promise<{ exitCode: number; stdout: string }>; type(text: string): Promise<void>; output(): string; workspace(): Promise<Workspace>; close(): void }`
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>`
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>`
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>`
  - `AgentStep` in `src/controller/lifecycle/start-steps.ts`: `type AgentStep = (context: StartContext) => Promise<Outcome<true>>`
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands | AgentStep): StartStep[]`
  - `agentStepOf` in `src/controller/harnesses/start-agent.ts`: `agentStepOf(controller: Controller): AgentStep`
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `interface E2eTarget { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)
  - `makeAgentCommands` in `src/controller/harnesses/start-command.ts`: `makeAgentCommands(harness: KnownHarness): AgentCommands` (M3-S3-T02c)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]` (M2-S7-T11)
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: StartContext, commands: AgentCommands): Promise<Outcome<true>>` (M2-S7-T11)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** The last step of a workspace start runs the harness of the project in the agent terminal with the task prompt.

**Steps**
1. In `start-steps.ts`, export `AgentStep`. The parameter `agent` of `makeStartSteps` and the part `agent` of `LifecycleParts` take `AgentCommands` or an `AgentStep`. For `AgentCommands`, the step calls `runAgentStep` as before.
2. In `start-agent.ts`, export `agentStepOf`. It gets the harness of the start settings of the workspace from `controller.harnesses` and calls `runAgentStep` with `makeAgentCommands`. A `failure` of `get` becomes `failure("harness-not-available", <its message>)`, and the start ends as a failed start with this cause. In `start-controller.ts`, this step is the default of the option `agent`.
3. In `scripted-workspace.ts`, export `startScriptedWorkspace`. The test starts the server with `startServe(target.home)` first. The function makes a client from `readConnection`, and adds a repository of `makeGitRepository` as a project with the harness `scripted`, if there is no project yet.
4. It then sends `workspace.create`, and reads `state` each 500 ms, at most 240000 ms, until `shown` is `running`. A different end state gives `start_failed` with the `cause` of the workspace.
5. It opens `/ws/terminal` for the newest terminal with the `kind` `agent`. `output()` is all text of `reset` and of the output, without the escape sequences. `type` sends the bytes of the text. `exec` runs the engine command `exec` for the main container with `changeEngine`.
6. `waitForText` reads `output()` each 100 ms until it contains the text, at most 60000 ms. `waitForMarker` waits for `MINDHEAD-SCRIPTED-DONE <n>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-5 TST-11: the agent does the command lines of its task prompt` | `tests/e2e/agent.test.ts` | The prompt `$ echo hi > hi.txt` leads to `MINDHEAD-SCRIPTED-DONE 1`, and `exec(["cat", "/workspace/hi.txt"])` gives `hi`. |
| `HRN-5: the harness gets the text with a hyphen as its task` | same | With the prompt `--help me with the tests`, the first `prompt` line of `/home/agent/.scripted/record.jsonl` has exactly this `text`. |
| `HRN-6: the harness does not update itself` | same | `exec(["test", "-e", "/home/agent/.scripted/updated"])` gives the exit code 1 after the first marker. |
| `HRN-5: a harness that is not known gives no start` | `src/controller/harnesses/start-agent.test.ts` | On `startTestController`, the step of `agentStepOf` for a workspace with the harness `none` gives `failure` with `harness-not-available` and the message of `get`. The test supervisor got no `term.open`. |

**Acceptance**

```sh
bun test src/controller/harnesses/start-agent.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The task prompt is in no label and in no log.
- [ ] Only `start-agent.ts` connects the harness definitions with the start sequence.

**Out of scope.** The state of the agent (M3-S3-T05 to M3-S3-T08c). The typed prompt route (M3-S5 delivers it).

### M3-S3-T03b Tell the agent the result of the setup command

- Size: small
- Depends on: M3-S3-T03
- Implements: none
- Secondary: PRJ-21
- Read: docs/specs/controller/projects.md section 4.3 and requirement PRJ-21; docs/specs/workspaces/lifecycle.md section 4.5 step 7
- Files: change `src/controller/lifecycle/agent-start.ts`; change `src/controller/lifecycle/agent-start.test.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `withSetupNotice` in `src/controller/lifecycle/agent-start.ts`: `withSetupNotice(taskPrompt: string, notice: string | undefined): string`
- Uses:
  - `runSetupCommand` in `src/controller/lifecycle/setup-command.ts`: `runSetupCommand(context: StartContext): Promise<Outcome<SetupResult>>` (M2-S7-T10)
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: StartContext, commands: AgentCommands): Promise<Outcome<true>>` (M2-S7-T11)

**Goal.** An agent whose setup command failed gets the exit code with its task prompt.

**Steps**
1. `runSetupCommand` of M2-S7 stores the text for the agent in the field `lifecycle.setupNotice` of the workspace record. Read this field in `runAgentStep` only for the command `first`.
2. Export `withSetupNotice`. It returns the prompt if there is no notice. Else it returns `[Mindhead] <notice>`, an empty line and the prompt. The notice has one line, for example `The setup command ended with the exit code 3.`
3. After the answer that the agent started, remove `setupNotice` in the transaction that stores `started`. A later start does not give the notice again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-21: the first command has the exit code of the setup command` | `src/controller/lifecycle/agent-start.test.ts` | With `setupNotice` and the prompt `fix it`, the last argument of `term.open` is `[Mindhead] The setup command ended with the exit code 3.`, an empty line and `fix it`. The next start has no notice, and the field is absent. |
| `PRJ-21: the agent gets the exit code 3` | `tests/e2e/agent.test.ts` | A project with the setup command `exit 3`: the first `prompt` line of the record of the harness contains `exit code 3`, and the workspace is `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/agent-start.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The task prompt in the workspace record stays without the notice.

**Out of scope.** The notice to the person: M2-S7-T10 stores it as a problem.

### M3-S3-T04 Move the lifecycle tests to the scripted harness

- Size: medium
- Depends on: M3-S3-T03b
- Implements: TST-11
- Secondary: TST-10
- Read: docs/specs/quality/testing.md section 4 "The scripted harness" and requirements TST-10 and TST-11; docs/build/conventions.md sections 6.4 and 7
- Files: change `tests/e2e/command-line.test.ts`; change `tests/e2e/start.test.ts`; change `tests/e2e/startup-sequence.test.ts`; change `tests/e2e/stop.test.ts`; change `tests/e2e/reconcile.test.ts`; create `src/testing/lifecycle-tests.test.ts`; change `scripts/demo/m2.ts`; change `scripts/dev/demo-m3-s2.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `createWorkspace` in `src/controller/lifecycle/start.ts`: `createWorkspace(deps: LifecycleDeps, input: { projectId: string; hostId: string; name?: string; taskPrompt: string }): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T01)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>` (M3-S3-T02b)
  - `makeAgentCommands` in `src/controller/harnesses/start-command.ts`: `makeAgentCommands(harness: KnownHarness): AgentCommands` (M3-S3-T02c)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `loadHarnesses` in `src/controller/harnesses/definitions.ts`: `loadHarnesses(builtIn: BuiltInHarness[], path: string): Promise<HarnessSet>` (M3-S3-T01)

**Goal.** Each earlier end-to-end test and demonstration that needs an agent starts the scripted harness, and runs on each test target.

**Steps**
1. The default harness of a project is the one of the first complete case, and its definition comes in M3-S6. Until then, a start with the default fails with `harness-not-available`. Thus each test must select a harness.
2. In `command-line.test.ts` and `demo-m3-s2.ts`, add `"--harness", "scripted"` to `project add`. In `demo-m3-s2.ts`, call `writeScriptedDefinition` for the temporary home before `serve`.
3. In the four files of M2 (`start`, `startup-sequence`, `stop` and `reconcile`) and in `m2.ts`, the test gives its own `AgentCommands` as the option or the part `agent`. Give `makeAgentCommands` of the harness `scripted` there, from `loadHarnesses([await buildScripted()], <an absent path>)`, in place of `test-agent.sh`.
4. Where such a test reads `/home/agent/test-agent.log`, read the lines with the type `prompt` of `/home/agent/.scripted/record.jsonl`. Change no name of a test, no expected number and no time limit.
5. In `lifecycle-tests.test.ts`, read each file of `tests/e2e/` as text. A file that contains `createWorkspace(`, `workspace.create`, `startScriptedWorkspace` or `"new"` must contain `forEachTarget(`, and one of `startScriptedWorkspace`, `buildScripted` and `"scripted"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-11: each lifecycle test uses the scripted harness` | `src/testing/lifecycle-tests.test.ts` | The list of the files that break the rule is `[]`. For a sample text with `createWorkspace(` and without a harness, the check gives one entry. |
| `TST-10: each lifecycle test runs on each test target` | same | The list of the lifecycle files without `forEachTarget(` is `[]`. With `MINDHEAD_E2E_HOSTS=podman@nowhere`, `bun test tests/e2e/agent.test.ts` ends with an exit code other than 0, and its output has `podman@nowhere`. |

**Acceptance**

```sh
bun test src/testing/lifecycle-tests.test.ts
bun run test:e2e
bun scripts/demo/m2.ts
bun scripts/dev/demo-m3-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `0 fail`; the last line is `M2 DEMO PASSED`; the last line is `M3-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] `git diff` of `tests/e2e/` has no removed test name.
- [ ] No test and no demonstration contacts a model service.

**Out of scope.** Tests of the harness of the first complete case (M3-S6). They do not use a lifecycle test for this.

### M3-S3-T05 Give each agent run its identifier and its end

- Size: medium
- Depends on: M3-S3-T03
- Implements: AST-2, AST-6, AST-7, AST-16
- Read: docs/specs/agents/agent-status.md sections 4.2 and 4.6
- Files: create `src/shared/agent-status.ts`; change `src/shared/link/catalog.ts`; create `src/supervisor/agent-status/agent-run.ts`; create `src/supervisor/agent-status/agent-run.test.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]`
  - `StatusSource` in `src/shared/agent-status.ts`: `type StatusSource = "process" | "event" | "record" | "activity" | "screen" | "none"`
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }`
  - `agentStatusSchema` in `src/shared/agent-status.ts`: `const agentStatusSchema: z.ZodType<AgentStatus>`
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; onChange(status: AgentStatus): void }`
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; ended(exit: ProcessEnd): void; status(): AgentStatus }`
  - `ProcessEnd` in `src/supervisor/terminals.ts`: `type ProcessEnd = { exitCode: number } | { signal: string }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: { runDirectory: string; clock: Clock; ids: IdSource; kernelStatus: () => Promise<Outcome<KernelStatus>> }): Promise<Outcome<Supervisor>>` (M2-S5-T05)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { open(input: TerminalOpen): Promise<Outcome<TerminalDetails>>; read(input: { terminal: string; lines?: number }): Outcome<{ lines: string[]; cut: boolean }>; state(terminal: string): Outcome<{ running: boolean; exitCode?: number }>; close(terminal: string): Promise<Outcome<true>> }` (M2-S5-T12)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: Map<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `AGENT_STATES` in `src/controller/transport/workspace-status.ts`: `const AGENT_STATES = ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"] as const` (M2-S5-T13b)

**Goal.** The supervisor knows each agent run, its identifier and how its process ended.

**Steps**
1. In `src/shared/agent-status.ts`, export the names of Gives. The words of `AgentState` are those of `AGENT_STATES`; make no second list. In `catalog.ts`, use `agentStatusSchema` for the state in the answer of `hello` and in the event `agent`, in place of the present schema. The value `"not_known"` stays permitted before the first agent run.
2. In `catalog.ts`, add the optional field `statusInterface` (text) to the parameters of `term.open`, and the optional field `runId` to its answer.
3. In `terminals.ts`, export `ProcessEnd` and add the optional function `onEnd(end: ProcessEnd): void` to the input of `open` of `Terminals`. Call it one time when the process of the terminal ends, with the exit code, or with `signalCode` of `Bun.spawn` for a signal.
4. In `agent-run.ts`, export `AgentRun`. `startedAt` is the time on the `Clock` at which it was made. At the start, the state is `starting` with the source `process`. `ended` sets `exited` with the source `process` and the exit code or the signal. No other function sets `exited`.
5. `ageMs` is the time on the `Clock` after the last signal that agrees with the state. `status()` contains no absolute time.
6. In `supervisor.ts`, make a new `AgentRun` for each `term.open` whose terminal identifier starts with `agent-`. Its identifier has 32 hexadecimal digits of the `IdSource`. Put `MINDHEAD_RUN_ID` with this value into the environment of the process, and `runId` into the answer.
7. Give the status of the newest `AgentRun` in the answer of `hello`. Send it as the event `agent` through `StateEvents` when `onChange` is called.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-16: each start gives a new run identifier` | `src/supervisor/agent-status/agent-run.test.ts` | Two `term.open` with `agent-1` and `agent-2` on `startSupervisor` give two values of `runId`. Each process prints its `MINDHEAD_RUN_ID`, which is equal to the `runId` of its answer. |
| `AST-6: only the end of the process gives exited` | same | Before the process ends, `status().state` is `starting`, also 60000 ms later on the `TestClock`. After its end it is `exited` with the source `process`. |
| `AST-7: the end has the exit code or the signal` | same | A process with `exit 3` gives `exitCode: 3` without `signal`. A process that gets `kill -9` gives `signal: "SIGKILL"` without `exitCode`. |
| `AST-2: each status has its source, age and run identifier` | same | Each event `agent` of a run from its start to its end is accepted by `agentStatusSchema`, and has `source`, `ageMs` and the `runId`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `exited` is set at one place in the code.
- [ ] `src/shared/agent-status.ts` is the only definition of the states.

**Out of scope.** The states between the start and the end (M3-S3-T07, M3-S3-T08). The record of the agent run (M3-S3-T08b).

### M3-S3-T06 Send harness events with the agent command

- Size: medium
- Depends on: M3-S3-T05
- Implements: AST-17, AST-20, AST-21
- Read: docs/specs/agents/agent-status.md section 4.3 "Event interface" and "Late events"
- Files: create `src/agentcmd/main.ts`; create `src/agentcmd/hook.ts`; create `src/agentcmd/hook.test.ts`; change `src/container/main.ts`; create `src/supervisor/agent-status/hook-request.ts`; create `src/supervisor/agent-status/hook-request.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `runAgentProgram` in `src/agentcmd/main.ts`: `runAgentProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>`
  - `HOOK_LIMIT_MS` in `src/agentcmd/hook.ts`: `const HOOK_LIMIT_MS = 5000`
  - `sendHook` in `src/agentcmd/hook.ts`: `sendHook(options: { socketPath: string; runId: string | undefined; input: ReadableStream<Uint8Array> }): Promise<void>`
  - `handleHook` in `src/supervisor/agent-status/hook-request.ts`: `handleHook(line: string, run: AgentRun | undefined, accept: (body: string) => void, logger: Logger): boolean`
- Uses:
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]` (M2-S3-T02)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; ended(exit: ProcessEnd): void; status(): AgentStatus }` (M3-S3-T05)

**Goal.** A harness hook gives an event to the supervisor in a short time and without an effect on the harness.

**Steps**
1. In `src/agentcmd/main.ts`, export `runAgentProgram`. The word `hook` calls `sendHook`. Each other word writes `mindhead: unknown command` on standard error and gives 2. In `src/container/main.ts`, send each word that is not in `SUPERVISOR_WORDS` to this function and exit with its number.
2. In `hook.ts`, export `sendHook`. It reads at most 1048576 bytes of the input and writes one JSON line `{"method":"hook","runId":<value of MINDHEAD_RUN_ID>,"body":<the text>}` to `/run/mindhead/guest.sock`. `body` is the text without a parse, so that the supervisor sees damaged JSON too. `MINDHEAD_GUEST_SOCKET` can give a different path for a test.
3. The limit `HOOK_LIMIT_MS` (AST-20) starts with the program and includes the input, the connection and the answer. At the limit, close the connection and return.
4. Print nothing on standard output and standard error, and exit with 0 in each case: sent, refused, no socket, limit. A different exit code can change a decision of a harness (AST-21).
5. In `hook-request.ts`, export `handleHook`. It returns `false` for a line that is not a `hook` request. Else it calls `accept(body)` only if `runId` is that of the present run, and returns `true`. A different or an absent `runId` gives one log entry with the level `debug` and without the body.
6. In `supervisor.ts`, give each line of `guest.sock` to `handleHook` with the newest `AgentRun`. `true` gives the answer line `{"ok":true}`. `false` keeps the present answer. `accept` does nothing until M3-S3-T08.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-20: the hook ends in less than 10 seconds without an answer` | `src/agentcmd/hook.test.ts` | The test runs `bun src/container/main.ts hook` as a process with a socket of the test that accepts and never answers. It ends in less than 10000 ms with the exit code 0. The path comes from the variable `MINDHEAD_GUEST_SOCKET`, which only the test sets. |
| `AST-21: the hook prints nothing` | same | For `{"event":"ready"}`, for `{"event`, and without a socket, `stdout` and `stderr` are empty and the exit code is 0. |
| `AST-17: an event of an earlier agent run is ignored` | `src/supervisor/agent-status/hook-request.test.ts` | After a second `AgentRun`, `handleHook` with the `runId` of the first returns `true` and calls `accept` 0 times. With the present one, it calls it 1 time with the body. |
| `AST-17: an event without a run identifier is ignored` | same | A line with an empty `runId` and one without it call `accept` 0 times. The line `{"method":"agent.status"}` returns `false`. |

**Acceptance**

```sh
bun test src/agentcmd/hook.test.ts src/supervisor/agent-status/hook-request.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The hook has no data of the controller and needs no link.
- [ ] The time limit is a named constant with its requirement in a comment.

**Common mistakes.** The 5 second limit is in a real process. The test waits for its end and asserts an upper limit. It does not sleep.

### M3-S3-T07 Find the state from structured events

- Size: medium
- Depends on: M3-S3-T05
- Implements: AST-1, AST-5, AST-8, AST-18, AST-19, AST-22, AST-23
- Read: docs/specs/agents/agent-status.md sections 4.2 and 4.3
- Files: create `src/supervisor/agent-status/signals.ts`; create `src/supervisor/agent-status/machine.ts`; create `src/supervisor/agent-status/machine.test.ts`; create `src/supervisor/agent-status/generic.ts`; create `src/supervisor/agent-status/generic.test.ts`
- Gives:
  - `PromptSignal` in `src/supervisor/agent-status/signals.ts`: `type PromptSignal = { type: "prompt-open"; prompt: string; text?: string } | { type: "prompt-answer"; prompt: string }`
  - `SignalData` in `src/supervisor/agent-status/signals.ts`: `type SignalData = PromptSignal | { type: "ready" | "turn-start" | "helper-start" | "helper-end" } | { type: "turn-end"; background: number; text?: string } | { type: "turn-error"; reason: TurnError; text?: string } | { type: "not-readable"; cause: string }`
  - `TurnError` in `src/supervisor/agent-status/signals.ts`: `type TurnError = "limited" | "signed-out" | "failed"`
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal = { source: "event" | "record"; at: number } & SignalData`
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string }`
  - `initialState` in `src/supervisor/agent-status/machine.ts`: `initialState(now: number): MachineState`
  - `step` in `src/supervisor/agent-status/machine.ts`: `step(state: MachineState, signal: StatusSignal): MachineState`
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal`
- Uses:
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `StatusSource` in `src/shared/agent-status.ts`: `type StatusSource = "process" | "event" | "record" | "activity" | "screen" | "none"` (M3-S3-T05)
  - `AGENT_STATES` in `src/controller/transport/workspace-status.ts`: `const AGENT_STATES = ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"] as const` (M2-S5-T13b)

**Goal.** One pure function gives the state of an agent from its signals.

**Steps**
1. In `signals.ts`, export the types of Gives.
2. In `generic.ts`, export `readGenericEvent` for the status interface `generic`: one JSON object with the field `event`, which is the `type` of the signal, and the fields of the signal with the same names. The parameter `at` is the receive time of the supervisor. Ignore the time in the event.
3. A text that is not JSON gives `not-readable` with the cause `The event is not JSON.` An unknown word, or a field with a wrong type, gives `not-readable` with the cause `The event <word> is not known.` or `The event <word> is not complete.` An absent `background` counts as 0.
4. In `machine.ts`, export `MachineState`, `initialState` (`starting` with the source `process`) and the pure function `step`. Each signal other than those of step 7 sets `since` to its `at` and `source` to its source.
5. `ready` gives `idle` with 0 commands in the background. `turn-end` gives `idle` with its `background`. `turn-start` gives `working`. `turn-error` gives the state of its `reason`. `not-readable` gives `unknown` with its cause. Each other signal removes `cause`.
6. `prompt-open` adds its identifier and gives `waiting`. `prompt-answer` removes only this identifier. The state stays `waiting` while one is left, and then becomes `working`. `ready`, `turn-start`, `turn-end` and `turn-error` remove all identifiers.
7. `helper-start` and `helper-end` change only `since`, and only in the state `working`. After `not-readable`, the next known signal sets the state as usual.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-1: each sequence of signals gives one state of table 1` | `src/supervisor/agent-status/machine.test.ts` | 1000 sequences of 20 signals from a generator with the fixed seed 1: after each `step`, `state` is one word of `AGENT_STATES`. |
| `AST-5: only a ready or turn-end signal gives idle` | same | From each state of `AGENT_STATES`, each signal other than `ready` and `turn-end` gives a state other than `idle`, except from `idle` with a helper signal, which keeps `idle`. |
| `AST-8: idle has the number of commands in the background` | same | `turn-end` with `background: 2` gives `state: "idle"` and `background: 2`. |
| `AST-18 AST-19: an unknown event gives unknown until the next known one` | same | `readGenericEvent` of `{"event":"new"}` and of `{"event` through `step` each give `unknown` with the cause `The event new is not known.` and `The event is not JSON.` `turn-start` then gives `working`. |
| `AST-22: the end of a helper does not end the turn` | same | `turn-start`, `helper-start`, `helper-end` gives `working` after each signal. |
| `AST-23: waiting stays until each prompt has an answer` | same | `prompt-open` for `a` and `b`, then `prompt-answer` for `a` gives `waiting`. `prompt-answer` for `b` gives `working`. |
| `AST-18: the generic adapter reads each event name` | `src/supervisor/agent-status/generic.test.ts` | Each word of `SignalData` other than `not-readable` gives a signal with this `type`. `{"event":5}` gives `not-readable`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts src/supervisor/agent-status/generic.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `machine.ts` reads no clock, no file and no terminal.
- [ ] Only `step` sets `idle`.

**Out of scope.** The record as a second source, the weak sources and the time limits (M3-S4).

### M3-S3-T08 Show the state of the agent to the person

- Size: medium
- Depends on: M3-S3-T06, M3-S3-T07
- Implements: AST-3, AST-4
- Secondary: AST-22
- Read: docs/specs/agents/agent-status.md sections 4.3 and 4.10; docs/specs/interfaces/link-messages.md section 4 "Events with a revision"
- Files: change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/agent-status/agent-run.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; onChange(status: AgentStatus): void }` (M3-S3-T05)
  - `ProcessEnd` in `src/supervisor/terminals.ts`: `type ProcessEnd = { exitCode: number } | { signal: string }` (M3-S3-T05)
  - `handleHook` in `src/supervisor/agent-status/hook-request.ts`: `handleHook(line: string, run: AgentRun | undefined, accept: (body: string) => void, logger: Logger): boolean` (M3-S3-T06)
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal` (M3-S3-T07)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string }` (M3-S3-T07)
  - `initialState` in `src/supervisor/agent-status/machine.ts`: `initialState(now: number): MachineState` (M3-S3-T07)

**Goal.** An event of the harness changes the agent status that the supervisor sends.

**Steps**
1. In `agent-run.ts`, keep one `MachineState`, which starts with `initialState`. `hook(body)` calls `readGenericEvent` with the time of the `Clock`, then `step`, and then `onChange` if the state, the source, the message, the cause or the number of commands changed.
2. If `statusInterface` is absent, or is not `generic`, set `unknown` at the start with the source `none` and the cause `The harness has no structured status source.` `hook` then changes nothing.
3. After `ended`, `hook` changes nothing.
4. Silence of the terminal changes nothing: this card starts no timer. `status()` gives `ageMs` from `since` at the time of the call.
5. In `supervisor.ts`, give `statusInterface` of `term.open` to the `AgentRun`, and let `accept` of `handleHook` call its `hook`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-3: a harness without a structured source is unknown with the cause` | `src/supervisor/agent-status/agent-run.test.ts` | A run without `statusInterface` gives `unknown`, the source `none` and `The harness has no structured status source.`, also after `hook` with `{"event":"ready"}`. |
| `AST-4: silence does not change the state` | same | After `turn-start`, 600000 ms on the `TestClock` give `working` with `ageMs: 600000`. The same after `prompt-open` gives `waiting`. `onChange` was not called in this time. |
| `AST-22: a helper event keeps the state` | same | A real `mindhead hook` process with `{"event":"helper-end"}` during a turn leaves the state `working`, and `ageMs` is 0. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code sets `idle` without a structured signal.

**Out of scope.** The state in the controller and in `ls` (M3-S3-T08b, M3-S3-T08c). The record, the weak sources and the time limits (M3-S4).

### M3-S3-T08b Keep the agent status in the controller

- Size: medium
- Depends on: M3-S3-T08
- Implements: none
- Secondary: AST-2, AST-7
- Read: docs/specs/interfaces/server-interface.md table 16 row `AgentStatus`; docs/specs/interfaces/data-model.md table 7
- Files: change `src/controller/transport/workspace-status.ts`; change `src/controller/transport/workspace-status.test.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/server-interface/state.test.ts`; change `src/controller/lifecycle/agent-start.ts`
- Gives:
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: unknown): void; apply(event: string, data: unknown): void; terminals(): TerminalInfo[]; ports(): number[]; agent(): Found<AgentStatus & { receivedAt: number }> }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `AGENT_RUN` in `src/shared/records/runs.ts`: `const AGENT_RUN: RecordKind<{ harnessVersion: string; model: string; startedAt: number; endedAt?: number }> // key [workspaceId, runId]` (M0-S3-T05)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<{ argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }>` (M2-S5-T04)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `agentStatusSchema` in `src/shared/agent-status.ts`: `const agentStatusSchema: z.ZodType<AgentStatus>` (M3-S3-T05)

**Goal.** The method `state` gives the status of each agent, and the store has each agent run with its start and its end.

**Steps**
1. In `workspace-status.ts`, add `agent()`. It gives the last status that `agentStatusSchema` accepted, with `receivedAt` from the `Clock` of the controller, or `ABSENT` before the first agent run. A value that the schema refuses gives the state `unknown` with the cause `The status of the agent is not readable.`
2. In `src/shared/api/state.ts`, replace the type of the field `agent` of `Workspace`: the fields of `AgentStatus` in `src/shared/agent-status.ts` without `stopped`. The fields `runId`, `background`, `exitCode` and `signal` are an addition to table 16.
3. In `state.ts` of the controller, fill `agent` from the link of the workspace. `ageMs` is the received age and the time after `receivedAt`. Without an agent run, the field is absent.
4. In `agent-start.ts`, send `statusInterface` in `term.open`. After its answer, write the record `AGENT_RUN` with the key of the workspace identifier and `runId`, `harnessVersion: "not known"`, `model: ""` and `startedAt`. M3-S6 gives the real version.
5. Write `endedAt` into this record when a status with `exited` and its `runId` arrives. The status itself stays in memory and does not go into the store.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-2: each status keeps its source, age and run identifier` | `src/controller/transport/workspace-status.test.ts` | An event `agent` with `idle`, `event`, `ageMs: 5` and a `runId` gives the same four values and `receivedAt` of the `TestClock`. The state `sleeping` gives `unknown` with a cause. |
| `AST-7: state has the exit code` | `src/controller/server-interface/state.test.ts` | For a link of `startTestSupervisor` whose status is `exited` with `exitCode: 3`, `state` gives `agent.state: "exited"` and `agent.exitCode: 3`. The record `AGENT_RUN` has `endedAt`. |
| `AST-2: the age grows after the receipt` | same | A status with `ageMs: 1000`, and 5000 ms later on the `TestClock`, gives `ageMs: 6000`. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-status.test.ts src/controller/server-interface/state.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller keeps the status in memory and not in the store.

**Out of scope.** The checks of ranges, the 400 characters and the time limit for the transfer (M3-S4-T07).

### M3-S3-T08c Show the agent state in the command line

- Size: small
- Depends on: M3-S3-T08b
- Implements: none
- Secondary: AST-1, AST-7, AST-22
- Read: docs/specs/agents/agent-status.md table 1; docs/specs/interfaces/command-line.md table 3 row `ls`
- Files: create `src/cli/agent-column.ts`; create `src/cli/agent-column.test.ts`; change `src/cli/commands/workspaces.ts`; change `src/cli/commands/status.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `agentText` in `src/cli/agent-column.ts`: `agentText(agent: Workspace["agent"]): string`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** `mindhead ls` shows what each agent does.

**Steps**
1. In `src/cli/agent-column.ts`, export `agentText`. It gives `<state> (<source>, <age>)`, for example `idle (event, 12 s)`. The age is in `s` below 60 seconds, in `min` below 60 minutes, else in `h`, always cut to a whole number.
2. For `exited`, give `exited (code 3)` or `exited (signal SIGKILL)`. Without an agent status, give `no agent`.
3. In `ls` and `status`, add the column `AGENT` with `agentText` after `STATE`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-1: the column has the state, the source and the age` | `src/cli/agent-column.test.ts` | `idle`, `event`, 12500 ms gives `idle (event, 12 s)`; `working` with 10800000 ms gives `working (event, 3 h)`; `undefined` gives `no agent`. |
| `AST-1: the state follows the turns of the harness` | `tests/e2e/agent.test.ts` | The prompt `$ !ask go` gives `agent.state: "waiting"` in `workspace()`. After `type("y")`, it becomes `idle` with the source `event`, in at most 10000 ms. |
| `AST-22: a helper event from the workspace keeps the state` | same | The prompt `$ echo '{"event":"helper-end"}' \| mindhead hook; sleep 3` gives `working` during the 3 seconds, and then `idle`. |
| `AST-7: ls shows the exit code` | same | The prompt `$ !exit 3` leads to a line of `runCli(["ls"])` with `exited (code 3)`. |

**Acceptance**

```sh
bun test src/cli/agent-column.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead ls` never shows `idle` without a structured signal.

**Out of scope.** The state of a workspace without an answer (M3-S4-T08).

### M3-S3-T09 Start the harness again after its end

- Size: medium
- Depends on: M3-S3-T08c
- Implements: none
- Secondary: LFC-14, LFC-15, LFC-16
- Read: docs/specs/workspaces/lifecycle.md sections 4.6 and 4.7; docs/specs/interfaces/server-interface.md table 21 row `agent.launch`
- Files: change `src/shared/api/terminals.ts`; change `src/controller/lifecycle/agent-start.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/harnesses/start-agent.test.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`
- Gives:
  - `agent.launch` in `src/shared/api/terminals.ts`: `agent.launch({ id: string; prompt?: string; resume?: boolean }): TerminalInfo`
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>`
  - `launchAgent` in `src/controller/harnesses/start-agent.ts`: `launchAgent(controller: Controller, workspaceId: string, options: { prompt?: string; resume: boolean; operation: string }): Promise<Outcome<{ terminal: string }, "not_running" | "agent_runs" | "harness-not-available" | "start-refused">>`
  - `AgentContext` in `src/controller/lifecycle/agent-start.ts`: `type AgentContext = Pick<StartContext, "workspaceId" | "deps" | "hello">`
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: AgentContext, commands: AgentCommands, argv: string[], options?: { operation?: string }): Promise<Outcome<{ runId: string }>>`
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: AgentContext, commands: AgentCommands): Promise<Outcome<{ runId: string }>>`
- Uses:
  - `TerminalInfo` in `src/shared/api/state.ts`: `type TerminalInfo = { id: string; title: string; kind: "agent" | "shell" | "setup" | "command"; cols: number; rows: number; running: boolean; exitCode?: number }` (M3-S1-T10)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(taskPrompt: string): string[]; resume(): string[]; promptRoute: "argument" | "terminal"; env: Record<string, string>; files: Record<string, string>; statusInterface?: string }` (M3-S3-T02c)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }` (M2-S7-T01b)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `buildStartCommand` in `src/controller/harnesses/start-command.ts`: `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }` (M3-S3-T02c)
  - `agentStepOf` in `src/controller/harnesses/start-agent.ts`: `agentStepOf(controller: Controller): AgentStep` (M3-S3-T03)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: StartContext, commands: AgentCommands, argv: string[]): Promise<Outcome<true>>` (M2-S7-T11)
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: StartContext, commands: AgentCommands): Promise<Outcome<true>>` (M2-S7-T11)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A client can start a harness that ended, and the task prompt never goes to the agent a second time.

**Steps**
1. In `terminals.ts`, define `agent.launch` (class `host`, `unanswered: "workspace-no-answer"`). The default of `resume` is `true`.
2. In `agent-start.ts`, let `runAgentStep` and `openAgentTerminal` take an `AgentContext`, and give the `runId` of the answer of `term.open`, or that of `hello` for an agent that runs. `openAgentTerminal` uses `options.operation` as its operation identifier if it is there.
3. In `start-agent.ts`, export `startAgent`. It makes the commands of the harness and gets `hello` with `links.connect`. Without `options`, it calls `runAgentStep`. A `failure` has the reason `harness-not-available` or `start-refused` with its message, and an `unknown` stays. `agentStepOf` now calls `startAgent`: no other function starts an agent.
4. With `options`, `startAgent` calls `openAgentTerminal` with the `argv` of `buildStartCommand` for `resume`, `prompt` and `model`. `resume` is `true` if it is absent. A prompt comes after the arguments of `resume`. The stored task prompt is never used here. `openAgentTerminal` keeps the mark `started`, and changes `none` and `asked` as in a first start.
5. Export `launchAgent`. It works in the lock of the workspace. A stored state other than `running` gives `not_running`. An agent terminal whose process runs gives `agent_runs`. Then it calls `startAgent` with its options.
6. In `calls.ts`, add the handler of `agent.launch`. `not_running` and `agent_runs` give `state-not-permitted`, and `harness-not-available` and `start-refused` give `harness-not-available`. The answer is the `TerminalInfo` of the new terminal.
7. `examine` looks in the terminal list of the link for the terminal of this operation: `agent-<10 digits of the operation identifier>`. It gives its `TerminalInfo`, or `ABSENT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-15: launch refuses a second agent` | `src/controller/harnesses/start-agent.test.ts` | With an agent terminal that runs, `launchAgent` gives `failure` with `agent_runs`, and `received()` has no second `term.open`. |
| `LFC-16: launch does not give the task prompt again` | same | After the end of the agent process, `launchAgent` with `resume: true` sends the arguments of `resume()`, and no argument contains the task prompt. With `resume: false` it is the same. |
| `LFC-14: launch stores the instance before the command` | same | At the `term.open`, the store has the supervisor instance of the link and the mark `started`. |
| `LFC-16: each start goes through startAgent` | same | The step of `agentStepOf` for the mark `none` sends one `term.open` with the task prompt, and `startAgent` without options then gives the `runId` of the agent that runs and sends none. |
| `LFC-15: a repeated launch finds its terminal` | `src/controller/lifecycle/calls.test.ts` | `examine` of `agent.launch` gives the terminal with the 10 digits of the operation, and `ABSENT` for a different operation. |

**Acceptance**

```sh
bun test src/controller/harnesses/start-agent.test.ts src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `19 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path of the code sends the stored task prompt two times for one workspace.

**Out of scope.** The command (M3-S3-T09b).

### M3-S3-T09b Add the command launch

- Size: small
- Depends on: M3-S3-T09
- Implements: none
- Secondary: LFC-15, LFC-16
- Read: docs/specs/interfaces/command-line.md table 3; docs/specs/workspaces/lifecycle.md section 4.6
- Files: change `src/cli/commands/workspaces.ts`; change `src/cli/commands/workspaces.test.ts`; change `tests/e2e/agent.test.ts`
- Gives: none
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `workspace.start` in `src/shared/api/workspaces.ts`: `workspace.start({ id: string }): null` (M3-S2-T10)
  - `workspace.stop` in `src/shared/api/workspaces.ts`: `workspace.stop({ id: string }): null` (M3-S2-T10)
  - `agent.launch` in `src/shared/api/terminals.ts`: `agent.launch({ id: string; prompt?: string; resume?: boolean }): TerminalInfo` (M3-S3-T09)

**Goal.** A person starts a harness that ended, and the agent continues its conversation after a restart.

**Steps**
1. Add `launch <workspace> ["<text>"] [--new]` to `WORKSPACE_COMMANDS`. It sends `agent.launch` with the text as `prompt`, and `resume: false` for `--new`.
2. The text after a success is `The agent of <name> starts and continues its conversation.`, or `The agent of <name> starts a new conversation.` for `--new`.
3. For `state-not-permitted`, print the error of the server without a change.
4. In the end-to-end tests, count the lines with the type `prompt` in `/home/agent/.scripted/record.jsonl`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-16: launch sends if the conversation continues` | `src/cli/commands/workspaces.test.ts` | `launch red` gives one `agent.launch` with `resume: true`, and `launch red "go" --new` one with `prompt: "go"` and `resume: false`. |
| `LFC-16: the harness continues the conversation after a restart` | `tests/e2e/agent.test.ts` | After `workspace.stop` and `workspace.start`, the record has the task prompt 1 time. The next typed prompt gives `MINDHEAD-SCRIPTED-DONE 2`. |
| `LFC-16: launch starts a harness that ended` | same | After the prompt `$ !exit 0`, `runCli(["launch", <name>])` gives `exitCode` 0. The state becomes `idle`, the `runId` is different, and the record has the first prompt 1 time. |
| `LFC-15: launch of an agent that runs fails` | same | `runCli(["launch", <name>])` gives `exitCode` 1, and `exec(["pgrep", "-fc", "scripted/main.js"])` gives `1`. |

**Acceptance**

```sh
bun test src/cli/commands/workspaces.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command does not say that the agent is ready.

**Out of scope.** A new model or a new harness (M5-S7).

### M3-S3-T10 Refuse and explain harnesses at the selection

- Size: medium
- Depends on: M3-S3-T09
- Implements: HRN-4, HRN-64, HRN-65
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2
- Files: create `src/controller/harnesses/selection.ts`; create `src/controller/harnesses/selection.test.ts`; change `src/controller/projects/calls.ts`; change `src/controller/lifecycle/calls.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `checkForPerson` in `src/controller/harnesses/selection.ts`: `checkForPerson(harness: KnownHarness): { notices: ("no-structured-source" | "terms")[] }`
  - `checkForOrchestrator` in `src/controller/harnesses/selection.ts`: `checkForOrchestrator(harness: KnownHarness): Outcome<true, "no-structured-source" | "no-status-fixtures" | "not-built-in">`
  - `HarnessObject` in `src/shared/api/state.ts`: `type HarnessObject = { id: string; name?: string; structuredSource: boolean; terms: boolean; refused?: { element: string; cause: string } }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Record<string, LinkMethod> // one entry for each method and event of the link: sender, class, limit in seconds, params schema, answer schema` (M2-S5-T02)
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress }): Project` (M3-S2-T07)
  - `project.update` in `src/shared/api/projects.ts`: `project.update({ id: string; patch: Partial<Project> }): Project` (M3-S2-T07)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)

**Goal.** The controller refuses a harness that is not known, and refuses one without a trusted status for an orchestrator.

**Steps**
1. In `selection.ts`, export `checkForPerson`. It gives `no-structured-source` for a definition without `status`, and `terms` for each harness other than `shell`, which has no maker.
2. Export `checkForOrchestrator`. It refuses in this sequence: a definition without `status`, a definition with `builtIn: false`, a definition with `fixtures: "incomplete"`. The message is `The harness <id> cannot be used by an orchestrator: <cause>.`
3. In the handler of `project.update`, use `checkForOrchestrator` for the setting `orchestrator.harness` and for each item of `orchestrator.harnesses`. A refusal gives `harness-not-available`, and the call stores nothing. M5-S2 calls the same function for `spawn`.
4. In the handlers of `project.add`, `project.update` and `workspace.create`, refuse a harness that the call contains and for which `HarnessSet` gives a `failure`, with `harness-not-available` and its message. A project without a harness in the call keeps the default of the settings, also before its definition exists (M3-S6).
5. In the two `state.ts`, add the list `harness` to `objects`: one entry for each harness of `list()` and for each entry of `refused`. `structuredSource` and `terms` come from `checkForPerson`. This list is an addition to the specification.
6. A request of an agent for a harness definition has no method in `LINK_CATALOG`, thus the supervisor requests of M2-S5 refuse it. Add no such method.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-64: an orchestrator cannot use a harness without a structured source` | `src/controller/harnesses/selection.test.ts` | `project.update` with `orchestrator.harness: "shell"` gives `harness-not-available` with `cannot be used by an orchestrator`. The settings are equal to those before. `workspace.create` with the harness `shell` gives a `Workspace`. |
| `HRN-65: an orchestrator needs complete status fixtures` | same | A built-in harness with `status` and `fixtures: "incomplete"` gives `no-status-fixtures`. The same with `complete` gives `success`. A custom one gives `not-built-in`. |
| `HRN-4: an agent cannot change a harness definition` | same | The test supervisor sends the requests `harness.put` and `agent.harness` over its link. Each one gets an error, and `list()` is equal to the list before. |
| `HRN-64: a harness that is not known is refused` | same | `project.add` and `workspace.create` with the harness `none` each give `harness-not-available`, and the store has no new record. |

**Acceptance**

```sh
bun test src/controller/harnesses/selection.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two checks are in `selection.ts` only.

**Out of scope.** The notices to the person (M3-S3-T10b).

### M3-S3-T10b Tell the person about a harness at its selection

- Size: small
- Depends on: M3-S3-T10
- Implements: HRN-7, HRN-66
- Read: docs/specs/agents/harnesses.md requirements HRN-7 and HRN-66
- Files: create `src/cli/harness-notice.ts`; create `src/cli/harness-notice.test.ts`; change `src/cli/commands/project.ts`; change `src/cli/commands/workspaces.ts`
- Gives:
  - `printHarnessNotice` in `src/cli/harness-notice.ts`: `printHarnessNotice(harness: HarnessObject | undefined, context: CliContext): void`
- Uses:
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly { key: string; option: string; label: string; permitted: string; default: unknown }[] // key is the path of the field in the type Project, for example defaults.limits.pids` (M1-S5-T05)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress }): Project` (M3-S2-T07)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `HarnessObject` in `src/shared/api/state.ts`: `type HarnessObject = { id: string; name?: string; structuredSource: boolean; terms: boolean; refused?: { element: string; cause: string } }` (M3-S3-T10)

**Goal.** A person learns what a harness lacks, and that they accept its terms, before a call selects it.

**Steps**
1. In `harness-notice.ts`, export `printHarnessNotice`. For `terms: true`, it writes on standard error `The maker of <id> has terms of use. You accept them when you select this harness.`
2. For `structuredSource: false`, it writes `<id> does not tell Mindhead its state. You must send each message to it yourself.`
3. Call it in `project add`, in `project set --harness` and in `new --harness`, after `state` gave the list `harness` and before the change is sent. Without the option `--harness`, `project add` uses the entry of the default harness of `PROJECT_SETTINGS`.
4. If the list has no entry for the harness, print nothing. The controller then refuses the call.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-7: the CLI tells before the call that there is no structured source` | `src/cli/harness-notice.test.ts` | The target answers `state` with `shell`, `structuredSource: false`. At the call `workspace.create` of `new "x" --harness shell`, `stderr` already has `shell does not tell Mindhead its state.` |
| `HRN-66: the CLI tells that the person accepts the terms` | same | `project add . --harness scripted` gives `stderr` with `The maker of scripted has terms of use.` before `project.add` arrives. For `shell`, `stderr` has no `terms`. |

**Acceptance**

```sh
bun test src/cli/harness-notice.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The notice is on standard error, so that `--json` stays one JSON value.

**Out of scope.** The window (M4-S12).

### M3-S3-T11 Add the demonstration of the agent

- Size: small
- Depends on: M3-S3-T09b, M3-S3-T10b
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8
- Files: create `scripts/dev/demo-m3-s3.ts`
- Gives: none
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>` (M3-S3-T02b)

**Goal.** One script shows an agent from its task prompt to its end.

**Steps**
1. Create `demo-m3-s3.ts`. Use `dist/mindhead` with `runProgram` and a temporary `MINDHEAD_HOME`. Call `writeScriptedDefinition` for this home before `serve --port 0`. Make the project directory with `makeGitRepository`.
2. Step 1 runs `project add <directory> --harness scripted --name demo` and prints the line with `terms of use`. Step 2 runs `new "$ echo hi > hi.txt" --name one` and reads `ls --json` each 500 ms until `agent.state` is `idle`. It prints the line of `ls`.
3. Step 3 prints `cat /workspace/hi.txt` from the main container, which gives `hi`. Step 4 runs `stop one` and `start one` and prints the number of `prompt` lines in `/home/agent/.scripted/record.jsonl`, which is 1.
4. Step 5 runs `new "$ !ask go" --name two` and prints its line with `waiting`. Step 6 runs `new "$ !exit 3" --name three` and prints its line with `exited (code 3)`.
5. Each step prints `STEP <n> OK: <text>`. At the end, also after a failed step, remove the containers, volumes and networks with the label `mindhead.managed=1` of this controller, stop the server, and print `M3-S3 DEMO PASSED` if no step failed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun run build
bun scripts/dev/demo-m3-s3.ts
bun run check
```

Expected: exit code 0; six lines `STEP 1 OK` to `STEP 6 OK` and the last line `M3-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script waits for a state with a limit of 120 seconds and does not use a fixed delay in place of a condition.
- [ ] `podman ps -a --filter label=mindhead.managed=1` has no container of the script after it.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HRN-4 | An orchestrator with the agent command asks for a change of a definition. | M5-S12 |
| HRN-6 | The harness of the first complete case does not update itself. | M3-S16 |
| HRN-7 | The window shows the fact at the selection of a harness. | M4-S12 |
| HRN-64 | `mindhead spawn` with such a harness is refused. | M5-S2 |
| HRN-65 | A planned task with such a harness is refused. | M5-S2 |
| HRN-66 | The window shows the notice about the terms. | M4-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S3
bun scripts/dev/demo-m3-s3.ts
```

Expected: each command exits with 0. The trace prints `0 requirements without a test`. The last line is `M3-S3 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s3.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows `idle` with the source `event`. Step 5 shows `waiting`. Step 6 shows `exited` and `3`. The last line is `M3-S3 DEMO PASSED`.
