# M3-S5 Delivery and message queue

Milestone: M3 agent
Sprint: M3-S5
Depends on: M3-S4
Requirements: DLV 1-49; CLI 21, 23-24
Specifications: docs/specs/agents/delivery.md, docs/specs/interfaces/command-line.md
Tasks: 24
New dependencies: none

## Goal

A person sends a text to an agent with `mindhead send` or puts it into the message queue, and the agent gets it exactly one time.
A text never answers a question of the harness without the permission of the person.
If Mindhead cannot tell if a text arrived, it says so and does not send the text again by itself.

## Prerequisites

```sh
bun run check
bun run trace M3-S4
bun test tests/e2e/agent.test.ts
```

Expected: exit code 0 for each command; the trace prints `0 requirements without a test`.

## Deliveries

- D1: Each delivery has an identifier, and a repeat after a lost answer types nothing a second time (M3-S5-T01, M3-S5-T01b, M3-S5-T02, M3-S5-T03, M3-S5-T09).
- D2: Terminal input obeys the rules of DLV-13 to DLV-22, DLV-42 and DLV-45 to DLV-48 (M3-S5-T01, M3-S5-T04, M3-S5-T04b, M3-S5-T04c, M3-S5-T05, M3-S5-T06, M3-S5-T06b, M3-S5-T06c, M3-S5-T06d, M3-S5-T11).
- D3: The message queue keeps its order across a restart and delivers when the agent is idle (M3-S5-T07, M3-S5-T07b, M3-S5-T08, M3-S5-T10, M3-S5-T12).
- D4: Quoted text from outside is marked as data and has no control characters (M3-S5-T13).
- D5: `mindhead` sends a message and shows and changes the queue (M3-S5-T01c, M3-S5-T14, M3-S5-T14b).

## Tasks

### M3-S5-T01 Send one text to an idle agent

- Size: medium
- Depends on: none
- Implements: DLV-13
- Secondary: LNK-22
- Read: docs/specs/agents/delivery.md section 4 "The harness and its terminal"; docs/specs/interfaces/link-messages.md section 4, row `agent.tell`, and requirement LNK-22
- Files: create `src/shared/delivery.ts`; change `src/shared/link/catalog.ts`; create `src/supervisor/delivery/deliver.ts`; create `src/supervisor/delivery/deliver.test.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/main.ts`
- Gives:
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string }`
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">> }`
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals): SupervisorPart`
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }`
- Uses:
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType` (M2-S5-T02)
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void; onStart?(events: StateEvents): void }` (M2-S6-T08)
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S4-T02b)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)

**Goal.** The supervisor puts a text into the input field of an idle harness, submits it, and tells how much it wrote.

**Steps**
1. In `src/shared/delivery.ts`, export the types and their `zod` schemas `tellRequestSchema` and `tellAnswerSchema`. In `catalog.ts`, give the entry `agent.tell` these schemas in place of `notReady`. Its limit of 600 seconds is that of the specification.
2. In `terminals.ts`, add the method `write(terminal: string, bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>` to `Terminals`. Its promise ends when the pseudo terminal took all bytes.
3. In `deliver.ts`, export `DeliveryDeps` and `Deliveries`. A test gives its own three functions. If `isReadyForInput(deps.state())` is `false`, `tell` answers `{ status: "refused", written: "none", reason: "not-idle" }`. If `request.terminal` is not `deps.terminalId()`, the reason is `other-terminal`.
4. Else write the text as one bracketed paste: `ESC [ 200 ~`, the text, `ESC [ 201 ~`. Remove each ESC character from the text first, because an end mark in the text ends the paste. After the promise of this write ended, write 0x0D (`Enter`) with a second call.
5. Answer `submitted` with `written: "all"` after the second write. If the first write fails, answer `refused` with `none` and the reason `terminal-closed`. If the second one fails, answer `refused` with `part` and this reason (LNK-22).
6. Export `deliveryPart`. It makes one `Deliveries` with `machine()` and `terminal` of `newest()` of the `AgentRuns`, and with `write` for this terminal. Its `handlers` has `agent.tell`. Without an agent run, `terminalId` gives `undefined`. In `main.ts`, give it to `startSupervisor` in `parts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-13: an automatic delivery to a working agent writes nothing` | `src/supervisor/delivery/deliver.test.ts` | With the state `working`, the answer is `{ status: "refused", written: "none", reason: "not-idle" }`, and `write` was called 0 times. |
| `DLV-13: the text and Enter are two writes` | same | For the text `a` with a line feed and `b`, the first call of `write` has the paste, and the second has only 0x0D. The text `x`, `ESC [ 201 ~`, `y` gives one paste with exactly one `ESC [ 201 ~`, at its end. |
| `LNK-22: the answer tells all, a part or none` | same | With a `write` that accepts all calls, no call, and only the first call, `written` is `all`, `none` and `part`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/supervisor/delivery/deliver.ts` is the only place that writes a message into the agent terminal.
- [ ] The text of a message is in no log.

**Out of scope.** The controller (M3-S5-T01b) and the command line (M3-S5-T01c). The delivery record (M3-S5-T02).

### M3-S5-T01b Send a text from the controller

- Size: medium
- Depends on: M3-S5-T01
- Implements: DLV-1
- Read: docs/specs/interfaces/server-interface.md table 16 row `Delivery` and table 21 row `agent.say`; docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: create `src/shared/api/messages.ts`; create `src/controller/delivery/say.ts`; create `src/controller/delivery/say.test.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery`
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>`
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>`
  - `messageHandlers` in `src/controller/delivery/say.ts`: `messageHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `isAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `isAgentTerminal(terminal: string): boolean` (M3-S3-T02c)

**Goal.** The method `agent.say` sends one text with its own delivery identifier to the agent terminal of a workspace.

**Steps**
1. In `messages.ts`, define `agent.say` with the class `delivery`. Its parameter `force` goes into the field `authorization` of the link request.
2. In `say.ts`, export `agentTerminalId`: the terminal in `terminals()` of `statusOf` for which `isAgentTerminal` is `true` and `state` is `running`. It gives `ABSENT` without one.
3. Export `say`. Without an agent terminal, give `failure("state-not-permitted", "The workspace has no running agent.")`. Else make a delivery identifier with 32 hexadecimal digits, and send one `agent.tell` with `request` of the link of `linkToWorkspace` and the limit `TELL_LIMIT_MS = 30000` (addition to the specification), with `automatic: false`, `recordCheck: true` and `retry: false`.
4. `submitted` gives `{ status: "sent" }`. `refused` gives `{ status: "failed", cause }`, with the cause `The agent is not idle.` for `not-idle`, and `The agent terminal closed.` for `terminal-closed`. `not-known`, and an answer that is lost, give `{ status: "maybe" }`.
5. Export `messageHandlers` and add it to `productHandlers`. A repeat of the call with the same operation identifier gets the stored answer of `runOperation`, and sends nothing a second time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-1: each delivery has its own identifier` | `src/controller/delivery/say.test.ts` | On `startTestController` with a test supervisor, two calls of `say` with the same text give two `agent.tell` with different `deliveryId`, which each match `^[0-9a-f]{32}$`. |
| `DLV-1: a lost answer is maybe and sends nothing again` | same | The test supervisor never answers `agent.tell`. After 30000 ms of the `TestClock`, the result is `{ status: "maybe" }`, and `received()` has one `agent.tell`. |
| `DLV-1: a workspace without an agent gets no request` | same | With only the terminal `shell-1`, `say` gives `failure` with `state-not-permitted`, and `received()` has no `agent.tell`. |

**Acceptance**

```sh
bun test src/controller/delivery/say.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `say` sends exactly one `agent.tell`. A repeat comes only with M3-S5-T09.
- [ ] The text of a message is in no log.

**Out of scope.** The wait in the queue for an agent that works (M3-S5-T10).

### M3-S5-T01c Add the commands send and say

- Size: small
- Depends on: M3-S5-T01b
- Implements: CLI-21
- Secondary: CLI-43
- Read: docs/specs/interfaces/command-line.md table 4 and table 8
- Files: create `src/cli/commands/messages.ts`; create `src/cli/commands/messages.test.ts`; change `src/cli/command.ts`; create `tests/e2e/delivery.test.ts`
- Gives:
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]`
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `messageResult` in `src/cli/output.ts`: `messageResult(delivery: Delivery): CommandResult` (M3-S2-T04)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery` (M3-S5-T01b)

**Goal.** `mindhead send <workspace> "<text>"` gives a text to an idle agent.

**Steps**
1. In `messages.ts`, export `MESSAGE_COMMANDS` with `send <workspace> "<text>" [--force]` and `say <workspace> "<text>"`, and add it to `COMMANDS`. The two commands find the workspace with `selectWorkspace`, call `agent.say` and give the answer to `messageResult`.
2. An empty text is a usage failure. Until M3-S5-T04c, `--force` gives `commandFailure("function-not-available", ...)`.
3. In `delivery.test.ts`, use `forEachTarget("delivery", ...)` with `startServe(target.home)` in `beforeAll`. The workspace `demo` comes from `startScriptedWorkspace` with the prompt `$ echo ready`, and the test waits for `waitForMarker(workspace, 1)` and for `agent.state` as `idle`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-43: a failed delivery has the exit code 1` | `src/cli/commands/messages.test.ts` | With `makeCliBench` and the answer `{ status: "failed", cause: "The agent is not idle." }`, `send demo x` gives `exitCode` 1, and `stderr` has `The agent is not idle.` |
| `CLI-21: send and say put a text into an idle agent` | `tests/e2e/delivery.test.ts` | `send demo "$ echo one"`, `waitForMarker(workspace, 2)`, a wait for `idle`, and `say demo "$ echo two"` each give `exitCode` 0. `waitForMarker(workspace, 3)` gives `success`, and `output()` has `one` and `two`. |

**Acceptance**

```sh
bun test src/cli/commands/messages.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two commands use one function for the call and the result.

**Out of scope.** `say --queue` (M3-S5-T14). `--template` (M5-S10).

### M3-S5-T02 Keep the delivery record in the home volume

- Size: medium
- Depends on: M3-S5-T01
- Implements: DLV-3, DLV-4, DLV-5, DLV-7, DLV-9, DLV-44
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: create `src/supervisor/delivery/record.ts`; create `src/supervisor/delivery/record.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`; change `src/supervisor/main.ts`
- Gives:
  - `DeliveryEntry` in `src/supervisor/delivery/record.ts`: `type DeliveryEntry = { id: string; stage: "attempt" | "submitted"; at: number }`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord }`
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals, record: DeliveryRecord): SupervisorPart`
  - `Saved` in `src/supervisor/delivery/record.ts`: `type Saved = Promise<Outcome<true, "not-saved">>`
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { constructor(path: string, clock: Clock); lost: boolean; load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Saved; submitted(id: string): Saved; restore(id: string): void }`
- Uses:
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals): SupervisorPart` (M3-S5-T01)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)

**Goal.** The supervisor knows after its own restart which deliveries it submitted.

**Steps**
1. In `record.ts`, export `DeliveryEntry` and `DeliveryRecord`. The constructor gets the path of the file, which is `/home/agent/.mindhead/deliveries.json` in the product, and the `Clock`. The file is one JSON list of entries.
2. Each save writes a new file with the mode `0600` in the same directory, calls `fsync`, and renames it. It makes the directory if it is absent. An error gives `not-saved`.
3. `main.ts` makes the record, calls `load` before `startSupervisor` (DLV-5), and gives the record to `deliveryPart`. An absent file is an empty record. A damaged or unreadable file gives `not-readable`: rename it to `deliveries.bad` and start with an empty record that has the mark `lost: true`.
4. With `lost: true`, `tell` answers each request that has `retry: true` and an identifier that `get` does not find with `not-known` and `none`.
5. In `tell`, the sequence is: `get`; an entry `submitted` answers `submitted` and `all` without a write (DLV-7); the check of the state; the paste; `attempt`; 0x0D; `submitted`; the answer.
6. If `attempt` gives `not-saved` and `recordCheck` is `true`, do not write 0x0D, and answer `refused` with `part` and the reason `record-not-saved` (DLV-9). With `recordCheck: false`, continue with the entry in memory.
7. If the terminal refuses 0x0D, call `restore`. It gives the entry in memory its value from before `attempt`, and saves (DLV-4). Answer `refused` with `part`.
8. If `submitted` gives `not-saved` after 0x0D and `recordCheck` is `true`, answer `not-known` with `all` (DLV-44).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-3 DLV-44: the attempt is saved before Enter and the submission before the answer` | `src/supervisor/delivery/deliver.test.ts` | The test function `write` reads the file when it gets 0x0D: `stage` is `attempt`. After `tell` it is `submitted`. |
| `DLV-5 DLV-7: after a restart a repeat confirms without a write` | same | A new `Deliveries` with a new `DeliveryRecord` for the same path gets the same `deliveryId`. The answer is `{ status: "submitted", written: "all" }`, and `write` was called 0 times. |
| `DLV-4: a refused Enter restores the record` | same | `write` refuses 0x0D. The answer has `written: "part"`, `get` gives `found: false`, and the file has no entry with the identifier. |
| `DLV-9: without a saved record there is no Enter` | same | The path is below a file, so that no directory can be made. `tell` with `recordCheck: true` gives the reason `record-not-saved`, and `write` never got 0x0D. With `recordCheck: false`, it gives `submitted`. |
| `DLV-5: a damaged record is kept and is not an empty record` | `src/supervisor/delivery/record.test.ts` | For a file with the text `[{`, `load` gives `failure` with `not-readable`, `deliveries.bad` has exactly this text, and `lost` is `true`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/record.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a message is in the record, only identifiers, stages and times.
- [ ] Each write of the file is complete before the next step of `tell`.

**Common mistakes.** An absent file and a file that cannot be read are two different facts. Only the first one is an empty record.

### M3-S5-T03 Answer a repeated delivery

- Size: medium
- Depends on: M3-S5-T02
- Implements: DLV-6, DLV-8, DLV-41
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: change `src/shared/delivery.ts`; change `src/supervisor/delivery/record.ts`; change `src/supervisor/delivery/record.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`
- Gives:
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string; keep?: string[] }`
  - `KEPT_DELIVERIES` in `src/supervisor/delivery/record.ts`: `const KEPT_DELIVERIES = 500`
  - `DeliveryEntry` in `src/supervisor/delivery/record.ts`: `type DeliveryEntry = { id: string; stage: "attempt" | "submitted"; at: number; earlier?: true }`
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { constructor(path: string, clock: Clock); lost: boolean; load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Saved; submitted(id: string): Saved; restore(id: string): void; prune(keep: ReadonlySet<string>): void }`
- Uses:
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)
  - `Saved` in `src/supervisor/delivery/record.ts`: `type Saved = Promise<Outcome<true, "not-saved">>` (M3-S5-T02)

**Goal.** The supervisor recognizes a repeat, waits for the first request, and says "not known" when it cannot tell what occurred.

**Steps**
1. In `deliver.ts`, keep a map from the delivery identifier to the promise of its active request. A second request with the same identifier returns the answer of this promise (DLV-6). Requests with different identifiers run one after the other.
2. In `record.ts`, `load` gives each entry with the stage `attempt` the mark `earlier: true`: 0x0D was possibly written before the restart. `attempt` of the present process has no such mark.
3. `tell` answers a request whose entry has `earlier: true` with `not-known` and `part`, without a write (DLV-41).
4. In `src/shared/delivery.ts`, add the optional field `keep` to `TellRequest`: at most 200 identifiers that the controller can still ask about.
5. In `record.ts`, export `KEPT_DELIVERIES` and `prune`. It keeps each identifier of `keep` and the 500 newest of the others by `at` (DLV-8). `tell` calls it after each submission with the set of the last request that had `keep`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-6: a repeat waits for the first request` | `src/supervisor/delivery/deliver.test.ts` | `write` holds the paste. A second `tell` with the same `deliveryId` has no result until the test lets the paste go. The two answers are equal, and `write` got one paste. |
| `DLV-41: an unconfirmed attempt after a restart is not known` | same | A record file with the entry `{ id: "d1", stage: "attempt", at: 1 }`: a new `Deliveries` answers `d1` with `{ status: "not-known", written: "part" }`, and `write` was called 0 times. |
| `DLV-8: the record keeps asked and new identifiers` | `src/supervisor/delivery/record.test.ts` | After 600 calls of `submitted` and `prune` with the identifier of the first one, the file has 501 entries: this one and the newest 500 others. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/record.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An `attempt` that the present process made and restored is not in the group of DLV-41.
- [ ] The active requests are in memory only.

### M3-S5-T04 Refuse input at a question of the harness

- Size: medium
- Depends on: M3-S5-T03
- Implements: DLV-16, DLV-18, DLV-19
- Secondary: DLV-17
- Read: docs/specs/agents/delivery.md section 4 "The harness and its terminal"
- Files: create `src/supervisor/delivery/input-check.ts`; create `src/supervisor/delivery/input-check.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`
- Gives:
  - `InputRefusal` in `src/supervisor/delivery/input-check.ts`: `type InputRefusal = "prompt-open" | "state-unknown" | "not-idle" | "other-terminal"`
  - `checkInput` in `src/supervisor/delivery/input-check.ts`: `checkInput(state: MachineState, request: { authorization?: string }, terminalId: string): Outcome<true, InputRefusal>`
- Uses:
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)

**Goal.** The supervisor writes a text into the agent terminal at a question, or in an unknown state, only with the input authorization for exactly this terminal.

**Steps**
1. In `input-check.ts`, export `InputRefusal` and the pure function `checkInput`. `terminalId` is the identifier of the present agent terminal. A new agent run always has a new identifier.
2. With `request.authorization`: give `success(true)` if it is equal to `terminalId`, else `failure("other-terminal", "The input authorization is for a different terminal.")`. Do not examine the state.
3. Without it, examine `state.state`: `waiting` gives `failure("prompt-open", "The harness shows a question.")`, and `unknown` gives `failure("state-unknown", "The agent state is not known.")`. Each other state for which `isReadyForInput(state)` is `false` gives `failure("not-idle", "The agent is not idle.")`. Else give `success(true)`.
4. In `Deliveries.tell`, remove the direct call of `isReadyForInput`. Call `checkInput(deps.state(), request, id)` immediately before the write of the paste (DLV-18), where `id` is `deps.terminalId()`. If `id` is `undefined`, or at a `failure`, answer `{ status: "refused", written: "none", reason }` with the reason of the failure, or `not-idle` without a terminal.
5. Call `checkInput` with new values of `deps.state()` and `deps.terminalId()` again after the write of the paste ended and immediately before the write of `Enter` (DLV-19). At a `failure`, do not write `Enter`, call `deps.record.restore(request.deliveryId)`, and answer `{ status: "refused", written: "part", reason }`.
6. Put no `await` between a call of `checkInput` and the call of `deps.write` that follows it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-16: checkInput refuses at a question and in unknown` | `src/supervisor/delivery/input-check.test.ts` | Without an authorization and with the terminal `t1`: the state `waiting` gives `failure` with `prompt-open`, `unknown` gives `state-unknown`, `working` gives `not-idle`, and `idle` with the source `event` gives `success`. |
| `DLV-17: an authorization applies only to its terminal` | same | In the state `waiting`, `{ authorization: "t1" }` with the terminal `t1` gives `success`, and with the terminal `t2` it gives `failure` with `other-terminal`. |
| `DLV-16: a refused request writes no byte` | `src/supervisor/delivery/deliver.test.ts` | A `Deliveries` whose `state()` gives `waiting`: `tell` answers `{ status: "refused", written: "none", reason: "prompt-open" }`, and the test function `write` was called 0 times. |
| `DLV-18: a question before the text stops the text` | same | The test changes the state from `idle` to `waiting` after it made the `Deliveries` and before `tell`. The answer has `written: "none"`, and `write` was called 0 times. The same with `unknown` gives the reason `state-unknown`. |
| `DLV-19: a question after the text stops Enter` | same | The test function `write` sets the state to `waiting` when it gets the paste. The answer is `{ status: "refused", written: "part", reason: "prompt-open" }`, `write` was called 1 time, no written byte is 0x0D, and `record.get` of the identifier gives `found: false`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/input-check.test.ts src/supervisor/delivery/deliver.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `checkInput` runs two times for each delivery that the supervisor submits.
- [ ] `deliver.ts` does not call `isReadyForInput` directly.
- [ ] `input-check.ts` imports nothing that writes or waits.

**Out of scope.** The error for the person (M3-S5-T04b). The option `--force` (M3-S5-T04c). The wait in the queue for a working agent (M3-S5-T10).

**Common mistakes.** Do not read the state one time and keep it in a variable for the two checks: the second check must read a new state. An authorization is the identifier of a terminal, never a Boolean value.

### M3-S5-T04b Give the person the question and apply an authorization to one terminal

- Size: small
- Depends on: M3-S5-T01b, M3-S5-T04
- Implements: DLV-17
- Secondary: DLV-16
- Read: docs/specs/interfaces/server-interface.md section "Types" (the sentence on the parameter `force`) and the table of error codes, row `harness-prompt-open`
- Files: change `src/controller/delivery/say.ts`; change `src/controller/delivery/say.test.ts`
- Gives:
  - `refusalError` in `src/controller/delivery/say.ts`: `refusalError(reason: string, terminalId: string, question: string | undefined): Outcome<never, "harness-prompt-open">`
- Uses:
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `lastAgentStatus` in `src/controller/agent-status/receive.ts`: `lastAgentStatus(workspaceId: string): Found<AgentStatus & { receivedAt: number }>` (M3-S4-T07)
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }` (M3-S5-T01)
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01b)
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>` (M3-S5-T01b)

**Goal.** A person whose text was refused at a question gets the question and the terminal, and an authorization for an ended terminal reaches no supervisor.

**Steps**
1. In `say`, when `authorization` has a value, compare it with `agentTerminalId(controller, workspaceId)` before the link request. If no agent terminal is found or the two differ, send nothing and return `refusalError("other-terminal", authorization, undefined)` (DLV-17).
2. Export `refusalError`. The message is, by `reason`: for `prompt-open` the text `The harness asks: "<question>". Terminal: <terminalId>.`; for `state-unknown` the text `The agent state is not known. Terminal: <terminalId>.`; for `other-terminal` the text `The input authorization is for a terminal that is not the present agent terminal.`
3. The question is text from outside: make it with `stripControlCharacters(outsideText(question, "agent"))`, replace each `"` by `'`, and cut it after 200 characters. Without a question, write `The harness asks a question.` in place of the first sentence.
4. In `say`, when the answer of `agent.tell` is `refused` with the reason `prompt-open`, `state-unknown` or `other-terminal`, return `refusalError` with that reason, the identifier of the agent terminal, and `message` of `lastAgentStatus(workspaceId)` if the status is found.
5. Leave the reason `not-idle` as M3-S5-T01b made it: the `Delivery` has `status: "failed"` and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-17: an authorization for a different terminal sends no request` | `src/controller/delivery/say.test.ts` | With the agent terminal `t2`, `say(controller, id, "y", "t1")` gives `failure` with the reason `harness-prompt-open`, and the recording link got 0 requests `agent.tell`. |
| `DLV-17: an authorization for the present terminal goes to the supervisor` | same | With the agent terminal `t2`, `say(controller, id, "y", "t2")` sends one `agent.tell` with `authorization: "t2"`. |
| `DLV-16: the refusal has the question and the terminal` | same | `refusalError("prompt-open", "t2", "run\u001b[31m \"it\"?")` has the message `The harness asks: "run[31m 'it'?". Terminal: t2.` |
| `DLV-16: an unknown state has its own text` | same | `refusalError("state-unknown", "t2", undefined)` has the message `The agent state is not known. Terminal: t2.` |

**Acceptance**

```sh
bun test src/controller/delivery/say.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the message that the person sent is in no error and in no log.
- [ ] `say.ts` has no second place that makes the error `harness-prompt-open`.

**Out of scope.** The option `--force` of the command line (M3-S5-T04c). The same error for `queue.send` (M3-S5-T10).

### M3-S5-T04c Answer a question of the harness with send --force

- Size: small
- Depends on: M3-S5-T01c, M3-S5-T04b
- Implements: none
- Secondary: DLV-16, DLV-17
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force"; docs/build/conventions.md section 7
- Files: change `src/cli/commands/messages.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `mindhead send` in `src/cli/commands/messages.ts`: `mindhead send <workspace> <text> [--force]`
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery` (M3-S5-T01b)
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]` (M3-S5-T01c)

**Goal.** `mindhead send <workspace> <text> --force` shows the question that the person answers, and sends the text with the identifier of the terminal that the command saw.

**Steps**
1. In the `run` of `send` with `--force`, call the method `state` first and take the workspace from `objects.workspace` with `selectWorkspace`. The agent terminal is the entry of `terminals` with `kind: "agent"` and `running: true`.
2. Without such an entry, call nothing more and fail with the text `The workspace <name> has no running agent.` and the exit code 1.
3. Write one line to standard error before the call: `The harness asks: "<agent.message>"` if `agent.state` is `waiting` and `agent.message` is there, `The agent state is not known.` if `agent.state` is `unknown`, and no line in each other state.
4. Call `agent.say` with `{ id, text, force: <the id of the terminal entry> }`. Remove the failure that M3-S5-T01c gave for `--force`.
5. Without `--force`, call `agent.say` without `force`, as before. The error `harness-prompt-open` goes to standard error in the error form of the command line, with the exit code 1.
6. In the end-to-end test, start a workspace with `startScriptedWorkspace(target, { prompt: "$ !ask go", name: "demo" })` in `forEachTarget("delivery", ...)`, and wait with `waitForText(workspace, "? go [y/n]")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-16: send without --force at a question is refused` | `tests/e2e/delivery.test.ts` | After step 6, `runCli(["send", "demo", "y"], { home: target.home })` has `exitCode` 1, its `stderr` contains `The harness asks: "go"`, and `waitForText(workspace, "answer:", 2000)` gives `failure` with `not_seen`. |
| `DLV-16 DLV-17: send --force answers the question of the harness` | same | After step 6, `runCli(["send", "demo", "y", "--force"], { home: target.home })` has `exitCode` 0 and its `stderr` contains `The harness asks: "go"`. Then `waitForText(workspace, "answer: y")` gives `success`. |

**Acceptance**

```sh
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `--force` sends the identifier of a terminal and not a Boolean value.
- [ ] The command reads `state` only with `--force`.

**Common mistakes.** Do not take the terminal identifier from an earlier call or from a file: read `state` in the same run of the command, so that a new agent run gives a refusal and not an answer to a different question.

### M3-S5-T05 Find the previous text in the input field

- Size: medium
- Depends on: M3-S5-T04
- Implements: DLV-20, DLV-21, DLV-22, DLV-42
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries", last paragraph
- Files: create `src/supervisor/delivery/input-field.ts`; create `src/supervisor/delivery/input-field.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`; change `src/supervisor/terminals.ts`
- Gives:
  - `FieldContent` in `src/supervisor/delivery/input-field.ts`: `type FieldContent = { kind: "text"; text: string } | { kind: "not-known"; cause: string }`
  - `previousText` in `src/supervisor/delivery/input-field.ts`: `previousText(field: FieldContent, text: string): "present" | "absent" | "not-known"`
  - `ScreenField` in `src/supervisor/agent-status/generic.ts`: `type ScreenField = { lines: { text: string; wrapped: boolean }[] } | { lost: true }`
  - `readGenericField` in `src/supervisor/agent-status/generic.ts`: `readGenericField(field: ScreenField): FieldContent`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord; field(): FieldContent }`
- Uses:
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals, record: DeliveryRecord): SupervisorPart` (M3-S5-T02)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { constructor(path: string, clock: Clock); lost: boolean; load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Saved; submitted(id: string): Saved; restore(id: string): void; prune(keep: ReadonlySet<string>): void }` (M3-S5-T03)

**Goal.** A retry sends only `Enter` if the text is still in the input field, and nothing if the supervisor cannot tell.

**Steps**
1. In `input-field.ts`, export `FieldContent` and `previousText`. A field with the text `""` is `absent`. The same text is `present`; remove white space at the end of each line, and make each CRLF one line feed, in the two texts before the comparison. Each other field is `not-known`.
2. In `terminals.ts`, register a handler for OSC 133 in the headless terminal. The sequence `ESC ] 133 ; B BEL` sets a marker at the present position, which moves with its line. Add `inputField(terminal): ScreenField`: the text from the last marker to the cursor, one entry for each screen line with its wrap flag. Without a marker, or if its line left the buffer, give `lost`.
3. In `generic.ts`, export `ScreenField` and `readGenericField`. It joins each line with the next one if this one is `wrapped`, so that a long line is one line. `lost`, and a text of the form `[Pasted <n> characters]`, give `not-known`.
4. In `deliveryPart`, `field` gives `readGenericField(inputField(<terminal>))` for `statusInterface: "generic"`. For each other harness it gives `not-known` until its adapter exists.
5. In `tell`, for `retry: true` without an entry `submitted`, read `deps.field()` after the check of the state. `present` writes only 0x0D (DLV-20). `absent` writes the paste and 0x0D (DLV-21).
6. `not-known` without an `authorization` writes nothing and answers `not-known` with `part` (DLV-22). With an `authorization`, write the paste and 0x0D, because the person looked at the terminal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-20: a text that is still in the field needs only Enter` | `src/supervisor/delivery/deliver.test.ts` | A state `waiting` stops the first `tell` after the paste. Then the state is `idle` and `field()` gives the text. `tell` with `retry: true` calls `write` one time, with only 0x0D. |
| `DLV-21 DLV-42: a copy in old output is not the input field` | same | `field()` gives `{ kind: "text", text: "" }`, and the same text is in an earlier line of the screen. `tell` with `retry: true` writes one paste and one 0x0D. |
| `DLV-22: a field that cannot be read gets no input` | same | `readGenericField` of `[Pasted 1200 characters]` gives `not-known`. `tell` with `retry: true` then answers `{ status: "not-known", written: "part" }`, and `write` was called 0 times. |
| `DLV-42: only the text after the mark counts` | `src/supervisor/delivery/input-field.test.ts` | A `Terminals` with 20 columns, whose program prints two lines with the text, then the marker, then 50 characters: `readGenericField(inputField(...))` gives exactly these 50 characters. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/input-field.test.ts
bun run check
```

Expected: `16 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No search in the full screen or in the scroll buffer decides about the previous text.
- [ ] A field with a different text is never submitted.

**Common mistakes.** A draft of a person in the field is not the previous text and not an empty field. It gives `not-known`.

### M3-S5-T06 Wait for a draft, the task prompt and a usage limit

- Size: medium
- Depends on: M3-S5-T05
- Implements: DLV-14
- Read: docs/specs/agents/delivery.md section 4 "Delivery order and delays"; docs/specs/workspaces/lifecycle.md section 4.6
- Files: create `src/supervisor/delivery/delays.ts`; create `src/supervisor/delivery/delays.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/others.ts`; change `src/supervisor/others.test.ts`; change `src/supervisor/main.ts`
- Gives:
  - `DRAFT_LIMIT_MS` in `src/supervisor/delivery/delays.ts`: `const DRAFT_LIMIT_MS = 180000`
  - `TerminalDrafts` in `src/supervisor/delivery/delays.ts`: `class TerminalDrafts { input(terminal: string, bytes: Uint8Array, at: number): void; output(terminal: string, at: number): void; submitted(terminal: string): void; draftOf(terminal: string): { draft: boolean; lastActivityAt?: number } }`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord; field(): FieldContent; drafts: TerminalDrafts; clock: Clock }`
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals, record: DeliveryRecord, drafts: TerminalDrafts, clock: Clock): SupervisorPart`
  - `othersPart` in `src/supervisor/others.ts`: `othersPart(agentPid: () => number | undefined, drafts: () => string[]): SupervisorPart`
  - `listDrafts` in `src/supervisor/others.ts`: `listDrafts(drafts: TerminalDrafts, terminals: readonly string[]): string[]`
- Uses:
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals, record: DeliveryRecord): SupervisorPart` (M3-S5-T02)
  - `othersPart` in `src/supervisor/others.ts`: `othersPart(agentPid: () => number | undefined): SupervisorPart` (M3-S2-T10b)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { constructor(path: string, clock: Clock); lost: boolean; load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Saved; submitted(id: string): Saved; restore(id: string): void; prune(keep: ReadonlySet<string>): void }` (M3-S5-T03)
  - `checkInput` in `src/supervisor/delivery/input-check.ts`: `checkInput(state: MachineState, request: { authorization?: string }, terminalId: string): Outcome<true, InputRefusal>` (M3-S5-T04)
  - `FieldContent` in `src/supervisor/delivery/input-field.ts`: `type FieldContent = { kind: "text"; text: string } | { kind: "not-known"; cause: string }` (M3-S5-T05)

**Goal.** An automatic delivery does not disturb a person who types.

**Steps**
1. In `delays.ts`, export `DRAFT_LIMIT_MS` (DLV-14) and `TerminalDrafts`. `input` gets each input of a client. A printed character and a paste make a draft. 0x0D, 0x03 and `submitted` end it. `output` and `input` set `lastActivityAt`.
2. In `main.ts`, make one `TerminalDrafts` and give it to `deliveryPart`, `othersPart` and `Terminals` (optional dependency `drafts`). In `terminals.ts`, call `input` for each input frame of a client and `output` for each output. The writes of `Deliveries` are not inputs of a client.
3. In `tell`, for `automatic: true`: if there is a draft and `lastActivityAt` is less than `DRAFT_LIMIT_MS` ago, answer `refused` with `none` and the reason `draft`. Do this check before the check of `checkInput`.
4. If `field()` gives a text that is not empty and that is not the text of this request, this is also a draft, because an earlier link can have typed it.
5. A request with `automatic: false` does not wait for a draft.
6. In `others.ts`, export `listDrafts`, and fill `drafts` of the answer of `others` with it: the identifier of each terminal with a draft. The controller shows this list with M3-S5-T06c.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-14: a recent draft delays automatic delivery` | `src/supervisor/delivery/delays.test.ts` | The input `abc` at 0. `tell` with `automatic: true` at 179999 ms gives the reason `draft` and `write` was called 0 times. At 180000 ms it gives `submitted`. |
| `DLV-14: Enter ends a draft` | same | The input `abc` and 0x0D gives `draft: false`. The same with 0x03. A paste of `x` gives `draft: true`. |
| `DLV-14: a person does not wait for a draft` | same | With a draft at 0, `tell` with `automatic: false` at 1 ms gives `submitted`. |
| `DLV-14: the answer of others has the draft` | `src/supervisor/others.test.ts` | `listDrafts` for `agent-1` with a draft and `shell-1` without one gives `["agent-1"]`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/delays.test.ts src/supervisor/others.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The times come from the `Clock` of the supervisor.

**Out of scope.** The task prompt (M3-S5-T06b). The usage limit (M3-S5-T06d).

### M3-S5-T06b Type the task prompt before other messages

- Size: medium
- Depends on: M3-S5-T06
- Implements: DLV-15
- Read: docs/specs/agents/delivery.md section 4 "The harness and its terminal"; docs/specs/workspaces/lifecycle.md section 4.6; docs/specs/interfaces/link-messages.md row `told`
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/delivery/task-prompt.ts`; create `src/supervisor/delivery/task-prompt.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/agent-status/agent-run.ts`
- Gives:
  - `TaskPromptDeps` in `src/supervisor/delivery/task-prompt.ts`: `type TaskPromptDeps = { deliveries: Deliveries; clock: Clock; onTold(terminal: string, deliveryId: string): void }`
  - `TypedPrompt` in `src/supervisor/delivery/task-prompt.ts`: `type TypedPrompt = { deliveryId: string; text: string }`
  - `TaskPrompt` in `src/supervisor/delivery/task-prompt.ts`: `class TaskPrompt { constructor(deps: TaskPromptDeps); expect(terminal: string, typed: TypedPrompt, structured: boolean): void; stateChanged(state: MachineState): void; outputSeen(): void; ended(): void; waiting(): string | undefined }`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord; field(): FieldContent; drafts: TerminalDrafts; clock: Clock; taskPrompt(): string | undefined }`
  - `AgentOpenParams` in `src/supervisor/agent-status/agent-run.ts`: `type AgentOpenParams = { terminal: string; statusInterface?: string; statusTested?: boolean; typed?: { deliveryId: string; text: string } }`
  - `AgentRuns.onOutput` in `src/supervisor/agent-status/agent-run.ts`: `onOutput(listener: () => void): () => void`
- Uses:
  - `deliveryPart` in `src/supervisor/delivery/deliver.ts`: `deliveryPart(runs: AgentRuns, terminals: Terminals, record: DeliveryRecord, drafts: TerminalDrafts, clock: Clock): SupervisorPart` (M3-S5-T06)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `stateEventSchema` in `src/shared/link/state-event.ts`: `const stateEventSchema: z.ZodType<StateEventData>` (M2-S6-T08)
  - `AgentRuns` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRuns { constructor(deps: { clock: Clock; ids: IdSource }); open(params: AgentOpenParams, view: { screen(): string[]; lastInputAt(): number | undefined }): OpenedRun; newest(): AgentRun | undefined; onChange(listener: (run: AgentRun, params: AgentOpenParams) => void): () => void }` (M3-S4-T02b)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)

**Goal.** For a harness that takes its prompt through the terminal, the supervisor types the task prompt first and tells the controller.

**Steps**
1. In `catalog.ts`, add the optional field `typed: { deliveryId: string; text: string }` to the parameters of `term.open`, and give the event `told` the schema `stateEventSchema`. The field is an addition to the specification. In `agent-run.ts`, add `typed` to `AgentOpenParams`, and `onOutput` to `AgentRuns`: it calls the listener after each output of the newest run.
2. In `task-prompt.ts`, export `TaskPrompt`. It keeps `typed` of the newest agent terminal until its delivery is `submitted`.
3. `deliveryPart` makes one `TaskPrompt`. With `onChange` of `AgentRuns`, it calls `expect` for a new run that has `typed`, and `stateChanged` after each change; the state `exited` calls `ended`. When `isReadyForInput` gives `true` for this state, call `tell` one time with the text, `automatic: true`, `recordCheck: false`, `retry: false` and the `deliveryId` of `typed`.
4. After `submitted`, call `onTold`: `deliveryPart` sends the event `told` with `announce` of the `StateEvents` and the items `terminal` and `deliveryId`. After `refused` with `none`, wait for the next change of the state or 3000 ms on the `Clock`, and try again with `retry: true`. After `not-known`, or `refused` with `part`, do not write again: call `onTold` too, because the text is possibly there.
5. Add `taskPrompt(): string | undefined` to `DeliveryDeps`; `deliveryPart` gives `waiting()`, which is the `deliveryId` of the text that waits. `tell` answers each request with a different `deliveryId` with `refused`, `none` and the reason `task-prompt` (DLV-15). The end of the agent process removes the text that waits.
6. With `structured: false` (`statusInterface` is absent), the agent is never ready. Then type the text after the first output of the program and 1000 ms without output, with the identifier of the terminal as `authorization`: the person started this harness with this prompt.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-15: other messages wait for the task prompt` | `src/supervisor/delivery/task-prompt.test.ts` | After `expect` with the identifier `p1` and `structured: true`, `tell` with `d1` gives the reason `task-prompt`. After `stateChanged` with `idle` and `onTold`, the same request gives `submitted`. |
| `DLV-15: the task prompt is typed one time` | same | Three changes to `idle` after `expect` give one paste with the text and one call of `onTold` with `p1`. |
| `DLV-15: an uncertain write is not repeated` | same | `write` refuses 0x0D. `onTold` was called 1 time, and the next change to `idle` writes nothing. |

**Acceptance**

```sh
bun test src/supervisor/delivery/task-prompt.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The task prompt goes into the terminal at most one time.

**Out of scope.** The controller part (M3-S5-T06c).

### M3-S5-T06c Give the typed task prompt from the controller

- Size: medium
- Depends on: M3-S5-T06b
- Implements: none
- Secondary: DLV-14, DLV-15
- Read: docs/specs/workspaces/lifecycle.md section 4.6; docs/specs/interfaces/link-messages.md row `told`
- Files: change `src/controller/lifecycle/agent-start.ts`; change `src/controller/lifecycle/agent-start.test.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/link/event-text.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`
- Gives:
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: AgentContext, commands: AgentCommands, argv: string[], options?: { operation?: string; typed?: { text: string; deliveryId: string } }): Promise<Outcome<{ runId: string }>>`
  - `StatusEvent` in `src/shared/link/event-text.ts`: `type StatusEvent = { name: "agent" | "turn" | "told" | "terminals" | "ports" | "changes"; removed: string[]; set: Record<string, string | number | boolean | OutsideText> }`
- Uses:
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `isAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `isAgentTerminal(terminal: string): boolean` (M3-S3-T02c)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `decideAgentStart` in `src/controller/lifecycle/lost-answer.ts`: `decideAgentStart(input: { mark: "none" | "asked" | "started"; storedInstance: string | undefined; instance: string; agentTerminal: boolean; promptTyped: boolean }): AgentStartDecision` (M2-S7-T13)
  - `processesThatEnd` in `src/controller/lifecycle/restart.ts`: `processesThatEnd(link: WorkspaceLink): Promise<Outcome<string[]>>` (M3-S2-T10)
  - `withSetupNotice` in `src/controller/lifecycle/agent-start.ts`: `withSetupNotice(taskPrompt: string, notice: string | undefined): string` (M3-S3-T03b)
  - `launchAgent` in `src/controller/harnesses/start-agent.ts`: `launchAgent(controller: Controller, workspaceId: string, options: { prompt?: string; resume: boolean; operation: string }): Promise<Outcome<{ terminal: string }, "not_running" | "agent_runs" | "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: AgentContext, commands: AgentCommands, argv: string[], options?: { operation?: string }): Promise<Outcome<{ runId: string }>>` (M3-S3-T09)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: AgentContext, commands: AgentCommands): Promise<Outcome<{ runId: string }>>` (M3-S3-T09)

**Goal.** The controller sends the task prompt of the route `terminal` and stores that the agent got it. The effect of a restart names the drafts.

**Steps**
1. Add the option `typed` to `openAgentTerminal`, which sends it in `term.open`. `runAgentStep` gives it for `promptRoute: "terminal"` and the command `first`, with the prompt after `withSetupNotice`. The `deliveryId` is the first 32 hexadecimal digits of the SHA-256 of `task-<workspace identifier>`. A repeat thus has the same identifier.
2. In `event-text.ts`, add `told` to the names of `StatusEvent`. In `start-controller.ts`, a listener of `onStateEvent` for `told` reads the item `terminal`. If `isAgentTerminal` is `true` for it, `updateWorkspace` sets `lifecycle.promptTyped` to `true` in the record of the workspace that the listener gets. `decideAgentStart` already reads it.
3. In `startAgent`, for `promptRoute: "terminal"`, send the `prompt` of its options in the same field, with a new `deliveryId`. The other routes do not change.
4. In `calls.ts`, add one item `{ kind: "draft", id: <terminal>, name: "a draft in <terminal>", action: "delete" }` for each entry of `drafts` in the answer of `others` to the effect of `workspace.renew`. `processesThatEnd` keeps its result; read `drafts` with `requestRead` of the same method.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-15: a typed task prompt goes with the start of the terminal` | `src/controller/lifecycle/agent-start.test.ts` | For `promptRoute: "terminal"` and the prompt `--x`, `term.open` has `typed.text` `--x`, and no entry of `argv` contains it. A repeat of the start has the same `typed.deliveryId`. |
| `DLV-15: the event told is stored` | `src/controller/lifecycle/agent-start.test.ts` | On `startTestController`, the test supervisor sends the event `told` with the terminal `agent`. The record has `lifecycle.promptTyped: true`. `decideAgentStart` with this value and the mark `started` gives `resume_then_lost_text`. |
| `DLV-14: the effect of a restart has the draft` | `src/controller/lifecycle/calls.test.ts` | The test supervisor answers `others` with `drafts: ["agent-1"]`. `effect.get` of `workspace.renew` has an item with `kind: "draft"` and `id: "agent-1"`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/agent-start.test.ts src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `26 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The event `told` of a different workspace changes nothing: the workspace is that of the link.

**Out of scope.** The harnesses with this route (M3-S6, M5-S7).

### M3-S5-T06d Accept one delivery after a usage limit

- Size: medium
- Depends on: M3-S5-T06c
- Implements: DLV-45
- Read: docs/specs/agents/delivery.md section 4 "Delivery order and delays", last paragraph
- Files: change `src/shared/delivery.ts`; change `src/supervisor/delivery/input-check.ts`; change `src/supervisor/delivery/input-check.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`
- Gives:
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string; keep?: string[]; limitTry?: boolean }`
  - `checkInput` in `src/supervisor/delivery/input-check.ts`: `checkInput(state: MachineState, request: { authorization?: string; automatic?: boolean; limitTry?: boolean }, terminalId: string, limitUsed?: boolean): Outcome<true, InputRefusal>`
- Uses:
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)
  - `InputRefusal` in `src/supervisor/delivery/input-check.ts`: `type InputRefusal = "prompt-open" | "state-unknown" | "not-idle" | "other-terminal"` (M3-S5-T04)

**Goal.** One delivery can start the next turn of an agent in the state `limited`.

**Steps**
1. In `src/shared/delivery.ts`, add the optional field `limitTry: boolean` to `TellRequest`.
2. In `input-check.ts`, `checkInput` gives `success(true)` in the state `limited` if `limitTry` and `automatic` are `true` and the new parameter `limitUsed` is `false`. Each other request in `limited` keeps `not-idle`.
3. `Deliveries` keeps the value `since` of the period `limited` in which it submitted a `limitTry`. A second one with the same `since` has `limitUsed: true`.
4. All other checks stay: the draft, the task prompt, and the second `checkInput` before 0x0D.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-45: one delivery is accepted in the state limited` | `src/supervisor/delivery/deliver.test.ts` | In `limited` with `since: 5`: `tell` without `limitTry` gives `not-idle`. With it, the first gives `submitted`, and the second gives `not-idle`. With `since: 9`, one more gives `submitted`. |
| `DLV-45: a question stops a limit try` | `src/supervisor/delivery/input-check.test.ts` | In `waiting`, a request with `limitTry: true` gives `failure` with `prompt-open`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/input-check.test.ts
bun run check
```

Expected: `19 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor does not guess the end of a limit from the screen. The controller decides it.

**Out of scope.** The provider status and the limit tries (M5-S6).

### M3-S5-T07 Keep the message queue in the store

- Size: medium
- Depends on: M3-S5-T01b
- Implements: DLV-2, DLV-23, DLV-24, DLV-49
- Read: docs/specs/interfaces/data-model.md table 4 rows "Queue entry" and "Queue status"; docs/specs/agents/delivery.md requirements DLV-23, DLV-24 and DLV-49
- Files: change `src/shared/records/messages.ts`; create `src/controller/delivery/queue.ts`; create `src/controller/delivery/queue.test.ts`
- Gives:
  - `QueueEntryRecord` in `src/shared/records/messages.ts`: `type QueueEntryRecord = { workspaceId: string; id: string; text: string; source: RecordActor; position: number; at: number; sendNow: boolean; sendNowAt?: number; deliveryId?: string; deliveryStatus: "waits" | "maybe"; cause?: string }`
  - `queueStatusKind` in `src/shared/records/messages.ts`: `const queueStatusKind: RecordKind<{ workspaceId: string; paused: boolean; revision: number; lastSubmitAt?: number; active?: { entryId?: string; group?: string; deliveryId: string } }>`
  - `QUEUE_LIMIT` in `src/controller/delivery/queue.ts`: `const QUEUE_LIMIT = 100`
  - `MESSAGE_LIMIT` in `src/controller/delivery/queue.ts`: `const MESSAGE_LIMIT = 100000`
  - `StoredEntry` in `src/controller/delivery/queue.ts`: `type StoredEntry = { id: string; workspaceId: string; text: string; position: number; time: number; sendNow: boolean; sendNowAt?: number; deliveryId: string; deliveryStatus: "waits" | "maybe"; cause?: string }`
  - `QueueRefusal` in `src/controller/delivery/queue.ts`: `type QueueRefusal = "resource-limit" | "parameter-not-valid" | "revision-old" | "state-not-permitted" | "object-not-known"`
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals`
  - `QueueChanges` in `src/controller/delivery/queue.ts`: `interface QueueChanges { add(workspaceId: string, text: string): Q<StoredEntry>; update(id: string, revision: number, text: string): Q<StoredEntry>; move(id: string, to: number, revision: number): Q<string[]>; pause(workspaceId: string, paused: boolean): Q<null> }`
  - `QueueRemovals` in `src/controller/delivery/queue.ts`: `interface QueueRemovals { remove(id: string, revision: number): Q<TakenOut>; clear(workspaceId: string, revision: number): Q<TakenOut>; putBack(workspaceId: string, taken: TakenOut): Q<string[]> }`
  - `Q` in `src/controller/delivery/queue.ts`: `type Q<T> = Promise<Outcome<T, QueueRefusal>>`
  - `TakenOut` in `src/controller/delivery/queue.ts`: `type TakenOut = { items: StoredEntry[]; order: string[] }`
- Uses:
  - `newLongId` in `src/shared/records/identifiers.ts`: `newLongId(ids: IdSource): string` (M0-S3-T01)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `queueEntryKind` in `src/shared/records/messages.ts`: `const queueEntryKind: RecordKind<QueueEntryRecord>` (M0-S3-T06b)
  - `queueStatusKind` in `src/shared/records/messages.ts`: `const queueStatusKind: RecordKind<{ workspaceId: string; paused: boolean }>` (M0-S3-T06b)
  - `QueueEntryRecord` in `src/shared/records/messages.ts`: `type QueueEntryRecord = { workspaceId: string; id: string; text: string; source: RecordActor; position: number; at: number; sendNow: boolean; deliveryId?: string; deliveryStatus: string }` (M0-S3-T06b)
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)

**Goal.** The messages of a person for an agent are in the store in their sequence, with fixed limits.

**Steps**
1. In `messages.ts` of the records, add the new fields of Gives to `QueueEntryRecord` and `queueStatusKind`, with their schemas. They are an addition to the specification. `revision` is 0 without a record. `time` of a `StoredEntry` is `at` of the record, and `source` is `{ kind: "person" }`.
2. In `queue.ts`, export `MessageQueue`, which implements `QueueChanges` and `QueueRemovals`. Each function changes its records of `queueEntryKind` and `queueStatusKind` in one `Store.transact`, increases `revision` by 1, and calls the listeners after the transaction.
3. `add` puts the entry after all others of the workspace, with positions from 1, a new identifier of `newLongId` and a new `deliveryId` with 32 hexadecimal digits. An empty text gives `parameter-not-valid`.
4. With 100 entries, `add` gives `resource-limit` and `The message queue has its limit of 100 messages.` In `add` and `update`, a text above 100000 code points gives `resource-limit` and `The message has more than 100000 characters.` (DLV-49).
5. `update`, `move`, `remove` and `clear` with a `revision` that is not the present one give `revision-old` and change nothing.
6. `update` gives the entry a new `deliveryId` (DLV-2), removes `cause` and sets `waits`. An entry that is in `active` of the queue status gives `state-not-permitted`, also in `move`, `remove` and `clear`.
7. `move` puts the entry at the position `to` (from 1) and writes all positions again. An entry with `sendNow` stays before the entries without it. `remove` and `clear` return the entries and the old sequence of the identifiers. `putBack` restores them at their old places, and entries that came later stay after them.
8. `pause` stores the pause in the queue status.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-23 DLV-24: the entries keep their sequence after a restart` | `src/controller/delivery/queue.test.ts` | `add` of `a` and `b`, then `close()` and a new store on the same directory: `list` gives `a`, `b` with the positions 1 and 2. |
| `DLV-23 DLV-49: message 101 and a text above 100000 characters are refused with the limit` | same | 100 entries, one with 100000 characters, give `success`. The next gives `resource-limit` with `100 messages`. After a `remove`, a text of 100001 characters gives `resource-limit` with `100000 characters`, and `list` has 99 entries. |
| `DLV-2: a changed text gets a new delivery identifier` | same | After `update` of the first of two entries, its `deliveryId` is different, and that of the second is equal to the one before. |
| `DLV-24: an old revision changes nothing` | same | At the revision 4, `remove` with 4 gives `success`. `move` with 4 then gives `revision-old`, and `list` is equal to the list before. |
| `DLV-24: deleted entries go back to their places` | same | For `a`, `b`, `c`: `remove` of `b`, `add` of `d` and `putBack` give `a`, `b`, `c`, `d`. |

**Acceptance**

```sh
bun test src/controller/delivery/queue.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A position is never the identity of an entry.
- [ ] A refused message is not cut and not stored.

**Out of scope.** The methods (M3-S5-T07b). Send now (M3-S5-T10). The delivery (M3-S5-T08).

### M3-S5-T07b Give the message queue to the clients

- Size: medium
- Depends on: M3-S5-T07
- Implements: none
- Secondary: DLV-23, DLV-24
- Read: docs/specs/interfaces/server-interface.md table 9 rows `queue.*`, table 16 rows `QueueEntry` and `TakenOut`, and table 21; docs/build/conventions.md section 10.4
- Files: create `src/shared/api/queue.ts`; create `src/controller/delivery/queue-calls.ts`; create `src/controller/delivery/queue-calls.test.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `QueueEntry` in `src/shared/api/queue.ts`: `type QueueEntry = { id: string; workspaceId: string; text: string; position: number; at: number; by: string; revision: number; status: string; cause?: string }`
  - `queue.list` in `src/shared/api/queue.ts`: `queue.list({ workspaceId: string }): { revision: number; paused: boolean; entries: QueueEntry[] }`
  - `queue.add` in `src/shared/api/queue.ts`: `queue.add({ workspaceId: string; text: string }): QueueEntry`
  - `queue.update` in `src/shared/api/queue.ts`: `queue.update({ id: string; workspaceId?: string; revision: number; text: string }): QueueEntry`
  - `queue.move` in `src/shared/api/queue.ts`: `queue.move({ id: string; workspaceId?: string; to: number; revision: number }): { order: string[] }`
  - `queue.delete` in `src/shared/api/queue.ts`: `queue.delete({ id: string; workspaceId?: string; revision: number }): { items: QueueEntry[]; order: string[] }`
  - `queue.clear` in `src/shared/api/queue.ts`: `queue.clear({ workspaceId: string; revision: number }): { items: QueueEntry[]; order: string[] }`
  - `queue.pause` in `src/shared/api/queue.ts`: `queue.pause({ workspaceId: string; paused: boolean }): null`
  - `queue.send` in `src/shared/api/queue.ts`: `queue.send({ workspaceId: string; id?: string; text?: string; force?: string }): Delivery`
  - `queueHandlers` in `src/controller/delivery/queue-calls.ts`: `queueHandlers(controller: Controller): Map<string, Handler>`
  - `isHeld` in `src/controller/delivery/queue-calls.ts`: `isHeld(controller: Controller, entryId: string): boolean`
  - `Controller.queue` in `src/controller/components/start-controller.ts`: `controller.queue: MessageQueue`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `QueueRefusal` in `src/controller/delivery/queue.ts`: `type QueueRefusal = "resource-limit" | "parameter-not-valid" | "revision-old" | "state-not-permitted" | "object-not-known"` (M3-S5-T07)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `QueueChanges` in `src/controller/delivery/queue.ts`: `interface QueueChanges { add(workspaceId: string, text: string): Q<StoredEntry>; update(id: string, revision: number, text: string): Q<StoredEntry>; move(id: string, to: number, revision: number): Q<string[]>; pause(workspaceId: string, paused: boolean): Q<null> }` (M3-S5-T07)
  - `QueueRemovals` in `src/controller/delivery/queue.ts`: `interface QueueRemovals { remove(id: string, revision: number): Q<TakenOut>; clear(workspaceId: string, revision: number): Q<TakenOut>; putBack(workspaceId: string, taken: TakenOut): Q<string[]> }` (M3-S5-T07)

**Goal.** A client reads and changes the message queue of a workspace through the server interface.

**Steps**
1. In `src/shared/api/queue.ts`, define the methods of Gives, and also `queue.hold({ id: string; on: boolean }): null` and `queue.putBack({ workspaceId: string; items: QueueEntry[]; order: string[] }): { order: string[] }`. The class of `queue.send` is `delivery`, and that of the others is `record`. `queue.send` gives `function-not-available` until M3-S5-T10.
2. Define `queue.list` (class `read`). It is an addition to the specification, because a client needs the revision with the positions. The `revision` of a `QueueEntry` is that of its queue.
3. In `start-controller.ts`, make one `MessageQueue` for the controller as the field `queue`. In `queue-calls.ts`, export `queueHandlers` and `queueEntryObject`, and add the handlers to `productHandlers`. Each reason of `QueueRefusal` is an error code already. `status` of a `QueueEntry` is `waits`, `maybe` or `held`, and `by` is `person`.
4. `queue.hold` keeps an entry from automatic delivery while a client edits it. The hold is in memory, belongs to the `client` of the call, and ends after 300000 ms on the `Clock` or with `on: false`. This time is an addition to the specification. Export `isHeld` for the scheduler.
5. Add the list `queueEntry` to `objects` of `state`, sorted by the workspace and the position. Add `queues` with one entry `{ workspaceId, paused, revision }` for each queue status.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-24: the state has the entries in their sequence` | `src/controller/delivery/queue-calls.test.ts` | After `queue.add` of `a` and `b` and `queue.move` of `b` to 1, `objects.queueEntry` has `b`, `a` with the positions 1 and 2, and `queue.list` gives the same sequence and `revision: 3`. |
| `DLV-23: an old revision has its error code` | same | `queue.delete` with the revision 0 after two calls of `queue.add` gives `failure` with `revision-old`, and `queue.list` has two entries. |
| `DLV-24: a hold ends by itself` | same | After `queue.hold` with `on: true`, `isHeld` is `true` at 299999 ms of the `TestClock` and `false` at 300000 ms. |

**Acceptance**

```sh
bun test src/controller/delivery/queue-calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A position is never the identity of an entry.

**Out of scope.** The delivery (M3-S5-T08).

### M3-S5-T08 Deliver the queue when the agent is idle

- Size: medium
- Depends on: M3-S5-T01c, M3-S5-T06d, M3-S5-T07b
- Implements: DLV-27, DLV-31, DLV-32, DLV-33, DLV-34
- Secondary: DLV-45
- Read: docs/specs/agents/delivery.md section 4 "Delivery order and delays"
- Files: create `src/controller/delivery/scheduler.ts`; create `src/controller/delivery/scheduler.test.ts`; change `src/controller/delivery/queue.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `IDLE_WAIT_MS` in `src/controller/delivery/scheduler.ts`: `const IDLE_WAIT_MS = 3000`
  - `AFTER_SUBMIT_WAIT_MS` in `src/controller/delivery/scheduler.ts`: `const AFTER_SUBMIT_WAIT_MS = 120000`
  - `DeliveryFacts` in `src/controller/delivery/scheduler.ts`: `type DeliveryFacts = { state: AgentState; structured: boolean; idleSince?: number; active: boolean; lastSubmitAt?: number; turnSinceSubmit: boolean; paused: boolean; limitEnded: boolean }`
  - `isEligible` in `src/controller/delivery/scheduler.ts`: `isEligible(facts: DeliveryFacts, now: number): { ok: true; limitTry: boolean } | { ok: false; cause: string; again?: number }`
  - `LimitInfo` in `src/controller/delivery/scheduler.ts`: `interface LimitInfo { ended(workspaceId: string): boolean }`
  - `DeliveryScheduler` in `src/controller/delivery/scheduler.ts`: `class DeliveryScheduler { constructor(controller: Controller, limits: LimitInfo); start(): void; stop(): void; examine(workspaceId: string): Promise<void> }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)
  - `subscribe` in `src/controller/agent-status/receive.ts`: `subscribe(listener: (workspaceId: string, status: ReceivedStatus) => void): () => void` (M3-S4-T07)
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string; keep?: string[]; limitTry?: boolean }` (M3-S5-T06d)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `isHeld` in `src/controller/delivery/queue-calls.ts`: `isHeld(controller: Controller, entryId: string): boolean` (M3-S5-T07b)
  - `queue.list` in `src/shared/api/queue.ts`: `queue.list({ workspaceId: string }): { revision: number; paused: boolean; entries: QueueEntry[] }` (M3-S5-T07b)
  - `queue.add` in `src/shared/api/queue.ts`: `queue.add({ workspaceId: string; text: string }): QueueEntry` (M3-S5-T07b)

**Goal.** The controller sends the head of the queue when the agent is ready, one at a time.

**Steps**
1. In `scheduler.ts`, export the limits, `DeliveryFacts` and the pure function `isEligible`. `again` is the time of the next check. Use the rules of the next two steps in their sequence. `structured` is `true` until M3-S5-T11.
2. `paused` gives the cause `The queue is paused.`; `active` gives `A different delivery is active.` (DLV-27). In `limited`, `limitEnded: true` gives `ok` with `limitTry: true`, else `The agent waits for the end of a usage limit.` Each other state than `idle` gives `The agent is not idle.` (DLV-31).
3. With `turnSinceSubmit`, or without a `lastSubmitAt`: less than `IDLE_WAIT_MS` after `idleSince` gives `The agent just became idle.` and `again` (DLV-32). Without `turnSinceSubmit`: less than `AFTER_SUBMIT_WAIT_MS` after `lastSubmitAt` gives `The agent did not start a turn after the last message.` and `again` (DLV-34).
4. Export `DeliveryScheduler`. It examines a workspace after a call of `subscribe` or `onChange`, and at `again`. `turnSinceSubmit` becomes `true` when a status with `working` or `waiting` comes after the submission. `limitEnded` comes from the interface `LimitInfo`, whose stand-in gives `false`. M5-S6 gives the real one.
5. It takes the first entry of `controller.queue` that is not held (`isHeld`). With the new function `setActive(workspaceId, active | undefined)` of `MessageQueue`, it stores the entry and its `deliveryId` before it sends `agent.tell` with `automatic: true`, `recordCheck: true`, `retry: false`, and in `keep` the identifiers of all entries, at most 200.
6. `submitted` removes the entry, removes `active` and stores `lastSubmitAt` in one transaction (DLV-33). `refused` removes `active` and keeps the entry with the cause of its wait. An answer that is lost keeps `active` for M3-S5-T09.
7. Start the scheduler in `start-controller.ts` with `runBackgroundTask`, one task for each workspace. An error in one task does not stop the others.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-27: only one automatic request is active` | `src/controller/delivery/scheduler.test.ts` | The test supervisor holds the answer of the first `agent.tell`. With two entries, `received()` has 1 `agent.tell`. After the answer, `working` and 3000 ms of `idle`, it has 2. |
| `DLV-31 DLV-32 DLV-33: no delivery during a turn and for 3 seconds after it` | same | After `submitted`, `list` has 0 entries. A new entry during `working` gives no request. After `idle`, there is none at 2999 ms and one at 3000 ms of the `TestClock`. |
| `DLV-34: without a new turn the next delivery waits 120 seconds` | same | The agent stays `idle` after a submission. The second entry gives no request at 119999 ms and one at 120000 ms. |
| `DLV-45: after the end of a limit one entry goes out` | same | `limited` with two entries gives no request. With `ended` as `true`, it gives one with `limitTry: true`, and the second entry stays in `list`. |
| `DLV-33: two queued messages arrive in sequence` | `tests/e2e/delivery.test.ts` | During the prompt `$ sleep 5`, two calls of `queue.add` with `$ echo one` and `$ echo two`. The `prompt` lines of the record of the harness then have the two texts in this sequence, each 1 time, and `queue.list` has 0 entries, in at most 60000 ms. |

**Acceptance**

```sh
bun test src/controller/delivery/scheduler.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each entry that waits has a cause in words in the state.
- [ ] `isEligible` reads no clock and no store.

### M3-S5-T09 Repeat a delivery that got no answer

- Size: medium
- Depends on: M3-S5-T08
- Implements: DLV-10, DLV-11, DLV-12, DLV-43
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: create `src/controller/delivery/retry.ts`; create `src/controller/delivery/retry.test.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/say.ts`; change `src/controller/delivery/say.test.ts`; change `src/controller/delivery/queue.ts`
- Gives:
  - `DeliveryResult` in `src/controller/delivery/retry.ts`: `type DeliveryResult = { status: "sent" | "maybe" | "waits" | "failed"; cause?: string; reason?: string }`
  - `deliverWithRetry` in `src/controller/delivery/retry.ts`: `deliverWithRetry(send: (request: TellRequest) => Promise<Outcome<TellAnswer>>, request: TellRequest, waitForLink: () => Promise<boolean>): Promise<DeliveryResult>`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }` (M3-S5-T01)
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01b)
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string; keep?: string[]; limitTry?: boolean }` (M3-S5-T06d)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `queue.send` in `src/shared/api/queue.ts`: `queue.send({ workspaceId: string; id?: string; text?: string; force?: string }): Delivery` (M3-S5-T07b)
  - `DeliveryScheduler` in `src/controller/delivery/scheduler.ts`: `class DeliveryScheduler { constructor(controller: Controller, limits: LimitInfo); start(): void; stop(): void; examine(workspaceId: string): Promise<void> }` (M3-S5-T08)

**Goal.** A lost answer leads to a repeat with the same identifier, and after that to the mark `maybe`, but never to a second message.

**Steps**
1. In `retry.ts`, export `deliverWithRetry`. The scheduler and `say` use it. The first request has the values that the caller gave. `submitted` gives `sent`.
2. If an answer is `unknown`, call `waitForLink`, which waits at most 60000 ms for an open link. Then send the same `deliveryId` with `retry: true` and `recordCheck: true` (DLV-10). Without a link, the result is `maybe`. A second `unknown` also gives `maybe`.
3. If an answer is `refused` with `record-not-saved`, send the same `deliveryId` with `retry: true` and `recordCheck: false`. If this one is `unknown`, the result is `maybe` (DLV-11). There are at most three requests.
4. `not-known` of the supervisor gives `maybe` (DLV-43). Each other `refused` gives `waits` with its reason for `automatic: true`, and `failed` for `automatic: false`.
5. In `queue.ts`, add `markMaybe(id, cause)`. The entry stays at its position. The scheduler sends no `maybe` entry, and the entries after it also wait with the cause `An earlier message is not known to have arrived.` Only `queue.send`, a change of the text or a deletion ends this (DLV-12).
6. For a `maybe` of `say`, make a queue entry with the same `deliveryId` and the mark `maybe`, so that the person sees it. The `Delivery` has its `queueId`. In `say.test.ts`, the test of the lost answer now expects two `agent.tell` with one `deliveryId`, and the result `maybe`.
7. After a start of the controller, the scheduler continues each stored `active` with `retry: true` and its stored `deliveryId`, before it examines an entry.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-10: a repeat has the same delivery identifier` | `src/controller/delivery/retry.test.ts` | `send` gives `unknown` and then `submitted`. The second request has the same `deliveryId`, `retry: true` and `recordCheck: true`, and the result is `sent`. |
| `DLV-11: a repeat without the record check and without an answer is maybe` | same | `send` gives `refused` with `record-not-saved`, then `unknown`. It was called 2 times, the second time with `recordCheck: false`, and the result is `maybe`. |
| `DLV-12: a maybe entry is not sent automatically` | same | An entry with `maybe`, a second entry and an agent in `idle` for 600000 ms of the `TestClock`: `received()` has no `agent.tell`. |
| `DLV-43: the answer not known keeps a maybe entry` | same | The test supervisor answers `not-known` for an entry and, in a second workspace, for `say`. Each queue has one entry with `maybe` and the `deliveryId` of the request. |
| `DLV-10: a restart of the controller continues with the same identifier` | same | The controller stops after the request and before its answer. After `startTestController` with the same `home`, `received()` has one more `agent.tell` with the same `deliveryId` and `retry: true`. |

**Acceptance**

```sh
bun test src/controller/delivery/retry.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code makes a new delivery identifier for a repeat.
- [ ] `failed` is used only if nothing or only a part without `Enter` was written.

**Common mistakes.** A lost answer is not a refusal. Do not put the entry back as if nothing occurred.

### M3-S5-T10 Send one message before the others

- Size: medium
- Depends on: M3-S5-T04b, M3-S5-T09
- Implements: DLV-25, DLV-26
- Secondary: DLV-12, DLV-27
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source", last two paragraphs; docs/specs/interfaces/server-interface.md table 21 row `queue.send`
- Files: create `src/controller/delivery/send-now.ts`; create `src/controller/delivery/send-now.test.ts`; change `src/controller/delivery/queue-calls.ts`; change `src/controller/delivery/queue.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/say.ts`
- Gives:
  - `SendNow` in `src/controller/delivery/send-now.ts`: `type SendNow = { workspaceId: string; id?: string; text?: string; authorization?: string }`
  - `sendNow` in `src/controller/delivery/send-now.ts`: `sendNow(controller: Controller, input: SendNow): Promise<Outcome<Delivery, ErrorCode>>`
- Uses:
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `refusalError` in `src/controller/delivery/say.ts`: `refusalError(reason: string, terminalId: string, question: string | undefined): Outcome<never, "harness-prompt-open">` (M3-S5-T04b)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `QueueChanges` in `src/controller/delivery/queue.ts`: `interface QueueChanges { add(workspaceId: string, text: string): Q<StoredEntry>; update(id: string, revision: number, text: string): Q<StoredEntry>; move(id: string, to: number, revision: number): Q<string[]>; pause(workspaceId: string, paused: boolean): Q<null> }` (M3-S5-T07)
  - `QueueRemovals` in `src/controller/delivery/queue.ts`: `interface QueueRemovals { remove(id: string, revision: number): Q<TakenOut>; clear(workspaceId: string, revision: number): Q<TakenOut>; putBack(workspaceId: string, taken: TakenOut): Q<string[]> }` (M3-S5-T07)
  - `queue.send` in `src/shared/api/queue.ts`: `queue.send({ workspaceId: string; id?: string; text?: string; force?: string }): Delivery` (M3-S5-T07b)
  - `isEligible` in `src/controller/delivery/scheduler.ts`: `isEligible(facts: DeliveryFacts, now: number): { ok: true; limitTry: boolean } | { ok: false; cause: string; again?: number }` (M3-S5-T08)
  - `deliverWithRetry` in `src/controller/delivery/retry.ts`: `deliverWithRetry(send: (request: TellRequest) => Promise<Outcome<TellAnswer>>, request: TellRequest, waitForLink: () => Promise<boolean>): Promise<DeliveryResult>` (M3-S5-T09)

**Goal.** A person selects a message, and the controller tries it at once. If this is not possible, it keeps its place before the ordinary entries.

**Steps**
1. In `queue-calls.ts`, let the handler of `queue.send` call `sendNow`, with `force` as `authorization`. Exactly one of `id` and `text` is necessary, else give `parameter-not-valid`.
2. In `send-now.ts`, export `sendNow`. With `text`, it calls `add` first, so that the text is in the store before the try. The limits of DLV-49 apply.
3. If `active` is set, wait for its end with `onChange` first (DLV-27). Then store `active` for this entry and call `deliverWithRetry` with `automatic: false`. An entry with the mark `maybe` goes out with its `deliveryId` and `retry: true` (DLV-12).
4. `sent` removes the entry and stores `lastSubmitAt`. `maybe` marks it. `not-idle`, `draft` and `task-prompt` give `waits`: in `queue.ts`, `defer(id, cause)` sets `sendNow` and `sendNowAt`, and puts the entry after the earlier entries with `sendNow` and before the others (DLV-25). The `Delivery` has `queueId`, `position` and `cause`.
5. The reasons `prompt-open`, `state-unknown` and `other-terminal`: a call with `text` removes its entry and gives `refusalError`. A call with `id` keeps the entry with `sendNow` and gives `waits`.
6. The scheduler takes the entries with `sendNow` first, by the rules of `isEligible` (DLV-26).
7. `say` calls `sendNow` with `text`. Thus a text for an agent that works waits in the queue: the answer is `waits` and not `failed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-26: Send now is tried before the ordinary entries` | `src/controller/delivery/send-now.test.ts` | With the entries `a` and `b`, `queue.send` for `b` gives one `agent.tell` with the `deliveryId` of `b`, and none with that of `a`. |
| `DLV-25: a deferred entry is after the earlier deferred ones` | same | `x` has `sendNow`, `a` and `b` have not. `queue.send` for `b` in the state `waiting` gives `waits`, and `list` gives `x`, `b`, `a`. |
| `DLV-12: Send now repeats a maybe entry` | same | For an entry with `maybe`, `queue.send` gives one `agent.tell` with its `deliveryId` and `retry: true`. After `submitted`, `list` is empty. |
| `DLV-27: Send now waits for an active automatic request` | same | The test supervisor holds an automatic `agent.tell`. `queue.send` adds no request until its answer, and then exactly one. |

**Acceptance**

```sh
bun test src/controller/delivery/send-now.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of `agent.say` is in the store before the first byte goes out.
- [ ] No answer `failed` leaves an entry in the queue.

### M3-S5-T11 Accept an input authorization only from a person

- Size: medium
- Depends on: M3-S5-T10
- Implements: DLV-46, DLV-47, DLV-48
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source"; docs/specs/agents/agent-status.md section 4.10
- Files: create `src/controller/delivery/authorization.ts`; create `src/controller/delivery/authorization.test.ts`; change `src/controller/delivery/send-now.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/queue-calls.ts`; change `src/controller/delivery/say.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `Actor` in `src/controller/delivery/authorization.ts`: `type Actor = { kind: "person"; client: string } | { kind: "agent"; workspaceId: string } | { kind: "automatic"; name: string }`
  - `Authorization` in `src/controller/delivery/authorization.ts`: `class Authorization { readonly terminal: string; useFor(deliveryId: string): Outcome<string, "used"> }`
  - `authorize` in `src/controller/delivery/authorization.ts`: `authorize(actor: Actor, force: string | undefined): Outcome<Authorization | undefined, "not-permitted">`
  - `SendNow` in `src/controller/delivery/send-now.ts`: `type SendNow = { workspaceId: string; id?: string; text?: string; authorization?: Authorization }`
  - `sendAsPerson` in `src/controller/delivery/send-now.ts`: `sendAsPerson(controller: Controller, input: { workspaceId: string; text: string }, force: string | undefined): Promise<Outcome<Delivery, ErrorCode>>`
- Uses:
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `hasStructuredSource` in `src/shared/harness-definition.ts`: `hasStructuredSource(definition: HarnessDefinition): boolean` (M3-S3-T01)
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01b)
  - `queue.list` in `src/shared/api/queue.ts`: `queue.list({ workspaceId: string }): { revision: number; paused: boolean; entries: QueueEntry[] }` (M3-S5-T07b)
  - `queue.add` in `src/shared/api/queue.ts`: `queue.add({ workspaceId: string; text: string }): QueueEntry` (M3-S5-T07b)
  - `queue.send` in `src/shared/api/queue.ts`: `queue.send({ workspaceId: string; id?: string; text?: string; force?: string }): Delivery` (M3-S5-T07b)
  - `isEligible` in `src/controller/delivery/scheduler.ts`: `isEligible(facts: DeliveryFacts, now: number): { ok: true; limitTry: boolean } | { ok: false; cause: string; again?: number }` (M3-S5-T08)
  - `sendNow` in `src/controller/delivery/send-now.ts`: `sendNow(controller: Controller, input: SendNow): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T10)

**Goal.** Only a person can permit input at a question, and a harness without a structured source gets each message by hand.

**Steps**
1. In `authorization.ts`, export `Actor`, `Authorization` and `authorize`. The constructor of `Authorization` is private; only `authorize` makes one. `force` from an actor other than `person` gives `not-permitted` (DLV-48). Without `force`, the result is `success(undefined)`.
2. `useFor` gives the terminal for the first `deliveryId` and for each repeat with the same one. A different `deliveryId` gives `used` (DLV-47).
3. In `queue-calls.ts`, the handler of `queue.send` calls `authorize` with the actor `person` and the `client` of the call. `sendNow` gets an `Authorization` or nothing. In `send-now.ts`, export `sendAsPerson(controller, input, force)`, which `say` calls, so that `say` keeps its signature.
4. A later request over a link makes the actor `agent`, and the scheduler makes `automatic`. No parameter of a request selects the actor. Write one log entry for each authorization, with the workspace and the terminal and without the text of the message.
5. The supervisor needs no change for DLV-47: its record answers a repeat of a `deliveryId` without a write (M3-S5-T02), and each message has its own `deliveryId` and its own `Authorization`.
6. In `scheduler.ts`, `isEligible` with `structured: false` gives the cause `The harness has no structured source. Select Send now for each message.` and no `again` (DLV-46). `structured` comes from `hasStructuredSource` of the harness of the workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-46: a harness without a structured source gets no automatic message` | `tests/e2e/delivery.test.ts` | A workspace with the harness `shell` and two entries of `queue.add`. Each entry of `queue.list` has the cause of DLV-46 for 5000 ms, and `output()` of the terminal has neither text. |
| `DLV-47: one authorization sends one message` | same | `queue.send` with `force` as the terminal identifier for the entry `echo one` gives `sent`, and the terminal shows `one`. The entry `echo two` stays in `queue.list` with its cause. |
| `DLV-48: an agent, an orchestrator and an automatic operation cannot authorize` | `src/controller/delivery/authorization.test.ts` | `authorize` with `force: "t1"` gives `failure` with `not-permitted` for the actors `agent` and `automatic`, and `success` for `person`. `received()` has no `agent.tell`. |
| `DLV-47: a second delivery cannot use the same authorization` | same | `useFor("d1")` gives `t1` two times. `useFor("d2")` of the same object gives `failure` with `used`. |

**Acceptance**

```sh
bun test src/controller/delivery/authorization.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Authorization` cannot be made outside `authorization.ts`.
- [ ] The log has each authorization with the workspace and without the text.

**Out of scope.** The agent command `send` (M5-S1). It uses the actor `agent`.

### M3-S5-T12 Deliver Mindhead news with the queue

- Size: medium
- Depends on: M3-S5-T10
- Implements: DLV-28, DLV-29, DLV-30, DLV-35
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source", last paragraph; docs/specs/interfaces/data-model.md table 4 row "Agent message"
- Files: create `src/controller/delivery/news.ts`; create `src/controller/delivery/news.test.ts`; change `src/shared/records/messages.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/scheduler.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `NewsBatch` in `src/controller/delivery/news.ts`: `type NewsBatch = { workspaceId: string; group: string; deliveryId: string; at: number; text: string }`
  - `NewsDeps` in `src/controller/delivery/news.ts`: `type NewsDeps = { store: Store; clock: Clock; ids: IdSource }`
  - `News` in `src/controller/delivery/news.ts`: `type News = { text: string; source: string }`
  - `NewsQueue` in `src/controller/delivery/news.ts`: `class NewsQueue { add(workspaceId: string, news: News): Promise<Outcome<string, "store-not-writable">>; nextBatch(workspaceId: string): Promise<Outcome<Found<NewsBatch>>>; sent(batch: NewsBatch): Promise<Outcome<true>>; markMaybe(batch: NewsBatch): Promise<Outcome<true>> } // new NewsQueue(deps)`
  - `AgentMessageRecord` in `src/shared/records/messages.ts`: `type AgentMessageRecord = { receiverId: string; id: string; text: SourcedText; source: RecordActor; at: number; group?: string; deliveryId?: string; maybe?: true }`
  - `Controller.news` in `src/controller/components/start-controller.ts`: `controller.news: NewsQueue`
- Uses:
  - `SourcedText` in `src/shared/records/common.ts`: `const SourcedText: z.ZodType<SourcedText>; type SourcedText = { text: string; source: OutsideSource }` (M0-S3-T08)
  - `agentMessageKind` in `src/shared/records/messages.ts`: `const agentMessageKind: RecordKind<AgentMessageRecord>` (M0-S3-T06b)
  - `AgentMessageRecord` in `src/shared/records/messages.ts`: `type AgentMessageRecord = { receiverId: string; id: string; text: SourcedText; source: RecordActor; at: number; group?: string }` (M0-S3-T08)
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `newLongId` in `src/shared/records/identifiers.ts`: `newLongId(ids: IdSource): string` (M0-S3-T01)
  - `OrchestratorNews` in `src/controller/agent-status/notices.ts`: `interface OrchestratorNews { add(workspaceId: string, notice: { text: string; at: number }): void }` (M3-S4-T08c)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `DeliveryScheduler` in `src/controller/delivery/scheduler.ts`: `class DeliveryScheduler { constructor(controller: Controller, limits: LimitInfo); start(): void; stop(): void; examine(workspaceId: string): Promise<void> }` (M3-S5-T08)
  - `sendNow` in `src/controller/delivery/send-now.ts`: `sendNow(controller: Controller, input: SendNow): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T10)

**Goal.** Messages of the controller for an agent go out together in one delivery and compete with the queue by time.

**Steps**
1. In `messages.ts` of the records, add the optional fields `deliveryId` and `maybe` to `AgentMessageRecord` and its schema. They are an addition to the specification.
2. In `news.ts`, export `NewsQueue`, and make one in `start-controller.ts` as the field `news`. `add` stores one record of `agentMessageKind` with an identifier of `newLongId`, the time and no group, and gives it. The source `mindhead` gives `{ kind: "automatic" }` and the text source `service`; else `{ kind: "agent", name: <source> }` and `agent`. If not stored, it gives `store-not-writable`.
3. `nextBatch` gives the group of an earlier try, if there is one without `maybe` (DLV-30). Else it puts all messages without a group into a new group in one transaction, with one new `deliveryId` (DLV-29). Without a message, it gives `ABSENT`.
4. `at` is the time of the oldest message of the group. `text` is `[Mindhead]`, a line feed, and the messages by their time with one empty line between them. The text is the same at each call for the same group.
5. In `scheduler.ts`, after the entries with `sendNow`, compare `at` of the news with the `time` of the first queue entry. The older one goes first (DLV-28). With the same time, the news go first (DLV-35). A pause of the queue does not hold the news. `active` has the field `group` for a batch.
6. After `sent`, delete the messages of the group in one transaction. After `maybe`, call `markMaybe`: the scheduler does not send the group again, and one problem `news-not-known` tells the person. New messages make a new group.
7. `OrchestratorNews` of M3-S4-T08c keeps its stand-in. M5-S3 connects it to `NewsQueue`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-28: the older of news and queue goes first` | `src/controller/delivery/scheduler.test.ts` | News at 100 and an entry at 200: the first `agent.tell` has the text of the news. News at 200 and an entry at 100: it has the text of the entry. |
| `DLV-35: at the same time news go first` | same | News and an entry, each at 100: the first `agent.tell` starts with `[Mindhead]`. |
| `DLV-29: all waiting news go in one delivery` | `src/controller/delivery/news.test.ts` | Three calls of `add` with `a`, `b` and `c` give one `agent.tell` whose text is `[Mindhead]\na\n\nb\n\nc`. |
| `DLV-30: a retry has the original group` | same | The answer of the first `agent.tell` is lost, and `add` of `d` follows. The repeat has the same `deliveryId` and the text without `d`. The next delivery has only `d`. |

**Acceptance**

```sh
bun test src/controller/delivery/scheduler.test.ts src/controller/delivery/news.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the news is made one time for each group and is the same in each repeat.
- [ ] Each text from an agent in a message went through `quoteAgentText` before `add`.

**Out of scope.** The contents of the news and the board (M5-S3).

### M3-S5-T13 Quote text of an agent

- Size: medium
- Depends on: M3-S5-T01
- Implements: DLV-36, DLV-37, DLV-38, DLV-40
- Read: docs/specs/agents/delivery.md section 4 "Quotes of agent text"
- Files: change `src/shared/outside-text.ts`; change `src/shared/quote.ts`; change `src/shared/quote.test.ts`; change `src/controller/agent-status/receive.ts`; change `src/controller/agent-status/receive.test.ts`; change `src/controller/agent-status/news.ts`; change `src/controller/agent-status/news.test.ts`
- Gives:
  - `quoteAgentCommand` in `src/shared/quote.ts`: `quoteAgentCommand(command: OutsideText): string`
- Uses:
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `limitDetail` in `src/shared/detail-text.ts`: `limitDetail(text: string): string` (M3-S4-T06)
  - `receiveStatus` in `src/controller/agent-status/receive.ts`: `receiveStatus(linkWorkspaceId: string, raw: unknown, now: number): ReceivedStatus` (M3-S4-T07)
  - `newsForState` in `src/controller/agent-status/news.ts`: `newsForState(taskName: string, view: AgentView): string | undefined` (M3-S4-T09)
  - `quoteAgentText` in `src/shared/quote.ts`: `quoteAgentText(text: OutsideText): string` (M3-S4-T09)

**Goal.** Text from an agent cannot look like text of Mindhead and cannot change a display.

**Steps**
1. In `src/shared/outside-text.ts`, make `stripControlCharacters` remove the four groups: U+0000 to U+001F, U+007F to U+009F, U+2028 to U+202E and U+2066 to U+2069. Line feed and tab stay. A carriage return with a line feed becomes one line feed.
2. In `src/shared/quote.ts`, `quoteAgentText(text: OutsideText): string` uses it and puts `> ` before each line, also before an empty one and before the last one.
3. Export `quoteAgentCommand(command: OutsideText): string`. Remove the control characters. The delimiter has one backtick more than the longest sequence of backticks in the command, and at least 3. The form is the delimiter, a line feed, the command, a line feed, the delimiter.
4. In `receive.ts`, apply `stripControlCharacters` to `message` and `cause` of a status before `limitDetail` (DLV-38). The controller does this, because the agent can change what the supervisor sends.
5. In `news.ts`, use `quoteAgentCommand` for the question of `waiting`, because it usually contains a command, and `quoteAgentText` for other texts. Change the expected text of the test AST-33 to this form.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-36: only line feed and tab stay from the control characters` | `src/shared/quote.test.ts` | A text with each character of the four groups through `quoteAgentText` has only U+0009 and U+000A of them. |
| `DLV-37: each line of a quote starts with the mark` | same | The lines `a`, an empty line and `[Mindhead] b` give `> a`, `> ` and `> [Mindhead] b`. A text with U+2028 between `a` and `b` gives the one line `> ab`. |
| `DLV-40: the delimiter is longer than each backtick sequence` | same | A command with 3 backticks in sequence gives delimiters of 4 backticks, one with 7 gives 8, and one without backticks gives 3. |
| `DLV-38: the status message has no control characters` | `src/controller/agent-status/receive.test.ts` | `receiveStatus` with `message` as `a`, U+0007, U+009B, U+202E, a tab, a line feed and `b` gives a `message` of `a`, the tab, the line feed and `b`. |
| `DLV-40: the question of waiting is a command quote` | `src/controller/agent-status/news.test.ts` | `newsForState` for `waiting` with the message `rm -rf x` has, after its first line, three backticks, `rm -rf x` and three backticks, each on its own line. |

**Acceptance**

```sh
bun test src/shared/quote.test.ts src/controller/agent-status/receive.test.ts src/controller/agent-status/news.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/quote.ts` is the only place that adds `> ` or a delimiter to agent text for an agent.
- [ ] The CLI display with visible signs (`src/cli/quote.ts`) stays separate.

### M3-S5-T14 Show and change the queue from the command line

- Size: medium
- Depends on: M3-S5-T04c, M3-S5-T10
- Implements: DLV-39
- Secondary: CLI-21, CLI-43, CLI-45, CLI-46, CLI-52
- Read: docs/specs/interfaces/command-line.md table 4 and table 8; docs/build/conventions.md section 10.4
- Files: change `src/cli/commands/messages.ts`; change `src/cli/commands/messages.test.ts`; change `src/cli/output.ts`; change `src/cli/repeat.ts`; change `src/cli/repeat.test.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `messageResult` in `src/cli/output.ts`: `messageResult(delivery: Delivery, workspace?: string): CommandResult`
- Uses:
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `startDropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `startDropAnswerProxy(target: string, mode: "before" | "middle"): Promise<DropAnswerProxy>` (M3-S1-T09)
  - `CommandResult` in `src/cli/command.ts`: `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }` (M3-S2-T01)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `withRepeats` in `src/cli/repeat.ts`: `withRepeats(client: ApiClient, clock: Clock, ids: IdSource): ApiClient` (M3-S2-T15)
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery` (M3-S5-T01b)
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]` (M3-S5-T01c)
  - `queue.list` in `src/shared/api/queue.ts`: `queue.list({ workspaceId: string }): { revision: number; paused: boolean; entries: QueueEntry[] }` (M3-S5-T07b)
  - `queue.add` in `src/shared/api/queue.ts`: `queue.add({ workspaceId: string; text: string }): QueueEntry` (M3-S5-T07b)

**Goal.** Each result of a message has its own words and exit code, also after a lost answer, and `say --queue` puts a text into the queue.

**Steps**
1. In `messages.ts`, `say --queue` calls `queue.add` and gives a wait with `The message is in the message queue at position <n>.` `send`, and `say` without the option, call `agent.say`.
2. In `messageResult` of `output.ts`, add the name of the workspace as an optional second parameter. With it, the next step for `maybe` is `Look at the terminal with "mindhead attach <workspace>" before a new try.` (DLV-39). `send` and `say` give the name.
3. In `repeat.ts`, also repeat a method of the class `delivery` whose answer was lost, with the same operation identifier. The server gives the recorded result of the operation (M3-S1), thus no second delivery starts. Change the test of M3-S2-T15 for this class.
4. If all three tries are lost, `send` and `say` give the result of `messageResult` for `{ status: "maybe" }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-43 CLI-45 CLI-52: the four results have their code and words` | `src/cli/commands/messages.test.ts` | The answers `sent`, `failed`, `waits` and `maybe` of `agent.say` give the exit codes 0, 1, 3 and 2, and the output has the text of `messageResult` for each one. |
| `DLV-39: maybe tells the person to look in the terminal` | same | For `maybe`, `stderr` has `It is not known if the message arrived.` and `mindhead attach red`, and `stdout` is empty. |
| `CLI-46: a lost delivery is repeated with one identifier` | `src/cli/repeat.test.ts` | With `startDropAnswerProxy(url, "before")` and `dropNext(1)`, a call of `agent.say` through `withRepeats` gives `success`. `seen` has 2 entries with the same `mindhead-operation`, and `RecordingTarget.calls` has 2 calls with one operation. |
| `CLI-21: say --queue puts the text into the queue during a turn` | `tests/e2e/delivery.test.ts` | During the prompt `$ sleep 5`, `say demo "$ echo q" --queue` gives `exitCode` 3, `queue.list` has the text `$ echo q`, and `output()` does not have it at this moment. |

**Acceptance**

```sh
bun test src/cli/commands/messages.test.ts src/cli/repeat.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No output for `maybe` has a word of success.

**Out of scope.** The command `queue` (M3-S5-T14b). `template`, `--template` and `--set` (M5-S10).

### M3-S5-T14b Add the command queue

- Size: medium
- Depends on: M3-S5-T11, M3-S5-T14
- Implements: CLI-23, CLI-24
- Read: docs/specs/interfaces/command-line.md table 4 and table 8; docs/build/conventions.md section 10.4
- Files: create `src/cli/commands/queue.ts`; create `src/cli/commands/queue.test.ts`; change `src/cli/command.ts`; change `src/cli/confirm.ts`
- Gives:
  - `QUEUE_COMMANDS` in `src/cli/commands/queue.ts`: `const QUEUE_COMMANDS: CommandSpec[]`
  - `askYesNo` in `src/cli/confirm.ts`: `askYesNo(question: string, context: CliContext): Promise<Outcome<true, "refused" | "no-terminal">>`
- Uses:
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `queue.list` in `src/shared/api/queue.ts`: `queue.list({ workspaceId: string }): { revision: number; paused: boolean; entries: QueueEntry[] }` (M3-S5-T07b)
  - `queue.delete` in `src/shared/api/queue.ts`: `queue.delete({ id: string; workspaceId?: string; revision: number }): { items: QueueEntry[]; order: string[] }` (M3-S5-T07b)
  - `queue.send` in `src/shared/api/queue.ts`: `queue.send({ workspaceId: string; id?: string; text?: string; force?: string }): Delivery` (M3-S5-T07b)
  - `messageResult` in `src/cli/output.ts`: `messageResult(delivery: Delivery, workspace?: string): CommandResult` (M3-S5-T14)

**Goal.** A person sees and changes the queue of one workspace, and an old position or revision changes nothing.

**Steps**
1. In `queue.ts`, export `QUEUE_COMMANDS`, and let `COMMANDS` include it. `queue [workspace]` reads `queue.list` and prints a table with `POSITION`, `TEXT` (at most 60 characters), `STATUS` and `CAUSE`. For a paused queue, the last line is `The queue is paused.` Without a workspace, it does this for each workspace whose queue has an entry.
2. `queue add`, `edit`, `move`, `now`, `rm`, `clear`, `pause` and `resume` use the methods `queue.*`. `now` uses `queue.send` with the `id`, and gives its answer to `messageResult`.
3. `edit`, `move`, `now` and `rm` read `queue.list` immediately before, take the entry at the position, and send its identifier. `edit`, `move` and `rm` also send the revision of this answer. There is no option `--revision`.
4. A position that is not a whole number is a usage failure with `<text> is not a position.` A position that the list does not have fails with `The queue has no position <n>.` The error `revision-old` prints the new list on standard error and gives 1.
5. In `confirm.ts`, export `askYesNo`, the question that `confirmEffect` already contains. `queue clear` prints the entries on standard error, asks `Continue? [y/N]` with it, and sends the revision that it showed. Without a terminal, it fails and changes nothing.
6. `queue rm` prints the deleted text. The text of each entry goes through `inlineOutside`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-23: a position that is not in the queue is refused` | `src/cli/commands/queue.test.ts` | With 2 entries, `queue now red 3` gives `exitCode` 1 and `The queue has no position 3.`, and no call `queue.send` goes out. |
| `CLI-23: an old revision is refused` | same | The target answers `queue.delete` with `revision-old`. `queue rm red 1` gives `exitCode` 1, and `stderr` has the table of a second `queue.list`. |
| `CLI-23: edit and move change the shown sequence` | same | `makeCliBench` has the target of `startTestController`. With a paused queue of `a` and `b`, `queue edit red 1 c` and `queue move red 1 2` give the list `b`, `c`. `queue move red one two` gives 1 and `one is not a position.` |
| `CLI-24: pause, resume and clear change only one queue` | same | With entries for `red` and `blue`, `queue pause red` and `queue clear red` with the answer `y`: `queue.list` of `red` is empty and paused, and that of `blue` is equal to the one before. After `queue resume red`, `paused` is `false`. |

**Acceptance**

```sh
bun test src/cli/commands/queue.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A command that changes the queue sends the identifier of the entry in the call.

**Out of scope.** The queue in the window (M4-S13).

### M3-S5-T15 Add the demonstration of the delivery

- Size: small
- Depends on: M3-S5-T12, M3-S5-T13, M3-S5-T14b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s5.ts`
- Gives: none
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>` (M3-S3-T02b)

**Goal.** One script shows messages that arrive one time, wait, and are not known.

**Steps**
1. Create `demo-m3-s5.ts`. Use `dist/mindhead` with `runProgram` and a temporary `MINDHEAD_HOME`. Call `writeScriptedDefinition` for it, start `serve --port 0`, add a repository of `makeGitRepository` as a project with `--harness scripted`, and make the workspace `demo` with the prompt `$ echo hi`. Wait for `idle` before each step.
2. Step 1 runs `send demo "$ echo one"` and prints its exit code 0 and the output `one`. Step 2 runs `send demo "$ sleep 5"`, then `say --queue` with two texts, prints `queue demo` and the exit code 3, and waits until the two texts are in the record of the harness in their sequence.
3. Step 3 runs `queue pause demo`, adds two messages, runs `queue move demo 2 1`, ends the server with `SIGTERM`, starts it again, and prints the same sequence of `queue demo`. Then it runs `queue resume demo`.
4. Step 4 sends `$ !ask go`, waits for `waiting`, sends `y` and prints the exit code 1 with the question. Then `send demo y --force` leads to `answer: y`.
5. Step 5 runs `chmod 500 /home/agent/.mindhead` in the main container, and sends `$ echo last`. It prints the exit code (0 or 2) and the number of `prompt` lines with this text in `/home/agent/.scripted/record.jsonl`, which is not above 1.
6. Each step prints `STEP <n> OK: <text>`. At the end, also after a failed step, remove the containers, volumes and networks of the workspace, stop the server, and print `M3-S5 DEMO PASSED` if no step failed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun run build
bun scripts/dev/demo-m3-s5.ts
bun run check
```

Expected: exit code 0; five lines `STEP 1 OK` to `STEP 5 OK` and the last line `M3-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script counts the markers and the prompts in the conversation record of the harness, so that a second delivery makes it fail.
- [ ] Each wait has a condition and a limit of 120 seconds.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CLI-23 | An entry that the window deleted makes the position of the CLI old. | M4-S13 |
| DLV-29 | News of a real task go to the orchestrator in one delivery. | M5-S3 |
| DLV-36 | A report of an agent is a quote in the news. | M5-S3 |
| DLV-45 | A real end of a usage limit and a limit try start one delivery. | M5-S6 |
| DLV-48 | An agent, its orchestrator and its parent send an authorization with the agent command. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S5
bun scripts/dev/demo-m3-s5.ts
```

Expected: each command exits with 0. The trace prints `0 requirements without a test`. The last line is `M3-S5 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows two queue entries and the exit code 3. Step 3 shows the same sequence before and after the restart. Step 4 shows `answer: y`. The last line is `M3-S5 DEMO PASSED`.
