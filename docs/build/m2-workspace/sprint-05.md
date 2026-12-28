# M2-S5 Supervisor and link

Milestone: M2 workspace
Sprint: M2-S5
Depends on: M2-S4
Requirements: CMP 5-10, 18-19; TRN 27-42, 56-60, 64-65; LNK 1-8, 10-14, 37-40
Specifications: docs/specs/controller/components.md, docs/specs/hosts/transport.md, docs/specs/interfaces/link-messages.md
Tasks: 15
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

- D1: The supervisor program is in the product build and in the workspace image, and starts under `tini` in the main container (M2-S5-T05).
- D2: The controller opens the link through an engine command with standard input and output, and the two ends use the frames of TRN-37 to TRN-39 and TRN-58 to TRN-60 (M2-S5-T01, M2-S5-T06, M2-S5-T07).
- D3: `hello` returns the supervisor report, and the two sides agree on a protocol version or refuse (M2-S5-T07, M2-S5-T08, M2-S5-T09).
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

**Goal.** A pure codec changes messages and data into frames and rebuilds them from each cut of the byte stream.

**Steps**
1. Export `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` and `MAX_FRAME_BYTES = 33_554_432 // TRN-38, TRN-39`. The limit applies to the value of the part Length (payload plus 5).
2. Export `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">`: 4 bytes length, 1 byte kind, 4 bytes channel, payload, all numbers unsigned and big-endian.
3. Export `class FrameReader` with `push(bytes: Uint8Array): Outcome<Frame[], "bad_length" | "bad_kind" | "bad_json">`. It keeps an incomplete frame for the next call.
4. Examine the length as soon as its 4 bytes are there. Below 5 or above the limit gives `bad_length`, before more data is kept. A kind above 5 gives `bad_kind`.
5. For kind 0, the payload must be UTF-8 and correct JSON. If not, give `bad_json`. After a failure, each later `push` gives the same failure: the caller must drop the link.
6. Keep the received parts in a list and join them only for a complete frame, so that one byte at a time does not copy all data again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-58: the example of the specification has its exact bytes` | `src/shared/link/frames.test.ts` | Kind 1, channel 3, payload `ok`: `00 00 00 07 01 00 00 00 03 6f 6b`. The channel `0x80000000` survives a write and a read. |
| `TRN-37: cuts at each position give the same frames` | same | 20 frames of all kinds, one byte at a time and with 200 random cuts from a fixed seed. |
| `TRN-38: a frame above 32 MiB is refused before a write` | same | A payload of the limit minus 5 bytes passes. One byte more gives `too_large`. |
| `TRN-39: a false length is refused immediately` | same | The lengths 4 and 32 MiB plus 1 give `bad_length` after 4 bytes. |
| `TRN-60: a damaged message is refused` | same | Kind 0 with `{` and with bytes that are not UTF-8 gives `bad_json`. A later good frame also gives the failure. |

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
- Implements: TRN-59, LNK-1, LNK-4, LNK-12
- Read: docs/specs/interfaces/link-messages.md section 4 "How to read the catalog" and all catalog tables; docs/specs/hosts/transport.md table 3
- Files: create `src/shared/link/messages.ts`; create `src/shared/link/catalog.ts`; create `src/shared/link/catalog.test.ts`

**Goal.** Each message of the link has one entry with its sender, its time limit and its repeat class.

**Steps**
1. In `messages.ts`, export the `zod` schemas and types of table 3: request `{ t: "req", id, m, p }`, response `{ t: "res", id, ok: true, r }` or `{ t: "res", id, ok: false, e }`, event `{ t: "evt", e, d }`. An unknown additional field is dropped (LNK-12).
2. Export `parseMessage(value: unknown): Outcome<LinkMessage, "bad_message">`.
3. In `catalog.ts`, export `const CATALOG` with one entry for each row of the catalog: `{ sender: "controller" | "supervisor", seconds: number | "event", repeat: "read" | "change" | "session" | "delivery" | "state", params: ZodType, answer: ZodType }`. `login.put` has 30 seconds and the field `roomSeconds: 60`.
4. Write complete schemas now for `hello`, `ping`, `supervisor.report`, `term.open`, `term.attach`, `term.detach`, `term.resize`, `term.close`, `term.read`, `term.state`, `engine.wait`, and the events `terminal.screen`, `terminals`, `ports` and `agent`.
5. The other entries get `notReady` as their schemas. A sender and a receiver refuse a method with `notReady`. The sprint that makes the operation replaces it.
6. Export `limitFor(method: keyof typeof CATALOG): number` in milliseconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-1 LNK-4: the catalog has each row of the specification` | `src/shared/link/catalog.test.ts` | The test reads the tables of `docs/specs/interfaces/link-messages.md` and compares name, sender, seconds and repeat class of each row with `CATALOG`, in both directions. |
| `TRN-59: each message has the fields of table 3` | same | The four examples of table 3 parse and give the same JSON text again. A message without `id`, with `ok: 1` and with an unknown `t` gives `bad_message`. |
| `LNK-12: an unknown optional field has no effect` | same | Each complete schema accepts a value with the field `zz` and gives the same result as without it. |

**Acceptance**

```sh
bun test src/shared/link/catalog.test.ts
grep -c 'notReady' src/shared/link/catalog.ts
bun run check
```

Expected: `3 pass`, `0 fail`; a number above 40; exit code 0.

**Done when**
- [ ] No method name of the link is a free text in other files: they use `keyof typeof CATALOG`.

### M2-S5-T03 Answer requests and end them at their limit

- Size: medium
- Depends on: M2-S5-T02
- Implements: TRN-40, TRN-41, TRN-42, LNK-3, LNK-5, LNK-6, LNK-7, LNK-8
- Read: docs/specs/interfaces/link-messages.md section 4 "An answer that does not arrive"
- Files: create `src/shared/link/session.ts`; create `src/shared/link/session.test.ts`

**Goal.** One session object works at each end of the link: it numbers requests, checks answers and reports what is not known.

**Steps**
1. Export `class LinkSession` with the constructor `(deps: { side: "controller" | "supervisor"; send: (bytes: Uint8Array) => void; drop: (cause: string) => void; clock: Clock; handlers: Handlers; onEvent: (name, data) => void; onData: (frame: Frame) => void })`.
2. `request(method, params, limitMs?): Promise<Outcome<unknown, "refused" | "too_large">>`. The default limit is `limitFor(method)`. The value 0 means no limit. An answer with `ok: false` gives `failure("refused", e)`.
3. At the limit, give `unknown("timeout")`. `close()` gives `unknown("connection_lost")` to each open request (TRN-41). Request numbers count up from 1 for each session and are not used again.
4. An answer whose `r` does not match the `answer` schema gives `unknown("bad_answer")` (LNK-8). An answer for a number that is not open has no effect (LNK-7).
5. `receive(bytes)` uses `FrameReader`. Its failure calls `drop` and `close()`. Frames of kinds 1 to 5 go to `onData`.
6. For a request from the other end: an unknown method, a method of the wrong sender, `notReady`, a method without a handler, or parameters that do not match give an answer with `ok: false` and an error text, before a handler runs (LNK-6). `Handlers` maps a method to `(params) => Promise<Outcome<unknown>>`.
7. A handler with `failure` gives its message as the error text (TRN-42). A handler with `unknown` gives an error text that starts with `not known:`. A handler that throws gives an error text and does not end the session.
8. `notify(event, data)` sends an event. A received event goes to `onEvent` after its schema check. No answer goes back (LNK-5).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-40 TRN-41 TRN-42: a request ends in one of three ways` | `src/shared/link/session.test.ts` | Two sessions with a pipe between them: an answer, an error text, a time limit with the test clock, and a close from each end. |
| `LNK-3: an answer has the number and the data of its request` | same | Three requests, answered in the opposite sequence, get their own data. |
| `LNK-5: an event gets no answer` | same | The other end sends nothing after an event, also after a damaged event. |
| `LNK-6: an unknown method or a wrong parameter runs no handler` | same | `nothing`, `ping` from the wrong side, and `term.read` with a number as the terminal: an error, no handler call. The next `ping` gets `pong`. |
| `LNK-7: an answer of an old session has no effect` | same | Session 1 has the open request 5 and closes. Session 2 has the request 5. The late answer goes to session 1: the request of session 2 stays open. |
| `LNK-8: an answer without a mandatory field is not known` | same | `term.read` with `{}` as its answer gives `unknown` `bad_answer`, not an empty list. |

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

**Goal.** A small program speaks the link protocol and gives the answers that a test sets. It takes the place of `mindhead connect` and the supervisor.

**Steps**
1. In `test-supervisor.ts`, export `type SupervisorScript = { protocol: number; instance: string; supports: string[]; needs: string[]; answers: Record<string, ScriptedAnswer[]>; onStart?: ScriptedStep[] }`.
2. `ScriptedAnswer` is one of: `{ ok: unknown }`, `{ error: string }`, `{ silent: true }`, `{ raw: string }` (hexadecimal bytes), `{ afterMs: number; ok: unknown }`, `{ exit: number }`. The n-th request of a method gets the n-th answer. The last answer repeats.
3. `ScriptedStep` is `{ request: string; params: unknown }`, `{ event: string; data: unknown }`, `{ raw: string }` or `{ frame: { kind: number; channel: number; payload: string } }`. The steps run after the answer to `hello`.
4. Export `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` with protocol 1, a good `hello` answer, `ping` with `pong`, and a good `supervisor.report`.
5. Export `startTestSupervisor(script): Promise<{ argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }>`. `argv` starts `test-supervisor-main.ts` with `bun`. The program uses standard input and output for the link, and a Unix socket in a temporary directory for `received` and `send`.
6. Use `FrameReader` and `encodeFrame` of `src/shared/link/frames.ts`, but not `LinkSession`: the test supervisor must be able to send what a correct session refuses.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the test supervisor answers hello and ping` | `src/testing/test-supervisor.test.ts` | A `LinkSession` on the standard input and output of the process gets both answers. `received()` has the two requests. |
| `the test supervisor gives each kind of answer` | same | Each `ScriptedAnswer` in turn: success, error, no answer, damaged bytes, late answer and exit code. |
| `the test supervisor sends requests and events` | same | The steps of `onStart` arrive after the answer to `hello`. `send` works at a later time. |

**Acceptance**

```sh
bun test src/testing/test-supervisor.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The file names are exactly `src/testing/test-supervisor.ts` and `src/testing/test-supervisor-main.ts`: later sprints use the first one.
- [ ] No process stays after `stop()`.

**Out of scope.** A stand-in agent (`src/testing/test-agent.ts`, M2-S7).

### M2-S5-T05 Start the supervisor in the main container

- Size: medium
- Depends on: M2-S5-T04
- Implements: CMP-8, LNK-2
- Read: docs/specs/controller/components.md section 4 "Link and agent requests"; docs/specs/hosts/images.md section 4.1
- Files: create `src/supervisor/supervisor.ts`; create `src/supervisor/supervisor.test.ts`; change `src/supervisor/main.ts`; change `src/controller/containers/main-container.ts`; change the definition of the workspace image in `images/` with its list of build inputs; create `tests/e2e/supervisor.test.ts`

**Goal.** The real supervisor is process 2 of the main container, listens on its two sockets and answers `hello` and `ping`.

**Steps**
1. In `supervisor.ts`, export `startSupervisor(deps: { runDirectory: string; clock: Clock; ids: IdSource; kernelStatus: () => Promise<Outcome<KernelStatus>> }): Promise<Outcome<Supervisor>>`. Add the command `supervisor` with the run directory `/run/mindhead` to `main.ts`.
2. Make the directory with the mode `0700`. Remove an old socket file. Listen on `<run directory>/control.sock` for links and on `<run directory>/guest.sock` for the agent command (CMP-8), each with the mode `0600`. If one listener fails, exit with 1.
3. For each connection to `control.sock`, make a `LinkSession` with the side `supervisor`. Add handlers for `hello` and `ping`. The operations of the other catalog rows come in later cards and sprints.
4. The answer to `hello` has `protocol`, `instance` (32 random hexadecimal digits, new at each start), `supports`, `needs`, `kernel`, `limits`, `agent` with the state `unknown`, `terminals`, `engine`, `tests`, `repository` and `prompted`. A part that no code measures yet has the value `"not_known"`, never `false` or an empty list.
5. `guest.sock` accepts a connection and answers each line with one JSON line `{"ok":false,"e":"not available"}`. M5-S1 adds the agent requests.
6. Set `SUPERVISOR_COMMAND` in `main-container.ts` to `["tini", "--", "/opt/mindhead/bin/mindhead", "supervisor"]`. Put `dist/mindhead-container` at `/opt/mindhead/bin/mindhead` in the workspace image, as in the helper image.
7. An error in one connection closes only this connection. `SIGTERM` closes the sockets and ends the process with 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-2: the supervisor answers hello and ping` | `src/supervisor/supervisor.test.ts` | A `LinkSession` on `control.sock` gets both answers. Parts without a measurement are `not_known`. A second start has a different instance. |
| `CMP-8: the supervisor listens on the guest socket` | same | In a temporary run directory, `guest.sock` accepts a connection and has the mode `0600`. A damaged connection does not end the program. |
| `CMP-8: the sockets are in the main container` | `tests/e2e/supervisor.test.ts` | `/run/mindhead/guest.sock` is a socket that listens. The parent of the supervisor is `tini` with the process number 1. |
| `LNK-2: the workspace has no TCP port` | same | `/proc/net/tcp` and `/proc/net/tcp6` of the main container have no socket in the state `0A` (listen). |

**Acceptance**

```sh
bun test src/supervisor/supervisor.test.ts
bun test tests/e2e/supervisor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The stand-in command `sleep infinity` does not exist in the build tree.
- [ ] `bun test tests/e2e/isolation.test.ts` passes with the new command.

### M2-S5-T06 Connect standard input and output to the supervisor

- Size: medium
- Depends on: M2-S5-T05
- Implements: TRN-29
- Read: docs/specs/hosts/transport.md section 4 "The link"
- Files: create `src/supervisor/connect.ts`; create `src/supervisor/connect.test.ts`; change `src/supervisor/main.ts`; change `tests/e2e/supervisor.test.ts`

**Goal.** The command `mindhead connect` is a bridge between an `exec -i` and the supervisor.

**Steps**
1. Export `runConnect(deps: { socketPath: string; stdin: ReadableStream<Uint8Array>; stdout: WritableStream<Uint8Array>; stderr: (text: string) => void; clock: Clock }): Promise<number>`. Add the command `connect` to `main.ts` with `/run/mindhead/control.sock`.
2. `CONNECT_LIMIT_MS = 15_000 // TRN-29`. An absent socket or a refused connection: try again each 100 ms until the limit. The supervisor can still be in its start.
3. After the connection, the first byte from the supervisor must come before the limit. If not, write `mindhead: the supervisor does not answer` to standard error and return 1.
4. The program sends nothing by itself. It copies the bytes in both directions unchanged. At the end of one side, it closes the other side and returns 0. If the socket breaks, it returns 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-29: without a supervisor the command ends after 15 seconds` | `src/supervisor/connect.test.ts` | With the test clock: no socket, a socket that refuses, and a supervisor that accepts and is silent. At 14.9 seconds it runs. At 15 seconds the exit code is 1, with the error text. |
| `TRN-29: bytes go unchanged in both directions` | same | 1 MiB of random bytes in each direction through a real Unix socket. |
| `TRN-29: the command works in the main container` | `tests/e2e/supervisor.test.ts` | `podman exec -i <main> /opt/mindhead/bin/mindhead connect` with a `hello` frame on standard input gives a frame with the answer. In a container whose command is `sleep infinity`, it ends with 1 after 15 seconds. |

**Acceptance**

```sh
bun test src/supervisor/connect.test.ts
bun test tests/e2e/supervisor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Standard output has only bytes of the link.

**Common mistakes.** The end-to-end case without a supervisor waits 15 real seconds. Give this one test a limit of 40 seconds.

### M2-S5-T07 Open the link from the controller

- Size: medium
- Depends on: M2-S5-T06
- Implements: TRN-27, TRN-28, TRN-31, CMP-18, LNK-10
- Read: docs/specs/hosts/transport.md section 4 "The link" and "Start, check and repair of a link"
- Files: create `src/controller/transport/workspace-link.ts`; create `src/controller/transport/workspace-link.test.ts`; change `src/controller/containers/host-engine.ts`; change `src/testing/recording-engine.ts`; create `tests/e2e/link.test.ts`

**Goal.** The controller starts one `exec -i` process for a workspace, and the link is open after a good `hello`.

**Steps**
1. Add `openStream(args: string[]): Outcome<ByteProcess>` to `HostEngine`. `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(f): void; onEnd(f: (cause: string) => void): void; kill(): void }`. It has no time limit. It starts the engine program through the process function of M1-S1.
2. In `workspace-link.ts`, export `class WorkspaceLink` with `(deps: { open: () => Outcome<ByteProcess>; clock: Clock; onStatus: (s: LinkStatus) => void; onEvent; onData })`, `start()`, `close()`, and `request(method, params)`.
3. The real `open` is `engine.openStream(["exec", "-i", mainContainer, "/opt/mindhead/bin/mindhead", "connect"])`.
4. After the start, send `hello` as the first request through a `LinkSession` with the side `controller`. `HELLO_LIMIT_MS = 30_000 // TRN-31`. Without a good answer, call `kill()` and set the status to `down` with the cause.
5. `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }`. The state `open` comes only after the checked answer to `hello`.
6. `request` before the state `open` waits for `hello` and sends nothing (LNK-10). If the link goes down before that, it gives `unknown("connection_lost")` without a send.
7. The controller never listens for a link. Only `start()` starts a process.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-10: no request goes out before hello is complete` | `src/controller/transport/workspace-link.test.ts` | With the test supervisor (`startTestSupervisor` of `src/testing/test-supervisor.ts`) that is silent after `hello`: `request("ping")` waits, and `received()` has only `hello`. After the answer, `ping` arrives. |
| `TRN-31: no answer to hello ends the process after 30 seconds` | same | With the test clock: at 29.9 seconds the process runs, at 30 seconds it ended. The state is `down`. |
| `CMP-18: only the controller starts the link` | same | Without `start()`, there is no process. A process that ends by itself gives `down` with its cause. |
| `TRN-27 TRN-28 CMP-18: the link is an exec process without a port` | `tests/e2e/link.test.ts` | The process list of the host has `exec -i` with the name of the container. The lists of TCP listeners of the host and of the workspace are equal before and after `start()`. `hello` gives the instance. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The answer to `hello` goes through its schema before `onStatus`.

**Common mistakes.** The process list needs the full command: `ps -eo args`.

### M2-S5-T08 Agree on the protocol version

- Size: medium
- Depends on: M2-S5-T07
- Implements: TRN-30, TRN-64, TRN-65, LNK-38, LNK-39, LNK-40
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session"; docs/specs/hosts/transport.md section 4 "Start, check and repair of a link"
- Files: create `src/shared/link/protocol.ts`; create `src/shared/link/protocol.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`

**Goal.** The controller speaks its version and the version before, and refuses each other supervisor without a change in the workspace.

**Steps**
1. Export `type ProtocolRules = { version: number; methods: readonly string[]; encodeRequest: (method, params) => unknown; decodeAnswer: (method, value) => unknown }`.
2. Export `type ProtocolSupport = { newest: ProtocolRules; previous: ProtocolRules | undefined }` and `const PROTOCOL: ProtocolSupport` with the version 1 and no previous version. The first release has no release before it.
3. Export `selectProtocol(support: ProtocolSupport, supervisorVersion: unknown): Outcome<ProtocolRules, "unsupported_version">`. A value that is not a positive integer also gives the failure.
4. `hello` has the same form in all versions. The controller sends `protocols: number[]` with the versions that it speaks. After the answer, `WorkspaceLink` uses the selected rules for each message (TRN-64).
5. With an older version, `request` refuses a method that is not in `methods` with `failure("not_in_protocol", ...)` and sends nothing (LNK-40). `encodeRequest` leaves out the fields that the version does not have.
6. For `unsupported_version`, end the link process, set the state to `refused` with the message `The supervisor of this workspace is too old or too new. Start the workspace again.`, and do not try again. Send no other request and no engine command. `onStatus` gets the state `refused` one time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-30 LNK-39: supervisors of other versions are refused` | `src/controller/transport/workspace-link.test.ts` | A support object with the versions 3 and 2. The test supervisor gives 1 and 4: state `refused`, the process ended, no second try after 5 minutes of the test clock, and `received()` has only `hello`. |
| `TRN-64 LNK-38: the newest and the previous version work` | same | The versions 3 and 2: `ping` succeeds with each. |
| `LNK-40: only messages and fields of the older version go out` | same | The rules of version 2 lack one method and one field: the method is refused without a send, and the field is absent in `received()`. |
| `TRN-65: the refusal tells the person what to do` | `src/shared/link/protocol.test.ts` | The message contains `Start the workspace again`. `selectProtocol` with `"1"`, 0, 1.5 and `undefined` gives the failure. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts src/shared/link/protocol.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The version number 1 is in `protocol.ts` only.

**Common mistakes.** Add the four tests with the names above. Do not change `PROTOCOL` for a test: give the support object as a parameter of `WorkspaceLink`.

### M2-S5-T09 Use only functions that the other end has

- Size: medium
- Depends on: M2-S5-T08
- Implements: LNK-11, LNK-13, LNK-14, LNK-37
- Read: docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: create `src/shared/link/functions.ts`; create `src/shared/link/functions.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`; change `src/supervisor/supervisor.ts`

**Goal.** The two ends tell each other their functions, and no end guesses.

**Steps**
1. Export `const LINK_FUNCTIONS = ["tcp.confirm", "devices", "engine.details", "file.version"] as const`. A name is a function that a supervisor can lack. The later sprint that builds a function adds the name to the list `supports` of its end.
2. Export `type FunctionLists = { supports: string[]; needs: string[] }`. The request `hello` and its answer each contain one. An unknown name has no effect.
3. Export `functionFor(method: string, params: unknown): LinkFunction | undefined`: `devices.put` and `device.open` need `devices`; `fs.write` needs `file.version`.
4. In both ends, before a send: if `functionFor` gives a name that the other end does not support, return `failure("function_absent", <the name>)` and send nothing. Do not send a weaker form of the request (LNK-13).
5. If the supervisor needs a function that the controller does not support, `WorkspaceLink` goes to the state `refused` and names the function.
6. Export `engineWaitAnswer(supportsDetails: boolean, value: unknown): Outcome<{ ready: boolean; cause?: string }, "refused">`. Without `engine.details`, only `true` and `false` are correct: `false` gives `{ ready: false }`, each other value gives `unknown("bad_answer")` (LNK-14).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-37: hello has the lists of the two ends` | `src/controller/transport/workspace-link.test.ts` | The request in `received()` and the answer in the status have `supports` and `needs`. |
| `LNK-11 LNK-13: an absent function is refused and not replaced` | same | The test supervisor supports nothing: `devices.put` and `fs.write` give `function_absent`, and `received()` has only `hello`. |
| `LNK-37: the supervisor does not use an absent function of the controller` | `src/shared/link/functions.test.ts` | A real supervisor gets an empty list from the controller: `device.open` gives `function_absent` without a send. |
| `LNK-14: an answer without details is true or false` | same | `true`, `false`, an object and `null` with and without `engine.details`. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts src/shared/link/functions.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is no field in a later message that tells about a function.

### M2-S5-T10 Examine the link and open it again

- Size: medium
- Depends on: M2-S5-T09
- Implements: TRN-32, TRN-33, TRN-34, TRN-35, TRN-56, TRN-57
- Read: docs/specs/hosts/transport.md section 4 "Start, check and repair of a link"
- Files: change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-link.test.ts`; create `src/controller/transport/terminal-clients.ts`; create `src/controller/transport/terminal-clients.test.ts`; change `tests/e2e/link.test.ts`

**Goal.** A link that is dead or closed opens again with a growing pause, and a link that the controller closed stays closed.

**Steps**
1. Set `PING_INTERVAL_MS = 30_000 // TRN-32`, `PING_LIMIT_MS = 20_000 // TRN-33`, `FIRST_PAUSE_MS = 500` and `LAST_PAUSE_MS = 30_000 // TRN-35`.
2. In the state `open`, send `ping` each 30 seconds. An answer other than `pong`, an error and no answer in 20 seconds end the process with `kill()`.
3. After the end of a process, set the state `down` with the cause and start the next try after the pause: 0.5, 1, 2, 4, 8, 16, 30, 30 seconds. A successful `hello` sets the pause back to 500 ms (TRN-56).
4. `close()` ends the process, cancels the pause timer and sets the state `closed`. No try follows (TRN-34). A second `start()` after `close()` is permitted.
5. The states `refused` and `closed` have no timer. One `WorkspaceLink` never has two processes: a late end of an old process has no effect on the new one.
6. All open requests of the old session give `unknown`. Do not send them again on the new link.
7. In `terminal-clients.ts`, export `type TerminalClient = { onScreen(screen: string): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }` and `class TerminalClients` with `add(terminal: string, client: TerminalClient): () => void` (the result removes the client) and `linkClosed(): void`.
8. When `WorkspaceLink` goes to the state `closed`, also during a pause, call `linkClosed()`: each client gets `onLinkClosed` one time and is removed (TRN-57). The state `down` does not call it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-32 TRN-33: ping each 30 seconds, and the end 20 seconds after no answer` | `src/controller/transport/workspace-link.test.ts` | With the test clock and `received()`: `ping` at 30 and 60 seconds. Then silent: the process ends at 20 seconds after the last `ping`. |
| `TRN-34 TRN-35: the pauses double up to 30 seconds` | same | The test supervisor exits immediately, 8 times: 0.5, 1, 2, 4, 8, 16, 30 and 30 seconds. Then `close()`: no new process in 10 minutes. |
| `TRN-56: a good hello starts with 500 ms again` | same | After four failed tries, one good `hello` and an end: the next pause is 0.5 seconds. |
| `TRN-57: a closed link tells each terminal client` | `src/controller/transport/terminal-clients.test.ts` | Two clients. `close()` in the state `open`, and again during a pause: each client gets one message. A link that only broke gives none. |
| `TRN-34: the link comes back after its process ends` | `tests/e2e/link.test.ts` | Kill the `exec -i` process. The link is `open` again, with the same supervisor instance, and the main container has the same identifier. |

**Acceptance**

```sh
bun test src/controller/transport/workspace-link.test.ts src/controller/transport/terminal-clients.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] A request of the old link never goes to the new link by itself.

### M2-S5-T11 Accept requests from the supervisor

- Size: medium
- Depends on: M2-S5-T10
- Implements: CMP-19, TRN-36
- Read: docs/specs/hosts/transport.md section 4 "Requests, responses and events"
- Files: create `src/controller/transport/supervisor-requests.ts`; create `src/controller/transport/supervisor-requests.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/supervisor/supervisor.ts`

**Goal.** Requests go in both directions on one link, and the controller refuses each supervisor request that is not permitted.

**Steps**
1. Export `type SupervisorRequestHandler = (workspaceId: string, method: string, params: unknown) => Promise<Outcome<unknown>>`.
2. Export `supervisorHandlers(workspaceId, handle: SupervisorRequestHandler): Handlers`. It accepts only `device.open` and the methods of `CATALOG` that start with `agent.` and have the sender `supervisor`.
3. Each other method gets the error text `not permitted: <method>`. Remove control characters from the method name in the text. `handle` is not called.
4. `workspaceId` comes from the link of the controller, never from the parameters: a workspace cannot name a different one.
5. The first `handle` answers each permitted method with `failure("not_ready", "This operation is not available.")`. It is the stand-in until M5-S1 (`agent.*`) and M6-S2 (`device.open`).
6. Let `Supervisor` have `requestController(method, params): Promise<Outcome<unknown>>`, which uses the open link, and gives `unknown("connection_lost")` without a link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-19: each end answers a request of the other end` | `src/controller/transport/supervisor-requests.test.ts` | A real supervisor and a `WorkspaceLink` over a socket: `ping` from the controller and `agent.status` from the supervisor are open at the same time and get their own answers. |
| `TRN-36: other supervisor requests are refused` | same | `workspace.remove`, `ping`, `agent.` and `agent.nothing` from the test supervisor: an error, and `handle` was not called. |
| `TRN-36: a workspace cannot name a different workspace` | same | `agent.status` with `workspaceId` of a second workspace in its parameters: `handle` gets the identifier of the link. |

**Acceptance**

```sh
bun test src/controller/transport/supervisor-requests.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is a list of permitted methods and no list of refused ones.

### M2-S5-T12 Own the terminals in the supervisor

- Size: medium
- Depends on: M2-S5-T11
- Implements: CMP-5, CMP-6
- Read: docs/specs/controller/components.md section 4 "Components and data"; docs/specs/interfaces/link-messages.md section 4 "Terminals"
- Files: change `package.json` and `bun.lock` (by the install); create `src/supervisor/terminals.ts`; create `src/supervisor/terminals.test.ts`; change `src/supervisor/supervisor.ts`; change `src/controller/transport/terminal-clients.ts`; change `tests/e2e/link.test.ts`

**Goal.** A program runs in a terminal of the supervisor, and a client sees the present screen first and then the new output.

**Steps**
1. Add the packages with `bun add --exact @xterm/headless @xterm/addon-serialize`. In `terminals.ts`, export `class Terminals` with `open`, `attach`, `detach`, `resize`, `close`, `read`, `state` for the methods `term.*`.
2. `open({ terminal, argv, env, cols, rows, cwd })` starts the program with the `terminal` option of `Bun.spawn`. The process is a child of the supervisor. Its output goes to a headless terminal of the same size. An identifier in use gives a failure.
3. `attach({ terminal, channel })` returns the size and the screen from the serialize add-on, and then sends each new output as a frame of kind 1 on this channel. Take the screen and start the subscription in one step, so that no output is lost or double.
4. A frame of kind 2 on the channel is input. Ignore a channel without a subscription. The end of a link removes its subscriptions and keeps the terminals and processes.
5. `read` gives 60 lines by default and at most 2000 with a mark for a cut. `state` gives `running` or the exit code. Keep a terminal after the end of its program until `term.close`. `term.close` ends the process with `SIGHUP`, and with `SIGKILL` after 1.5 seconds.
6. In `terminal-clients.ts` of the controller, add `attach(link: WorkspaceLink, terminal: string, client: TerminalClient): Promise<Outcome<() => void>>` to `TerminalClients`. It selects a free channel from 1, sends `term.attach`, calls `onScreen` with the answer and `onOutput` for each frame of kind 1 on this channel. The function that it returns sends `term.detach`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-6: a client gets the screen before new output` | `src/supervisor/terminals.test.ts` | A program prints colored text and waits. `attach` gives a screen with the text without new output. A second client gets the same. Output during the attach occurs exactly one time. |
| `CMP-5: the terminal and its process belong to the supervisor` | same | The process is a child of the supervisor process. `resize` changes `stty size`. After the end of the program, `state` has its exit code. Closing a link does not end the process. |
| `CMP-5 CMP-6: a terminal works through the link` | `tests/e2e/link.test.ts` | Open `bash` in the main container, send `id`, and read `uid=59000(agent)`. The parent of `bash` is the supervisor. |

**Acceptance**

```sh
bun test src/supervisor/terminals.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The size of a terminal is an integer from 1 to 1000 in both directions; other values are refused.

**Out of scope.** Operation identifiers for a repeat of `term.open` (LNK-16, M2-S6). Attach again after a lost link (CMP-26, M2-S6).

### M2-S5-T13 Send and check the workspace status

- Size: medium
- Depends on: M2-S5-T12
- Implements: CMP-7, CMP-10
- Read: docs/specs/controller/components.md section 4 "Link and agent requests", last two paragraphs; docs/specs/interfaces/link-messages.md section 4 "Events with a revision"
- Files: create `src/supervisor/status.ts`; create `src/supervisor/status.test.ts`; create `src/controller/transport/workspace-status.ts`; create `src/controller/transport/workspace-status.test.ts`; change `src/supervisor/supervisor.ts`; change `tests/e2e/link.test.ts`

**Goal.** The controller knows the terminals and ports of a workspace, and uses no value that it did not check.

**Steps**
1. In `status.ts`, export `parseListeners(tcp: string, tcp6: string): number[]` for the text of `/proc/net/tcp` and `/proc/net/tcp6`: the ports of the sockets in the state `0A`, sorted, without duplicates.
2. The supervisor reads the ports each 2 seconds through the `Clock`. It sends the event `ports` with `{ instance, revision, added, removed }` and the event `terminals` with `{ instance, revision, changed, removed }` only after a change. One counter for the revision goes up by 1 for each event. A failed read of the ports sends nothing and changes nothing.
3. In `workspace-status.ts`, export `class WorkspaceStatus`. `baseline(hello)` replaces all data. `apply(event, data)` changes it.
4. Check each value (CMP-10): a port is an integer from 1 to 65535, port 0 is dropped; an agent state that is not in table 1 of Agent status becomes `unknown`; a terminal size is from 1 to 1000. Drop an entry that is not correct and keep the others.
5. Remove the control characters from each text except line feeds and tabs. Make the text an `OutsideText` with the source `agent` (`src/shared/outside-text.ts`).
6. Limit the lists to 256 terminals and 1024 ports. Above the limit, drop the rest and set `cut: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-7: only a change gives an event` | `src/supervisor/status.test.ts` | Two equal reads send nothing. A new port sends `added` with this port and the next revision. A failed read sends nothing. |
| `CMP-10: values that are not correct are dropped` | `src/controller/transport/workspace-status.test.ts` | A `hello` answer of the test supervisor with an unknown agent state, a message with U+0007 and U+001B, the ports 0, 70000 and 8080, and a terminal without an identifier: state `unknown`, no control character, only 8080, no such terminal. |
| `CMP-10: a list above its limit is cut and marked` | same | 2000 ports give 1024 and `cut: true`. |
| `CMP-7: a new listener and a new terminal reach the controller` | `tests/e2e/link.test.ts` | Start `python3 -m http.server 8123` in a terminal: the status has the terminal and the port 8123. End it: the port goes away. |

**Acceptance**

```sh
bun test src/supervisor/status.test.ts src/controller/transport/workspace-status.test.ts
bun test tests/e2e/link.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No code outside `workspace-status.ts` reads the raw data of an event.

**Out of scope.** The rules for a gap and a repeated revision (LNK-24, M2-S6). The agent state (M3-S4). Repository changes (M4-S7).

### M2-S5-T14 Give the kernel report through the link

- Size: medium
- Depends on: M2-S5-T13
- Implements: LNK-2, LNK-3
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence" and section 5 "Kernel checks"
- Files: change `src/supervisor/supervisor.ts`; change `src/supervisor/supervisor.test.ts`; change `src/controller/containers/kernel-report.ts`; change `src/controller/containers/kernel-report.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/isolation.test.ts`

**Goal.** The audit uses the report of the supervisor about itself, and the stand-in of M2-S2 goes away.

**Steps**
1. In `src/supervisor/supervisor.ts`, export `readOwnKernelStatus(): Promise<Outcome<KernelStatus>>`. It reads `/proc/self/status` at each call and uses `parseKernelStatus` of `src/shared/kernel-status.ts`. Keep no value between two calls.
2. Add the handler `supervisor.report` to the supervisor. A failed read gives an error answer, not zeros.
3. In `src/controller/containers/kernel-report.ts`, export `linkKernelReport(link: WorkspaceLink): KernelReportSource`. It calls `link.request("supervisor.report", {})`. A refused, unanswered or damaged answer is not `success`.
4. Delete `execKernelReport` and its tests that need it. Move their cases to `linkKernelReport` with the test supervisor.
5. `createWorkspaceObjects` stays the same. In `startTestWorkspace`, start the `WorkspaceLink` between the stages `create` and `audit`, and give `linkKernelReport(link)` to `createAudit`. The audit has its own limit of 10 seconds, also for the wait for `hello`.
6. Show the failure first: let the handler return a fixed good status. The end-to-end test that compares the report with the kernel must fail for the container without `--cap-drop`. Then read the file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-2: the report is the kernel status of the supervisor` | `src/supervisor/supervisor.test.ts` | The answer of `supervisor.report` equals `/proc/<pid of the supervisor>/status` for the four fields. A read that fails gives an error answer. |
| `LNK-3: the audit gets the data of the catalog or fails` | `src/controller/containers/kernel-report.test.ts` | The test supervisor answers with a good report, without one field, with an error, and not at all: only the first one is a `success`. |
| `LNK-2 LNK-3: a weaker supervisor process fails the audit` | `tests/e2e/isolation.test.ts` | Without `--cap-drop`, the supervisor reports a `CapBnd` that is not zero, and the audit names `kernel-capabilities`. A correct workspace starts. |

**Acceptance**

```sh
bun test src/supervisor/supervisor.test.ts src/controller/containers/kernel-report.test.ts
bun test tests/e2e/isolation.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `grep -rn execKernelReport src tests` prints nothing.
- [ ] The table of weaker containers in `tests/e2e/isolation.test.ts` still has its eight rows and passes.

**Out of scope.** A report that arrives before the request of its audit (LNK-43, M2-S6).

**Common mistakes.** If a unit test of M2-S2 for ISO-35 used `execKernelReport`, keep its name and its cases and change only the source.

### M2-S5-T15 Add the demonstration of the sprint

- Size: small
- Depends on: M2-S5-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s5.ts`

**Goal.** One script shows the supervisor, the link and a terminal.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME` and the local host. Remove all objects at the end, also after a failure.
2. Step 1: start a workspace in the mode `public` through `runStartup`. Print the protocol version, the instance and the function lists of `hello`.
3. Step 2: print the audit result with the kernel report of the supervisor.
4. Step 3: open a terminal through the link, send `id`, `touch /usr/x` and a request to `169.254.169.254`, and print the screen.
5. Step 4: kill the `exec -i` process. Print the states of the link up to `open`. Attach to the same terminal and print its screen again.
6. Step 5: connect a `WorkspaceLink` to a test supervisor with the protocol version 9. Print the state `refused` and the message for the person.
7. Print `STEP <n> OK: <text>` after each step and `M2-S5 DEMO PASSED` as the last line. Exit with 1 at the first step with a different result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s5.ts
bun run check
```

Expected: five lines `STEP <n> OK` and the last line `M2-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The terminal of step 4 has the output of step 3.
- [ ] No process `exec -i` stays after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CMP-7 | The events of the test runs. The agent state comes in M3-S4 and the repository changes come in M4-S7. | M4-S8 |
| CMP-9 | The agent command sends its requests through the guest socket. The command does not exist before that sprint. | M5-S1 |
| TRN-57 | The terminal in the window shows that the link closed. | M4-S5 |
| TRN-65 | The command line tells the person to start the workspace again. | M3-S2 |
| LNK-2 | The operations of the catalog rows that have `notReady`. The device methods are the last ones. | M6-S2 |
| LNK-3 | The data or the receipt of the catalog rows that have `notReady`. | M6-S2 |
| LNK-11 | The window tells that a function is not available. | M6-S2 |
| LNK-13 | The window refuses to save a file without the version check. | M4-S7 |
| LNK-14 | The answer of a real supervisor with a nested engine. | M2-S10 |
| LNK-39 | The window tells the person one time to start the workspace again. | M4-S4 |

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
