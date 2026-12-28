# M2-S5 Supervisor and link

Milestone: M2 workspace
Sprint: M2-S5
Depends on: M2-S4
Requirements: CMP 5-8, 10, 18-19; TRN 27-42, 56-60, 64-65; LNK 1-8, 10-14, 37-40
Specifications: docs/specs/controller/components.md, docs/specs/hosts/transport.md, docs/specs/interfaces/link-messages.md
Tasks: 22
New dependencies: @xterm/headless (the present screen of a terminal in the supervisor), @xterm/addon-serialize (the text of this screen for a new client)

## Goal

The supervisor is the program that `tini` starts in the main container. It operates terminals and answers the controller.
The controller connects to it through `<engine> exec -i`, without a port. The two sides agree on a protocol version and on a list of functions.
The report of the supervisor takes the place of the stand-in of the audit.

## Prerequisites

```sh
bun run check
bun test tests/e2e/isolation.test.ts tests/e2e/network-limits.test.ts
bun scripts/dev/demo-m2-s4.ts
dist/mindhead-container nothing; echo "exit $?"
```

Expected: exit code 0; `0 fail`; the last line `M2-S4 DEMO PASSED`; `mindhead: unknown command` and `exit 2`.

## Deliveries

- D1: The supervisor program is in the product build and in the workspace image, and starts under `tini` in the main container (M2-S5-T05, M2-S5-T05b).
- D2: The controller opens the link through an engine command with standard input and output, and the two ends use the frames of TRN-37 to TRN-39 and TRN-58 to TRN-60 (M2-S5-T01, M2-S5-T06, M2-S5-T06b, M2-S5-T07).
- D3: `hello` returns the supervisor report, and the two sides agree on a protocol version or refuse (M2-S5-T07 to M2-S5-T09b).
- D4: Requests go in both directions on one link (M2-S5-T11).
- D5: The stand-in `src/testing/test-supervisor.ts` speaks the link protocol and gives scripted answers (M2-S5-T04).
- D6: The audit uses the report of the supervisor, and `bun scripts/dev/demo-m2-s5.ts` shows a terminal through the link (M2-S5-T14, M2-S5-T15).

## Tasks

### M2-S5-T01 Write and read frames

- Size: medium
- Depends on: none
- Implements: TRN-37, TRN-38, TRN-39, TRN-58, TRN-60
- Read: docs/specs/hosts/transport.md section 4 "Frames" with tables 1 and 2
- Files: create `src/shared/link/frames.ts`; create `src/shared/link/frames.test.ts`
- Gives:
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }`
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">`
  - `FrameReader` in `src/shared/link/frames.ts`: `class FrameReader { push(bytes: Uint8Array): Outcome<Frame[], "bad_length" | "bad_kind" | "bad_json"> }`
  - `MAX_FRAME_BYTES` in `src/shared/link/frames.ts`: `const MAX_FRAME_BYTES = 33554432`
- Uses: none

**Goal.** A pure codec changes messages and data into frames and rebuilds them from each cut of the byte stream.

**Steps**

1. In `frames.ts`, export `Frame` and `MAX_FRAME_BYTES = 33_554_432 // TRN-38, TRN-39`. The limit applies to the value of the part Length, which is the payload size plus 5.
2. Export `encodeFrame`: 4 bytes length, 1 byte kind, 4 bytes channel, then the payload. All numbers are unsigned and big-endian. A length above the limit gives `too_large`.
3. Export the class `FrameReader`. `push` returns the complete frames and keeps an incomplete frame for the next call.
4. Examine the length as soon as its 4 bytes are there, before more data is kept. Below 5 or above the limit gives `bad_length`. A kind above 5 gives `bad_kind`.
5. For kind 0, the payload must be UTF-8 (`TextDecoder` with `fatal: true`) and correct JSON. If not, give `bad_json`. After a failure, each later `push` gives the same failure. Good frames of the same `push` are lost, because the caller must drop the link.
6. Keep the received parts in a list and join them only for a complete frame, so that one byte at a time does not copy all data again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-58: the example of the specification has its exact bytes` | `src/shared/link/frames.test.ts` | Kind 1, channel 3, payload `ok`: the bytes are `00 00 00 07 01 00 00 00 03 6f 6b`. A frame with the channel `0x80000000` has the same channel after `encodeFrame` and `push`. |
| `TRN-37: cuts at each position give the same frames` | same | 20 frames, at least 3 of each kind, one byte at a time, and then in 200 parts with cuts from a fixed seed: the 20 frames are equal to the input in the two cases. |
| `TRN-38: a frame above 32 MiB is refused before a write` | same | A payload of 33554427 bytes gives `success`. One byte more gives `failure` `too_large`. |
| `TRN-39: a false length is refused immediately` | same | The 4 bytes of the lengths 4 and 33554433 give `bad_length`, each on a new reader. The lengths 5 and 33554432 give `success` with no frame. The kind 6 gives `bad_kind`. |
| `TRN-60: a damaged message is refused` | same | Kind 0 with the payload `{` and with the byte `ff` gives `bad_json`. A later correct frame on the same reader also gives `bad_json`. |

**Acceptance**

```sh
bun test src/shared/link/frames.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `frames.ts` opens no socket and starts no process.

**Common mistakes.** `<< 24` gives a negative number for `0x80000000`. Use `DataView` with `getUint32` and `setUint32`.

### M2-S5-T02 Write the catalog and the message forms

- Size: medium
- Depends on: M2-S5-T01
- Implements: TRN-59, LNK-1, LNK-4
- Read: docs/specs/interfaces/link-messages.md section 4 "How to read the catalog" and all catalog tables; docs/specs/hosts/transport.md table 3
- Files: create `src/shared/link/messages.ts`; create `src/shared/link/catalog.ts`; create `src/shared/link/catalog.test.ts`
- Gives:
  - `LinkMessage` in `src/shared/link/messages.ts`: `type LinkMessage = { t: "req"; id: number; m: string; p: unknown } | { t: "res"; id: number; ok: true; r: unknown } | { t: "res"; id: number; ok: false; e: string } | { t: "evt"; e: string; d: unknown }`
  - `parseMessage` in `src/shared/link/messages.ts`: `parseMessage(value: unknown): Outcome<LinkMessage, "bad_message">`
  - `LinkCatalogEntry` in `src/shared/link/catalog.ts`: `type LinkCatalogEntry = { sender: "controller" | "supervisor"; seconds: number | "event"; roomSeconds?: number; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }`
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>`
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType`
  - `limitFor` in `src/shared/link/catalog.ts`: `limitFor(method: string): number`
- Uses: none

**Goal.** Each message of the link has one entry with its sender, its time limit and its repeat class.

**Steps**

1. In `messages.ts`, export `LinkMessage` and `parseMessage` with one `zod` schema for each of the four forms of table 3 of Transport. `id` is a whole number from 1. An unknown additional field is dropped. A field of the form that is absent gives `bad_message`.
2. In `catalog.ts`, export `LinkCatalogEntry`, and `notReady = z.never()`. An entry with `notReady` has a name and limits, but no operation yet.
3. Export `LINK_CATALOG` with one entry for each row of the tables in section 4 of Link messages that have the columns "Name" and "Sender". The key is the name. `sender` and `repeat` are the texts of the row in small letters.
4. `seconds` is the number of the row, or `event` for the text `Event`. For `login.put`, whose row has `30 or 60`, it is 30 with `roomSeconds: 60`.
5. Give each entry `notReady` as `params` and `answer`. M2-S5-T02b writes the first schemas, and the sprint that makes an operation writes the others. For an event, `params` is the schema of its field `d`.
6. Export `limitFor`: `seconds` of the entry in milliseconds. An unknown name and an event throw `Bug`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-1 LNK-4: the catalog has each row of the specification` | `src/shared/link/catalog.test.ts` | The test reads the catalog tables of `docs/specs/interfaces/link-messages.md`. The list of name, sender, seconds and repeat class of the rows is equal to the list of `LINK_CATALOG`, and it has more than 80 items. `limitFor("ping")` is 20000. |
| `TRN-59: each message has the fields of table 3` | same | The four examples of table 3 give `success`, and `JSON.stringify` of the value is the text of the example. A request without `id`, a response with `ok: 1`, a success response without `r`, an error response without `e`, and `t` with the value `x` give `bad_message`. |

**Acceptance**

```sh
bun test src/shared/link/catalog.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test compares the catalog with the specification in the two directions.

**Common mistakes.** `z.unknown()` accepts an absent field. Check with `"r" in value`, so that a success response without `r` is refused.

### M2-S5-T02b Write the schemas of the first operations

- Size: medium
- Depends on: M2-S5-T02
- Implements: LNK-12
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session" and the tables "Session and health" and "Terminals"
- Files: create `src/shared/link/schemas.ts`; create `src/shared/link/schemas.test.ts`; change `src/shared/link/catalog.ts`
- Gives:
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }`
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }`
  - `StateEvent` in `src/shared/link/schemas.ts`: `type StateEvent = { instance: string; revision: number; changes: { set: Record<string, unknown>; removed: string[] } }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkCatalogEntry` in `src/shared/link/catalog.ts`: `type LinkCatalogEntry = { sender: "controller" | "supervisor"; seconds: number | "event"; roomSeconds?: number; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }` (M2-S5-T02)
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType` (M2-S5-T02)

**Goal.** The operations of this sprint have exact parameters and answers, which the two ends check.

**Steps**

1. In `schemas.ts`, write one `zod` schema for each type of Gives. `instance` has 32 hexadecimal digits, and `revision` is a whole number from 0. The parts of `HelloAnswer` with `unknown` have no check here, so that one bad value does not refuse the full answer: M2-S5-T13b checks them (CMP-10).
2. `hello`: the parameters are `{ protocols: number[]; supports: string[]; needs: string[] }`, and the answer is `HelloAnswer`. `ping`: `{}` and the text `pong`. `supervisor.report`: `{}` and an object with the four texts `capEff`, `capBnd`, `noNewPrivs` and `seccomp`.
3. `term.open`: `{ terminal: string; argv: string[]; env: Record<string, string>; cwd: string; cols: number; rows: number }` and `TerminalDetails`. `terminal` matches `^[a-z0-9-]{1,64}$`, `argv` has at least one word, and `cols` and `rows` are whole numbers from 1 to 1000 (additions to the specification).
4. `term.attach`: `{ terminal, channel }` and `{ cols, rows, screen: string }`. `term.detach`: `{ terminal, channel }` and `true`. `term.resize`: `{ terminal, cols, rows }` and `true`. `term.close`: `{ terminal }` and `true`. `channel` is a whole number from 1 to 4294967295.
5. `term.read`: `{ terminal, lines?: number }` and `{ text: string; cut: boolean }`, with `lines` from 1 to 2000. `term.state`: `{ terminal }` and `{ state: "running" | "ended"; exitCode: number | null }`. `engine.wait`: `{}` and `z.unknown()`, because M2-S5-T09 checks this answer.
6. The event `terminal.screen`: `{ terminal, channel, cols, rows, screen }`. The events `terminals`, `ports` and `agent`: `StateEvent`.
7. In `LINK_CATALOG`, put these schemas in the 11 methods and 4 events of steps 2 to 6. Use `z.object`, which drops an unknown field, and not `z.strictObject`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-12: an unknown optional field has no effect` | `src/shared/link/schemas.test.ts` | One correct value for each of the 15 names. For each value that is an object, `parse` of the value with the added field `zz: 1` is equal to `parse` without it. The test compares the number of names in `LINK_CATALOG` whose `params` is not `notReady` with 15. |
| `LNK-12: a value outside its limits is refused` | same | `term.open` with `argv: []`, `cols: 0` and `terminal: "A b"`, `term.read` with `lines: 2001`, `term.attach` with `channel: 0`, and a `hello` answer without `instance`: `safeParse(...).success` is `false` for each. |

**Acceptance**

```sh
bun test src/shared/link/schemas.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each schema of an object drops an unknown field.

### M2-S5-T03 Answer requests and end them at their limit

- Size: medium
- Depends on: M2-S5-T02b
- Implements: TRN-40, TRN-41, TRN-42, LNK-3, LNK-5, LNK-6, LNK-7, LNK-8
- Read: docs/specs/interfaces/link-messages.md section 4 "An answer that does not arrive"; docs/specs/hosts/transport.md section 4 "Requests, responses and events"
- Files: create `src/shared/link/session.ts`; create `src/shared/link/session.test.ts`
- Gives:
  - `RequestReason` in `src/shared/link/session.ts`: `type RequestReason = "refused" | "too_large" | "function_absent" | "not_in_protocol"`
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>`
  - `LinkSessionDeps` in `src/shared/link/session.ts`: `type LinkSessionDeps = { side: "controller" | "supervisor"; send(bytes: Uint8Array): void; drop(cause: string): void; clock: Clock; handlers: LinkHandlers; onEvent(name: string, data: unknown): void; onData(frame: Frame): void; catalog?: Record<string, LinkCatalogEntry> }`
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { constructor(deps: LinkSessionDeps); request(method: string, params: unknown, limit?: number): Promise<Outcome<unknown, RequestReason>>; notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void }`
- Uses:
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `FrameReader` in `src/shared/link/frames.ts`: `class FrameReader { push(bytes: Uint8Array): Outcome<Frame[], "bad_length" | "bad_kind" | "bad_json"> }` (M2-S5-T01)
  - `parseMessage` in `src/shared/link/messages.ts`: `parseMessage(value: unknown): Outcome<LinkMessage, "bad_message">` (M2-S5-T02)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkCatalogEntry` in `src/shared/link/catalog.ts`: `type LinkCatalogEntry = { sender: "controller" | "supervisor"; seconds: number | "event"; roomSeconds?: number; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }` (M2-S5-T02)
  - `limitFor` in `src/shared/link/catalog.ts`: `limitFor(method: string): number` (M2-S5-T02)
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType` (M2-S5-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** One session object works at each end of the link: it numbers requests, checks answers and reports what is not known.

**Steps**

1. In `session.ts`, export the class `LinkSession`. `catalog` is `LINK_CATALOG` without a value. `request` numbers its requests from 1 and does not use a number again. The default of `limit` is `limitFor(method)`, in milliseconds, and 0 means no limit. `encodeFrame` with `too_large` gives this failure and sends nothing.
2. A response with `ok: false` gives `failure("refused", <e>)`. At the limit, give `unknown("timeout", ...)`. `close()` gives `unknown("connection_lost", ...)` to each open request, and a `request` after `close()` gives it at once and sends nothing.
3. An answer whose `r` does not match the schema `answer`, and a damaged response with the number of an open request, give `unknown("bad_answer", ...)` (LNK-8). An answer for a number that is not open has no effect (LNK-7).
4. `receive` uses one `FrameReader`. Its failure calls `drop` with the reason and then `close()`. Frames of the kinds 1 to 5 go to `onData`. `sendData` sends such a frame.
5. For a request of the other end, examine first (LNK-6). A method that is unknown, that has the wrong sender or `notReady`, or that has no handler gets `ok: false` and `not permitted: <method>`. Bad parameters get `bad parameters: <method>`. Cut the method name at 64 characters, after `stripControlCharacters(outsideText(m, "service"))`.
6. Then call the handler. `success` gives `ok: true` with its value. `failure` gives its message as the error text (TRN-42). `unknown` gives `not known: <message>`. A handler that throws gives `the operation failed`, and the session continues.
7. `notify` sends an event. A received event goes to `onEvent` after the check with its schema. An unknown or damaged event is dropped. No answer goes back (LNK-5).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-40 TRN-41 TRN-42: a request ends in one of three ways` | `src/shared/link/session.test.ts` | Two sessions with a pipe between them and a `TestClock`. `ping` gives `success` `pong`. A handler with `failure("x", "bad port")` gives `failure` `refused` with `bad port`. A silent handler gives `unknown` `timeout` at 20000 ms and not at 19999 ms. `close()` of each end gives `unknown` `connection_lost`. |
| `LNK-3: an answer has the number and the data of its request` | same | Three `term.read` requests for `a`, `b` and `c`, answered in the opposite sequence, get the texts of `a`, `b` and `c`. |
| `LNK-5: an event gets no answer` | same | After the event `ports`, after `ports` with the data 5 and after the event `nothing`, the other end sent 0 bytes, and `onEvent` had one call. |
| `LNK-6: an unknown method or a wrong parameter runs no handler` | same | `nothing`, `ping` from the side `supervisor`, `fs.write` and `term.read` with `terminal: 5` get an error, and no handler ran. The next `ping` gives `pong`. |
| `LNK-7: an answer of an old session has no effect` | same | Session 1 has the open request 1 and closes. Session 2 has the open request 1. The bytes of the late answer go to `receive` of session 1: the request of session 2 stays open. |
| `LNK-8: an answer without a mandatory field is not known` | same | `term.read` with the answers `{}` and `null`, and a response without `r`, give `unknown` `bad_answer`. |

**Acceptance**

```sh
bun test src/shared/link/session.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `session.ts` imports nothing from the controller or the supervisor.
- [ ] No path changes an unanswered request into a success or an empty value.

### M2-S5-T04 Make the test supervisor

- Size: medium
- Depends on: M2-S5-T03
- Implements: none
- Read: docs/specs/interfaces/link-messages.md section 6, first paragraph; docs/build/conventions.md section 6.5
- Files: create `src/testing/test-supervisor.ts`; create `src/testing/test-supervisor-main.ts`; create `src/testing/test-supervisor.test.ts`
- Gives:
  - `ScriptedAnswer` in `src/testing/test-supervisor.ts`: `type ScriptedAnswer = { ok: unknown } | { error: string } | { silent: true } | { raw: string } | { afterMs: number; ok: unknown } | { exit: number }`
  - `ScriptedStep` in `src/testing/test-supervisor.ts`: `type ScriptedStep = { request: string; params: unknown } | { event: string; data: unknown } | { raw: string } | { frame: { kind: number; channel: number; payload: string } }`
  - `SupervisorScript` in `src/testing/test-supervisor.ts`: `type SupervisorScript = { protocol: number; instance: string; supports: string[]; needs: string[]; answers: Record<string, ScriptedAnswer[]>; onStart?: ScriptedStep[] }`
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript`
  - `TestSupervisor` in `src/testing/test-supervisor.ts`: `type TestSupervisor = { argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; answers(): Promise<unknown[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }`
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>`
- Uses:
  - `FrameReader` in `src/shared/link/frames.ts`: `class FrameReader { push(bytes: Uint8Array): Outcome<Frame[], "bad_length" | "bad_kind" | "bad_json"> }` (M2-S5-T01)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { constructor(deps: LinkSessionDeps); request(method: string, params: unknown, limit?: number): Promise<Outcome<unknown, RequestReason>>; notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void }` (M2-S5-T03)

**Goal.** A small program speaks the link protocol and gives the answers that a test sets. It takes the place of `mindhead connect` and the supervisor.

**Steps**

1. In `test-supervisor.ts`, export the types of Gives. The n-th request of a method gets the n-th `ScriptedAnswer`, and the last one repeats. `raw` has bytes as hexadecimal text, `exit` ends the program with this code, and `payload` is text. A method without an entry in `answers` gets the error `not in the script`.
2. `onStart` runs after the answer to `hello`. An answer that `answers` gives for `hello` has priority over the fields `protocol`, `instance`, `supports` and `needs`.
3. Export `defaultScript`: `protocol` 1, `instance` of 32 characters `a`, empty lists, `ping` with `{ ok: "pong" }`, and `supervisor.report` with `capEff` and `capBnd` `0000000000000000`, `noNewPrivs` `1` and `seccomp` `2`. `change` replaces full fields, and `answers` is joined with the default. The answer to `hello` has these fields and `revision` 0.
4. Export `startTestSupervisor`. It writes the script to a file in a new temporary directory. `argv` is `[process.execPath, <absolute path of test-supervisor-main.ts>, <directory>]`. The caller starts this program, one or more times.
5. In `test-supervisor-main.ts`, speak the link on standard input and output. Append each received request and each received response as one JSON line to a file in the directory, with the running number of the process. `received()` and `answers()` read this file. The n-th answer counts over all processes.
6. For `send`, the program listens on the Unix socket `control.sock` in the directory. A new process replaces the socket. `stop()` ends each process of the directory and removes it.
7. Use `FrameReader` and `encodeFrame`, but not `LinkSession`: the test supervisor must be able to send what a correct session refuses.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the test supervisor answers hello and ping` | `src/testing/test-supervisor.test.ts` | A `LinkSession` on the standard input and output of `argv` gets `instance` of 32 characters `a` for `hello` and `pong` for `ping`. `received()` has the methods `hello` and `ping` with the numbers 1 and 2. |
| `the test supervisor gives each kind of answer` | same | For `ping`, in turn: `{ ok: "pong" }` gives `success`; `{ error: "x" }` gives `refused` with `x`; `{ silent: true }` gives `timeout` with a limit of 200 ms; `{ afterMs: 100, ok: "pong" }` gives `success`; `{ raw: "00000004" }` calls `drop` with `bad_length`; `{ exit: 3 }` ends the process with 3. |
| `the test supervisor sends requests and events` | same | `onStart` with the event `ports` and the request `device.open`: the two arrive after the answer to `hello`. `send` with a frame of kind 1, channel 3 and `ok` calls `onData` one time with this frame. `answers()` has one response with `ok: false`. |

**Acceptance**

```sh
bun test src/testing/test-supervisor.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The file names are exactly `src/testing/test-supervisor.ts` and `src/testing/test-supervisor-main.ts`: later sprints use the first one.
- [ ] No process stays after `stop()`.

**Out of scope.** A stand-in agent (`src/testing/test-agent.sh`, M2-S7).

### M2-S5-T05 Make the supervisor

- Size: medium
- Depends on: M2-S5-T04
- Implements: LNK-2
- Read: docs/specs/controller/components.md section 4 "Link and agent requests"; docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: create `src/supervisor/supervisor.ts`; create `src/supervisor/supervisor.test.ts`; change `src/supervisor/main.ts`; change `src/container/main.ts`
- Gives:
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void }`
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry> }`
  - `Supervisor` in `src/supervisor/supervisor.ts`: `type Supervisor = { instance: string; session(): LinkSession | undefined; stop(): Promise<void> }`
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>`
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>`
- Uses:
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { constructor(deps: LinkSessionDeps); request(method: string, params: unknown, limit?: number): Promise<Outcome<unknown, RequestReason>>; notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void }` (M2-S5-T03)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `LinkCatalogEntry` in `src/shared/link/catalog.ts`: `type LinkCatalogEntry = { sender: "controller" | "supervisor"; seconds: number | "event"; roomSeconds?: number; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }` (M2-S5-T02)
  - `RequestReason` in `src/shared/link/session.ts`: `type RequestReason = "refused" | "too_large" | "function_absent" | "not_in_protocol"` (M2-S5-T03)
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]` (M2-S3-T02)
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)

**Goal.** The supervisor program listens on its control socket and answers `hello` and `ping`.

**Steps**

1. In `supervisor.ts`, export `startSupervisor`. Make `runDirectory` with the mode `0700`, remove an old socket file, and listen on `<runDirectory>/control.sock` with the mode `0600`. A listener that fails gives `cannot_listen`.
2. For each connection, make a `LinkSession` with the side `supervisor`. Its handlers are `hello`, `ping` and those of each part. A frame that is not kind 0 goes to `onData` of each part. The end of the connection calls `close()` and `onLinkClosed` of each part.
3. The answer to `hello` has `protocol` 1, `instance` (16 bytes of `ids.randomBytes` as hexadecimal text, new at each start), `revision` 0, `supports` and `needs` as empty lists, and the fields that `hello()` of the parts gives.
4. The other fields of `HelloAnswer` (`name`, `kernel`, `limits`, `agent`, `terminals`, `ports`, `engine`, `tests`, `repository`, `prompted`) have the text `not_known` until a part gives them. Do not write `false`, 0 or an empty list for them.
5. `session()` gives the session of the newest connection that had a good `hello` and is open. `requestController` sends through it, and gives `unknown("connection_lost", ...)` if there is none.
6. An error in one connection closes only this connection. `stop()` closes the listener and all connections and removes the socket file.
7. Add the word `supervisor` to `SUPERVISOR_WORDS` in `src/container/main.ts` and to `runSupervisorProgram` in `src/supervisor/main.ts`. It starts with the directory "/run/mindhead". `cannot_listen` prints the message to standard error and gives 1. `SIGTERM` calls `stop()` and gives 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-2: the supervisor answers hello and ping` | `src/supervisor/supervisor.test.ts` | With a temporary directory, a `LinkSession` on `control.sock` gets `pong` and an answer with `protocol` 1. The ten fields of step 4 are `not_known`. After `stop()` and a second start, `instance` is different. The socket has the mode `0600`. |
| `LNK-2: a damaged connection does not end the supervisor` | same | A connection sends `00000004` and gets its end. A second connection then gets `pong`. A file in the place of the directory gives `cannot_listen`. |
| `LNK-2: a part adds its operations and its data` | same | A part with a handler for `term.state` and `hello()` with `ports`: the request gets the answer of the handler, and the answer to `hello` has these `ports`. `onLinkClosed` has one call after the end of the connection. |

**Acceptance**

```sh
bun test src/supervisor/supervisor.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No field of the answer to `hello` has a value that nobody measured.

### M2-S5-T05b Start the supervisor in the main container

- Size: medium
- Depends on: M2-S5-T05
- Implements: CMP-8
- Secondary: LNK-2
- Read: docs/specs/controller/components.md section 4 "Link and agent requests"; docs/specs/hosts/images.md section 4.1
- Files: create `src/supervisor/guest-socket.ts`; create `src/supervisor/guest-socket.test.ts`; change `src/supervisor/supervisor.ts`; change `src/controller/containers/main-container.ts`; change `tests/e2e/containers.test.ts`; create `tests/e2e/supervisor.test.ts`
- Gives:
  - `startGuestSocket` in `src/supervisor/guest-socket.ts`: `startGuestSocket(path: string): Promise<Outcome<{ stop(): Promise<void> }, "cannot_listen">>`
  - `SUPERVISOR_COMMAND` in `src/controller/containers/main-container.ts`: `const SUPERVISOR_COMMAND: readonly string[] = ["tini", "--", "/opt/mindhead/bin/mindhead", "supervisor"]`
- Uses:
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `SUPERVISOR_COMMAND` in `src/controller/containers/main-container.ts`: `const SUPERVISOR_COMMAND: readonly string[]` (M2-S1-T03)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** `tini` starts the real supervisor in the main container, and the supervisor listens on the socket of the agent command.

**Steps**

1. In `guest-socket.ts`, export `startGuestSocket`. It removes an old socket file and listens on `path` with the mode `0600`. It answers each received line with the line `{"ok":false,"e":"not available"}`. M5-S1 adds the agent requests. A line above 1 MiB closes the connection (addition to the specification).
2. In `startSupervisor`, start it at `<runDirectory>/guest.sock` (CMP-8). If one of the two listeners fails, stop the other and give `cannot_listen`. `stop()` stops the two.
3. In `main-container.ts`, set `SUPERVISOR_COMMAND` to `["tini", "--", "/opt/mindhead/bin/mindhead", "supervisor"]`. The workspace image already has this program (M2-S3-T02b).
4. In "tests/e2e/containers.test.ts", change the test of ISO-9: `ps -o ppid= -C mindhead` takes the place of `ps -o ppid= -C sleep`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-8: the guest socket answers and stays open` | `src/supervisor/guest-socket.test.ts` | In a temporary directory, the socket has the mode `0600`. Two lines give two lines `{"ok":false,"e":"not available"}`. A client that breaks its connection does not stop the next one. |
| `CMP-8: the sockets are in the main container` | `tests/e2e/supervisor.test.ts` | `test -S /run/mindhead/guest.sock` and `test -S /run/mindhead/control.sock` give 0 in at most 10 seconds after the start. `ps -o ppid= -C mindhead` prints `1` without its spaces, and `cat /proc/1/comm` prints `tini`. |
| `LNK-2: the workspace has no TCP port` | same | `/proc/net/tcp` and `/proc/net/tcp6` of the main container have no line whose fourth field is `0A` (listen). |

**Acceptance**

```sh
bun test src/supervisor/guest-socket.test.ts
bun test tests/e2e/supervisor.test.ts
bun test tests/e2e/containers.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rn "sleep.*infinity" src` prints nothing.
- [ ] `bun test tests/e2e/isolation.test.ts` passes with the new command.

### M2-S5-T06 Connect standard input and output to the supervisor

- Size: medium
- Depends on: M2-S5-T05b
- Implements: TRN-29
- Read: docs/specs/hosts/transport.md section 4 "The link"
- Files: create `src/supervisor/connect.ts`; create `src/supervisor/connect.test.ts`; change `src/supervisor/main.ts`; change `src/container/main.ts`; change `tests/e2e/supervisor.test.ts`
- Gives:
  - `runConnect` in `src/supervisor/connect.ts`: `runConnect(deps: { socketPath: string; stdin: ReadableStream<Uint8Array>; stdout: (bytes: Uint8Array) => Promise<void>; stderr: (text: string) => void; clock: Clock }): Promise<number>`
- Uses:
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]` (M2-S3-T02)
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `FrameReader` in `src/shared/link/frames.ts`: `class FrameReader { push(bytes: Uint8Array): Outcome<Frame[], "bad_length" | "bad_kind" | "bad_json"> }` (M2-S5-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The command `mindhead connect` is a bridge between an `exec -i` and the supervisor.

**Steps**

1. In `connect.ts`, export `runConnect`. Set `CONNECT_LIMIT_MS = 15_000 // TRN-29`. With an absent socket or a refused connection, try again each 100 ms until the limit, because the supervisor can still be in its start.
2. After the connection, the first byte from the supervisor must come before the same limit, counted from the start of the program. If not, write `mindhead: the supervisor does not answer` to `stderr` and return 1.
3. Send nothing that did not come from `stdin`. Copy the bytes in the two directions unchanged, and wait for each write before the next read.
4. At the end of `stdin`, close the socket and return 0. At the end of the socket, return 0. If the socket breaks, return 1.
5. Add the word `connect` to `SUPERVISOR_WORDS` in `src/container/main.ts` and to `runSupervisorProgram` in `src/supervisor/main.ts`, with the socket "/run/mindhead/control.sock".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-29: without a supervisor the command ends after 15 seconds` | `src/supervisor/connect.test.ts` | With a `TestClock`, for no socket, a socket file without a listener, and a server that accepts and is silent: at 14999 ms the result is open. At 15000 ms it is 1, and `stderr` has `mindhead: the supervisor does not answer`. |
| `TRN-29: bytes go unchanged in both directions` | same | 1 MiB of random bytes in each direction through a real Unix socket have the same SHA-256. The end of `stdin` then gives 0. |
| `TRN-29: the command works in the main container` | `tests/e2e/supervisor.test.ts` | `exec -i <main> /opt/mindhead/bin/mindhead connect` with a `hello` frame on standard input prints a frame with `"ok":true`. `run --rm --network none <workspace image> /opt/mindhead/bin/mindhead connect` ends with 1 after 15 to 25 seconds. |

**Acceptance**

```sh
bun test src/supervisor/connect.test.ts
bun test tests/e2e/supervisor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Standard output has only bytes of the link.

**Common mistakes.** In the end-to-end test, keep the standard input open until the answer is there. The case without a supervisor waits 15 real seconds: give this one test a limit of 40 seconds.

### M2-S5-T06b Open a byte stream through the engine

- Size: small
- Depends on: M2-S5-T06
- Implements: none
- Secondary: TRN-27
- Read: docs/specs/hosts/transport.md section 4 "The link"
- Files: change `src/controller/transport/host-command.ts`; create `src/controller/transport/host-stream.test.ts`; change `src/controller/containers/host-engine.ts`; change `src/controller/containers/host-engine.test.ts`; change `src/testing/recording-engine.ts`
- Gives:
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }`
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess`
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01`
  - `RecordedCall` in `src/testing/recording-engine.ts`: `type RecordedCall = { method: "read" | "change" | "run" | "inspect" | "readHostFile" | "openStream"; args: string[]; stdin?: string }`
- Uses:
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = ({ kind: "local" } | { kind: "shell"; prefix: readonly string[] }) & { env?: Readonly<Record<string, string>>; withoutEnv?: readonly string[] }` (M1-S5-T01)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `openHostEngine` in `src/controller/containers/host-engine.ts`: `openHostEngine(access: EngineAccess, facts: HostEngineFacts): HostEngine` (M2-S1-T01)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** The controller can start one engine command without a time limit and exchange bytes with it.

**Steps**

1. In `host-command.ts`, export `openHostStream`. It starts the program in the same way as `runHostCommand`: the same words for the route and the same environment. It has no time limit and no output limit.
2. Keep bytes and an end that come before `onBytes` or `onEnd` is set, and give them to the function when it is set. `onEnd` gets one call: `exit code <n>: <last 500 characters of standard error>`, or the text of the error if the program did not start.
3. `kill()` sends `SIGTERM`, and `SIGKILL` after 1.5 seconds. `write` after the end does nothing.
4. In `host-engine.ts`, add `openStream` to the interface and to `openHostEngine`. It calls `openHostStream` with the route and the program of its `EngineAccess`.
5. In `recording-engine.ts`, record the call `openStream`. A `success` of the answer function has the `ByteProcess` as its value. Each other result gives a process that ends at once with the message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-27: a stream carries bytes in the two directions` | `src/controller/transport/host-stream.test.ts` | `openHostStream({ kind: "local" }, ["cat"])`: 1 MiB of random bytes come back with the same SHA-256. After `kill()`, `onEnd` has one call. |
| `TRN-27: the end of a stream has its cause` | same | `["sh", "-c", "echo x >&2; exit 3"]` gives `exit code 3: x`. `["/absent/program"]` calls `onEnd` one time with a text that contains `/absent/program`. |
| `TRN-27: the engine program gets the words of the stream` | `src/controller/containers/host-engine.test.ts` | With `makeFakeEngine("podman")`, `openStream(["exec", "-i", "m", "x"])`: the last item of `calls()` has the `argv` `exec -i m x`. |

**Acceptance**

```sh
bun test src/controller/transport/host-stream.test.ts
bun test src/controller/containers/host-engine.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file of `src/controller/` than `host-command.ts` calls `Bun.spawn` for a host.

### M2-S5-T07 Open the link from the controller

- Size: medium
- Depends on: M2-S5-T06b
- Implements: TRN-27, TRN-28, TRN-31, CMP-18, LNK-10
- Read: docs/specs/hosts/transport.md section 4 "The link" and "Start, check and repair of a link"
- Files: create `src/controller/transport/workspace-link.ts`; create `src/controller/transport/workspace-link.test.ts`; create `tests/e2e/link.test.ts`
- Gives:
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }`
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onStatus?: (status: LinkStatus) => void; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry> }`
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: LinkDeps); start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; sendData(frame: Frame): Outcome<true, "too_large" | "not_open"> }`
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, deps: Omit<LinkDeps, "open">): WorkspaceLink`
- Uses:
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { constructor(deps: LinkSessionDeps); request(method: string, params: unknown, limit?: number): Promise<Outcome<unknown, RequestReason>>; notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void }` (M2-S5-T03)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `RequestReason` in `src/shared/link/session.ts`: `type RequestReason = "refused" | "too_large" | "function_absent" | "not_in_protocol"` (M2-S5-T03)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess` (M2-S5-T06b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller starts one `exec -i` process for a workspace, and the link is open after a good `hello`.

**Steps**

1. In `workspace-link.ts`, export the class `WorkspaceLink`. Before `start()`, the state is `closed`. `start()` sets `opening`, calls `open`, and connects the `ByteProcess` to a `LinkSession` with the side `controller`. A second `start()` in the states `opening` and `open` does nothing.
2. Send `hello` as the first request with `{ protocols: [1], supports: [], needs: [] }` and `HELLO_LIMIT_MS = 30_000 // TRN-31`. A `success` sets the state `open` with `hello` in the status.
3. Each other result of `hello` calls `kill()` and sets `down` with the message as `cause`. The end of the process also sets `down`, with the cause of `onEnd`, and `close()` of the session. `close()` calls `kill()` and sets `closed`. `onStatus` gets each change one time.
4. `request` in the state `opening` waits for `hello` and sends nothing before it (LNK-10). If the link goes down before that, and in each other state than `open`, give `unknown("connection_lost", ...)` without a send. `sendData` gives `not_open` in each state other than `open`.
5. Export `workspaceLink`. Its `open` is `engine.openStream(["exec", "-i", container, "/opt/mindhead/bin/mindhead", "connect"])`.
6. The controller never listens for a link, and only `start()` starts a process (CMP-18).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-10: no request goes out before hello is complete` | `src/controller/transport/workspace-link.test.ts` | `open` is `openHostStream` with `argv` of a test supervisor whose `hello` answer has `afterMs: 300`. `request("ping", {})` is open while `received()` has only `hello`. Then it gives `pong`, and `received()` is `hello`, `ping`. |
| `TRN-31: no answer to hello ends the process after 30 seconds` | same | `hello` is `{ silent: true }`. With a `TestClock`: at 29999 ms the state is `opening`. At 30000 ms it is `down`, and `kill` of the `ByteProcess` had one call. An `{ error: "x" }` for `hello` gives `down` with the cause `x`. |
| `CMP-18: only the controller starts the link` | same | Before `start()`, `open` has no call, and `request` gives `connection_lost`. A test supervisor with `{ exit: 3 }` for `ping` gives `down` with a cause that starts with `exit code 3`. |
| `TRN-27 TRN-28 CMP-18: the link is an exec process without a port` | `tests/e2e/link.test.ts` | After `start()`, one line of `ps -eo args` contains `exec -i <container> /opt/mindhead/bin/mindhead connect`. `hello.instance` has 32 characters. The lines with the state `0A` in `/proc/net/tcp` and `/proc/net/tcp6` of the host process and of the container are equal before and after `start()`. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The answer to `hello` goes through its schema before `onStatus`.

**Common mistakes.** Other programs of the host can open a port during the test. Compare only the lines whose inode belongs to the test process or to its child processes.

### M2-S5-T08 Agree on the protocol version

- Size: medium
- Depends on: M2-S5-T07
- Implements: TRN-30, TRN-64, TRN-65, LNK-38, LNK-39, LNK-40
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session"; docs/specs/hosts/transport.md section 4 "Start, check and repair of a link"
- Files: create `src/shared/link/protocol.ts`; create `src/shared/link/protocol.test.ts`; change `src/shared/link/session.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`
- Gives:
  - `ProtocolRules` in `src/shared/link/protocol.ts`: `type ProtocolRules = { version: number; methods: readonly string[]; encodeRequest(method: string, params: unknown): unknown; decodeAnswer(method: string, value: unknown): unknown }`
  - `ProtocolSupport` in `src/shared/link/protocol.ts`: `type ProtocolSupport = { newest: ProtocolRules; previous: ProtocolRules | undefined }`
  - `PROTOCOL` in `src/shared/link/protocol.ts`: `const PROTOCOL: ProtocolSupport`
  - `selectProtocol` in `src/shared/link/protocol.ts`: `selectProtocol(support: ProtocolSupport, version: unknown): Outcome<ProtocolRules, "unsupported_version">`
  - `LINK_REFUSED_TEXT` in `src/shared/link/protocol.ts`: `const LINK_REFUSED_TEXT: string`
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void; setRules(rules: ProtocolRules): void } // also constructor, request of M2-S5-T03`
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onStatus?: (status: LinkStatus) => void; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry>; protocol?: ProtocolSupport }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: LinkDeps); start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; sendData(frame: Frame): Outcome<true, "too_large" | "not_open"> }` (M2-S5-T07)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }` (M2-S5-T07)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `RequestReason` in `src/shared/link/session.ts`: `type RequestReason = "refused" | "too_large" | "function_absent" | "not_in_protocol"` (M2-S5-T03)

**Goal.** The controller speaks its version and the version before, and refuses each other supervisor without a change in the workspace.

**Steps**

1. In `protocol.ts`, export the types of Gives and `PROTOCOL`: the version 1 with all names of `LINK_CATALOG` as `methods` and functions that change nothing, and `previous: undefined`. The first release has no release before it.
2. Export `selectProtocol`. It gives the rules whose `version` is `version`. A value that is not a whole number from 1, and each other version, give `failure("unsupported_version", LINK_REFUSED_TEXT)`.
3. Export `LINK_REFUSED_TEXT = "The supervisor of this workspace is too old or too new. Start the workspace again."` (TRN-65).
4. In `session.ts`, add `setRules`. After it, `request` gives `failure("not_in_protocol", <method>)` for a method that is not in `methods` and sends nothing (LNK-40). It sends the result of `encodeRequest`, and checks the result of `decodeAnswer` with the schema.
5. In `workspace-link.ts`, `hello` has the same form in all versions. `protocols` has the versions of `protocol`, the newest first. The default is `PROTOCOL`. After the answer, call `selectProtocol` with its field `protocol`, then `setRules`, and only then set `open`.
6. For `unsupported_version`, call `kill()` and set the state `refused` with the message as `cause`. `onStatus` gets it one time. Send no other request and no engine command, and do not try again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-30 LNK-39: supervisors of other versions are refused` | `src/controller/transport/workspace-link.test.ts` | A `protocol` with the versions 3 and 2, and test supervisors with 1 and 4: the state is `refused` with `LINK_REFUSED_TEXT`, `open` has one call after `advance(300000)`, and `received()` has only `hello` with `protocols` `[3, 2]`. |
| `TRN-64 LNK-38: the newest and the previous version work` | same | With test supervisors of the versions 3 and 2, `ping` gives `pong`. The rules of version 2 change the answer `old` into `pong`: a test supervisor of version 2 that answers `old` gives `pong`. |
| `LNK-40: only messages and fields of the older version go out` | same | The rules of version 2 lack `term.close` and remove `lines` from `term.read`. `term.close` gives `not_in_protocol`. In `received()`, `term.read` has only `terminal`, and there is no `term.close`. |
| `TRN-65: the refusal tells the person what to do` | `src/shared/link/protocol.test.ts` | `selectProtocol(PROTOCOL, x)` for `"1"`, 0, 1.5, 2 and `undefined` gives `unsupported_version` with a message that contains `Start the workspace again`. The version 1 gives `success`. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts
bun test src/shared/link/protocol.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `workspace-link.ts` has no version number of its own.

**Common mistakes.** Do not change `PROTOCOL` for a test. Give the support object as `protocol` of `LinkDeps`.

### M2-S5-T09 Refuse a function that the other end lacks

- Size: medium
- Depends on: M2-S5-T08
- Implements: LNK-11, LNK-13, LNK-14
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: create `src/shared/link/functions.ts`; create `src/shared/link/functions.test.ts`; change `src/shared/link/session.ts`; change `src/shared/link/session.test.ts`
- Gives:
  - `LinkFunction` in `src/shared/link/functions.ts`: `type LinkFunction = "tcp.confirm" | "devices" | "engine.details" | "file.version"`
  - `functionFor` in `src/shared/link/functions.ts`: `functionFor(method: string): LinkFunction | undefined`
  - `engineWaitAnswer` in `src/shared/link/functions.ts`: `engineWaitAnswer(supportsDetails: boolean, value: unknown): Outcome<{ ready: boolean; cause?: string }, never>`
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08`
- Uses:
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; sendData(frame: Frame): Outcome<true, "too_large">; receive(data: Uint8Array): void; close(): void; setRules(rules: ProtocolRules): void } // also constructor, request of M2-S5-T03` (M2-S5-T08)

**Goal.** No end sends a request for a function that the other end did not confirm.

**Steps**

1. In `functions.ts`, export `LinkFunction`: the functions that an end can lack. Export `functionFor`: `devices.put` and `device.open` need `devices`, and `fs.write` needs `file.version`. Each other method gives `undefined`.
2. In `session.ts`, add `setPeerFunctions` and `peerSupports`. Before the first call, the other end supports nothing. An unknown name in the list has no effect.
3. In `request`, before each other check: if `functionFor` gives a name that the other end does not support, give `failure("function_absent", <the name>)` and send nothing. Do not send a weaker form of the request (LNK-13).
4. Export `engineWaitAnswer`. Without details, only `true` and `false` are correct and give `{ ready }` (LNK-14). With details, only an object with `ready: boolean` and an optional text `cause` is correct. Each other value gives `unknown("bad_answer", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-11 LNK-13: an absent function is refused and not replaced` | `src/shared/link/session.test.ts` | Without `setPeerFunctions`, `devices.put` and `fs.write` of a controller and `device.open` of a supervisor give `function_absent` with the texts `devices`, `file.version` and `devices`. The other end got 0 bytes. |
| `LNK-11: a confirmed function goes out` | same | After `setPeerFunctions(["devices", "zz"])` and with a `catalog` that has schemas for `devices.put`, the request arrives one time. `peerSupports("devices")` is `true` and `peerSupports("tcp.confirm")` is `false`. |
| `LNK-14: an answer without details is true or false` | `src/shared/link/functions.test.ts` | Without details: `true` and `false` give `{ ready: true }` and `{ ready: false }`, and `{ ready: true }`, `null` and `"true"` give `unknown` `bad_answer`. With details: `{ ready: false, cause: "x" }` gives the same object, and `true` gives `unknown` `bad_answer`. |

**Acceptance**

```sh
bun test src/shared/link/session.test.ts
bun test src/shared/link/functions.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `functionFor` runs before a byte of the request goes out.

### M2-S5-T09b Exchange the function lists in hello

- Size: medium
- Depends on: M2-S5-T09
- Implements: LNK-37
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/supervisor.test.ts`
- Gives:
  - `FunctionLists` in `src/controller/transport/workspace-link.ts`: `type FunctionLists = { supports: readonly string[]; needs: readonly string[] }`
  - `CONTROLLER_FUNCTIONS` in `src/controller/transport/workspace-link.ts`: `const CONTROLLER_FUNCTIONS: FunctionLists`
  - `SUPERVISOR_FUNCTIONS` in `src/supervisor/supervisor.ts`: `const SUPERVISOR_FUNCTIONS: { supports: readonly string[]; needs: readonly string[] }`
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry>; functions?: FunctionLists } // also protocol, onStatus of M2-S5-T07, M2-S5-T08`
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry>; functions?: { supports: readonly string[]; needs: readonly string[] } }`
- Uses:
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08` (M2-S5-T09)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: LinkDeps); start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; sendData(frame: Frame): Outcome<true, "too_large" | "not_open"> }` (M2-S5-T07)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>` (M2-S5-T05)
  - `PROTOCOL` in `src/shared/link/protocol.ts`: `const PROTOCOL: ProtocolSupport` (M2-S5-T08)
  - `LINK_REFUSED_TEXT` in `src/shared/link/protocol.ts`: `const LINK_REFUSED_TEXT: string` (M2-S5-T08)

**Goal.** Each end tells its functions in `hello`, and the other end uses them.

**Steps**

1. In `workspace-link.ts`, export `CONTROLLER_FUNCTIONS`, and in `supervisor.ts` export `SUPERVISOR_FUNCTIONS`. All lists are empty now. The sprint that makes a function adds its name to the lists of the two ends. They are the defaults of `functions`. In `supervisor.ts`, take `protocol` of the answer from `PROTOCOL.newest.version`.
2. Send the two lists in the request `hello` and in its answer.
3. Each end gives `supports` of the other end to `setPeerFunctions` of its session: the controller before the state `open`, and the supervisor before it answers `hello`.
4. If `needs` of the supervisor has a name that is not in `supports` of the controller, `WorkspaceLink` calls `kill()` and sets the state `refused` with the cause `The supervisor needs the function <name>. Install the newest version of Mindhead.` (addition to the specification). It does not try again.
5. If `needs` of the controller has a name that the supervisor does not support, the state is `refused` with `LINK_REFUSED_TEXT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-37: hello has the lists of the two ends` | `src/controller/transport/workspace-link.test.ts` | With `functions` `{ supports: ["devices"], needs: [] }` and a test supervisor with `supports: ["file.version"]`: `params` of `hello` in `received()` has the first lists, and `status().hello.supports` is `["file.version"]`. `devices.put` gives `function_absent`. |
| `LNK-37: a function that one end needs and the other lacks refuses the link` | same | A test supervisor with `needs: ["devices"]` gives `refused` with a cause that contains `devices`. A controller with `needs: ["file.version"]` gives `refused` with `LINK_REFUSED_TEXT`. `received()` has only `hello`. |
| `LNK-37: the supervisor does not use an absent function of the controller` | `src/supervisor/supervisor.test.ts` | A `LinkSession` sends `hello` with `supports: []`. `requestController(supervisor, "device.open", {})` gives `function_absent`, and the controller side got no request. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts
bun test src/supervisor/supervisor.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is no field in a later message that tells about a function.

### M2-S5-T10 Examine the link and open it again

- Size: medium
- Depends on: M2-S5-T09b
- Implements: TRN-32, TRN-33, TRN-34, TRN-35, TRN-56
- Read: docs/specs/hosts/transport.md section 4 "Start, check and repair of a link"
- Files: change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`; change `tests/e2e/link.test.ts`
- Gives: none
- Uses:
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: LinkDeps); start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; sendData(frame: Frame): Outcome<true, "too_large" | "not_open"> }` (M2-S5-T07)
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry>; functions?: FunctionLists } // also protocol, onStatus of M2-S5-T07, M2-S5-T08` (M2-S5-T09b)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }` (M2-S5-T07)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, deps: Omit<LinkDeps, "open">): WorkspaceLink` (M2-S5-T07)
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess` (M2-S5-T06b)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A link that is dead or closed opens again with a growing pause, and a link that the controller closed stays closed.

**Steps**

1. In `workspace-link.ts`, set `PING_INTERVAL_MS = 30_000 // TRN-32`, `PING_LIMIT_MS = 20_000 // TRN-33`, `FIRST_PAUSE_MS = 500` and `LAST_PAUSE_MS = 30_000 // TRN-35`.
2. In the state `open`, send `ping` each 30 seconds after `hello`. Each result other than `pong` in 20 seconds calls `kill()` and sets `down` with the cause `no answer to ping`.
3. In the state `down`, start the next try after the pause: 0.5, 1, 2, 4, 8, 16, 30, 30 seconds. The new try sets the state `opening`. A successful `hello` sets the pause back to 500 ms (TRN-56).
4. `close()` also cancels the timers of the pause and of `ping`. No try follows (TRN-34). A `start()` after `close()` is permitted. The states `refused` and `closed` have no timer.
5. One `WorkspaceLink` never has two processes. Give each try a number, and ignore bytes and an end of a process with an older number.
6. All open requests of the old session give `unknown`. Do not send them again on the new link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-32 TRN-33: ping each 30 seconds, and the end 20 seconds after no answer` | `src/controller/transport/workspace-link.test.ts` | With a `TestClock` and a test supervisor that answers two `ping` and is then silent: `received()` has one `ping` after 30000 ms, two after 60000 ms and three after 90000 ms. At 109999 ms the state is `open`, and at 110000 ms `down` with `no answer to ping`. |
| `TRN-34 TRN-35: the pauses double up to 30 seconds` | same | `open` gives a `ByteProcess` that ends at once, 9 times. The times between the calls of `open` are 500, 1000, 2000, 4000, 8000, 16000, 30000 and 30000 ms. After `close()` and `advance(600000)`, `open` has no more calls. |
| `TRN-56: a good hello starts with 500 ms again` | same | Four tries end at once, the fifth has a good `hello` and then ends: the sixth call of `open` comes 500 ms after this end. |
| `TRN-34: the link comes back after its process ends` | `tests/e2e/link.test.ts` | The test kills the `exec -i` process of the host with `SIGKILL`. In at most 10 seconds the state is `open` again, `hello.instance` is the same, and `State.StartedAt` of the main container did not change. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No request of an old session goes out on a new link.

### M2-S5-T10b Tell the terminal clients that a link closed

- Size: small
- Depends on: M2-S5-T10
- Implements: TRN-57
- Read: docs/specs/hosts/transport.md section 4 "Start, check and repair of a link"
- Files: create `src/controller/transport/terminal-clients.ts`; create `src/controller/transport/terminal-clients.test.ts`; change `src/controller/transport/workspace-link.ts`
- Gives:
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }`
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void }`
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07`
- Uses:
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: LinkDeps); start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; sendData(frame: Frame): Outcome<true, "too_large" | "not_open"> }` (M2-S5-T07)
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry>; functions?: FunctionLists } // also protocol, onStatus of M2-S5-T07, M2-S5-T08` (M2-S5-T09b)

**Goal.** Each client of a terminal learns one time that the controller closed the link.

**Steps**

1. In `terminal-clients.ts`, export the class `TerminalClients`. `add` keeps the client and returns a function that removes it. Two clients can have the same terminal.
2. `linkClosed()` calls `onLinkClosed` of each client one time and removes all clients. A client that throws does not stop the others.
3. In `workspace-link.ts`, make one `TerminalClients` for each `WorkspaceLink` as `terminals`. A change to the state `closed` or `refused` calls `linkClosed()`, also during a pause. The state `down` does not call it (TRN-57).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-57: a closed link tells each terminal client` | `src/controller/transport/terminal-clients.test.ts` | A `WorkspaceLink` with two clients. After `close()` in the state `open`, each has one call of `onLinkClosed`. With new clients, the same holds for `close()` in the state `down`. A second `close()` gives no more calls. |
| `TRN-57: a link that only broke tells nothing` | same | The process ends by itself, and the state goes to `down`, `opening` and `open`: `onLinkClosed` has 0 calls. A client that was removed gets no call after `close()`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `onLinkClosed` has one caller: `linkClosed()`.

### M2-S5-T11 Accept requests from the supervisor

- Size: medium
- Depends on: M2-S5-T10b
- Implements: CMP-19, TRN-36
- Read: docs/specs/hosts/transport.md section 4 "Requests, responses and events"
- Files: create `src/controller/transport/supervisor-requests.ts`; create `src/controller/transport/supervisor-requests.test.ts`; change `src/controller/transport/workspace-link.ts`; change `tests/e2e/link.test.ts`
- Gives:
  - `SupervisorRequestHandler` in `src/controller/transport/supervisor-requests.ts`: `type SupervisorRequestHandler = (workspaceId: string, method: string, params: unknown) => Promise<Outcome<unknown, string>>`
  - `supervisorHandlers` in `src/controller/transport/supervisor-requests.ts`: `supervisorHandlers(workspaceId: string, handle: SupervisorRequestHandler): LinkHandlers`
  - `notAvailable` in `src/controller/transport/supervisor-requests.ts`: `const notAvailable: SupervisorRequestHandler`
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, workspaceId: string, deps: Omit<LinkDeps, "open" | "handlers"> & { handle?: SupervisorRequestHandler }): WorkspaceLink`
  - `registerSupervisorRequests` in `src/controller/transport/supervisor-requests.ts`: `registerSupervisorRequests(controller: object, prefix: string, handler: SupervisorRequestHandler): void`
  - `requestHandlerOf` in `src/controller/transport/supervisor-requests.ts`: `requestHandlerOf(controller: object): SupervisorRequestHandler`
- Uses:
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkCatalogEntry` in `src/shared/link/catalog.ts`: `type LinkCatalogEntry = { sender: "controller" | "supervisor"; seconds: number | "event"; roomSeconds?: number; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }` (M2-S5-T02)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `LinkDeps` in `src/controller/transport/workspace-link.ts`: `type LinkDeps = { open: () => ByteProcess; clock: Clock; onEvent?: (name: string, data: unknown) => void; onData?: (frame: Frame) => void; handlers?: LinkHandlers; catalog?: Record<string, LinkCatalogEntry>; functions?: FunctionLists } // also protocol, onStatus of M2-S5-T07, M2-S5-T08` (M2-S5-T09b)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>` (M2-S5-T05)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08` (M2-S5-T09)

**Goal.** Requests go in both directions on one link, and the controller refuses each supervisor request that is not permitted.

**Steps**
1. In `supervisor-requests.ts`, export `supervisorHandlers`. It has one handler for `device.open` and for each name of `LINK_CATALOG` that starts with `agent.` and has the sender `supervisor`. Each calls `handle(workspaceId, <method>, <params>)`.
2. There is no handler for a different method. `LinkSession` thus answers it with `not permitted: <method>` before a handler runs (TRN-36).
3. `workspaceId` is that of the link, never a value of the parameters: a workspace cannot name a different one.
4. Export `notAvailable`. It gives `failure("not_ready", "This operation is not available.")` for each method. It is the stand-in until M5-S1 (`agent.*`) and M6-S2 (`device.open`).
5. In `workspace-link.ts`, give `workspaceLink` the parameters `workspaceId` and `handle`. It sets `handlers` with `supervisorHandlers`. The default of `handle` is `notAvailable`. Change the call in "tests/e2e/link.test.ts".
6. Export `registerSupervisorRequests`. It keeps the handler for this controller object and this prefix of a method. A second handler for the same prefix throws a `Bug`. Export `requestHandlerOf`: its handler calls the registered handler with the longest prefix that the method starts with, at the time of the request, else `notAvailable`. M2-S8-T10 gives it to the links.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-19: each end answers a request of the other end` | `src/controller/transport/supervisor-requests.test.ts` | A `WorkspaceLink` over the socket of a real `startSupervisor`, and a `catalog` at the two ends with schemas for `agent.status`. `ping` and `requestController(supervisor, "agent.status", {})` are open at the same time. They give `pong` and the value of `handle`. |
| `TRN-36: other supervisor requests are refused` | same | The test supervisor sends `workspace.remove`, `ping`, `agent.` and `agent.nothing`. `answers()` has four responses with `ok: false`. Their texts are `not permitted: ` and then the name that the test sent, and `handle` has 0 calls. |
| `TRN-36: a workspace cannot name a different workspace` | same | `agent.status` with `{ workspaceId: "b" }` on the link of `a`: `handle` gets `a` as its first argument. |
| `CMP-19: the handler with the longest prefix answers` | same | For one controller object, `agent.` and `agent.publish` have their own handlers. `requestHandlerOf` gives `agent.publish` to the second and `agent.status` to the first. `device.open`, and each method for a different object, gives `not_ready`. A second `agent.` throws. |

**Acceptance**

```sh
bun test src/controller/transport/supervisor-requests.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is a list of permitted methods and no list of refused ones.

**Common mistakes.** `agent.status` has `notReady` in `LINK_CATALOG` until M5-S1. A test gives its own `catalog`. Do not change `LINK_CATALOG` for a test.

### M2-S5-T12 Own the terminals in the supervisor

- Size: medium
- Depends on: M2-S5-T11
- Implements: CMP-5, CMP-6
- Read: docs/specs/controller/components.md section 4 "Components and data"; docs/specs/interfaces/link-messages.md section 4 "Terminals"
- Files: change `package.json`; change `bun.lock`; create `src/supervisor/terminals.ts`; create `src/supervisor/terminals.test.ts`; change `src/supervisor/main.ts`
- Gives:
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }`
- Uses:
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void }` (M2-S5-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }` (M2-S5-T02b)
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08` (M2-S5-T09)
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)

**Goal.** A program runs in a terminal of the supervisor, and a link gets the present screen and the new output.

**Steps**

1. Run `bun add --exact @xterm/headless @xterm/addon-serialize`. It changes `package.json` and `bun.lock`.
2. In `terminals.ts`, export the class `Terminals` with handlers for the seven methods `term.*`. An unknown terminal gives `failure("absent", "no terminal <terminal>")`. `onChange` gets a call after a start, an end, a new size and a removal of a terminal.
3. `term.open` starts `argv` with the option `terminal` of `Bun.spawn`, `cwd`, and the environment of the supervisor with `env` and `TERM=xterm-256color`. The output goes to a headless terminal of the same size with 2000 lines of history. An identifier in use gives `failure("in_use", ...)`, and a program that does not start gives `failure("not_started", <text>)`.
4. `term.attach` calls `write("", done)` of the headless terminal. In `done`, take the screen with the serialize add-on and add the subscription, without an `await` between them. Output after this moment goes out as frames of kind 1 on the channel. A channel in use on this session gives `failure("in_use", ...)`.
5. `onData` takes a frame of kind 2 as input for the terminal of this channel, and ignores a channel without a subscription. `term.detach` and `onLinkClosed` remove subscriptions and keep the terminal and its process. `term.resize` sets the size of the process and of the headless terminal.
6. `term.read` gives the last `lines` lines (60 without a value) as text, with `cut: true` if there are more. `term.state` gives the state and the exit code. A terminal stays after the end of its program until `term.close`.
7. `term.close` sends `SIGHUP` to the process, and `SIGKILL` after 1500 ms (addition to the specification), and removes the terminal after the end. `stop()` does this for all.
8. In `src/supervisor/main.ts`, give one `Terminals` as a part to `startSupervisor`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-6: a client gets the screen before new output` | `src/supervisor/terminals.test.ts` | `sh -c "printf '\033[31mred\033[0m'; cat"`: `screen` of `term.attach` contains `red` and the code `[31m`. A second attach on a different channel gives an equal `screen`. The input `x` then gives frames of kind 1 with `x` on the two channels. |
| `CMP-6: output during an attach comes one time` | same | `sh -c 'for i in $(seq 1 5000); do echo L$i.; done; cat'` with an attach during the output: `screen` and then the frames, written to a new headless terminal, give an equal screen to that of a later second attach. |
| `CMP-5: the terminal and its process belong to the supervisor` | same | `sh -c "echo $PPID; cat"` prints the process number of the test process. After `term.resize` to 100 and 30, `stty size` prints `30 100`. After the end of the session, `term.state` is `running`. For `sh -c "exit 3"`, it is `ended` with 3. |

**Acceptance**

```sh
bun test src/supervisor/terminals.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The end of a link ends no process of a terminal.

**Out of scope.** Operation identifiers for a repeat of `term.open` (LNK-16, M2-S6). The event `terminal.lagged` (M2-S6). Attach again after a lost link (CMP-26, M2-S6).

**Common mistakes.** `write` of the headless terminal is not immediate. A screen that you take outside `done` lacks output.

### M2-S5-T12b Attach a client of the controller to a terminal

- Size: small
- Depends on: M2-S5-T12
- Implements: none
- Secondary: CMP-5, CMP-6
- Read: docs/specs/controller/components.md section 4 "Components and data"
- Files: change `src/controller/transport/terminal-clients.ts`; change `src/controller/transport/terminal-clients.test.ts`; change `src/controller/transport/workspace-link.ts`; change `tests/e2e/link.test.ts`
- Gives:
  - `TerminalConnection` in `src/controller/transport/terminal-clients.ts`: `type TerminalConnection = { input(bytes: Uint8Array): void; detach(): Promise<void> }`
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: string, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }`
- Uses:
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }` (M2-S5-T10b)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void }` (M2-S5-T10b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, workspaceId: string, deps: Omit<LinkDeps, "open" | "handlers"> & { handle?: SupervisorRequestHandler }): WorkspaceLink` (M2-S5-T11)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** A client in the controller sees the screen of a terminal and then its output, and can type.

**Steps**

1. In `terminal-clients.ts`, add `attach`. It takes the lowest free channel from 1, calls `add`, and sends `term.attach` with `{ terminal, channel }`. A result other than `success` removes the client, frees the channel, and is the result.
2. Frames of kind 1 can arrive before the answer. Keep them for this channel. After the answer, call `onScreen` first, then `onOutput` for each kept frame in sequence, and then for each new frame.
3. `input` sends a frame of kind 2 on the channel. `detach()` sends `term.detach`, removes the client, and frees the channel after the answer.
4. In `workspace-link.ts`, give each frame of kind 1 to `terminals.onData`, and each other frame to `onData` of the dependencies. When a session ends, all channels are free. M2-S6 attaches the clients again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-6: the screen comes before the output` | `src/controller/transport/terminal-clients.test.ts` | The test supervisor answers `term.attach` after 200 ms with the screen `S`, and sends a frame of kind 1 on channel 1 with `x` before it. The calls of the client are `onScreen` with `S` and then `onOutput` with `x`. An `{ error: "x" }` gives `refused`, and the next `attach` has channel 1 again. |
| `CMP-5 CMP-6: a terminal works through the link` | `tests/e2e/link.test.ts` | `term.open` with `["bash"]` in `/workspace`, `attach`, and `input` with `id; ps -o comm= -p $PPID` and a line end: in at most 10 seconds, the output contains `uid=59000(agent)` and a line `mindhead`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] A failed `attach` leaves no client and no channel in use.

### M2-S5-T13 Send the workspace status

- Size: medium
- Depends on: M2-S5-T12b
- Implements: CMP-7
- Read: docs/specs/controller/components.md section 4 "Link and agent requests", last two paragraphs; docs/specs/interfaces/link-messages.md section 4 "Events with a revision"
- Files: create `src/supervisor/status.ts`; create `src/supervisor/status.test.ts`; change `src/supervisor/main.ts`
- Gives:
  - `parseListeners` in `src/supervisor/status.ts`: `parseListeners(tcp: string, tcp6: string): Outcome<number[], "bad_table">`
  - `SupervisorStatus` in `src/supervisor/status.ts`: `class SupervisorStatus implements SupervisorPart { constructor(deps: { clock: Clock; terminals(): TerminalDetails[]; readPorts(): Promise<Outcome<number[], string>>; notify(event: string, data: StateEvent): void; instance(): string }); terminalsChanged(): void; start(): void; stop(): void }`
- Uses:
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void }` (M2-S5-T05)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }` (M2-S5-T02b)
  - `StateEvent` in `src/shared/link/schemas.ts`: `type StateEvent = { instance: string; revision: number; changes: { set: Record<string, unknown>; removed: string[] } }` (M2-S5-T02b)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `Supervisor` in `src/supervisor/supervisor.ts`: `type Supervisor = { instance: string; session(): LinkSession | undefined; stop(): Promise<void> }` (M2-S5-T05)
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08` (M2-S5-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The supervisor sends each change of its terminals and ports, and the full status in `hello`.

**Steps**

1. In `status.ts`, export `parseListeners` for the text of `/proc/net/tcp` and `/proc/net/tcp6`: the ports of the lines with the state `0A`, sorted, each one time. A text without its head line gives `bad_table`.
2. Export the class `SupervisorStatus`. `start()` calls `readPorts` at once and then each 2 seconds of `clock` (addition to the specification). A read without `success` sends nothing and changes nothing.
3. After a change of the ports, call `notify("ports", ...)` with a `StateEvent`: `set` has each new port as text with the value `true`, and `removed` has each port that went away, as text.
4. `terminalsChanged()` compares `terminals()` with the last list. After a difference, call `notify("terminals", ...)`: `set` has the `TerminalDetails` of each new or different terminal below its identifier, and `removed` has the identifiers that went away.
5. One counter for all events starts at 0 and goes up by 1 for each event. No difference sends no event and does not change the counter. `hello()` gives `revision`, `terminals` as a list of `TerminalDetails`, and `ports` as a list of numbers, or `not_known` before the first good read.
6. In `src/supervisor/main.ts`, connect the parts: `onChange` of `Terminals` calls `terminalsChanged`, `notify` sends through `session()` of the supervisor and does nothing without a link, and `readPorts` reads the two files.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-7: only a change gives an event` | `src/supervisor/status.test.ts` | With a `TestClock`: `[80]`, `[80]`, `[80, 8080]`, an `unknown`, `[8080]`. `notify` has three calls with `revision` 1, 2 and 3: `set` `{ "80": true }`, then `set` `{ "8080": true }`, then `removed` `["80"]`. |
| `CMP-7: a terminal gives an event at its start and its end` | same | A new terminal `t` gives `set` with `state` `running`. Its end gives `set` with `state` `ended` and the exit code 0. Its removal gives `removed` `["t"]`. `hello()` then has `revision` 3 and `terminals` `[]`. |
| `CMP-7: the port table gives the listeners` | same | A recorded table with the listeners 22 and 8080, 8080 again in the second table, and a connection in the state `01`: `[22, 8080]`. An empty text gives `bad_table`. |

**Acceptance**

```sh
bun test src/supervisor/status.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A failed read of the ports sends no event.

**Out of scope.** The rules for a gap and a repeated revision (LNK-24, M2-S6). The agent state (M3-S4). Repository changes (M4-S7).

### M2-S5-T13b Check the workspace status in the controller

- Size: medium
- Depends on: M2-S5-T13
- Implements: CMP-10
- Secondary: CMP-7
- Read: docs/specs/controller/components.md section 4 "Link and agent requests", last two paragraphs; docs/specs/agents/agent-status.md table 1
- Files: create `src/shared/agent-status.ts`; create `src/controller/transport/workspace-status.ts`; create `src/controller/transport/workspace-status.test.ts`; change `tests/e2e/link.test.ts`
- Gives:
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]`
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, data: unknown): void; view(): LinkStatusView | undefined }`
  - `LinkStatusView` in `src/controller/transport/workspace-status.ts`: `type LinkStatusView = { instance: string; revision: number; agent: { state: (typeof AGENT_STATES)[number]; message?: OutsideText }; terminals: TerminalDetails[]; ports: Found<number[]>; cut: boolean }`
- Uses:
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }` (M2-S5-T02b)
  - `StateEvent` in `src/shared/link/schemas.ts`: `type StateEvent = { instance: string; revision: number; changes: { set: Record<string, unknown>; removed: string[] } }` (M2-S5-T02b)
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, workspaceId: string, deps: Omit<LinkDeps, "open" | "handlers"> & { handle?: SupervisorRequestHandler }): WorkspaceLink` (M2-S5-T11)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: string, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }` (M2-S5-T12b)

**Goal.** The controller knows the terminals and ports of a workspace, and uses no value that it did not check.

**Steps**

1. In `workspace-status.ts`, export the class `WorkspaceStatus`. `baseline` replaces all data. `apply` changes the data with `set` and `removed` of the events `terminals`, `ports` and `agent`. Before the first `baseline`, `view()` is `undefined` and `apply` does nothing.
2. Check each value (CMP-10). A port is a whole number from 1 to 65535. A terminal must match the schema of `TerminalDetails`, with an identifier of `^[a-z0-9-]{1,64}$` and a size from 1 to 1000. Drop an entry that is not correct and keep the others.
3. In `src/shared/agent-status.ts`, export `AGENT_STATES`. An agent state that is not in it becomes `unknown`. A status without an agent also has `unknown`. In `set` of the event `agent`, the keys are `state` and `message`.
4. Give `message` through `stripControlCharacters(outsideText(message, "agent"))`, cut the text at 4096 characters (addition to the specification), and make it an `OutsideText` with the source `agent` again.
5. The value `not_known` for the ports gives `found: false`, and not an empty list.
6. Limit the lists to 256 terminals and 1024 ports (addition to the specification). Drop the entries above the limit and set `cut: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-10: values that are not correct are dropped` | `src/controller/transport/workspace-status.test.ts` | `baseline` with the agent `{ state: "happy", message: "a\u0007b\u001b[1m" }`, the ports 0, 70000, `"x"` and 8080, and one terminal with and one without `terminal`: `state` is `unknown`, `message.raw` is `ab[1m`, the ports are `[8080]`, and there is one terminal. |
| `CMP-10: a list above its limit is cut and marked` | same | The ports 1 to 2000 give 1024 ports and `cut: true`. The ports 1 to 1024 give `cut: false`. `ports: "not_known"` gives `found: false`. |
| `CMP-7 CMP-10: an event changes only its items` | same | After `baseline` with the port 80, `apply("ports", ...)` with `set` `{ "8080": true, "0": true }` and `removed` `["80"]` gives `[8080]`. `apply("ports", 5)` changes nothing. |
| `CMP-7: a new listener and a new terminal reach the controller` | `tests/e2e/link.test.ts` | `onEvent` of the link calls `apply`. After `term.open` of `["python3", "-m", "http.server", "8123"]` as `web`: in at most 10 seconds the view has the terminal `web` and the port 8123. After `term.close`, the two go away in at most 10 seconds. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-status.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No code outside `workspace-status.ts` reads the raw data of an event.

### M2-S5-T14 Give the kernel report through the link

- Size: medium
- Depends on: M2-S5-T13b
- Implements: none
- Secondary: ISO-35, LNK-2, LNK-3
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence" and section 5 "Kernel checks"
- Files: create `src/supervisor/kernel-part.ts`; create `src/supervisor/kernel-part.test.ts`; change `src/supervisor/main.ts`; change `src/controller/containers/kernel-report.ts`; change `src/controller/containers/kernel-report.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/isolation.test.ts`; change `tests/e2e/audit.test.ts`; change `tests/e2e/startup-sequence.test.ts`
- Gives:
  - `kernelPart` in `src/supervisor/kernel-part.ts`: `kernelPart(read: () => Promise<string>): SupervisorPart`
  - `linkKernelReport` in `src/controller/containers/kernel-report.ts`: `linkKernelReport(link: WorkspaceLink): KernelReportSource`
  - `StartedWorkspace` in `src/testing/workspace-target.ts`: `type StartedWorkspace = { result: Outcome<true, string>; stages: string[]; audits: AuditResult[]; workspace: TestWorkspace; link: WorkspaceLink }`
- Uses:
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void }` (M2-S5-T05)
  - `KernelReportSource` in `src/controller/containers/kernel-report.ts`: `type KernelReportSource = (container: string) => Promise<Outcome<KernelStatus, string>>` (M2-S2-T06)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, workspaceId: string, deps: Omit<LinkDeps, "open" | "handlers"> & { handle?: SupervisorRequestHandler }): WorkspaceLink` (M2-S5-T11)
  - `parseKernelStatus` in `src/shared/kernel-status.ts`: `parseKernelStatus(text: string): Outcome<KernelStatus, "bad_status">` (M2-S2-T06)
  - `execKernelReport` in `src/controller/containers/kernel-report.ts`: `execKernelReport(engine: HostEngine): KernelReportSource` (M2-S2-T06)
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** The audit uses the report of the supervisor about itself, and the stand-in of M2-S2 goes away.

**Steps**

1. In `kernel-part.ts`, export `kernelPart` with the handler `supervisor.report`. It calls `read` and `parseKernelStatus` at each request and keeps no value between two requests. A read that throws and a bad text give a `failure`, not zeros.
2. In `src/supervisor/main.ts`, add this part with a `read` of `/proc/self/status`: the status of the supervisor process itself (ISO-35).
3. In `kernel-report.ts`, export `linkKernelReport`. It calls `link.request("supervisor.report", {})` and ignores the name of the container, because the link belongs to one container. A refused, unanswered or damaged answer is not a `success`.
4. In `startTestWorkspace`, make a `workspaceLink` after `afterCreate`, call `start()`, and give `linkKernelReport(link)` to `createAudit`. The audit keeps its limit of 10 seconds, also for the wait for `hello`. `workspace.cleanup()` calls `link.close()` first.
5. Delete `execKernelReport`. The unit test `ISO-35: a status that nobody can read is not known` keeps its name and uses `linkKernelReport` with the answers `{ silent: true }`, `{ exit: 1 }` and `{ raw: "00000004" }`: each gives `unknown`.
6. In "tests/e2e/audit.test.ts" and "tests/e2e/startup-sequence.test.ts", use `linkKernelReport` in its place. In the test of ISO-35, compare with `/proc/<process number of the supervisor>/status`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-35 LNK-2: each request reads the kernel status again` | `src/supervisor/kernel-part.test.ts` | `read` gives a text with `Seccomp: 2` and then one with `Seccomp: 0`: two requests give `seccomp` `2` and `0`. A `read` that throws, and an empty text, give an answer with `ok: false`. |
| `ISO-35 LNK-3: the audit gets the data of the catalog or fails` | `src/controller/containers/kernel-report.test.ts` | Four test supervisors: the default report gives `success` with `seccomp` `2`. A report without `capBnd` gives `unknown` `bad_answer`, `{ error: "x" }` gives `failure` `refused`, and `{ silent: true }` gives `unknown` `timeout` after `advance(10000)`. |
| `ISO-35 LNK-2 LNK-3: a weaker supervisor process fails the audit` | `tests/e2e/isolation.test.ts` | With `remove: ["--cap-drop"]`, `supervisor.report` on `link` gives a `capBnd` that is not `0000000000000000`, and the message of `result` contains `kernel-capabilities`. Without a change, `result` is `success`, and the four values equal the lines `CapEff`, `CapBnd`, `NoNewPrivs` and `Seccomp` of `/proc/<pid>/status` of the supervisor. |

**Acceptance**

```sh
bun test src/supervisor/kernel-part.test.ts
bun test src/controller/containers/kernel-report.test.ts
bun test tests/e2e/isolation.test.ts
grep -rl execKernelReport src tests scripts | wc -l
bun test tests/e2e/audit.test.ts tests/e2e/startup-sequence.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; `0`; `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code keeps a kernel report for a second audit.
- [ ] The table of weaker containers in `tests/e2e/isolation.test.ts` still has its eight rows and passes.

**Out of scope.** A report that arrives before the request of its audit (LNK-43, M2-S6).

**Common mistakes.** The answer must come from "/proc/self" of the supervisor. A program that the supervisor starts for the read has a status of its own.

### M2-S5-T15 Add the demonstration of the sprint

- Size: medium
- Depends on: M2-S5-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s5.ts`
- Gives: none
- Uses:
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `workspaceLink` in `src/controller/transport/workspace-link.ts`: `workspaceLink(engine: HostEngine, container: string, workspaceId: string, deps: Omit<LinkDeps, "open" | "handlers"> & { handle?: SupervisorRequestHandler }): WorkspaceLink` (M2-S5-T11)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess` (M2-S5-T06b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: string, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }` (M2-S5-T12b)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** One script shows the supervisor, the link and a terminal.

**Steps**

1. Create the script. It makes an `E2eTarget` value in the same way as the script "scripts/dev/demo-m2-s1.ts". Remove all objects in a `finally` part.
2. Step 1: call `startTestWorkspace(target)`. Print `protocol`, `instance`, `supports` and `needs` of `link.status().hello`.
3. Step 2: print the checks `kernel-capabilities`, `kernel-no-new-privileges` and `kernel-seccomp` of `audits[0]`. Each state must be `ok`.
4. Step 3: open `bash` with `term.open` and attach a client. Send `id`, `touch /usr/x` and `curl --max-time 3 http://169.254.169.254/`. Print the screen. It must contain `uid=59000`, `Read-only file system` and `curl: (`.
5. Step 4: kill the `exec -i` process of the host. Print each state of the link up to `open`: `down`, `opening`, `open`. Attach to the same terminal again, and print its screen, which must also contain `uid=59000`.
6. Step 5: connect a `WorkspaceLink` to a test supervisor with `protocol: 9`. Print the state `refused` and its cause, which must contain `Start the workspace again`.
7. Print `STEP <n> OK: <text>` after each step and `M2-S5 DEMO PASSED` as the last line. Exit with 1 at the first step that does not give the expected result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s5.ts
bun run check
```

Expected: five lines `STEP 1 OK` to `STEP 5 OK`, the last line `M2-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The terminal of step 4 has the output of step 3.
- [ ] No process `exec -i` stays after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CMP-7 | The events of the test runs. The agent state comes in M3-S4 and the repository changes come in M4-S7. | M4-S8 |
| TRN-57 | The terminal in the window shows that the link closed. | M4-S5 |
| TRN-65 | The command line tells the person to start the workspace again. | M3-S15 |
| LNK-2 | The operations of the catalog rows that have `notReady`. The device methods are the last ones. | M6-S8b |
| LNK-3 | The data or the receipt of the catalog rows that have `notReady`. | M6-S8b |
| LNK-11 | The window tells that a function is not available. | M6-S2 |
| LNK-13 | The window refuses to save a file without the version check. | M4-S13 |
| LNK-14 | The answer of a real supervisor with a nested engine. | M2-S10 |
| LNK-39 | The window tells the person one time to start the workspace again. | M4-S13 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S5
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows `uid=59000` and two refusals. Step 4 shows `down`, `opening` and `open`, and the same screen. Step 5 shows `refused`. The last line is `M2-S5 DEMO PASSED`.
