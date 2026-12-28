# M2-S6 Link reliability and forwards

Milestone: M2 workspace
Sprint: M2-S6
Depends on: M2-S5
Requirements: CMP 23-27; TRN 43-49; LNK 15-29, 32-36, 41-43
Specifications: docs/specs/controller/components.md, docs/specs/hosts/transport.md, docs/specs/interfaces/link-messages.md
Tasks: 24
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

- D1: A repeated request with the same operation identifier has no second effect (LNK-15 to LNK-22) (M2-S6-T04, M2-S6-T05, M2-S6-T05b, M2-S6-T06, M2-S6-T06b, M2-S6-T07, M2-S6-T07b)
- D2: State events have an instance and a revision, and the controller opens a new link after a missed event (LNK-23 to LNK-29; LNK-30 is carried) (M2-S6-T08, M2-S6-T08b, M2-S6-T09, M2-S6-T09b, M2-S6-T11, M2-S6-T12)
- D3: The limits of LNK-33 to LNK-35 and LNK-41 to LNK-43 hold. LNK-32 and LNK-36 are carried (M2-S6-T10, M2-S6-T12, M2-S6-T13, M2-S6-T13b)
- D4: One bad frame closes only its link (M2-S6-T14)
- D5: When the controller stops or a link closes, the terminals and their processes stay (CMP-23 to CMP-27) (M2-S6-T14)
- D6: A forwarded connection carries bytes in both directions with the close rules of TRN-43 to TRN-49 (M2-S6-T01, M2-S6-T01b, M2-S6-T01c, M2-S6-T02, M2-S6-T03, M2-S6-T03b)

## Tasks

### M2-S6-T01 Carry forwarded connections over the link

- Size: small
- Depends on: none
- Implements: none
- Secondary: TRN-44, TRN-45
- Read: docs/specs/hosts/transport.md section 4 "Frames" table 2 and "Forwarded connections"
- Files: create `src/shared/forward-channel.ts`; create `src/shared/forward-channel.test.ts`
- Gives:
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }`
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }`
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }`
- Uses:
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)

**Goal.** One class for the two ends of the link decides what each frame of a forwarded connection does, and how each direction ends.

**Steps**
1. In `forward-channel.ts`, export `ForwardSocket` and `ForwardChannel`. The file opens no socket: the caller connects the events of its socket to `fromSocket`, `socketEnded` and `socketBroke`.
2. `fromSocket(data)` sends frames of kind 3 with at most 32768 bytes each. `socketEnded()` sends kind 4 with an empty payload. `socketBroke()` sends kind 4 with the payload of one byte `01`.
3. Export `ForwardTable`, one for each link end. `reserve` gives `failure("in_use", "The channel is in use.")` for a channel that is reserved or open. `open` gives the channel object. A call of `open` without a reservation throws a `Bug`.
4. `receive(frame)` finds the channel: kind 3 calls `socket.write`; kind 4 with an empty payload calls `socket.end()` and keeps the other direction open; kind 4 with one byte calls `socket.reset()`. Ignore a frame whose channel is not open.
5. A channel is closed after the end of the two directions, or after a break at one end. Then `isClosed()` is `true`, the table frees the number, and no later call sends a frame for it.
6. `closeAll()` calls `socket.reset()` for each open channel, sends no frame, and frees all numbers. The owner of the link calls it when the link ends.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: the end of one direction keeps the other direction open` | `src/shared/forward-channel.test.ts` | After `receive` of kind 4 with an empty payload, the test socket has 1 call of `end` and 0 of `reset`, `isClosed()` is `false`, and `fromSocket` of 100000 bytes sends 4 frames of kind 3 with 100000 bytes in total. After `socketEnded()`, `isClosed()` is `true`. |
| `TRN-45: a break at one end resets the socket of the other end` | same | `socketBroke()` sends one frame of kind 4 with the payload `01`. `receive` of this frame in a second table calls `reset` 1 time and `end` 0 times. |
| `TRN-44: a channel is free after its two directions ended` | same | `reserve(1)` gives `failure` with `in_use` while channel 1 is open, and `success` after its two directions ended. |
| `TRN-45: the end of a link resets each socket` | same | Two channels are open. `closeAll()` calls `reset` 1 time for each socket and sends 0 frames. |

**Acceptance**

```sh
bun test src/shared/forward-channel.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ForwardTable` is the only place that decides about the end of a direction.
- [ ] The comparison of channel numbers uses no bit operation, so that 2147483648 does not become negative.

**Out of scope.** The sockets (M2-S6-T01b, M2-S6-T01c). The limit for waiting data (M2-S6-T03).

**Common mistakes.** Do not turn a broken connection into a normal end: a cut download then looks complete.

### M2-S6-T01b Connect a forwarded connection in the supervisor

- Size: small
- Depends on: M2-S6-T01
- Implements: none
- Secondary: TRN-44, TRN-45
- Read: docs/specs/interfaces/link-messages.md section 4 table "Ports and devices"
- Files: create `src/supervisor/forward.ts`; create `src/supervisor/forward.test.ts`; change `src/supervisor/supervisor.ts`; create `src/testing/link-pair.ts`
- Gives:
  - `tcpOpenHandler` in `src/supervisor/forward.ts`: `tcpOpenHandler(table: ForwardTable): (params: unknown) => Promise<Outcome<{ channel: number }, "bad_parameters" | "refused">>`
  - `LinkPair` in `src/testing/link-pair.ts`: `type LinkPair = { link: WorkspaceLink; supervisor: Supervisor; clock: TestClock; runDirectory: string; filter(change: (frame: Frame, to: "controller" | "supervisor") => Frame | undefined): void; breakLink(): void; stop(): Promise<void> }`
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>`
- Uses:
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T01)
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T01)
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `Supervisor` in `src/supervisor/supervisor.ts`: `type Supervisor = { instance: string; session(): LinkSession | undefined; stop(): Promise<void> }` (M2-S5-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)

**Goal.** The supervisor connects a channel to a server on its loopback address, and tests have a real supervisor and a real controller link in one process.

**Steps**
1. In `forward.ts`, export `tcpOpenHandler`. Check the parameters with a `zod` schema `{ channel, port }`: the channel is an integer from 1 to 2147483647, the port from 1 to 65535. Other values give `failure("bad_parameters", <message of the schema>)`. Then call `table.reserve(channel)`; its failure is the answer.
2. Connect to `127.0.0.1:<port>` with `node:net` and `allowHalfOpen: true`. Answer `success({ channel })` only after the event `connect`. An error before it releases the channel and gives `failure("refused", "No server answers on port <port>.")`.
3. Make a `ForwardSocket` of the socket: `reset()` calls `resetAndDestroy()`. Give the events `data`, `end` and `error` to `fromSocket`, `socketEnded` and `socketBroke` of the channel.
4. In `supervisor.ts`, make one `ForwardTable` for each connection of `control.sock`. Add `"tcp.open"` with `tcpOpenHandler(table)` to the handlers of its session, pass frames of the kinds 3, 4 and 5 to `table.receive`, and call `table.closeAll()` at the end of the connection.
5. In `link-pair.ts`, export `makeLinkPair`. It starts `startSupervisor` in a temporary directory with a `TestClock`, and a `WorkspaceLink` with the same clock whose `open` connects to `control.sock` of this directory as a `ByteProcess`. It resolves after the state `open`.
6. The pair writes the bytes in pieces of `cutAt` bytes (default 1000). `filter` sets a function that sees each frame and can change or drop it. `breakLink()` ends the present connection with a cause. `stop()` closes the link and the supervisor, and deletes the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: the supervisor keeps a direction open after an end` | `src/supervisor/forward.test.ts` | A test server on a free port reads to the end, then writes `done`. A handler call opens channel 1, `receive` gets kind 3 with `abc` and kind 4 with an empty payload. The recorded frames contain `done` and then kind 4 with an empty payload. |
| `TRN-45: a reset of the server becomes a broken connection` | same | The server writes 1000 bytes and calls `resetAndDestroy()`. The recorded frames have 1000 bytes of kind 3, and the last frame is kind 4 with the payload `01`. |
| `TRN-44: a port without a server is refused` | same | The handler gives `failure` with `refused` for a closed port, and `table.reserve` of the same channel then gives `success`. |

**Acceptance**

```sh
bun test src/supervisor/forward.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/supervisor/forward.ts` connects to no address other than `127.0.0.1`.
- [ ] `makeLinkPair` uses the real `startSupervisor` and the real `WorkspaceLink`, and no engine.

**Common mistakes.** A server can send data before the answer of `tcp.open` leaves the supervisor. The controller opens its channel before the request for this reason (M2-S6-T01c). Do not delay the data.

### M2-S6-T01c Open a forwarded connection from the controller

- Size: medium
- Depends on: M2-S6-T01, M2-S6-T01b
- Implements: TRN-43, TRN-44, TRN-45
- Read: docs/specs/interfaces/link-messages.md section 4 table "Ports and devices"
- Files: create `src/controller/transport/forward.ts`; create `src/controller/transport/forward.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/supervisor-requests.ts`
- Gives:
  - `WorkspaceLink.forwards` in `src/controller/transport/workspace-link.ts`: `readonly forwards: ForwardTable`
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>`
  - `DeviceOpener` in `src/controller/transport/forward.ts`: `type DeviceOpener = (port: number) => Promise<Outcome<ForwardSocket, "no_device">>`
  - `handleDeviceOpen` in `src/controller/transport/forward.ts`: `handleDeviceOpen(table: ForwardTable, opener: DeviceOpener, params: unknown): Promise<Outcome<{ channel: number }, "bad_parameters" | "in_use" | "no_device">>`
- Uses:
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T01)
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }` (M2-S6-T01)
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T01)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `supervisorHandlers` in `src/controller/transport/supervisor-requests.ts`: `supervisorHandlers(workspaceId: string, handle: SupervisorRequestHandler): LinkHandlers` (M2-S5-T11)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A program on the controller machine exchanges bytes with a server on the other end of the link, and the supervisor can open a reverse channel only in its own range.

**Steps**
1. In `workspace-link.ts`, give `WorkspaceLink` the field `forwards`: one `ForwardTable` whose `send` writes the encoded frame to the link process. Pass received frames of the kinds 3, 4 and 5 to `forwards.receive`. Call `forwards.closeAll()` at each end of the link process.
2. In `forward.ts`, export `openForward`. Take the next channel number, which starts at 1 for each `WorkspaceLink`. Call `reserve` and `open` of the table, then send `tcp.open` with `{ channel, port }`. The catalog gives its limit of 15 seconds.
3. A `success` gives the channel. A `failure` releases the channel and gives `failure("refused", <message of the answer>)`. An `unknown` calls `socketBroke()` of the channel, so that no half-open connection stays, and gives the same `unknown`.
4. Export `FIRST_SUPERVISOR_CHANNEL = 2147483648 // TRN-43` and `handleDeviceOpen`. Check `params` with a `zod` schema `{ channel, port }`. A channel below this value or above 4294967295 gives `failure("bad_parameters", "The channel is not permitted.")`. The opener does not run.
5. Then call `table.reserve(channel)`, and give its failure. Then call the opener. After its `success`, open the channel with the socket. After a `failure` or an `unknown`, release the channel and give this result.
6. In `supervisor-requests.ts`, the handler of `device.open` calls `handleDeviceOpen` with the table of the link. Until M6-S2 its opener gives `failure("no_device", "No device is shared on port <port>.")` for each port.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: the client gets the full answer after it ended its direction` | `src/controller/transport/forward.test.ts` | With `makeLinkPair({ cutAt: 7 })`, a server reads to the end of the client direction, then sends 100000 bytes. The client socket gets 100000 bytes and then 1 call of `end`. |
| `TRN-45: a reset at the server resets the socket of the client` | same | The server sends 1000 bytes and calls `resetAndDestroy()`. The client socket gets 1000 bytes, then 1 call of `reset` and 0 calls of `end`. |
| `TRN-44: a refused and an unanswered tcp.open are different` | same | A port without a listener gives `failure` with `refused`. A test supervisor with the answer `{ silent: true }` for `tcp.open` gives `unknown` with the cause `timeout` after `clock.advance(15000)`. |
| `TRN-43: a reverse channel below the range or in use is refused` | same | `device.open` with the channel 5 gets an error, and the opener ran 0 times. The first request with 2147483648 echoes `abc`, the second one gets the error text `The channel is in use.`, and the first echoes `def`. |
| `TRN-43: a reverse channel is free after its connection closed` | same | After the end of the two directions, a new request with 2147483648 gives `success`. |

**Acceptance**

```sh
bun test src/controller/transport/forward.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `openForward` opens its channel in the table before it sends the request.
- [ ] A `failure` and an `unknown` of the opener both free the channel.

**Out of scope.** The listener on the machine of the person (M6-S1). The devices (M6-S2).

### M2-S6-T02 Reach a server in a real workspace

- Size: small
- Depends on: M2-S6-T01c
- Implements: none
- Secondary: TRN-44
- Read: docs/build/conventions.md section 6.4
- Files: create `src/testing/linked-workspace.ts`; create `tests/e2e/forwards.test.ts`
- Gives:
  - `LinkedWorkspace` in `src/testing/linked-workspace.ts`: `type LinkedWorkspace = { workspaceId: string; main: string; engine: HostEngine; link: WorkspaceLink; exec(argv: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; cleanup(): Promise<void> }`
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>`
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; targets: AuditTarget[]; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }` (M2-S3-T10b)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>` (M2-S6-T01c)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T01)
  - `StartedWorkspace` in `src/testing/workspace-target.ts`: `type StartedWorkspace = { result: Outcome<true, string>; stages: string[]; audits: AuditResult[]; workspace: TestWorkspace; link: WorkspaceLink }` (M2-S5-T14)

**Goal.** The end-to-end tests of this sprint have a workspace with an open link, and a forwarded connection reaches a server in it.

**Steps**
1. In `linked-workspace.ts`, export `makeLinkedWorkspace`. It calls `startTestWorkspace(target)`, which gives a `StartedWorkspace`. If its `result` is not `success`, call `cleanup()` of its `workspace` and throw an error with the message. `link` comes from the `StartedWorkspace`. `engine` and `exec` come from its `workspace`; `workspaceId` is the `id` and `main` the `name` of it.
2. `cleanup()` calls `cleanup()` of the `TestWorkspace`, which closes the link first. The test calls it in `afterAll`, thus also after a failed test.
3. In `forwards.test.ts`, use `forEachTarget("forwards", ...)`. Start the server with `exec(["sh", "-c", "cd /workspace && python3 -m http.server 8000 >/dev/null 2>&1 &"])`.
4. For the client, use a `ForwardSocket` that keeps the received bytes. Call `openForward(link, 8000, socket)`, send `GET / HTTP/1.0` with two line ends, and wait for `end` of the socket. If the port refuses, open again each 200 ms for at most 20 seconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-44: a forwarded connection reaches a server in a workspace` | `tests/e2e/forwards.test.ts` | The first line of the answer contains `200 OK`, and the text contains `Directory listing for /`. `NetworkSettings.Ports` of the engine report has no entry with a host port. |
| `TRN-44: a port without a server is refused in a workspace` | same | `openForward(link, 8001, socket)` gives `failure` with the reason `refused`. |

**Acceptance**

```sh
bun test tests/e2e/forwards.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the test, `podman ps -a --filter label=mindhead.workspace=<workspaceId> -q` prints nothing.
- [ ] `linked-workspace.ts` contains no engine command of its own.

### M2-S6-T03 Limit the data that waits on a connection

- Size: medium
- Depends on: M2-S6-T01
- Implements: TRN-46, TRN-48
- Secondary: TRN-47
- Read: docs/specs/hosts/transport.md section 4 "Forwarded connections", last three paragraphs, and table 2 row 5
- Files: create `src/shared/forward-budget.ts`; create `src/shared/forward-budget.test.ts`; change `src/shared/forward-channel.ts`; change `src/shared/forward-channel.test.ts`
- Gives:
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); setConfirms(on: boolean): void; reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }`
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }`
  - `ForwardBudget` in `src/shared/forward-budget.ts`: `class ForwardBudget { open(channel: number): void; close(channel: number): void; queued(channel: number, bytes: number): void; mayTake(channel: number): number; sent(channel: number, bytes: number): void; confirmed(channel: number, bytes: number): boolean }`
- Uses:
  - `Frame` in `src/shared/link/frames.ts`: `type Frame = { kind: 0 | 1 | 2 | 3 | 4 | 5; channel: number; payload: Uint8Array }` (M2-S5-T01)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T01)
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T01)
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }` (M2-S6-T01)

**Goal.** A connection that nobody reads cannot fill the memory or delay the other data of the link.

**Steps**
1. In `forward-budget.ts`, define `TOTAL_SHARE_BYTES = 1048576 // TRN-46` and `MINIMUM_SHARE_BYTES = 32768 // TRN-46`, and the class `ForwardBudget` with `open(channel)`, `close(channel)`, `queued(channel, bytes)`, `mayTake(channel): number`, `sent(channel, bytes)` and `confirmed(channel, bytes): boolean`.
2. A connection is busy if it has unconfirmed or queued bytes. Its share is the larger of `MINIMUM_SHARE_BYTES` and `TOTAL_SHARE_BYTES` divided by the number of busy connections, rounded down. `mayTake` gives the share minus the unconfirmed bytes, and at least 0. `confirmed` gives `false` for more bytes than are unconfirmed.
3. `ForwardTable` has one `ForwardBudget`. `setConfirms(true)` turns the limits on. The default is `false`: then send the data without a share, send no frame of kind 5, and do not apply step 7 (TRN-49).
4. With the limits on, `fromSocket` sends only `mayTake(channel)` bytes and keeps the rest in the queue of the channel. Call `pause()` of the socket when the queue has more than 32768 bytes, and `resume()` when it is empty. A frame of kind 5 continues the queue.
5. Add the optional functions `waiting()` and `onDrain(run)` to `ForwardSocket`: the number of bytes that the socket did not write yet, and an event when this number becomes 0. A socket without them has written all its bytes. Thus the sockets of the earlier cards need no change.
6. After a write, send a frame of kind 5 with the number of bytes in 4 big-endian bytes when the socket wrote them: immediately if `write` gave `true`, else at the next `onDrain`, if the socket has it. A confirmation for which `confirmed` gives `false` breaks the connection.
7. Define `SOCKET_WAIT_LIMIT_BYTES = 4194304 // TRN-48`. If `waiting()` plus the new data is above it, call `reset()` of this socket, send kind 4 with the byte `01`, and close the channel.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-46: the unconfirmed data of 12 connections stays at 1 MiB or less` | `src/shared/forward-budget.test.ts` | 12 channels queue 10 MiB each. In each of 200 rounds, each channel sends `mayTake` bytes and confirms 8192 bytes. From the round in which all earlier bytes are confirmed, the total is at most 1048576. |
| `TRN-46: 40 busy connections can each use 32 KiB` | same | With 40 busy channels, `mayTake` of a new channel with queued data is 32768. |
| `TRN-47: a channel that nobody reads leaves the others free` | `src/shared/forward-channel.test.ts` | Channel 1 gets 50 MiB in pieces of 65536 and no confirmation. Its socket has 1 call of `pause`. `fromSocket` of 1024 bytes on channel 2 sends 1024 bytes immediately. |
| `TRN-48: more than 4 MiB for one socket break only its connection` | same | The socket of channel 1 gives `waiting()` = all bytes that it got. After 5 MiB in frames of 32768 bytes, it has 1 call of `reset`, and the last sent frame of channel 1 is kind 4 with `01`. Channel 2 still writes `abc` to its socket. |
| `TRN-46: a confirmation of too many bytes breaks the connection` | same | After 1000 sent bytes, a frame of kind 5 with 1001 calls `reset` 1 time. |

**Acceptance**

```sh
bun test src/shared/forward-budget.test.ts src/shared/forward-channel.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three limits are constants with their unit and requirement.
- [ ] A budget belongs to one `ForwardTable`. No global variable holds it.

**Out of scope.** The switch in the two programs (M2-S6-T03b).

**Common mistakes.** Do not confirm bytes when the frame arrives. Confirm them after the socket wrote them.

### M2-S6-T03b Use the confirmations in the two programs

- Size: medium
- Depends on: M2-S6-T01b, M2-S6-T01c, M2-S6-T02, M2-S6-T03
- Implements: TRN-47, TRN-49
- Secondary: TRN-48
- Read: docs/specs/hosts/transport.md section 4 "Forwarded connections", last paragraph
- Files: change `src/supervisor/supervisor.ts`; change `src/supervisor/forward.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/forward.test.ts`
- Gives: none
- Uses:
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); setConfirms(on: boolean): void; reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T03)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T03)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>` (M2-S6-T01c)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `CONTROLLER_FUNCTIONS` in `src/controller/transport/workspace-link.ts`: `const CONTROLLER_FUNCTIONS: FunctionLists` (M2-S5-T09b)
  - `SUPERVISOR_FUNCTIONS` in `src/supervisor/supervisor.ts`: `const SUPERVISOR_FUNCTIONS: { supports: readonly string[]; needs: readonly string[] }` (M2-S5-T09b)

**Goal.** The two ends confirm the bytes that they wrote, and a supervisor without this function can still forward a connection.

**Steps**
1. Add `"tcp.confirm"` to the list `supports` of `CONTROLLER_FUNCTIONS` in `workspace-link.ts` and of `SUPERVISOR_FUNCTIONS` in `supervisor.ts`. The two lists go out with `hello`.
2. After the exchange of `hello`, each end calls `setConfirms(true)` of its `ForwardTable` if the list `supports` of the other end contains `tcp.confirm`, and `setConfirms(false)` if not.
3. In `src/supervisor/forward.ts`, let the `ForwardSocket` give `waiting()` from `writableLength` of the socket and `onDrain` from its event `drain`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-47: a download that nobody reads does not stop a second connection` | `src/controller/transport/forward.test.ts` | With `makeLinkPair()`, the socket of the first client gives `false` for each write and never drains, during a transfer of 50 MiB. A request and an answer of 1024 bytes on a second connection arrive complete. |
| `TRN-48: the controller breaks a connection above 4 MiB` | same | A test supervisor sends frames of kind 3 with 5 MiB to a client socket that never drains. The socket gets 1 call of `reset`, and `received()` of a `ping` after it shows that the link is open. |
| `TRN-49: a supervisor without confirmations still forwards` | same | `makeLinkPair()` with a filter that removes `tcp.confirm` from `supports` in the answer of `hello`. An answer of 200 KiB arrives complete, and the filter saw 0 frames of kind 5 to the supervisor. |

**Acceptance**

```sh
bun test src/controller/transport/forward.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The limits of TRN-46 and TRN-48 have no effect when the other end does not confirm.
- [ ] `tests/e2e/forwards.test.ts` still passes on the test target.

### M2-S6-T04 Record each change with its operation identifier

- Size: medium
- Depends on: none
- Implements: LNK-16, LNK-19
- Read: docs/specs/interfaces/link-messages.md section 4 "The five repeat classes"
- Files: create `src/shared/link/change-answer.ts`; create `src/supervisor/operation-record.ts`; create `src/supervisor/operation-record.test.ts`; create `src/testing/fixtures/supervisor/operation-child.ts`
- Gives:
  - `ChangeAnswer` in `src/shared/link/change-answer.ts`: `type ChangeAnswer = { state: "done"; result: unknown } | { state: "not_known"; message: string }`
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>`
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }`
  - `Ended` in `src/supervisor/operation-record.ts`: `type Ended = { ok: true; result: unknown } | { ok: false; message: string }`
  - `Seen` in `src/supervisor/operation-record.ts`: `type Seen = { seen: "new" } | { seen: "ended"; ended: Ended } | { seen: "open" }`
  - `openOperationRecord` in `src/supervisor/operation-record.ts`: `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">`
- Uses:
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The supervisor writes the intention of each change to the disk before the change, and its result after it.

**Steps**
1. In `change-answer.ts`, export `ChangeAnswer` and its schema. This is the field `r` of the success response of each request of the class Change (addition to the specification: the form of "not known" in an answer).
2. In `operation-record.ts`, export `openOperationRecord`. Use `bun:sqlite` with `journal_mode=WAL` and `synchronous=FULL`, and one table with the columns `id` (primary key), `method`, `data_hash`, `ended` (JSON or null), `started_at` and `ended_at`. Make the file with the mode `0600` and its directory with `0700`.
3. `begin` gives `failure("bad_identifier", "The operation identifier is not correct.")` for an identifier that is not 32 hexadecimal digits. Else it writes a new row and gives `{ seen: "new" }`. For a known row, it gives `ended` with its value, or `open`.
4. The hash is SHA-256 of the method and the parameters as JSON with sorted names, without the field `op`. A known identifier with a different hash gives `failure("different_data", "The operation identifier has different data.")` (LNK-19).
5. `end` writes the value and the time in one transaction. A write that the disk refuses gives `failure("not_saved", <error text>)`, in `begin` and in `end`.
6. Define `OPERATION_KEEP_MS = 604800000` (7 days, addition to the specification). When the record opens, delete the rows that ended before this time. The first 12 digits of an identifier are its time in milliseconds: an identifier that is older gives `bad_identifier` with the message `The operation identifier is too old.`
7. `operation-child.ts` takes a path, an identifier and `begin` or `end` as arguments. It calls `begin`, with `end` also `end` with `{ ok: true, result: 7 }`, prints `ready` and waits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-16: the intention is on the disk before the change` | `src/supervisor/operation-record.test.ts` | The child with `begin` prints `ready` and gets `SIGKILL`. A new record at this path gives `{ seen: "open" }` for the same data. |
| `LNK-16: the result is on the disk after the change` | same | The child with `end` prints `ready` and gets `SIGKILL`. `begin` with the same data gives `{ seen: "ended", ended: { ok: true, result: 7 } }`. |
| `LNK-19: an identifier with different data is refused` | same | `begin` with the same identifier gives `different_data` for a different path and for a different method. `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }` give no failure. |
| `LNK-16: a disk that refuses the write is a failure` | same | With a database file that has the mode `0400`, `begin` gives `failure` with `not_saved`. |
| `LNK-19: an identifier of an earlier week is refused` | same | An identifier of `newOperationId` with a clock 8 days earlier gives `bad_identifier`. |

**Acceptance**

```sh
bun test src/supervisor/operation-record.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ChangeAnswer` is the only form for "not known" in an answer. An error response always means that the change did not occur.
- [ ] The file contains the hash of the parameters, and no parameter in plain text.

**Out of scope.** The use of the record by the methods (M2-S6-T05).

### M2-S6-T05 Answer a repeated change without a second effect

- Size: medium
- Depends on: M2-S6-T04
- Implements: LNK-15, LNK-17, LNK-18
- Read: docs/specs/interfaces/link-messages.md section 4 "An answer that does not arrive" and "The five repeat classes"
- Files: create `src/supervisor/run-recorded-change.ts`; create `src/supervisor/run-recorded-change.test.ts`; change `src/controller/transport/workspace-link.ts`; create `src/controller/transport/link-requests.test.ts`
- Gives:
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>`
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>`
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>`
- Uses:
  - `ChangeAnswer` in `src/shared/link/change-answer.ts`: `type ChangeAnswer = { state: "done"; result: unknown } | { state: "not_known"; message: string }` (M2-S6-T04)
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>` (M2-S6-T04)
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }` (M2-S6-T04)
  - `Ended` in `src/supervisor/operation-record.ts`: `type Ended = { ok: true; result: unknown } | { ok: false; message: string }` (M2-S6-T04)
  - `openOperationRecord` in `src/supervisor/operation-record.ts`: `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">` (M2-S6-T04)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One function runs each change of the supervisor at most one time, and the controller has one function for a change and one for a read.

**Steps**
1. In `run-recorded-change.ts`, export `runRecordedChange`. Call `record.begin` first. Its `failure` is the result. For `seen: "new"`, call `act`, then `record.end`.
2. A `success` of `act` is recorded and gives `{ state: "done", result }`. A `failure` is recorded as `{ ok: false, message }` and gives this failure. An `unknown` is not recorded and gives `{ state: "not_known", message }`. If `record.end` fails, give `not_known` also.
3. For `seen: "ended"`, give the recorded value and call neither function. If the same operation still runs in this process, wait for its result and give it.
4. For `seen: "open"`, call `examine`. A found effect is recorded and given as `done`. `found: false`, `failure` and `unknown` all give `not_known` with the message `It is not known if the change occurred.` and do not call `act` (LNK-18).
5. In `workspace-link.ts`, export `requestChange`. It sends the method with the field `op` added to `params`. `done` gives `success(result)`; an error response gives `failure("refused", <error text>)`; `not_known` gives `unknown("no_answer", <message>)`; an unanswered request gives its `unknown`; an answer that `changeAnswerSchema` refuses gives `unknown("bad_answer", ...)`.
6. Export `requestRead`. Each try is one `link.request`, thus a new request with a new number. Only an `unknown` leads to the next try. After the last try, give its `unknown`. A method whose entry in `LINK_CATALOG` does not have `repeat: "read"` throws a `Bug`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-17: a repeat gives the recorded result` | `src/supervisor/run-recorded-change.test.ts` | Two calls with the same `op` give the same `{ state: "done", result: 1 }`, and `act` ran 1 time. The same for an `act` that gives `failure`: two equal failures and 1 run. |
| `LNK-17: two calls at the same time run the change one time` | same | The second call starts before `act` of the first ends. `act` ran 1 time, and the two results are equal. |
| `LNK-17: an open operation with a found effect is done` | same | The record has an open row. `examine` gives `found("t1")`. The result is `{ state: "done", result: "t1" }`, and `act` ran 0 times. |
| `LNK-18: an open operation without evidence does nothing` | same | `examine` gives `ABSENT`, `failure` and `unknown`, one at a time. Each result has `state: "not_known"`, and `act` ran 0 times. |
| `LNK-17: the controller maps the answers of a change` | `src/controller/transport/link-requests.test.ts` | A test supervisor answers `term.close` with `done`, an error, `not_known` and `{ ok: 5 }`. `requestChange` gives `success`, `failure` with `refused`, `unknown` with `no_answer` and `unknown` with `bad_answer`. |
| `LNK-15: each try of a read has a new request number` | same | The answers of `term.read` are `{ silent: true }` and then a text. `requestRead` with 2 tries gives this text after `clock.advance(60000)`. `received()` has two `term.read` with different `id`. |
| `LNK-15: an error response to a read is not sent again` | same | The answer is an error. `requestRead` with 3 tries gives `failure`, and `received()` has one `term.read`. |

**Acceptance**

```sh
bun test src/supervisor/run-recorded-change.test.ts src/controller/transport/link-requests.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `runRecordedChange` calls `act` only after `seen: "new"`.
- [ ] `requestChange` never sends a request a second time by itself.

**Out of scope.** The methods `term.open` and `term.close` (M2-S6-T05b). The change methods of later sprints use `runRecordedChange` when they come.

**Common mistakes.** "No effect found" after an interruption is not a proof that nothing occurred. Do not start the change then.

### M2-S6-T05b Open and close a terminal one time

- Size: medium
- Depends on: M2-S6-T01b, M2-S6-T05
- Implements: none
- Secondary: LNK-17, LNK-18
- Read: docs/specs/interfaces/link-messages.md section 4 table "Terminals"
- Files: change `src/shared/link/catalog.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/main.ts`; create `src/supervisor/terminal-changes.test.ts`; change `src/testing/link-pair.ts`; change `tests/e2e/link.test.ts`
- Gives:
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry>; functions?: { supports: readonly string[]; needs: readonly string[] }; recordPath?: string }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>` (M2-S6-T04)
  - `openOperationRecord` in `src/supervisor/operation-record.ts`: `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">` (M2-S6-T04)
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry>; functions?: { supports: readonly string[]; needs: readonly string[] } }` (M2-S5-T09b)

**Goal.** A lost answer to `term.open` or `term.close` can be followed by the same request, and only one program starts or ends.

**Steps**
1. In `catalog.ts`, add the field `op` (32 hexadecimal digits) to the parameters of `term.open` and `term.close`. The answer of the two is `changeAnswerSchema`.
2. In `supervisor.ts`, add the optional `recordPath` to `SupervisorDeps`, and let `startSupervisor` open the record with `openOperationRecord`. The default is `operations.db` in `runDirectory`. `main.ts` gives "/home/agent/.mindhead/operations.db". A record that is not readable ends the start with the `failure` `not_readable`. `makeLinkPair` gives a path in its temporary directory.
3. In `terminals.ts`, keep the operation identifier of the `term.open` with each terminal, and the exit of each terminal that ended.
4. Let the handlers of `term.open` and `term.close` go through `runRecordedChange`. `examine` of `term.open` finds the terminal with this operation identifier. `examine` of `term.close` gives `found` only if the terminal has a recorded exit.
5. In `link.test.ts`, send `term.open` and `term.close` with `requestChange` and an identifier of `newOperationId`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-17: a repeat of term.open after a lost answer starts one program` | `src/supervisor/terminal-changes.test.ts` | The filter of the pair drops the first answer to `term.open`, then `breakLink()`. After the new link, the same request gives `success`. The file to which the program appends has 1 line, and one terminal is in the list. |
| `LNK-17: a repeat of term.close gives the recorded result` | same | Two equal requests give the same exit code, and the process got 1 signal `SIGHUP`, which its trap wrote to a file. |
| `LNK-18: a repeat without evidence starts nothing` | same | The test writes an open `term.open` with `openOperationRecord` at `recordPath` before the start. `requestChange` with this identifier gives `unknown`, and the terminal list is empty. |

**Acceptance**

```sh
bun test src/supervisor/terminal-changes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `term.open` and `term.close` have no way to a process outside `runRecordedChange`.
- [ ] `tests/e2e/link.test.ts` still passes on the test target.

### M2-S6-T06 Guard reads and session requests

- Size: medium
- Depends on: M2-S6-T01c, M2-S6-T03, M2-S6-T05b
- Implements: LNK-20
- Read: docs/specs/interfaces/link-messages.md section 4 table 1 and table "Terminals"
- Files: change `src/shared/link/schemas.ts`; create `src/supervisor/session-guard.ts`; create `src/supervisor/session-guard.test.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `SessionGuard` in `src/supervisor/session-guard.ts`: `class SessionGuard { attach(terminal: string, generation: number, channel: number): Outcome<true, SessionRefusal>; detach(terminal: string, generation: number): Outcome<true, SessionRefusal>; check(terminal: string, generation: number): Outcome<true, SessionRefusal> }`
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; generation: number; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }`
- Uses:
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); setConfirms(on: boolean): void; reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T03)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `TerminalDetails` in `src/shared/link/schemas.ts`: `type TerminalDetails = { terminal: string; cols: number; rows: number; state: "running" | "ended"; exitCode: number | null }` (M2-S5-T02b)

**Goal.** A request for an earlier terminal with the same name has no effect on the present one.

**Steps**
1. Give each terminal a generation in `terminals.ts`: a whole number that starts at 1 for each terminal identifier and increases by 1 for each new terminal with this identifier (addition to the specification: the name of the field).
2. In `schemas.ts`, add `generation` to `TerminalDetails`: thus it is in the result of `term.open`, in the answer of `hello` and in the event `terminals`. Add it also as a mandatory parameter to `term.attach`, `term.detach` and `term.resize`.
3. In `session-guard.ts`, export `SessionGuard`, one for each link, with `type SessionRefusal = "old_generation" | "already_attached" | "absent"`. Its constructor takes a function that gives the present generation of a terminal as `Found<number>`.
4. `attach` of a terminal that this link has attached gives `already_attached`. `detach` removes the entry. A generation that is not the present one gives `old_generation`, and a terminal that is not in the list gives `absent`.
5. Let `term.attach`, `term.detach` and `term.resize` call the guard before their work. A failure becomes an error response with the text `<reason>: <terminal>`, and nothing changes. The end of a link removes its guard.
6. A `tcp.open` has its channel as its generation: the answer for a channel in use comes from `reserve` of `ForwardTable`. Add only the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-20: a second identical attach is refused` | `src/supervisor/session-guard.test.ts` | Two equal `term.attach` requests over `makeLinkPair()` give one `success` and one error `already_attached: shell-1`. The filter sees the output `abc` one time. |
| `LNK-20: a request for an old generation is refused` | same | `shell-1` ends, `term.close` removes it, and a new `shell-1` opens. `term.resize` and `term.detach` with the generation 1 get the error `old_generation: shell-1`, and `stty size` of the new terminal gives the size of its `term.open`. |
| `LNK-20: a second tcp.open for a channel in use is refused` | same | The second request with the channel 9 gets the error `The channel is in use.`, and the first connection still echoes `abc`. |

**Acceptance**

```sh
bun test src/supervisor/session-guard.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No session method of the supervisor runs without a generation or a channel in its parameters.
- [ ] A refused request changes no subscription and no size.

**Out of scope.** The controller side (M2-S6-T06b).

### M2-S6-T06b Send the generation from the controller

- Size: small
- Depends on: M2-S6-T06
- Implements: none
- Secondary: LNK-20
- Read: nothing more
- Files: change `src/controller/transport/terminal-clients.ts`; change `src/controller/transport/terminal-clients.test.ts`; change `tests/e2e/link.test.ts`; change `scripts/dev/demo-m2-s5.ts`
- Gives:
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }`
- Uses:
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: string, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }` (M2-S5-T12b)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }` (M2-S5-T10b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `TerminalConnection` in `src/controller/transport/terminal-clients.ts`: `type TerminalConnection = { input(bytes: Uint8Array): void; detach(): Promise<void> }` (M2-S5-T12b)

**Goal.** Each session request of the controller names the terminal that the client saw.

**Steps**
1. In `terminal-clients.ts`, change the second parameter of `attach` to `{ id, generation }`. Send `generation` with `term.attach`, and with the `term.detach` of `detach()` of the `TerminalConnection`.
2. A `term.attach` with an error response gives `failure("refused", <error text>)`, and `onScreen` is not called. An unanswered one gives its `unknown`.
3. In `link.test.ts` and `demo-m2-s5.ts`, take the generation from the answer of `term.open` and give it to `attach`. In `demo-m2-s5.ts`, send `term.open` with `requestChange` and an identifier of `newOperationId`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-20: a client of an old terminal gets no screen of the new one` | `src/controller/transport/terminal-clients.test.ts` | Over `makeLinkPair()`, `shell-1` closes and opens again. `attach` with the generation 1 gives `failure` with a message that contains `old_generation`, and `onScreen` was called 0 times. With the generation 2, it was called 1 time. |
| `LNK-20: a client that goes away detaches its own terminal` | same | `detach()` of the connection that `attach` gave sends `term.detach` with the generation of `attach`. The filter of the pair sees the two equal values. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No call of `term.attach` or `term.detach` in `src/controller/` lacks `generation`.
- [ ] `tests/e2e/link.test.ts` still passes on the test target.

### M2-S6-T07 Type terminal input one time

- Size: medium
- Depends on: M2-S6-T06
- Implements: LNK-22
- Read: docs/specs/interfaces/link-messages.md section 4 table "Delivery"
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/terminal-input.ts`; create `src/supervisor/terminal-input.test.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `InputResult` in `src/shared/link/catalog.ts`: `type InputResult = { written: "all" | "part" | "none"; submitted: boolean }`
  - `InputTarget` in `src/supervisor/terminal-input.ts`: `interface InputTarget { write(data: string): Outcome<true, "closed">; isRunning(): boolean }`
  - `typeInput` in `src/supervisor/terminal-input.ts`: `typeInput(terminal: InputTarget, text: string, submit: boolean): Promise<InputResult>`
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `SessionGuard` in `src/supervisor/session-guard.ts`: `class SessionGuard { attach(terminal: string, generation: number, channel: number): Outcome<true, SessionRefusal>; detach(terminal: string, generation: number): Outcome<true, SessionRefusal>; check(terminal: string, generation: number): Outcome<true, SessionRefusal> }` (M2-S6-T06)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `notReady` in `src/shared/link/catalog.ts`: `const notReady: z.ZodType` (M2-S5-T02)

**Goal.** The supervisor tells how much of an input went into a terminal.

**Steps**
1. In `catalog.ts`, replace `notReady` of `term.type`: the parameters are `{ terminal, generation, text, submit }` with a text of at most 1048576 bytes (addition to the specification: the limit), and the answer is `InputResult`.
2. In `terminal-input.ts`, export `InputTarget` and `typeInput`. Write the text first. If the terminal does not run, or if it refuses the text, give `{ written: "none", submitted: false }`.
3. With `submit`, write `\r` as a second write. If the terminal refuses it, give `{ written: "part", submitted: false }`. Else give `{ written: "all", submitted: true }`. Without `submit`, give `{ written: "all", submitted: false }`.
4. In `terminals.ts`, add `input(id: string): Found<InputTarget>` for a terminal of the list.
5. In `supervisor.ts`, add the handler `term.type`. It calls `check` of the `SessionGuard` before the first write. A failure becomes the error response `<reason>: <terminal>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-22: the answer tells all, a part and none` | `src/supervisor/terminal-input.test.ts` | An `InputTarget` that accepts each write gives `{ written: "all", submitted: true }`. One that gives `closed` from the second write on gives `{ written: "part", submitted: false }`. One that gives `closed` always gives `{ written: "none", submitted: false }`. |
| `LNK-22: a terminal that ended gets no write` | same | With `isRunning()` = `false`, the result is `none`, and `write` was called 0 times. |
| `LNK-22: term.type writes into a real terminal` | same | Over `makeLinkPair()`, a terminal runs `cat > out.txt`. `term.type` with `hello` and `submit: true` gives `all`, and the file has `hello` and a line end. With an old generation, the answer is an error, and the file does not change. |

**Acceptance**

```sh
bun test src/supervisor/terminal-input.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `typeInput` makes at most two writes for each call.

**Out of scope.** The controller side (M2-S6-T07b). The delivery with an identifier (M3-S5).

### M2-S6-T07b Never send terminal input again

- Size: small
- Depends on: M2-S6-T07
- Implements: LNK-21
- Secondary: LNK-22
- Read: nothing more
- Files: create `src/controller/transport/terminal-input.ts`; create `src/controller/transport/terminal-input.test.ts`
- Gives:
  - `typeIntoTerminal` in `src/controller/transport/terminal-input.ts`: `typeIntoTerminal(link: WorkspaceLink, input: { terminal: string; generation: number; text: string; submit: boolean }): Promise<Outcome<InputResult, "refused">>`
- Uses:
  - `InputResult` in `src/shared/link/catalog.ts`: `type InputResult = { written: "all" | "part" | "none"; submitted: boolean }` (M2-S6-T07)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller sends an input exactly one time, and tells the caller when nobody can know if it arrived.

**Steps**
1. In `terminal-input.ts`, export `typeIntoTerminal`. It calls `link.request("term.type", input)` exactly one time. It does not use the functions for reads and changes of `workspace-link.ts`.
2. A `success` gives the `InputResult`. An error response gives `failure("refused", <error text>)`.
3. Each `unknown`, also `bad_answer` for an answer without `written`, gives `unknown` with the same cause and the message `It is not known if the terminal got the input. Look at the terminal.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-21: input without an answer is not sent again` | `src/controller/transport/terminal-input.test.ts` | The test supervisor answers `term.type` with `{ silent: true }`. After `clock.advance(60000)` and a new link, `received()` has one `term.type`, and the result is `unknown` with the message of step 3. |
| `LNK-22: an answer without its field is not known` | same | The answer is `{ ok: { submitted: true } }`. The result is `unknown` with the cause `bad_answer`. |
| `LNK-21: an error response is a refusal` | same | The answer is `{ error: "absent: shell-1" }`. The result is `failure` with `refused` and the message `absent: shell-1`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-input.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `terminal-input.ts` has one call of `link.request` and no loop.

### M2-S6-T08 Send state events with a revision

- Size: medium
- Depends on: M2-S6-T05b
- Implements: LNK-23
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision" and "The start of a session"
- Files: create `src/shared/link/state-event.ts`; create `src/supervisor/state-events.ts`; create `src/supervisor/state-events.test.ts`; change `src/supervisor/status.ts`; change `src/supervisor/status.test.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/main.ts`
- Gives:
  - `StateChanges` in `src/shared/link/state-event.ts`: `type StateChanges = { set: Record<string, unknown>; removed: string[] }`
  - `StateEventData` in `src/shared/link/state-event.ts`: `type StateEventData = { instance: string; revision: number; changes: StateChanges }`
  - `stateEventSchema` in `src/shared/link/state-event.ts`: `const stateEventSchema: z.ZodType<StateEventData>`
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }`
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void; onStart?(events: StateEvents): void }`
  - `SupervisorStatus` in `src/supervisor/status.ts`: `class SupervisorStatus implements SupervisorPart { constructor(deps: { clock: Clock; terminals(): TerminalDetails[]; readPorts(): Promise<Outcome<number[], string>> }); terminalsChanged(): void; start(): void; stop(): void }`
- Uses:
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `parseListeners` in `src/supervisor/status.ts`: `parseListeners(tcp: string, tcp6: string): Outcome<number[], "bad_table">` (M2-S5-T13)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SupervisorStatus` in `src/supervisor/status.ts`: `class SupervisorStatus implements SupervisorPart { constructor(deps: { clock: Clock; terminals(): TerminalDetails[]; readPorts(): Promise<Outcome<number[], string>>; notify(event: string, data: StateEvent): void; instance(): string }); terminalsChanged(): void; start(): void; stop(): void }` (M2-S5-T13)
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void }` (M2-S5-T05)

**Goal.** The supervisor sends only what changed, and each event has a number that the controller can check.

**Steps**
1. In `state-event.ts`, export the three names. `StateEventData` has the fields that the catalog checks for each event of the class State since M2-S5-T02b. `stateEventSchema` accepts a revision from 1; the reader of M2-S6-T08b uses it.
2. In `state-events.ts`, export `StateEvents`. One counter for all events starts at 0 and increases by 1 for each event that it sends.
3. `publish` compares `values` with the values that it published last for this name. It sends only the different items in `set` and the names of absent items in `removed`. Without a difference, it sends nothing and uses no revision.
4. `announce` always sends one event with `{ set: fields, removed: [] }`. It is for an event that has no lasting value, for example `terminal.lagged`.
5. In `supervisor.ts`, make one `StateEvents` and give it to each `SupervisorPart` with the new optional `onStart`, before the socket listens. In `status.ts`, `SupervisorStatus` publishes with it: remove its counter, `notify` and `instance`, also in `main.ts`. `ports` has the port number as the item name and `true` as its value. `terminals` has the terminal identifier and its details.
6. Send each event to all open links. The answer of `hello` has the present `revision` and the full status. Read the two in one step without an `await` between them, so that no event is lost or double.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-23: an event contains only the change` | `src/supervisor/state-events.test.ts` | `publish("ports", ...)` with ten ports, then with eleven. The second event has `set` with only the new port, an empty `removed`, the instance and the revision 2. |
| `LNK-23: no change sends no event` | same | A second `publish` with equal values sends 0 events, and `revision()` stays 1. Without port 80, `removed` is `["80"]`. |
| `LNK-23: all events share one counter` | same | `publish("ports", ...)`, `publish("terminals", ...)` and `announce("terminal.lagged", { terminal: "t" })` have the revisions 1, 2 and 3. |
| `LNK-23: hello gives the revision of its status` | same | Over `makeLinkPair()`, a terminal opens. After `breakLink()`, the new answer of `hello` has the terminal and a `revision` equal to that of the last event that the filter saw. |

**Acceptance**

```sh
bun test src/supervisor/state-events.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor has one revision counter, not one for each event name.
- [ ] `src/supervisor/` sends no event of the class State without `StateEvents`.

### M2-S6-T08b Find each missed event

- Size: medium
- Depends on: M2-S6-T01c, M2-S6-T08
- Implements: LNK-24
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision"
- Files: create `src/controller/transport/state-events.ts`; create `src/controller/transport/state-events.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/workspace-status.ts`; change `src/controller/transport/workspace-status.test.ts`
- Gives:
  - `StateEventReader` in `src/controller/transport/state-events.ts`: `class StateEventReader { baseline(instance: string, revision: number): void; read(data: StateEventData): "apply" | "ignore" | "gap" }`
  - `WorkspaceLink.onStateEvent` in `src/controller/transport/workspace-link.ts`: `onStateEvent(listener: (name: string, changes: StateChanges) => void): () => void`
  - `WorkspaceLink.onStatusChange` in `src/controller/transport/workspace-link.ts`: `onStatusChange(listener: (status: LinkStatus) => void): () => void`
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]> }`
- Uses:
  - `StateEventData` in `src/shared/link/state-event.ts`: `type StateEventData = { instance: string; revision: number; changes: StateChanges }` (M2-S6-T08)
  - `StateChanges` in `src/shared/link/state-event.ts`: `type StateChanges = { set: Record<string, unknown>; removed: string[] }` (M2-S6-T08)
  - `stateEventSchema` in `src/shared/link/state-event.ts`: `const stateEventSchema: z.ZodType<StateEventData>` (M2-S6-T08)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }` (M2-S5-T07)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, data: unknown): void; view(): LinkStatusView | undefined }` (M2-S5-T13b)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** The controller uses each state event one time, and gets the full status again after a gap.

**Steps**
1. In `state-events.ts`, export `StateEventReader`. The next revision of the present instance gives `apply` and becomes the present one. An equal or lower revision and a different instance give `ignore`. A higher one gives `gap`.
2. In `workspace-link.ts`, call `baseline` with `instance` and `revision` of each good answer to `hello`. For each event of the class State, call `read` before each effect.
3. For `gap`, and for data that `stateEventSchema` refuses, end the link process with the cause `missed_event`. The usual pause of `WorkspaceLink` applies, and the next `hello` gives the full status. Do not treat bad data as an empty change.
4. Add `onStateEvent` and `onStatusChange` to `WorkspaceLink`. Each registers a listener and gives a function that removes it. `onStateEvent` calls its listeners only after `apply`. `onStatusChange` calls them for each new `LinkStatus`, after the callback of the constructor.
5. In `workspace-status.ts`, change `apply` to the form `{ set, removed }` of the items of M2-S6-T08, with the same checks of each value as before. Add the readers `terminals()` and `ports()`; `view()` stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-24: a repeated event has one effect` | `src/controller/transport/state-events.test.ts` | A test supervisor sends the same event `ports` with the revision 1 two times. The listener of `onStateEvent` ran 1 time, and the link has the state `open`. |
| `LNK-24: a gap opens a new link with a new baseline` | same | The filter of `makeLinkPair()` drops the event with the revision 2. After the next event, `onStatusChange` gives `down` with the cause `missed_event`, and after `clock.advance(500)` the state `open`. `WorkspaceStatus` then has the terminal of revision 2. |
| `LNK-24: an event of an earlier instance has no effect` | same | An event with a different `instance` and the revision 9 runs no listener, and the state stays `open`. |
| `LNK-24: data that is not an event counts as a gap` | same | An event `ports` with `{ revision: "x" }` gives the status `down` with the cause `missed_event`. |

**Acceptance**

```sh
bun test src/controller/transport/state-events.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The effect of an event runs only after `apply`.
- [ ] A gap sends no request on the old link.

### M2-S6-T09 Replace the screen after lost terminal output

- Size: medium
- Depends on: M2-S6-T06, M2-S6-T08
- Implements: LNK-27
- Secondary: LNK-25
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision" last paragraph, and table "Terminals"
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/terminal-output.ts`; create `src/supervisor/terminal-output.test.ts`; change `src/supervisor/terminals.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `TerminalOutput` in `src/supervisor/terminal-output.ts`: `class TerminalOutput { constructor(deps: { write(bytes: Uint8Array): boolean; lagged(): void }); push(bytes: Uint8Array): void; drained(): void }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals implements SupervisorPart { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void> }` (M2-S5-T12)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)

**Goal.** A slow reader loses terminal output only with a mark, and `term.read` tells when it cut lines.

**Steps**
1. In `terminal-output.ts`, export `TERMINAL_QUEUE_LIMIT_BYTES = 1048576` (addition to the specification: the value) and `TerminalOutput`, one for each attached terminal of one link. `push` gives the bytes to `write`. After `write` gave `false`, it keeps later bytes in a queue until `drained()`.
2. If the queue passes the limit, delete it, call `lagged()` one time, and drop each later byte of this subscription. Other terminals keep their queues.
3. In `supervisor.ts`, `lagged` calls `announce("terminal.lagged", { terminal, channel })` of `StateEvents` and removes the terminal from the `SessionGuard` of the link. `write` gives `false` while the control socket has data that waits, and its event `drain` calls `drained()`.
4. The supervisor sends output of this terminal on this link again only after a new `term.attach` with a new channel. Its answer has a new screen, as for each `term.attach`.
5. In `catalog.ts`, the answer of `term.read` is `{ lines: string[]; cut: boolean }`. In `terminals.ts`, `read` gives the last 60 lines without a number, and at most 2000, with `cut: true` if the request asked for more than 2000.
6. Set the scrollback of the headless terminal to 2000 lines or more.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-25: the queue has a limit and one mark` | `src/supervisor/terminal-output.test.ts` | `write` always gives `false`. After 3 MiB in pieces of 65536 bytes, `lagged` was called 1 time. After `drained()`, `write` gets no more bytes. |
| `LNK-25: output that waited goes out in its sequence` | same | `write` gives `false`, then `push` of `a`, `b` and `c`, then `drained()` with a `write` that gives `true`. `write` got `a`, `b`, `c` in this sequence. |
| `LNK-27: term.read gives 60 lines by default` | same | A terminal ran `seq 1 2100`. `requestRead` without `lines` gives 60 lines, `cut: false`, and the last line that is not empty is `2100`. |
| `LNK-27: a read of 2001 lines is cut and marked` | same | `lines: 2001` gives 2000 lines and `cut: true`. `lines: 2000` gives 2000 lines and `cut: false`. |

**Acceptance**

```sh
bun test src/supervisor/terminal-output.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `terminal.lagged` goes out one time for one loss.
- [ ] A terminal without a slow reader never waits for a different terminal.

### M2-S6-T09b Attach a terminal again after a loss

- Size: medium
- Depends on: M2-S6-T06b, M2-S6-T08b, M2-S6-T09
- Implements: LNK-25
- Read: docs/specs/interfaces/link-messages.md section 4 "Events with a revision" last paragraph
- Files: create `src/controller/transport/terminal-attachment.ts`; create `src/controller/transport/terminal-attachment.test.ts`; change `src/controller/transport/workspace-link.ts`
- Gives:
  - `WorkspaceLink.onTerminalOutput` in `src/controller/transport/workspace-link.ts`: `onTerminalOutput(channel: number, listener: (bytes: Uint8Array) => void): () => void`
  - `WorkspaceLink.nextTerminalChannel` in `src/controller/transport/workspace-link.ts`: `nextTerminalChannel(): number`
  - `TerminalAttachment` in `src/controller/transport/terminal-attachment.ts`: `class TerminalAttachment { constructor(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient); attach(): Promise<Outcome<true, "refused">>; detach(): Promise<void>; isWaiting(): boolean }`
- Uses:
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `WorkspaceLink.onStateEvent` in `src/controller/transport/workspace-link.ts`: `onStateEvent(listener: (name: string, changes: StateChanges) => void): () => void` (M2-S6-T08b)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }` (M2-S5-T10b)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** A client never gets terminal output that does not follow from the screen that it has.

**Steps**
1. In `workspace-link.ts`, add `onTerminalOutput`, which gives the payload of the frames of kind 1 of one channel, and `nextTerminalChannel`, which counts up from 1 and never gives a number two times.
2. In `terminal-attachment.ts`, export `TerminalAttachment` for one client. `attach()` takes a new channel, registers `onTerminalOutput`, sends `term.attach` with the terminal, the generation and the channel, and calls `client.onScreen` with the screen of the answer.
3. Keep output that comes before the answer, and give it to `client.onOutput` after `onScreen`. Then give each later output immediately.
4. At the event `terminal.lagged` with this terminal and this channel, remove the listener of the old channel first, then call `attach()` again.
5. If `term.attach` gives `failure` or `unknown`, `isWaiting()` is `true` and `client.onOutput` gets nothing. A later call of `attach()` tries again. `detach()` removes the listener and sends `term.detach`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-25: a lagged terminal shows a new screen before more output` | `src/controller/transport/terminal-attachment.test.ts` | A test supervisor answers `term.attach` with the screens `one` and `two`, sends `terminal.lagged` for channel 1, a frame on channel 1 and a frame `x` on channel 2. The client got `onScreen("one")`, `onScreen("two")`, `onOutput("x")`, and nothing of channel 1 after the event. |
| `LNK-25: a failed attach passes no output` | same | The second `term.attach` gets an error, and a frame on channel 2 follows. `isWaiting()` is `true`, and `onOutput` was called 0 times. A new `attach()` that succeeds gives a screen. |
| `LNK-25: a second terminal keeps its output` | same | Over `makeLinkPair()`, terminal 2 runs `seq 1 100` while the first terminal gets `terminal.lagged`. The client of terminal 2 got each number from 1 to 100 one time. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-attachment.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `client.onOutput` never runs between a loss and the next `onScreen`.

### M2-S6-T10 Read files only below the two roots

- Size: medium
- Depends on: M2-S6-T08
- Implements: LNK-33, LNK-34, LNK-35
- Read: docs/specs/interfaces/link-messages.md section 4 "Files and paths" and table "Files and activity"
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/workspace-path.ts`; create `src/supervisor/workspace-path.test.ts`; create `src/supervisor/files.ts`; create `src/supervisor/files.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `openInside` in `src/supervisor/workspace-path.ts`: `openInside(roots: readonly string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>`
  - `fileHandlers` in `src/supervisor/files.ts`: `fileHandlers(roots: readonly string[]): LinkHandlers`
  - `READ_LIMIT_BYTES` in `src/supervisor/files.ts`: `const READ_LIMIT_BYTES = 20971520`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)

**Goal.** The methods `fs.read` and `fs.list` give files below `/workspace` and `/home/agent` only, with limits that the answer names.

**Steps**
1. In `workspace-path.ts`, export `openInside`. A path that is not absolute or contains a null character gives `failure("outside", "The path is outside the workspace.")`. The roots are a parameter, so that tests use temporary directories.
2. Open the file with `flags` and `O_NONBLOCK`, then read its actual location from `/proc/self/fd/<fd>`. If this is not a root and not below a root plus `/`, close the file and give `outside`. `ENOENT` and `ENOTDIR` give `absent`. Each other error gives `not_readable` with the error text.
3. In `catalog.ts`, write the schemas: `fs.read` has `{ path }` and the answer `{ contents, version }` (base64, and SHA-256 as 64 hexadecimal digits); `fs.list` has `{ path }` and the answer `{ items: { name, kind, size }[], cut }` with the kinds `file`, `directory`, `link` and `other`.
4. In `files.ts`, export `fileHandlers`. `fs.read` takes the size from the open file. Define `READ_LIMIT_BYTES = 20971520 // LNK-33`. Above it, give `failure("too_large", "The file has <size> bytes. The limit is 20971520 bytes.")`, also if the file grew during the read.
5. `fs.read` of an object that is not a regular file gives `failure("not_a_file", "The path is not a file.")`.
6. `fs.list` opens the directory through `openInside` and reads it through `/proc/self/fd/<fd>`. Sort by name. Define `LIST_LIMIT_ITEMS = 5000 // LNK-34`; with more items give the first 5000 and `cut: true`.
7. A failure of `openInside` is the error response, with the message `<reason>: <path>`. A directory that cannot be read is never an empty list. In `supervisor.ts`, add `fileHandlers(["/workspace", "/home/agent"])` to the handlers of each session.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-35: a path that leads out of the roots is refused` | `src/supervisor/workspace-path.test.ts` | A symbolic link to `/etc/hostname`, a link in the middle of the path, `<root>/../x`, and `<root>-other/a` each give `outside`. A file in each of the two roots gives `success`. |
| `LNK-35: a link that stays inside a root gives its file` | same | A symbolic link in the first root to a file in the second root gives `success`, and `realPath` is the path in the second root. |
| `LNK-33: a file of 20 MiB arrives and one byte more is refused` | `src/supervisor/files.test.ts` | 20971520 bytes give a `version` equal to the SHA-256 that the test calculates. 20971521 bytes give `failure` with a message that contains `20971521`. |
| `LNK-34: a list has at most 5000 items and a mark` | same | 5001 files give 5000 items and `cut: true`. After the removal of one file, there are 5000 items and `cut: false`. |
| `LNK-34: a directory without permission is an error` | same | A directory with the mode `0000` gives `failure` with a message that starts with `not_readable`. |

**Acceptance**

```sh
bun test src/supervisor/workspace-path.test.ts src/supervisor/files.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each file method gets its file through `openInside`. No method opens the text of a path by itself.

**Out of scope.** `fs.write` (M2-S6-T11).

**Common mistakes.** Do not check the path text and then open it: a program can change a link between the two steps.

### M2-S6-T11 Protect files from a lost change

- Size: medium
- Depends on: M2-S6-T05b, M2-S6-T10
- Implements: LNK-28, LNK-29
- Read: docs/specs/interfaces/link-messages.md section 4 "Files and paths", and table "Files and activity"
- Files: change `src/shared/link/catalog.ts`; change `src/supervisor/files.ts`; change `src/supervisor/files.test.ts`; create `src/supervisor/undo-guard.ts`; create `src/supervisor/undo-guard.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `fileHandlers` in `src/supervisor/files.ts`: `fileHandlers(roots: readonly string[], record: OperationRecord): LinkHandlers`
  - `withUndoPoint` in `src/supervisor/undo-guard.ts`: `withUndoPoint<T>(lossConfirmed: boolean, makeUndoPoint: () => Promise<Outcome<string>>, change: () => Promise<Outcome<T>>): Promise<Outcome<{ undoPoint: string | null; result: T }, string>>`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>` (M2-S6-T04)
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }` (M2-S6-T04)
  - `openOperationRecord` in `src/supervisor/operation-record.ts`: `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">` (M2-S6-T04)
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `openInside` in `src/supervisor/workspace-path.ts`: `openInside(roots: readonly string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>` (M2-S6-T10)
  - `fileHandlers` in `src/supervisor/files.ts`: `fileHandlers(roots: readonly string[]): LinkHandlers` (M2-S6-T10)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `SUPERVISOR_FUNCTIONS` in `src/supervisor/supervisor.ts`: `const SUPERVISOR_FUNCTIONS: { supports: readonly string[]; needs: readonly string[] }` (M2-S5-T09b)

**Goal.** The supervisor refuses a write over a newer file, and has one function that refuses to discard work without an undo point or a loss confirmation.

**Steps**
1. In `catalog.ts`, `fs.write` has the parameters `{ op, path, contents, saveVersion }` and the answer `changeAnswerSchema` with the result `{ path, version }`. `saveVersion` is 64 hexadecimal digits or `absent`. Add `"file.version"` to the list `supports` of `SUPERVISOR_FUNCTIONS`.
2. In `files.ts`, add `fs.write` through `runRecordedChange`. Refuse contents above 20971520 bytes. Open the directory of the file with `openInside`, and write the temporary file `.<name>.mindhead-<8 random characters>` through `/proc/self/fd/<fd>/`. Sync it. Use the mode of the old file, or `0644`.
3. Immediately before the rename, read the present file and compare its SHA-256 with `saveVersion`. If it differs, or if the file exists for `absent`, delete the temporary file and give `failure("version_changed", "version_changed: <present version or absent>")`. Put no `await` for other work between the comparison and the rename.
4. `examine` of an open operation gives `found({ path, version })` only if the present SHA-256 is that of the new contents.
5. In `undo-guard.ts`, export `withUndoPoint`. With `lossConfirmed: false`, call `makeUndoPoint` first. Its `failure` and its `unknown` give `failure("no_undo_point", <their message>)`, and `change` does not run.
6. With `lossConfirmed: true`, a `makeUndoPoint` without a success gives `undoPoint: null`, and `change` runs. The result of `change` goes back with its kind.
7. Do not add handlers for `repo.discard` and `repo.restore`. The sprint that adds them uses `withUndoPoint`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-28: a write with an old version is refused` | `src/supervisor/files.test.ts` | The test reads a file, changes it to `new`, and sends `fs.write` with the first version. The answer is an error that starts with `version_changed`, the file contains `new`, and no name in the directory contains `.mindhead-`. |
| `LNK-28: a write with the present version succeeds one time` | same | The file has the new contents and its old mode `0640`. The same request again gives the same answer, and the modification time stays equal. |
| `LNK-28: a new file is not written over an existing one` | same | `saveVersion: "absent"` for an existing file gives an error that starts with `version_changed`, and for an absent file it makes the file. |
| `LNK-29: no undo point and no confirmation means no change` | `src/supervisor/undo-guard.test.ts` | `makeUndoPoint` gives `failure`, then `unknown`. The two results are `failure` with `no_undo_point`, and `change` ran 0 times. |
| `LNK-29: a change follows an undo point or a confirmation` | same | With the undo point `u1`, the result has `undoPoint: "u1"`. With `lossConfirmed: true` and a failed undo point, `change` ran 1 time and `undoPoint` is `null`. |

**Acceptance**

```sh
bun test src/supervisor/files.test.ts src/supervisor/undo-guard.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The comparison of the version is the last step before the rename.
- [ ] `repo.discard` still gets the answer for a method that is not ready.

**Out of scope.** The undo point itself, which is a checkpoint (M3-S10), and the undo of a change (M4-S7).

### M2-S6-T12 Check the source of texts and reports

- Size: medium
- Depends on: M2-S6-T08b
- Implements: LNK-26, LNK-43
- Read: docs/specs/interfaces/link-messages.md section 4 "Requests of an agent" and table "Status"; docs/build/conventions.md section 5.3
- Files: create `src/shared/link/event-text.ts`; create `src/shared/link/event-text.test.ts`; change `src/controller/transport/workspace-status.ts`; create `src/controller/transport/supervisor-report.ts`; create `src/controller/transport/supervisor-report.test.ts`; change `src/controller/containers/kernel-report.ts`
- Gives:
  - `StatusEvent` in `src/shared/link/event-text.ts`: `type StatusEvent = { name: "agent" | "turn" | "terminals" | "ports" | "changes"; removed: string[]; set: Record<string, string | number | boolean | OutsideText> }`
  - `readStatusEvent` in `src/shared/link/event-text.ts`: `readStatusEvent(name: string, changes: StateChanges): Outcome<StatusEvent, "bad_event">`
  - `requestSupervisorReport` in `src/controller/transport/supervisor-report.ts`: `requestSupervisorReport(link: WorkspaceLink): Promise<Outcome<KernelStatus>>`
- Uses:
  - `StateChanges` in `src/shared/link/state-event.ts`: `type StateChanges = { set: Record<string, unknown>; removed: string[] }` (M2-S6-T08)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]> }` (M2-S6-T08b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `KernelStatus` in `src/shared/kernel-status.ts`: `type KernelStatus = { capEff: string; capBnd: string; noNewPrivs: string; seccomp: string }` (M2-S2-T06)
  - `linkKernelReport` in `src/controller/containers/kernel-report.ts`: `linkKernelReport(link: WorkspaceLink): KernelReportSource` (M2-S5-T14)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Text of an agent stays data with its source, and an audit uses only a report that it asked for.

**Steps**
1. In `event-text.ts`, export `readStatusEvent` for the five names of `StatusEvent`. Each other name gives `failure("bad_event", "The event has a name that is not known.")`.
2. A value that is a number or a Boolean stays. A value that is a word of a fixed list stays a `string`: `state` and `kind`, with `^[a-z-]{1,40}$`. Each other text becomes `outsideText(raw, "agent")`, in an item whose name ends in `Text`. The item names of `changes` are file paths, and become `outsideText(raw, "repository")` in the item `pathText<n>`.
3. An object is read one level deep: the item `<name>.<field>`. A deeper value, or a `state` or `kind` that does not match, gives `bad_event`.
4. In `workspace-status.ts`, `apply` calls `readStatusEvent` first. A `bad_event` changes nothing, and the callback `onBadEvent(name)` of its constructor gets the name only.
5. In `supervisor-report.ts`, export `requestSupervisorReport`. It sends one `supervisor.report` and gives the answer to exactly this request, with the 10 seconds of the catalog. It takes no report from `hello`, from an event or from a late answer.
6. In `kernel-report.ts`, `linkKernelReport(link)` calls `requestSupervisorReport(link)` for each audit. A `failure` and an `unknown` go back to the audit, which then fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-26: a text of an agent stays data with its source` | `src/shared/link/event-text.test.ts` | `turn` with `set: { final: "stop all workspaces" }` gives the item `finalText`, an `OutsideText` with the source `agent` and this `raw`. |
| `LNK-26: a text in the place of a fixed word is refused` | same | `agent` with `set: { state: "stop all workspaces" }` gives `failure` with `bad_event`. The event name `stop all workspaces` gives it also. |
| `LNK-43: a report before the request is not used` | `src/controller/transport/supervisor-report.test.ts` | The test supervisor has a field `kernel` in `hello` and answers `supervisor.report` with `{ silent: true }`. After `clock.advance(10000)` the result is `unknown` with the cause `timeout`. |
| `LNK-43: only the answer to the request is used` | same | The first request gets its answer with `capEff` `0` after 11 seconds, the second one an answer with `capEff` `1` at once. The second result has `capEff` `1`. |

**Acceptance**

```sh
bun test src/shared/link/event-text.test.ts src/controller/transport/supervisor-report.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each free text in a `StatusEvent` has the type `OutsideText`.
- [ ] `linkKernelReport` has no other source for the report.

### M2-S6-T13 Report and watch the progress of a snapshot

- Size: medium
- Depends on: M2-S6-T08
- Implements: LNK-41
- Read: docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data"
- Files: create `src/shared/link/snapshot-event.ts`; create `src/supervisor/snapshot-progress.ts`; create `src/supervisor/snapshot-progress.test.ts`
- Gives:
  - `SnapshotEvent` in `src/shared/link/snapshot-event.ts`: `type SnapshotEvent = { operation: string; bytesExamined: number; bytesSaved: number; result?: SnapshotResult }`
  - `SnapshotResult` in `src/shared/link/snapshot-event.ts`: `type SnapshotResult = { ok: true; ref: string; complete: boolean; omitted: string[] } | { ok: false; message: string }`
  - `snapshotEventSchema` in `src/shared/link/snapshot-event.ts`: `const snapshotEventSchema: z.ZodType<SnapshotEvent>`
  - `SnapshotProgress` in `src/supervisor/snapshot-progress.ts`: `class SnapshotProgress { constructor(clock: Clock, events: StateEvents, operation: string); examined(bytes: number): void; saved(bytes: number): void; finish(result: SnapshotResult): void }`
- Uses:
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The supervisor shows at least every 30 seconds that a snapshot continues.

**Steps**
1. In `snapshot-event.ts`, export the two types and the schema. The numbers are 0 or more (addition to the specification: the field names).
2. In `snapshot-progress.ts`, export `PROGRESS_INTERVAL_MS = 30000 // LNK-41` and `SnapshotProgress`. `examined` and `saved` add to the two totals.
3. Send the event `snapshot` with `announce` of `StateEvents`: at the start with 0 and 0, and then at each interval of the `Clock` with the present totals, also without a change.
4. `finish` stops the timer and sends one last event with the result. After it, each call has no effect and sends nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-41: progress goes out every 30 seconds` | `src/supervisor/snapshot-progress.test.ts` | The test clock moves 20 minutes in steps of 1 second. 41 events are there, and no pause between two of them is longer than 30000 ms. |
| `LNK-41: the last event has the result` | same | After `finish({ ok: true, ref: "r", complete: true, omitted: [] })`, the last event has this `result` and the two totals. `clock.advance(60000)` and a second `finish` send 0 events. |

**Acceptance**

```sh
bun test src/supervisor/snapshot-progress.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `SnapshotProgress` uses `Clock` and no other timer.

**Out of scope.** The snapshot itself and the method `repo.snapshot` (M3-S11).

### M2-S6-T13b Watch the progress of a snapshot

- Size: small
- Depends on: M2-S6-T08b, M2-S6-T13
- Implements: LNK-42
- Read: docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data"
- Files: create `src/controller/transport/snapshot-watch.ts`; create `src/controller/transport/snapshot-watch.test.ts`
- Gives:
  - `SnapshotSource` in `src/controller/transport/snapshot-watch.ts`: `type SnapshotSource = Pick<WorkspaceLink, "onStateEvent" | "onStatusChange">`
  - `watchSnapshot` in `src/controller/transport/snapshot-watch.ts`: `watchSnapshot(clock: Clock, link: SnapshotSource, operation: string): Promise<Outcome<Extract<SnapshotResult, { ok: true }>, "no_progress" | "failed">>`
- Uses:
  - `SnapshotEvent` in `src/shared/link/snapshot-event.ts`: `type SnapshotEvent = { operation: string; bytesExamined: number; bytesSaved: number; result?: SnapshotResult }` (M2-S6-T13)
  - `SnapshotResult` in `src/shared/link/snapshot-event.ts`: `type SnapshotResult = { ok: true; ref: string; complete: boolean; omitted: string[] } | { ok: false; message: string }` (M2-S6-T13)
  - `snapshotEventSchema` in `src/shared/link/snapshot-event.ts`: `const snapshotEventSchema: z.ZodType<SnapshotEvent>` (M2-S6-T13)
  - `WorkspaceLink.onStateEvent` in `src/controller/transport/workspace-link.ts`: `onStateEvent(listener: (name: string, changes: StateChanges) => void): () => void` (M2-S6-T08b)
  - `WorkspaceLink.onStatusChange` in `src/controller/transport/workspace-link.ts`: `onStatusChange(listener: (status: LinkStatus) => void): () => void` (M2-S6-T08b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller tells a slow snapshot from one that stopped.

**Steps**
1. In `snapshot-watch.ts`, export `NO_PROGRESS_LIMIT_MS = 180000 // LNK-42` and `watchSnapshot`. Read each event `snapshot` with `snapshotEventSchema`, and use only those of `operation`. Data that the schema refuses is no progress.
2. Start the limit at the call. Start it again only when `bytesExamined` or `bytesSaved` is higher than before. At the limit, give `failure("no_progress", "The snapshot had no progress for 3 minutes.")`.
3. An event with `result` ends the watch: `ok: true` gives `success(result)`, and `ok: false` gives `failure("failed", <its message>)`.
4. When `onStatusChange` gives a state other than `open`, stop the timer. Start it again with the full limit at the next state `open`. A state `refused` or `closed` ends the watch with `unknown("connection_lost", ...)`.
5. Remove the two listeners and the timer at each end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-42: three minutes without more bytes are a failure` | `src/controller/transport/snapshot-watch.test.ts` | Events with equal numbers come every 30 seconds. At 179999 ms there is no result. At 180000 ms the result is `failure` with `no_progress`. |
| `LNK-42: a slow snapshot continues` | same | `bytesSaved` increases every 170 seconds for 20 minutes, then an event with a result comes. The watch gives `success` with its `ref`. |
| `LNK-42: a closed link does not count as no progress` | same | The status is `down` for 5 minutes, then `open`, then the bytes increase and the result comes. The watch gives `success`. |

**Acceptance**

```sh
bun test src/controller/transport/snapshot-watch.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `watchSnapshot` sends no request and deletes nothing.

### M2-S6-T14 Keep terminals across the loss of a link

- Size: medium
- Depends on: M2-S6-T02, M2-S6-T06b, M2-S6-T08b, M2-S6-T09b
- Implements: CMP-23, CMP-24, CMP-25, CMP-26, CMP-27
- Read: docs/specs/controller/components.md section 4 "Components and data"
- Files: change `src/controller/transport/terminal-clients.ts`; change `src/controller/transport/terminal-clients.test.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/supervisor.test.ts`; create `src/testing/fixtures/lifecycle/link-child.ts`; create `tests/e2e/link-loss.test.ts`
- Gives:
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void; onTerminalEnded(): void }`
  - `TerminalClients.follow` in `src/controller/transport/terminal-clients.ts`: `follow(link: WorkspaceLink): () => void`
- Uses:
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }` (M2-S6-T06b)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void }` (M2-S5-T10b)
  - `TerminalAttachment` in `src/controller/transport/terminal-attachment.ts`: `class TerminalAttachment { constructor(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient); attach(): Promise<Outcome<true, "refused">>; detach(): Promise<void>; isWaiting(): boolean }` (M2-S6-T09b)
  - `WorkspaceLink.onStatusChange` in `src/controller/transport/workspace-link.ts`: `onStatusChange(listener: (status: LinkStatus) => void): () => void` (M2-S6-T08b)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }` (M2-S5-T07)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `LinkedWorkspace` in `src/testing/linked-workspace.ts`: `type LinkedWorkspace = { workspaceId: string; main: string; engine: HostEngine; link: WorkspaceLink; exec(argv: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; cleanup(): Promise<void> }` (M2-S6-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)

**Goal.** A terminal and its process stay when the controller stops, a link breaks or a client goes away, and a client gets its terminal back by itself.

**Steps**
1. In `terminal-clients.ts`, let `attach` use one `TerminalAttachment` for each client. `detach()` of the connection that it gives calls `detach()` of this attachment and never sends `term.close` (CMP-25).
2. Add `follow(link)`. It registers `onStatusChange`. At the state `open`, it attaches each client that is still there (CMP-26). At `closed`, it calls `linkClosed()`. A `down` calls nothing.
3. Add `onTerminalEnded` to `TerminalClient`. If the answer of `hello` does not have the terminal with the generation of the client, call `onTerminalEnded()` one time and remove the client.
4. In `supervisor.ts`, the end of a link removes its session, its guard and its attachments, and nothing of a different link. No process of a terminal gets a signal.
5. `link-child.ts` takes the name of an engine program and of a main container as arguments. It opens a `WorkspaceLink` through `exec -i`, prints `open` after the state `open`, and waits.
6. In `link-loss.test.ts`, open a terminal with `sleep 1000` over `makeLinkedWorkspace`. Read its process identifier with `exec(["pgrep", "-f", "sleep 1000"])` before and after each loss.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-26: a client gets its terminal back after a new link` | `src/controller/transport/terminal-clients.test.ts` | After `breakLink()` and `clock.advance(500)`, the same client got a second `onScreen` and then the output `abc`, without a second call of `attach`. |
| `CMP-25: a client that goes away does not end the terminal` | same | After `detach()` of the connection, the filter saw `term.detach` and 0 `term.close`. A second client gets the screen, and `term.state` gives `running`. |
| `CMP-24: one bad frame closes only its link` | `src/supervisor/supervisor.test.ts` | Two connections to `control.sock` have a good `hello`. The bytes `00 00 00 04` on the first close it. The second answers `ping` with `pong`, and the terminal list is the same. |
| `CMP-23: the workspace continues when the controller ends` | `tests/e2e/link-loss.test.ts` | `link-child.ts` prints `open` and gets `SIGKILL`. The container identifier and the process identifier of `sleep 1000` stay equal. |
| `CMP-24: the same process runs after a new link` | same | `pkill -KILL -f "mindhead connect"` in the container ends the link. After the next state `open`, the terminal has the same generation and the process has the same identifier. |
| `CMP-27: the main container has the restart policy unless-stopped` | same | `HostConfig.RestartPolicy.Name` of the engine report is `unless-stopped`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts src/supervisor/supervisor.test.ts
bun test tests/e2e/link-loss.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `terminal-clients.ts` does not contain `term.close`.
- [ ] No terminal process is a child of a link process.

**Out of scope.** The WebSocket of a window (M4-S5). M2-S1-T10 set the restart policy: change nothing for CMP-27.

### M2-S6-T15 Add the demonstration of the link

- Size: small
- Depends on: M2-S6-T02, M2-S6-T05b, M2-S6-T08b, M2-S6-T10, M2-S6-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s6.ts`
- Gives: none
- Uses:
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>` (M2-S6-T01c)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `WorkspaceLink.onStatusChange` in `src/controller/transport/workspace-link.ts`: `onStatusChange(listener: (status: LinkStatus) => void): () => void` (M2-S6-T08b)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]> }` (M2-S6-T08b)

**Goal.** One script shows the deliveries of the sprint on a real workspace.

**Steps**
1. Create `demo-m2-s6.ts` with a temporary `MINDHEAD_HOME` and `makeLinkedWorkspace` on the target of `openE2eTarget("podman@local")`. Remove all engine objects at the end, also after a failure.
2. Step 1 starts `python3 -m http.server 8000` with `exec`, opens a connection with `openForward` and prints the HTTP status `200`.
3. Step 2 sends the same `term.open` two times with one operation identifier, and prints the number of programs that started: `1`.
4. Step 3 prints the process identifier of a program in a terminal, ends the program `mindhead connect` with `SIGKILL`, waits for the state `open`, and prints the identifier again.
5. Step 4 makes the symbolic link `/workspace/out` to `/etc/passwd`, sends `fs.read` for it and prints the refusal, which starts with `outside`. Step 5 drops one state event in the function that gives the bytes to the link, and prints that a new link opened and that the port list is complete.
6. Print `STEP <n> OK: <text>` after each step and `M2-S6 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Wait for events with a time limit, and do not sleep.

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

Expected: five lines that start with `STEP 1 OK` to `STEP 5 OK` and the last line `M2-S6 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1 -q` prints nothing that the script made.
- [ ] Step 3 prints the same process identifier two times.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| LNK-21 | A client tells the person to look at the terminal after an input without an answer. | M3-S16 |
| LNK-22 | The answer of `agent.tell` tells all, a part or none. | M3-S5 |
| LNK-26 | The text of a completed turn goes into the store with the agent as its source, and has no effect on a workspace. | M3-S4 |
| LNK-29 | `repo.discard` and `repo.restore` make a real undo point and then change the files. | M4-S13 |
| LNK-32 | `agent.wait` and `agent.answered` answer after 20 seconds that there is no result. | M5-S1 |
| LNK-36 | The controller keeps the report of a child agent until `agent.got`. | M5-S1 |
| LNK-41 | A snapshot of a repository with much Git LFS data sends its progress at least every 30 seconds. | M3-S16 |
| LNK-42 | A snapshot without progress for 3 minutes is a failed snapshot, and no volume goes away. | M3-S16 |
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
