# M3-S5 Delivery and message queue

Milestone: M3 agent
Sprint: M3-S5
Depends on: M3-S4
Requirements: DLV 1-49; CLI 21, 23-24
Specifications: docs/specs/agents/delivery.md, docs/specs/interfaces/command-line.md
Tasks: 17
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

- D1: Each delivery has an identifier, and a repeat after a lost answer types nothing a second time (M3-S5-T01, M3-S5-T02, M3-S5-T03, M3-S5-T09).
- D2: Terminal input obeys the rules of DLV-13 to DLV-22, DLV-42 and DLV-45 to DLV-48 (M3-S5-T01, M3-S5-T04, M3-S5-T05, M3-S5-T06, M3-S5-T11).
- D3: The message queue keeps its order across a restart and delivers when the agent is idle (M3-S5-T07, M3-S5-T08, M3-S5-T10, M3-S5-T12).
- D4: Quoted text from outside is marked as data and has no control characters (M3-S5-T13).
- D5: `mindhead` sends a message and shows and changes the queue (M3-S5-T01, M3-S5-T14).

## Tasks


### M3-S5-T01 Send one text to an idle agent

- Size: medium
- Depends on: none
- Implements: DLV-1, DLV-13, CLI-21
- Read: docs/specs/agents/delivery.md section 4 "The harness and its terminal"; docs/specs/interfaces/server-interface.md table 16 row `Delivery` and table 21 row `agent.say`
- Files: create `src/shared/delivery.ts`; create `src/shared/api/messages.ts`; create `src/supervisor/delivery/deliver.ts`; create `src/supervisor/delivery/deliver.test.ts`; create `src/controller/delivery/say.ts`; create `src/cli/commands/messages.ts`; create `tests/e2e/delivery.test.ts`; change `src/controller/server-interface/state.ts`; change `src/cli/command.ts`
- Gives:
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string }`
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }`
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">> }`
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }`
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>`
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>`
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]`

**Goal.** `mindhead send <workspace> "<text>"` puts the text into the input field of the harness and submits it.

**Steps**
1. In `src/shared/delivery.ts`, export the schemas of the link request `agent.tell`: `{ deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string }` and of its answer: `{ status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }` (LNK-22). Export the type `Delivery` of table 16. In `src/shared/api/messages.ts`, define the method `agent.say` with `defineMethod`; its parameter `force` goes into the field `authorization` of the link request.
2. In `deliver.ts`, export `DeliveryDeps` and `class Deliveries` with `tell(request): Promise<TellAnswer>`. The supervisor makes the one instance with the state of the present agent run, the identifier of its terminal, and the write function of that terminal; a test gives its own three functions. If `isReadyForInput` of `src/supervisor/agent-status/machine.ts` is `false`, answer `refused`, `none` and the agent state as the reason. The supervisor registers `agent.tell` in its request table (to find it, `bun run trace LNK-2` prints the test file adjacent to it).
3. Write the text as one bracketed paste: `ESC [ 200 ~`, the text, `ESC [ 201 ~`. Remove each ESC character from the text first, because the end mark in a text ends the paste. Wait until the terminal took the bytes, then write `Enter` (0x0D) separately.
4. In `say.ts`, export `say(controller, workspaceId, text, authorization?): Promise<Outcome<Delivery, ErrorCode>>` and the handler of `agent.say` (class `delivery`). Make the delivery identifier with 32 hexadecimal digits from `IdSource`, store it, then send `agent.tell` with the agent terminal of the present agent run. Export `agentTerminalId`, which gives the identifier of that terminal, or `ABSENT` for a workspace without a running agent.
5. `submitted` gives `sent`. `refused` in the state `working` or `starting` puts nothing into the terminal and gives `failed` with the cause here; T10 makes it wait in the queue. An answer that is lost gives `maybe`.
6. In `messages.ts`, export `MESSAGE_COMMANDS` with `send <workspace> "<text>" [--force]` and `say <workspace> "<text>"`. Print the result with `messageResult` of `src/cli/output.ts`. Until T04, `--force` gives a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-1: each delivery has its own identifier` | `src/supervisor/delivery/deliver.test.ts` | Two calls of `say` with the same text send two different `deliveryId` values. |
| `DLV-13: an automatic delivery to a working agent writes nothing` | same | With the state `working`, the answer is `refused` and `none`, and the terminal got no byte. |
| `DLV-13: the text and Enter are two writes` | same | The test terminal records the paste first and 0x0D as a separate write. A text with `ESC [ 201 ~` stays one paste. |
| `CLI-21: send and say put a text into an idle agent` | `tests/e2e/delivery.test.ts` | `send demo '$ echo one'` and then `say demo '$ echo two'` each exit with 0. The markers 2 and 3 appear, and the outputs are `one` and `two`. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `src/supervisor/delivery/deliver.ts` is the only place that writes a message into the agent terminal.
- [ ] The text of a message is in no log.

**Out of scope.** The delivery record (T02). `say --queue` (T14).

### M3-S5-T02 Keep the delivery record in the home volume

- Size: medium
- Depends on: M3-S5-T01
- Implements: DLV-3, DLV-4, DLV-5, DLV-7, DLV-9, DLV-44
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: create `src/supervisor/delivery/record.ts`; create `src/supervisor/delivery/record.test.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`
- Gives:
  - `DeliveryEntry` in `src/supervisor/delivery/record.ts`: `type DeliveryEntry = { id: string; stage: "attempt" | "submitted"; at: number }`
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Promise<Outcome<true, "not-saved">>; submitted(id: string): Promise<Outcome<true, "not-saved">>; restore(id: string): void }`
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord }`

**Goal.** The supervisor knows after its own restart which deliveries it submitted.

**Steps**
1. In `record.ts`, export `class DeliveryRecord` for the file `/home/agent/.mindhead/deliveries.json` with `load(): Promise<Outcome<true, "not-readable">>`, `get(id)`, `attempt(id): Promise<Outcome<true, "not-saved">>`, `submitted(id): Promise<Outcome<true, "not-saved">>` and `restore(id): void`. An entry is `{ id: string; stage: "attempt" | "submitted"; at: number }`.
2. Save through a new file in the same directory, `fsync`, then a rename. The mode is `0600`.
3. `load` runs at the start of the supervisor (DLV-5). A file that is absent is an empty record. A file that is damaged is `not-readable`: rename it to `deliveries.bad` and answer each retry of an identifier that the memory does not know with `not-known`.
4. In `tell`, the sequence is: look for the identifier; `submitted` answers `submitted` and `all` without a write (DLV-7); write the text; save `attempt`; write `Enter`; save `submitted`; answer.
5. If `attempt` cannot be saved and `recordCheck` is `true`, do not write `Enter`, and answer `refused` with `part` and the reason `record-not-saved` (DLV-9). With `recordCheck: false`, continue without the file and keep the entry in memory.
6. If the terminal refuses `Enter`, call `restore(id)`, which gives the record in memory its content from before `attempt`, and save it (DLV-4). Answer `refused` with `part`.
7. If `submitted` cannot be saved after `Enter` and `recordCheck` is `true`, answer `not-known` with `all` (DLV-44).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-3 DLV-44: the attempt is saved before Enter and the submission before the answer` | `src/supervisor/delivery/deliver.test.ts` | The test terminal reads the file at the moment of 0x0D: the stage is `attempt`. At the answer it is `submitted`. |
| `DLV-5 DLV-7: after a restart a repeat confirms without a write` | same | A new `Deliveries` on the same directory gets the same identifier. It answers `submitted`, and the terminal got no byte. |
| `DLV-4: a refused Enter restores the record` | same | After a terminal that refuses 0x0D, the record in memory and in the file has the content from before. |
| `DLV-9: without a saved record there is no Enter` | same | With a directory that refuses writes, a first request writes no 0x0D and answers `record-not-saved`. |
| `DLV-5: a damaged record is kept and is not an empty record` | `src/supervisor/delivery/record.test.ts` | Damaged JSON gives `not-readable`, and the file `deliveries.bad` has the old bytes. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/record.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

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
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Promise<Outcome<true, "not-saved">>; submitted(id: string): Promise<Outcome<true, "not-saved">>; restore(id: string): void; prune(keep: ReadonlySet<string>): void }`
  - `KEPT_DELIVERIES` in `src/supervisor/delivery/record.ts`: `const KEPT_DELIVERIES = 500`

**Goal.** The supervisor recognizes a repeat, waits for the first request, and says "not known" when it cannot tell what occurred.

**Steps**
1. In `deliver.ts`, keep a map from the delivery identifier to the promise of the active request. A second request with the same identifier waits for this promise and returns its answer (DLV-6). Two different identifiers for one terminal run one after the other.
2. After a restart of the supervisor, an entry with the stage `attempt` means that `Enter` was possibly written. A request with this identifier gets `not-known` with `part`, without a write (DLV-41). Mark such entries at `load`, because an `attempt` of the present process is different.
3. Add the optional field `keep: string[]` to `agent.tell` in `src/shared/delivery.ts`: the identifiers that the controller can still ask about, at most 200.
4. In `record.ts`, export `KEPT_DELIVERIES = 500 // DLV-8` and the method `prune(keep: ReadonlySet<string>): void`. It keeps each identifier of `keep` and the 500 newest of the others.
5. The set `keep` of the last request stays valid until the next request.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-6: a repeat waits for the first request` | `src/supervisor/delivery/deliver.test.ts` | A terminal that holds the paste. The second request has no answer until the first one ends. The two answers are equal, and there is one paste. |
| `DLV-41: an unconfirmed attempt after a restart is not known` | same | The supervisor ends after `attempt` and before 0x0D. A new one gets the same identifier, answers `not-known`, and writes nothing. |
| `DLV-8: the record keeps asked and new identifiers` | `src/supervisor/delivery/record.test.ts` | After 600 deliveries and one old identifier in `keep`, the file has this one and the newest 500 others. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/record.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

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
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `isReadyForInput` in `src/supervisor/agent-status/machine.ts`: `isReadyForInput(state: MachineState): boolean` (M3-S4-T02)
  - `TellRequest` in `src/shared/delivery.ts`: `type TellRequest = { deliveryId: string; terminal: string; text: string; automatic: boolean; recordCheck: boolean; retry: boolean; authorization?: string; keep?: string[] }` (M3-S5-T03)
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }` (M3-S5-T01)
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord }` (M3-S5-T02)
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)
  - `DeliveryRecord` in `src/supervisor/delivery/record.ts`: `class DeliveryRecord { load(): Promise<Outcome<true, "not-readable">>; get(id: string): Found<DeliveryEntry>; attempt(id: string): Promise<Outcome<true, "not-saved">>; submitted(id: string): Promise<Outcome<true, "not-saved">>; restore(id: string): void; prune(keep: ReadonlySet<string>): void }` (M3-S5-T03)

**Goal.** The supervisor writes a text into the agent terminal at a question, or in an unknown state, only with the input authorization for exactly this terminal.

**Steps**
1. In `input-check.ts`, export `InputRefusal` and the pure function `checkInput`. `terminalId` is the identifier of the present agent terminal. It contains the run identifier, thus a new agent run has a new identifier.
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
- Depends on: M3-S5-T04
- Implements: DLV-17
- Secondary: DLV-16
- Read: docs/specs/interfaces/server-interface.md section "Types" (the sentence on the parameter `force`) and the table of error codes, row `harness-prompt-open`
- Files: change `src/controller/delivery/say.ts`; create `src/controller/delivery/say.test.ts`
- Gives:
  - `refusalError` in `src/controller/delivery/say.ts`: `refusalError(reason: string, terminalId: string, question: string | undefined): Outcome<never, "harness-prompt-open">`
- Uses:
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01)
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>` (M3-S5-T01)
  - `TellAnswer` in `src/shared/delivery.ts`: `type TellAnswer = { status: "submitted" | "refused" | "not-known"; written: "all" | "part" | "none"; reason?: string }` (M3-S5-T01)
  - `InputRefusal` in `src/supervisor/delivery/input-check.ts`: `type InputRefusal = "prompt-open" | "state-unknown" | "not-idle" | "other-terminal"` (M3-S5-T04)
  - `lastAgentStatus` in `src/controller/agent-status/receive.ts`: `lastAgentStatus(workspaceId: string): Found<AgentStatus & { receivedAt: number }>` (M3-S4-T07)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** A person whose text was refused at a question gets the question and the terminal, and an authorization for an ended terminal reaches no supervisor.

**Steps**
1. In `say`, when `authorization` has a value, compare it with `agentTerminalId(controller, workspaceId)` before the link request. If no agent terminal is found or the two differ, send nothing and return `refusalError("other-terminal", authorization, undefined)` (DLV-17).
2. Export `refusalError`. The message is, by `reason`: for `prompt-open` the text `The harness asks: "<question>". Terminal: <terminalId>.`; for `state-unknown` the text `The agent state is not known. Terminal: <terminalId>.`; for `other-terminal` the text `The input authorization is for a terminal that is not the present agent terminal.`
3. The question is text from outside: make it with `stripControlCharacters(outsideText(question, "agent"))`, replace each `"` by `'`, and cut it after 200 characters. Without a question, write `The harness asks a question.` in place of the first sentence.
4. In `say`, when the answer of `agent.tell` is `refused` with the reason `prompt-open`, `state-unknown` or `other-terminal`, return `refusalError` with that reason, the identifier of the agent terminal, and `message` of `lastAgentStatus(workspaceId)` if the status is found.
5. Leave the reason `not-idle` as M3-S5-T01 made it: the `Delivery` has `status: "failed"` and the cause.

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

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the message that the person sent is in no error and in no log.
- [ ] `say.ts` has no second place that makes the error `harness-prompt-open`.

**Out of scope.** The option `--force` of the command line (M3-S5-T04c). The same error for `queue.send` (M3-S5-T10).

### M3-S5-T04c Answer a question of the harness with send --force

- Size: small
- Depends on: M3-S5-T04b
- Implements: none
- Secondary: DLV-16, DLV-17
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force"; docs/build/conventions.md section 7
- Files: change `src/cli/commands/messages.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `mindhead send` in `src/cli/commands/messages.ts`: `mindhead send <workspace> <text> [--force]`
- Uses:
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]` (M3-S5-T01)
  - `agent.say` in `src/shared/api/messages.ts`: `agent.say({ id: string; text: string; force?: string }): Delivery` (M3-S5-T01)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: number; hosts: Host[]; projects: Project[]; workspaces: Workspace[] }` (M3-S1-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)

**Goal.** `mindhead send <workspace> <text> --force` shows the question that the person answers, and sends the text with the identifier of the terminal that the command saw.

**Steps**
1. In the `run` of `send` with `--force`, call the method `state` first and take the workspace. The agent terminal is the entry of `terminals` with `kind: "agent"` and `running: true`.
2. Without such an entry, call nothing more and fail with the text `The workspace <name> has no running agent.` and the exit code 1.
3. Write one line to standard error before the call: `The harness asks: "<agent.message>"` if `agent.state` is `waiting` and `agent.message` is there, `The agent state is not known.` if `agent.state` is `unknown`, and no line in each other state.
4. Call `agent.say` with `{ id, text, force: <the id of the terminal entry> }`. Remove the failure that M3-S5-T01 gave for `--force`.
5. Without `--force`, call `agent.say` without `force`, as before. The error `harness-prompt-open` goes to standard error in the error form of the command line, with the exit code 1.
6. In the end-to-end test, start a workspace with `startScriptedWorkspace(target, { prompt: "$ !ask go", name: "demo" })` in `forEachTarget("delivery", ...)`, and wait with `waitForText(workspace, "? go [y/n]")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-16: send without --force at a question is refused` | `tests/e2e/delivery.test.ts` | After step 6, `runCli(["send", "demo", "y"])` has `exitCode` 1, its `stderr` contains `The harness asks: "go"`, and `waitForText(workspace, "answer:", 2000)` gives `failure` with `not_seen`. |
| `DLV-16 DLV-17: send --force answers the question of the harness` | same | After step 6, `runCli(["send", "demo", "y", "--force"])` has `exitCode` 0 and its `stderr` contains `The harness asks: "go"`. Then `waitForText(workspace, "answer: y")` gives `success`. |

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
- Files: create `src/supervisor/delivery/input-field.ts`; create `src/supervisor/delivery/input-field.test.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/delivery/deliver.test.ts`

**Goal.** A retry sends only `Enter` if the text is still in the input field, and nothing if the supervisor cannot tell.

**Steps**
1. In `input-field.ts`, export `type FieldContent = { kind: "text"; text: string } | { kind: "not-known"; cause: string }` and `previousText(field: FieldContent, text: string): "present" | "absent" | "not-known"`. An empty field is `absent`. The same text is `present`, without a difference in line ends and in white space at a line end. Each other text is `not-known`.
2. In `generic.ts`, export `readGenericField(terminal): FieldContent`. The field starts at the last position of the sequence `ESC ] 133 ; B BEL` and ends at the cursor. Record this position with a handler for OSC 133 of the headless terminal, as a marker that moves with the lines. No mark, a mark that left the buffer, or a text of the form `[Pasted <n> characters]` gives `not-known`.
3. Join lines that the terminal wrapped, with the wrap flag of the headless terminal, so that a long line is one line.
4. A definition without an adapter for its input field always gives `not-known`.
5. In `tell`, with `retry: true` and no entry `submitted`: read the field after the input check. `present` writes only `Enter` (DLV-20). `absent` writes the text again and then `Enter` (DLV-21). `not-known` without an authorization writes nothing and answers `not-known` with `part` (DLV-22).
6. With an authorization and `not-known`, write the text and `Enter`, because the person looked at the terminal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-20: a text that is still in the field needs only Enter` | `src/supervisor/delivery/deliver.test.ts` | A question stops the first request after the paste. It goes away. The retry writes only 0x0D. |
| `DLV-21 DLV-42: a copy in old output is not the input field` | same | The field is empty, and the same text is in an earlier line of the output. The retry writes one paste and 0x0D. |
| `DLV-22: a field that cannot be read gets no input` | same | With `[Pasted 1200 characters]`, the retry writes nothing and answers `not-known`. |
| `DLV-42: only the text after the mark counts` | `src/supervisor/delivery/input-field.test.ts` | A real headless terminal with a prompt mark, output above it, and a field of three wrapped lines gives exactly the text of the field. |

**Acceptance**

```sh
bun test src/supervisor/delivery/deliver.test.ts src/supervisor/delivery/input-field.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No search in the full screen or in the scroll buffer decides about the previous text.
- [ ] A field with a different text is never submitted.

**Common mistakes.** A draft of a person in the field is not the previous text and not an empty field. It gives `not-known`.

### M3-S5-T06 Wait for a draft, the task prompt and a usage limit

- Size: medium
- Depends on: M3-S5-T05
- Implements: DLV-14, DLV-15, DLV-45
- Read: docs/specs/agents/delivery.md section 4 "Delivery order and delays"; docs/specs/workspaces/lifecycle.md section 4.6
- Files: create `src/supervisor/delivery/delays.ts`; create `src/supervisor/delivery/delays.test.ts`; change `src/shared/delivery.ts`; change `src/supervisor/delivery/deliver.ts`; change `src/supervisor/others.ts`; change `src/controller/harnesses/start-agent.ts`

**Goal.** An automatic delivery does not disturb a person who types, does not come before the task prompt, and can start one turn after a usage limit.

**Steps**
1. In `delays.ts`, export `DRAFT_LIMIT_MS = 180000 // DLV-14` and `class Drafts` with `input(terminalId, bytes: Uint8Array): void` for each input of a client, `submitted(terminalId)`, and `state(terminalId): { draft: boolean; lastInputAt?: number }`. Printed characters and a paste make a draft. `Enter` and `Ctrl-C` end it. If `readGenericField` gives text that no client typed, this is also a draft, except the text of the present delivery that is still in the field from its earlier try.
2. Automatic delivery with a draft and a last terminal input or output less than 180000 ms ago gives `refused` with the reason `draft`. Without a draft there is no delay. A delivery of a person with an authorization does not wait.
3. For the prompt route `type`, `startAgent` of `src/controller/harnesses/start-agent.ts` gives the typed prompt to the supervisor with the field `typed` of `term.open`. The supervisor writes it as a delivery with the identifier `task-<workspace identifier>` when the harness is ready for input, and sends the event `told`. While it waits, each other delivery gives `refused` with the reason `task-prompt` (DLV-15).
4. Add the field `limitTry: boolean` to `agent.tell`. In the state `limited`, an automatic delivery with `limitTry: true` is accepted one time for each period of `limited` (DLV-45). A second one gives `not-idle`. The check for an open question still applies.
5. Add `drafts: string[]` to the answer of `others` in `src/supervisor/others.ts`: the title of each terminal with a draft. The effect of `restart` then names them. If M2 made the request `others`, change it there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-14: a recent draft delays automatic delivery` | `src/supervisor/delivery/delays.test.ts` | A typed text without `Enter`. At 179999 ms after the last activity the answer is `refused` with `draft`, at 180000 ms the delivery goes on to the next check. |
| `DLV-15: other messages wait for the task prompt` | same | With a typed task prompt that is not submitted, a message gives `task-prompt`. After the event `told`, it is accepted. |
| `DLV-45: one delivery is accepted in the state limited` | same | Without `limitTry` nothing is written. With it, the first is submitted and the second gives `not-idle`. After `prompt-open`, nothing is written. |
| `DLV-14: the effect of a restart has the draft` | same | A terminal with a draft is in `drafts` of `others`. After `Enter` it is not. |

**Acceptance**

```sh
bun test src/supervisor/delivery/delays.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The times come from the `Clock` of the supervisor.
- [ ] The controller decides when a limit ended (T08). The supervisor does not guess it from the screen.

**Out of scope.** The provider status and the limit tries (M5-S6).

### M3-S5-T07 Keep the message queue in the store

- Size: medium
- Depends on: M3-S5-T01
- Implements: DLV-2, DLV-23, DLV-24, DLV-49
- Read: docs/specs/interfaces/server-interface.md table 9 rows `queue.*`, table 16 rows `QueueEntry`, `TakenOut`, and table 21; docs/specs/interfaces/data-model.md table 4 rows "Queue entry", "Queue status"
- Files: create `src/shared/api/queue.ts`; create `src/controller/delivery/queue.ts`; create `src/controller/delivery/queue.test.ts`; create `src/controller/delivery/queue-calls.ts`; change `src/controller/server-interface/state.ts`

**Goal.** The messages of a person for an agent are in the store in their sequence, with fixed limits.

**Steps**
1. In `src/shared/api/queue.ts`, define `queue.add`, `queue.update`, `queue.hold`, `queue.move`, `queue.delete`, `queue.clear`, `queue.putBack` and `queue.pause` (class `record`) with the parameters and results of table 21.
2. In `queue.ts`, export `QUEUE_LIMIT = 100` and `MESSAGE_LIMIT = 100000` (DLV-49, characters as code points) and `class MessageQueue` over the store. Each function changes its records in one transaction.
3. `add` puts the entry at the end of the ordinary entries, with a new delivery identifier. Entry 101 and a text of 100001 characters give `failure("resource-limit", ...)` with the limit in the message. An empty text gives `parameter-not-valid`.
4. One revision counts all changes of the queue of a workspace. It is in the record Queue status, and each `QueueEntry` in the state has it. `update`, `move`, `delete` and `clear` with a different revision give `revision-old` and change nothing.
5. `update` gives the entry a new delivery identifier (DLV-2) and removes the mark `maybe`. It refuses an entry whose delivery is active with `state-not-permitted`. `move` writes all new positions in one transaction. `putBack` restores the entries of `TakenOut` at their positions.
6. `hold` keeps the entry from automatic delivery while a client edits it. The hold is in memory, belongs to the client identifier, and ends after 300000 ms.
7. `pause` stores the pause in Queue status. In `queue-calls.ts`, export `queueHandlers(controller)` and add them to `productHandlers`. Add the row `queueEntry` to the result of `state`, in the sequence of delivery.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-23 DLV-24: the entries keep their sequence after a restart` | `src/controller/delivery/queue.test.ts` | Two entries, then a new controller on the same store: both are there in the first sequence. |
| `DLV-23 DLV-49: message 101 and a text above 100000 characters are refused with the limit` | same | 100 entries, one with 100000 characters, are accepted. The next gives a failure with `100`. After a delete, 100001 characters give a failure with `100000`. The same 99 entries are there after a restart. |
| `DLV-2: a changed text gets a new delivery identifier` | same | After `update`, the entry has a different identifier and the second entry has its old one. |
| `DLV-24: an old revision changes nothing` | same | Two clients read revision 4. The first deletes an entry. `move` of the second with 4 gives `revision-old`. |

**Acceptance**

```sh
bun test src/controller/delivery/queue.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] A position is never the identity of an entry.
- [ ] A refused message is not cut and not stored.

**Out of scope.** Send now (T10). The delivery itself (T08).

### M3-S5-T08 Deliver the queue when the agent is idle

- Size: medium
- Depends on: M3-S5-T06, M3-S5-T07
- Implements: DLV-27, DLV-31, DLV-32, DLV-33, DLV-34
- Read: docs/specs/agents/delivery.md section 4 "Delivery order and delays"
- Files: create `src/controller/delivery/scheduler.ts`; create `src/controller/delivery/scheduler.test.ts`; change `src/server/serve.ts`; change `tests/e2e/delivery.test.ts`

**Goal.** The controller sends the head of the queue when the agent is ready, one at a time.

**Steps**
1. In `scheduler.ts`, export `IDLE_WAIT_MS = 3000 // DLV-32`, `AFTER_SUBMIT_WAIT_MS = 120000 // DLV-34` and the pure `isEligible(input: DeliveryFacts, now: number): { ok: true } | { ok: false; cause: string; again?: number }`. `DeliveryFacts` has the agent view, `idleSince`, `active`, `lastSubmitAt`, `turnSinceSubmit`, `paused` and `limitEnded`. `again` is the time of the next check.
2. Rules in this sequence: a paused queue; an active request (DLV-27); a state other than `idle`; a turn of a confirmed delivery that has not ended (DLV-31); after a turn, less than 3000 ms of `idle` (DLV-32); no turn since the submission and less than 120000 ms after it (DLV-34).
3. In the state `limited` with `limitEnded: true`, one delivery is eligible without the wait of 3000 ms, with `limitTry: true`. `limitEnded` comes from the interface `LimitInfo` with the method `ended(workspaceId): boolean`. Its stand-in always gives `false`. M5-S6 gives the real one.
4. `turnSinceSubmit` becomes `true` when a status of the state `working` or `waiting` comes after the submission, or when a structured signal of a turn end is newer than it.
5. Export `class DeliveryScheduler` with a loop for each workspace that runs on a status change, on a queue change and on `again`. It stores `active` with the delivery identifier before it sends `agent.tell` with `automatic: true`, `recordCheck: true` and `keep`.
6. `submitted` removes the entry in the same transaction that stores `lastSubmitAt` (DLV-33). `refused` keeps the entry with the cause of its wait. An answer that is lost keeps `active` for T09.
7. Start the scheduler in `serveController` of `src/server/serve.ts`. An error in the loop of one workspace is logged and does not stop the others.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-27: only one automatic request is active` | `src/controller/delivery/scheduler.test.ts` | With a held request, a second entry causes no `agent.tell`. It goes out after the end of the first. |
| `DLV-31 DLV-32 DLV-33: no delivery during a turn and for 3 seconds after it` | same | After `submitted` the entry is gone. During `working` nothing is sent. After `idle`, nothing at 2999 ms and one request at 3000 ms. |
| `DLV-34: without a new turn the next delivery waits 120 seconds` | same | The agent stays `idle` after a submission. Nothing at 119999 ms, one request at 120000 ms. |
| `DLV-45: after the end of a limit one entry goes out` | same | `limited` with two entries sends nothing. With `limitEnded` it sends one with `limitTry`. The second waits for the next turn. |
| `DLV-33: two queued messages arrive in sequence` | `tests/e2e/delivery.test.ts` | During a turn, `queue.add` two times. The scripted harness shows both prompts in sequence, each one time, and the queue is empty. |

**Acceptance**

```sh
bun test src/controller/delivery/scheduler.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each entry that waits has a cause in words in the state.
- [ ] `isEligible` reads no clock and no store.

### M3-S5-T09 Repeat a delivery that got no answer

- Size: medium
- Depends on: M3-S5-T08
- Implements: DLV-10, DLV-11, DLV-12, DLV-43
- Read: docs/specs/agents/delivery.md section 4 "Delivery identity and retries"
- Files: create `src/controller/delivery/retry.ts`; create `src/controller/delivery/retry.test.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/say.ts`; change `src/controller/delivery/queue.ts`

**Goal.** A lost answer leads to a repeat with the same identifier, and after that to the mark `maybe`, but never to a second message.

**Steps**
1. In `retry.ts`, export `deliverWithRetry(send: (request) => Promise<Outcome<TellAnswer>>, request, waitForLink: () => Promise<boolean>): Promise<{ status: "sent" | "maybe" | "waits" | "failed"; cause?: string }>`. The scheduler and `say` use it.
2. First request: `recordCheck: true`, `retry: false`. If it is `unknown`, wait for the link up to 60000 ms, then send the same `deliveryId` with `retry: true` and `recordCheck: true` (DLV-10).
3. If a request gives `refused` with `record-not-saved`, send the same `deliveryId` with `retry: true` and `recordCheck: false`. If this one gives `unknown`, the result is `maybe` (DLV-11).
4. An answer `not-known` of the supervisor gives `maybe` (DLV-43). A second `unknown` also gives `maybe`. There are at most three requests.
5. For a queue entry, store the mark `maybe` with the cause. The entry stays in the queue at its position. The scheduler passes over a `maybe` entry and does not send it again. The entries after it also wait, because their sequence can depend on it. Only `queue.send` (T10), a change of the text or a delete ends this (DLV-12).
6. For `say` without a queue entry, make a queue entry with the mark `maybe` and the same delivery identifier, so that the person sees it.
7. After a restart of the controller, an entry with a stored `active` delivery starts at the first repeat (`retry: true`) with its stored identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-10: a repeat has the same delivery identifier` | `src/controller/delivery/retry.test.ts` | The answer of the first request is dropped. The second request has the same `deliveryId` and `retry: true`. |
| `DLV-11: a repeat without the record check and without an answer is maybe` | same | `record-not-saved`, then no answer. The third request does not come, and the entry has the mark `maybe`. |
| `DLV-12: a maybe entry is not sent automatically` | same | The agent stays `idle` for 10 minutes on the test clock. No `agent.tell` goes out. |
| `DLV-43: the answer not known keeps a maybe entry` | same | For an entry of the queue and for a `say`, the queue has one entry with `maybe` and the identifier of the delivery. |
| `DLV-10: a restart of the controller continues with the same identifier` | same | The controller ends after the request. The next one sends the same identifier with `retry: true`. |

**Acceptance**

```sh
bun test src/controller/delivery/retry.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No code makes a new delivery identifier for a repeat.
- [ ] `failed` is used only if nothing or only a part without `Enter` was written.

**Common mistakes.** A lost answer is not a refusal. Do not put the entry back as if nothing occurred.

### M3-S5-T10 Send one message before the others

- Size: medium
- Depends on: M3-S5-T09
- Implements: DLV-25, DLV-26
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source", last two paragraphs; docs/specs/interfaces/server-interface.md table 21 row `queue.send`
- Files: create `src/controller/delivery/send-now.ts`; create `src/controller/delivery/send-now.test.ts`; change `src/shared/api/queue.ts`; change `src/controller/delivery/queue.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/say.ts`

**Goal.** A person selects a message, and the controller tries it at once. If this is not possible, it keeps its place before the ordinary entries.

**Steps**
1. Define `queue.send` (class `delivery`) with `{ workspaceId: string; id?: string; text?: string; force?: string }` and the result `Delivery`. Exactly one of `id` and `text` is necessary.
2. In `send-now.ts`, export `sendNow(controller, params, context): Promise<Outcome<Delivery, ErrorCode>>`. With `text`, make an entry first, so that the text is in the store before the try. The limits of DLV-49 apply.
3. The try goes before each ordinary entry. If an automatic request is active, wait for its end first (DLV-27). Use `deliverWithRetry` of `src/controller/delivery/retry.ts` with `automatic: false`, and with the authorization if there is one.
4. A `maybe` entry goes out with its present identifier and `retry: true`. With an authorization, the person looked at the terminal, and a `not-known` field does not stop it.
5. `sent` removes the entry. A refusal because of the state, a draft or the task prompt gives `waits`: set the mark of Send now with the time, and put the entry after the earlier marked entries and before the ordinary ones (DLV-25). The answer has `queueId`, `position` and `cause`.
6. The scheduler takes marked entries first, by the rules of `isEligible`.
7. `agent.say` now calls `sendNow` with `text`. Thus a text for a working agent waits in the queue, and the answer is `waits` and not `failed`. At a harness prompt or in `unknown` without an authorization, a call with a text gives the error `harness-prompt-open` as before and keeps no entry. A `queue.send` with `id` gives `waits` there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-26: Send now is tried before the ordinary entries` | `src/controller/delivery/send-now.test.ts` | Two ordinary entries. `queue.send` for the second gives a request with its identifier and none for the first. |
| `DLV-25: a deferred entry is after the earlier deferred ones` | same | One deferred entry and two ordinary ones. Send now for the second ordinary one at a question gives the sequence: earlier deferred, this one, the ordinary one. |
| `DLV-12: Send now repeats a maybe entry` | same | When the terminal can accept it, one request with the same identifier and `retry: true` goes out, and the entry is removed. |
| `DLV-27: Send now waits for an active automatic request` | same | With a held automatic request, the request of Send now goes out after its end. |

**Acceptance**

```sh
bun test src/controller/delivery/send-now.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The text of `agent.say` is in the store before the first byte goes out.
- [ ] No answer `failed` leaves an entry in the queue.

### M3-S5-T11 Accept an input authorization only from a person

- Size: medium
- Depends on: M3-S5-T10
- Implements: DLV-46, DLV-47, DLV-48
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source"; docs/specs/agents/agent-status.md section 4.10
- Files: create `src/controller/delivery/authorization.ts`; create `src/controller/delivery/authorization.test.ts`; change `src/controller/delivery/send-now.ts`; change `src/controller/delivery/scheduler.ts`; change `src/supervisor/delivery/input-check.ts`; change `tests/e2e/delivery.test.ts`

**Goal.** Only a person can permit input at a question, and a harness without a structured source gets each message by hand.

**Steps**
1. In `authorization.ts`, export `type Actor = { kind: "person"; client: string } | { kind: "agent"; workspaceId: string } | { kind: "automatic"; name: string }` and `authorize(actor: Actor, force: string | undefined): Outcome<Authorization | undefined, "not-permitted">`. Only `authorize` makes an `Authorization` (a class with a private constructor: terminal identifier and one use).
2. `force` from an actor other than `person` gives `not-permitted` (DLV-48). The handlers of the server make the actor `person`. A request over a link makes the actor `agent`. The scheduler and later schedules make `automatic`. No parameter of a request selects the actor.
3. `sendNow` and `deliverWithRetry` take `Authorization` and not a text. An authorization is used for one delivery identifier. A repeat of the same delivery can use it again, a different one cannot (DLV-47).
4. In the supervisor, `input-check.ts` keeps for each agent terminal without a structured source which `deliveryId` used an authorization, and accepts each `deliveryId` one time.
5. `isEligible` in `scheduler.ts` gives `ok: false` with the cause `The harness has no structured source. Select Send now for each message.` if the definition has none (DLV-46). There is no `again`.
6. The CLI prints this cause for `send` without `--force` to such a harness, and names `--force`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-46: a harness without a structured source gets no automatic message` | `tests/e2e/delivery.test.ts` | A workspace with the harness `shell` and two entries. Each entry shows the cause of DLV-46 in the state, and the terminal has no input. |
| `DLV-47: one authorization sends one message` | same | `queue.send` with `force` for the first entry puts only this text into the shell. The second entry stays with its cause. |
| `DLV-48: an agent, an orchestrator and an automatic operation cannot authorize` | `src/controller/delivery/authorization.test.ts` | The actors `agent` (three roles) and `automatic` with `force` give `not-permitted`, and no `agent.tell` goes out. |
| `DLV-47: a second delivery cannot use the same authorization` | same | Two delivery identifiers with one `Authorization` object: the second gives a refusal. |

**Acceptance**

```sh
bun test src/controller/delivery/authorization.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `Authorization` cannot be made outside `authorization.ts`.
- [ ] The log has each authorization with the workspace and without the text.

**Out of scope.** The agent command `send` (M5-S1). It uses the actor `agent`.

### M3-S5-T12 Deliver Mindhead news with the queue

- Size: medium
- Depends on: M3-S5-T08, M3-S5-T09
- Implements: DLV-28, DLV-29, DLV-30, DLV-35
- Read: docs/specs/agents/delivery.md section 4 "Agents without a structured source", last paragraph; docs/specs/interfaces/data-model.md table 4 row "Agent message"
- Files: create `src/controller/delivery/news.ts`; create `src/controller/delivery/news.test.ts`; change `src/controller/delivery/scheduler.ts`; change `src/controller/delivery/scheduler.test.ts`

**Goal.** Messages of the controller for an agent go out together in one delivery and compete with the queue by time.

**Steps**
1. In `news.ts`, export `class NewsQueue` over the record kind Agent message with `add(workspaceId: string, message: { text: string; source: string }): Promise<Outcome<string, "store-not-writable">>`. It stores the message with a long identifier, the time and no group.
2. Export `nextBatch(workspaceId): Outcome<Found<{ group: string; deliveryId: string; at: number; text: string }>>`. If a group from an earlier try exists, return exactly this group (DLV-30). Else put all messages without a group into a new group in one transaction, with one delivery identifier (DLV-29).
3. `at` is the time of the oldest message of the group. `text` is `[Mindhead]`, then each message in the sequence of its time, with one empty line between them.
4. In `scheduler.ts`, after the entries with the mark of Send now, compare `at` of the news with the time of the head of the queue. The older one goes first (DLV-28). With the same time, the news go first (DLV-35). A paused queue does not hold back news.
5. After `sent`, delete the messages of the group in one transaction. With `maybe`, mark the group with `maybe` and tell the person one time. It is not sent again by itself, and new messages make a new group.
6. `OrchestratorNews` of `src/controller/agent-status/notices.ts` keeps its stand-in. M5-S3 connects it to `NewsQueue`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-28: the older of news and queue goes first` | `src/controller/delivery/scheduler.test.ts` | News at 100 and an entry at 200, then the reverse. The first request has the older one in each case. |
| `DLV-35: at the same time news go first` | same | Both at 100: the first request has the news. |
| `DLV-29: all waiting news go in one delivery` | `src/controller/delivery/news.test.ts` | Three messages give one request with three texts in sequence. |
| `DLV-30: a retry has the original group` | same | The answer is dropped, and a fourth message comes. The repeat has the same identifier and three texts. The fourth goes in the next delivery. |

**Acceptance**

```sh
bun test src/controller/delivery/scheduler.test.ts src/controller/delivery/news.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The text of the news is made one time for each group and is the same in each repeat.
- [ ] Each text from an agent in a message went through `quoteAgentText` before `add`.

**Out of scope.** The contents of the news and the board (M5-S3).

### M3-S5-T13 Quote text of an agent

- Size: small
- Depends on: M3-S5-T01
- Implements: DLV-36, DLV-37, DLV-38, DLV-40
- Read: docs/specs/agents/delivery.md section 4 "Quotes of agent text"
- Files: change `src/shared/quote.ts`; change `src/shared/quote.test.ts`; change `src/shared/outside-text.ts`; change `src/controller/agent-status/receive.ts`; change `src/controller/agent-status/receive.test.ts`; change `src/controller/agent-status/news.ts`

**Goal.** Text from an agent cannot look like text of Mindhead and cannot change a display.

**Steps**
1. In `src/shared/outside-text.ts`, make `stripControlCharacters` remove the four groups: U+0000 to U+001F, U+007F to U+009F, U+2028 to U+202E and U+2066 to U+2069. Line feed and tab stay. A carriage return with a line feed becomes one line feed.
2. In `src/shared/quote.ts`, `quoteAgentText(text: OutsideText): string` uses it and puts `> ` before each line, also before an empty one and before the last one.
3. Export `quoteCommand(command: OutsideText): string`. Remove the control characters. The delimiter has one backtick more than the longest sequence of backticks in the command, and at least 3. The form is the delimiter, a line feed, the command, a line feed, the delimiter.
4. In `receive.ts`, apply `stripControlCharacters` to `message` and `cause` of a status before `limitDetail` (DLV-38). The controller does this, because the agent can change what the supervisor sends.
5. In `news.ts`, use `quoteCommand` for the question of `waiting`, because it usually contains a command, and `quoteAgentText` for other texts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DLV-36: only line feed and tab stay from the control characters` | `src/shared/quote.test.ts` | A text with each character of the four groups gives a text with only U+0009 and U+000A of them. |
| `DLV-37: each line of a quote starts with the mark` | same | Three lines, one of them empty, and a line that starts with `[Mindhead]` each start with `> `. U+2028 cannot make a line without the mark. |
| `DLV-40: the delimiter is longer than each backtick sequence` | same | A command with 3 backticks gives delimiters of 4. One with 7 gives 8. One without backticks gives 3. |
| `DLV-38: the status message has no control characters` | `src/controller/agent-status/receive.test.ts` | A raw status with U+0007, U+009B and U+202E in `message` gives a message without them. The tab and the line feed stay. |

**Acceptance**

```sh
bun test src/shared/quote.test.ts src/controller/agent-status/receive.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `src/shared/quote.ts` is the only place that adds `> ` or a delimiter to agent text for an agent.
- [ ] The CLI display with visible signs (`src/cli/quote.ts`) stays separate.

### M3-S5-T14 Show and change the queue from the command line

- Size: medium
- Depends on: M3-S5-T10, M3-S5-T11
- Implements: CLI-21, CLI-23, CLI-24, DLV-39
- Read: docs/specs/interfaces/command-line.md table 4 and table 8
- Files: change `src/cli/commands/messages.ts`; create `src/cli/commands/queue.ts`; create `src/cli/commands/queue.test.ts`; change `src/cli/output.ts`; change `tests/e2e/delivery.test.ts`

**Goal.** A person sees and changes the queue of one workspace, and each result of a message has its own words and exit code.

**Steps**
1. In `messages.ts`, `say --queue` calls `queue.add` and ends with a wait (exit code 3) and the position. `send` and `say` without it call `agent.say`.
2. The exit codes: `sent` and `started` 0, `failed` 1, `maybe` 2, `waits` 3. For `maybe`, the text is that the CLI cannot tell if the message arrived, and that the person must look in the terminal with `mindhead attach <name>` before a new try (DLV-39).
3. A lost answer of the server to `agent.say` or `queue.send`: send the call again with the same operation identifier up to 2 times. The operation record of M3-S1 returns the recorded result, thus no second delivery starts. If all are lost, end with 2 and the same words.
4. In `queue.ts`, export `QUEUE_COMMANDS` and add it to `MESSAGE_COMMANDS`. `queue [workspace]` prints position, text (at most 60 characters), status and cause of the wait, and the word `paused` for a paused queue.
5. `queue add`, `edit`, `move`, `now`, `rm`, `clear`, `pause` and `resume` use the methods `queue.*`. `edit`, `move`, `now` and `rm` take a position. The command reads the queue, finds the entry at this position, and sends its identifier and the revision.
6. The CLI has no data of its own, thus it cannot know which list the person saw. `queue` prints `Queue revision <n>` on standard error, and the commands with a position accept `--revision <n>`. A different present revision changes nothing, prints the new list and ends with 1. Without the option, a position outside the present list and a change between the read and the call are refused in the same way.
7. `queue clear` shows the entries and uses the yes or no question of `src/cli/confirm.ts` with the list as the effect. `queue rm` prints the deleted text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-21: say --queue puts the text into the queue during a turn` | `tests/e2e/delivery.test.ts` | During a turn, the exit code is 3, the text is in `queue`, and the terminal does not have it yet. |
| `CLI-23: an old position is refused` | `src/cli/commands/queue.test.ts` | `queue` shows 3 entries and the revision 3. A second client deletes the first. `queue now red 2 --revision 3` ends with 1, prints the new list, and sends nothing. The same occurs for the position 3 without the option. |
| `CLI-23: edit and move change the shown sequence` | same | With a paused queue and two entries, `edit` the first and `move` it to 2. `queue` shows the new text at 2. `queue move red one two` names the incorrect part. |
| `CLI-24: pause, resume and clear change only one queue` | same | With entries for two workspaces, `pause` and `clear` for the first leave the second queue and its delivery unchanged. |
| `CLI-43 CLI-45 CLI-52: the four results have their code and words` | same | `send` with success, refusal, delay and a dropped answer gives 0, 1, 3 and 2 with the words of the rows of table 8. |
| `DLV-39: maybe tells the person to look in the terminal` | same | The output has the words and the `attach` command, and no word of success. |

**Acceptance**

```sh
bun test src/cli/commands/queue.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 6 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] A command that changes the queue names the entry by its identifier in the call.

**Out of scope.** `template`, `--template` and `--set` (M5-S10).

### M3-S5-T15 Add the demonstration of the delivery

- Size: small
- Depends on: M3-S5-T12, M3-S5-T13, M3-S5-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s5.ts`

**Goal.** One script shows messages that arrive one time, wait, and are not known.

**Steps**
1. Use `dist/mindhead` with a temporary `MINDHEAD_HOME` and the scripted harness from `writeScriptedDefinition` of `src/testing/scripted-harness/definition.ts`. Make the workspace `demo`.
2. Step 1 sends `$ echo one` to the idle agent and prints the exit code 0 and the output. Step 2 starts a turn with `$ sleep 5`, sends two messages with `say --queue`, prints `mindhead queue demo` and the exit code 3, and waits until both arrived in sequence.
3. Step 3 pauses the queue, adds two messages, moves the second to position 1, ends the server, starts it again, and prints the same sequence. Then it resumes the queue.
4. Step 4 opens a question with `$ !ask go`, sends `y` without `--force` and prints the exit code 1 with the question. Then it sends `y --force`, and prints `answer: y`.
5. Step 5 makes the directory of the delivery record refuse writes with a command in the shell, and prints that a message still has one marker or the word `maybe`, and never two markers.
6. Remove the objects of the workspace, stop the server and print `M3-S5 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s5.ts
bun run check
```

Expected: the script prints five lines `STEP <n> OK` and `M3-S5 DEMO PASSED`; `bun run check` exits with 0.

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
