# M3-S3 Scripted harness and agent start

Milestone: M3 agent
Sprint: M3-S3
Depends on: M3-S2
Requirements: AST 1-8, 16-23; HRN 1-7, 64-66; TST 11
Specifications: docs/specs/agents/agent-status.md, docs/specs/agents/harnesses.md, docs/specs/quality/testing.md
Tasks: 11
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

- D1: The scripted harness of conventions.md is a harness definition for tests, and the lifecycle tests use it (M3-S3-T02, M3-S3-T03, M3-S3-T04).
- D2: The controller starts a harness only from a complete definition and takes no container option from it (M3-S3-T01, M3-S3-T03, M3-S3-T10).
- D3: The supervisor starts the agent in a terminal, and the agent has a state with its data (M3-S3-T03, M3-S3-T05, M3-S3-T08, M3-S3-T09).
- D4: Turn events from the structured source of the harness change the state (M3-S3-T06, M3-S3-T07, M3-S3-T08).

## Tasks


### M3-S3-T01 Read and check harness definitions

- Size: medium
- Depends on: none
- Implements: HRN-1, HRN-2, HRN-3
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md table 10
- Files: create `src/shared/harness-definition.ts`; create `src/shared/harness-definition.test.ts`; create `src/controller/harnesses/definitions.ts`; create `src/controller/harnesses/definitions.test.ts`; change the start options of the controller (M0-S4)

**Goal.** The controller has a checked set of harness definitions, and a start from an incomplete one is refused with the name of the element.

**Steps**
1. In `src/shared/harness-definition.ts`, export the strict `zod` schema `harnessDefinitionSchema` with the names and types of table 10 of Data model, and `type HarnessDefinition`. All names other than `id` are optional in the schema. An unknown name fails.
2. Export `missingElement(definition: HarnessDefinition): string | undefined`. The necessary elements are: `id`; `npm` or `install`; `bin` and `args`; `prompt` with `via`. It returns the name of the first absent one.
3. Export `hasStructuredSource(definition): boolean`, which is `true` if `status` is there.
4. In `src/controller/harnesses/definitions.ts`, export `type BuiltInHarness = { definition: HarnessDefinition; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` and `const BUILT_IN_HARNESSES: BuiltInHarness[]`. It has one entry now: `shell`, a shell without a harness, with the program `bash`, the arguments `["-l"]`, the prompt route `type`, no `status` and `incomplete`.
5. Export `loadHarnesses(builtIn: BuiltInHarness[], file: Outcome<Found<unknown>>): HarnessSet` with `get(id): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">` and `refused: { id: string; element: string; cause: string }[]`. `file` is the content of `harnesses.json`, read with the module of M0-S3 (to find it, `bun run trace DAT-36` prints the test file adjacent to it). `KnownHarness` is the merged definition with `builtIn: boolean`, `updateOff` and `fixtures`.
6. An item with the identifier of a built-in definition replaces only the elements that it has (HRN-2). An item that the schema refuses goes into `refused`. All other definitions stay.
7. Give the start function of the controller (to find it, `bun run trace CMP-1` prints the test file adjacent to it) the option `builtInHarnesses`, with `BUILT_IN_HARNESSES` as the default. Tests add the scripted harness there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-1: a definition without a necessary element is refused with its name` | `src/controller/harnesses/definitions.test.ts` | One custom definition for each necessary element, without this element: `get` gives `harness-not-complete`, and the message has the element. |
| `HRN-2: a custom definition replaces only its own elements` | same | An item with the identifier of a built-in definition and new `args` changes `args`. The program, the credentials and the skills stay. |
| `HRN-3: a mount or a capability in a definition is refused` | same | Items with `mounts`, `capabilities` and `privileged` each go into `refused` with the element. A good item next to them still loads. |
| `HRN-1: the schema accepts each name of table 10` | `src/shared/harness-definition.test.ts` | A definition with each name of table 10 passes. A number as `bin` fails and names `bin`. |

**Acceptance**

```sh
bun test src/controller/harnesses/definitions.test.ts src/shared/harness-definition.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No type below `src/controller/containers/` has a field that comes from a harness definition.
- [ ] Each reader of a definition uses `HarnessSet`.

**Out of scope.** The rules HRN-8 to HRN-14 for a damaged file and for a definition that disappears (M5-S7). The definition of the first complete case (M3-S6).

### M3-S3-T02 Write the scripted harness program

- Size: medium
- Depends on: M3-S3-T01
- Implements: none
- Read: docs/build/conventions.md section 7; docs/specs/quality/testing.md section 4 "The scripted harness"
- Files: create `src/testing/scripted-harness/main.ts`; create `src/testing/scripted-harness/main.test.ts`; create `src/testing/scripted-harness/definition.ts`; create `src/testing/scripted-harness/record.ts`; change `src/testing/e2e-target.ts`

**Goal.** A program takes the place of a harness and its model, and does exactly the command lines of its prompt.

**Steps**
1. `main.ts` takes the first prompt from its last argument after `--`, and `--continue`. Without a prompt argument it waits for input. It runs each line that starts with `$ ` with `sh -c` in the present directory and prints the output. It prints each other line without an effect. Then it prints `MINDHEAD-SCRIPTED-DONE <n>`.
2. Put the terminal in raw mode. The input field is the last line: `scripted> `, then the sequence `ESC ] 133 ; B BEL`, then the typed text. Above 1000 characters, show `[Pasted <n> characters]` in place of the text. `Ctrl-C` clears the field, or ends the turn if one runs.
3. Switch on bracketed paste (`ESC [ ? 2004 h`). A pasted text goes into the field with its line feeds, and the next `Enter` submits the field. Lines that are typed without a paste are one prompt that ends at an empty line.
4. At each event, run `mindhead hook` with one JSON object on standard input: `{ "event": <name>, "at": <milliseconds>, ... }`. The names are `ready`, `turn-start`, `turn-end` (`background`: number of commands that `&` started and that still run), `prompt-open` (`prompt`: identifier, `text`) and `prompt-answer` (`prompt`). Ignore a failure of the command.
5. `record.ts` appends one JSON line to `/home/agent/.scripted/record.jsonl` (or below `SCRIPTED_HOME`) for each prompt, output, `turn-start` and `turn-end`, each with `at`. With `--continue`, the program reads the file, continues the count, and exits with 1 if there is no file.
6. `$ !ask <text>` prints `? <text> [y/n]`, sends `prompt-open`, reads one key, sends `prompt-answer` and prints `answer: <key>`. `$ !exit <code>` ends the program.
7. `definition.ts` exports `SCRIPTED: BuiltInHarness`: `id` `scripted`, `install` `true` (a command without an effect), `seed` with the built program text at `/home/agent/.scripted/main.js`, `bin` `bun`, `args` with that path, `prompt` `{ via: "arg" }`, `resume` `["--continue"]`, `status` `generic`, `updateOff.env` `{ SCRIPTED_UPDATE: "off" }`, `fixtures` `complete`. The program writes the file `/home/agent/.scripted/updated` at its start unless this variable is `off`.
8. Export `buildScripted(): Promise<BuiltInHarness>`, which builds `main.ts` to one file with `Bun.build` and fills `seed`, and `writeScriptedDefinition(configDir: string): Promise<void>`, which writes the same definition into `harnesses.json` for a server that runs as `mindhead serve`. In `src/testing/e2e-target.ts`, start the controller of each target with `builtInHarnesses` that has the result of `buildScripted()`, built one time for each run.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the scripted harness runs only the lines with a dollar sign` | `src/testing/scripted-harness/main.test.ts` | In a pseudo terminal, the prompt `$ echo hi` with a second line `rm x` prints `hi`, the text `rm x` and `MINDHEAD-SCRIPTED-DONE 1`. The file `x` stays. |
| `a pasted text and Enter are the next prompt` | same | A bracketed paste of two lines runs nothing before `Enter`. After it, the marker has the number 2. |
| `the harness continues its count from the record` | same | After an end and a start with `--continue`, the next marker has the number 3. Without a record, the exit code is 1. |
| `each turn gives its events in sequence` | same | A stand-in `mindhead` first in `PATH` records `ready`, `turn-start`, `turn-end`. `$ !ask go` gives `prompt-open` with the text `go`, and `prompt-answer` after the key `y`. |

**Acceptance**

```sh
bun test src/testing/scripted-harness/main.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The program opens no network connection.
- [ ] `BUILT_IN_HARNESSES` does not contain `scripted`. Only tests and demonstrations add it.

**Common mistakes.** Do not read the prompt line by line from a cooked terminal. The delivery of M3-S5 needs a real input field with a paste.

### M3-S3-T03 Start the agent of a workspace

- Size: medium
- Depends on: M3-S3-T02
- Implements: HRN-5, HRN-6
- Read: docs/specs/workspaces/lifecycle.md sections 4.5 step 8, 4.6 and 4.7; docs/specs/agents/harnesses.md section 4.1
- Files: create `src/controller/harnesses/start-command.ts`; create `src/controller/harnesses/start-command.test.ts`; create `src/controller/harnesses/start-agent.ts`; change the start sequence of M2-S7 (step 8); create `src/testing/scripted-workspace.ts`; create `tests/e2e/agent.test.ts`

**Goal.** The last step of a workspace start runs the harness in the agent terminal with the task prompt.

**Steps**
1. In `start-command.ts`, export `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }`. It is pure. `argv` is `bin`, `args`, `updateOff.args`, the arguments of `resume` or the prompt. `env` is `env` of the definition and `updateOff.env`.
2. Prompt route `arg`: add `--` and then the prompt as one argument. Route `flag`: add the text `<flag>=<prompt>` as one argument. Route `type`: return it in `typed`. Thus a prompt that starts with a hyphen is never an option (HRN-5).
3. In `start-agent.ts`, export `startAgent(controller, workspace): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>`. Get the harness from `HarnessSet` of `src/controller/harnesses/definitions.ts`. Write the files of `seed` with the link request `fs.write` if they are absent. Send `term.open` with the kind `agent`, the command, the environment and the directory `/workspace`.
4. Replace the stand-in for step 8 in the start sequence of M2-S7 (to find it, `bun run trace LFC-15` prints the test file adjacent to it) with `startAgent`. That sequence stores the supervisor instance and the agent-start mark before and after the call (LFC-14, LFC-15) and tells if the harness continues (LFC-16). Keep those lines.
5. An answer that is lost gives `unknown`, and the mark stays `asked`. An error answer gives `failure`. The start sequence then does what M2-S7 has for the two.
6. In `src/testing/scripted-workspace.ts`, export `startScriptedWorkspace(target, options: { prompt: string; name?: string })`, which adds a project with the harness `scripted`, makes the workspace and waits for `running`, and `waitForMarker(workspace, n: number)`, which reads the agent terminal until `MINDHEAD-SCRIPTED-DONE <n>` with a limit of 60 seconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-5: a task prompt with a hyphen is text` | `src/controller/harnesses/start-command.test.ts` | `--help me with the tests` is the last argument after `--` for `arg`, and a part of one argument for `flag`. |
| `HRN-6: each start has the settings that switch the update function off` | same | `updateOff` is in the arguments and the environment of a first start and of a continued start. |
| `HRN-5 TST-11: the agent does the command lines of its task prompt` | `tests/e2e/agent.test.ts` | `$ echo hi > hi.txt` leads to `MINDHEAD-SCRIPTED-DONE 1`, and `/workspace/hi.txt` has `hi`. |
| `HRN-5: the harness gets the text with a hyphen as its task` | same | The prompt `--help me with the tests` appears in the conversation record of the harness with the same characters. |
| `HRN-6: the harness does not update itself` | same | The file `/home/agent/.scripted/updated` is absent after the start. |

**Acceptance**

```sh
bun test src/controller/harnesses/start-command.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each lifecycle test in `tests/e2e/` that needs an agent action uses `startScriptedWorkspace`.
- [ ] The task prompt is in no label and in no log.

**Out of scope.** The state of the agent (T05 to T08). The typed prompt route (M3-S5 delivers it).

### M3-S3-T04 Move the lifecycle tests to the scripted harness

- Size: medium
- Depends on: M3-S3-T03
- Implements: TST-11
- Read: docs/specs/quality/testing.md section 4 "The scripted harness"; docs/build/conventions.md sections 6.4 and 7
- Files: change `tests/e2e/command-line.test.ts`; change the other files of `tests/e2e/` that start a workspace (set-up only); create `src/testing/lifecycle-tests.test.ts`; change `scripts/demo/m2.ts` and `scripts/dev/demo-m3-s2.ts` (harness only)

**Goal.** Each earlier end-to-end test and demonstration starts its workspaces with the scripted harness, because a start needs a known harness now.

**Steps**
1. The default harness of a project is the one of the first complete case, and its definition comes in M3-S6. Until then, a start with the default fails with `harness-not-available`. Thus each test must select a harness.
2. Run `grep -ln "startWorkspace\|workspace.create\|\"new\"" tests/e2e/*.test.ts`. In each of these files, set the harness of the test project to `scripted`. A test that needs no agent action gets the task prompt `wait`. Change no assertion, no name and no time limit.
3. In the two demonstrations, call `writeScriptedDefinition` of `src/testing/scripted-harness/definition.ts` for the config directory of the temporary home before the server or the controller starts, and add the project with the harness `scripted`.
4. In `lifecycle-tests.test.ts`, read each file of `tests/e2e/` as text. A file that starts a workspace must use `startScriptedWorkspace` or the harness `scripted`, and must not name a different harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-11: each lifecycle test uses the scripted harness` | `src/testing/lifecycle-tests.test.ts` | No file of `tests/e2e/` that starts a workspace is without the scripted harness. A sample text with a different harness is found. |

**Acceptance**

```sh
bun test src/testing/lifecycle-tests.test.ts
bun run test:e2e
bun scripts/demo/m2.ts && bun scripts/dev/demo-m3-s2.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 1 test of this card; the end-to-end suite prints `0 fail`; the last lines are `M2 DEMO PASSED` and `M3-S2 DEMO PASSED`; `bun run check` exits with 0.

**Done when**
- [ ] `git diff` of `tests/e2e/` has no changed `expect` line.
- [ ] No test and no demonstration contacts a model service.

**Out of scope.** Tests of the harness of the first complete case (M3-S6). They do not use a lifecycle test for this.

### M3-S3-T05 Give each agent run its identifier and its end

- Size: medium
- Depends on: M3-S3-T03
- Implements: AST-2, AST-6, AST-7, AST-16
- Read: docs/specs/agents/agent-status.md sections 4.2 and 4.6
- Files: create `src/shared/agent-status.ts`; create `src/supervisor/agent-status/agent-run.ts`; create `src/supervisor/agent-status/agent-run.test.ts`; change the handler of `term.open` in the supervisor; change `src/controller/harnesses/start-agent.ts`; change `tests/e2e/agent.test.ts`

**Goal.** The supervisor knows each agent run, its identifier and how its process ended.

**Steps**
1. In `src/shared/agent-status.ts`, export `const AGENT_STATES` with the nine words of table 1, `const STATUS_SOURCES = ["process", "event", "record", "activity", "screen", "none"]`, and `agentStatusSchema` with `runId`, `state`, `source`, `ageMs`, and the optional `message`, `cause`, `background`, `exitCode`, `signal`, `stopped` (list of sources). If M2-S5 has a schema for the agent state in `hello` (to find it, `bun run trace CMP-10` prints the test file adjacent to it), replace it with this one and correct its users.
2. In `agent-run.ts`, export `class AgentRun` with `runId` (32 hexadecimal digits from `IdSource`), `startedAt`, and `status(): AgentStatus`. At the start, the state is `starting` with the source `process`.
3. For `term.open` with the kind `agent`, make an `AgentRun`, put `MINDHEAD_RUN_ID=<runId>` into the environment of the process, and return the `runId` in the answer. Before the first agent run, the workspace status has no agent.
4. When the operating system gives the end of the process, set `exited` with the source `process` and either `exitCode` or `signal`. No other input sets `exited`.
5. `ageMs` is the time after the last signal that agrees with the state, on the `Clock` of the supervisor. Send no absolute time.
6. In `start-agent.ts`, store the record Agent run (workspace, run identifier, harness version, start time), and its end when the state `exited` comes. The scripted harness has the version `scripted`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-16: each start gives a new run identifier` | `src/supervisor/agent-status/agent-run.test.ts` | Two starts in one supervisor give two identifiers, and each process sees its own in `MINDHEAD_RUN_ID`. |
| `AST-6: only the end of the process gives exited` | same | An event with the name `session-end` does not give `exited`. The end of the process does. |
| `AST-7: the end has the exit code or the signal` | same | Real processes that end with the code 3 and with the signal 9 give `exitCode: 3` and `signal: "SIGKILL"`. |
| `AST-2: each status has its source, age and run identifier` | `tests/e2e/agent.test.ts` | Each `agent` event that the controller gets for one turn passes `agentStatusSchema`. |
| `AST-7: the controller shows the exit code` | same | The prompt `$ !exit 3` leads to `exited` with 3 in the method `state`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `exited` is set at one place in the code.
- [ ] `src/shared/agent-status.ts` is the only definition of the states.

### M3-S3-T06 Send harness events with the agent command

- Size: medium
- Depends on: M3-S3-T05
- Implements: AST-17, AST-20, AST-21
- Read: docs/specs/agents/agent-status.md section 4.3 "Event interface" and "Late events"
- Files: create `src/agentcmd/hook.ts`; create `src/agentcmd/hook.test.ts`; change `src/agentcmd/main.ts`; create `src/supervisor/agent-status/hook-request.ts`; create `src/supervisor/agent-status/hook-request.test.ts`

**Goal.** A harness hook gives an event to the supervisor in a short time and without an effect on the harness.

**Steps**
1. In `src/agentcmd/main.ts`, add the word `hook`. It is for harnesses and not for agents, thus the help does not show it.
2. `hook.ts` reads standard input up to 1048576 bytes, reads `MINDHEAD_RUN_ID`, and sends one request `hook` with `{ runId, body }` through `/run/mindhead/guest.sock` (CMP-8). `body` is the text without a parse, so that the supervisor sees damaged JSON too.
3. The total limit is `HOOK_LIMIT_MS = 5000` from the start of the program, for the input, the connection and the answer. At the limit, stop.
4. Print nothing on standard output and standard error, and exit with 0 in each case: sent, refused, no supervisor, limit. Another exit code can change a decision of a harness (AST-21).
5. In `hook-request.ts`, export `handleHook(request, run: AgentRun | undefined, accept: (body: string) => void): { ok: true }`. A `runId` that is not the one of the present run is ignored and logged with the level `debug`. The supervisor answers `hook` itself and does not send it over the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-20: the hook ends in less than 10 seconds without an answer` | `src/agentcmd/hook.test.ts` | A real socket that accepts and never answers. The real process ends before 10 seconds with the exit code 0. |
| `AST-21: the hook prints nothing` | same | For a normal event, for damaged JSON, and without a socket, both outputs are empty and the exit code is 0. |
| `AST-17: an event of an earlier agent run is ignored` | `src/supervisor/agent-status/hook-request.test.ts` | With a second run, an event with the identifier of the first does not call `accept`. One with the present identifier does. |
| `AST-17: an event without a run identifier is ignored` | same | An empty and an absent identifier do not call `accept`. |

**Acceptance**

```sh
bun test src/agentcmd/hook.test.ts src/supervisor/agent-status/hook-request.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The hook has no data of the controller and needs no link.
- [ ] The time limit is a named constant with its requirement in a comment.

**Common mistakes.** The 5 second limit is in a real process. The test waits for its end and asserts an upper limit. It does not sleep.

### M3-S3-T07 Find the state from structured events

- Size: medium
- Depends on: M3-S3-T06
- Implements: AST-1, AST-5, AST-8, AST-18, AST-19, AST-22, AST-23
- Read: docs/specs/agents/agent-status.md sections 4.2 and 4.3
- Files: create `src/supervisor/agent-status/signals.ts`; create `src/supervisor/agent-status/machine.ts`; create `src/supervisor/agent-status/machine.test.ts`; create `src/supervisor/agent-status/generic.ts`; create `src/supervisor/agent-status/generic.test.ts`

**Goal.** One pure function gives the state of an agent from its signals.

**Steps**
1. In `signals.ts`, export `type StatusSignal = { source: "event" | "record"; at: number } & ({ type: "ready" } | { type: "turn-start" } | { type: "turn-end"; background: number } | { type: "prompt-open"; prompt: string; text?: string } | { type: "prompt-answer"; prompt: string } | { type: "helper-start" | "helper-end" } | { type: "turn-error"; reason: "limited" | "signed-out" | "failed"; text?: string } | { type: "not-readable"; cause: string })`.
2. In `generic.ts`, export `readGenericEvent(body: string, at: number): StatusSignal` for the status interface `generic`: one JSON object with `event` and the fields of the signal with the same name. An unknown name and a text that is not JSON give `not-readable` with the cause. `at` is the receive time of the supervisor. The time in the event is ignored.
3. In `machine.ts`, export `type MachineState = { state; source; since: number; prompts: string[]; background: number; message?: string; cause?: string }`, `initialState(now: number)` and `step(state: MachineState, signal: StatusSignal): MachineState`. The functions are pure.
4. `ready` and `turn-end` give `idle`, `turn-end` with the number of commands in the background. `turn-start` gives `working`. `turn-error` gives the state of its reason. `not-readable` gives `unknown` with the cause.
5. `prompt-open` adds the identifier and gives `waiting`. `prompt-answer` removes only its identifier. The state stays `waiting` while one is left, then becomes `working`. `turn-start` and `turn-end` of the harness delete all identifiers.
6. `helper-start` and `helper-end` change nothing but `since`. After `not-readable`, the next known signal sets the state as usual.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-1: each sequence of signals gives one state of table 1` | `src/supervisor/agent-status/machine.test.ts` | 1000 random sequences from a fixed seed give a word of `AGENT_STATES` after each signal. |
| `AST-5: only a ready or turn-end signal gives idle` | same | No other type of signal, from each state, gives `idle`. |
| `AST-8: idle has the number of commands in the background` | same | `turn-end` with `background: 2` gives `idle` and 2. |
| `AST-18 AST-19: an unknown event gives unknown until the next known one` | same | An event with a new name and one with incomplete JSON each give `unknown` with a cause. `turn-start` then gives `working`. |
| `AST-22: the end of a helper does not end the turn` | same | `turn-start`, `helper-start`, `helper-end` stays `working`. |
| `AST-23: waiting stays until each prompt has an answer` | same | Two `prompt-open` and one `prompt-answer` stay `waiting`. The second answer gives `working`. |
| `AST-18: the generic adapter reads each event name` | `src/supervisor/agent-status/generic.test.ts` | Each name of the list gives its signal. A number as `event` gives `not-readable`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts src/supervisor/agent-status/generic.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 7 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `machine.ts` reads no clock, no file and no terminal.
- [ ] Only `step` sets `idle`.

**Out of scope.** The record as a second source, the weak sources and the time limits (M3-S4).

### M3-S3-T08 Show the state of the agent to the person

- Size: medium
- Depends on: M3-S3-T07
- Implements: AST-3, AST-4
- Read: docs/specs/agents/agent-status.md sections 4.3 and 4.10; docs/specs/interfaces/link-messages.md table "Status"
- Files: change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/agent-status/agent-run.test.ts`; change `src/controller/server-interface/state.ts`; change `src/cli/commands/workspaces.ts`; change `tests/e2e/agent.test.ts`

**Goal.** An event of the harness changes the state that `mindhead ls` shows.

**Steps**
1. In `agent-run.ts`, keep the `MachineState` of `src/supervisor/agent-status/machine.ts`. For each accepted hook, call `readGenericEvent` and `step`. The start request has the new field `statusInterface`; only `generic` is known. If a status changes, send the state event `agent` over the link with the instance and revision of M2-S6 (to find it, `bun run trace LNK-23` prints the test file adjacent to it).
2. If the definition has no status interface, set `unknown` with the source `none` and the cause `The harness has no structured status source.`
3. Silence of the terminal changes nothing: there is no timer that sets a state in this task.
4. In `src/controller/server-interface/state.ts`, fill the field `agent` of a workspace with the type `AgentStatus` of table 16, from the last checked status of the link. Add to `ageMs` the time after its receipt.
5. In `ls` and `status`, add the column `agent` with the state, the source and the age, for example `idle (event, 12 s)`. For `exited`, add the exit code or the signal. A workspace without an agent shows `no agent`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-3: a harness without a structured source is unknown with the cause` | `src/supervisor/agent-status/agent-run.test.ts` | A run without `statusInterface` gives `unknown` and a cause. |
| `AST-4: silence does not change the state` | same | With the test clock 10 minutes later and no output, `working` stays `working` and `waiting` stays `waiting`. The age grows. |
| `AST-1: the state follows the turns of the harness` | `tests/e2e/agent.test.ts` | The prompt `$ !ask go` gives `waiting` in the method `state`. After the key `y`, it becomes `idle` with the source `event`. |
| `AST-22: a helper event from the workspace keeps the state` | same | During a turn, a command line sends `helper-end` with `mindhead hook`. The state stays `working` until the end of the turn. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `mindhead ls` never shows `idle` without a structured signal.
- [ ] The controller keeps the status in memory and not in the store (table 7 of Data model).

**Out of scope.** The checks of types and ranges, the 400 characters and the time limit for the transfer (M3-S4).

### M3-S3-T09 Start the harness again after its end

- Size: medium
- Depends on: M3-S3-T08
- Implements: none
- Read: docs/specs/workspaces/lifecycle.md section 4.6; docs/specs/interfaces/server-interface.md table 21 row `agent.launch`
- Files: change `src/shared/api/terminals.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/lifecycle/calls.ts`; change `src/cli/commands/workspaces.ts`; change `tests/e2e/agent.test.ts`

**Goal.** The agent continues its conversation after a restart of the workspace, and a person can start a harness that ended.

**Steps**
1. Define `agent.launch` (class `host`) with `{ id: string; prompt?: string; resume?: boolean }`, `resume` with the default `true`, and the result `TerminalInfo`.
2. The handler calls `startAgent` with `resume`. If the present agent run has not ended, it gives `state-not-permitted`. If the workspace does not run, it gives `state-not-permitted` with the next step `mindhead start <name>`.
3. `examine` of `agent.launch` compares the run identifier of the supervisor with the last stored one. A new one shows that the start occurred.
4. A definition without `resume` starts a new conversation. The answer of the command then says so.
5. Add `launch <workspace> ["<text>"] [--new]` to `WORKSPACE_COMMANDS`. `--new` sends `resume: false`.
6. If the harness gets the option to continue and ends in the first 10 seconds with an exit code that is not 0, the rules of M2-S7 for the mark `asked` apply (to find it, `bun run trace LFC-16` prints the test file adjacent to it). With the mark `started`, show `exited` with the code. Do not send the task prompt again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-16: the harness continues the conversation after a restart` | `tests/e2e/agent.test.ts` | After `workspace.stop` and `workspace.start`, the record of the harness has the task prompt one time. The next prompt gives the marker number 2. |
| `LFC-16: launch starts a harness that ended` | same | `$ !exit 0`, then `launch`: the state is `idle`, the run identifier is new, and the conversation has the first prompt. |
| `LFC-15: launch refuses a second agent` | same | With an agent that runs, `launch` exits with 1, and one harness process is in the container. |

**Acceptance**

```sh
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No path of the code sends the task prompt two times for one workspace.
- [ ] `startAgent` is the only function that starts a harness.

### M3-S3-T10 Refuse and explain harnesses at the selection

- Size: medium
- Depends on: M3-S3-T08
- Implements: HRN-4, HRN-7, HRN-64, HRN-65, HRN-66
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2
- Files: create `src/controller/harnesses/selection.ts`; create `src/controller/harnesses/selection.test.ts`; change `src/controller/projects/calls.ts`; change `src/controller/lifecycle/calls.ts`; create `src/cli/harness-notice.ts`; create `src/cli/harness-notice.test.ts`

**Goal.** A person learns what a harness lacks before they use it, and an orchestrator can use only a harness with a trusted status.

**Steps**
1. In `selection.ts`, export `checkForPerson(harness: KnownHarness): { notices: ("no-structured-source" | "terms")[] }` and `checkForOrchestrator(harness: KnownHarness): Outcome<true, "no-structured-source" | "no-status-fixtures" | "not-built-in">`.
2. `checkForOrchestrator` refuses in this sequence: a definition without `status`, a custom definition, a built-in one whose `fixtures` is `incomplete`. The message has the name of the harness and the cause.
3. In the handler of `project.update`, use `checkForOrchestrator` for `orchestrator.harness` and for each item of `orchestrator.harnesses`. A refusal gives `harness-not-available` and stores nothing. M5-S2 calls the same function for `spawn`.
4. In the handlers of `project.add`, `project.update` and `workspace.create`, refuse a harness that the call names and that `HarnessSet` does not have or that is not complete, with `harness-not-available` and the element. A project without a named harness keeps the default of table 1 of Projects, also before its definition exists (M3-S6).
5. Add the row `harness` to the result of `state`: `{ id, name?, structuredSource: boolean, terms: true, refused?: { element, cause } }[]`. In `src/cli/harness-notice.ts`, export `printHarnessNotice(harness, context: CliContext): void`. It writes to standard error: that the maker of the harness has terms and that the person accepts them with the selection (HRN-66), and, without a structured source, that the person sends each message (HRN-7).
6. Call it in `project add`, `project set --harness` and `new --harness` before the change is sent. `shell` has no maker and gives no line about terms.
7. The link refuses each request of an agent for a harness definition: only `device.open` and `agent.*` names of the catalog are known (to find it, `bun run trace TRN-36` prints the test file adjacent to it). Add no such method.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-64: an orchestrator cannot use a harness without a structured source` | `src/controller/harnesses/selection.test.ts` | `project.update` with such a harness gives `harness-not-available` with the cause. The settings stay the same. A workspace of a person with the harness starts. |
| `HRN-65: an orchestrator needs complete status fixtures` | same | A built-in harness with `fixtures: "incomplete"` gives `no-status-fixtures`. The same with `complete` gives `success`. |
| `HRN-4: an agent cannot change a harness definition` | same | The link requests `harness.put` and `agent.harness` from a workspace each give an error, and `HarnessSet` is the same. |
| `HRN-7: the CLI tells before the call that there is no structured source` | `src/cli/harness-notice.test.ts` | `new "x" --harness shell` prints the fact before the call arrives at the `RecordingTarget`. |
| `HRN-66: the CLI tells that the person accepts the terms` | same | `project add . --harness scripted` prints the notice with the name of the harness on standard error. |

**Acceptance**

```sh
bun test src/controller/harnesses/selection.test.ts src/cli/harness-notice.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The notice is on standard error, so that `--json` stays one JSON value.
- [ ] The two checks are in `selection.ts` only.

### M3-S3-T11 Add the demonstration of the agent

- Size: small
- Depends on: M3-S3-T09, M3-S3-T10
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8
- Files: create `scripts/dev/demo-m3-s3.ts`

**Goal.** One script shows an agent from its task prompt to its end.

**Steps**
1. Use `dist/mindhead` with a temporary `MINDHEAD_HOME`. Call `writeScriptedDefinition` of `src/testing/scripted-harness/definition.ts` for its config directory before the start of the server.
2. Step 1 adds a project with `--harness scripted` and prints the notice about the terms. Step 2 runs `new` with the prompt `$ echo hi > hi.txt` and the name `demo`, and polls `ls --json` until the agent is `idle`.
3. Step 3 shows `hi.txt` through `attach demo --shell`. Step 4 stops and starts the workspace and prints that the conversation record has one task prompt.
4. Step 5 starts a second workspace with the prompt `$ !ask go` and prints `waiting`. Step 6 starts a third one with `$ !exit 3` and prints `exited` with the code 3.
5. Remove the containers, volumes and networks of the three workspaces, stop the server and print `M3-S3 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s3.ts
bun run check
```

Expected: the script prints six lines `STEP <n> OK` and `M3-S3 DEMO PASSED`; `bun run check` exits with 0.

**Done when**
- [ ] The script waits for a state with a limit of 120 seconds and does not use a fixed delay in place of a condition.
- [ ] `podman ps -a --filter label=mindhead.managed=1` is empty after the script.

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
