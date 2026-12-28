# M6-S1 Ports

Milestone: M6 release
Sprint: M6-S1
Depends on: M5-S11
Requirements: CLI 30; PRT 1-18, 20-39
Specifications: docs/specs/interfaces/command-line.md, docs/specs/workspaces/ports.md
Tasks: 15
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
- D2: A port opens on the machine of the person only for a command of a person or the project port list (M6-S1-T07, M6-S1-T10).
- D3: A forward listens only on `127.0.0.1` and `::1` of the machine of the controller (M6-S1-T01, M6-S1-T02, M6-S1-T15).
- D4: The local port obeys table 1 of Ports, and a person can request an exact one (M6-S1-T06, M6-S1-T09).
- D5: A restart, a stop and a lost link keep or end a forward as PRT-25 to PRT-34 give (M6-S1-T11, M6-S1-T12).
- D6: The connection limit and the limit of unconfirmed data hold (M6-S1-T13).
- D7: `mindhead ports`, `mindhead forward` and the window show and change the forwards (M6-S1-T08, M6-S1-T14).

## Tasks

### M6-S1-T01 Carry a local connection into a workspace

- Size: medium
- Depends on: none
- Implements: PRT-11, PRT-13
- Read: docs/specs/workspaces/ports.md sections 4.2 and 4.3
- Files: create `src/controller/ports/forward-listener.ts`; create `src/controller/ports/workspace-channel.ts`; create `src/controller/ports/forward-listener.test.ts`; create `src/testing/scripted-workspace.ts`; create `tests/e2e/ports.test.ts`

**Goal.** A program on the machine of the person reaches a server in a workspace through one listener. This is the thin slice. Records and commands come later.

**Steps**
1. In `workspace-channel.ts`, export `type WorkspaceChannel = { write(bytes: Uint8Array): void; end(): void; reset(): void; onData(run: (bytes: Uint8Array) => void): void; onEnd(run: () => void): void; onReset(run: (cause: string) => void): void }` and `type ConnectToWorkspace = () => Promise<Outcome<WorkspaceChannel>>`.
2. In the same file, export `workspaceChannelMaker(workspaceId: string, port: number): ConnectToWorkspace`. It wraps the forwarded connection of the link that M2-S6 made. `grep -rn '"tcp.open"' src/controller` shows its function. Change nothing in that function.
3. In `forward-listener.ts`, export `openForwardListener(localPort: number, connect: ConnectToWorkspace): Promise<Outcome<ForwardListener, "port_in_use" | "no_permission" | "listen_failed">>` with `type ForwardListener = { localPort: number; addresses: string[]; breakConnections(): void; close(): void }`.
4. Use `createServer({ allowHalfOpen: true })` of `node:net`, one server on `127.0.0.1` and one on `::1` with `ipv6Only: true` and the same number. For `localPort` 0, the number that `127.0.0.1` gets is the number for `::1`. `EADDRINUSE` gives `port_in_use` and `EACCES` gives `no_permission`. After a failure of one address, close the other one.
5. `EADDRNOTAVAIL` or `EAFNOSUPPORT` on `::1` means that the machine has no IPv6. Keep the listener on `127.0.0.1` only and give no error (PRT-13). Take the listen function as an optional parameter, so that a test can give this error.
6. Join each accepted socket and its channel in both directions. An end goes to the other side as an end. A reset goes to the other side as a reset (`socket.resetAndDestroy()`).
7. In `scripted-workspace.ts`, export `startScriptedWorkspace(target, prompt: string): Promise<{ id: string; name: string; run(command: string): Promise<string> }>`. It starts a workspace with the harness `scripted`, as the present lifecycle tests in `tests/e2e/` do. `run` sends the prompt `$ <command>` and returns the text up to the next `MINDHEAD-SCRIPTED-DONE`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-11: a forward listens on the two loopback addresses only` | `src/controller/ports/forward-listener.test.ts` | `addresses` is `["127.0.0.1", "::1"]`. A connection to each one gets the answer of an echo channel. `/proc/net/tcp` and `/proc/net/tcp6` have no other new listener. |
| `PRT-13: a machine without IPv6 gets a listener on 127.0.0.1` | same | With a listen function that gives `EADDRNOTAVAIL` for `::1`, the result is `success` with one address, and it answers. |
| `PRT-11: a used address gives port_in_use and leaves no listener` | same | A server of the test holds `::1` at the number. The result is `failure` `port_in_use`, and `127.0.0.1` at that number refuses a connection. |
| `PRT-11: a server in the workspace answers through a forward` | `tests/e2e/ports.test.ts` | The workspace runs a server on `127.0.0.1:3000`. `openForwardListener(0, workspaceChannelMaker(id, 3000))` opens, and a request to each address of the forward gets the answer. |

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

**Common mistakes.** Without `allowHalfOpen`, a client that ends its direction first gets no answer (TRN-44).

### M6-S1-T02 Reach a server on each loopback address

- Size: medium
- Depends on: M6-S1-T01
- Implements: PRT-15
- Read: docs/specs/workspaces/ports.md section 4.3
- Files: create `src/supervisor/ports/connect-local.ts`; create `src/supervisor/ports/connect-local.test.ts`; change the supervisor file with the handler of `tcp.open`; change `tests/e2e/ports.test.ts`

**Goal.** A forwarded connection reaches a server that listens only on `127.0.0.1` or only on `::1` of the workspace.

**Steps**
1. In `connect-local.ts`, export `connectToWorkspacePort(port: number): Promise<Outcome<Socket, "no_listener">>` with `Socket` of `node:net` and `allowHalfOpen: true`. It tries `127.0.0.1` and, after a refusal, `::1`.
2. A refusal of the two addresses gives `failure("no_listener", "No program answers on port <port>.")`. A limit of `CONNECT_TIME_LIMIT_MS = 5000` for each address gives `unknown("timeout", ...)`. The limit is below the 15 seconds of the request `tcp.open`.
3. Use the function in the handler of `tcp.open` (`grep -rn '"tcp.open"' src/supervisor` shows it) in the place of its present connect call. The error response has the code word `no_listener`, so that the controller can compare it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-15: a server on ::1 only is reached` | `src/supervisor/ports/connect-local.test.ts` | A server of the test listens on `::1` only. The result is `success`, and the socket echoes. |
| `PRT-15: 127.0.0.1 is tried first` | same | Two servers have the same number on the two addresses. The connection arrives at the one on `127.0.0.1`. |
| `PRT-15: a port without a program gives no_listener` | same | A free number gives `failure` `no_listener`. |
| `PRT-15: a server on ::1 in the workspace answers through a forward` | `tests/e2e/ports.test.ts` | The workspace runs a server on `[::1]:3001` only. A forward of 3001 gives its answer. |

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

- Size: small
- Depends on: M6-S1-T01
- Implements: PRT-2, PRT-3, PRT-4, PRT-5
- Read: docs/specs/workspaces/ports.md section 4.1
- Files: create `src/supervisor/ports/listening-ports.ts`; create `src/supervisor/ports/listening-ports.test.ts`

**Goal.** The supervisor knows each listening TCP port of the workspace with its program name, or knows that the list is not known.

**Steps**
1. Export `type WorkspacePort = { port: number; address: "loopback" | "all" | "other"; program?: string }` and `parseSocketTable(text: string, family: 4 | 6): Outcome<{ address: string; port: number; inode: number }[], "bad_table">`. The function is pure.
2. `parseSocketTable` drops the header line and keeps the rows whose column `st` is `0A`. The address is hexadecimal, in groups of 4 bytes with the lowest byte first. The port is hexadecimal after the colon. The inode is column 10.
3. Export `readListeningPorts(procRoot: string, hiddenPorts: ReadonlySet<number>): Promise<Outcome<WorkspacePort[], "not_readable">>`. It reads `<procRoot>/net/tcp` and `<procRoot>/net/tcp6`. An absent `tcp6` (`ENOENT`) is a workspace without IPv6. Each other read error, and a damaged row, gives `failure("not_readable", ...)` and never an empty list (PRT-4).
4. Remove port 2375, each port of `hiddenPorts` (the device ports) and each row with the address `127.0.0.11` (PRT-3).
5. Find the process of each inode: a link `<procRoot>/<pid>/fd/<n>` with the target `socket:[<inode>]`. The program name is the first line of `<procRoot>/<pid>/comm`. If no process has a readable link, omit `program` (PRT-5).
6. Give one entry for each port number, sorted by number. If one number has more than one address, use `all` before `other` before `loopback`. `0.0.0.0` and `::` are `all`. `127.0.0.0/8` and `::1` are `loopback`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-2: each port has a number, an address type and a program name` | `src/supervisor/ports/listening-ports.test.ts` | A child process of the test (`bun -e` with a server on `127.0.0.1`) is in the list of `/proc` with its number, `loopback` and the name `bun`. |
| `PRT-2: the table of IPv4 and IPv6 is read` | same | Fixed texts with `0100007F:0BB8`, `00000000:1538` and `::1` give the ports 3000 and 5432 with the correct address types. A row with the state `01` is absent. |
| `PRT-3: the ports of Mindhead and the engine are not in the list` | same | A `procRoot` in a temporary directory has the ports 2375, 2217, 3000 and one on `127.0.0.11`. With `hiddenPorts` `{2217}`, only 3000 stays. |
| `PRT-4: an unreadable table is not an empty list` | same | A `procRoot` without `net/tcp` gives `failure` `not_readable`. A damaged row gives the same. |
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
- Read: docs/specs/interfaces/link-messages.md section 4 "Ports and devices", and requirement LNK-23
- Files: create `src/shared/ports.ts`; create `src/supervisor/ports/port-watch.ts`; create `src/supervisor/ports/port-watch.test.ts`; change the supervisor file that starts its state events

**Goal.** The supervisor tells the controller of a changed port list at most one second after the change.

**Steps**
1. In `src/shared/ports.ts`, add zod schemas for `WorkspacePort` (`port`, `address`, `program?`) and for the event `ports`: `{ known: true, put: WorkspacePort[], gone: number[] }` or `{ known: false, cause: string }`.
2. In `port-watch.ts`, export `watchPorts(read: () => Promise<Outcome<WorkspacePort[], string>>, clock: Clock, send: (event: PortsEvent) => void): { stop(): void; current(): PortsEvent }`. It reads each `PORT_READ_INTERVAL_MS = 1000 // PRT-1` and sends an event only if something changed. The first event after a failure has all ports.
3. Start `watchPorts` in the supervisor with `readListeningPorts("/proc", devicePorts)` of `src/supervisor/ports/listening-ports.ts`. `devicePorts` is an empty set that a later sprint fills. Send the event with the instance and the revision of the other state events (`grep -rn '"terminals"' src/supervisor`), and put `current()` into the workspace status of `hello`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-1: a new port is sent after at most one interval` | `src/supervisor/ports/port-watch.test.ts` | With `TestClock`, a port that appears is in the event after `advance(1000)`. The event has only this port. An unchanged list sends no event. |
| `PRT-4: a failed read sends not known` | same | A read that gives `failure` sends `known: false` one time. The next good read sends the full list. |

**Acceptance**

```sh
bun test src/supervisor/ports/port-watch.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PORT_READ_INTERVAL_MS` has its requirement in a comment.
- [ ] `hello` contains the present list, so that a new link starts with a full list.

**Out of scope.** The use of the event in the controller (T05).

**Common mistakes.** Do not send the full list each second. LNK-23 permits only changes.

### M6-S1-T05 Keep the port list in the controller

- Size: medium
- Depends on: M6-S1-T01, M6-S1-T04
- Implements: PRT-1, PRT-3, PRT-4
- Read: docs/specs/workspaces/ports.md section 4.1
- Files: create `src/controller/ports/port-list.ts`; create `src/controller/ports/port-list.test.ts`; change the controller file that receives the state events of a link; change the file that makes the workspace object of the state; change `tests/e2e/ports.test.ts`

**Goal.** The state shows the workspace ports of each workspace less than 3 seconds after a program starts to listen.

**Steps**
1. In `port-list.ts`, use the schemas `WorkspacePort` and `PortsEvent` of `src/shared/ports.ts` and export `createPortList(): { apply(workspaceId: string, event: unknown): Outcome<true, "bad_event">; linkClosed(workspaceId: string): void; read(workspaceId: string): Outcome<WorkspacePort[]> }`. Check each event with the schema. After `linkClosed`, and before the first event, `read` gives `unknown`.
2. Connect `apply` to the state event `ports` of the link and to the workspace status of `hello` (`grep -rn '"terminals"' src/controller` shows the two places), and put the result into the field `ports` of the workspace object of the state: `{ known: true, ports }` or `{ known: false, cause }`.
3. Give `program` to the clients as text from outside with the source `agent` (`outsideText` of `src/shared/outside-text.ts`).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-4: a list before the first event is not known` | `src/controller/ports/port-list.test.ts` | `read` gives `unknown` before the first event and after `linkClosed`, and never `[]`. |
| `PRT-1: a damaged event changes nothing` | same | An event with the port 70000 gives `failure` `bad_event`, and `read` gives the earlier list. |
| `PRT-1 PRT-3: the state shows each port in less than 3 seconds` | `tests/e2e/ports.test.ts` | Servers start on `127.0.0.1:3000`, on `[::1]:3001` and in a nested container that publishes 3002. Each one is in the state in less than 3 seconds. 2375 is absent. |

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

### M6-S1-T06 Select a free local port

- Size: small
- Depends on: M6-S1-T01
- Implements: PRT-17, PRT-18, PRT-23
- Read: docs/specs/workspaces/ports.md section 4.5 with table 1
- Files: create `src/controller/ports/local-port.ts`; create `src/controller/ports/local-port.test.ts`

**Goal.** One function opens a forward at the first free number of table 1, or at the exact number that a person requests.

**Steps**
1. Export `candidateLocalPorts(workspacePort: number, earlier?: number): number[]`. It gives the earlier number if there is one, the workspace port, then the workspace port plus 10000, 20000, 30000, 40000 and 50000 if the sum is not above 65535, then 0. 0 means a number of the operating system. No number occurs two times.
2. Export `openAtFreePort(candidates: number[], connect: ConnectToWorkspace): Promise<Outcome<ForwardListener, "port_in_use" | "no_permission" | "listen_failed">>`. It calls `openForwardListener` of `src/controller/ports/forward-listener.ts` for each candidate and continues after `port_in_use` and after `no_permission`.
3. For the candidate 0, try a maximum of `SYSTEM_PORT_TRIES = 10` times, because the number can be free on one loopback address only.
4. Export `openAtExactPort(localPort: number, connect: ConnectToWorkspace)` with the same result type. It makes one try and selects no other number.
5. For `no_permission` of an exact number below 1024, the message is: `Port <n> needs an administrator permission on this machine. Next step: request a local port of 1024 or higher.` (PRT-23).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-17: the candidates are those of table 1` | `src/controller/ports/local-port.test.ts` | `candidateLocalPorts(3000)` is 3000, 13000, 23000, 33000, 43000, 53000, 0. For 60000 it is 60000, 0. With the earlier number 4000, 4000 is first. |
| `PRT-17: three workspaces with one number get three local ports` | same | Three calls for a free test number `p` give `p`, `p + 10000` and `p + 20000`. |
| `PRT-18: a number that is used on ::1 is not free` | same | A server of the test holds `::1` at `p`. The result is `p + 10000`. |
| `PRT-23: a refused low port names the permission` | same | With a listen function that gives `EACCES`, `openAtExactPort(80)` gives `failure` `no_permission` with the word `permission`. |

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

### M6-S1-T07 Store forwards and open them for a person only

- Size: medium
- Depends on: M6-S1-T05, M6-S1-T06
- Implements: PRT-7, PRT-8, PRT-10, PRT-25
- Read: docs/specs/workspaces/ports.md section 4.4; docs/specs/interfaces/data-model.md table 3 row "Forward"; docs/specs/interfaces/server-interface.md table 23 rows `port.open` and `port.close`
- Files: create `src/controller/ports/forwards.ts`; create `src/controller/ports/forwards.test.ts`; change `src/shared/ports.ts`; change the file that connects the catalog methods to the controller; change `tests/e2e/ports.test.ts`

**Goal.** The methods `port.open` and `port.close` open and close a stored forward, and a request of an agent opens nothing.

**Steps**
1. In `forwards.ts`, export `createForwards(deps: ForwardsDeps)` with `type ForwardsDeps = { records: ForwardRecords; stateOf(workspaceId: string): string; channel: typeof workspaceChannelMaker; clock: Clock; tellPerson(key: string, text: string): void }`. `type ForwardRecords = { all(): Outcome<ForwardRecord[]>; put(record: ForwardRecord): Outcome<true>; remove(workspaceId: string, port: number): Outcome<true> }`.
2. `ForwardRecord` has `workspaceId`, `port`, `localPort` and `closedByPerson: boolean`. Use the record schema of `src/shared/records/` for the kind Forward. Make `ForwardRecords` from the store functions of `src/controller/store/`.
3. Give the result the function `open(request: { workspaceId: string; port: number; localPort?: number; by: "person" | "project_list" }): Promise<Outcome<{ localPort: number; moved?: Moved }, ForwardFailure>>`. A workspace whose stored state is not `running` gives `failure("state_not_permitted", ...)` and makes no listener (PRT-10). A `running` workspace that is shown as `unreachable` is permitted.
4. Write the record before the listener opens, and the real `localPort` after it. If the listener does not open, put the earlier record back. If the store refuses a write, close the listener and give the failure.
5. Give the result the functions `close(workspaceId: string, port: number, by: "person" | "controller"): Promise<Outcome<true>>` and `list(): ForwardState[]`. `ForwardState` is in `src/shared/ports.ts`: `{ workspaceId, port, localPort, condition: "open" | "waits" | "closed" | "failed", cause?: string }`. The state of the server has one object for each forward.
6. Connect `port.open` and `port.close` of the catalog to `open` and `close` with `by: "person"`. `grep -rn '"preview.open"' src/controller src/server` shows the file and the form. Map `port_in_use`, `state_not_permitted` and an absent workspace to the codes `port-in-use`, `state-not-permitted` and `object-not-known`.
7. Add no request of a supervisor for a forward. The refusal of unknown supervisor requests (TRN-36) thus answers an agent (PRT-8).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-7 PRT-25: a command of a person opens and stores a forward` | `src/controller/ports/forwards.test.ts` | `open` with `by: "person"` gives a local port that answers. A second `createForwards` on the same store file reads the same workspace port and local port. |
| `PRT-10: a workspace that does not run gives an error` | same | For each of the stored states `stopped`, `creating` and `error`, `open` gives `failure`, no record is new and no listener opens. |
| `PRT-25: a store that refuses the write leaves no listener` | same | A `put` that gives `failure` gives a `failure` of `open`, and the number is free. |
| `PRT-7 PRT-8: a listening port alone and a request of an agent open nothing` | `tests/e2e/ports.test.ts` | A server starts on 5432 in the workspace. The agent runs `mindhead forward 5432` and sends `port.open` to the socket of the supervisor. Each one is refused, and no process of the test user listens on 5432 on the loopback addresses for the workspace. |

**Acceptance**

```sh
bun test src/controller/ports/forwards.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `port.open` is reachable only from a client with the server token.
- [ ] `by` has exactly two values.

**Out of scope.** The move of a different forward (T09). The project port list (T10). Restarts (T11).

### M6-S1-T08 Add the commands ports and forward

- Size: medium
- Depends on: M6-S1-T07
- Implements: CLI-30, PRT-6, PRT-24
- Read: docs/specs/interfaces/command-line.md table 5 rows `ports` and `forward`, and section 4 "Output"
- Files: create `src/cli/commands/ports.ts`; create `src/cli/commands/forward.ts`; create `src/cli/commands/ports.test.ts`; change the command table of the CLI; change `tests/e2e/ports.test.ts`

**Goal.** A person lists the workspace ports and the forwards, and opens or closes a forward, from the command line.

**Steps**
1. Register the two commands in the command table (`grep -rln '"publish"' src/cli` shows it) and give each file the form of the other command files, with the help text of its row in table 5.
2. `mindhead ports [workspace]` prints a table with the columns `WORKSPACE`, `PORT`, `PROGRAM`, `ADDRESS`, `FORWARD`. `FORWARD` is `http://localhost:<local port>`, `-` for no forward, or the condition with its cause.
3. For a workspace whose port list is not known, print one row with `not known` in `PORT` and the cause in `PROGRAM`. Never print an empty table for it.
4. Print `PROGRAM` with `renderOutside` of `src/shared/outside-text.ts` (PRT-6). With `--json`, print one object for each row with the fields `workspaceId`, `port`, `program`, `address`, `localPort`, `condition`, `cause`.
5. `mindhead forward <workspace> <port>[:<local port>]` calls `port.open` and prints `Port <port> of <workspace> is at http://localhost:<local port>.` With `--off` it calls `port.close` and prints `Port <port> of <workspace> is closed.`
6. Without a port, `forward` does the same for each workspace port of the list, prints one line for each, and ends with the code of the worst result: 2 before 1 before 0. If the list is not known, it opens nothing and ends with the code 2.
7. Refuse a port outside 1 to 65535 and a second colon before a call goes to the server (CLI-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-6: a control character of a program name is not in the output` | `src/cli/commands/ports.test.ts` | A program name with U+001B and U+0007 is in the row without these two characters. A port without a name shows `-`. |
| `PRT-4: a list that is not known has the words not known` | same | The state `known: false` prints `not known` and the cause. The table is not empty. |
| `PRT-24: the addresses of three forwards are in the table` | same | Three forwards give three rows with `http://localhost:` and their numbers. |
| `CLI-30: forward opens and closes the exact port` | `tests/e2e/ports.test.ts` | A server listens on 3000. After `mindhead forward <name> 3000:<free port>`, `http://localhost:<free port>` answers and `mindhead ports` shows it. After `--off`, the connection is refused. |

**Acceptance**

```sh
bun test src/cli/commands/ports.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `mindhead help ports` and `mindhead help forward` print the syntax without a server.
- [ ] Each command uses the common functions for output and exit codes of `src/cli/`.

**Out of scope.** The message that each local program can connect to a forward (THR-35, M6-S7).

### M6-S1-T09 Give a person an exact local port

- Size: small
- Depends on: M6-S1-T07
- Implements: PRT-20, PRT-21, PRT-22
- Read: docs/specs/workspaces/ports.md section 4.5, the two paragraphs after table 1
- Files: change `src/controller/ports/forwards.ts`; create `src/controller/ports/exact-port.test.ts`; change `src/cli/commands/forward.ts`

**Goal.** A person who requests a local port gets that number, or an error that leaves the old forward in operation.

**Steps**
1. In `open` of `createForwards`, if `localPort` is given and no forward of Mindhead has it, open the new listener with `openAtExactPort` first. Close the old listener of the same workspace port only after the new one is open. Thus a failure keeps the old address (PRT-20).
2. The failure `port_in_use` has the text `A different program uses port <n> on this machine. The earlier address http://localhost:<old> stays.`, without the last sentence if there was no forward.
3. If a forward of a different workspace port has the number, close its listener, open the requested forward at the number, then open the other forward again with `openAtFreePort(candidateLocalPorts(<its port>))`. Leave its earlier number out of the candidates (PRT-21).
4. Return `moved: { workspaceId, port, localPort }` for the other forward, write the two records in one transaction, and call `tellPerson("forward-moved:<workspaceId>:<port>", ...)` with the name of the workspace and the new address (PRT-22).
5. If the other forward cannot open again, keep its record, set its condition to `failed` with the cause, and still return `success` for the requested forward.
6. In `forward.ts`, print a second line for `moved`: `Port <port> of <workspace> moved to http://localhost:<local port>.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-20: a number of a different program keeps the old forward` | `src/controller/ports/exact-port.test.ts` | A server of the test holds the number. `open` gives `failure` `port_in_use`. The old address still answers, and the record has the old number. |
| `PRT-21: a number of a different forward moves that forward` | same | Two workspaces have forwards of port 3000. The second one requests the number of the first one and gets it. The first one answers at a number of table 1. |
| `PRT-22: the person learns the new address of the moved forward` | same | The result has `moved` with the workspace and the number. `tellPerson` got one text with the workspace name and the new address. |
| `PRT-21: a forward that cannot move is shown as failed` | same | With a listen function that refuses all numbers for the moved forward, its condition is `failed` with a cause, and the requested forward answers. |

**Acceptance**

```sh
bun test src/controller/ports/exact-port.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] At no time does a failed request leave the workspace without its earlier forward.
- [ ] The two records change in one transaction.

### M6-S1-T10 Open the ports of the project port list

- Size: medium
- Depends on: M6-S1-T07
- Implements: PRT-9, PRT-29
- Read: docs/specs/workspaces/ports.md sections 4.4 and 4.6
- Files: create `src/controller/ports/project-ports.ts`; create `src/controller/ports/project-ports.test.ts`; change `src/controller/ports/forwards.ts`; change `tests/e2e/ports.test.ts`

**Goal.** A forward opens without a command for a port that the person put into the project settings, unless the person closed it.

**Steps**
1. Export `portsToOpen(listening: WorkspacePort[], projectPorts: number[], records: ForwardRecord[]): number[]`. It gives each port that listens, that is in `projectPorts`, and that has no record with `closedByPerson: true` and no open forward. The function is pure.
2. After each change of the port list of a `running` workspace, call it with the setting `ports` of the project (PRJ-9) and call `open` with `by: "project_list"` for each result. A port list that is not known opens and closes nothing.
3. A failure of one port calls `tellPerson("forward-failed:<workspaceId>:<port>", ...)` with the cause one time. The other ports continue.
4. `close` with `by: "person"` writes `closedByPerson: true` and keeps the record with its local port. `open` with `by: "person"` writes `false` again (PRT-29).
5. If the program ends, keep the forward and its record. A connection then breaks with a cause (T12).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-9: a port of the project list opens when a program listens` | `src/controller/ports/project-ports.test.ts` | With the list `[3000]`, an event with 3000 and 4000 opens only 3000. |
| `PRT-29: a forward that a person closed stays closed` | same | After `close` by the person, an event without 3000 and then one with 3000 opens nothing. After `open` by the person, it is open. |
| `PRT-9: a list that is not known opens nothing` | same | The state `known: false` gives no call of `open` and no call of `close`. |
| `PRT-9 PRT-29: the project port list works with a real workspace` | `tests/e2e/ports.test.ts` | The project has the port 3000. A server starts, and the forward answers without a command. After `mindhead forward <name> 3000 --off` and a new start of the server, no process listens for the forward. |

**Acceptance**

```sh
bun test src/controller/ports/project-ports.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `portsToOpen` reads no state by itself.
- [ ] The project port list is the only automatic cause of an open.

### M6-S1-T11 Keep and end forwards with their workspace

- Size: medium
- Depends on: M6-S1-T09, M6-S1-T10
- Implements: PRT-26, PRT-27, PRT-28, PRT-30, PRT-34
- Read: docs/specs/workspaces/ports.md section 4.6
- Files: create `src/controller/ports/forward-restore.ts`; create `src/controller/ports/forward-restore.test.ts`; change `src/controller/ports/forwards.ts`; change the file with the removal transaction; change `tests/e2e/ports.test.ts`

**Goal.** A stored forward comes back at the same number after a restart of the workspace or the controller, and goes away with its workspace.

**Steps**
1. Export `restoreForwards(workspaceId: string, forwards: Forwards, records: ForwardRecords): Promise<{ port: number; result: Outcome<{ localPort: number }> }[]>`. It opens each stored forward of the workspace that has `closedByPerson: false`, with the stored local port as the earlier number of `candidateLocalPorts`.
2. Call it when a workspace becomes `running`, and at the start of the controller for each workspace whose stored state is `running`. Do not wait for the link: the listener opens and the connections wait (PRT-31).
3. If the new number differs from the stored one, store it and call `tellPerson("forward-changed:<workspaceId>:<port>", ...)` with the old and the new address (PRT-27).
4. If one forward fails, set its condition to `failed` with the cause, tell the person one time, and continue with the next one (PRT-28).
5. When a workspace leaves `running` for `stopping`, `stopped`, `error` or the archived mark, close its listeners with `by: "controller"` and keep the records (PRT-30). The state `unreachable` is a shown state and closes nothing.
6. Delete the forward records in the transaction that deletes the workspace record. `grep -rn 'LFC-58\|STO-9' src/controller` shows the tests of that transaction. Use its list of record kinds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-26: a restart of the controller opens the same number` | `src/controller/ports/forward-restore.test.ts` | Two forwards are stored. A new `createForwards` on the same store and `restoreForwards` give the same two numbers, and each one answers. |
| `PRT-27: a used number gives a different one and a message` | same | A server of the test holds the stored number. The forward opens at a different one. `tellPerson` got one text with the old and the new number. The record has the new one. |
| `PRT-28: one failed forward does not stop the others` | same | Of three stored forwards, the first gets a listen error for each number. The other two answer. The first has `failed` and a cause. |
| `PRT-30: a stop and the archived mark close the listeners` | same | After each of the two changes, no process listens on the numbers, and the records are there. |
| `PRT-34: the removal deletes the records` | same | After the removal transaction of the workspace, `records.all()` has no record with its identifier. The record of a second workspace stays. |
| `PRT-26 PRT-30: the address is the same after each restart` | `tests/e2e/ports.test.ts` | After `mindhead restart`, and after an end and a new start of the controller process, the same address answers. After `mindhead stop`, it refuses a connection. |

**Acceptance**

```sh
bun test src/controller/ports/forward-restore.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `7 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] A forward that a person closed does not open in a restore.
- [ ] No code path deletes a record because an open failed.

### M6-S1-T12 Break connections with a cause

- Size: medium
- Depends on: M6-S1-T07
- Implements: PRT-16, PRT-31, PRT-32, PRT-33
- Read: docs/specs/workspaces/ports.md sections 4.2 and 4.6; docs/specs/hosts/transport.md requirements TRN-44 and TRN-45
- Files: create `src/controller/ports/forward-connections.ts`; create `src/controller/ports/forward-connections.test.ts`; change `src/controller/ports/forward-listener.ts`; change `src/controller/ports/forwards.ts`; change `tests/e2e/ports.test.ts`

**Goal.** A connection waits for a short loss of the link, and a broken connection is a reset for the program and has a cause for the person.

**Steps**
1. Export `connectWithWait(connect: ConnectToWorkspace, linkIsUp: () => boolean, onLinkUp: (run: () => void) => () => void, clock: Clock): Promise<Outcome<WorkspaceChannel>>`. If the link is up, it calls `connect` immediately.
2. If the link is down, it waits for the link for `CONNECT_WAIT_MS = 10000 // PRT-32` and then calls `connect`. When the time ends, it gives `unknown("timeout", ...)`, and the listener resets the socket. Hold the socket paused during the wait. Read no data from it.
3. If the supervisor answers `no_listener`, reset the socket and set the forward to the condition `open` with the cause `No program answers on port <port> in the workspace.` Remove the cause after the next good connection (PRT-16).
4. When the link closes, call `breakConnections()` of the listener and keep the listener open (PRT-31, PRT-33). When a forward closes, break its connections and then close the listeners.
5. `breakConnections` uses `resetAndDestroy()` on each socket, so that a download gets a reset and not a normal end (PRT-33). It also resets each channel that is still open.
6. Take `linkIsUp` and `onLinkUp` from the owner of the link connections of the controller. `bun run trace CMP-36` shows the test next to it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-32: a connection waits for the link and then gets its answer` | `src/controller/ports/forward-connections.test.ts` | The link is down. A client connects and sends. After 5 seconds on the `TestClock` the link is up, and the client gets the answer. |
| `PRT-32: a connection breaks after 10 seconds without a link` | same | After `advance(10000)`, the client gets `ECONNRESET`. After `advance(9999)`, it is still open. |
| `PRT-16: a port without a program breaks the connection with a cause` | same | The channel maker gives `failure` `no_listener`. The client gets a reset. `list()` shows the cause. After a good connection, the cause is absent. |
| `PRT-33: the end of a forward resets a download` | same | A client reads a long answer. `close` gives the client `ECONNRESET` and not an end. |
| `PRT-31: the listeners stay open when the link is down` | same | After the event that the link closed, a new client can connect to the two addresses, and the open client got a reset. |
| `PRT-16 PRT-33: a stopped server and a closed forward break real connections` | `tests/e2e/ports.test.ts` | A download of a workspace server is open. `--off` gives a reset. Then the server ends and a new forward gives a reset and the cause in `mindhead ports`. |

**Acceptance**

```sh
bun test src/controller/ports/forward-connections.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `8 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `CONNECT_WAIT_MS` has its requirement in a comment.
- [ ] No test of this task sleeps.

**Common mistakes.** `socket.destroy()` sends a normal end in some conditions. Use `resetAndDestroy()`.

### M6-S1-T13 Hold the connection limits

- Size: medium
- Depends on: M6-S1-T12
- Implements: PRT-35, PRT-36, PRT-37, PRT-38
- Read: docs/specs/workspaces/ports.md section 4.7 with table 2; docs/specs/hosts/transport.md requirements TRN-46 to TRN-48
- Files: create `src/controller/ports/connection-limit.ts`; create `src/controller/ports/connection-limit.test.ts`; create `src/controller/ports/unconfirmed-data.test.ts`; change `src/controller/ports/forward-connections.ts`; change `tests/e2e/ports.test.ts`

**Goal.** One workspace has a maximum of 256 forwarded connections, and a client that does not read cannot use all the memory.

**Steps**
1. Export `CONNECTION_LIMIT = 256 // PRT-35` and `createConnectionLimit(tellPerson: (key: string, text: string) => void): { take(workspaceId: string): Outcome<() => void, "limit">; count(workspaceId: string): number }`. The function that `take` returns gives the place back and has no second effect.
2. Count each forwarded connection of the workspace that the controller starts: the connections of forwards and of the preview. `grep -rn 'workspaceChannelMaker\|"tcp.open"' src/controller` shows the callers. A `device.open` channel does not count.
3. At the limit, reset the new socket and call `tellPerson("connection-limit:<workspaceId>", ...)` with the workspace name, the number 256 and the next step (close tabs or programs). Tell it one time until the count is below 256 again (PRT-37).
4. Use `take` before `connectWithWait`, and give the place back when the connection ends, breaks or does not open.
5. Do not add a second limit for data. The share of TRN-46 (M2-S6) and the limit of 256 connections give PRT-38 together. If the test of PRT-38 fails, correct the share calculation for a new busy connection, not the limit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-35: connection 257 is refused` | `src/controller/ports/connection-limit.test.ts` | 256 calls of `take` succeed. The next one gives `failure` `limit`. After one place is given back two times, exactly one more `take` succeeds. |
| `PRT-37: ten refused connections give one message` | same | Ten calls at the limit give one text. After the count falls to 255 and rises again, one more text comes. |
| `PRT-38: unread downloads stay below the limit of table 2` | `src/controller/ports/unconfirmed-data.test.ts` | The real controller link and the real supervisor link are joined in memory. 32 connections start one after the other, each with an endless source and no reader. The maximum of the unconfirmed bytes is below 5 MiB. With 256 connections it is below 12 MiB. |
| `PRT-35 PRT-36 PRT-37: a workspace at the limit still works` | `tests/e2e/ports.test.ts` | 256 connections are open to a server in the workspace. 10 more get a reset. One open connection still echoes, `run("echo ok")` still prints `ok`, and the person got one message. |

**Acceptance**

```sh
bun test src/controller/ports/connection-limit.test.ts src/controller/ports/unconfirmed-data.test.ts
bun test tests/e2e/ports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `9 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The number 256 is in one constant.
- [ ] A place comes back in each path: a normal end, a reset, a failure and `unknown`.

**Common mistakes.** The unconfirmed data is what a sender sent and the other end did not confirm. Do not measure the memory of the process.

### M6-S1-T14 Show ports and forwards in the window

- Size: medium
- Depends on: M6-S1-T09, M6-S1-T12
- Implements: PRT-6, PRT-22, PRT-24, PRT-39
- Read: docs/specs/workspaces/ports.md section 4.3 the last two paragraphs, and requirement PRT-39
- Files: create `src/window/ports/ports-panel.tsx`; create `src/window/ports/ports-panel.css`; create `src/window/ports/ports-panel.test.tsx`; create `tests/browser/ports.test.ts`; change the component of the agent page that lists the ports for the preview

**Goal.** The page of an agent lists the workspace ports with the address of each forward, and a person opens and closes a forward there.

**Steps**
1. Export `PortsPanel(props: { workspaceId: string; ports: PortsView; forwards: ForwardState[]; pageHost: string; onOpen(port: number, localPort?: number): void; onClose(port: number): void })` with `PortsView` from the field `ports` of the workspace object.
2. Show one row for each port: the number, the program name with `renderOutside`, the address of an open forward as a link `http://localhost:<local port>`, its condition and its cause. The program name has the label `from the workspace`.
3. For `known: false`, show `The list of ports is not known.` with the cause. Do not show `No ports` in that case. Show `No program listens on a port.` only for a known empty list.
4. Each row has a button `Open` or `Close` and a field `Local port` (1 to 65535, can be empty). The buttons call `port.open` and `port.close` through the call function of the window. If the answer has `moved`, show `Port <port> of <workspace> moved to http://localhost:<local port>.`
5. If `pageHost` is not `127.0.0.1`, `[::1]`, `localhost` or a name that ends in `.localhost`, show next to each address: `This address operates only on the machine on which Mindhead runs.` (PRT-39).
6. Put the panel into the view of the agent page that has the preview (`grep -rln '"preview.open"' src/window`). Show an error of a call in the panel (CLS-36).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-24 PRT-6: the panel shows names and addresses` | `src/window/ports/ports-panel.test.tsx` | Three open forwards give three links. A name with U+001B is shown without it. |
| `PRT-4: not known is not an empty list` | same | `known: false` shows `not known` and its cause, and not `No program`. |
| `PRT-39: a remote page shows that forwards are local` | same | With `pageHost` `192.0.2.5`, the text of step 5 is next to the address. With `localhost`, it is absent. |
| `PRT-22: the panel shows the moved forward` | same | An answer with `moved` shows the workspace name and the new address. |
| `PRT-24: a person opens a forward in the browser` | `tests/browser/ports.test.ts` | The person types a local port and selects `Open`. The link has the number, and a request to it answers. `Close` removes the link. |

**Acceptance**

```sh
bun test src/window/ports/ports-panel.test.tsx
bun test tests/browser/ports.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each control has a visible label and works with the keyboard.
- [ ] The panel gets its data as props and makes no connection of its own.

### M6-S1-T15 Test the remote cases and add the demonstration

- Size: medium
- Depends on: M6-S1-T08, M6-S1-T11, M6-S1-T13, M6-S1-T14
- Implements: PRT-12, PRT-14
- Read: docs/specs/workspaces/ports.md section 4.2; docs/build/conventions.md sections 6.4 and 8
- Files: create `tests/e2e/ports-remote.test.ts`; create `scripts/dev/demo-m6-s1.ts`

**Goal.** Tests show that a forward is only on the machine of the controller, and one script shows the deliveries of the sprint.

**Steps**
1. In `ports-remote.test.ts`, start `dist/mindhead serve --listen 0.0.0.0 --encrypted-route --port <free port>` with a temporary `MINDHEAD_HOME`, add the test target as a host, and open a forward of port 3000.
2. Get the addresses of the machine that are not loopback addresses with `networkInterfaces()` of `node:os`. Connect to the local port on each one. If the machine has none, fail with `this test needs a network interface that is not loopback`.
3. Read the listening sockets of `/proc/net/tcp` and `/proc/net/tcp6` before and after the forward opens. For the SSH test target, read them with a command on the host.
4. Create `scripts/dev/demo-m6-s1.ts`. It uses `dist/mindhead` with a temporary `MINDHEAD_HOME` and two workspaces of the scripted harness that each run a web server on port 3000. Step 1 prints `mindhead ports`. Step 2 opens port 3000 of the two and prints the two addresses with their answers.
5. Step 3 runs `mindhead forward <second> 3000:<number of the first>` and prints the message about the moved forward. Step 4 restarts the controller process and requests the two addresses again. Step 5 closes one forward and prints the refused connection.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S1 DEMO PASSED` as its last line. It removes its workspaces and exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRT-12: a forward stays on loopback when the server listens on all addresses` | `tests/e2e/ports-remote.test.ts` | The server answers at an address of the machine that is not loopback. The forward refuses a connection there and answers on `127.0.0.1` and `::1`. |
| `PRT-14: an open forward opens no port on the host` | same | The new listening sockets are exactly `127.0.0.1` and `::1` at the local port, and they belong to the controller process. The engine reports no published port for the containers. |

**Acceptance**

```sh
bun test tests/e2e/ports-remote.test.ts
bun scripts/dev/demo-m6-s1.ts
bun run check
```

Expected: `2 pass`, `0 fail` for each test target; five lines `STEP <n> OK` and `M6-S1 DEMO PASSED`; exit code 0.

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
