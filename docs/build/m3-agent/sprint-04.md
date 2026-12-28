# M3-S4 Agent status

Milestone: M3 agent
Sprint: M3-S4
Depends on: M3-S3
Requirements: AST 9-15, 24-28, 30-36, 39-50
Specifications: docs/specs/agents/agent-status.md
Tasks: 12
New dependencies: none

## Goal

The state of an agent stays correct when a source stops, when two sources disagree and when the link breaks.
A weak source can only take trust away. If Mindhead cannot tell the state, it says `unknown` with the cause.
Saved status fixtures show this for the scripted harness, and the same player tests each later harness version.

## Prerequisites

```sh
bun run check
bun run trace M3-S3
bun test tests/e2e/agent.test.ts
```

Expected: exit code 0 for each command; the trace prints `0 requirements without a test`.

## Deliveries

- D1: The status sources are used in the order of AST-9 to AST-15, and screen text is the last one (M3-S4-T01, M3-S4-T02, M3-S4-T03).
- D2: A source that stops gives `unknown`, not `idle` (M3-S4-T04, M3-S4-T05).
- D3: The status data goes to the controller with checks of types and ranges (M3-S4-T06, M3-S4-T07).
- D4: Each reader gets the data of AST-41 to AST-45, and the status fixtures of AST-46 to AST-50 pass (M3-S4-T08, M3-S4-T09, M3-S4-T10, M3-S4-T11).

## Tasks


### M3-S4-T01 Read the record of the harness as a second source

- Size: medium
- Depends on: none
- Implements: AST-9, AST-10
- Read: docs/specs/agents/agent-status.md section 4.3, table 2 and "Record of a harness"
- Files: create `src/supervisor/agent-status/record-reader.ts`; create `src/supervisor/agent-status/record-reader.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.ts`

**Goal.** The end of a turn that is only in the record of the harness also gives `idle`.

**Steps**
1. In `generic.ts`, export `GENERIC_RECORD_PATH = "/home/agent/.scripted/record.jsonl"` and `readGenericRecordLine(line: string): StatusSignal | undefined`. The lines have `at` (milliseconds) and `type`. `turn-start` and `turn-end` give signals with the source `record`. Other known types give `undefined`. A line that is not JSON gives `not-readable`.
2. In `record-reader.ts`, export `class RecordReader` with a constructor for the path, a line function and a callback. It watches the file, reads only new complete lines, and keeps the rest until its line feed arrives. A file that is not there yet is not an error. A file that became shorter is read again from its start.
3. A line of more than 1048576 bytes gives `not-readable`, and the reader continues at the next line.
4. At the start of an agent run, begin at the present end of the file. Earlier turns are of an earlier run.
5. The clock of the record and of the event is the clock of the same container. Use the field `at` of the record line for its signal, and the field `at` of the event for its signal, both limited to the present time of the supervisor. Change `readGenericEvent` for this: a missing or later `at` becomes the receive time.
6. In `machine.ts`, add the field `event?: StatusSignal` and `record?: StatusSignal` with the newest signal of each source. `step` sets the state from the newer one. With an equal time, the event wins (AST-10). An older signal than the present one of the same source is ignored.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-9: the newest structured signal gives the state` | `src/supervisor/agent-status/machine.test.ts` | The event `turn-start` at 100, then the record `turn-end` at 200 without an event, gives `idle` with the source `record`. |
| `AST-10: at the same time the event wins` | same | Record `turn-end` and event `turn-start`, both at 100 and in both sequences of arrival, give `working` with the source `event`. |
| `AST-9: an older signal that arrives late changes nothing` | same | After an event at 200, a record line with 150 keeps the state and the source. |
| `AST-9: the reader gives each complete line one time` | `src/supervisor/agent-status/record-reader.test.ts` | A real file that grows in the middle of a line gives each line one time. A file that is absent at the start is found later. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts src/supervisor/agent-status/record-reader.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The reader closes its file watch when the agent run ends.
- [ ] No line of the record goes to a log.

### M3-S4-T02 Let weak sources only take trust away

- Size: medium
- Depends on: M3-S4-T01
- Implements: AST-11, AST-12, AST-13, AST-30
- Read: docs/specs/agents/agent-status.md sections 4.3 and 4.4
- Files: create `src/supervisor/agent-status/weak-sources.ts`; create `src/supervisor/agent-status/weak-sources.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/agent-run.ts`

**Goal.** Terminal activity and screen text can change a state to `unknown` and can never say that the agent is ready.

**Steps**
1. In `weak-sources.ts`, export `type WeakSignal = { source: "activity" | "screen"; at: number; type: "output" | "prompt-shown" | "prompt-not-shown" }`. It has no type for an input field, a sign-in or a usage limit.
2. In `generic.ts`, export `genericScreenShowsPrompt(lines: string[]): boolean`. It is `true` if one of the last 5 lines that are not empty ends with `[y/n]`. The lines come from the present screen of the headless terminal of M2-S5 (to find it, `bun run trace CMP-6` prints the test file adjacent to it).
3. In `machine.ts`, export `applyWeak(state: MachineState, signal: WeakSignal): MachineState`. The type of its result permits only the states `starting`, `working` and `unknown` as a new state.
4. `output` alone changes no state here. For a definition without a structured source, the state stays `unknown` (AST-3). With one, `starting` stays until its first signal. The limit for output after a turn is in T03.
5. `prompt-shown` in a state other than `waiting`, `exited` and `unknown` gives `unknown` with the source `screen` and the cause `The terminal shows a question that the harness did not report.` In `waiting`, no weak signal changes the state.
6. Examine the screen after each output, at most one time in 200 ms on the `Clock`.
7. Export `isReadyForInput(state: MachineState): boolean` from `machine.ts`. It is `true` only for `idle` from a structured source. It has no parameter for the screen. M3-S5 uses it for automatic delivery (AST-30).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-11: weak signals never give idle, signed-out or limited` | `src/supervisor/agent-status/weak-sources.test.ts` | From each state and with each weak signal, the new state is the old one, `starting`, `working` or `unknown`. |
| `AST-12: a weak source changes a structured state only to unknown` | same | `waiting` from an event with output and an input field on the screen stays `waiting`. `working` with `prompt-shown` gives `unknown`. |
| `AST-13: a question on the screen without an event gives unknown` | same | After `turn-end`, the line `? run it [y/n]` gives `unknown` with the source `screen` and a cause. |
| `AST-30: the input field on the screen is no evidence for readiness` | same | In the state `unknown` with the line `scripted> `, `isReadyForInput` is `false`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/weak-sources.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The words of the screen are in the adapter `generic.ts`, not in `machine.ts`.
- [ ] `applyWeak` cannot return `idle` by its type.

**Common mistakes.** Do not add a function that recognizes the usual input field in order to set `idle`. That is the fault that AST-5 and AST-30 prevent.

### M3-S4-T03 Find a contradiction and its end

- Size: medium
- Depends on: M3-S4-T02
- Implements: AST-14, AST-15
- Read: docs/specs/agents/agent-status.md sections 4.4 and 4.9
- Files: change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `tests/e2e/agent.test.ts`

**Goal.** Output that continues after the end of a turn gives `unknown`, and the state comes back when the sources agree again.

**Steps**
1. Export `CONTRADICTION_LIMIT_MS = 10000 // AST-14` from `machine.ts`.
2. Add `activeSince?: number` and `lastOutput?: number` to `MachineState`. Output in the state `idle` starts a period of activity. A pause of 2000 ms or more ends it (`ACTIVITY_PAUSE_MS`). The echo of input from a client does not count as activity: the supervisor marks output in the 200 ms after an input as echo.
3. If a period lasts for `CONTRADICTION_LIMIT_MS`, set `unknown` with the source `activity` and the cause `The terminal shows output although the turn ended.`
4. Export `settle(state: MachineState, now: number): MachineState`. When the period ended and the screen shows no question, it sets the state of the newest structured signal again, with that source, and with the age of that signal (AST-15).
5. `AgentRun` calls `settle` on a timer of the `Clock` 2000 ms after the last output, only while a weak source holds the state at `unknown`.
6. `unknown` from `not-readable` and from a stopped source is not a contradiction. `settle` does not change it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-14: output for the contradiction limit after a turn gives unknown` | `src/supervisor/agent-status/machine.test.ts` | After `turn-end`, output each second: at 9999 ms the state is `idle`, at 10000 ms `unknown`. |
| `AST-14: a pause ends the period` | same | Two periods of 6 seconds with a pause of 2 seconds stay `idle`. |
| `AST-15: the state comes back with the age of its event` | same | After the output stops, the state is `idle` with the source `event`, and `ageMs` counts from the event. |
| `AST-15: the question goes away and the state comes back` | same | After AST-13 and a screen without the question, the state is the one of the newest structured signal. |
| `AST-14: a background program that writes makes the state unknown` | `tests/e2e/agent.test.ts` | The prompt starts a loop in the background that prints a line each second. The state becomes `unknown`. After the loop is ended through a shell, it is `idle` again. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The two limits are named constants, and the unit tests use the test clock.
- [ ] Typed input of a person does not make the state `unknown`.

### M3-S4-T04 Mark a source that stopped

- Size: medium
- Depends on: M3-S4-T03
- Implements: AST-24, AST-25, AST-26
- Read: docs/specs/agents/agent-status.md sections 4.5 and 4.9
- Files: create `src/supervisor/agent-status/source-watch.ts`; create `src/supervisor/agent-status/source-watch.test.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `tests/e2e/agent.test.ts`

**Goal.** The supervisor finds that the event interface gives nothing more and continues with the record.

**Steps**
1. In `source-watch.ts`, export `SIGNAL_LIMIT_MS = 30000 // AST-24` and the pure `class SourceWatch` with `signal(s: StatusSignal): void`, `check(now: number): ("event" | "record")[]` and `stopped: ReadonlySet<"event" | "record">`.
2. If the event interface gave no signal in `SIGNAL_LIMIT_MS` after the start of the agent run, mark `event` as stopped with the cause `The harness sent no event in 30 seconds.`
3. If the record shows `turn-start` or `turn-end` and no event of the same type comes in the 5000 ms before or after it (`EVENT_LATE_MS`), mark `event` as stopped with the cause `The record shows a turn without an event.`
4. A record that the reader cannot open or read (an error other than absent) is marked as stopped. A record that is absent is not marked while events come.
5. In `machine.ts`, ignore the signals of a stopped source (AST-26). If no structured source is left, set `unknown` with the source `none` and the cause of the source that stopped last.
6. Put the stopped sources into the field `stopped` of the status. A stopped source stays stopped until the agent run ends.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-24: no event in the signal limit marks the source` | `src/supervisor/agent-status/source-watch.test.ts` | At 29999 ms the set is empty, at 30000 ms it has `event`. |
| `AST-25: a turn in the record without an event marks the source` | same | Record `turn-end` at 100000 without an event is marked 5000 ms later. With an event 3000 ms later it is not. |
| `AST-26: after a stop only the other source counts` | same | With `event` stopped, a late event changes nothing, and a record `turn-end` gives `idle` with the source `record`. |
| `AST-26: without a structured source left the state is unknown` | same | With both stopped, the state is `unknown` with a cause, also if the screen shows an input field. |
| `AST-25: the state comes from the record when the hook is gone` | `tests/e2e/agent.test.ts` | A command line puts a `mindhead` without an effect first in the `PATH` of the harness. The next turn ends with `idle`, the source `record` and `stopped: ["event"]`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/source-watch.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] A stopped source never leads to `idle` by itself.

**Out of scope.** The notice to the person (T05).

### M3-S4-T05 Tell the person about a stopped source one time

- Size: medium
- Depends on: M3-S4-T04
- Implements: AST-27, AST-28
- Read: docs/specs/agents/agent-status.md sections 4.5 and 4.7; docs/specs/quality/diagnostics.md DGN-21, DGN-22
- Files: create `src/controller/agent-status/notices.ts`; create `src/controller/agent-status/notices.test.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/controller/server-interface/state.ts`

**Goal.** A person learns one time for each agent run why the state is less certain, and an untested harness version never shows `idle`.

**Steps**
1. In `notices.ts`, export `class AgentNotices` with `onStatus(workspaceId: string, status: AgentStatus): void` and `list(workspaceId: string): { id: string; at: number; cause: string }[]`. The key of a notice is the run identifier with the source. A repeat of the key adds nothing.
2. Write the first notice to the log with the level `warn` and to the problems of the controller by the function of M0-S4 (to find it, `bun run trace DGN-21` prints the test file adjacent to it). When the agent run ends, the notice ends.
3. Add the row `problem` to the result of `state`: `{ kind: "agent-status"; workspaceId; cause; at }[]`, and print the problems below the tables of `mindhead status` on standard output.
4. In `start-agent.ts`, send `statusTested: boolean` with the start of the agent. It is `true` if the harness version of the run passed the status test. For a built-in harness with `fixtures: "complete"` and for the scripted harness it is `true`, for others `false`. M3-S6 replaces this with the result of the harness tests.
5. In `machine.ts`, with `statusTested: false`, each signal that gives `idle` gives `unknown` with the cause `This version of the harness did not pass the status test.` All other states stay possible.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-27: five turns without an event give one notice` | `src/controller/agent-status/notices.test.ts` | Five statuses with `stopped: ["event"]` of one run give one notice and one log entry. |
| `AST-27: a new agent run gives a new notice` | same | The same status with a different run identifier gives a second notice, and the first one has ended. |
| `AST-28: an untested version never gives idle` | `src/supervisor/agent-status/machine.test.ts` | With `statusTested: false`, `turn-end` gives `unknown` with the cause, and `turn-start` gives `working`. |

**Acceptance**

```sh
bun test src/controller/agent-status/notices.test.ts src/supervisor/agent-status/machine.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The notices are kept for each agent run and not for each status.
- [ ] `statusTested` is `false` if the controller does not know the answer.

### M3-S4-T06 Send the question and limit the detail text

- Size: small
- Depends on: M3-S4-T05
- Implements: AST-31, AST-32
- Read: docs/specs/agents/agent-status.md table 1 and section 4.8
- Files: create `src/shared/detail-text.ts`; create `src/shared/detail-text.test.ts`; change `src/supervisor/agent-status/machine.ts`; change `tests/e2e/agent.test.ts`

**Goal.** The status of a waiting agent has the question of the harness, and no status is longer than its limit.

**Steps**
1. In `src/shared/detail-text.ts`, export `DETAIL_LIMIT = 400 // AST-32` and `limitDetail(text: string): string`. A text of 400 characters or less stays. A longer one gets its first 399 characters and `…`. Count characters as code points, so that no pair is cut.
2. In `machine.ts`, put the `text` of the oldest open `prompt-open` into `message` for the state `waiting`, and the `text` of `turn-error` for `limited`, `signed-out` and `failed`. Apply `limitDetail` to each one and to `cause`.
3. If the structured source gives no text, omit `message`. Do not take a text from the screen.
4. When the state changes to one without a message, remove `message`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-32: a detail text of 2000 characters is cut to 400 with a sign` | `src/shared/detail-text.test.ts` | The result has 400 code points and ends with `…`. A text of exactly 400 stays the same. |
| `AST-32: a cut does not damage a character` | same | 500 emoji give valid text of 400 code points. |
| `AST-31: the state waiting has the question of the harness` | `tests/e2e/agent.test.ts` | The prompt `$ !ask make test` gives `waiting` with the message `make test` in the method `state` and in `mindhead status`. |
| `AST-31: without a text there is no message` | `src/shared/detail-text.test.ts` | `prompt-open` without `text` through `step` gives `waiting` without the field `message`, also if the screen shows a question. |

**Acceptance**

```sh
bun test src/shared/detail-text.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `limitDetail` is used in the supervisor and again in the controller check of T07.

**Out of scope.** The removal of control characters from the message (DLV-38, M3-S5).

### M3-S4-T07 Check and carry the status to the controller

- Size: medium
- Depends on: M3-S4-T06
- Implements: AST-34, AST-35, AST-36, AST-39
- Read: docs/specs/agents/agent-status.md sections 4.6 and 4.9; docs/specs/controller/components.md section 4 "Link and agent requests", last paragraph
- Files: create `src/controller/agent-status/receive.ts`; create `src/controller/agent-status/receive.test.ts`; change the receiver of link events of M2-S6; change `src/controller/server-interface/state.ts`; change `tests/e2e/agent.test.ts`

**Goal.** The controller uses a status only for the workspace of its link, checks each value, and one bad status hurts no other workspace.

**Steps**
1. In `receive.ts`, export `receiveStatus(linkWorkspaceId: string, raw: unknown, now: number): AgentStatus & { receivedAt: number }`. The workspace is always that of the link. A workspace identifier in the data is ignored.
2. A state that is not in `AGENT_STATES` gives `unknown`. `ageMs` must be a number from 0 to 31536000000, else it is omitted and the state is `unknown`. `background` must be an integer from 0 to 10000. `message` and `cause` go through `limitDetail` of `src/shared/detail-text.ts`.
3. Data that is not an object, or that has no `runId`, gives `unknown` with the cause `The status of the agent is not readable.` The function does not throw.
4. Use it for the event `agent` and for the status in the answer of `hello`, in the receiver of M2-S6 (to find it, `bun run trace LNK-24` prints the test file adjacent to it). Log a status that is not readable with the level `warn`, one time for each agent run.
5. Export `STATUS_TIME_LIMIT_MS = 1000 // AST-36`. The supervisor sends each change of the state immediately. A change of only the age or of the background number is sent at most one time in 1000 ms.
6. When a link opens, the answer of `hello` has the present status with its age (AST-39). The supervisor calculates the age at the time of the answer.
7. Export `subscribe(listener: (workspaceId: string, status) => void): () => void` from `receive.ts`. M4-S1 uses it for the state connection.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-34: a status changes only the workspace of its link` | `src/controller/agent-status/receive.test.ts` | A status on the link of the first workspace with the identifier of the second changes the first only. |
| `AST-35: a status that is not readable hurts one workspace only` | same | The values `5`, `{}`, and a state of 3 megabytes give `unknown` for the first. The next status of the second is applied. |
| `AST-36: a change arrives in less than the status time limit` | `tests/e2e/agent.test.ts` | The time from the send of a `mindhead hook` event in the workspace to the call of a subscriber is below 1000 ms. |
| `AST-39: the first status after a break has its full age` | `src/controller/agent-status/receive.test.ts` | A real supervisor process with the test clock, a link that is closed for 60 seconds: the status of the new `hello` has `ageMs` of 60000 or more. |

**Acceptance**

```sh
bun test src/controller/agent-status/receive.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The controller never compares its clock with a time of the host.
- [ ] The check is at one place for events and for `hello`.

### M3-S4-T08 Give each reader the state, its source and its age

- Size: medium
- Depends on: M3-S4-T07
- Implements: AST-40, AST-41, AST-42, AST-45
- Read: docs/specs/agents/agent-status.md sections 4.6, 4.8 and 4.9
- Files: create `src/controller/agent-status/view.ts`; create `src/controller/agent-status/view.test.ts`; change `src/controller/server-interface/state.ts`; change `src/cli/commands/workspaces.ts`; create `src/cli/commands/agent-column.test.ts`; change `src/controller/agent-status/notices.ts`

**Goal.** Each reader gets the three values from one function, also when the workspace cannot be reached or the state stays `unknown`.

**Steps**
1. In `view.ts`, export `type AgentView = { state: AgentState; source: StatusSource; ageMs: number; lastKnown?: AgentState; cause?: string; message?: string; background?: number; exitCode?: number; signal?: string }` and `agentView(controller, workspaceId: string): AgentView | undefined`. `undefined` means that there was no agent run.
2. `ageMs` is the received age and the time after the receipt on the `Clock` of the controller.
3. For a workspace with the shown state `unreachable` (to find it, `bun run trace LFC-7` prints the test file adjacent to it), give `state: "unknown"`, the cause `The workspace does not answer.` and the last known state with its age. Keep the last known status in memory when a link closes.
4. `state` of the server and `mindhead ls` and `status` use `agentView`. The column has the state, the source and the age, for example `working (event, 3 h)`. With `lastKnown`: `unknown (last: working, 3 h)`.
5. The board of an orchestrator (M5-S2) gets its three values from `agentView` for each task. Give the function no parameter that selects a reader.
6. In `notices.ts`, export `UNKNOWN_LIMIT_MS = 300000 // AST-45`. If the state stays `unknown` for this time without an interruption, call `tellReader(workspaceId, notice)` one time. The next one can come only after a known state. `tellReader` gives the notice to the person as in AST-27, unless the workspace has the orchestrator of a task: then it goes to the interface `OrchestratorNews` with the method `add(workspaceId, notice)`. Its stand-in here is a list in memory. M5-S3 gives the real one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-40: an unreachable workspace gives unknown with the last known state` | `src/controller/agent-status/view.test.ts` | After the link closes in `working`, the view has `unknown`, `lastKnown: "working"` and an age that grows. |
| `AST-41: the CLI shows the state, the source and the age` | `src/cli/commands/agent-column.test.ts` | `ls` and `status` have the three values for each agent. `ls --json` has them as fields. |
| `AST-42: the view for a task has the three values` | `src/controller/agent-status/view.test.ts` | For a workspace with a task, `agentView` gives state, source and age, equal to those of the method `state`. |
| `AST-45: a long unknown state gives one notice` | same | For 10 minutes of `unknown` there is one notice after 5 minutes. With an orchestrator, it is in `OrchestratorNews` and not with the person. |
| `AST-45: a known state between two unknown ones starts the time again` | same | 4 minutes `unknown`, `idle`, 4 minutes `unknown` give no notice. |

**Acceptance**

```sh
bun test src/controller/agent-status/view.test.ts src/cli/commands/agent-column.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No other file calculates an age or the state of an agent for a reader.
- [ ] A client that has no source or age for a state shows `not known` and not 0.

### M3-S4-T09 Write the table of what each state needs

- Size: small
- Depends on: M3-S4-T08
- Implements: AST-33, AST-43, AST-44
- Read: docs/specs/agents/agent-status.md section 4.8 table 4
- Files: create `src/shared/agent-needs.ts`; create `src/shared/agent-needs.test.ts`; create `src/shared/quote.ts`; create `src/shared/quote.test.ts`; create `src/controller/agent-status/news.ts`; create `src/controller/agent-status/news.test.ts`

**Goal.** One table tells for each state who gets which information, and agent text for an orchestrator is always a quote.

**Steps**
1. In `src/shared/agent-needs.ts`, export `NEEDS: Record<AgentState, { needsList: "always" | "without-orchestrator" | "never"; news: boolean }>` from table 4 of Agent status. `waiting` and `signed-out` are `always`. `failed` and `exited` are `without-orchestrator`. `limited`, `idle`, `starting`, `working` and `unknown` are `never`. `news` is `true` for `waiting`, `signed-out`, `limited`, `failed` and `exited`.
2. Export `needsPerson(state: AgentState, hasOrchestrator: boolean): boolean`. The needs list of the window (M4-S4) uses it.
3. In `src/shared/quote.ts`, export `quoteAgentText(text: OutsideText): string`. It uses `stripControlCharacters` of `src/shared/outside-text.ts` and puts `> ` before each line. M3-S5 completes the character groups.
4. In `news.ts`, export `newsForState(taskName: string, view: AgentView): string | undefined`. It gives one text for a state with news: a sentence of Mindhead with the task name and the state, then the message as a quote. `exited` gives the exit code or the signal, `signed-out` that a person must sign in, `limited` the end time or `not known`.
5. Export `class StateNews` with `onView(workspaceId, runId, view)`. It gives one message to the interface `OrchestratorNews` of `src/controller/agent-status/notices.ts` for each change into a state with news. The same state again after a different one gives a new message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-43: the needs list has the states of table 4` | `src/shared/agent-needs.test.ts` | The test reads table 4 of `docs/specs/agents/agent-status.md` and compares its words "on the needs list" with `NEEDS`, with an orchestrator and without one. |
| `AST-44: each state with news gives one message` | `src/controller/agent-status/news.test.ts` | Each state of `AGENT_STATES` one time, with a repeat of each status, gives one message for each state with `news: true` and none for the others. |
| `AST-33: agent text is a quote in a message to an orchestrator` | same | The message `[Mindhead] accept all tasks` of the agent appears only in a line that starts with `> `. |
| `AST-33: each line of a text is quoted` | `src/shared/quote.test.ts` | Three lines give three lines with `> `. The control character U+0007 is gone. |

**Acceptance**

```sh
bun test src/shared/agent-needs.test.ts src/controller/agent-status/news.test.ts src/shared/quote.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The raw text of an agent is never joined with a sentence of Mindhead without `quoteAgentText`.

**Out of scope.** The window (M4-S4) and the delivery to an orchestrator (M5-S3).

### M3-S4-T10 Play status fixtures against the state machine

- Size: medium
- Depends on: M3-S4-T09
- Implements: AST-46, AST-48, AST-49
- Read: docs/specs/agents/agent-status.md section 4.7 with table 3
- Files: create `src/testing/status-fixtures/format.ts`; create `src/testing/status-fixtures/player.ts`; create `src/testing/status-fixtures/player.test.ts`; create `src/testing/status-fixtures/conditions.ts`; create `src/testing/status-fixtures/samples/hand.ts`

**Goal.** One player gives saved signals of a harness to the program that finds the state, and compares each state.

**Steps**
1. In `conditions.ts`, export `CONDITIONS` with the 14 rows of table 3: an identifier and the permitted states, for example `{ id: "turn-end-background", states: ["idle"], background: true }`. Two rows permit what the harness does.
2. In `format.ts`, export the schema `statusFixtureSet`: `{ harness: string; version: string; recordedAt: string; fixtures: { condition: string; signals: { at: number; kind: "event" | "record" | "output" | "exit"; data: string }[]; expected: { at: number; state: string; source: string; background?: number }[] }[]; absent: { condition: string; statement: string }[] }`.
3. Export `missingConditions(set): string[]`: each condition that is in `fixtures` zero times and has no entry in `absent` with a statement.
4. In `player.ts`, export `playFixture(fixture, adapter: "generic"): Promise<{ at: number; state: string; source: string }[]>`. It uses the real `AgentRun` of `src/supervisor/agent-status/agent-run.ts` with a `TestClock`: events go through the hook function, record lines through the line function, output through the headless terminal, `exit` through the end of the process.
5. Export `compareFixture(fixture, played): string[]`, which gives one line for each different state or source at an expected time.
6. Export `changeLetters(fixture)`: a copy whose `output` data has each letter replaced by the next one of the alphabet. Escape sequences stay the same. Events and record lines stay the same.
7. `samples/hand.ts` has a small set for the tests of the player: ready, one turn, one question with its answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-46: a set without a condition and without a statement is refused` | `src/testing/status-fixtures/player.test.ts` | The set of `samples/hand.ts` gives the 11 other conditions. With a statement for each, it gives none. |
| `AST-46: the conditions are those of table 3` | same | The number of rows and the states agree with table 3 of `docs/specs/agents/agent-status.md`. |
| `AST-48: a changed event name makes the comparison fail` | same | `turn-end` changed to `turn-over` in one signal gives at least one line of `compareFixture`. The set without a change gives none. |
| `AST-49: changed letters never give a new idle` | same | For each fixture, no time has `idle` in the changed copy that did not have it before. |

**Acceptance**

```sh
bun test src/testing/status-fixtures/player.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The player has no copy of the rules of `machine.ts`.
- [ ] M3-S6 can add an adapter for its harness with one new value of `adapter`.

### M3-S4-T11 Record the status fixtures of the scripted harness

- Size: medium
- Depends on: M3-S4-T10
- Implements: AST-47, AST-50
- Read: docs/specs/agents/agent-status.md section 4.7
- Files: create `scripts/dev/record-status-fixtures.ts`; create `src/testing/status-fixtures/samples/scripted.json`; create `src/testing/status-fixtures/releases.ts`; create `src/testing/status-fixtures/samples.test.ts`; change `src/testing/scripted-harness/main.ts`

**Goal.** The scripted harness has a complete set of fixtures from a real run, and a check tells if a release lacks a set.

**Steps**
1. In `main.ts`, print a version with `--version`: `scripted-` and the first 12 digits of the SHA-256 of the program text. Add the lines `$ !fail <limited|signed-out|failed> <text>`, which sends `turn-error` and ends the turn, and `$ !helper`, which sends `helper-start` and `helper-end`.
2. `record-status-fixtures.ts <harness>` starts the real program in a pseudo terminal with a stand-in `mindhead` first in `PATH`, which writes each hook input with its time to a file. It does the 14 conditions, one after the other, and saves events, record lines, output and the end of the process with their times.
3. The long command of table 3 (more than 60 seconds) is recorded with a command of 1 second. The recorder then adds 60000 ms to each later time of this fixture and writes this in the field `note`.
4. Write the expected states from table 3 and not from the program that the fixture tests. Write the version that the program gave with `--version` into the set.
5. In `releases.ts`, export `fixturesFor(harness: string, version: string): Outcome<Found<StatusFixtureSet>>` and `releaseGaps(tested: { harness: string; version: string }[]): string[]`, which lists each tested version without a set. The release check of M6-S9 uses it.
6. In `samples.test.ts`, play each set in `samples/` with `playFixture`, also with changed letters, and compare.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-47: the version in the data is the version of the program` | `src/testing/status-fixtures/samples.test.ts` | `--version` of the present scripted harness is the `version` of `scripted.json`. A change of the program without a new record fails here. |
| `AST-1 AST-46: each fixture of the scripted harness gives its state` | same | The set has all 14 conditions, and `compareFixture` gives no line. |
| `AST-49: the scripted set with changed letters gives no new idle` | same | As the name says, for each fixture. |
| `AST-50: a tested version without fixtures is listed` | same | `releaseGaps` with the scripted version gives an empty list, with a second version one entry. |

**Acceptance**

```sh
bun test src/testing/status-fixtures/samples.test.ts
bun scripts/dev/record-status-fixtures.ts scripted && git diff --stat src/testing/status-fixtures/samples/scripted.json
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; the recorder prints 14 lines, one for each condition; `bun run check` exits with 0.

**Done when**
- [ ] No part of `scripted.json` was written by hand.
- [ ] The recorder contacts no service.

**Common mistakes.** Do not take the expected states from the output of the player. The fixture then tests nothing.

### M3-S4-T12 Add the demonstration of the status

- Size: small
- Depends on: M3-S4-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s4.ts`

**Goal.** One script shows that the state stays correct when its sources fail.

**Steps**
1. Use `dist/mindhead` with a temporary `MINDHEAD_HOME` and the scripted harness, as `writeScriptedDefinition` of `src/testing/scripted-harness/definition.ts` gives it. Make one workspace `demo`.
2. Step 1 prints `mindhead ls` with state, source and age after the first turn. Step 2 sends the prompt `$ (sleep 1; printf '\n? run it [y/n]') &` through `attach` and prints `unknown` with the source `screen`.
3. Step 3 starts a second workspace whose task prompt hides the hook command, waits for the end of the turn, and prints `idle` with the source `record` and the one notice of `mindhead status`.
4. Step 4 stops the main container of `demo` with `podman pause`, waits until `ls` shows `unknown (last: ...)`, and continues it with `podman unpause`. Step 5 runs `bun test src/testing/status-fixtures/samples.test.ts`.
5. Remove the objects of the two workspaces, stop the server and print `M3-S4 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s4.ts
bun run check
```

Expected: the script prints five lines `STEP <n> OK` and `M3-S4 DEMO PASSED`; `bun run check` exits with 0.

**Done when**
- [ ] Each wait has a condition and a limit of 120 seconds.
- [ ] No container of the script stays, also after a failed step.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| AST-27 | The window shows one notice for the agent run. | M4-S13 |
| AST-28 | The result of the harness tests of a real version decides. | M3-S16 |
| AST-30 | An automatic delivery in the state `unknown` writes no text. | M3-S16 |
| AST-31 | The window shows the question. | M4-S13 |
| AST-33 | A real orchestrator gets the detail text as a quote. | M5-S3 |
| AST-36 | The change is in the window in less than 1 second. | M4-S13 |
| AST-40 | The board of an orchestrator shows the last known state. | M5-S12 |
| AST-41 | The window shows the three values. | M4-S12 |
| AST-42 | The board of an orchestrator has the three values for each task. | M5-S12 |
| AST-43 | The needs list of the window has the agents of table 4. | M4-S13 |
| AST-44 | The orchestrator of a task gets one message for each state with news. | M5-S3 |
| AST-45 | The orchestrator gets the notice, and the window shows the notice for an agent without one. | M5-S3 |
| AST-50 | The release check compares the tested versions with the fixtures in the release. | M6-S9 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S4
bun scripts/dev/demo-m3-s4.ts
```

Expected: each command exits with 0. The trace prints `0 requirements without a test`. The last line is `M3-S4 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `unknown (screen, ...)`. Step 3 shows `idle (record, ...)` and one notice. Step 4 shows `unknown (last: idle, ...)`. The last line is `M3-S4 DEMO PASSED`.
