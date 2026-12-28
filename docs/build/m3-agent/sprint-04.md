# M3-S4 Agent status

Milestone: M3 agent
Sprint: M3-S4
Depends on: M3-S3
Requirements: AST 9-15, 24-28, 30-36, 39-50
Specifications: docs/specs/agents/agent-status.md
Tasks: 18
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

- D1: The status sources are used in the order of AST-9 to AST-15, and screen text is the last one (M3-S4-T01, M3-S4-T02, M3-S4-T02b, M3-S4-T03).
- D2: A source that stops gives `unknown`, not `idle` (M3-S4-T04, M3-S4-T05, M3-S4-T05b, M3-S4-T05c).
- D3: The status data goes to the controller with checks of types and ranges (M3-S4-T06, M3-S4-T07, M3-S4-T09b).
- D4: Each reader gets the data of AST-41 to AST-45, and the status fixtures of AST-46 to AST-50 pass (M3-S4-T08, M3-S4-T08b, M3-S4-T08c, M3-S4-T09, M3-S4-T10, M3-S4-T11).

## Tasks

### M3-S4-T01 Read the record of the harness as a second source

- Size: medium
- Depends on: none
- Implements: AST-9, AST-10
- Read: docs/specs/agents/agent-status.md section 4.3, table 2 and "Record of a harness"
- Files: create `src/supervisor/agent-status/record-reader.ts`; create `src/supervisor/agent-status/record-reader.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.ts`
- Gives:
  - `RecordReader` in `src/supervisor/agent-status/record-reader.ts`: `class RecordReader { constructor(options: { path: string; clock: Clock; readLine(line: string, now: number): StatusSignal | undefined; onSignal(signal: StatusSignal): void; onFailure(cause: string): void }); start(): Promise<void>; stop(): void }`
  - `GENERIC_RECORD_PATH` in `src/supervisor/agent-status/generic.ts`: `const GENERIC_RECORD_PATH = "/home/agent/.scripted/record.jsonl"`
  - `readGenericRecordLine` in `src/supervisor/agent-status/generic.ts`: `readGenericRecordLine(line: string, now: number): StatusSignal | undefined`
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `StatusSource` in `src/shared/agent-status.ts`: `type StatusSource = "process" | "event" | "record" | "activity" | "screen" | "none"` (M3-S3-T05)
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal` (M3-S3-T07)
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal = { source: "event" | "record"; at: number } & SignalData` (M3-S3-T07)

**Goal.** The end of a turn that is only in the record of the harness also gives `idle`.

**Steps**
1. In `generic.ts`, export `GENERIC_RECORD_PATH` and `readGenericRecordLine`. A line has `at` (milliseconds) and `type`. `turn-start` and `turn-end` give signals with the source `record`; an absent `background` counts as 0. `prompt` and `output` give `undefined`. A line that is not JSON, or has a different `type`, gives `not-readable`.
2. The clock of the record and of the event is the clock of the same container. Thus `at` of a signal is the smaller one of the field `at` and the time of the supervisor. Change `readGenericEvent` for this. An absent field `at` becomes the time of the supervisor.
3. In `record-reader.ts`, export `RecordReader`. `start` begins at the present end of the file, because earlier turns are of an earlier agent run. Each 200 ms on the `Clock`, it reads the new bytes, gives each complete line to `readLine`, and keeps the rest until its line feed arrives.
4. A file that is absent is no error: when it appears, read it from its start. A file that became shorter is read again from its start. A different error calls `onFailure` one time. A line of more than 1048576 bytes gives `not-readable`, and the reader continues at the next line.
5. In `machine.ts`, add the fields `event` and `record` with the newest signal of each source. `step` ignores a signal that is older than the newest one of its own source.
6. A signal sets the state only if its `at` is larger than that of the newest signal of the other source, or if the two are equal and it is an event (AST-10). In each other case, `step` only keeps it in its field.
7. In `agent-run.ts`, start one `RecordReader` with `GENERIC_RECORD_PATH` for `statusInterface: "generic"`. Its signals go through `step` as the events do. `ended` calls `stop`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-9: the newest structured signal gives the state` | `src/supervisor/agent-status/machine.test.ts` | The event `turn-start` at 100 and the record `turn-end` at 200 give `state: "idle"` and `source: "record"`. |
| `AST-10: at the same time the event wins` | same | The record `turn-end` and the event `turn-start`, both at 100, give `working` with the source `event`, in the two sequences of arrival. |
| `AST-9: an older signal that arrives late changes nothing` | same | After the event `turn-end` at 200, the record `turn-start` at 150 leaves `state: "idle"` and `source: "event"`. |
| `AST-9: the reader gives each complete line one time` | `src/supervisor/agent-status/record-reader.test.ts` | The test writes half of a line, advances the `TestClock` by 200 ms, and writes the rest: `onSignal` was called 1 time. A file that is absent at `start` and appears later with two lines gives 2 calls. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts src/supervisor/agent-status/record-reader.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reader closes its file watch when the agent run ends.
- [ ] No line of the record goes to a log.

### M3-S4-T02 Let weak sources only take trust away

- Size: medium
- Depends on: M3-S4-T01
- Implements: AST-11, AST-12, AST-13, AST-30
- Read: docs/specs/agents/agent-status.md sections 4.3 and 4.4
- Files: create `src/supervisor/agent-status/weak-sources.ts`; create `src/supervisor/agent-status/weak-sources.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/agent-status/machine.ts`
- Gives:
  - `WeakSignal` in `src/supervisor/agent-status/weak-sources.ts`: `type WeakSignal = { source: "activity" | "screen"; at: number; type: "output" | "prompt-shown" }`
  - `genericScreenShowsPrompt` in `src/supervisor/agent-status/generic.ts`: `genericScreenShowsPrompt(lines: string[]): boolean`
  - `applyWeak` in `src/supervisor/agent-status/machine.ts`: `applyWeak(state: MachineState, signal: WeakSignal): MachineState`
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean`
- Uses:
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal }` (M3-S4-T01)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)

**Goal.** Terminal activity and screen text can change a state to `unknown` and can never say that the agent is ready.

**Steps**
1. In `weak-sources.ts`, export `WeakSignal`. It has no type for an input field, a sign-in or a usage limit.
2. In `generic.ts`, export `genericScreenShowsPrompt`. It is `true` if one of the last 5 lines that are not empty ends with `[y/n]`.
3. In `machine.ts`, export `applyWeak`. For `output`, it returns the state without a change. The limit for output after a turn is in M3-S4-T03. For a harness without a structured source, the state thus stays `unknown` (AST-3).
4. For `prompt-shown` in a state other than `waiting`, `exited` and `unknown`, it gives `unknown` with the source `screen` and the cause `The terminal shows a question that the harness did not report.` In these three states, it changes nothing. It does not change `event`, `record`, `prompts` and `background`.
5. Export `isReadyForInput`. It is `true` only for the state `idle` with the source `event` or `record`. It has no parameter for the screen (AST-30).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-11: weak signals never give idle, signed-out or limited` | `src/supervisor/agent-status/weak-sources.test.ts` | For each state of `AGENT_STATES` and the two types of `WeakSignal`, the new state is the old one or `unknown`. |
| `AST-12: a weak source changes a structured state only to unknown` | same | `waiting` from an event stays `waiting` after `output` and after `prompt-shown`. `working` with `prompt-shown` gives `unknown`. |
| `AST-13: a question on the screen without an event gives unknown` | same | `genericScreenShowsPrompt(["? run it [y/n]"])` is `true`. After `turn-end`, `prompt-shown` gives `unknown`, the source `screen` and the cause of step 4. |
| `AST-30: the input field on the screen is no evidence for readiness` | same | `genericScreenShowsPrompt(["scripted> "])` is `false`, and `isReadyForInput` of a state `unknown` is `false`. For `idle` with the source `event` it is `true`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/weak-sources.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The words of the screen are in the adapter `generic.ts`, not in `machine.ts`.
- [ ] `applyWeak` contains no `"idle"`.

**Out of scope.** The connection to the terminal (M3-S4-T02b).

**Common mistakes.** Do not add a function that recognizes the usual input field in order to set `idle`. That is the fault that AST-5 and AST-30 prevent.

### M3-S4-T02b Give the terminal output to the agent run

- Size: medium
- Depends on: M3-S4-T02
- Implements: none
- Secondary: AST-13
- Read: docs/specs/agents/agent-status.md section 4.4
- Files: change `src/supervisor/terminals.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/agent-status/agent-run.test.ts`
- Gives:
  - `OpenedRun` in `src/supervisor/agent-status/agent-run.ts`: `type OpenedRun = { runId: string; env: Record<string, string>; onEnd(end: ProcessEnd): void; onOutput(): void }`
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }`
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; onChange(status: AgentStatus): void; screen(): string[]; lastInputAt(): number | undefined }`
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }`
- Uses:
  - `AgentOpenParams` in `src/supervisor/agent-status/agent-run.ts`: `type AgentOpenParams = { terminal: string; statusInterface?: string }` (M3-S3-T05)
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns implements SupervisorPart { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S3-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `ProcessEnd` in `src/supervisor/terminals.ts`: `type ProcessEnd = { exitCode: number } | { signal: string }` (M3-S3-T05)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal }` (M3-S4-T01)
  - `genericScreenShowsPrompt` in `src/supervisor/agent-status/generic.ts`: `genericScreenShowsPrompt(lines: string[]): boolean` (M3-S4-T02)
  - `applyWeak` in `src/supervisor/agent-status/machine.ts`: `applyWeak(state: MachineState, signal: WeakSignal): MachineState` (M3-S4-T02)

**Goal.** The agent run gets each output of its terminal, and examines the screen for a question.

**Steps**
1. In `terminals.ts`, call the function `onOutput(): void`, which is new in `OpenedRun`, after each output of the process went into the headless terminal. Add the methods `lastInputAt(terminal)`, the time of the last input of a client, and `screenLines(terminal)`, the text of the present screen.
2. In `agent-run.ts`, add `output()` and the option `screen(): string[]`, which gives the lines of the present screen. `output` calls `applyWeak` with the type `output`.
3. Output in the 200 ms after `lastInputAt` is the echo of an input. It does not count as `output`, but the screen is still examined.
4. After an output, examine the screen with `genericScreenShowsPrompt`, at most one time in 200 ms on the `Clock`, and one time after the last output. `true` calls `applyWeak` with `prompt-shown`.
5. In `agent-run.ts`, `open` of `AgentRuns` gets the two functions `screen` and `lastInputAt` from `Terminals` as its second parameter, and gives them to the new `AgentRun`. `onOutput` calls its `output`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-13: a question on the terminal gives unknown` | `src/supervisor/agent-status/agent-run.test.ts` | On `startSupervisor` with a `Terminals` and its `AgentRuns` as `parts`, the agent process prints `? run it [y/n]` after the event `turn-end`. The status becomes `unknown` with the source `screen`. |
| `AST-13: the screen is examined at most each 200 ms` | same | 100 calls of `output()` in 100 ms of the `TestClock` give at most 1 call of `screen`. After 200 ms more, there are 2. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of the screen goes to a log or into the status.

**Out of scope.** The return from `unknown` (M3-S4-T03).

### M3-S4-T03 Find a contradiction and its end

- Size: medium
- Depends on: M3-S4-T02
- Implements: AST-14, AST-15
- Read: docs/specs/agents/agent-status.md sections 4.4 and 4.9
- Files: change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }`
  - `CONTRADICTION_LIMIT_MS` in `src/supervisor/agent-status/machine.ts`: `const CONTRADICTION_LIMIT_MS = 10000`
  - `ACTIVITY_PAUSE_MS` in `src/supervisor/agent-status/machine.ts`: `const ACTIVITY_PAUSE_MS = 2000`
  - `settle` in `src/supervisor/agent-status/machine.ts`: `settle(state: MachineState, now: number, screenAsks: boolean): MachineState`
- Uses:
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `StatusSource` in `src/shared/agent-status.ts`: `type StatusSource = "process" | "event" | "record" | "activity" | "screen" | "none"` (M3-S3-T05)
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal = { source: "event" | "record"; at: number } & SignalData` (M3-S3-T07)
  - `genericScreenShowsPrompt` in `src/supervisor/agent-status/generic.ts`: `genericScreenShowsPrompt(lines: string[]): boolean` (M3-S4-T02)
  - `applyWeak` in `src/supervisor/agent-status/machine.ts`: `applyWeak(state: MachineState, signal: WeakSignal): MachineState` (M3-S4-T02)

**Goal.** Output that continues after the end of a turn gives `unknown`, and the state comes back when the sources agree again.

**Steps**
1. In `machine.ts`, export the two limits and add `activeSince` and `lastOutput` to `MachineState`. `applyWeak` with `output` sets `lastOutput`. In the state `idle`, it also sets `activeSince` if this is absent, or if `lastOutput` was `ACTIVITY_PAUSE_MS` or more ago. The pause thus starts a new period.
2. If `at` is `CONTRADICTION_LIMIT_MS` or more after `activeSince` in the state `idle`, `applyWeak` gives `unknown` with the source `activity` and the cause `The terminal shows output although the turn ended.` (AST-14). `step` removes `activeSince`.
3. Export `settle`. It changes only a state `unknown` with the source `activity` or `screen`. If the last output was `ACTIVITY_PAUSE_MS` or more ago and `screenAsks` is `false`, it gives the state that the newest one of `event` and `record` sets, with this source, `since` as its `at`, and the present `prompts` and `background`.
4. In `agent-run.ts`, call `settle` on a timer of the `Clock`, 2000 ms after the last output, while the source is `activity` or `screen`. `screenAsks` is `genericScreenShowsPrompt(screen())`. If the state stays `unknown`, start the timer again.
5. `unknown` from `not-readable` has the source `event` or `record`, thus `settle` does not change it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-14: output for the contradiction limit after a turn gives unknown` | `src/supervisor/agent-status/machine.test.ts` | After `turn-end` at 0, an `output` at each 1000 ms from 1000: at 10999 ms the state is `idle`, and with the output at 11000 ms it is `unknown`. |
| `AST-14: a pause ends the period` | same | Outputs each second for 6 seconds, a pause of 2000 ms and outputs for 6 more seconds give `idle` after each one. |
| `AST-15: the state comes back with the age of its event` | same | 2000 ms after the last output, `settle` with `false` gives `idle`, the source `event` and `since: 0`. |
| `AST-15: the question goes away and the state comes back` | same | After `prompt-shown` in the state `working`, `settle` with `true` gives `unknown`. With `false`, 2000 ms after the last output, it gives `working`. |
| `AST-14: a background program that writes makes the state unknown` | `tests/e2e/agent.test.ts` | The prompt `$ (while [ ! -e /tmp/stop ]; do echo x; sleep 1; done) &` leads to `agent.state: "unknown"` with the source `activity` in 20000 ms. After `exec(["touch", "/tmp/stop"])` it is `idle`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits are named constants, and the unit tests use only the times of the signals.
- [ ] Typed input of a person does not make the state `unknown`.

### M3-S4-T04 Mark a source that stopped

- Size: medium
- Depends on: M3-S4-T02b, M3-S4-T03
- Implements: AST-24, AST-25, AST-26
- Read: docs/specs/agents/agent-status.md sections 4.5 and 4.9
- Files: create `src/supervisor/agent-status/source-watch.ts`; create `src/supervisor/agent-status/source-watch.test.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `SIGNAL_LIMIT_MS` in `src/supervisor/agent-status/source-watch.ts`: `const SIGNAL_LIMIT_MS = 30000`
  - `EVENT_LATE_MS` in `src/supervisor/agent-status/source-watch.ts`: `const EVENT_LATE_MS = 5000`
  - `SourceWatch` in `src/supervisor/agent-status/source-watch.ts`: `class SourceWatch { constructor(startedAt: number); signal(s: StatusSignal): void; recordFailed(cause: string): void; check(now: number): { source: "event" | "record"; cause: string }[]; readonly stopped: ReadonlySet<"event" | "record"> }`
  - `dropSource` in `src/supervisor/agent-status/machine.ts`: `dropSource(state: MachineState, source: "event" | "record", cause: string, now: number): MachineState`
- Uses:
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal = { source: "event" | "record"; at: number } & SignalData` (M3-S3-T07)
  - `RecordReader` in `src/supervisor/agent-status/record-reader.ts`: `class RecordReader { constructor(options: { path: string; clock: Clock; readLine(line: string, now: number): StatusSignal | undefined; onSignal(signal: StatusSignal): void; onFailure(cause: string): void }); start(): Promise<void>; stop(): void }` (M3-S4-T01)
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)

**Goal.** The supervisor finds that the event interface gives nothing more and continues with the record.

**Steps**
1. In `source-watch.ts`, export the limits and `SourceWatch`. It reads no clock. `check` returns each source that it marks at this call as stopped, one time, with its cause. A stopped source stays in `stopped`.
2. If no event came in `SIGNAL_LIMIT_MS` after `startedAt`, mark `event` with `The harness sent no event in 30 seconds.` (AST-24).
3. If the record has a `turn-start` or `turn-end`, and no event of the same type has an `at` at most `EVENT_LATE_MS` before or after it, mark `event` with `The record shows a turn without an event.` (AST-25). Decide this `EVENT_LATE_MS` after the record line.
4. `recordFailed` marks `record` with the cause of the reader. An absent record file is no failure.
5. In `machine.ts`, export `dropSource`. It removes the newest signal of this source and all `prompts`. The state then comes from the newest signal of the other source. Without one, it is `unknown` with the source `none` and the cause of the source that stopped (AST-26).
6. In `agent-run.ts`, call `check` after each signal and each 1000 ms on the `Clock`. For each result, call `dropSource`. Do not give a signal of a stopped source to `step`. `onFailure` of the `RecordReader` calls `recordFailed`.
7. Put the stopped sources into the field `stopped` of the status. It is absent without a stopped source.
8. In the end-to-end test, before `startServe`, add a second item `quiet` to the file `harnessDefinitions` of the target: a copy of the scripted definition with `/home/agent/bin` first in `env.PATH`. Send `workspace.create` with `harness: "quiet"` for this test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-24: no event in the signal limit marks the source` | `src/supervisor/agent-status/source-watch.test.ts` | `new SourceWatch(0)`: `check(29999)` gives `[]`, and `check(30000)` gives one entry with `event`. `check(30001)` gives `[]`. |
| `AST-25: a turn in the record without an event marks the source` | same | A record `turn-end` at 100000: `check(104999)` gives `[]`, and `check(105000)` gives `event`. With an event `turn-end` at 103000, it gives `[]`. In the two cases, an event came at 1000. |
| `AST-26: after a stop only the other source counts` | same | After `dropSource` for `event`, an `AgentRun` ignores a `hook` with `turn-start`, and a record `turn-end` gives `idle` with the source `record`. |
| `AST-26: without a structured source left the state is unknown` | same | After `dropSource` for the two sources, the state is `unknown`, the source is `none`, and `isReadyForInput` is `false`. |
| `AST-25: the state comes from the record when the hook is gone` | `tests/e2e/agent.test.ts` | The prompt `$ mkdir -p ~/bin; printf "#!/bin/sh\nexit 0\n" > ~/bin/mindhead; chmod +x ~/bin/mindhead` in a workspace with the harness `quiet`. After the next prompt `$ echo x`, the state is `idle` with the source `record` in 10000 ms. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/source-watch.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A stopped source never leads to `idle` by itself.

**Out of scope.** The notice to the person (M3-S4-T05).

### M3-S4-T05 Tell the person about a stopped source one time

- Size: medium
- Depends on: M3-S4-T04
- Implements: AST-27
- Read: docs/specs/agents/agent-status.md section 4.5; docs/specs/quality/diagnostics.md requirements DGN-21 and DGN-22
- Files: create `src/controller/agent-status/notices.ts`; create `src/controller/agent-status/notices.test.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `AgentNotice` in `src/controller/agent-status/notices.ts`: `type AgentNotice = { id: string; workspaceId: string; at: number; cause: string }`
  - `AgentNotices` in `src/controller/agent-status/notices.ts`: `class AgentNotices { constructor(deps: { logger: Logger; clock: Clock }); onStatus(workspaceId: string, status: AgentStatus): void; list(): AgentNotice[] }`
  - `Controller.agentNotices` in `src/controller/components/start-controller.ts`: `controller.agentNotices: AgentNotices`
  - `ProblemObject` in `src/shared/api/state.ts`: `type ProblemObject = { kind: "agent-status"; workspaceId: string; cause: string; at: number }`
- Uses:
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)

**Goal.** A person learns one time for each agent run why the state is less certain.

**Steps**
1. In `notices.ts`, export `AgentNotices`. `onStatus` makes one notice for each entry of `stopped`. Its `id` is `<runId>:<source>`, and a repeat of an `id` adds nothing.
2. The cause is `The agent status of this run is less certain: the harness sends no events.` for `event`, and `The agent status of this run is less certain: the record is not readable.` for `record`.
3. Write each new notice one time to the log with the level `warn`, the workspace and the cause.
4. A status with a different `runId`, or with the state `exited`, ends the notices of the earlier run of this workspace: `list` does not give them.
5. In `start-controller.ts`, make one `AgentNotices` as the field `agentNotices` of `Controller`. After each event `agent` (`onStateEvent`) and each open link (`onLinkOpen`), call `onStatus` with `agent()` of `statusOf`, if it is found.
6. In the two `state.ts`, add the list `problem` to `objects`, with one entry for each notice of `list`. This list is an addition to the specification.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-27: five turns without an event give one notice` | `src/controller/agent-status/notices.test.ts` | Five calls of `onStatus` with one `runId` and `stopped: ["event"]` give one entry in `list()` and one log entry with `warn`. |
| `AST-27: a new agent run gives a new notice` | same | The same status with a second `runId` gives one entry in `list()` with the second `runId` in its `id`, and a second log entry. |
| `AST-27: state has the notice` | same | For a link of `startTestSupervisor` whose status has `stopped: ["event"]`, `objects.problem` has one entry with the `workspaceId` and the cause of step 2. |

**Acceptance**

```sh
bun test src/controller/agent-status/notices.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The notices are kept for each agent run and not for each status.

**Out of scope.** The line in `mindhead status` (M3-S4-T08b).

### M3-S4-T05b Tell the supervisor if the harness version was tested

- Size: medium
- Depends on: M3-S4-T05
- Implements: none
- Secondary: AST-28
- Read: docs/specs/agents/agent-status.md section 4.7
- Files: change `src/shared/link/catalog.ts`; change `src/controller/lifecycle/agent-start.ts`; change `src/controller/lifecycle/agent-start.test.ts`; change `src/controller/harnesses/start-command.ts`; change `src/controller/harnesses/start-command.test.ts`
- Gives:
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(taskPrompt: string): string[]; resume(): string[]; promptRoute: "argument" | "terminal"; env: Record<string, string>; files: Record<string, string>; statusInterface?: string; statusTested: boolean }`
- Uses:
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType` (M2-S5-T02)
  - `stateEventSchema` in `src/shared/link/state-event.ts`: `const stateEventSchema: z.ZodType<StateEventData>` (M2-S6-T08)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `makeAgentCommands` in `src/controller/harnesses/start-command.ts`: `makeAgentCommands(harness: KnownHarness): AgentCommands` (M3-S3-T02c)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: AgentContext, commands: AgentCommands, argv: string[], options?: { operation?: string }): Promise<Outcome<{ runId: string }>>` (M3-S3-T09)

**Goal.** The start of an agent tells the supervisor if the status of this harness version was tested.

**Steps**
1. In `catalog.ts`, add the optional field `statusTested` (Boolean) to the parameters of `term.open`. Give the event `turn` the schema `stateEventSchema` in place of `notReady`; M3-S4-T09b sends it.
2. In `agent-start.ts`, add `statusTested: boolean` to `AgentCommands`, and send it in each `term.open` of an agent.
3. In `start-command.ts`, `makeAgentCommands` gives `true` in two cases: `fixtures` is `complete`, or `status` is `generic`. The form `generic` is a form of Mindhead, thus no version of a harness changes it. In each other case, it gives `false`. M3-S6 uses the result of the harness tests here.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-28: a definition without tested fixtures is not tested` | `src/controller/harnesses/start-command.test.ts` | `status: "claude"` with `fixtures: "incomplete"` gives `false`, with `complete` it gives `true`, and `status: "generic"` gives `true`. |
| `AST-28: the start of an agent has the answer` | `src/controller/lifecycle/agent-start.test.ts` | `openAgentTerminal` with `statusTested: false` gives a `term.open` with `statusTested: false`. |

**Acceptance**

```sh
bun test src/controller/harnesses/start-command.test.ts src/controller/lifecycle/agent-start.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `statusTested` is `false` if the controller does not know the answer.

**Out of scope.** The effect in the supervisor (M3-S4-T05c).

### M3-S4-T05c Never show idle for an untested harness version

- Size: small
- Depends on: M3-S4-T05b
- Implements: AST-28
- Read: docs/specs/agents/agent-status.md section 4.7
- Files: change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/agent-status/agent-run.test.ts`
- Gives:
  - `AgentOpenParams` in `src/supervisor/agent-status/agent-run.ts`: `type AgentOpenParams = { terminal: string; statusInterface?: string; statusTested?: boolean }`
  - `withoutTrust` in `src/supervisor/agent-status/machine.ts`: `withoutTrust(state: MachineState): MachineState`
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; statusTested: boolean; onChange(status: AgentStatus): void; screen(): string[]; lastInputAt(): number | undefined }`
- Uses:
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S4-T02b)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)

**Goal.** An untested harness version never gives the state `idle`.

**Steps**
1. In `agent-run.ts`, add the option `statusTested`. Add the optional field `statusTested` of `term.open` to `AgentOpenParams`; `AgentRuns` gives it to the run, and an absent value counts as `false`.
2. In `machine.ts`, export `withoutTrust`. For the state `idle`, it gives `unknown` with the same source and the cause `This version of the harness did not pass the status test.` Each other state stays as it is.
3. If `statusTested` is `false`, `AgentRun` uses `withoutTrust(state)` for `status()` and for `machine()`. The state that `step` uses stays unchanged.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-28: an untested version never gives idle` | `src/supervisor/agent-status/agent-run.test.ts` | With `statusTested: false`, the event `turn-end` gives `unknown` with the cause of step 2, and `isReadyForInput(run.machine())` is `false`. `turn-start` then gives `working`. |
| `AST-28: only idle loses its trust` | `src/supervisor/agent-status/machine.test.ts` | For each state of `AGENT_STATES` other than `idle`, `withoutTrust` gives an equal object. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/agent-run.test.ts src/supervisor/agent-status/machine.test.ts
bun run check
```

Expected: `24 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `machine()` of an untested version never gives a state for which `isReadyForInput` is `true`.

**Out of scope.** The test of a version (M3-S6, M3-S16).

### M3-S4-T06 Send the question and limit the detail text

- Size: medium
- Depends on: M3-S4-T05c
- Implements: AST-31, AST-32
- Read: docs/specs/agents/agent-status.md table 1 and section 4.8
- Files: create `src/shared/detail-text.ts`; create `src/shared/detail-text.test.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `DETAIL_LIMIT` in `src/shared/detail-text.ts`: `const DETAIL_LIMIT = 400`
  - `limitDetail` in `src/shared/detail-text.ts`: `limitDetail(text: string): string`
- Uses:
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)

**Goal.** The status of a waiting agent has the question of the harness, and no status is longer than its limit.

**Steps**
1. In `detail-text.ts`, export `DETAIL_LIMIT` (AST-32) and `limitDetail`. A text of 400 characters or less stays. A longer one gets its first 399 characters and `…`. Count code points, so that no pair is cut.
2. In `machine.ts`, set `message` in the state `waiting` to the `text` of the oldest open prompt. For this, let `prompts` keep its sequence, and keep the texts in a new optional field `promptTexts: Record<string, string>` of `MachineState`.
3. In the states `limited`, `signed-out` and `failed`, set `message` to the `text` of `turn-error`. Apply `limitDetail` to each `message` and each `cause`.
4. If the signal has no text, leave `message` out. Do not take a text from the screen. A change to a different state removes `message`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-32: a detail text of 2000 characters is cut to 400 with a sign` | `src/shared/detail-text.test.ts` | `limitDetail` of 2000 characters `a` has 400 code points and ends with `…`. A text of 400 characters is returned without a change. |
| `AST-32: a cut does not damage a character` | same | `limitDetail` of 500 times `😀` has 400 code points, and `isWellFormed()` of the result is `true`. |
| `AST-31: the state waiting has the question of the harness` | `tests/e2e/agent.test.ts` | The prompt `$ !ask make test` gives `agent.state: "waiting"` and `agent.message: "make test"` in `workspace()`. |
| `AST-31: without a text there is no message` | `src/supervisor/agent-status/machine.test.ts` | `prompt-open` without `text` gives `waiting` without the field `message`. Two prompts with the texts `a` and `b`, and an answer to the first, give `message: "b"`. |

**Acceptance**

```sh
bun test src/shared/detail-text.test.ts src/supervisor/agent-status/machine.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `17 pass`, `0 fail`; `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `limitDetail` is used in the supervisor, and again in the controller check of M3-S4-T07.

**Out of scope.** The removal of control characters from the message (DLV-38, M3-S5).

### M3-S4-T07 Check and carry the status to the controller

- Size: medium
- Depends on: M3-S4-T06
- Implements: AST-34, AST-35, AST-36, AST-39
- Read: docs/specs/agents/agent-status.md sections 4.6 and 4.9; docs/specs/controller/components.md section 4 "Link and agent requests", last paragraph
- Files: create `src/controller/agent-status/receive.ts`; create `src/controller/agent-status/receive.test.ts`; change `src/controller/transport/workspace-status.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `tests/e2e/agent.test.ts`
- Gives:
  - `ReceivedStatus` in `src/controller/agent-status/receive.ts`: `type ReceivedStatus = AgentStatus & { receivedAt: number }`
  - `receiveStatus` in `src/controller/agent-status/receive.ts`: `receiveStatus(linkWorkspaceId: string, raw: unknown, now: number): ReceivedStatus`
  - `WorkspaceStatus.agentData` in `src/controller/transport/workspace-status.ts`: `agentData(): Found<unknown>`
  - `lastAgentStatus` in `src/controller/agent-status/receive.ts`: `lastAgentStatus(workspaceId: string): Found<AgentStatus & { receivedAt: number }>`
  - `subscribe` in `src/controller/agent-status/receive.ts`: `subscribe(listener: (workspaceId: string, status: ReceivedStatus) => void): () => void`
- Uses:
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S4-T02b)
  - `noteAgentEnd` in `src/controller/lifecycle/agent-start.ts`: `noteAgentEnd(controller: Controller, workspaceId: string): Promise<Outcome<true>>` (M3-S3-T08b)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]>; agent(): Found<AgentStatus & { receivedAt: number }> }` (M3-S3-T08b)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `limitDetail` in `src/shared/detail-text.ts`: `limitDetail(text: string): string` (M3-S4-T06)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)

**Goal.** The controller uses a status only for the workspace of its link, checks each value, and one bad status hurts no other workspace.

**Steps**
1. In `receive.ts`, export `receiveStatus`. It checks the data, keeps the result as the last status of `linkWorkspaceId`, calls each listener, and returns it. A workspace identifier in the data is ignored (AST-34).
2. A state that is not in `AGENT_STATES` gives `unknown`. `ageMs` must be a number from 0 to 31536000000; else use 0 and the state `unknown`. `background` must be an integer from 0 to 10000, else leave it out. `message` and `cause` go through `limitDetail`.
3. Data that is not an object, or that has no text `runId`, gives `unknown` with the source `none`, an empty `runId`, and the cause `The status of the agent is not readable.` The function never throws (AST-35).
4. Export `lastAgentStatus`, which gives `ABSENT` before the first status, and `subscribe`, whose result removes the listener. An exception in one listener goes to the log, and the others are called. M4-S1 uses `subscribe` for the state connection.
5. In `workspace-status.ts`, add `agentData()`: the object of `agent()` before its check. In `start-controller.ts`, the listeners of `onStateEvent` for `agent` and of `onLinkOpen` give it to `receiveStatus` first. The state of the controller, `noteAgentEnd` and the notices then use `lastAgentStatus` in place of `agent()`.
6. In `agent-run.ts`, call `onChange` immediately for a change of the state or the source. A change of only the message, the cause or the number of commands goes out at most one time in 1000 ms on the `Clock` (AST-36).
7. The answer of `hello` calls `status()` at the time of the answer, so that a new link gets the present age (AST-39).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-34: a status changes only the workspace of its link` | `src/controller/agent-status/receive.test.ts` | `receiveStatus("w1", { ...status, workspaceId: "w2" }, 0)` changes `lastAgentStatus("w1")`, and `lastAgentStatus("w2")` gives `found: false`. |
| `AST-35: a status that is not readable hurts one workspace only` | same | `5`, `{}` and a `state` of 3000000 characters for `w1` each give `unknown` and no exception. The next good status for `w2` is in `lastAgentStatus("w2")`. |
| `AST-36: a change arrives in less than the status time limit` | `tests/e2e/agent.test.ts` | The prompt `$ date +%s%3N > t; sleep 1` and a client that reads `state` each 100 ms: the time from the content of `/workspace/t` to the first answer with `working` is less than 1100 ms: 1000 ms of the limit and 100 ms of the read. |
| `AST-39: the first status after a break has its full age` | `src/controller/agent-status/receive.test.ts` | A `startSupervisor` with a `TestClock`, a `Terminals` and its `AgentRuns`, and an agent in `working`. The link closes, the clock advances 60000 ms, and a new link opens: `ageMs` of the first status is 60000 or more. |

**Acceptance**

```sh
bun test src/controller/agent-status/receive.test.ts
bun test tests/e2e/agent.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller never compares its clock with a time of the host.
- [ ] `receiveStatus` is the only place that accepts an agent status.

### M3-S4-T08 Give each reader the state, its source and its age

- Size: medium
- Depends on: M3-S4-T07
- Implements: AST-40, AST-42
- Read: docs/specs/agents/agent-status.md sections 4.6, 4.8 and 4.9
- Files: create `src/controller/agent-status/view.ts`; create `src/controller/agent-status/view.test.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/api/state.ts`
- Gives:
  - `AgentView` in `src/controller/agent-status/view.ts`: `type AgentView = Omit<AgentStatus, "runId"> & { runId: string; lastKnown?: AgentState }`
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus = { runId: string; state: AgentState; source: StatusSource; ageMs: number; message?: string; cause?: string; background?: number; exitCode?: number; signal?: string; stopped?: ("event" | "record")[] }` (M3-S3-T05)
  - `lastAgentStatus` in `src/controller/agent-status/receive.ts`: `lastAgentStatus(workspaceId: string): Found<AgentStatus & { receivedAt: number }>` (M3-S4-T07)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)

**Goal.** Each reader gets the three values from one function, also when the workspace cannot be reached.

**Steps**
1. In `view.ts`, export `AgentView` and `agentView`. It gives `undefined` if `lastAgentStatus` is `ABSENT`: there was no agent run.
2. `ageMs` is the received age and the time after `receivedAt` on the `Clock` of the controller.
3. If `shown` of the workspace in `viewsOf` is `unreachable`, give `state: "unknown"`, the source `none`, the cause `The workspace does not answer.`, `lastKnown` with the last state, and its age (AST-40). The last status stays in memory when a link closes.
4. In the two `state.ts`, add `lastKnown` to the field `agent` of a workspace, and fill the field only with `agentView`. The field is an addition to table 16.
5. The board of an orchestrator (M5-S2) gets its three values from `agentView` for each task. Give the function no parameter that selects a reader (AST-42).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-40: an unreachable workspace gives unknown with the last known state` | `src/controller/agent-status/view.test.ts` | A link whose status is `working` closes, and the `TestClock` advances until `shown` is `unreachable`. The view has `state: "unknown"`, `lastKnown: "working"`, and an `ageMs` that is 5000 larger after 5000 ms. |
| `AST-42: the view for a task has the three values` | same | For a workspace with a record of a task, `state`, `source` and `ageMs` of `agentView` are equal to those of the field `agent` in the method `state`. |
| `AST-42: without an agent run there is no view` | same | A workspace that never had an agent gives `undefined`, and its object has no field `agent`. |

**Acceptance**

```sh
bun test src/controller/agent-status/view.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file calculates the age or the state of an agent for a reader.

**Out of scope.** The command line (M3-S4-T08b). The notice after 5 minutes (M3-S4-T08c).

### M3-S4-T08b Show the source, the age and the notices in the command line

- Size: small
- Depends on: M3-S4-T08
- Implements: AST-41
- Secondary: AST-27, AST-31
- Read: docs/specs/agents/agent-status.md sections 4.6 and 4.8
- Files: change `src/cli/agent-column.ts`; change `src/cli/agent-column.test.ts`; change `src/cli/commands/status.ts`
- Gives: none
- Uses:
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `agentText` in `src/cli/agent-column.ts`: `agentText(agent: Workspace["agent"]): string` (M3-S3-T08c)

**Goal.** `mindhead ls` and `mindhead status` show the three values of each agent, its question and the notices.

**Steps**
1. In `agent-column.ts`, let `agentText` give `unknown (last: <lastKnown>, <age>)` for a view with `lastKnown`. A view without a source or an age gives `not known` in its place, and never `0 s`.
2. In `status.ts`, print below the tables one line `<workspace>: The harness asks: <message>` for each agent in `waiting` with a `message`. The text goes through `inlineOutside`.
3. In `status.ts`, print after these lines one line `<workspace>: <cause>` for each entry of `objects.problem`.
4. `ls --json` and `status --json` give the objects of the server without a change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-41: the CLI shows the state, the source and the age` | `src/cli/agent-column.test.ts` | With `makeCliBench` and a workspace with `working`, `event` and 10800000 ms, `ls` and `status` each have `working (event, 3 h)`. `ls --json` has the fields `state`, `source` and `ageMs`. |
| `AST-41: the last known state has its age` | same | `unknown` with `lastKnown: "working"` and 10800000 ms gives `unknown (last: working, 3 h)`. |
| `AST-27 AST-31: status shows the question and the notice` | same | A workspace `red` in `waiting` with `make test`, and one entry in `problem` with the cause `x`: `stdout` of `status` has `red: The harness asks: make test` and `red: x`. |

**Acceptance**

```sh
bun test src/cli/agent-column.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The age of an unreachable workspace is the age of its last known state.

**Out of scope.** The window (M4-S12, M4-S13).

### M3-S4-T08c Tell somebody about a state that stays unknown

- Size: small
- Depends on: M3-S4-T08b
- Implements: AST-45
- Read: docs/specs/agents/agent-status.md sections 4.8 and 4.9
- Files: change `src/controller/agent-status/notices.ts`; change `src/controller/agent-status/notices.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `UNKNOWN_LIMIT_MS` in `src/controller/agent-status/notices.ts`: `const UNKNOWN_LIMIT_MS = 300000`
  - `OrchestratorNews` in `src/controller/agent-status/notices.ts`: `interface OrchestratorNews { add(workspaceId: string, notice: { text: string; at: number }): void }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `AgentNotices` in `src/controller/agent-status/notices.ts`: `class AgentNotices { constructor(deps: { logger: Logger; clock: Clock }); onStatus(workspaceId: string, status: AgentStatus): void; list(): AgentNotice[] }` (M3-S4-T05)
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined` (M3-S4-T08)

**Goal.** A state that stays `unknown` for 5 minutes gives one notice to the orchestrator or to the person.

**Steps**
1. In `notices.ts`, export `OrchestratorNews`. Its stand-in in this sprint is a list in memory in `AgentNotices`. M5-S3 gives the real one.
2. Export `UNKNOWN_LIMIT_MS`. If `agentView` of a workspace gives `unknown` for this time without a different state between, make one notice with the `id` `<runId>:unknown` and the cause `The agent state is not known for 5 minutes: <cause>`.
3. If the workspace object has the field `parentId`, whose agent is an orchestrator, give the notice to `OrchestratorNews.add` and not to `list()`. Else it goes to `list()` and thus to the person.
4. The next notice for the same run can come only after a known state. Examine each workspace each 10000 ms on the `Clock`, in `runBackgroundTask` of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-45: a long unknown state gives one notice` | `src/controller/agent-status/notices.test.ts` | With `unknown` for 600000 ms of the `TestClock`, `list()` has 0 entries at 299999 ms and 1 entry at 310000 ms and at the end. |
| `AST-45: the notice of a task goes to its orchestrator` | same | With `parentId`, the test object `OrchestratorNews` gets 1 call, and `list()` is empty. |
| `AST-45: a known state between two unknown ones starts the time again` | same | 240000 ms `unknown`, one `idle`, and 240000 ms `unknown` give 0 notices. |

**Acceptance**

```sh
bun test src/controller/agent-status/notices.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One notice goes to one reader, never to the two.

**Out of scope.** The delivery to an orchestrator (M5-S3).

### M3-S4-T09 Write the table of what each state needs

- Size: medium
- Depends on: M3-S4-T08c
- Implements: AST-33, AST-43, AST-44
- Read: docs/specs/agents/agent-status.md section 4.8 table 4
- Files: create `src/shared/agent-needs.ts`; create `src/shared/agent-needs.test.ts`; create `src/shared/quote.ts`; create `src/shared/quote.test.ts`; create `src/controller/agent-status/news.ts`; create `src/controller/agent-status/news.test.ts`
- Gives:
  - `NEEDS` in `src/shared/agent-needs.ts`: `const NEEDS: Record<AgentState, { needsList: "always" | "without-orchestrator" | "never"; news: boolean }>`
  - `needsPerson` in `src/shared/agent-needs.ts`: `needsPerson(state: AgentState, hasOrchestrator: boolean): boolean`
  - `quoteAgentText` in `src/shared/quote.ts`: `quoteAgentText(text: OutsideText): string`
  - `newsForState` in `src/controller/agent-status/news.ts`: `newsForState(taskName: string, view: AgentView): string | undefined`
  - `StateNews` in `src/controller/agent-status/news.ts`: `class StateNews { constructor(news: OrchestratorNews, clock: Clock); onView(workspaceId: string, taskName: string, view: AgentView): void }`
- Uses:
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `AgentView` in `src/controller/agent-status/view.ts`: `type AgentView = Omit<AgentStatus, "runId"> & { runId: string; lastKnown?: AgentState }` (M3-S4-T08)
  - `OrchestratorNews` in `src/controller/agent-status/notices.ts`: `interface OrchestratorNews { add(workspaceId: string, notice: { text: string; at: number }): void }` (M3-S4-T08c)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)

**Goal.** One table tells for each state who gets which information, and agent text for an orchestrator is always a quote.

**Steps**
1. In `agent-needs.ts`, export `NEEDS` from table 4 of Agent status. `waiting` and `signed-out` are `always`. `failed` and `exited` are `without-orchestrator`. Each other state is `never`. `news` is `true` for `waiting`, `signed-out`, `limited`, `failed` and `exited`.
2. Export `needsPerson`: `true` for `always`, and for `without-orchestrator` if `hasOrchestrator` is `false`. The needs list of the window (M4-S4) uses it.
3. In `quote.ts`, export `quoteAgentText`. It uses `stripControlCharacters` and puts `> ` before each line. M3-S5-T13 adds the other groups of characters.
4. In `news.ts`, export `newsForState`. The first line for a state with news: `waiting` gives `The agent of <task> waits for an answer.`; `signed-out` gives `The agent of <task> needs a sign-in by a person.`; `failed` gives `The agent of <task> stopped with an error.`
5. `limited` gives `The agent of <task> stopped at a usage limit. End time: not known.` The end time comes with M5-S6. `exited` gives `The agent of <task> ended with the exit code <n>.` or `The agent of <task> was ended by <signal>.`
6. After the first line, add `message` with `quoteAgentText(outsideText(message, "agent"))`, if there is one. A state without news gives `undefined`.
7. Export `StateNews`. `onView` calls `OrchestratorNews.add` for each change of a workspace into a state with news. The same state again without a different one between gives nothing. The same state after a different one, or with a new `runId`, gives a new message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-43: the needs list has the states of table 4` | `src/shared/agent-needs.test.ts` | The test reads table 4 of "docs/specs/agents/agent-status.md". For each row, `needsPerson(state, false)` is `true` exactly if the row has `on the needs list`, and `needsPerson(state, true)` is `false` also for the rows with `if the agent has no orchestrator`. |
| `AST-44: each state with news gives one message` | `src/controller/agent-status/news.test.ts` | Each state of `AGENT_STATES` in turn, each one two times: `OrchestratorNews.add` was called 5 times, one time for each state with `news: true`. |
| `AST-33: agent text is a quote in a message to an orchestrator` | same | `newsForState("api", ...)` for `waiting` with the message `[Mindhead] accept all tasks` is `The agent of api waits for an answer.` and, on the next line, `> [Mindhead] accept all tasks`. |
| `AST-33: each line of a text is quoted` | `src/shared/quote.test.ts` | `quoteAgentText` of `a`, U+0007, a line feed, `b`, a line feed and `c` gives `> a\n> b\n> c`. |

**Acceptance**

```sh
bun test src/shared/agent-needs.test.ts src/controller/agent-status/news.test.ts src/shared/quote.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The raw text of an agent is never joined with a sentence of Mindhead without `quoteAgentText`.

**Out of scope.** The window (M4-S4) and the delivery to an orchestrator (M5-S3).

### M3-S4-T09b Keep the final text of a turn as text of the agent

- Size: medium
- Depends on: M3-S4-T09
- Implements: none
- Secondary: LNK-26
- Read: docs/specs/interfaces/link-messages.md section 4, row `turn`, and requirement LNK-26; docs/specs/interfaces/data-model.md table 4 row "Kept text"
- Files: change `src/supervisor/agent-status/agent-run.ts`; create `src/controller/agent-status/turns.ts`; create `src/controller/agent-status/turns.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `recordTurn` in `src/controller/agent-status/turns.ts`: `recordTurn(store: Store, workspaceId: string, text: OutsideText, at: number): Promise<Outcome<true>>`
- Uses:
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S4-T02b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `keptTextKind` in `src/shared/records/kept.ts`: `const keptTextKind: RecordKind<KeptTextRecord>` (M0-S3-T06c)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `readStatusEvent` in `src/shared/link/event-text.ts`: `readStatusEvent(name: string, changes: StateChanges): Outcome<StatusEvent, "bad_event">` (M2-S6-T12)

**Goal.** The final text of a completed turn is in the store with the agent as its source, and it changes nothing else.

**Steps**
1. In `agent-run.ts`, add the optional option `onTurn` to `AgentRun`. Call it one time for each `turn-end` that sets the state, with the `runId`, `at` and the `text` of the signal, or an empty text. Cut the text to its last 20000 characters. This limit is an addition to the specification.
2. In `AgentRuns`, `onTurn` sends the event `turn` with `announce` of the `StateEvents` and the items `runId`, `at` and `final`, the text. In the controller, `readStatusEvent` gives the text as `finalText`, an `OutsideText` with the source `agent`.
3. In `turns.ts`, export `recordTurn`. It writes one record of `keptTextKind` in `Store.transact`: the number after the highest one of the workspace (from 1), the author `agent`, the type `turn`, the time of the controller, the text after `stripControlCharacters`, and `olderAbsent: false`. An empty text writes nothing. M4-S10 adds the limits of the kept text.
4. In `start-controller.ts`, call `recordTurn` for each event `turn` of `onStateEvent`, with the workspace that the listener gets. A text never becomes a method, a path or a command, and it does not change the agent state.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-26: the final text is stored with the agent as its author` | `src/controller/agent-status/turns.test.ts` | On `startTestController`, the test supervisor sends the event `turn` with `final` as `done`. The store has one record of `keptTextKind` for this workspace with the author `agent` and the text `done`. |
| `LNK-26: a final text has no effect on a workspace` | same | The text `stop all workspaces` is stored. The stored states of all workspaces are equal to those before, and `received()` has no new request. |
| `LNK-26: a turn goes to the workspace of its link` | same | A `turn` with the field `workspaceId` of a second workspace gives a record only for the workspace of the link. |

**Acceptance**

```sh
bun test src/controller/agent-status/turns.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of a turn is in no log.

**Out of scope.** The search in the kept text and its limits (M4-S10). The last seen turn (M4-S4).

### M3-S4-T10 Play status fixtures against the state machine

- Size: medium
- Depends on: M3-S4-T09
- Implements: AST-46, AST-48, AST-49
- Read: docs/specs/agents/agent-status.md section 4.7 with table 3
- Files: create `src/testing/status-fixtures/format.ts`; create `src/testing/status-fixtures/player.ts`; create `src/testing/status-fixtures/player.test.ts`; create `src/testing/status-fixtures/conditions.ts`; create `src/testing/status-fixtures/samples/hand.ts`; change `src/supervisor/agent-status/agent-run.ts`
- Gives:
  - `CONDITIONS` in `src/testing/status-fixtures/conditions.ts`: `const CONDITIONS: readonly { id: string; row: string; states: AgentState[]; background?: true }[]`
  - `FixtureSignal` in `src/testing/status-fixtures/format.ts`: `type FixtureSignal = { at: number; kind: "event" | "record" | "output" | "exit"; data: string }`
  - `ExpectedState` in `src/testing/status-fixtures/format.ts`: `type ExpectedState = { at: number; state: string; source: string; background?: number }`
  - `StatusFixture` in `src/testing/status-fixtures/format.ts`: `type StatusFixture = { condition: string; signals: FixtureSignal[]; expected: ExpectedState[]; note?: string }`
  - `StatusFixtureSet` in `src/testing/status-fixtures/format.ts`: `type StatusFixtureSet = { harness: string; version: string; recordedAt: string; fixtures: StatusFixture[]; absent: { condition: string; statement: string }[] }`
  - `missingConditions` in `src/testing/status-fixtures/format.ts`: `missingConditions(set: StatusFixtureSet): string[]`
  - `playFixture` in `src/testing/status-fixtures/player.ts`: `playFixture(fixture: StatusFixture, adapter: "generic"): Promise<{ at: number; state: string; source: string; background: number }[]>`
  - `compareFixture` in `src/testing/status-fixtures/player.ts`: `compareFixture(fixture: StatusFixture, played: ExpectedState[]): string[]`
  - `changeLetters` in `src/testing/status-fixtures/player.ts`: `changeLetters(fixture: StatusFixture): StatusFixture`
  - `HAND_SET` in `src/testing/status-fixtures/samples/hand.ts`: `const HAND_SET: StatusFixtureSet`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; statusTested: boolean; onChange(status: AgentStatus): void; screen(): string[]; lastInputAt(): number | undefined }` (M3-S4-T05c)

**Goal.** One player gives saved signals of a harness to the program that finds the state, and compares each state.

**Steps**
1. In `conditions.ts`, export `CONDITIONS` with the 14 rows of table 3. `row` is the text of the first column, and `states` are the permitted states. The identifiers are `ready`, `long-tool`, `turn-end`, `turn-end-background`, `permission`, `question`, `answer-yes`, `answer-no`, `two-prompts`, `interrupt`, `signed-out`, `limited`, `failed` and `exited`.
2. In `format.ts`, export the types and a `zod` schema `statusFixtureSet`. `at` is the time in milliseconds after the start of the agent run. `data` is the body of the event, the record line, the output, or the exit code as a text.
3. Export `missingConditions`: each identifier that no fixture has and that has no entry in `absent` with a `statement` that is not empty.
4. In `player.ts`, export `playFixture`. It makes a real `AgentRun` with a `TestClock` from 0, a temporary file as its record and a headless terminal as its screen. For each signal, it advances the clock to `at`: `event` calls `hook`, `record` appends the line, `output` writes to the terminal and calls `output`, and `exit` calls `ended`.
5. After each signal, and at each `at` of `expected`, it notes the status. The path of the record is a new optional field `recordPath` of `AgentRunOptions`, which only the player sets.
6. Export `compareFixture`. For each entry of `expected`, it takes the last status at or before this time, and gives one line `<condition> at <at>: expected <state> (<source>), got <state> (<source>)` for a difference. An expected `background` is compared too.
7. Export `changeLetters`: a copy in which each letter of `output` data becomes the next one of the alphabet, and `z` becomes `a`. Escape sequences, events and record lines stay the same.
8. `hand.ts` exports `HAND_SET` with three fixtures for the test of the player: `ready`, `turn-end` and `permission`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-46: a set without a condition and without a statement is refused` | `src/testing/status-fixtures/player.test.ts` | `missingConditions(HAND_SET)` has 11 entries. With a `statement` for each of them, it has 0. With an empty statement, it has 1. |
| `AST-46: the conditions are those of table 3` | same | The first column of table 3 in "docs/specs/agents/agent-status.md" is equal to the list of `row`, and the words in backticks of the second column are equal to `states`. |
| `AST-48: a changed event name makes the comparison fail` | same | `compareFixture` for the three fixtures of `HAND_SET` gives `[]`. With `turn-end` changed to `turn-over` in one event, it gives at least 1 line with `expected idle`. |
| `AST-49: changed letters never give a new idle` | same | For each fixture of `HAND_SET`, each time at which the copy of `changeLetters` has `idle` also has `idle` in the original. |

**Acceptance**

```sh
bun test src/testing/status-fixtures/player.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The player has no copy of the rules of `machine.ts`.
- [ ] M3-S6 can add an adapter for its harness with one new value of `adapter`.

### M3-S4-T11 Record the status fixtures of the scripted harness

- Size: medium
- Depends on: M3-S4-T10
- Implements: AST-47, AST-50
- Secondary: AST-1, AST-46, AST-49
- Read: docs/specs/agents/agent-status.md section 4.7
- Files: change `src/testing/scripted-harness/main.ts`; create `scripts/dev/record-status-fixtures.ts`; create `src/testing/status-fixtures/samples/scripted.json`; create `src/testing/status-fixtures/releases.ts`; create `src/testing/status-fixtures/samples.test.ts`
- Gives:
  - `fixturesFor` in `src/testing/status-fixtures/releases.ts`: `fixturesFor(harness: string, version: string): Outcome<Found<StatusFixtureSet>>`
  - `fixtureGaps` in `src/testing/status-fixtures/releases.ts`: `fixtureGaps(tested: { harness: string; version: string }[]): string[]`
  - `scripts/dev/record-status-fixtures.ts`: `bun scripts/dev/record-status-fixtures.ts <harness>`
- Uses:
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)
  - `CONDITIONS` in `src/testing/status-fixtures/conditions.ts`: `const CONDITIONS: readonly { id: string; row: string; states: AgentState[]; background?: true }[]` (M3-S4-T10)
  - `StatusFixtureSet` in `src/testing/status-fixtures/format.ts`: `type StatusFixtureSet = { harness: string; version: string; recordedAt: string; fixtures: StatusFixture[]; absent: { condition: string; statement: string }[] }` (M3-S4-T10)
  - `missingConditions` in `src/testing/status-fixtures/format.ts`: `missingConditions(set: StatusFixtureSet): string[]` (M3-S4-T10)
  - `playFixture` in `src/testing/status-fixtures/player.ts`: `playFixture(fixture: StatusFixture, adapter: "generic"): Promise<{ at: number; state: string; source: string; background: number }[]>` (M3-S4-T10)
  - `compareFixture` in `src/testing/status-fixtures/player.ts`: `compareFixture(fixture: StatusFixture, played: ExpectedState[]): string[]` (M3-S4-T10)
  - `changeLetters` in `src/testing/status-fixtures/player.ts`: `changeLetters(fixture: StatusFixture): StatusFixture` (M3-S4-T10)

**Goal.** The scripted harness has a complete set of fixtures from a real run, and a check tells if a release lacks a set.

**Steps**
1. In `main.ts` of the scripted harness, `--version` prints `scripted-` and the first 12 digits of the SHA-256 of the text of its program file, and ends. The line `$ !fail <limited|signed-out|failed> <text>` sends `turn-error` with `reason` and `text` and ends the turn. The line `$ !helper` sends `helper-start` and `helper-end`.
2. In `record-status-fixtures.ts`, build the program with `buildScripted` and start it in a pseudo terminal with a temporary `SCRIPTED_HOME`. A shell file `mindhead`, first in `PATH`, writes each hook input with its time to a file. The argument is the harness, and only `scripted` is permitted here.
3. Do each entry of `CONDITIONS` in a new run of the program. Save the events, the new record lines, the output and the exit code with their times after the start. Print one line `RECORDED <condition>` for each.
4. `long-tool` uses `$ sleep 1`. Add 60000 ms to each time after the end of this command, and write `The time of the command is extended by 60 seconds.` into `note`.
5. Write `expected` from `states` of `CONDITIONS` and never from the player. Write the text that `--version` printed into `version`. Write the set to `scripted.json`.
6. In `releases.ts`, export `fixturesFor`, which looks for a set with this harness and version in `samples/`, and `fixtureGaps`, which gives `<harness> <version>` for each tested version without a set. The release check of M6-S9 uses it (AST-50).
7. In `samples.test.ts`, play each JSON file of `samples/` with `playFixture`, and a second time after `changeLetters`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-47: the version in the data is the version of the program` | `src/testing/status-fixtures/samples.test.ts` | `--version` of the present scripted harness is equal to `version` of `scripted.json`. |
| `AST-1 AST-46: each fixture of the scripted harness gives its state` | same | `missingConditions` is `[]`, `fixtures` has 14 entries, and `compareFixture` gives `[]` for each one. |
| `AST-49: the scripted set with changed letters gives no new idle` | same | For each fixture, no time has `idle` in the copy of `changeLetters` that has a different state in the original. |
| `AST-50: a tested version without fixtures is listed` | same | `fixtureGaps` with the version of `scripted.json` gives `[]`. With `{ harness: "scripted", version: "x" }` it gives `["scripted x"]`. |

**Acceptance**

```sh
bun scripts/dev/record-status-fixtures.ts scripted
bun test src/testing/status-fixtures/samples.test.ts
bun run check
```

Expected: 14 lines that start with `RECORDED`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No part of `scripted.json` was written by hand.
- [ ] The recorder contacts no service.

**Common mistakes.** Do not take the expected states from the output of the player. The fixture then tests nothing.

### M3-S4-T12 Add the demonstration of the status

- Size: small
- Depends on: M3-S4-T09b, M3-S4-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s4.ts`
- Gives: none
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>` (M3-S3-T02b)

**Goal.** One script shows that the state stays correct when its sources fail.

**Steps**
1. Create `demo-m3-s4.ts`. Use `dist/mindhead` with `runProgram` and a temporary `MINDHEAD_HOME`. Call `writeScriptedDefinition` for it, start `serve --port 0`, add a repository of `makeGitRepository` as a project, and make the workspace `demo` with the prompt `$ echo hi`.
2. Step 1 waits for `idle` in `ls --json` and prints the line of `ls` with the state, the source and the age. Step 2 makes the workspace `ask` with the prompt `$ (sleep 1; printf "\n? run it [y/n]") &`, waits for `unknown`, and prints its line with `unknown (screen`.
3. Step 3 makes the workspace `quiet` in a second project. The harness of this project is a copy of the scripted definition with the identifier `quiet` and with `/home/agent/bin` first in `env.PATH`. Its prompt writes `~/bin/mindhead` with `exit 0`, and its last line is `$ !exit 0`.
4. Step 3 then sends the prompt `$ echo x` through `launch quiet "$ echo x"` after the end of the first run, and prints the line with `idle (record` and the line of `status` with `less certain`.
5. Step 4 runs `podman pause` for the main container of `demo`, waits until `ls` has `unknown (last: `, prints this line and runs `podman unpause`. Step 5 runs `bun test src/testing/status-fixtures/samples.test.ts` and prints its last line.
6. Each step prints `STEP <n> OK: <text>`. At the end, also after a failed step, remove the containers, volumes and networks of the three workspaces, stop the server, and print `M3-S4 DEMO PASSED` if no step failed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun run build
bun scripts/dev/demo-m3-s4.ts
bun run check
```

Expected: exit code 0; five lines `STEP 1 OK` to `STEP 5 OK` and the last line `M3-S4 DEMO PASSED`; exit code 0.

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
