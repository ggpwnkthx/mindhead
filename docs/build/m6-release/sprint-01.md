# M6-S1 Ports

Milestone: M6 release
Sprint: M6-S1
Depends on: M5-S12
Requirements: CLI 30; PRT 1-18, 20-39
Specifications: docs/specs/interfaces/command-line.md, docs/specs/workspaces/ports.md
Tasks: 18
New dependencies: none

## Goal

A person reaches a program in a workspace through a port on the machine of the person.
`mindhead ports` shows what listens in each workspace, and `mindhead forward` opens and closes a forward.
A forward keeps its number across a restart, and it never opens for an agent.

## Prerequisites

```sh
bun run check
bun run trace TRN-44
bun run trace PRV-1
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; at least one test for each of the two requirements (the forwarded connections of M2-S6 and the preview of M4-S9 exist); `true`.

## Deliveries

- D1: The controller finds the ports of a workspace, and a list that cannot be read is not known (M6-S1-T03, M6-S1-T04, M6-S1-T05).
- D2: A port opens on the machine of the person only for a command of a person or the project port list (M6-S1-T07, M6-S1-T07b, M6-S1-T10).
- D3: A forward listens only on `127.0.0.1` and `::1` of the machine of the controller (M6-S1-T01, M6-S1-T02, M6-S1-T15).
- D4: The local port obeys table 1 of Ports, and a person can request an exact one (M6-S1-T06, M6-S1-T09, M6-S1-T09b).
- D5: A restart, a stop and a lost link keep or end a forward as PRT-25 to PRT-34 give (M6-S1-T11, M6-S1-T12).
- D6: The connection limit and the limit of unconfirmed data hold (M6-S1-T13).
- D7: `mindhead ports`, `mindhead forward` and the window show and change the forwards (M6-S1-T08, M6-S1-T14, M6-S1-T14b).

## Tasks

### M6-S1-T01 Carry a local connection into a workspace

- Size: medium
- Depends on: none
- Implements: PRT-11, PRT-13
- Read: docs/specs/workspaces/ports.md sections 4.2 and 4.3
- Files: create `src/controller/ports/forward-listener.ts`; create `src/controller/ports/workspace-channel.ts`; create `src/controller/ports/forward-listener.test.ts`; change `src/testing/scripted-workspace.ts`; create `tests/e2e/ports.test.ts`
- Gives:
  - `WorkspaceChannel` in `src/controller/ports/workspace-channel.ts`: `type WorkspaceChannel = { write(bytes: Uint8Array): void; end(): void; reset(): void; drained(): void; onData(run: (bytes: Uint8Array) => number): void; onPause(run: (paused: boolean) => void): void; onEnd(run: () => void): void; onReset(run: (cause: string) => void): void }`
  - `ConnectToWorkspace` in `src/controller/ports/workspace-channel.ts`: `type ConnectToWorkspace = () => Promise<Outcome<WorkspaceChannel, "no_listener" | "refused">>`
  - `workspaceChannelMaker` in `src/controller/ports/workspace-channel.ts`: `workspaceChannelMaker(controller: Controller, workspaceId: string, port: number): ConnectToWorkspace`
  - `ListenFailure` in `src/controller/ports/forward-listener.ts`: `type ListenFailure = "port_in_use" | "no_permission" | "listen_failed"`
  - `ListenFunction` in `src/controller/ports/forward-listener.ts`: `type ListenFunction = (server: Server, port: number, address: "127.0.0.1" | "::1") => Promise<Outcome<number, ListenFailure | "no_address">>`
  - `ForwardListener` in `src/controller/ports/forward-listener.ts`: `type ForwardListener = { localPort: number; addresses: string[]; breakConnections(): void; close(): void }`
  - `openForwardListener` in `src/controller/ports/forward-listener.ts`: `openForwardListener(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>`
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>`
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>`
- Uses:
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>` (M2-S6-T01c)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T03)
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }` (M2-S6-T01)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `ScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `type ScriptedWorkspace = { id: string; name: string; home: string; client: ApiClient; exec(argv: string[]): Promise<{ exitCode: number; stdout: string }>; type(text: string): Promise<void>; output(): string; workspace(): Promise<Workspace>; close(): void }` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** A program on the machine of the person reaches a server in a workspace through one listener. This is the thin slice. Records and commands come later.

**Steps**
1. In `workspace-channel.ts`, export `WorkspaceChannel`, `ConnectToWorkspace` and `workspaceChannelMaker`. Its function takes the link with `linkToWorkspace(controller, workspaceId)`. A `failure` of `linkToWorkspace` gives `unknown("connection_lost", "The link of the workspace is down.")`.
2. After a `success`, call `openForward(link, port, socket)`. `socket` is a `ForwardSocket` whose `write`, `end`, `reset`, `pause` and `resume` call the listeners of the channel. The function of `onData` gives the number of bytes that its reader did not write yet: `write` gives `true` for 0, `waiting` gives the last number, and `drained()` sets it to 0 and runs the function of `onDrain`.
3. A `failure` of `openForward` whose message starts with `no_listener` gives `failure("no_listener", ...)`, and each other one `failure("refused", ...)`. An `unknown` stays `unknown` with its cause. `write`, `end` and `reset` of the channel call `fromSocket`, `socketEnded` and `socketBroke` of the `ForwardChannel`.
4. In `forward-listener.ts`, export `openForwardListener`. It makes two servers with `createServer({ allowHalfOpen: true })` of `node:net` and gives each to `listen`: first `127.0.0.1` with `localPort`, then `::1` with the number that the first one got. After a failure of one address, close the other server.
5. The default `listen` calls `server.listen({ port, host: address, ipv6Only: true })`. `EADDRINUSE` gives `port_in_use`, `EACCES` `no_permission`, `EADDRNOTAVAIL` and `EAFNOSUPPORT` `no_address`, each other error `listen_failed`. `no_address` for `::1` keeps the first server and gives `success` with one address (PRT-13); for `127.0.0.1` it gives `listen_failed`.
6. Join each accepted socket and its channel. An end of one side goes to the other as an end, a reset as a reset (`socket.resetAndDestroy()` and `channel.reset()`). The function of `onData` writes to the socket and gives `socket.writableLength`. The event `drain` calls `channel.drained()`, and `onPause` pauses or resumes the socket. If `connect` gives `failure` or `unknown`, reset the socket.
7. In `scripted-workspace.ts`, add `runPrompt`. It counts the prompts of each workspace from 1 (the task prompt), sends `$ (<command>) > /tmp/prompt.out 2>&1` with `runCli(["send", workspace.name, ...], { home: target.home })`, waits with `waitForMarker(workspace, n)`, and gives the `stdout` of `workspace.exec(["cat", "/tmp/prompt.out"])`. Each other result gives `not_run`.
8. Add `startWebServer`. It calls `runPrompt` with `mkdir -p /tmp/w<port> && echo <text> > /tmp/w<port>/who && (python3 -m http.server <port> --bind <address> --directory /tmp/w<port> &)`. Thus `GET /who` of this server gives the text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-11: a forward listens on the two loopback addresses only` | `src/controller/ports/forward-listener.test.ts` | `connect` gives a channel that sends each byte back. `addresses` is `["127.0.0.1", "::1"]`. A connection to each address sends `ping` and gets `ping`. The rows with the state `0A` that are new in `/proc/net/tcp` and `/proc/net/tcp6` are exactly these two addresses with `localPort`. |
| `PRT-13: a machine without IPv6 gets a listener on 127.0.0.1` | same | With a `listen` that gives `failure("no_address", ...)` for `::1`, the result is `success` with `addresses` `["127.0.0.1"]`, and a connection to `127.0.0.1` gets `ping` back. |
| `PRT-11: a used address gives port_in_use and leaves no listener` | same | A server of the test holds `::1` at the number `p`. `openForwardListener(p, connect)` gives `failure` with `port_in_use`, and a connection to `127.0.0.1:p` gets `ECONNREFUSED`. |
| `PRT-11: a server in the workspace answers through a forward` | `tests/e2e/ports.test.ts` | In `forEachTarget("ports", ...)`, `beforeAll` calls `targetController(target)` and then starts the workspace `ports-<runId>` with `startScriptedWorkspace` and the prompt `$ true`. After `startWebServer` with port 3000, `127.0.0.1` and `one`, and `openForwardListener(0, workspaceChannelMaker(controller, workspace.id, 3000))`, `GET /who` at `127.0.0.1` and at `[::1]` each gives 200 and `one`. |

**Acceptance**

```sh
bun test src/controller/ports/forward-listener.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No function binds `0.0.0.0` or `::`.
- [ ] `workspace-channel.ts` is the only file of `src/controller/ports/` that knows the link.
- [ ] A channel that gives `failure` or `unknown` resets the accepted socket.

**Out of scope.** A server on `::1` of the workspace (T02). The selection of the number (T06). The records and the method `port.open` (T07).

**Common mistakes.** Without `allowHalfOpen`, a client that ends its direction first gets no answer (TRN-44). Do not make the workspace again in each test: the tests of `tests/e2e/ports.test.ts` share the workspace of `beforeAll`.

### M6-S1-T02 Reach a server on each loopback address

- Size: medium
- Depends on: M6-S1-T01
- Implements: PRT-15
- Read: docs/specs/workspaces/ports.md section 4.3
- Files: create `src/supervisor/ports/connect-local.ts`; create `src/supervisor/ports/connect-local.test.ts`; change `src/supervisor/forward.ts`; change `tests/e2e/ports.test.ts`
- Gives: none
- Uses:
  - `openForwardListener` in `src/controller/ports/forward-listener.ts`: `openForwardListener(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T01)
  - `workspaceChannelMaker` in `src/controller/ports/workspace-channel.ts`: `workspaceChannelMaker(controller: Controller, workspaceId: string, port: number): ConnectToWorkspace` (M6-S1-T01)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** A forwarded connection reaches a server that listens only on `127.0.0.1` or only on `::1` of the workspace.

**Steps**
1. In `connect-local.ts`, export `connectToWorkspacePort(port: number, clock: Clock): Promise<Outcome<Socket, "no_listener">>` with `Socket` of `node:net` and `allowHalfOpen: true`. It tries `127.0.0.1` first.
2. After `ECONNREFUSED`, it tries `::1`. `ECONNREFUSED` or `EADDRNOTAVAIL` of the second address gives `failure("no_listener", "no_listener: No program answers on port <port>.")`.
3. Each address has the limit `CONNECT_TIME_LIMIT_MS = 5000 // addition to the specification: below the 15 seconds of tcp.open`, measured with `clock.after`. At the limit, destroy the socket and give `unknown("timeout", "Port <port> gave no answer in 5 seconds.")`. Each other error gives `unknown("connection_lost", <text of the error>)`.
4. In `src/supervisor/forward.ts`, call `connectToWorkspacePort` in the handler of `tcp.open` in the place of the direct connect to `127.0.0.1`. A `failure` and an `unknown` become the error response with the message as its text. The text thus starts with `no_listener:` if no program answers.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-15: a server on ::1 only is reached` | `src/supervisor/ports/connect-local.test.ts` | A server of the test that sends each byte back listens on `::1` only. The result is `success`, and the socket gets `ping` back after it sent `ping`. |
| `PRT-15: 127.0.0.1 is tried first` | same | Two servers have the same number: the one on `127.0.0.1` sends `four`, the one on `::1` sends `six`. The socket gets `four`, and the second server counts 0 connections. |
| `PRT-15: a port without a program gives no_listener` | same | The number comes from a server that the test opened and closed. The result is `failure` with the reason `no_listener` and the message `no_listener: No program answers on port <port>.` |
| `PRT-15: a server on ::1 in the workspace answers through a forward` | `tests/e2e/ports.test.ts` | `startWebServer` with port 3001, the address `::1` and the text `six`. `GET /who` through `openForwardListener(0, workspaceChannelMaker(await targetController(target), workspace.id, 3001))` at `127.0.0.1` gives 200 and `six`. |

**Acceptance**

```sh
bun test src/supervisor/ports/connect-local.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The supervisor has one function that connects to a workspace port.
- [ ] The function connects to no other address than the two loopback addresses.

### M6-S1-T03 Read the listening ports in the supervisor

- Size: medium
- Depends on: M6-S1-T01
- Implements: PRT-2, PRT-3, PRT-4, PRT-5
- Read: docs/specs/workspaces/ports.md section 4.1
- Files: create `src/shared/ports.ts`; create `src/supervisor/ports/listening-ports.ts`; create `src/supervisor/ports/listening-ports.test.ts`
- Gives:
  - `WorkspacePort` in `src/shared/ports.ts`: `type WorkspacePort = { port: number; address: "loopback" | "all" | "other"; program?: string }`
  - `readListeningPorts` in `src/supervisor/ports/listening-ports.ts`: `readListeningPorts(procRoot: string, hiddenPorts: ReadonlySet<number>): Promise<Outcome<WorkspacePort[], "not_readable">>`
- Uses: none

**Goal.** The supervisor knows each listening TCP port of the workspace with its program name, or knows that the list is not known.

**Steps**
1. In `src/shared/ports.ts`, export the zod schema `workspacePortSchema` (`port` is an integer from 1 to 65535, `program` a text of at most 64 characters) and its type `WorkspacePort`. In `listening-ports.ts`, export `parseSocketTable(text: string, family: 4 | 6): Outcome<{ address: string; port: number; inode: number }[], "bad_table">`. It is pure.
2. `parseSocketTable` drops the header line and keeps the rows whose column `st` is `0A`. A row without 10 columns or with a part that is not hexadecimal gives `failure("bad_table", ...)`. The address is hexadecimal, in groups of 4 bytes with the lowest byte first. The port is hexadecimal after the colon. The inode is column 10.
3. Export `readListeningPorts`. It reads `<procRoot>/net/tcp` and `<procRoot>/net/tcp6`. An absent `tcp6` (`ENOENT`) is a workspace without IPv6. Each other read error, and a `failure` of `parseSocketTable`, gives `failure("not_readable", "The list of ports is not readable: <cause>")` and never an empty list (PRT-4).
4. Remove port 2375, each port of `hiddenPorts` (the device ports) and each row with the address `127.0.0.11` (PRT-3).
5. Find the process of each inode: a link `<procRoot>/<pid>/fd/<n>` with the target `socket:[<inode>]`. The program name is the first line of `<procRoot>/<pid>/comm`. If no process has a readable link, omit `program` (PRT-5).
6. Give one entry for each port number, sorted by number. If one number has more than one address, use `all` before `other` before `loopback`. `0.0.0.0` and `::` are `all`. `127.0.0.0/8` and `::1` are `loopback`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-2: each port has a number, an address type and a program name` | `src/supervisor/ports/listening-ports.test.ts` | A child process of the test (`bun -e` with a server on `127.0.0.1`) is in the list of `/proc` with its number, `loopback` and the name `bun`. |
| `PRT-2: the table of IPv4 and IPv6 is read` | same | The IPv4 text has `0100007F:0BB8` and `00000000:1538`, and the IPv6 text has `00000000000000000000000001000000:0BB9`. The entries are 3000 `loopback`, 3001 `loopback` and 5432 `all`. A row with the state `01` is absent. |
| `PRT-3: the ports of Mindhead and the engine are not in the list` | same | A `procRoot` in a temporary directory has the ports 2375, 2217, 3000 and one on `127.0.0.11`. With `hiddenPorts` `new Set([2217])`, the list has only 3000. |
| `PRT-4: an unreadable table is not an empty list` | same | A `procRoot` without `net/tcp` gives `failure` `not_readable`. A `net/tcp` with the row `0: zz` gives the same. |
| `PRT-5: a port without a readable process has no name` | same | The inode has no process below `procRoot`. The entry has the port and no `program`. |

**Acceptance**

```sh
bun test src/supervisor/ports/listening-ports.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `[]` is a result only after the two files were read.
- [ ] The file has no dependency on the link.

**Out of scope.** The event to the controller (T05).

**Common mistakes.** `comm` can end in a newline and can contain control characters. Remove only the newline here. The reader of the text removes the others (PRT-6).

### M6-S1-T04 Send the ports from the supervisor

- Size: medium
- Depends on: M6-S1-T03
- Implements: PRT-1
- Secondary: PRT-4
- Read: docs/specs/interfaces/link-messages.md section 4 "Ports and devices", and requirement LNK-23
- Files: change `src/shared/ports.ts`; create `src/supervisor/ports/port-watch.ts`; create `src/supervisor/ports/port-watch.test.ts`; change `src/supervisor/status.ts`; change `src/supervisor/status.test.ts`; change `src/supervisor/main.ts`
- Gives:
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }`
  - `applyPortsChange` in `src/shared/ports.ts`: `applyPortsChange(present: Map<string, unknown>, change: { full: boolean; set: Record<string, unknown>; removed: string[] }): Outcome<{ values: Map<string, unknown>; view: PortsView }, "bad_event">`
  - `watchPorts` in `src/supervisor/ports/port-watch.ts`: `watchPorts(read: () => Promise<Outcome<WorkspacePort[], string>>, clock: Clock, publish: (values: Map<string, unknown>) => void): { stop(): void; values(): Map<string, unknown> }`
  - `portsPart` in `src/supervisor/ports/port-watch.ts`: `portsPart(deps: { clock: Clock; read(): Promise<Outcome<WorkspacePort[], string>> }): SupervisorPart`
- Uses:
  - `WorkspacePort` in `src/shared/ports.ts`: `type WorkspacePort = { port: number; address: "loopback" | "all" | "other"; program?: string }` (M6-S1-T03)
  - `readListeningPorts` in `src/supervisor/ports/listening-ports.ts`: `readListeningPorts(procRoot: string, hiddenPorts: ReadonlySet<number>): Promise<Outcome<WorkspacePort[], "not_readable">>` (M6-S1-T03)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void; onStart?(events: StateEvents): void }` (M2-S6-T08)
  - `SupervisorStatus` in `src/supervisor/status.ts`: `class SupervisorStatus implements SupervisorPart { constructor(deps: { clock: Clock; terminals(): TerminalDetails[]; readPorts(): Promise<Outcome<number[], string>> }); terminalsChanged(): void; start(): void; stop(): void }` (M2-S6-T08)

**Goal.** The supervisor tells the controller of a changed port list at most one second after the change.

**Steps**
1. The event `ports` carries a map of texts to values. A known list has the entry `list: "known"` and one entry for each port, with the number as its key and a `WorkspacePort` as its value. A list that is not known has only the entry `list: <cause>`.
2. In `src/shared/ports.ts`, export `PortsView` and the pure function `applyPortsChange`. With `full` it starts with an empty map, else with `present`. It applies `set` and `removed`, checks each port with `workspacePortSchema`, and gives the new map with its view, sorted by number. A value that does not fit gives `failure("bad_event", ...)`.
3. In `port-watch.ts`, export `watchPorts`. It reads immediately and then each `PORT_READ_INTERVAL_MS = 1000 // PRT-1` after the end of the read before, and calls `publish` with the values of the first step after each read.
4. In the same file, export `portsPart`. `onStart(events)` starts `watchPorts` with `(values) => events.publish("ports", values)`. `StateEvents.publish` sends only the differences (LNK-23). `hello()` gives the field `ports` as `Object.fromEntries(watch.values())`.
5. In `status.ts`, remove the function `readPorts` from the constructor of `SupervisorStatus`, and its read of the ports each 2 seconds. Remove the function that parsed the port table, and its test `CMP-7: the port table gives the listeners` from `status.test.ts`. In the test `CMP-7: only a change gives an event`, use a new terminal in the place of the new port.
6. In `main.ts`, add `portsPart` to the `parts` of the supervisor, with `read` as `() => readListeningPorts("/proc", hiddenPorts)`. `hiddenPorts` is an empty `Set` until M6-S2 fills it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-1: a new port is sent after at most one interval` | `src/supervisor/ports/port-watch.test.ts` | With `TestClock` and `portsPart` whose `onStart` gets a `StateEvents` with a `send` that records: a port 3000 appears after the first read. After `advance(1000)`, one event `ports` has `changes.set` with only the key `3000`. A further `advance(1000)` without a change sends no event. |
| `PRT-4: a failed read sends not known` | same | A read that gives `failure("x", "no table")` publishes the one entry `list: "no table"`, and `applyPortsChange` of this change gives the view `{ known: false, cause: "no table" }`. The next good read with the ports 3000 and 5432 sends the three keys `list`, `3000` and `5432`. |

**Acceptance**

```sh
bun test src/supervisor/ports/port-watch.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PORT_READ_INTERVAL_MS` has its requirement in a comment.
- [ ] The answer to `hello` contains the present values, so that a new link starts with a full list.
- [ ] No code of the supervisor reads `/proc/net/tcp` except `listening-ports.ts`.

**Out of scope.** The use of the event in the controller (T05).

**Common mistakes.** Do not send the full list each second. LNK-23 permits only changes.

### M6-S1-T05 Keep the port list in the controller

- Size: medium
- Depends on: M6-S1-T01, M6-S1-T04
- Implements: PRT-3, PRT-4
- Secondary: PRT-1
- Read: docs/specs/workspaces/ports.md section 4.1
- Files: create `src/controller/ports/port-list.ts`; create `src/controller/ports/port-list.test.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/api/state.ts`; change `src/controller/transport/workspace-status.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `PortList` in `src/controller/ports/port-list.ts`: `interface PortList { apply(event: { workspaceId: string; full: boolean; set: Record<string, unknown>; removed: string[] }): Outcome<true, "bad_event">; linkDown(workspaceId: string, cause: string): void; read(workspaceId: string): PortsView; onChange(run: (workspaceId: string) => void): () => void }`
  - `Controller.portList` in `src/controller/components/start-controller.ts`: `portList: PortList // a member of Controller`
  - `Workspace.ports` in `src/shared/api/state.ts`: `ports: PortsView // a field of the Workspace object of the state, an addition to table 16`
- Uses:
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `applyPortsChange` in `src/shared/ports.ts`: `applyPortsChange(present: Map<string, unknown>, change: { full: boolean; set: Record<string, unknown>; removed: string[] }): Outcome<{ values: Map<string, unknown>; view: PortsView }, "bad_event">` (M6-S1-T04)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `onLinkStatus` in `src/controller/lifecycle/control.ts`: `onLinkStatus(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, status: LinkStatus) => void): () => void` (M2-S8-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `src/testing/nested-rootfs.sh`: `sh src/testing/nested-rootfs.sh <directory>` (M2-S10-T11)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]>; agent(): Found<AgentStatus & { receivedAt: number }> }` (M3-S3-T08b)

**Goal.** The state shows the workspace ports of each workspace less than 3 seconds after a program starts to listen.

**Steps**
1. In `port-list.ts`, export `PortList` and `createPortList(): PortList`. `apply` keeps one map for each workspace and changes it with `applyPortsChange`. A `failure` changes nothing.
2. Before the first event, `read` gives `{ known: false, cause: "The workspace did not send its ports yet." }`. After `linkDown`, it gives `{ known: false, cause }` until the next event with `full: true`. Each change of the view calls the listeners of `onChange`.
3. In `start-controller.ts`, make the member `portList` of `Controller`. Each call of `onStateEvent(controller, "ports", ...)` calls `apply` with `full: false` and the changes. The status `open` of `onLinkStatus` calls `apply` with `full: true`, `removed: []` and the field `ports` of its `hello` as `set`. Log a `bad_event` with the level `warn` and without its text.
4. Each other status of `onLinkStatus` calls `linkDown` with its cause, or `The link of the workspace is down.` without a cause. A `hello` whose `ports` is no object calls `linkDown` with `The workspace did not send its ports yet.`
5. In `src/shared/api/state.ts`, add the optional field `ports` with the schema of `PortsView` to the schema of `Workspace` (addition to the specification: table 16 has no field for the ports). In `src/controller/server-interface/state.ts`, let the reader `workspace` of `STATE_READERS` put `controller.portList.read(id)` into it. `program` is an outside field of the definition with the source `agent`.
6. In `workspace-status.ts`, take a port from each item name that is a number from 1 to 65535, with each value, also from the object in the field `ports` of `hello`. An item `list` with a text other than `known` makes `ports()` not found.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-4: a list before the first event is not known` | `src/controller/ports/port-list.test.ts` | `read("w1")` has `known: false` before the first event. After an event with `full: true` and port 3000 it has `known: true`. After `linkDown("w1", "no answer")` it is `{ known: false, cause: "no answer" }`. |
| `PRT-4: a damaged event changes nothing` | same | After a full event with the port 3000, an event with the key `70000` gives `failure` with `bad_event`, and `read` still has exactly the port 3000. |
| `PRT-1 PRT-3: the state shows each port in less than 3 seconds` | `tests/e2e/ports.test.ts` | The object `workspace` of the method `state` of `workspace.client` has 3000, 3001 and 3002 in `ports` less than 3000 ms after each start, and never 2375. `startWebServer` runs on `127.0.0.1:3000` and on `::1` at 3001, and `runPrompt` runs `docker run -d -p 3002:80 mindhead-test/root sleep 600`. The test makes this image with `src/testing/nested-rootfs.sh`, as `tests/e2e/nested-engine.test.ts` does. `beforeAll` started the controller with `targetController(target)`. |

**Acceptance**

```sh
bun test src/controller/ports/port-list.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The workspace object says `known: false` with a cause when the link is down.
- [ ] No caller can read the ports without a look at the three results.

**Common mistakes.** An empty list and a list that is not known are different: never write `ports: []` for a link that is down.

### M6-S1-T06 Select a free local port

- Size: small
- Depends on: M6-S1-T01
- Implements: PRT-17, PRT-18, PRT-23
- Read: docs/specs/workspaces/ports.md section 4.5 with table 1
- Files: create `src/controller/ports/local-port.ts`; create `src/controller/ports/local-port.test.ts`
- Gives:
  - `candidateLocalPorts` in `src/controller/ports/local-port.ts`: `candidateLocalPorts(workspacePort: number, earlier?: number): number[]`
  - `openAtFreePort` in `src/controller/ports/local-port.ts`: `openAtFreePort(candidates: number[], connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>`
  - `openAtExactPort` in `src/controller/ports/local-port.ts`: `openAtExactPort(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>`
- Uses:
  - `openForwardListener` in `src/controller/ports/forward-listener.ts`: `openForwardListener(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T01)
  - `ForwardListener` in `src/controller/ports/forward-listener.ts`: `type ForwardListener = { localPort: number; addresses: string[]; breakConnections(): void; close(): void }` (M6-S1-T01)
  - `ListenFunction` in `src/controller/ports/forward-listener.ts`: `type ListenFunction = (server: Server, port: number, address: "127.0.0.1" | "::1") => Promise<Outcome<number, ListenFailure | "no_address">>` (M6-S1-T01)
  - `ListenFailure` in `src/controller/ports/forward-listener.ts`: `type ListenFailure = "port_in_use" | "no_permission" | "listen_failed"` (M6-S1-T01)
  - `ConnectToWorkspace` in `src/controller/ports/workspace-channel.ts`: `type ConnectToWorkspace = () => Promise<Outcome<WorkspaceChannel, "no_listener" | "refused">>` (M6-S1-T01)

**Goal.** One function opens a forward at the first free number of table 1, or at the exact number that a person requests.

**Steps**
1. Export `candidateLocalPorts`. It gives the earlier number if there is one, the workspace port, then the workspace port plus 10000, 20000, 30000, 40000 and 50000 if the sum is not above 65535, then 0. 0 means a number of the operating system. No number occurs two times.
2. Export `openAtFreePort`. It calls `openForwardListener(candidate, connect, listen)` for each candidate and continues after `port_in_use` and after `no_permission`. `listen_failed` ends the loop with that failure. After the last candidate it gives the last failure.
3. For the candidate 0, try a maximum of `SYSTEM_PORT_TRIES = 10` times (addition to the specification), because the number can be free on one loopback address only.
4. Export `openAtExactPort`. It makes one try and selects no other number.
5. For `no_permission` of an exact number below 1024, the message is: `Port <n> needs an administrator permission on this machine. Next step: request a local port of 1024 or higher.` (PRT-23).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-17: the candidates are those of table 1` | `src/controller/ports/local-port.test.ts` | `candidateLocalPorts(3000)` is `[3000, 13000, 23000, 33000, 43000, 53000, 0]`. `candidateLocalPorts(60000)` is `[60000, 0]`. `candidateLocalPorts(3000, 4000)` starts with 4000 and then 3000. `candidateLocalPorts(3000, 3000)` has 3000 one time. |
| `PRT-17: three workspaces with one number get three local ports` | same | The test searches a number `p` from 20000 to 29999 for which `p`, `p + 10000` and `p + 20000` are free. Three calls of `openAtFreePort(candidateLocalPorts(p), connect)` give `localPort` `p`, `p + 10000` and `p + 20000`. |
| `PRT-18: a number that is used on ::1 is not free` | same | A server of the test holds `::1` at `p`. The result has `localPort` `p + 10000`, and a connection to `127.0.0.1:p` gets `ECONNREFUSED`. |
| `PRT-23: a refused low port names the permission` | same | With a `listen` that gives `failure("no_permission", "EACCES")`, `openAtExactPort(80, connect, listen)` gives `failure` with `no_permission` and the message of step 5 with the number 80. `listen` was called 1 time. |

**Acceptance**

```sh
bun test src/controller/ports/local-port.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions bind the number to examine it. No function reads a list of used numbers.
- [ ] `openAtExactPort` never opens a different number.

**Common mistakes.** Do not close a test listener and open the real one after it. Another program can take the number between the two. Keep the listener that opened.

### M6-S1-T07 Store forwards and open them for a person

- Size: medium
- Depends on: M6-S1-T05, M6-S1-T06
- Implements: PRT-7, PRT-10, PRT-25
- Read: docs/specs/workspaces/ports.md section 4.4; docs/specs/interfaces/data-model.md table 3 row "Forward"
- Files: create `src/controller/ports/forwards.ts`; create `src/controller/ports/forwards.test.ts`; change `src/shared/ports.ts`
- Gives:
  - `ForwardState` in `src/shared/ports.ts`: `type ForwardState = { workspaceId: string; port: number; localPort: number; condition: "open" | "closed" | "failed"; cause?: string }`
  - `MovedForward` in `src/shared/ports.ts`: `type MovedForward = { workspaceId: string; port: number; localPort: number }`
  - `OpenForward` in `src/controller/ports/forwards.ts`: `type OpenForward = { workspaceId: string; port: number; localPort?: number; by: "person" | "project_list" }`
  - `ForwardRefusal` in `src/controller/ports/forwards.ts`: `type ForwardRefusal = ListenFailure | "state_not_permitted" | "not_known" | "not_saved"`
  - `Forwards` in `src/controller/ports/forwards.ts`: `interface Forwards { open(request: OpenForward): Promise<Outcome<{ localPort: number; moved?: MovedForward }, ForwardRefusal>>; close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true, "not_saved">>; list(): ForwardState[]; onChange(run: () => void): () => void }`
  - `ForwardsDeps` in `src/controller/ports/forwards.ts`: `type ForwardsDeps = { store: Store; channel(workspaceId: string, port: number): ConnectToWorkspace; clock: Clock; person: PersonNotices; listen?: ListenFunction }`
  - `createForwards` in `src/controller/ports/forwards.ts`: `createForwards(deps: ForwardsDeps): Forwards`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `forwardKind` in `src/shared/records/connections.ts`: `const forwardKind: RecordKind<ForwardRecord>` (M0-S3-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `candidateLocalPorts` in `src/controller/ports/local-port.ts`: `candidateLocalPorts(workspacePort: number, earlier?: number): number[]` (M6-S1-T06)
  - `openAtFreePort` in `src/controller/ports/local-port.ts`: `openAtFreePort(candidates: number[], connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T06)
  - `ListenFunction` in `src/controller/ports/forward-listener.ts`: `type ListenFunction = (server: Server, port: number, address: "127.0.0.1" | "::1") => Promise<Outcome<number, ListenFailure | "no_address">>` (M6-S1-T01)
  - `ListenFailure` in `src/controller/ports/forward-listener.ts`: `type ListenFailure = "port_in_use" | "no_permission" | "listen_failed"` (M6-S1-T01)
  - `ConnectToWorkspace` in `src/controller/ports/workspace-channel.ts`: `type ConnectToWorkspace = () => Promise<Outcome<WorkspaceChannel, "no_listener" | "refused">>` (M6-S1-T01)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)

**Goal.** One object opens, stores and closes the forwards of all workspaces, and a workspace that does not run gets no forward.

**Steps**
1. In `src/shared/ports.ts`, export `ForwardState` and `MovedForward`, each with its zod schema (`forwardStateSchema`, `movedForwardSchema`).
2. In `forwards.ts`, export the types of `Gives` and `createForwards`. It keeps the listeners in memory and reads the records with `store.list(forwardKind)`. The key of a record is `[workspaceId, String(port)]`.
3. In `open`, read the workspace record with `workspaceKind`. An absent record gives `failure("not_known", "Mindhead does not know this workspace.")`. A stored state other than `running` gives `failure("state_not_permitted", "The workspace <name> does not run. Next step: mindhead start <name>.")` and makes no listener (PRT-10).
4. If the forward is open and the request has no `localPort` or the same one, give `success` with the present number. Else open with `openAtFreePort(candidateLocalPorts(port, <stored number>), deps.channel(workspaceId, port), deps.listen)`. M6-S1-T09 adds the exact number: until then a `localPort` gives `failure("listen_failed", "An exact local port is not available yet.")`.
5. After the listener opened, write the record with its `localPort` and `closedByPerson: false` in one `transact`. If the store does not save it, close the listener and give `failure("not_saved", <message of the store>)`. If the listener does not open, change no record.
6. `close` closes the listener. With `by: "person"` it writes `closedByPerson: true` and keeps the record with its number; with `by: "controller"` it writes nothing. `list` gives one entry for each record: `open` with a listener, `failed` with its cause after a failed open, else `closed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-7 PRT-25: a command of a person opens and stores a forward` | `src/controller/ports/forwards.test.ts` | `open` with `by: "person"` gives a `localPort` at which a connection gets `ping` back. A second `createForwards` on the same store has one entry in `list()` with the same `port` and `localPort` and the condition `closed`. |
| `PRT-10: a workspace that does not run gives an error` | same | For each of the stored states `stopped`, `creating` and `error`, `open` gives `failure` with `state_not_permitted`. `store.list(forwardKind)` stays empty, and the test function `listen` was called 0 times. |
| `PRT-25: a store that refuses the write leaves no listener` | same | The test opens the store with an object `faults`, writes a `running` workspace, and then sets `faults.failAtWrite = 1`. `open` gives `failure` with `not_saved`, and a connection to the number that `listen` got gives `ECONNREFUSED`. |

**Acceptance**

```sh
bun test src/controller/ports/forwards.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `by` has exactly two values, and none of them is an agent.
- [ ] `createForwards` reads the stored state and never the shown state: a forward for an `unreachable` workspace is permitted.
- [ ] `forwards.ts` is the only file that writes a record of the kind `forward`.

**Out of scope.** The methods of the server (M6-S1-T07b). An exact number and the move of a different forward (M6-S1-T09). The project port list (M6-S1-T10). Restarts (M6-S1-T11).

### M6-S1-T07b Answer port.open and port.close for a person only

- Size: medium
- Depends on: M6-S1-T05, M6-S1-T07
- Implements: PRT-8
- Secondary: PRT-7
- Read: docs/specs/workspaces/ports.md section 4.4; docs/specs/interfaces/server-interface.md table 23 rows `port.open` and `port.close`
- Files: create `src/controller/ports/calls.ts`; create `src/controller/ports/calls.test.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `portHandlers` in `src/controller/ports/calls.ts`: `portHandlers(controller: Controller): Map<string, Handler>`
  - `Controller.forwards` in `src/controller/components/start-controller.ts`: `forwards: Forwards // a member of Controller`
  - `port.open` in `src/controller/ports/calls.ts`: `port.open({ id: string; port: number; localPort?: number }): { localPort: number; moved?: MovedForward }`
  - `port.close` in `src/controller/ports/calls.ts`: `port.close({ id: string; port: number }): null`
- Uses:
  - `Forwards` in `src/controller/ports/forwards.ts`: `interface Forwards { open(request: OpenForward): Promise<Outcome<{ localPort: number; moved?: MovedForward }, ForwardRefusal>>; close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true, "not_saved">>; list(): ForwardState[]; onChange(run: () => void): () => void }` (M6-S1-T07)
  - `createForwards` in `src/controller/ports/forwards.ts`: `createForwards(deps: ForwardsDeps): Forwards` (M6-S1-T07)
  - `ForwardState` in `src/shared/ports.ts`: `type ForwardState = { workspaceId: string; port: number; localPort: number; condition: "open" | "closed" | "failed"; cause?: string }` (M6-S1-T07)
  - `workspaceChannelMaker` in `src/controller/ports/workspace-channel.ts`: `workspaceChannelMaker(controller: Controller, workspaceId: string, port: number): ConnectToWorkspace` (M6-S1-T01)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `personNotices` in `src/controller/supervision/person-notices.ts`: `personNotices(controller: Controller): PersonNotices` (M5-S2-T05b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A client with the server token opens and closes a forward, the state shows each forward, and a request of an agent opens nothing.

**Steps**
1. In `start-controller.ts`, make the member `forwards` of `Controller` with `createForwards`. `channel` is `(id, port) => workspaceChannelMaker(controller, id, port)`, and `person` is `personNotices(controller)`. `controller.stop()` closes each listener.
2. In `calls.ts`, export `portHandlers` with the handlers of `port.open` and `port.close`. M4-S1 defined the two methods in `METHODS` with the parameters and results of table 23. The two call `controller.forwards` with `by: "person"`.
3. Map each `ForwardRefusal` to the error code of the interface: `port_in_use` and `no_permission` to `port-in-use`, `state_not_permitted` to `state-not-permitted`, `not_known` to `object-not-known`, `not_saved` to `store-not-writable`, and `listen_failed` to `internal-error`. The message stays the cause.
4. The function `examine` of the two handlers looks into `controller.forwards.list()`. For `port.open`, an open forward of the port gives `found` with its number, else `ABSENT`. For `port.close`, a forward that is not open gives `found(null)`.
5. Add `portHandlers(controller)` to `productHandlers` in `state.ts`. Let the reader `forward` of `STATE_READERS` give each `ForwardState` with the `id` `JSON.stringify([workspaceId, port])`.
6. Add no request of a supervisor for a forward. The refusal of unknown supervisor requests (TRN-36) thus answers an agent (PRT-8).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-7: port.open gives the local port and the state has the forward` | `src/controller/ports/calls.test.ts` | A `startTestController` with a project and a `running` workspace in the store. The handler `port.open` gives `success` with a `localPort` from 1 to 65535. `STATE_READERS.forward(controller)` has one object with this number and the condition `open`. After `port.close`, the condition is `closed`. |
| `PRT-7: a refusal has the code of the interface` | same | `port.open` for the workspace of `seed()`, which is `stopped`, gives `failure` with `state-not-permitted`, and for the identifier `0000000000` it gives `object-not-known`. |
| `PRT-7 PRT-8: a listening port alone and a request of an agent open nothing` | `tests/e2e/ports.test.ts` | `startWebServer` listens on 5432. `runPrompt` of `mindhead forward 5432; echo "code $?"` has a last line that is not `code 0`. `runPrompt` of a `python3 -c` program that writes the line `{"method":"port.open","params":{"port":5432},"operationId":"<32 zeros>"}` to the Unix socket `/run/mindhead/guest.sock` and prints the answer gives a line with `"kind":"failure"`. The object `forward` of the state has 0 entries for the workspace. |

**Acceptance**

```sh
bun test src/controller/ports/calls.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `port.open` is reachable only from a client with the server token.
- [ ] `supervisorHandlers` has no new method.

**Common mistakes.** Do not map a refusal to `unknown`: the machine of the person answered, and the forward did not open.

### M6-S1-T08 Add the commands ports and forward

- Size: medium
- Depends on: M6-S1-T07b
- Implements: CLI-30, PRT-6, PRT-24
- Secondary: PRT-4
- Read: docs/specs/interfaces/command-line.md table 5 rows `ports` and `forward`, and section 4 "Output"
- Files: create `src/cli/commands/ports.ts`; create `src/cli/commands/ports.test.ts`; change `src/cli/command.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `PORT_COMMANDS` in `src/cli/commands/ports.ts`: `const PORT_COMMANDS: CommandSpec[]`
  - `mindhead ports` in `src/cli/commands/ports.ts`: `mindhead ports [workspace]`
  - `mindhead forward` in `src/cli/commands/ports.ts`: `mindhead forward <workspace> [port[:local port]] [--off]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `port.open` in `src/controller/ports/calls.ts`: `port.open({ id: string; port: number; localPort?: number }): { localPort: number; moved?: MovedForward }` (M6-S1-T07b)
  - `port.close` in `src/controller/ports/calls.ts`: `port.close({ id: string; port: number }): null` (M6-S1-T07b)
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `ForwardState` in `src/shared/ports.ts`: `type ForwardState = { workspaceId: string; port: number; localPort: number; condition: "open" | "closed" | "failed"; cause?: string }` (M6-S1-T07)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** A person lists the workspace ports and the forwards, and opens or closes a forward, from the command line.

**Steps**
1. In `src/cli/commands/ports.ts`, export `PORT_COMMANDS` with `ports` and `forward`, and add it to `COMMANDS` in `src/cli/command.ts`. The two get the client with `connectToServer`, call `state`, and find the workspace with `selectWorkspace`.
2. Export the pure function `portRows(objects: StateObjects, workspaceId?: string)`. Each row has the fields `workspaceId`, `workspace`, `port`, `program`, `address`, `localPort`, `condition` and `cause`. A port without a forward has no `localPort`. A forward whose port does not listen has a row too.
3. `mindhead ports` prints `table(["WORKSPACE", "PORT", "PROGRAM", "ADDRESS", "FORWARD"], rows)`. `FORWARD` is `http://localhost:<local port>` for the condition `open`, with ` (<cause>)` after it if there is a cause; `-` without a forward; and `<condition>: <cause>` for each other one. With `--json`, `data` is the list of rows.
4. For a workspace with `ports.known: false`, print one row with `not known` in `PORT` and the cause in `PROGRAM`. Print `PROGRAM` with `inlineOutside`, and `-` for a port without a name (PRT-6).
5. `mindhead forward <workspace> <port>[:<local port>]` calls `port.open` and prints `Port <port> of <workspace> is at http://localhost:<local port>.` With `--off` it calls `port.close` and prints `Port <port> of <workspace> is closed.`
6. Without a port, `forward` does the same for each workspace port of the list and prints one line for each. The exit code is that of the worst result: 2 before 1 before 0. If the list is not known, it opens nothing, prints the cause and gives the exit code 2.
7. In `validate`, refuse a port outside 1 to 65535 with `The port must be a number from 1 to 65535.`, and a second colon or a local port together with `--off` with `Use <port> or <port>:<local port>.` (CLI-6).
8. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-6: a control character of a program name is not in the output` | `src/cli/commands/ports.test.ts` | The program name is `vi\u001b[31mte\u0007`. The printed row has no U+001B and no U+0007, and contains `vi^[[31mte^G`. A port without a name has `-` in `PROGRAM`. |
| `PRT-4: a list that is not known has the words not known` | same | A workspace with `ports` `{ known: false, cause: "no answer" }` gives one row with `not known` in `PORT` and `no answer` in `PROGRAM`. |
| `PRT-24: the addresses of three forwards are in the table` | same | Three forwards with the local ports 3000, 13000 and 23000 give three rows that end in `http://localhost:3000`, `http://localhost:13000` and `http://localhost:23000`. |
| `CLI-30: forward opens and closes the exact port` | `tests/e2e/ports.test.ts` | `startWebServer` listens on 3000 with the text `one`. `runCli(["forward", name, "3000"], { home: target.home })` has the exit code 0 and prints `Port 3000 of <name> is at http://localhost:<n>.` `GET /who` at `<n>` gives `one`, and `runCli(["ports", name], { home: target.home })` contains `http://localhost:<n>`. After `runCli(["forward", name, "3000", "--off"], { home: target.home })`, a connection to `<n>` gets `ECONNREFUSED`. |

**Acceptance**

```sh
bun test src/cli/commands/ports.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `mindhead help ports` and `mindhead help forward` print the syntax without a server.
- [ ] No command prints an empty table for a list that is not known.

**Out of scope.** The number that the person requests (M6-S1-T09b). The message that each local program can connect to a forward (THR-35, M6-S7).

### M6-S1-T09 Give a person an exact local port

- Size: small
- Depends on: M6-S1-T07b
- Implements: PRT-20, PRT-21, PRT-22
- Read: docs/specs/workspaces/ports.md section 4.5, the two paragraphs after table 1
- Files: change `src/controller/ports/forwards.ts`; create `src/controller/ports/exact-port.test.ts`
- Gives: none
- Uses:
  - `Forwards` in `src/controller/ports/forwards.ts`: `interface Forwards { open(request: OpenForward): Promise<Outcome<{ localPort: number; moved?: MovedForward }, ForwardRefusal>>; close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true, "not_saved">>; list(): ForwardState[]; onChange(run: () => void): () => void }` (M6-S1-T07)
  - `createForwards` in `src/controller/ports/forwards.ts`: `createForwards(deps: ForwardsDeps): Forwards` (M6-S1-T07)
  - `ForwardsDeps` in `src/controller/ports/forwards.ts`: `type ForwardsDeps = { store: Store; channel(workspaceId: string, port: number): ConnectToWorkspace; clock: Clock; person: PersonNotices; listen?: ListenFunction }` (M6-S1-T07)
  - `MovedForward` in `src/shared/ports.ts`: `type MovedForward = { workspaceId: string; port: number; localPort: number }` (M6-S1-T07)
  - `openAtExactPort` in `src/controller/ports/local-port.ts`: `openAtExactPort(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T06)
  - `openAtFreePort` in `src/controller/ports/local-port.ts`: `openAtFreePort(candidates: number[], connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T06)
  - `candidateLocalPorts` in `src/controller/ports/local-port.ts`: `candidateLocalPorts(workspacePort: number, earlier?: number): number[]` (M6-S1-T06)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)

**Goal.** A person who requests a local port gets that number, or an error that leaves the old forward in operation.

**Steps**
1. In `open` of `createForwards`, replace the failure of T07 for a `localPort`. If no forward of Mindhead has the number, open the new listener with `openAtExactPort` first. Close the old listener of the same workspace port only after the new one is open. Thus a failure keeps the old address and the old record (PRT-20).
2. The failure `port_in_use` has the text `A different program uses port <n> on this machine. The earlier address http://localhost:<old> stays.`, without the second sentence if there was no forward.
3. If a forward of a different workspace port has the number, close its listener, open the requested forward at the number, then open the other forward with `openAtFreePort`. Its candidates are those of `candidateLocalPorts(<its port>)` without the requested number (PRT-21).
4. If the requested forward does not open in that case, open the other forward at its old number again and give the failure. Write the two records in one `transact`.
5. Return `moved` for the other forward, and call `person.tell` with the key `forward-moved:<workspaceId>:<port>`, `what` `Port <port> of <workspace> moved to http://localhost:<local port>.`, `cause` `A person requested the local port <n> for a different forward.` and `nextStep` `Use the new address.` (PRT-22). The next `open` or `close` of that forward by a person calls `person.end` with the key.
6. If the other forward cannot open again, keep its record, give it the condition `failed` with the message of the listener as its cause, and still return `success` for the requested forward.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-20: a number of a different program keeps the old forward` | `src/controller/ports/exact-port.test.ts` | A forward is open at `a`. A server of the test holds `b`. `open` with `localPort: b` gives `failure` with `port_in_use` and the text of step 2 with `b` and `a`. A connection to `a` gets `ping` back, and the record has `localPort` `a`. |
| `PRT-21: a number of a different forward moves that forward` | same | The workspaces `w1` and `w2` have forwards of port `p` at `p` and `p + 10000`. `open` for `w2` with `localPort: p` gives `p`. The forward of `w1` is in `list()` with `p + 10000`, and connections to the two numbers reach the channel of the correct workspace. |
| `PRT-22: the person learns the new address of the moved forward` | same | In the same case, the result has `moved` `{ workspaceId: "w1", port: p, localPort: p + 10000 }`, and `person.tell` got one notice whose `what` is the text of step 5 with the name of `w1` and `http://localhost:<p + 10000>`. |
| `PRT-21: a forward that cannot move is shown as failed` | same | With a `listen` that gives `listen_failed` for each number after the third call, `open` for `w2` gives `success`. `list()` has the condition `failed` with a cause for `w1`, and a connection to `p` gets `ping` back. |

**Acceptance**

```sh
bun test src/controller/ports/exact-port.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] At no time does a failed request leave the workspace without its earlier forward.
- [ ] The two records change in one transaction.

**Out of scope.** The output of the command line (M6-S1-T09b).

### M6-S1-T09b Request an exact local port with the command

- Size: small
- Depends on: M6-S1-T08, M6-S1-T09
- Implements: none
- Secondary: CLI-30, PRT-20, PRT-22
- Read: docs/specs/interfaces/command-line.md table 5 row `forward`; docs/specs/workspaces/ports.md section 4.5, the two paragraphs after table 1
- Files: change `src/cli/commands/ports.ts`; change `src/cli/commands/ports.test.ts`; change `tests/e2e/ports.test.ts`
- Gives: none
- Uses:
  - `PORT_COMMANDS` in `src/cli/commands/ports.ts`: `const PORT_COMMANDS: CommandSpec[]` (M6-S1-T08)
  - `port.open` in `src/controller/ports/calls.ts`: `port.open({ id: string; port: number; localPort?: number }): { localPort: number; moved?: MovedForward }` (M6-S1-T07b)
  - `MovedForward` in `src/shared/ports.ts`: `type MovedForward = { workspaceId: string; port: number; localPort: number }` (M6-S1-T07)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** `mindhead forward <workspace> <port>:<local port>` gives the exact address, and tells the new address of a forward that moved.

**Steps**
1. Export the pure function `forwardText(names: Map<string, string>, port: number, workspaceId: string, result: { localPort: number; moved?: MovedForward }): string`. Its first line is the line of T08.
2. With `moved`, add the second line `Port <port> of <workspace> moved to http://localhost:<local port>.` with the values of `moved`. A workspace that the map does not have is written with its identifier.
3. Use the function in the `run` of `forward`. The local port of the argument goes into the parameter `localPort` of `port.open`.
4. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-22: the output has the new address of the moved forward` | `src/cli/commands/ports.test.ts` | For `shop` with port 3000 and `moved` `{ workspaceId: "b2", port: 3000, localPort: 13000 }` of the workspace `blog`, the text has exactly two lines: `Port 3000 of shop is at http://localhost:3000.` and `Port 3000 of blog moved to http://localhost:13000.` |
| `CLI-30 PRT-20: an exact local port is used or refused` | `tests/e2e/ports.test.ts` | `startWebServer` listens on 3000 with the text `one`, and `b` is a free number. `runCli(["forward", name, "3000:<b>"], { home: target.home })` has the exit code 0 and `GET /who` at `b` gives `one`. A server of the test holds `c`. `runCli(["forward", name, "3000:<c>"], { home: target.home })` has the exit code 1, its `stderr` contains `A different program uses port <c>`, and `GET /who` at `b` still gives `one`. |

**Acceptance**

```sh
bun test src/cli/commands/ports.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `6 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The command makes no decision about a number: the controller selects it.
- [ ] `forwardText` has no second form in a different file.

### M6-S1-T10 Open the ports of the project port list

- Size: medium
- Depends on: M6-S1-T07b, M6-S1-T08
- Implements: PRT-9, PRT-29
- Read: docs/specs/workspaces/ports.md sections 4.4 and 4.6
- Files: create `src/controller/ports/project-ports.ts`; create `src/controller/ports/project-ports.test.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `startProjectPorts` in `src/controller/ports/project-ports.ts`: `startProjectPorts(deps: { store: Store; portList: PortList; forwards: Forwards; person: PersonNotices }): () => void`
- Uses:
  - `PortList` in `src/controller/ports/port-list.ts`: `interface PortList { apply(event: { workspaceId: string; full: boolean; set: Record<string, unknown>; removed: string[] }): Outcome<true, "bad_event">; linkDown(workspaceId: string, cause: string): void; read(workspaceId: string): PortsView; onChange(run: (workspaceId: string) => void): () => void }` (M6-S1-T05)
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `Forwards` in `src/controller/ports/forwards.ts`: `interface Forwards { open(request: OpenForward): Promise<Outcome<{ localPort: number; moved?: MovedForward }, ForwardRefusal>>; close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true, "not_saved">>; list(): ForwardState[]; onChange(run: () => void): () => void }` (M6-S1-T07)
  - `ForwardState` in `src/shared/ports.ts`: `type ForwardState = { workspaceId: string; port: number; localPort: number; condition: "open" | "closed" | "failed"; cause?: string }` (M6-S1-T07)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `forwardKind` in `src/shared/records/connections.ts`: `const forwardKind: RecordKind<ForwardRecord>` (M0-S3-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** A forward opens without a command for a port that the person put into the project settings, unless the person closed it.

**Steps**
1. Export the pure function `portsToOpen(view: PortsView, projectPorts: number[], forwards: { port: number; closedByPerson: boolean; open: boolean }[]): number[]`. It gives each port that listens, that is in `projectPorts`, and that has no forward with `closedByPerson: true` or `open: true`. A view with `known: false` gives `[]`.
2. Export `startProjectPorts`. At each call of `portList.onChange`, it reads the workspace record and the project record, and calls `forwards.open` with `by: "project_list"` for each result of `portsToOpen`. The list is `settings.ports` of the project record, or `[]`. The function that it returns removes the listener.
3. A `failure` or an `unknown` of one port calls `person.tell` with the key `forward-failed:<workspaceId>:<port>`, `what` `The forward of port <port> of <workspace> did not open.`, `cause` the message, and `nextStep` `Run "mindhead forward <workspace> <port>:<local port>" with a free local port.` The other ports continue. The next success of this port calls `person.end`.
4. Call `startProjectPorts` in `startController` after the member `forwards`, and its result in `controller.stop()`.
5. Leave the forward and its record as they are when the program ends. A connection then breaks with a cause (T12).
6. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-9: a port of the project list opens when a program listens` | `src/controller/ports/project-ports.test.ts` | With `settings.ports` `[3000]`, a list with 3000 and 4000 calls `forwards.open` one time, with port 3000 and `by: "project_list"`. |
| `PRT-29: a forward that a person closed stays closed` | same | After `forwards.close(id, 3000, "person")`, a list without 3000 and then one with 3000 gives 0 calls of `open`. After `forwards.open` with `by: "person"`, `list()` has the condition `open`. |
| `PRT-9: a list that is not known opens nothing` | same | The view `{ known: false, cause: "x" }` gives 0 calls of `open` and 0 calls of `close`. |
| `PRT-9 PRT-29: the project port list opens a forward of a real workspace` | `tests/e2e/ports.test.ts` | After `runCli(["project", "set", projectId, "--ports", "3100"], { home: target.home })` with the `projectId` of `workspace.workspace()` and `startWebServer` on 3100, the state has an open forward of 3100 in less than 5 seconds, and `GET /who` answers. After `runCli(["forward", name, "3100", "--off"], { home: target.home })`, the end of the server and a new start, the forward has the condition `closed` 5 seconds after the port is in the list again. |

**Acceptance**

```sh
bun test src/controller/ports/project-ports.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `7 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `portsToOpen` reads no state by itself.
- [ ] The project port list is the only automatic cause of an open.

### M6-S1-T11 Keep and end forwards with their workspace

- Size: medium
- Depends on: M6-S1-T09b, M6-S1-T10
- Implements: PRT-26, PRT-27, PRT-28, PRT-30, PRT-34
- Read: docs/specs/workspaces/ports.md section 4.6
- Files: create `src/controller/ports/forward-restore.ts`; create `src/controller/ports/forward-restore.test.ts`; change `src/controller/lifecycle/transitions.ts`; change `src/controller/lifecycle/marks.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `onStoredState` in `src/controller/lifecycle/transitions.ts`: `onStoredState(store: Store, listener: (workspaceId: string, change: StoredState | "archived") => void): () => void`
  - `startForwardRestore` in `src/controller/ports/forward-restore.ts`: `startForwardRestore(deps: { store: Store; forwards: Forwards; person: PersonNotices }): Promise<() => void>`
- Uses:
  - `Forwards` in `src/controller/ports/forwards.ts`: `interface Forwards { open(request: OpenForward): Promise<Outcome<{ localPort: number; moved?: MovedForward }, ForwardRefusal>>; close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true, "not_saved">>; list(): ForwardState[]; onChange(run: () => void): () => void }` (M6-S1-T07)
  - `createForwards` in `src/controller/ports/forwards.ts`: `createForwards(deps: ForwardsDeps): Forwards` (M6-S1-T07)
  - `forwardKind` in `src/shared/records/connections.ts`: `const forwardKind: RecordKind<ForwardRecord>` (M0-S3-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "adopted" | "not_permitted" | "not_saved">>` (M2-S8-T09)
  - `archiveWorkspace` in `src/controller/lifecycle/marks.ts`: `archiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ archived: true; stopped: Outcome<true> }, string>>` (M2-S7-T15)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09)
  - `startProjectPorts` in `src/controller/ports/project-ports.ts`: `startProjectPorts(deps: { store: Store; portList: PortList; forwards: Forwards; person: PersonNotices }): () => void` (M6-S1-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `restartTarget` in `src/testing/e2e-target.ts`: `E2eTarget.restartTarget(options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<void>` (M5-S6-T09b)

**Goal.** A stored forward comes back at the same number after a restart of the workspace or the controller, and goes away with its workspace.

**Steps**
1. In `transitions.ts`, export `onStoredState`. It keeps the listeners for each `Store` object. `changeState` calls those of `deps.store` after a transaction that saved the new state, and not after `failure`. In `marks.ts`, `archiveWorkspace` calls them with `archived` after it saved the mark.
2. In `forward-restore.ts`, export `restoreForwards(deps, workspaceId: string): Promise<void>`. It calls `forwards.open` with `by: "project_list"` for each stored forward of the workspace with `closedByPerson: false`. `open` uses the stored number first. Do not wait for the link: the listener opens and the connections wait (PRT-31).
3. If the new number differs from the stored one, call `person.tell` with the key `forward-changed:<workspaceId>:<port>`, `what` `Port <port> of <workspace> moved from http://localhost:<old> to http://localhost:<new>.`, `cause` `A different program uses port <old> on this machine.` and `nextStep` `Use the new address, or free the port and run "mindhead forward <workspace> <port>:<old>".` (PRT-27).
4. If one forward fails, call `person.tell` with the key `forward-failed:<workspaceId>:<port>` and the message as `cause`, and continue with the next one (PRT-28). `list()` has the condition `failed` with the cause.
5. Export `startForwardRestore`. It calls `restoreForwards` for each workspace with the stored state `running` that is not archived. Then it uses `onStoredState`: `running` calls `restoreForwards`; `stopping`, `stopped`, `error`, `removing` and `archived` call `forwards.close(workspaceId, port, "controller")` for each forward of the workspace (PRT-30).
6. Call `startForwardRestore` in `start-controller.ts` after `startProjectPorts`, and its result in `controller.stop()`. The state `unreachable` is a shown state: no transition stores it, thus it closes nothing.
7. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-26: a restart of the controller opens the same number` | `src/controller/ports/forward-restore.test.ts` | Two forwards of a `running` workspace are stored at `a` and `b`. A new `createForwards` on the same store and `startForwardRestore` give `list()` with `a` and `b` and the condition `open`, and a connection to each one gets `ping` back. |
| `PRT-27: a used number gives a different one and a message` | same | A server of the test holds the stored number `a`. The forward is open at a different number `n`. `person.tell` got one notice whose `what` contains `http://localhost:<a>` and `http://localhost:<n>`. The record has `n`. |
| `PRT-28: one failed forward does not stop the others` | same | Of three stored forwards, `listen` gives `listen_failed` with the text `broken` for each number of the first. `list()` has `failed` with a cause that contains `broken` for the first, and `open` for the other two. |
| `PRT-30: a stop and the archived mark close the listeners` | same | Two `running` workspaces of `makeLifecycleBench({ workspaces: 2 })` with one forward each. `changeState(bench.deps, w1, "T7")` stores `stopping`, and `archiveWorkspace(bench.deps, w2)` archives the second one. A connection to each of the two numbers gets `ECONNREFUSED`, and `store.list(forwardKind)` still has 2 records. |
| `PRT-34: the removal deletes the records` | same | After `removeWorkspaceRecords(store, removal)` with `id: "w1"` in the removal record, `store.list(forwardKind)` has 0 records with `w1` and 1 record with `w2`. |
| `PRT-26 PRT-30: the address is the same after each restart` | `tests/e2e/ports.test.ts` | `<n>` is the local port of an open forward. After `runCli(["restart", name], { home: target.home })` and a new `startWebServer`, `GET /who` at `<n>` answers. After `target.restartTarget()`, it answers again. After `runCli(["stop", name], { home: target.home })`, a connection to `<n>` gets `ECONNREFUSED`. |

**Acceptance**

```sh
bun test src/controller/ports/forward-restore.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `8 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] A forward that a person closed does not open in a restore.
- [ ] No code path deletes a record because an open failed.
- [ ] `changeState` calls the listeners after the commit, never inside the transaction.

**Common mistakes.** Do not delete the forward records in this card: `removeWorkspaceRecords` of M0-S3 deletes them in the transaction of the workspace. A restore is no command of a person: it opens no forward with `closedByPerson: true`.

### M6-S1-T12 Break connections with a cause

- Size: medium
- Depends on: M6-S1-T11
- Implements: PRT-16, PRT-31, PRT-32, PRT-33
- Read: docs/specs/workspaces/ports.md sections 4.2 and 4.6; docs/specs/hosts/transport.md requirements TRN-44 and TRN-45
- Files: create `src/controller/ports/forward-connections.ts`; create `src/controller/ports/forward-connections.test.ts`; change `src/controller/ports/forward-listener.ts`; change `src/controller/ports/forwards.ts`; change `src/controller/ports/forwards.test.ts`; change `src/controller/ports/exact-port.test.ts`; change `src/controller/ports/forward-restore.test.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `LinkWatch` in `src/controller/ports/forward-connections.ts`: `type LinkWatch = { isUp(workspaceId: string): boolean; onUp(workspaceId: string, run: () => void): () => void; onDown(workspaceId: string, run: () => void): () => void }`
  - `connectWithWait` in `src/controller/ports/forward-connections.ts`: `connectWithWait(connect: ConnectToWorkspace, watch: LinkWatch, workspaceId: string, clock: Clock): Promise<Outcome<WorkspaceChannel, "no_listener" | "refused">>`
  - `ForwardsDeps` in `src/controller/ports/forwards.ts`: `type ForwardsDeps = { store: Store; channel(workspaceId: string, port: number): ConnectToWorkspace; clock: Clock; person: PersonNotices; links: LinkWatch; listen?: ListenFunction }`
- Uses:
  - `WorkspaceChannel` in `src/controller/ports/workspace-channel.ts`: `type WorkspaceChannel = { write(bytes: Uint8Array): void; end(): void; reset(): void; drained(): void; onData(run: (bytes: Uint8Array) => number): void; onPause(run: (paused: boolean) => void): void; onEnd(run: () => void): void; onReset(run: (cause: string) => void): void }` (M6-S1-T01)
  - `ConnectToWorkspace` in `src/controller/ports/workspace-channel.ts`: `type ConnectToWorkspace = () => Promise<Outcome<WorkspaceChannel, "no_listener" | "refused">>` (M6-S1-T01)
  - `openForwardListener` in `src/controller/ports/forward-listener.ts`: `openForwardListener(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T01)
  - `createForwards` in `src/controller/ports/forwards.ts`: `createForwards(deps: ForwardsDeps): Forwards` (M6-S1-T07)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)
  - `ListenFunction` in `src/controller/ports/forward-listener.ts`: `type ListenFunction = (server: Server, port: number, address: "127.0.0.1" | "::1") => Promise<Outcome<number, ListenFailure | "no_address">>` (M6-S1-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `onLinkStatus` in `src/controller/lifecycle/control.ts`: `onLinkStatus(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, status: LinkStatus) => void): () => void` (M2-S8-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)

**Goal.** A connection waits for a short loss of the link, and a broken connection is a reset for the program and has a cause for the person.

**Steps**
1. Export `LinkWatch` and `connectWithWait`. If `watch.isUp(workspaceId)`, call `connect` immediately. Else wait for `onUp` for `CONNECT_WAIT_MS = 10000 // PRT-32` of `clock.after`, then call `connect`. At the end of the time, give `unknown("timeout", "The link of the workspace is down.")`.
2. In `forward-listener.ts`, pause each accepted socket before `connect` and resume it after the channel is open, so that no data is read during the wait.
3. In `forwards.ts`, add `links` to `ForwardsDeps` and give `openForwardListener` the function `() => connectWithWait(deps.channel(id, port), deps.links, id, deps.clock)`.
4. At the result `no_listener`, set the cause of the forward to `No program answers on port <port> in the workspace.` and keep the condition `open`. Remove the cause after the next `success` (PRT-16).
5. At `onDown` of the workspace, call `breakConnections()` of each of its listeners and keep the listeners open (PRT-31, PRT-33). `close` of a forward calls `breakConnections()` before `close()` of the listener.
6. `breakConnections` calls `resetAndDestroy()` of each accepted socket and `reset()` of each open channel, so that a download gets a reset and not a normal end (PRT-33).
7. In `start-controller.ts`, make the `LinkWatch`: `isUp` is `true` if `openLink(controller, workspaceId)` finds a link, and `onUp` and `onDown` use `onLinkStatus`: the state `open` is up, each other state is down. The three earlier test files of `createForwards` give a `LinkWatch` whose `isUp` gives `true` and whose two other functions do nothing.
8. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-32: a connection waits for the link and then gets its answer` | `src/controller/ports/forward-connections.test.ts` | `isUp` gives `false`. A client connects and sends `ping`. After `advance(5000)` the test calls the listener of `onUp`, and the client gets `ping` back. |
| `PRT-32: a connection breaks after 10 seconds without a link` | same | After `advance(9999)` the client got no event `close` and no error. After one more `advance(1)` it gets `ECONNRESET`. |
| `PRT-16: a port without a program breaks the connection with a cause` | same | `connect` gives `failure("no_listener", ...)`. The client gets `ECONNRESET`. `list()` has the condition `open` and the cause `No program answers on port 3000 in the workspace.` After a connection with a good channel, `cause` is absent. |
| `PRT-33: the end of a forward resets a download` | same | The channel sends 1 MiB and does not end. `close` of the forward gives the client `ECONNRESET` and no event `end`. |
| `PRT-31: the listeners stay open when the link is down` | same | The test calls the listener of `onDown`. The open client gets `ECONNRESET`, and a new client connects to `127.0.0.1` and to `::1` without an error. |
| `PRT-16 PRT-33: a stopped server and a closed forward break real connections` | `tests/e2e/ports.test.ts` | `runPrompt` makes `/tmp/w3000/big` with 200 MiB. A client reads the first 1000 bytes of `GET /big`, then `runCli(["forward", name, "3000", "--off"], { home: target.home })` runs: the client gets `ECONNRESET`. After `pkill -f "http.server 3000"` in the workspace and a new forward, a connection gets `ECONNRESET`, and `runCli(["ports", name], { home: target.home })` contains `No program answers on port 3000 in the workspace.` |

**Acceptance**

```sh
bun test src/controller/ports/forward-connections.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `9 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `CONNECT_WAIT_MS` has its requirement in a comment.
- [ ] No test of this task sleeps.

**Common mistakes.** `socket.destroy()` sends a normal end in some conditions. Use `resetAndDestroy()`.

### M6-S1-T13 Hold the connection limits

- Size: medium
- Depends on: M6-S1-T12
- Implements: PRT-35, PRT-36, PRT-37, PRT-38
- Read: docs/specs/workspaces/ports.md section 4.7 with table 2; docs/specs/hosts/transport.md requirements TRN-46 to TRN-48
- Files: create `src/controller/ports/connection-limit.ts`; create `src/controller/ports/connection-limit.test.ts`; create `src/controller/ports/unconfirmed-data.test.ts`; change `src/controller/ports/workspace-channel.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/preview/local-forward.ts`; change `src/controller/preview/local-forward.test.ts`; change `tests/e2e/ports.test.ts`
- Gives:
  - `ConnectionLimit` in `src/controller/ports/connection-limit.ts`: `interface ConnectionLimit { take(workspaceId: string): Outcome<() => void, "limit">; count(workspaceId: string): number }`
  - `CONNECTION_LIMIT` in `src/controller/ports/connection-limit.ts`: `const CONNECTION_LIMIT = 256`
  - `Controller.connectionLimit` in `src/controller/components/start-controller.ts`: `connectionLimit: ConnectionLimit // a member of Controller`
- Uses:
  - `openForwardListener` in `src/controller/ports/forward-listener.ts`: `openForwardListener(localPort: number, connect: ConnectToWorkspace, listen?: ListenFunction): Promise<Outcome<ForwardListener, ListenFailure>>` (M6-S1-T01)
  - `workspaceChannelMaker` in `src/controller/ports/workspace-channel.ts`: `workspaceChannelMaker(controller: Controller, workspaceId: string, port: number): ConnectToWorkspace` (M6-S1-T01)
  - `openForward` in `src/controller/transport/forward.ts`: `openForward(link: WorkspaceLink, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>` (M2-S6-T01c)
  - `ForwardBudget` in `src/shared/forward-budget.ts`: `class ForwardBudget { open(channel: number): void; close(channel: number): void; queued(channel: number, bytes: number): void; mayTake(channel: number): number; sent(channel: number, bytes: number): void; confirmed(channel: number, bytes: number): boolean }` (M2-S6-T03)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)
  - `personNotices` in `src/controller/supervision/person-notices.ts`: `personNotices(controller: Controller): PersonNotices` (M5-S2-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** One workspace has a maximum of 256 forwarded connections, and a client that does not read cannot use all the memory.

**Steps**
1. Export `CONNECTION_LIMIT = 256 // PRT-35`, `ConnectionLimit` and `createConnectionLimit(person: PersonNotices, workspaceName: (workspaceId: string) => string): ConnectionLimit`. The function that `take` returns gives the place back and has no second effect.
2. At the limit, `take` gives `failure("limit", ...)` and calls `person.tell` one time with the key `connection-limit:<workspaceId>`, `what` `The workspace <name> has 256 open connections. Mindhead refuses new ones.`, `cause` `Programs keep the connections open.` and `nextStep` `Close programs that use a forward of the workspace.` When the count falls below 256, call `person.end` (PRT-37).
3. In `start-controller.ts`, make the member `connectionLimit` of `Controller`.
4. In `workspace-channel.ts`, let the function of `workspaceChannelMaker` call `controller.connectionLimit.take(workspaceId)` before `openForward`. `limit` gives `failure("refused", ...)`, and the listener then resets the socket. Give the place back at `onEnd` of the two directions, at `onReset`, at `reset()`, and after a `failure` or an `unknown` of `openForward`.
5. In `local-forward.ts`, implement the preview listener with `openForwardListener(0, workspaceChannelMaker(controller, workspaceId, port))`. Keep the existing link check and link-close subscription. Return the selected port; on explicit close or link loss close the shared listener and notify `onClosed` listeners once. Map listener failures to the existing preview refusal.
6. Do not add a second limit for data. The share of `ForwardBudget` and the limit of 256 connections give PRT-38 together. If the test of PRT-38 fails, the share for a new busy connection in `ForwardBudget` is wrong: write a question, do not change the numbers.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-35: connection 257 is refused` | `src/controller/ports/connection-limit.test.ts` | 256 calls of `take("w1")` give `success`. The next one gives `failure` with `limit`, and `take("w2")` gives `success`. After one place is given back two times, `count("w1")` is 255, one `take` gives `success` and the next one `limit`. |
| `PRT-37: ten refused connections give one message` | same | Ten calls of `take` at the limit give 1 call of `person.tell`. After the count fell to 255 and rose to 256, one more refused call gives the second one. |
| `PRT-38: unread downloads stay below the limit of table 2` | `src/controller/ports/unconfirmed-data.test.ts` | One `ForwardBudget` is the sender. Connections 1 to 32 become busy one after the other, each with 4 MiB in the queue, and each sends `mayTake` bytes without a confirmation. The sum of the unconfirmed bytes is below 5242880. With 256 connections it is below 12582912. |
| `PRT-35 PRT-36 PRT-37: a workspace at the limit stays in operation` | `tests/e2e/ports.test.ts` | The test opens 256 connections to a forward of a server that sends each byte back (`python3 -c` with `socketserver.ThreadingTCPServer` on port 3200, whose handler writes each line back). 10 more get `ECONNRESET`. One of the 256 sends `ping` with a line feed and gets it back. `runPrompt` of `echo ok` gives `ok`. `controller.problems.present()` of `targetController(target)` has 1 problem with the key `connection-limit:<id>`. |
| `PRT-35: a preview shares the workspace connection limit` | `src/controller/preview/local-forward.test.ts` | Fill all 256 entries of the workspace connection limit. Opening the preview listener succeeds, but its first client is reset. Give one place back and the next client receives the workspace reply. |

**Acceptance**

```sh
bun test src/controller/ports/connection-limit.test.ts src/controller/ports/unconfirmed-data.test.ts
bun test src/controller/preview/local-forward.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; `10 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The number 256 is in one constant.
- [ ] A place comes back in each path: a normal end, a reset, a failure and `unknown`.

**Common mistakes.** The unconfirmed data is what a sender sent and the other end did not confirm. Do not measure the memory of the process.

### M6-S1-T14 Show ports and forwards in the window

- Size: medium
- Depends on: M6-S1-T09b, M6-S1-T12
- Implements: PRT-39
- Secondary: PRT-4, PRT-6, PRT-22, PRT-24
- Read: docs/specs/workspaces/ports.md section 4.3 the last two paragraphs, and requirement PRT-39
- Files: create `src/window/ports/ports-panel.tsx`; create `src/window/ports/ports-panel.css`; create `src/window/ports/ports-panel.test.tsx`
- Gives:
  - `PortsPanel` in `src/window/ports/ports-panel.tsx`: `PortsPanel(props: { workspaceId: string; pageHost: string }): ReactNode`
- Uses:
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `ForwardState` in `src/shared/ports.ts`: `type ForwardState = { workspaceId: string; port: number; localPort: number; condition: "open" | "closed" | "failed"; cause?: string }` (M6-S1-T07)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `port.open` in `src/controller/ports/calls.ts`: `port.open({ id: string; port: number; localPort?: number }): { localPort: number; moved?: MovedForward }` (M6-S1-T07b)
  - `port.close` in `src/controller/ports/calls.ts`: `port.close({ id: string; port: number }): null` (M6-S1-T07b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `Workspace.ports` in `src/shared/api/state.ts`: `ports: PortsView // a field of the Workspace object of the state, an addition to table 16` (M6-S1-T05)

**Goal.** The page of an agent lists the workspace ports with the address of each forward, and a person opens and closes a forward there.

**Steps**
1. Export `PortsPanel`. It reads the object `workspace` with `useObject`, the objects `forward` of the workspace with `useObjects`, and shows one table row for each workspace port and for each forward whose port does not listen.
2. A row shows the number, the program name, the address of an open forward as a link `http://localhost:<local port>`, its condition and its cause. Remove the characters U+0000 to U+001F and U+007F to U+009F from the program name, and put the label `from the workspace` after it (PRT-6).
3. For `ports.known: false`, show `The list of ports is not known.` and the cause. Show `No program listens on a port.` only for `known: true` with an empty list.
4. Each row has a field with the label `Local port of <port>` (1 to 65535, can be empty) and a button `Open port <port>` or `Close port <port>`. The buttons run `useAction("port.open")` and `useAction("port.close")`. Show the error with `ActionResult` in the row (CLS-36).
5. If the answer of `port.open` has `moved`, show in an element with `role="status"`: `Port <port> of <workspace> moved to http://localhost:<local port>.` with the name of that workspace (PRT-22).
6. If `pageHost` is not `127.0.0.1`, `[::1]`, `localhost` or a name that ends in `.localhost`, show next to each address: `This address operates only on the machine on which Mindhead runs.` (PRT-39).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-24 PRT-6: the panel shows names and addresses` | `src/window/ports/ports-panel.test.tsx` | Three open forwards at 3000, 13000 and 23000 give three links with these `href` values. The program name `vi\u001bte` is shown as `vite`. |
| `PRT-4: not known is not an empty list` | same | `ports` `{ known: false, cause: "no answer" }` shows `The list of ports is not known.` and `no answer`. The text `No program listens` is absent. |
| `PRT-39: a remote page shows that forwards are local` | same | With `pageHost` `192.0.2.5`, the text of step 6 is in the row of the open forward. With `localhost`, it is absent. |
| `PRT-22: the panel shows the moved forward` | same | `StandInControls.answer("port.open", { localPort: 3000, moved: { workspaceId: "b2", port: 3000, localPort: 13000 } })`, and the state has the workspace `b2` with the name `blog`. After a click on `Open port 3000`, the element with `role="status"` has `Port 3000 of blog moved to http://localhost:13000.` |

**Acceptance**

```sh
bun test src/window/ports/ports-panel.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each control has a visible label and can be used with the keyboard only.
- [ ] The panel makes no connection of its own: it uses the client store and `useAction`.

**Out of scope.** The place of the panel in the page of an agent and the browser test (M6-S1-T14b).

### M6-S1-T14b Put the ports panel into the preview view
- Size: small
- Depends on: M6-S1-T14
- Implements: none
- Secondary: PRT-24
- Read: docs/specs/workspaces/ports.md section 4.3 the last two paragraphs; docs/build/conventions.md section 6.6
- Files: change `src/window/preview/preview-view.tsx`; create `tests/browser/ports.test.ts`
- Gives: none
- Uses:
  - `PortsPanel` in `src/window/ports/ports-panel.tsx`: `PortsPanel(props: { workspaceId: string; pageHost: string }): ReactNode` (M6-S1-T14)
  - `PreviewView` in `src/window/preview/preview-view.tsx`: `PreviewView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S9-T05b)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `StateSource` in `src/shared/api/state.ts`: `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }` (M4-S1-T01)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `openPreviewPage` in `src/testing/preview-page.ts`: `openPreviewPage(browser: BrowserTarget, handler: (request: Request) => Response | Promise<Response>, options?: { form?: "name" | "fallback"; previewOrigins?: () => readonly string[] }): Promise<PreviewPage>` (M4-S9-T05b)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)

**Goal.** The page of an agent has the ports panel, and a person opens and closes a forward there in a real browser.

**Steps**
1. In `preview-view.tsx`, put `<PortsPanel workspaceId={workspace.id} pageHost={env.location.hostname} />` above the field "Port" of `PreviewView`. `workspace` is its property, and `env` comes from `useWindow()`.
2. In `tests/browser/ports.test.ts`, open the page with `browser.open({ path, parts: { stateSource, handlers } })`. `stateSource` gives the objects of the test and calls the listener of `onChange` when the test changes them. `path` is the text of `formatAddress` for the view `preview` of the workspace `w1`, without its `#`.
3. Give `port.open` and `port.close` handlers in `handlers` that record their parameters. The handler of `port.open` gives `{ localPort: n }`, and the test then adds the object `forward` with the condition `open` to the state.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-24: a person opens a forward in the browser` | `tests/browser/ports.test.ts` | In `describeBrowser("ports", ...)`, `open` gets a state with the workspace `w1`, whose `ports` has the port 3000, and the path of its preview view. The test types a free number `n` into `Local port of 3000` and clicks `Open port 3000`: the `RecordingTarget` has one call `port.open` with `localPort: n`. After its answer and the new state, the link has the `href` `http://localhost:<n>`. After `Close port 3000` and the new state, the link is absent. |

**Acceptance**

```sh
bun test tests/browser/ports.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PreviewView` gives `PortsPanel` the host name of the page and reads no port itself.
- [ ] The test makes no forward: the handlers of the test answer.

### M6-S1-T15 Test the remote cases and add the demonstration

- Size: medium
- Depends on: M6-S1-T08, M6-S1-T11, M6-S1-T13, M6-S1-T14b
- Implements: PRT-12, PRT-14
- Read: docs/specs/workspaces/ports.md section 4.2; docs/build/conventions.md sections 6.4 and 8
- Files: create `tests/e2e/ports-remote.test.ts`; create `scripts/dev/demo-m6-s1.ts`
- Gives: none
- Uses:
  - `mindhead ports` in `src/cli/commands/ports.ts`: `mindhead ports [workspace]` (M6-S1-T08)
  - `mindhead forward` in `src/cli/commands/ports.ts`: `mindhead forward <workspace> [port[:local port]] [--off]` (M6-S1-T08)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `startWebServer` in `src/testing/scripted-workspace.ts`: `startWebServer(target: E2eTarget, workspace: ScriptedWorkspace, server: { port: number; address: string; text: string }): Promise<Outcome<true, "not_run">>` (M6-S1-T01)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** Tests show that a forward is only on the machine of the controller, and one script shows the deliveries of the sprint.

**Steps**
1. In `ports-remote.test.ts`, use `forEachTarget("ports-remote", ...)`. Start `dist/mindhead serve --listen 0.0.0.0 --encrypted-route --port <free port>` as a child process with `MINDHEAD_HOME` set to `target.home`, wait until `GET /health` gives `mindhead`, and open a forward of port 3000 with `runCli(["forward", name, "3000"])`.
2. Take the IPv4 addresses with `internal: false` of `networkInterfaces()` of `node:os`. If there is none, fail with `this test needs a network interface that is not loopback`.
3. Read the rows with the state `0A` of `/proc/net/tcp` and `/proc/net/tcp6` before and after the forward opens. For a target whose name contains `ssh://`, also read them with `ssh <host> cat /proc/net/tcp /proc/net/tcp6`.
4. Create `scripts/dev/demo-m6-s1.ts`. It runs `dist/mindhead` with a temporary `MINDHEAD_HOME` and two workspaces `demo-a` and `demo-b` of the scripted harness that each run a web server on port 3000. STEP 1 prints the output of `mindhead ports`. STEP 2 runs `mindhead forward` for the two and prints the two addresses with their answers.
5. STEP 3 runs `mindhead forward demo-b 3000:<number of demo-a>` and prints the line about the moved forward. STEP 4 ends the server process, starts it again and requests the two addresses again. STEP 5 runs `mindhead forward demo-a 3000 --off` and prints `connection refused`.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S1 DEMO PASSED` as its last line. It removes its workspaces with `mindhead rm <name> --discard` and exits with 1 at the first step that fails.
7. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-12: a forward stays on loopback when the server listens on all addresses` | `tests/e2e/ports-remote.test.ts` | `GET /health` at the first address of step 2 gives 200. A connection to this address at the local port gets `ECONNREFUSED`. `GET /who` at `127.0.0.1` and at `[::1]` with the local port gives 200. |
| `PRT-14: an open forward opens no port on the host` | same | The new rows are exactly `127.0.0.1` and `::1` at the local port, and their inodes are in `/proc/<pid of the server>/fd`. `podman port <main container>` (or `docker port`) prints an empty text for each container of `listContainers`. |

**Acceptance**

```sh
bun test tests/e2e/ports-remote.test.ts
bun scripts/dev/demo-m6-s1.ts
bun run check
```

Expected: `2 pass`, `0 fail` for each test target; five lines `STEP 1 OK` to `STEP 5 OK` and `M6-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration uses only commands of `mindhead`.
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists no container of the demonstration.

**Common mistakes.** The machine of the controller and the SSH test target are the same machine. Compare the owner process of a socket, not only its presence.

## Carried

None.

## Not by test

| Requirement | How it is verified |
| --- | --- |
| PRT-12 | A person connects from a second machine to an open forward and sees that the connection fails. The test of M6-S1-T15 uses an address of the same machine that is not a loopback address. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/ports.test.ts
bun run trace M6-S1
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s1.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows port 3000 of two workspaces at two addresses. Step 3 shows the moved forward. Step 4 shows the same two addresses after the restart. The last line is `M6-S1 DEMO PASSED`.
