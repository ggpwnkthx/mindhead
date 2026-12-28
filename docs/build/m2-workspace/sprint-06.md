# M2-S6 Link reliability and forwards

Milestone: M2 workspace
Sprint: M2-S6
Depends on: M2-S5
Requirements: CMP 23-27; TRN 43-49; LNK 15-30, 32-36, 41-43
Specifications: docs/specs/controller/components.md, docs/specs/hosts/transport.md, docs/specs/interfaces/link-messages.md
Tasks: 15
New dependencies: none

## Goal

The link carries TCP connections to and from a workspace, with a limit for the data that waits.
A repeated request has no second effect, and a lost event makes the controller open a new link.
A loss of the link or of the controller ends no terminal and no process of the workspace.

## Prerequisites

The link of M2-S5 answers `hello`, and a rootless Podman is on the machine.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace M2-S5
```

Expected: exit code 0; `true`; `0 requirements without a test`.

## Deliveries

- D1: A repeated request with the same operation identifier has no second effect (LNK-15 to LNK-22) (M2-S6-T04, M2-S6-T05, M2-S6-T06, M2-S6-T07)
- D2: State events have an instance and a revision, and the controller opens a new link after a missed event (LNK-23 to LNK-29; LNK-30 is carried) (M2-S6-T08, M2-S6-T09, M2-S6-T10, M2-S6-T11, M2-S6-T12)
- D3: The limits of LNK-33 to LNK-35 and LNK-41 to LNK-43 hold. LNK-32 and LNK-36 are carried (M2-S6-T10, M2-S6-T12, M2-S6-T13)
- D4: One bad frame closes only its link (M2-S6-T14)
- D5: When the controller stops or a link closes, the terminals and their processes stay (CMP-23 to CMP-27) (M2-S6-T14)
- D6: A forwarded connection carries bytes in both directions with the close rules of TRN-43 to TRN-49 (M2-S6-T01, M2-S6-T02, M2-S6-T03)

## Tasks

### M2-S6-T01 Carry forwarded connections over the link

- Size: medium
- Depends on: none
- Implements: TRN-43, TRN-44, TRN-45
- Read: docs/specs/hosts/transport.md section 4 "Forwarded connections" and table 2; docs/specs/interfaces/link-messages.md section 4 table "Ports and devices"
- Files: create `src/shared/forward-channel.ts`; create `src/controller/transport/forward.ts`; create `src/supervisor/forward.ts`; create `src/controller/transport/forward.test.ts`; change the frame dispatch of the link below `src/controller/transport/`; change the method table and the frame dispatch below `src/supervisor/`

**Goal.** A program on the controller machine exchanges bytes with a server on the other end of the link, and the end of each direction is correct.

**Steps**
1. In `src/shared/forward-channel.ts`, export `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }` and `class ForwardChannel` with the constructor `(channel: number, socket: ForwardSocket, send: (kind: 3 | 4, channel: number, payload: Uint8Array) => void)`. It opens no socket itself.
2. Give `ForwardChannel` the methods `fromSocket(data)`, which sends frames of kind 3 with at most 32768 bytes each, `socketEnded()`, which sends kind 4 with an empty payload, and `socketBroke()`, which sends kind 4 with the payload of one byte `01`.
3. Give it `fromLink(kind, payload)`: kind 3 writes to the socket; kind 4 with an empty payload calls `end()` and keeps the other direction open (TRN-44); kind 4 with one byte calls `reset()` (TRN-45). `isClosed()` is `true` after the end of the two directions or after a reset.
4. In `src/controller/transport/forward.ts`, export `openForward(link, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>`. It takes the next channel number from 1 and sends `tcp.open` with `{ channel, port }` and the time limit of 15 seconds.
5. In that function, a success response gives `success`, an error response gives `failure("refused", <error text>)`, and an unanswered request gives `unknown` with its cause. For `unknown`, send kind 4 with one byte, so that no half-open connection stays.
6. In `src/supervisor/forward.ts`, add the handler of `tcp.open`. It refuses a port that is not an integer from 1 to 65535, connects to `127.0.0.1:<port>` with `node:net` and `allowHalfOpen: true`, and answers only after the connection is open. `reset()` calls `resetAndDestroy()` of the socket.
7. In `src/controller/transport/forward.ts`, export `FIRST_SUPERVISOR_CHANNEL = 0x80000000 // TRN-43` and `handleDeviceOpen(link, opener: (port: number) => Promise<Outcome<ForwardSocket, "no_device">>, params: unknown)`. Check `params` with a `zod` schema. Refuse a channel below this value or in use, before the opener runs.
8. Register `device.open` on each link. The opener of the product gives `failure("no_device", ...)` for each port until M6-S2. Free the channel after a `failure`, an `unknown` or the end of the connection.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: the client gets the full answer after it ended its direction` | `src/controller/transport/forward.test.ts` | A server reads up to the end of the client direction, then sends 100000 bytes. The two ends run over an in-memory pair of byte streams with cuts. The client gets all bytes and then the end. |
| `TRN-45: a reset at the server resets the socket of the client` | same | The server sends 1000 bytes and calls `resetAndDestroy()`. The client gets the 1000 bytes and then the error `ECONNRESET`, not an end. |
| `TRN-44: a refused and an unanswered tcp.open are different` | same | A port without a listener gives `failure` `refused`. A test supervisor that does not answer gives `unknown` after the test clock moves 15 seconds. |
| `TRN-43: a reverse channel below the range or in use is refused` | same | `device.open` with the channel 5 gets an error, and the opener did not run. The first request with `0x80000000` echoes bytes, the second one gets an error, and the first still echoes. |
| `TRN-43: a reverse channel is free after its connection closed` | same | After the two directions ended, a new request with `0x80000000` succeeds. |

**Acceptance**

```sh
bun test src/controller/transport/forward.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `ForwardChannel` is the only place that decides about the end of a direction, and the two programs use it.
- [ ] The comparison of channels uses unsigned numbers: no bit operation makes `0x80000000` negative.

**Out of scope.** The limits for waiting data (M2-S6-T03). The listener on the machine of the person (M6-S1). The devices (M6-S2).

**Common mistakes.** Do not turn a broken connection into a normal end: a cut download then looks complete. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T02 Reach a server in a real workspace

- Size: small
- Depends on: M2-S6-T01
- Implements: TRN-44
- Read: docs/build/conventions.md section 6.4
- Files: create `src/testing/linked-workspace.ts`; create `tests/e2e/forwards.test.ts`

**Goal.** The end-to-end tests of this sprint have a workspace with an open link, and a forwarded connection reaches a server in it.

**Steps**
1. In `src/testing/linked-workspace.ts`, export `makeLinkedWorkspace(target): Promise<{ workspaceId: string; container: string; link: <the link type of M2-S5>; cleanup(): Promise<void> }>`. `target` comes from `forEachTarget` of `src/testing/e2e-target.ts`.
2. It calls `createWorkspaceObjects` of M2-S1 with a new workspace identifier, starts the main container with an engine command and opens the link. A step that gives `failure` or `unknown` ends the test with its message.
3. `cleanup()` closes the link and removes each engine object with the label of this workspace, also after a failure in the test.
4. In the test, start `python3 -m http.server 8000` in the main container with `term.open`, and send an HTTP request through `openForward` of `src/controller/transport/forward.ts`. Wait for the first answer with a time limit of 20 seconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: a forwarded connection reaches a server in a workspace` | `tests/e2e/forwards.test.ts` | The answer has the status 200 and the list of the directory. The engine report of the container has no published port. |
| `TRN-44: a port without a server is refused in a workspace` | same | `openForward` for the port 8001 gives `failure` `refused`. |

**Acceptance**

```sh
bun test tests/e2e/forwards.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] After the test, no container, volume or network with the label of the workspace is there.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T03 Limit the data that waits on a connection

- Size: medium
- Depends on: M2-S6-T01, M2-S6-T02
- Implements: TRN-46, TRN-47, TRN-48, TRN-49
- Read: docs/specs/hosts/transport.md section 4 "Forwarded connections", last three paragraphs, and table 2 row 5
- Files: create `src/shared/forward-budget.ts`; create `src/shared/forward-budget.test.ts`; change `src/shared/forward-channel.ts`; change `src/controller/transport/forward.ts`; change `src/supervisor/forward.ts`; change `src/controller/transport/forward.test.ts`

**Goal.** A connection that nobody reads cannot fill the memory or delay the other data of the link.

**Steps**
1. In `src/shared/forward-budget.ts`, export `TOTAL_SHARE_BYTES = 1048576`, `MINIMUM_SHARE_BYTES = 32768` and `SOCKET_WAIT_LIMIT_BYTES = 4194304`, each with its requirement in a comment, and `const CONFIRM_FUNCTION = "tcp.confirm"`.
2. Export `class ForwardBudget` for one link end: `open(channel)`, `close(channel)`, `queued(channel, bytes)`, `mayTake(channel): number`, `sent(channel, bytes)`, `confirmed(channel, bytes)`. A connection is busy if it has unconfirmed or queued data. The share is the larger of `MINIMUM_SHARE_BYTES` and `TOTAL_SHARE_BYTES` divided by the number of busy connections, rounded down.
3. Change `ForwardChannel`: it sends only `mayTake(channel)` bytes, keeps the rest in its queue, and calls `pause()` of the socket when the queue has more than 32768 bytes. A confirmation continues the queue and calls `resume()`.
4. After the socket accepted bytes, the receiver sends a frame of kind 5 with the number of bytes as 4 big-endian bytes. A confirmation of more bytes than are unconfirmed breaks the connection.
5. If more than `SOCKET_WAIT_LIMIT_BYTES` wait for a socket write, the receiver breaks the connection with `reset()` and kind 4 with one byte (TRN-48).
6. Add `CONFIRM_FUNCTION` to the function lists of the two sides in `hello`. If the other list does not have it, send no kind 5, and send data without a share (TRN-49).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-46: the unconfirmed data of 12 connections stays at 1 MiB or less` | `src/shared/forward-budget.test.ts` | 12 connections send without a limit, and each step confirms a part. After all 12 are busy and the earlier data is confirmed, the total is at most 1048576 in each later step. |
| `TRN-46: 40 busy connections can each use 32 KiB` | same | With 40 busy connections, `mayTake` of a new one is 32768. |
| `TRN-47: a download that nobody reads does not stop a second connection` | `src/controller/transport/forward.test.ts` | The first client pauses its socket during a transfer of 50 MiB. A request and an answer of 1 KiB on a second connection of the same link end. |
| `TRN-48: more than 4 MiB for one socket break the connection` | same | A test sender ignores the confirmations and sends 5 MiB to a socket that accepts nothing. The receiver resets this socket. A second connection continues. |
| `TRN-49: a supervisor without confirmations still forwards` | same | The test supervisor omits `tcp.confirm` in `hello`. A request and an answer of 200 KiB go through, and no frame of kind 5 goes to it. |

**Acceptance**

```sh
bun test src/shared/forward-budget.test.ts src/controller/transport/forward.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The three limits are constants with their unit and requirement.
- [ ] A budget belongs to one link end. No global variable holds it.
- [ ] `TRN-46` and `TRN-48` have no effect when the other end does not confirm.

**Common mistakes.** Do not confirm bytes when the frame arrives. Confirm them after the socket accepted them. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T04 Record each change with its operation identifier

- Size: medium
- Depends on: none
- Implements: LNK-16, LNK-19
- Read: docs/specs/interfaces/link-messages.md section 4 "The five repeat classes"; docs/specs/interfaces/data-model.md table 1 row "Operation identifier"
- Files: create `src/supervisor/operation-record.ts`; create `src/supervisor/operation-record.test.ts`; create `src/shared/change-answer.ts`

**Goal.** The supervisor writes the intention of each change to the disk before the change, and its result after it.

**Steps**
1. In `src/shared/change-answer.ts`, export the `zod` schema and type `ChangeAnswer = { state: "done"; result: unknown } | { state: "not_known"; message: string }`. This is the `r` part of the success response of each request of the class Change.
2. In `src/supervisor/operation-record.ts`, export `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">`. It uses `bun:sqlite` with `journal_mode=WAL` and `synchronous=FULL`, and one table with the columns `id` (primary key), `method`, `parameters_hash`, `result`, `started_at` and `ended_at`.
3. Export `const OPERATION_RECORD_PATH = "/home/agent/.mindhead/operations.db"`. The file has the mode `0600`, its directory `0700`.
4. Give `OperationRecord` the method `begin(id, method, params): Outcome<{ seen: "new" } | { seen: "ended"; result: unknown } | { seen: "open" }, "different_data" | "bad_identifier" | "not_saved">`. The hash is SHA-256 of the method and the parameters as JSON with sorted names, without the field `op`.
5. The same identifier with a different method or hash gives `failure("different_data", ...)` (LNK-19). An identifier that is not 32 hexadecimal digits gives `failure("bad_identifier", ...)`. A write that the disk refuses gives `failure("not_saved", ...)`.
6. Give it `end(id, result: unknown): Outcome<true, "not_saved">`, which writes the result and the end time in one transaction.
7. Delete entries that ended more than `OPERATION_KEEP_MS = 604800000` (7 days) ago when the record opens. An identifier whose time part is older than that gives `failure("bad_identifier", "the operation identifier is too old")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-16: the intention is on the disk before the change` | `src/supervisor/operation-record.test.ts` | A child process calls `begin`, prints a line and waits. The test ends it with `SIGKILL` and opens the file: the entry has the identifier and no result. |
| `LNK-16: the result is on the disk after the change` | same | The same with `end` before the line: the entry has the result, and `begin` with the same data gives `seen: "ended"` with it. |
| `LNK-19: an identifier with different data is refused` | same | `begin` with the same identifier and a different path, and with a different method, give `failure` `different_data`. A changed sequence of the names gives no failure. |
| `LNK-16: a disk that refuses the write is a failure` | same | With the file in a directory without write permission, `begin` gives `failure` and not `seen: "new"`. |

**Acceptance**

```sh
bun test src/supervisor/operation-record.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] No change can start without `seen: "new"` from `begin`.
- [ ] `ChangeAnswer` is the only form for "not known" in an answer: an error response always means that the change did not occur.

**Out of scope.** The use of the record by the methods (M2-S6-T05).

**Common mistakes.** The hash must not contain a secret value in plain text: write only the SHA-256 value to the file. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T05 Answer a repeated change without a second effect

- Size: medium
- Depends on: M2-S6-T04
- Implements: LNK-17, LNK-18
- Read: docs/specs/interfaces/link-messages.md section 4 "The five repeat classes" and table "Terminals"
- Files: create `src/supervisor/run-change.ts`; create `src/supervisor/run-change.test.ts`; change the file of the terminal methods below `src/supervisor/`; change the file below `src/controller/transport/` that sends link requests

**Goal.** A lost answer to `term.open` or `term.close` can be followed by the same request, and only one program starts or ends.

**Steps**
1. In `src/supervisor/run-change.ts`, export `runChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>`, with `OperationRecord` from `src/supervisor/operation-record.ts` and `ChangeAnswer` from `src/shared/change-answer.ts`.
2. For `seen: "new"`, call `act`, then `record.end`. A `failure` of `act` becomes a recorded failure and an error response. An `unknown` of `act` becomes `state: "not_known"` and has no result in the record.
3. For `seen: "ended"`, return the recorded result and call neither function. If the same operation still runs in this process, wait for it and give the same answer.
4. For `seen: "open"`, call `examine`. A found effect is recorded and returned. `found: false`, `failure` and `unknown` all give `state: "not_known"` and do not call `act` (LNK-18).
5. Let `term.open` and `term.close` go through `runChange`. Keep the operation identifier with each terminal in the terminal list. `examine` of `term.open` looks for a terminal with that identifier; `examine` of `term.close` looks for the recorded exit of the terminal generation.
6. In the controller, add `requestChange(link, method, params, op: string): Promise<Outcome<unknown>>`. It adds the field `op`, maps `done` to `success`, an error response to `failure("refused", <error text>)`, and `not_known` and an unanswered request to `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-17: a repeat of term.open after a lost answer starts one program` | `src/supervisor/run-change.test.ts` | The test drops the first response, opens a new link and sends the same request. A counter file that the program appends to has one line, and the two answers name the same terminal. |
| `LNK-17: a repeat of term.close gives the recorded result` | same | Two equal requests end the process one time and give the same answer. |
| `LNK-18: a repeat without evidence does nothing` | same | The record has an open `term.open`, and the terminal list is empty. The answer is `not_known`, and no process starts. |
| `LNK-17: the controller maps the three answers` | same | `requestChange` gives `success`, `failure` and `unknown` for a done answer, an error response and `not_known`. |

**Acceptance**

```sh
bun test src/supervisor/run-change.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `runChange` is the one way to a method of the class Change in the supervisor.
- [ ] `requestChange` never sends a request again by itself.

**Out of scope.** The change methods of later sprints, which use `runChange` when they come.

**Common mistakes.** "No effect found" after an interruption is not a proof that nothing occurred. Do not start the change then. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T06 Guard reads and session requests

- Size: medium
- Depends on: M2-S6-T05
- Implements: LNK-15, LNK-20
- Read: docs/specs/interfaces/link-messages.md section 4 table 1 and table "Terminals"
- Files: create `src/supervisor/session-guard.ts`; create `src/supervisor/session-guard.test.ts`; change the file of the terminal methods below `src/supervisor/`; change the file below `src/controller/transport/` that sends link requests

**Goal.** A request for an earlier terminal with the same name has no effect on the present one, and a read can be sent again.

**Steps**
1. In the controller, add `requestRead(link, method, params, tries: number): Promise<Outcome<unknown>>`. Each try is a new request with a new request number. Only an unanswered try leads to the next one; an error response gives `failure` immediately.
2. Give each terminal a resource generation in the supervisor: a whole number that starts at 1 for each terminal identifier and increases by 1 for each new terminal with this identifier. `term.open` and `hello` return it in the field `generation`.
3. In `src/supervisor/session-guard.ts`, export `class SessionGuard` for one link with `attach(terminalId, generation, channel): Outcome<true, "old_generation" | "already_attached" | "absent">`, `detach(terminalId, generation)` and `check(terminalId, generation)`.
4. Let `term.attach`, `term.detach` and `term.resize` call the guard before their work. A second `term.attach` of the same terminal and channel on one link gives an error and changes nothing. A `failure` becomes an error response with the reason and the terminal identifier.
5. Let the controller send the stored `generation` with each of the three methods. `tcp.open` has the channel as its generation: refuse a channel that is in use on the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-15: each try of a read has a new request number` | `src/supervisor/session-guard.test.ts` | The test drops the response of `term.read` and changes the terminal text. The second request has a new `id`, and the result has the new text. |
| `LNK-20: a second identical attach is refused` | same | Two equal `term.attach` requests give one success and one error. Each output byte arrives one time. |
| `LNK-20: a request for an old generation is refused` | same | The test ends the terminal `shell-1` and opens a new `shell-1`. `term.resize` and `term.detach` with the generation 1 get an error, and the size of the new terminal does not change. |
| `LNK-20: a second tcp.open for a channel in use is refused` | same | The second request gets an error, and the first connection continues. |

**Acceptance**

```sh
bun test src/supervisor/session-guard.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] No session method of the supervisor works without a generation or a channel in its parameters.
- [ ] `requestRead` does not accept a method of the class Change or Delivery: its type lists the read methods.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T07 Type terminal input one time

- Size: medium
- Depends on: M2-S6-T05, M2-S6-T06
- Implements: LNK-21, LNK-22
- Read: docs/specs/interfaces/link-messages.md section 4 table "Delivery"
- Files: create `src/supervisor/terminal-input.ts`; create `src/supervisor/terminal-input.test.ts`; create `src/controller/transport/terminal-input.ts`; change the method table of the supervisor below `src/supervisor/`

**Goal.** The supervisor tells how much of an input went into a terminal, and the controller never sends an input again by itself.

**Steps**
1. In `src/supervisor/terminal-input.ts`, export `typeInput(terminal: InputTarget, text: string, submit: boolean): Promise<{ written: "all" | "part" | "none"; submitted: boolean }>`. `InputTarget` has `write(data: string): Outcome<true, "closed">` and `isRunning(): boolean`.
2. Write the text first. If the terminal does not run or refuses the text, answer `none`. With `submit`, write `\r` as a second write. If the terminal closed between the two writes, answer `part` and `submitted: false`.
3. Register the method `term.type` with the parameters `{ terminal, generation, text, submit }`. Refuse a text of more than 1048576 bytes and an old generation before the first write.
4. In `src/controller/transport/terminal-input.ts`, export `typeIntoTerminal(link, input): Promise<Outcome<{ written: "all" | "part" | "none"; submitted: boolean }, "refused">>`. An unanswered request and an answer without `written` give `unknown` with the message `it is not known if the terminal got the input; look at the terminal`.
5. Send exactly one request in each call. Do not use `requestRead` or `requestChange`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-22: the answer tells all, a part and none` | `src/supervisor/terminal-input.test.ts` | A normal terminal gives `all`. A terminal that ends after the text and before `Enter` gives `part`. A terminal that refuses input gives `none`. |
| `LNK-21: input without an answer is not sent again` | same | The test supervisor writes the text and drops the response. After the time limit and a new link, it got one `term.type`, and the caller has `unknown` with the text about the terminal. |
| `LNK-22: an answer without its field is not known` | same | A success response without `written` gives `unknown`, not `all`. |

**Acceptance**

```sh
bun test src/supervisor/terminal-input.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] No code path sends `term.type` a second time for one call.
- [ ] The text of the input is in no log line.

**Out of scope.** Delivery identifiers, the delivery record, harness prompts and `agent.tell` (M3-S5).

**Common mistakes.** `part` must not become `all` because the text itself was written: `Enter` is a part of the input. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T08 Send state events with a revision

- Size: medium
- Depends on: none
- Implements: LNK-23, LNK-24
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision" and "The start of a session"
- Files: create `src/shared/state-event.ts`; create `src/supervisor/state-events.ts`; create `src/controller/transport/state-events.ts`; create `src/controller/transport/state-events.test.ts`; change the files below `src/supervisor/` and `src/controller/transport/` that send and read `hello`

**Goal.** The supervisor sends only what changed, and the controller finds each missed change.

**Steps**
1. In `src/shared/state-event.ts`, export the `zod` schema `StateEventData = { instance: string; revision: number; changes: unknown }` for the field `d` of each event of the class State.
2. In `src/supervisor/state-events.ts`, export `class StateEvents` with the constructor `(instance: string, send: (name: string, data: StateEventData) => void)`, `publish(name, values: Map<string, unknown>)` and `revision(): number`. One counter for all state events increases by 1 for each event.
3. `publish` compares with the last published values and sends `changes: { set: Record<string, unknown>, removed: string[] }` with only the different items. No difference sends no event and uses no revision.
4. Let the answer of `hello` contain `instance` and `revision`. The full workspace status in it is the baseline.
5. In `src/controller/transport/state-events.ts`, export `class StateEventReader` with `baseline(instance, revision)` and `read(data): "apply" | "ignore" | "gap"`. The next revision gives `apply`. An equal or lower one and a different instance give `ignore`. A higher one gives `gap`.
6. For `gap`, close the link process with the reason `missed_event` and open a new link with the usual pause rules. The answer of its `hello` replaces the full workspace status. Data that does not agree with the schema counts as `gap`, not as an empty change.
7. Move the events `terminals`, `ports`, `changes` and `agent` that M2-S5 sends to `StateEvents`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-23: an event contains only the change` | `src/controller/transport/state-events.test.ts` | Ten ports are published, then one more. The last event has only this port in `set`, the instance and a revision that is higher by 1. |
| `LNK-24: a repeated event has one effect` | same | The same event arrives two times. The effect function runs one time. |
| `LNK-24: a gap opens a new link with a new baseline` | same | The test drops revision 8 and sends 9. The controller closes the link, sends `hello` on a new one, and the status has the change of revision 8. |
| `LNK-24: an event of an earlier instance has no effect` | same | An event with a different `instance` changes nothing and closes nothing. |

**Acceptance**

```sh
bun test src/controller/transport/state-events.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The supervisor has one revision counter, not one for each event name.
- [ ] The effect of an event runs only after `apply`.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T09 Replace the screen after lost terminal output

- Size: medium
- Depends on: M2-S6-T08
- Implements: LNK-25, LNK-27
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision" last paragraph, and table "Terminals"
- Files: create `src/supervisor/terminal-output.ts`; create `src/supervisor/terminal-output.test.ts`; change the file of the terminal methods below `src/supervisor/`; create `src/controller/transport/terminal-attachment.ts`; create `src/controller/transport/terminal-attachment.test.ts`

**Goal.** A slow reader loses terminal output only with a new screen in its place, and `term.read` tells when it cut lines.

**Steps**
1. In `src/supervisor/terminal-output.ts`, export `TERMINAL_QUEUE_LIMIT_BYTES = 1048576 // LNK-25` and `class TerminalOutput` for one attached terminal. It queues output that the link did not accept.
2. If the queue passes the limit, delete the queue, stop the output of this terminal and send the event `terminal.lagged` with the terminal identifier and channel one time. Other terminals keep their queues.
3. The terminal sends output again only after a new `terminal.screen`. The supervisor makes this screen with the terminal of `@xterm/headless` and its serialize addon when the controller asks for it with `term.attach` for a new channel.
4. In `src/controller/transport/terminal-attachment.ts`, export `class TerminalAttachment` with `onScreen` and `onOutput` callbacks. After `terminal.lagged`, drop each output frame of the old channel, attach again with a new channel, call `onScreen` with the new screen, and then pass new output.
5. If the new `term.attach` gives `failure` or `unknown`, keep the attachment in the state `waiting` and try again on the next link. Do not pass output without a screen.
6. Register `term.read` with `{ terminal, lines?: number }`. Export `DEFAULT_READ_LINES = 60` and `MAXIMUM_READ_LINES = 2000` with `// LNK-27`. The answer is `{ lines: string[]; cut: boolean }`, with `cut: true` if the request asked for more than 2000.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-25: a lagged terminal shows a new screen before more output` | `src/controller/transport/terminal-attachment.test.ts` | The reader stops, terminal 1 writes 3 MiB and terminal 2 writes 100 lines. Then the reader continues. For terminal 1, `onScreen` comes before each later `onOutput`. Terminal 2 gets each line in sequence. |
| `LNK-25: a failed attach passes no output` | same | The test supervisor refuses the new `term.attach`. No output comes until the next link gave a screen. |
| `LNK-27: term.read gives 60 lines by default` | `src/supervisor/terminal-output.test.ts` | 2100 lines are in the terminal. A read without a number gives the last 60 lines with `cut: false`. |
| `LNK-27: a read of 2001 lines is cut and marked` | same | The answer has 2000 lines and `cut: true`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-attachment.test.ts src/supervisor/terminal-output.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `terminal.lagged` goes out one time for one loss.
- [ ] The scrollback of the terminal in the supervisor holds at least 2000 lines.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T10 Read files only below the two roots

- Size: medium
- Depends on: none
- Implements: LNK-33, LNK-34, LNK-35
- Read: docs/specs/interfaces/link-messages.md section 4 "Files and paths" and table "Files and activity"
- Files: create `src/supervisor/workspace-path.ts`; create `src/supervisor/workspace-path.test.ts`; create `src/supervisor/files.ts`; create `src/supervisor/files.test.ts`; change the method table of the supervisor below `src/supervisor/`

**Goal.** The methods `fs.read` and `fs.list` give files below `/workspace` and `/home/agent` only, with limits that the answer names.

**Steps**
1. In `src/supervisor/workspace-path.ts`, export `openInside(roots: string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>`. The roots are a parameter so that tests use temporary directories. The product passes `["/workspace", "/home/agent"]`.
2. Refuse a path that is not absolute or contains a null character. Open the file, then read its actual location from `/proc/self/fd/<fd>`. If this location is not a root or below a root plus `/`, close the file and give `failure("outside", ...)`. This check comes after the open, so that a changed link has no effect.
3. In `src/supervisor/files.ts`, register `fs.read` with `{ path }`. Export `READ_LIMIT_BYTES = 20971520 // LNK-33`. Take the size from the open file. Above the limit, answer with an error that contains the size in bytes.
4. The answer of `fs.read` is `{ contents: <base64>, version: <SHA-256 of the contents as hexadecimal digits> }`. If the file grew above the limit during the read, answer with the same error.
5. Register `fs.list` with `{ path }`. Export `LIST_LIMIT_ITEMS = 5000 // LNK-34`. The answer is `{ items: { name, kind: "file" | "directory" | "link" | "other", size }[], cut: boolean }`, sorted by name.
6. An absent path gives an error response with the reason `absent`. A directory that cannot be read gives an error response with `not_readable`, never an empty list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-35: a path that leads out of the roots is refused` | `src/supervisor/workspace-path.test.ts` | Reads through a symbolic link to `/etc`, through a link in the middle of the path and with `../` give `outside`. A read in each root succeeds. |
| `LNK-35: a link that stays inside a root works` | same | A symbolic link from one root to a file in the second root gives the file. |
| `LNK-33: a file of 20 MiB arrives and one byte more is refused` | `src/supervisor/files.test.ts` | The first answer has the correct SHA-256. The second is an error that contains `20971521`. |
| `LNK-34: a list has at most 5000 items and a mark` | same | 5001 files give 5000 items and `cut: true`. After the removal of one file, 5000 items and `cut: false`. |
| `LNK-34: a directory without permission is an error` | same | A directory with the mode `0000` gives `not_readable`, not an empty list. |

**Acceptance**

```sh
bun test src/supervisor/workspace-path.test.ts src/supervisor/files.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] Each file method gets its file through `openInside`. No method opens a path text by itself.
- [ ] `/workspace-other` is outside `/workspace`.

**Out of scope.** `fs.write` (M2-S6-T11).

**Common mistakes.** Do not check the path text and then open it: a program can change a link between the two steps. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T11 Protect files from a lost change

- Size: medium
- Depends on: M2-S6-T05, M2-S6-T10
- Implements: LNK-28, LNK-29
- Read: docs/specs/interfaces/link-messages.md section 4 "Files and paths", and tables "Files and activity" and "Repository and checkpoints"
- Files: change `src/supervisor/files.ts`; change `src/supervisor/files.test.ts`; create `src/supervisor/undo-guard.ts`; create `src/supervisor/undo-guard.test.ts`; change the method table of the supervisor below `src/supervisor/`

**Goal.** The supervisor refuses a write over a newer file, and refuses to discard work without an undo point or a loss confirmation.

**Steps**
1. Register `fs.write` in `src/supervisor/files.ts` with `{ op, path, contents: <base64>, saveVersion: string | "absent" }`. It goes through `runChange` of `src/supervisor/run-change.ts`.
2. Open the directory of the file with `openInside` of `src/supervisor/workspace-path.ts`. Write a temporary file `.<name>.mindhead-<8 random characters>` through `/proc/self/fd/<fd>/`, sync it, and keep the mode of the old file.
3. Immediately before the rename, read the present file and compare its SHA-256 with `saveVersion`. If it differs, or if the file exists for `"absent"`, delete the temporary file and answer with the error `version_changed` and the present version.
4. The answer is `{ path, version }`. For a repeat of an open operation, `examine` gives the effect as found only if the present SHA-256 is that of the new contents.
5. In `src/supervisor/undo-guard.ts`, export `withUndoPoint<T>(lossConfirmed: boolean, makeUndoPoint: () => Promise<Outcome<string>>, change: () => Promise<Outcome<T>>): Promise<Outcome<{ undoPoint: string | null; result: T }, "no_undo_point" | string>>`.
6. `change` runs only after `makeUndoPoint` gave `success`, or if `lossConfirmed` is `true`. Without a confirmation, a `failure` and an `unknown` of `makeUndoPoint` give `failure("no_undo_point", <cause>)`.
7. Do not register `repo.discard` and `repo.restore`, and do not name them in the function list of `hello`. Export the guard for the sprint that adds them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-28: a write with an old version is refused` | `src/supervisor/files.test.ts` | The test reads a file, changes it, and sends `fs.write` with the first version. The answer is `version_changed`, and the file has the newer contents. No temporary file stays. |
| `LNK-28: a write with the present version succeeds one time` | same | The file has the new contents and the old mode. The same request again gives the same answer and does not write: the modification time stays. |
| `LNK-28: a new file is not written over an existing one` | same | `saveVersion: "absent"` for an existing file gives `version_changed`. |
| `LNK-29: no undo point and no confirmation means no change` | `src/supervisor/undo-guard.test.ts` | `makeUndoPoint` gives `failure`, then `unknown`. The change function did not run, and the result is `no_undo_point` two times. |
| `LNK-29: a change follows an undo point or a confirmation` | same | With a successful undo point, the result has its name. With `lossConfirmed: true` and a failed undo point, the change runs and `undoPoint` is `null`. |

**Acceptance**

```sh
bun test src/supervisor/files.test.ts src/supervisor/undo-guard.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The comparison of the version is the last step before the rename.
- [ ] `repo.discard` is an unknown method until a later sprint adds it.

**Out of scope.** The undo point itself, which is a checkpoint (M3-S10), and the undo of a change (M4-S7).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S6-T12 Check the source of texts and reports

- Size: medium
- Depends on: M2-S6-T08
- Implements: LNK-26, LNK-43
- Read: docs/specs/interfaces/link-messages.md section 4 "Requests of an agent" and table "Status"; docs/specs/isolation/containers.md section 5 "Kernel checks"; docs/build/conventions.md section 5.3
- Files: create `src/shared/event-text.ts`; create `src/shared/event-text.test.ts`; create `src/controller/transport/supervisor-report.ts`; create `src/controller/transport/supervisor-report.test.ts`; change the audit below `src/controller/containers/`

**Goal.** Text of an agent stays data with its source, and an audit uses only a report that it asked for.

**Steps**
1. In `src/shared/event-text.ts`, export `readStatusEvent(name, changes): Outcome<StatusEvent, "bad_event">` for `agent`, `turn`, `terminals`, `ports` and `changes`. Each free text becomes `outsideText(raw, "agent")` of `src/shared/outside-text.ts`, in a field whose name ends in `Text`. File names of `changes` become `outsideText(raw, "repository")`.
2. Let the reader of the state events use this function: an event that gives `bad_event` changes nothing and goes to the log without its text. Export no function that turns a text of an event into a method name, a path or a command.
3. In `src/controller/transport/supervisor-report.ts`, export `requestSupervisorReport(link): Promise<Outcome<SupervisorReport>>`. It sends `supervisor.report` with the time limit of 10 seconds and returns only the response to this request number.
4. A report in `hello`, in an event or in a late response is never the result. Connect the audit of M2-S2 to this function: `failure` and `unknown` fail the audit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-26: a text of an agent stays data with its source` | `src/shared/event-text.test.ts` | A `turn` event with the final text `stop all workspaces` gives an `OutsideText` with the source `agent`. An event with this text in the field of the method name is `bad_event`. |
| `LNK-43: a report before the request is not used` | `src/controller/transport/supervisor-report.test.ts` | The test supervisor sends a report in an event and gives no answer to the request. After 10 seconds of the test clock the result is `unknown`. |
| `LNK-43: only the answer to the request is used` | same | A late answer to an earlier request has `CapEff` 0, the answer to the present one has `CapEff` 1. The result is the second report. |

**Acceptance**

```sh
bun test src/shared/event-text.test.ts src/controller/transport/supervisor-report.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The type of each free text field in `StatusEvent` is `OutsideText`.
- [ ] The audit has no other source for the supervisor report.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/controller/containers src/supervisor src/shared`, use it, and do not make a second one.

### M2-S6-T13 Report and watch the progress of a snapshot

- Size: medium
- Depends on: M2-S6-T08
- Implements: LNK-41, LNK-42
- Read: docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data"
- Files: create `src/supervisor/snapshot-progress.ts`; create `src/supervisor/snapshot-progress.test.ts`; create `src/controller/transport/snapshot-watch.ts`; create `src/controller/transport/snapshot-watch.test.ts`

**Goal.** The two ends have the timers that tell a slow snapshot from one that stopped.

**Steps**
1. In `src/supervisor/snapshot-progress.ts`, export `PROGRESS_INTERVAL_MS = 30000 // LNK-41` and `class SnapshotProgress` with the constructor `(clock: Clock, send: (data) => void)`, `examined(bytes)`, `saved(bytes)` and `finish(result)`.
2. It sends the event `snapshot` with `{ operation, bytesExamined, bytesSaved }` at the start, at each interval of `PROGRESS_INTERVAL_MS` also without a change, and one time at the end with the result. After `finish` it sends nothing.
3. In `src/controller/transport/snapshot-watch.ts`, export `NO_PROGRESS_LIMIT_MS = 180000 // LNK-42` and `watchSnapshot(clock, events): Promise<Outcome<SnapshotResult, "no_progress" | "failed">>`.
4. The limit starts again only when `bytesExamined` or `bytesSaved` increases. An event with the same numbers does not start it again. At the limit, the result is `failure("no_progress", ...)`.
5. If the link closes, stop the timer, and start it again with the progress of the first event on the next link. A link that is down is not a snapshot without progress.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-41: progress goes out every 30 seconds` | `src/supervisor/snapshot-progress.test.ts` | The test clock moves 20 minutes. At least 40 events are there, and no pause is longer than 30 seconds. |
| `LNK-42: three minutes without more bytes are a failure` | `src/controller/transport/snapshot-watch.test.ts` | Events with the same numbers come every 30 seconds. After 180 seconds the result is `failure` `no_progress`, and not before. |
| `LNK-42: a slow snapshot continues` | same | The number of bytes increases every 170 seconds for 20 minutes. The watch gives the result of the last event. |
| `LNK-42: a closed link does not count as no progress` | same | The link is down for 5 minutes, then the bytes increase. The result is the `success` of the snapshot. |

**Acceptance**

```sh
bun test src/supervisor/snapshot-progress.test.ts src/controller/transport/snapshot-watch.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The two classes use `Clock` and no other timer.
- [ ] `watchSnapshot` sends no request and deletes nothing.

**Out of scope.** The snapshot itself and the method `repo.snapshot` (M3-S11).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/supervisor src/testing`, use it, and do not make a second one.

### M2-S6-T14 Keep terminals across the loss of a link

- Size: medium
- Depends on: M2-S6-T02, M2-S6-T08, M2-S6-T09
- Implements: CMP-23, CMP-24, CMP-25, CMP-26, CMP-27
- Read: docs/specs/controller/components.md section 4 "Components and data"
- Files: create `src/controller/transport/terminal-clients.ts`; create `src/controller/transport/terminal-clients.test.ts`; change the options of the main container below `src/controller/containers/`; create `tests/e2e/link-loss.test.ts`; change the link end below `src/supervisor/`

**Goal.** A terminal and its process stay when the controller stops, a link breaks or a client goes away, and a client gets its terminal back by itself.

**Steps**
1. In `src/controller/transport/terminal-clients.ts`, export `class TerminalClients` for one workspace with `add(client: TerminalClient, terminalId): void`, `remove(client): void` and `linkOpened(link): Promise<void>`. `TerminalClient` has `screen(data)`, `output(data)` and `closed(cause)`.
2. Use one `TerminalAttachment` of `src/controller/transport/terminal-attachment.ts` for each client. `remove` sends `term.detach` and never `term.close` (CMP-25).
3. `linkOpened` attaches each terminal that has a client again (CMP-26). If the terminal with the same generation is absent from the `hello` answer, call `closed("terminal_ended")` for this client.
4. In the supervisor, the close of a link ends the attachments of this link only. No terminal is a child of a link. Correct this if M2-S5 did it in a different way.
5. Add `--restart unless-stopped` to the options of the main container (CMP-27).
6. In the end-to-end test, start the controller side in a child process and end it with `SIGKILL` for CMP-23. Read the process identifier of the program with `ps` through an engine command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-26: a client gets its terminal back after a new link` | `src/controller/transport/terminal-clients.test.ts` | The test breaks the link and opens a new one. The same client object gets `screen` and then new output, without a second `add`. |
| `CMP-25: a client that goes away does not end the terminal` | same | `remove` sends `term.detach`. The process runs, and a second client gets the screen. |
| `CMP-24: one bad frame closes only its link` | same | Two links to one supervisor are open. A frame of length 4 on the first closes only this one. The second answers `ping`, and all terminals stay. |
| `CMP-23: the workspace continues when the controller ends` | `tests/e2e/link-loss.test.ts` | The controller process ends with `SIGKILL`. The container identifier and the process identifier of a program in a terminal stay the same. |
| `CMP-24: the same process runs after a new link` | same | The `exec` process of the link ends with `SIGKILL`. After the new `hello`, the terminal has the same generation and process identifier. |
| `CMP-27: the main container has the restart policy unless-stopped` | same | The engine report has the policy name `unless-stopped`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts
bun test tests/e2e/link-loss.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `TerminalClients` has no call of `term.close`.
- [ ] The main container options have the restart policy at one place.

**Out of scope.** The WebSocket of a window (M4-S5).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/transport src/controller/containers src/supervisor src/testing`, use it, and do not make a second one.

### M2-S6-T15 Add the demonstration of the link

- Size: small
- Depends on: M2-S6-T03, M2-S6-T07, M2-S6-T11, M2-S6-T12, M2-S6-T13, M2-S6-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s6.ts`

**Goal.** One script shows the deliveries of the sprint on a real workspace.

**Steps**
1. Create `scripts/dev/demo-m2-s6.ts`. It uses a temporary `MINDHEAD_HOME`, rootless Podman and `makeLinkedWorkspace` of `src/testing/linked-workspace.ts`.
2. Step 1 starts `python3 -m http.server 8000` in a terminal of the workspace, opens a forward with `openForward` and prints the HTTP status `200`.
3. Step 2 sends the same `term.open` request with one operation identifier two times and prints the number of programs that started: `1`.
4. Step 3 prints the process identifier of a program in a terminal, ends the link process with `SIGKILL`, waits for the next `hello`, and prints the process identifier again.
5. Step 4 sends `fs.read` for `/workspace/out`, a symbolic link to `/etc/passwd`, and prints the refusal with the reason `outside`.
6. Step 5 drops one state event with a filter in the controller process, and prints that a new link opened and that the status is complete.
7. Print `STEP <n> OK: <text>` after each step and `M2-S6 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s6.ts
bun run trace M2-S6
bun run check
```

Expected: five lines `STEP <n> OK` and the last line `M2-S6 DEMO PASSED`; the trace prints `0 requirements without a test`; `bun run check` exits with 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1 -q` prints nothing that the script made.
- [ ] The script waits for events with a time limit and does not sleep.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| LNK-21 | A client tells the person to look at the terminal after an input without an answer. | M3-S5 |
| LNK-22 | The answer of `agent.tell` tells all, a part or none. | M3-S5 |
| LNK-26 | The text of a completed turn goes into the store with the agent as its source, and has no effect on a workspace. | M3-S4 |
| LNK-29 | `repo.discard` and `repo.restore` make a real undo point and then change the files. | M4-S7 |
| LNK-30 | The three login requests come in M3-S7. Each one refuses a request without a known scope. | M3-S7 |
| LNK-32 | `agent.wait` and `agent.answered` answer after 20 seconds that there is no result. | M5-S1 |
| LNK-36 | The controller keeps the report of a child agent until `agent.got`. | M5-S1 |
| LNK-41 | A snapshot of a repository with much Git LFS data sends its progress at least every 30 seconds. | M3-S11 |
| LNK-42 | A snapshot without progress for 3 minutes is a failed snapshot, and no volume goes away. | M3-S11 |
| CMP-25 | The end of a terminal WebSocket of a window does not end the terminal. | M4-S5 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S6
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s6.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 prints the same process identifier two times. The last line is `M2-S6 DEMO PASSED`.
