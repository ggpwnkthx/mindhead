# M6-S2 Devices

Milestone: M6 release
Sprint: M6-S2
Depends on: M6-S1
Requirements: CLI 31; DEV 1-48
Specifications: docs/specs/interfaces/command-line.md, docs/specs/workspaces/devices.md
Tasks: 24
New dependencies: none

## Goal

A program in a workspace uses a serial device of the machine of the person through a TCP port with the protocol of RFC 2217.
Only a person gives the permission, one workspace uses a device at a time, and a board can go away and come back during its reset.

## Prerequisites

```sh
bun run check
bun run trace TRN-43
bun run trace AGC-39
```

Expected: exit code 0; at least one test for each of the two requirements (the reverse channel of M2-S6 and the agent command `devices` of M5-S1 exist).

No card needs a real serial device. The tests use the stand-in `serial-pair` of the first card.

## Deliveries

- D1: The controller finds serial devices on Linux and identifies each one (M6-S2-T04, M6-S2-T05, M6-S2-T05b, M6-S2-T11, M6-S2-T11b).
- D2: A workspace uses a device only after a permission, and only one user at a time (M6-S2-T03, M6-S2-T06, M6-S2-T06b, M6-S2-T12).
- D3: The device appears in the workspace as DEV-19 to DEV-28 give, through a `device.open` channel of the link (M6-S2-T02, M6-S2-T03, M6-S2-T08, M6-S2-T08b, M6-S2-T09, M6-S2-T09b).
- D4: A device that goes away, a failure and the end of a permission obey DEV-31 to DEV-42 (M6-S2-T10, M6-S2-T12, M6-S2-T12b, M6-S2-T13).
- D5: The tests use a pseudo terminal pair as a stand-in device (M6-S2-T01, M6-S2-T01b).
- D6: `mindhead devices`, the `mindhead device` commands and the window show and change the devices (M6-S2-T07, M6-S2-T13b, M6-S2-T13c, M6-S2-T14).

## Tasks

### M6-S2-T01 Set a serial line with a stand-in device

- Size: medium
- Depends on: none
- Implements: none
- Secondary: DEV-24, DEV-25
- Read: docs/specs/workspaces/devices.md section 4.1; docs/build/conventions.md section 6.5 row `serial-pair`
- Files: create `src/controller/devices/serial-calls.ts`; create `src/controller/devices/serial-calls.test.ts`; create `src/testing/serial-pair.ts`; create `src/testing/serial-pair.test.ts`
- Gives:
  - `SerialSettings` in `src/controller/devices/serial-calls.ts`: `type SerialSettings = { baud: number; dataBits: 5 | 6 | 7 | 8; parity: "none" | "odd" | "even" | "mark" | "space"; stopBits: 1 | 1.5 | 2 }`
  - `Call` in `src/controller/devices/serial-calls.ts`: `type Call<T> = Outcome<T, "call_failed">`
  - `serialCalls` in `src/controller/devices/serial-calls.ts`: `const serialCalls: { getLine(fd: number): Call<SerialSettings>; setLine(fd: number, settings: SerialSettings): Call<true>; getControl(fd: number): Call<number>; setControl(fd: number, bits: number): Call<true>; setExclusive(fd: number): Call<true>; setBlocking(fd: number): Call<true> }`
  - `SerialPair` in `src/testing/serial-pair.ts`: `type SerialPair = { path: string; send(bytes: Uint8Array): void; received(): Uint8Array; remove(): void; comeBack(): Promise<void>; end(): void }`
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>`
- Uses: none

**Goal.** One small file sets each speed and format of a serial line in the kernel, and the tests have a stand-in device that can go away and come back.

**Steps**
1. In `serial-calls.ts`, export `SerialSettings` and `serialCalls`. It calls `ioctl` and `fcntl` of `libc.so.6` with `dlopen` of `bun:ffi` and has no other logic. A failed call gives `failure("call_failed", "<call> failed with the error number <n>")`, with the number of `__errno_location`.
2. Use these constants for Linux on x64 and arm64: `TCGETS2 0x802C542A`, `TCSETS2 0x402C542B`, `TIOCEXCL 0x540C`, `TIOCMGET 0x5415`, `TIOCMSET 0x5418`.
3. `struct termios2` has 44 bytes: `iflag` at 0, `oflag` at 4, `cflag` at 8, `lflag` at 12, `c_cc` from 17, `ispeed` at 36, `ospeed` at 40. `setLine` sets `iflag`, `oflag` and `lflag` to 0, `VTIME` (`c_cc[5]`) to 1, `VMIN` (`c_cc[6]`) to 0, and the two speeds to `baud`.
4. `cflag` is the sum of `BOTHER 0o10000`, `CREAD 0o200`, `CLOCAL 0o4000`, the size (`0`, `0o20`, `0o40`, `0o60` for 5, 6, 7, 8 bits), `CSTOPB 0o100` for more than 1 stop bit, `PARENB 0o400` for a parity, `PARODD 0o1000` for `odd` and `mark`, and `CMSPAR 0o10000000000` for `mark` and `space`.
5. `getLine` reads the same fields back. `CSTOPB` with 5 data bits is 1.5 stop bits, else 2. `setBlocking` removes `O_NONBLOCK 0o4000` with `F_GETFL 3` and `F_SETFL 4`.
6. In `serial-pair.ts`, export `SerialPair` and `makeSerialPair`. Start `sleep infinity` with the option `terminal` of `Bun.spawn`, read its device from the link `/proc/<pid>/fd/0`, set it with `setLine` to 115200, 8, `none`, 1, and make `path` a link `ttyUSB0` to it in a temporary directory.
7. `send` writes to the terminal object of `Bun.spawn`, and `received` gives all bytes that it got. `remove` ends the process and deletes the link. `comeBack` starts a new process and makes the same link. `end` does `remove` and deletes the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-24: the kernel keeps each speed that the calls set` | `src/controller/devices/serial-calls.test.ts` | On the open file of a pair, `setLine` with 50, 115200, 250000 and 12000000 baud, and then `getLine`, give the same `baud`. `getLine` on a closed file gives `failure` with `call_failed` and `error number 9`. |
| `DEV-25: a pseudo terminal keeps 8 data bits` | same | After `setLine` with 7 data bits, `getLine` gives `dataBits` 8. |
| `DEV-24: the stand-in carries bytes, goes away and comes back` | `src/testing/serial-pair.test.ts` | `send` of all 256 byte values arrives at a reader of `path` without a change, and the same bytes that are written to `path` are in `received()`. After `remove()`, `path` does not exist. After `await comeBack()`, an open of `path` succeeds. |

**Acceptance**

```sh
bun test src/controller/devices/serial-calls.test.ts src/testing/serial-pair.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun:ffi` is in `serial-calls.ts` only.
- [ ] No process of a pair is alive after `end()`.

**Common mistakes.** Do not use the program `stty`: it does not set each speed of DEV-24.

### M6-S2-T01b Open a serial line and see that it is gone

- Size: medium
- Depends on: M6-S2-T01
- Implements: DEV-26
- Read: docs/specs/workspaces/devices.md section 4.1; docs/build/conventions.md section 6.5 row `serial-pair`
- Files: create `src/controller/devices/serial-port.ts`; create `src/controller/devices/serial-port.test.ts`; change `src/testing/serial-pair.ts`; change `src/testing/serial-pair.test.ts`
- Gives:
  - `Lines` in `src/controller/devices/serial-port.ts`: `type Lines = { dtr: boolean; rts: boolean }`
  - `STANDARD_SETTINGS` in `src/controller/devices/serial-port.ts`: `const STANDARD_SETTINGS: SerialSettings = { baud: 115200, dataBits: 8, parity: "none", stopBits: 1 } // DEV-26`
  - `Line` in `src/controller/devices/serial-port.ts`: `type Line<T> = Outcome<T, "gone" | "no_lines">`
  - `Inputs` in `src/controller/devices/serial-port.ts`: `type Inputs = { cts: boolean; dsr: boolean; ri: boolean; cd: boolean }`
  - `SerialPort` in `src/controller/devices/serial-port.ts`: `interface SerialPort { settings(): Line<SerialSettings>; apply(s: SerialSettings): Line<SerialSettings>; setLines(lines: Lines): Line<true>; inputs(): Line<Inputs>; read(max: number): Promise<Line<Uint8Array>>; write(bytes: Uint8Array): Promise<Line<true>>; close(): void }`
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>`
  - `RecordingSerialPort` in `src/testing/serial-pair.ts`: `class RecordingSerialPort implements SerialPort { constructor(port: SerialPort, clock: Clock); records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[] }`
- Uses:
  - `serialCalls` in `src/controller/devices/serial-calls.ts`: `const serialCalls: { getLine(fd: number): Call<SerialSettings>; setLine(fd: number, settings: SerialSettings): Call<true>; getControl(fd: number): Call<number>; setControl(fd: number, bits: number): Call<true>; setExclusive(fd: number): Call<true>; setBlocking(fd: number): Call<true> }` (M6-S2-T01)
  - `SerialSettings` in `src/controller/devices/serial-calls.ts`: `type SerialSettings = { baud: number; dataBits: 5 | 6 | 7 | 8; parity: "none" | "odd" | "even" | "mark" | "space"; stopBits: 1 | 1.5 | 2 }` (M6-S2-T01)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `SerialPair` in `src/testing/serial-pair.ts`: `type SerialPair = { path: string; send(bytes: Uint8Array): void; received(): Uint8Array; remove(): void; comeBack(): Promise<void>; end(): void }` (M6-S2-T01)

**Goal.** The controller opens a serial line with the standard values, reads and writes bytes, and sees the difference between a quiet and a removed device.

**Steps**
1. In `serial-port.ts`, export the names of `Gives`. Open the path with `O_RDWR | O_NOCTTY | O_NONBLOCK`. `ENOENT` gives `absent`, `EACCES` gives `no_access`, `EBUSY` gives `in_use`, each other error `open_failed`. A file for which `getLine` fails gives `not_a_device` and is closed.
2. After the open, call `setLine` with `STANDARD_SETTINGS`, then `setExclusive`, then `setBlocking`. A failure of one closes the file and gives `open_failed`.
3. `apply` calls `setLine` and then `getLine`, and gives the settings that the kernel has after the change. A failed `getLine` gives `gone`.
4. `read` ends after 100 milliseconds without data, because `VTIME` is 1. After 0 bytes, call `getLine`: a failure gives `gone`, a success gives an empty `Uint8Array`. A read or write with `EIO`, `ENXIO` or `ENODEV` gives `gone`.
5. `setLines` reads the bits with `getControl`, changes only `TIOCM_DTR 0x002` and `TIOCM_RTS 0x004`, and writes the two with one `setControl`. `inputs` reads `TIOCM_CTS 0x020`, `TIOCM_CD 0x040`, `TIOCM_RI 0x080` and `TIOCM_DSR 0x100`. A failed call gives `no_lines` if `getLine` succeeds, else `gone`.
6. In `serial-pair.ts`, export `RecordingSerialPort`. It passes each call to the `SerialPort` of its constructor, and records each `apply` and `setLines` with `clock.now()`. `setLines` gives `success` without a call, and `inputs` gives four times `false`, because a pseudo terminal has no control lines.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-26: a serial line opens with the four standard values` | `src/controller/devices/serial-port.test.ts` | On the `path` of a pair that `setLine` set to 9600 before, `openSerialPort` and `settings()` give `{ baud: 115200, dataBits: 8, parity: "none", stopBits: 1 }`. |
| `DEV-26: bytes go in both directions without a change` | same | All 256 byte values go from `write` to `received()` and from `send` to `read`, in the same sequence. |
| `DEV-26: each open failure has its reason` | same | An absent path gives `absent`, a normal file gives `not_a_device`, and a file with the mode `000` gives `no_access`. A read of a quiet pair gives an empty array. After `remove()`, `read` gives `failure` with `gone`. |
| `DEV-26: the recorder keeps the changes of DTR and RTS in sequence` | `src/testing/serial-pair.test.ts` | Three calls of `setLines`, with `advance(100)` and `advance(50)` between them, give three `records` with the same values and the times 0, 100 and 150 after the first one. |

**Acceptance**

```sh
bun test src/controller/devices/serial-port.test.ts src/testing/serial-pair.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A read without data gives an empty array and not `gone`.
- [ ] Each failure of `openSerialPort` closes the file.

**Common mistakes.** Without the call of `getLine` after 0 bytes, a removed device is the same as a quiet one, and the read loop uses a full processor.

### M6-S2-T02 Listen on the device ports in the supervisor

- Size: medium
- Depends on: none
- Implements: DEV-19, DEV-22
- Secondary: DEV-40
- Read: docs/specs/workspaces/devices.md section 4.3; docs/specs/interfaces/link-messages.md section 4 "Ports and devices"
- Files: create `src/supervisor/devices/device-ports.ts`; create `src/supervisor/devices/device-ports.test.ts`; change `src/supervisor/forward.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/main.ts`
- Gives:
  - `DevicePorts` in `src/supervisor/devices/device-ports.ts`: `interface DevicePorts { put(ports: number[]): Promise<{ port: number; listening: boolean; cause?: string }[]>; current(): ReadonlySet<number>; close(): void }`
  - `createDevicePorts` in `src/supervisor/devices/device-ports.ts`: `createDevicePorts(open: (port: number, socket: ForwardSocket) => Promise<Outcome<ForwardChannel, "refused">>): DevicePorts`
  - `openDeviceChannel` in `src/supervisor/forward.ts`: `openDeviceChannel(supervisor: Supervisor, port: number, socket: ForwardSocket): Promise<Outcome<ForwardChannel, "refused">>`
  - `Supervisor` in `src/supervisor/supervisor.ts`: `type Supervisor = { instance: string; session(): LinkSession | undefined; forwards(): ForwardTable | undefined; stop(): Promise<void> }`
- Uses:
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T03)
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }` (M2-S6-T01)
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>` (M2-S5-T05)
  - `readListeningPorts` in `src/supervisor/ports/listening-ports.ts`: `readListeningPorts(procRoot: string, hiddenPorts: ReadonlySet<number>): Promise<Outcome<WorkspacePort[], "not_readable">>` (M6-S1-T03)
  - `SUPERVISOR_FUNCTIONS` in `src/supervisor/supervisor.ts`: `const SUPERVISOR_FUNCTIONS: { supports: readonly string[]; needs: readonly string[] }` (M2-S5-T09b)
  - `Supervisor` in `src/supervisor/supervisor.ts`: `type Supervisor = { instance: string; session(): LinkSession | undefined; stop(): Promise<void> }` (M2-S5-T05)
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void; onStart?(events: StateEvents): void }` (M2-S6-T08)
  - `ForwardTable` in `src/shared/forward-channel.ts`: `class ForwardTable { constructor(send: (frame: Frame) => void); setConfirms(on: boolean): void; reserve(channel: number): Outcome<true, "in_use">; release(channel: number): void; open(channel: number, socket: ForwardSocket): ForwardChannel; receive(frame: Frame): void; closeAll(): void }` (M2-S6-T03)

**Goal.** The supervisor listens on `127.0.0.1` at each device port that the controller names, and opens a reverse channel for each connection.

**Steps**
1. In `device-ports.ts`, export `DevicePorts` and `createDevicePorts`. `put` gets the full list. It closes each listener that is not in the list and resets its connections with `resetAndDestroy()` (DEV-40).
2. `put` then opens each port that does not listen with `node:net`, `allowHalfOpen: true`, on `127.0.0.1` only. A port that does not open gives `listening: false` with the cause `Port <n> is in use in the workspace.` for `EADDRINUSE`, else the text of the error. The other ports continue (DEV-22). The result has one entry for each port of the list.
3. For each accepted socket, pause it, call `open(port, <ForwardSocket of the accepted socket>)`, and join the two directions with `fromSocket`, `socketEnded` and `socketBroke` of the `ForwardChannel`. For `failure` and `unknown`, call `resetAndDestroy()`.
4. In `supervisor.ts`, add `forwards()` to `Supervisor`: the `ForwardTable` of the connection that `session()` gives. Add `devices` to the list `supports` of `SUPERVISOR_FUNCTIONS`.
5. In `src/supervisor/forward.ts`, export `openDeviceChannel`. It reserves the lowest channel number from `0x80000000` for which `reserve` of the table gives `success`, opens it with the socket, and then sends `device.open` with `{ channel, port }` through `requestController`. Without a table, give `failure("refused", "There is no link.")`.
6. A `failure` of `device.open` gives `failure("refused", <its text>)`, and an `unknown` stays `unknown`. Both first call `socketBroke()` of the channel, which frees its number.
7. In `main.ts`, make `createDevicePorts` with `(port, socket) => openDeviceChannel(supervisor, port, socket)`. Add a `SupervisorPart` whose handler `devices.put` checks `{ ports: number[] }` (each from 1 to 65535, at most 100) and answers with the result of `put`.
8. In `main.ts`, give `devicePorts.current()` to each call of `readListeningPorts` in the place of the empty `Set` of M6-S1-T04, so that a device port is not a workspace port.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-19: a device port listens on 127.0.0.1 only` | `src/supervisor/devices/device-ports.test.ts` | After `put([p])`, a connection to `[::1]:p` gets `ECONNREFUSED`. A connection to `127.0.0.1:p` sends `ping`: the `ForwardChannel` of the test gets `ping`, and `write` of the `ForwardSocket` with `pong` arrives at the client. |
| `DEV-22: one used port does not stop the others` | same | A server of the test holds `p`. `put([p, q])` gives `{ port: p, listening: false, cause: "Port <p> is in use in the workspace." }` and `{ port: q, listening: true }`, and a connection to `q` succeeds. |
| `DEV-40: a port that is not in the next list closes` | same | After `put([p])` and a connection, `put([])` gives `[]`. The client gets `ECONNRESET`, a new connection gets `ECONNREFUSED`, and `current()` has the size 0. |
| `DEV-19: a refused channel resets the connection` | same | With an `open` that gives `failure("refused", "x")`, the client gets `ECONNRESET`. |

**Acceptance**

```sh
bun test src/supervisor/devices/device-ports.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor makes no decision about a permission. It asks with `device.open`.
- [ ] The hidden ports of the port list are the device ports.

### M6-S2-T03 Carry a device session over the link

- Size: medium
- Depends on: M6-S2-T01b, M6-S2-T02
- Implements: DEV-12, DEV-29, DEV-30, DEV-34
- Read: docs/specs/workspaces/devices.md sections 4.2, 4.7 and 4.8; docs/specs/hosts/transport.md requirement TRN-43
- Files: create `src/controller/devices/device-sessions.ts`; create `src/controller/devices/device-sessions.test.ts`; change `src/controller/transport/forward.ts`; change `src/controller/transport/forward.test.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/transport/supervisor-requests.ts`
- Gives:
  - `SessionDeps` in `src/controller/devices/device-sessions.ts`: `type SessionDeps = { deviceAt(port: number): Outcome<Found<{ id: string; path: string }>>; mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">; open: typeof openSerialPort; clock: Clock }`
  - `DeviceSessions` in `src/controller/devices/device-sessions.ts`: `interface DeviceSessions { openerFor(workspaceId: string): DeviceOpener; user(deviceId: string): { workspaceId: string; since: number } | undefined; end(deviceId: string): void; onChange(run: () => void): () => void }`
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions`
  - `Controller.deviceSessions` in `src/controller/components/start-controller.ts`: `deviceSessions: DeviceSessions // a member of Controller`
  - `DeviceOpener` in `src/controller/transport/forward.ts`: `type DeviceOpener = (port: number) => Promise<Outcome<ForwardSocket & { onOpen?(channel: ForwardChannel): void }, "no_device">>`
- Uses:
  - `handleDeviceOpen` in `src/controller/transport/forward.ts`: `handleDeviceOpen(table: ForwardTable, opener: DeviceOpener, params: unknown): Promise<Outcome<{ channel: number }, "bad_parameters" | "in_use" | "no_device">>` (M2-S6-T01c)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T03)
  - `ForwardChannel` in `src/shared/forward-channel.ts`: `interface ForwardChannel { readonly channel: number; fromSocket(data: Uint8Array): void; socketEnded(): void; socketBroke(): void; isClosed(): boolean }` (M2-S6-T01)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `SerialPort` in `src/controller/devices/serial-port.ts`: `interface SerialPort { settings(): Line<SerialSettings>; apply(s: SerialSettings): Line<SerialSettings>; setLines(lines: Lines): Line<true>; inputs(): Line<Inputs>; read(max: number): Promise<Line<Uint8Array>>; write(bytes: Uint8Array): Promise<Line<true>>; close(): void }` (M6-S2-T01b)
  - `STANDARD_SETTINGS` in `src/controller/devices/serial-port.ts`: `const STANDARD_SETTINGS: SerialSettings = { baud: 115200, dataBits: 8, parity: "none", stopBits: 1 } // DEV-26` (M6-S2-T01b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `createDevicePorts` in `src/supervisor/devices/device-ports.ts`: `createDevicePorts(open: (port: number, socket: ForwardSocket) => Promise<Outcome<ForwardChannel, "refused">>): DevicePorts` (M6-S2-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `DeviceOpener` in `src/controller/transport/forward.ts`: `type DeviceOpener = (port: number) => Promise<Outcome<ForwardSocket, "no_device">>` (M2-S6-T01c)
  - `registerSupervisorRequests` in `src/controller/transport/supervisor-requests.ts`: `registerSupervisorRequests(controller: object, prefix: string, handler: SupervisorRequestHandler): void` (M2-S5-T11)

**Goal.** Bytes go from a program in the workspace to the serial line and back, for one workspace at a time and only with a permission. This is the thin slice of the sprint.

**Steps**
1. In `src/controller/transport/forward.ts`, add the optional member `onOpen` to the socket of `DeviceOpener`. After a `success` of the opener, `handleDeviceOpen` opens the channel of the table with the socket and then calls `onOpen` with this `ForwardChannel`, so that a device can send data. The tests of `forward.test.ts` stay as they are.
2. In `device-sessions.ts`, export the types and `createDeviceSessions`. The function of `openerFor(workspaceId)` first calls `deps.deviceAt(port)`: `unknown` or `found: false` refuses with `not_connected: The device is not connected.` Then it calls `mayUse`: `failure` and `unknown` refuse with `no_permission: This workspace has no permission for the device.` (DEV-12).
3. A device with a session refuses with `in_use: A different workspace uses the device.`, and the first session continues (DEV-29). Write the user into the map before the first `await`, so that two calls at one moment give one session. Each refusal is `failure("no_device", <text>)`.
4. Open the path with `deps.open` and apply `STANDARD_SETTINGS`. A failure frees the device and refuses with `open_failed: <reason>`. `onOpen(channel)` starts the read loop: `read(65536)` and `channel.fromSocket(bytes)`. `write` of the returned `ForwardSocket` puts the bytes into a queue that one loop writes to the serial port in sequence.
5. `pause()` stops the read loop and `resume()` continues it. Count the bytes between `fromSocket` and the confirmation: at `SESSION_BUFFER_BYTES = 1048576 // DEV-34` do not start a new read. Drop no byte. If `read` or `write` of the serial port gives a `failure`, end the session as in step 6 and call `socketBroke()`; T10 replaces this for `gone`.
6. `end()` and `reset()` of the `ForwardSocket`, a closed link and `DeviceSessions.end` all end the session in the handler of the event: close the serial port, free the device, call the listeners of `onChange`, and do not wait for the running read (DEV-30). `DeviceSessions.end` also calls `socketBroke()`.
7. In `start-controller.ts`, make the member `deviceSessions` of `Controller`. Until T05b and T06, `deviceAt` gives `found: false` and `mayUse` gives `failure("no_permission", "This workspace has no permission for the device.")`.
8. In `start-controller.ts`, call `registerSupervisorRequests(controller, "device.open", ...)`. This handler takes the link with `openLink` and gives the result of `handleDeviceOpen(link.forwards, controller.deviceSessions.openerFor(workspaceId), params)`. Without a link it gives `no_device`. In `supervisor-requests.ts`, remove the handler of `device.open` that always gives `no_device`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-12: a connection without a permission is refused` | `src/controller/devices/device-sessions.test.ts` | `mayUse` gives `failure`, and then `unknown`. The two results are `failure` with a message that starts with `no_permission:`, and `open` was called 0 times. |
| `DEV-29: the second session is refused and the first one continues` | same | The test calls `onOpen` of the socket of `w1` with a `ForwardChannel` that records. The opener of `w2` gives a message that starts with `in_use:`. `send("a")` of the pair still arrives at the channel of `w1`, and `user(id)` has the `workspaceId` `w1`. |
| `DEV-30: the end of the connection frees the device` | same | After `end()` of the `ForwardSocket` of `w1`, `user(id)` is `undefined`, and the opener of `w2` gives `success` with 0 ms on the `TestClock`. |
| `DEV-34: an unread session keeps a maximum of 1 MiB` | same | The device source gives 10 MiB, and the channel confirms nothing. The bytes that were read from the source are at most 1048576 plus 65536. After the confirmations, all 10485760 bytes are at the channel in sequence. |
| `DEV-12: a program reaches the stand-in device through the real supervisor module` | same | `createDevicePorts` and `createDeviceSessions` are joined by two `ForwardChannel` objects. A socket at the device port sends `hello`: `received()` of the pair has `hello`. `send("ok")` arrives at the socket. |

**Acceptance**

```sh
bun test src/controller/devices/device-sessions.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `openerFor` has one place that decides about a permission.
- [ ] The device is free after each failure of the open.
- [ ] `src/controller/transport/forward.test.ts` passes.

**Out of scope.** The protocol of RFC 2217 (T08). The device that goes away (T10).

### M6-S2-T04 Find and identify serial devices

- Size: medium
- Depends on: none
- Implements: DEV-2, DEV-7, DEV-15
- Secondary: DEV-4
- Read: docs/specs/workspaces/devices.md sections 4.1 and 4.5 with table 1
- Files: create `src/shared/devices.ts`; create `src/controller/devices/find-devices.ts`; create `src/controller/devices/find-devices.test.ts`; create `src/testing/usb-tree.ts`
- Gives:
  - `DeviceIdentity` in `src/shared/devices.ts`: `type DeviceIdentity = { kind: "usb"; maker: string; product: string; serial: string; interface: string } | { kind: "socket"; maker: string; product: string; socket: string; interface: string } | { kind: "path"; path: string }`
  - `writeIdentity` in `src/shared/devices.ts`: `writeIdentity(identity: DeviceIdentity): string`
  - `readIdentity` in `src/shared/devices.ts`: `readIdentity(text: string): Outcome<DeviceIdentity, "bad_identity">`
  - `FoundDevice` in `src/controller/devices/find-devices.ts`: `type FoundDevice = { path: string; name: string; identity: string; socket?: string; ownUsb: boolean }`
  - `findDevices` in `src/controller/devices/find-devices.ts`: `findDevices(devRoot: string, sysRoot: string): Promise<Outcome<FoundDevice[], "not_readable">>`
  - `describeDevice` in `src/controller/devices/find-devices.ts`: `describeDevice(path: string, sysRoot: string): Promise<Outcome<FoundDevice, "not_readable">>`
  - `makeUsbTree` in `src/testing/usb-tree.ts`: `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>`
- Uses: none

**Goal.** One read gives each serial device of the machine with its identity, its name and its type.

**Steps**
1. In `src/shared/devices.ts`, export `DeviceIdentity`, `writeIdentity` and `readIdentity` (table 1). The text is `usb:<maker>:<product>:<serial>:<interface>`, `socket:<maker>:<product>:<socket>:<interface>` or `path:<path>`. Write each part with `encodeURIComponent`, so that a colon in a serial number is not a separator.
2. In `find-devices.ts`, export `findDevices`. List `<devRoot>` and keep the names that match `^tty(USB|ACM)[0-9]+$`. A `devRoot` that cannot be read gives `failure("not_readable", <error text>)` and never an empty list. Call `describeDevice` for each name. A device whose description fails is left out only for `ENOENT` (it went away), else the result is the failure.
3. Export `describeDevice`. Resolve `<sysRoot>/class/tty/<name>/device` to its real path. Go up until a directory has the file `bInterfaceNumber`, then until one has `idVendor`. The socket is the name of that second directory, for example `1-2.3`. A path without this link is a device without USB data.
4. The kind is `usb` if the USB directory has a file `serial` that is not empty, `socket` if it has none, and `path` without USB data. A `serial` file that exists and cannot be read gives `not_readable`.
5. `name` is the contents of the file `product` of the USB directory without its newline, else the file name of the path. Keep it as raw text: each reader removes control characters.
6. `ownUsb` is `false` only if `<maker>:<product>` is in the constant `USB_CONVERTERS`: `0403:6001`, `0403:6010`, `0403:6011`, `0403:6014`, `0403:6015`, `10c4:ea60`, `10c4:ea70`, `10c4:ea71`, `1a86:7522`, `1a86:7523`, `1a86:5523`, `1a86:55d3`, `1a86:55d4`, `067b:2303`, `067b:23a3`. Each other device has `true` (DEV-15).
7. In `usb-tree.ts`, export `makeUsbTree`. It makes temporary directories with the links and files of step 3. `title` is the contents of `product` and `product` the contents of `idProduct`. `target` is the path of a serial pair to which the link `<devRoot>/<name>` goes; without it, `<devRoot>/<name>` is an empty file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-2: the search finds ttyUSB and ttyACM only` | `src/controller/devices/find-devices.test.ts` | A tree with `ttyUSB0`, `ttyACM1`, `ttyS0` and `null` gives exactly the paths of `ttyUSB0` and `ttyACM1`. |
| `DEV-7: a serial number stays the identity in a different socket` | same | Two boards `10c4:ea60` with the serial numbers `A:1` and `B` in the sockets `1-1` and `1-2` exchange their sockets. The identities stay `usb:10c4:ea60:A%3A1:00` and `usb:10c4:ea60:B:00`. `readIdentity` of the first one gives the serial number `A:1`. |
| `DEV-7: a device without a serial number has its socket in the identity` | same | A board `1a86:7523` in the socket `1-2` has `socket:1a86:7523:1-2:00`. In the socket `1-3` it has `socket:1a86:7523:1-3:00`. |
| `DEV-7: a device without USB data has only its path` | same | `describeDevice("/x/ttyS9", sysRoot)` gives the identity `path:%2Fx%2FttyS9`. |
| `DEV-15: a device that is not a known converter has its own USB` | same | `10c4:ea60` gives `ownUsb: false`. `303a:1001`, `ffff:0001` and a device without USB data give `true`. |
| `DEV-4: an unreadable directory is a failure` | same | An absent `devRoot` gives `failure` with `not_readable`. An empty one gives `success` with `[]`. |

**Acceptance**

```sh
bun test src/controller/devices/find-devices.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions read only the two roots that they get.
- [ ] `usb-tree.ts` is the one place that makes a false device tree.
- [ ] The macOS names `/dev/cu.*` of DEV-2 are not in this version (`Not by test`).

**Common mistakes.** An absent `serial` file is a fact. A `serial` file with a read error is not: give `not_readable` for that device.

### M6-S2-T05 Keep the list of devices with their ports

- Size: medium
- Depends on: M6-S2-T01b, M6-S2-T04
- Implements: DEV-1, DEV-3, DEV-4, DEV-20
- Read: docs/specs/interfaces/data-model.md table 3 row "Device"; docs/specs/workspaces/devices.md section 4.5
- Files: create `src/controller/devices/device-list.ts`; create `src/controller/devices/device-list.test.ts`
- Gives:
  - `DeviceEntry` in `src/controller/devices/device-list.ts`: `type DeviceEntry = { id: string; name: string; port: number; identities: string[]; path?: string; present: boolean; ownUsb: boolean }`
  - `DeviceList` in `src/controller/devices/device-list.ts`: `interface DeviceList { entries(): DeviceEntry[]; known(): ListKnown; deviceAt(port: number): Outcome<Found<DevicePlace>>; add(path: string): Promise<Outcome<{ id: string }, AddDeviceRefusal>>; findNow(): Promise<Outcome<FoundDevice[]>>; onChange(run: () => void): () => void; stop(): void }`
  - `DevicePlace` in `src/controller/devices/device-list.ts`: `type DevicePlace = { id: string; path: string }`
  - `ListKnown` in `src/controller/devices/device-list.ts`: `type ListKnown = { known: true } | { known: false; cause: string }`
  - `AddDeviceRefusal` in `src/controller/devices/device-list.ts`: `type AddDeviceRefusal = "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed" | "not_saved"`
  - `createDeviceList` in `src/controller/devices/device-list.ts`: `createDeviceList(deps: { store: Store; devRoot: string; sysRoot: string; clock: Clock }): DeviceList`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `deviceKind` in `src/shared/records/connections.ts`: `const deviceKind: RecordKind<DeviceRecord>` (M0-S3-T05b)
  - `findDevices` in `src/controller/devices/find-devices.ts`: `findDevices(devRoot: string, sysRoot: string): Promise<Outcome<FoundDevice[], "not_readable">>` (M6-S2-T04)
  - `describeDevice` in `src/controller/devices/find-devices.ts`: `describeDevice(path: string, sysRoot: string): Promise<Outcome<FoundDevice, "not_readable">>` (M6-S2-T04)
  - `FoundDevice` in `src/controller/devices/find-devices.ts`: `type FoundDevice = { path: string; name: string; identity: string; socket?: string; ownUsb: boolean }` (M6-S2-T04)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `readIdentity` in `src/shared/devices.ts`: `readIdentity(text: string): Outcome<DeviceIdentity, "bad_identity">` (M6-S2-T04)
  - `makeUsbTree` in `src/testing/usb-tree.ts`: `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>` (M6-S2-T04)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)

**Goal.** The controller knows each connected and each earlier device and gives it a device port.

**Steps**
1. Export the types and `createDeviceList`. It calls `findDevices(devRoot, sysRoot)` immediately and then each `DEVICE_READ_INTERVAL_MS = 1000 // DEV-1` of `clock.after` after the end of the read before.
2. A `failure` or an `unknown` sets `known()` to `{ known: false, cause }`, and the entries stay as they were (DEV-4). In this condition, `deviceAt` gives `unknown("bad_answer", <cause>)`.
3. For an identity that no record has as its key or in `additionalIdentities`, write a `deviceKind` record with the lowest free device port from `FIRST_DEVICE_PORT = 2217 // DEV-20`. A port is free if no record has it. A record keeps its port when the device goes away.
4. `entries` gives one entry for each record. `id` is the key, `identities` are the additional ones, and `present` is `true` with the present `path` if the last read found the device. `ownUsb` comes from the last read; for a device that this process did not see yet, it is `true` (DEV-15).
5. `add` gives `absent` for a path that does not exist. It resolves links with `realpath`, opens the path with `openSerialPort` and closes it, and gives its failure reason. Then it writes the record of `describeDevice` (DEV-3). A store that refuses gives `not_saved`.
6. At each read, also call `describeDevice` for the path of each record with an identity of the kind `path`, if `stat` finds the path. `findNow` does one read of the two types without a change of the entries.
7. Call the listeners of `onChange` after each change of an entry or of `known()`, and not after an equal read.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-1: a new device is in the list after at most one interval` | `src/controller/devices/device-list.test.ts` | After `ttyUSB0` appears in the tree, `advance(1000)` gives an entry with `present: true` and its path. After the file goes away, `advance(1000)` gives the same `id` with `present: false`. The listener was called 2 times. |
| `DEV-3: a person adds a path that the search does not find` | same | `add` with the `path` of `makeSerialPair()` gives `success`, and `entries()` has it. `add` with a normal file gives `not_a_device`, and with a path that does not exist `absent`. |
| `DEV-4: an unreadable directory gives not known` | same | After the `devRoot` is renamed and `advance(1000)`, `known()` has `known: false` with a cause that contains `ENOENT`. `entries()` is equal to the earlier one, and `deviceAt(2217)` gives `unknown`. |
| `DEV-20: each device has the lowest free port and keeps it` | same | Three devices get 2217, 2218 and 2219. In a new `createDeviceList` on the same store the second device is absent, and a fourth one gets 2220. |

**Acceptance**

```sh
bun test src/controller/devices/device-list.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The device port belongs to the device and is the same for all workspaces.
- [ ] No read of the list opens a device, except for `add`.

**Out of scope.** The state and the method `device.add` (T05b). The permissions (T06). The mark of an additional identity (T11).

### M6-S2-T05b Show the devices in the state and answer device.add

- Size: medium
- Depends on: M6-S2-T03, M6-S2-T05
- Implements: none
- Secondary: DEV-3, DEV-4, DEV-5
- Read: docs/specs/interfaces/server-interface.md table 16 row `Device`, table 23 row `device.add` and table 28 row `device-not-available`
- Files: create `src/controller/devices/calls.ts`; create `src/controller/devices/calls.test.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/api/types.ts`
- Gives:
  - `deviceHandlers` in `src/controller/devices/calls.ts`: `deviceHandlers(controller: Controller): Map<string, Handler>`
  - `deviceObject` in `src/controller/devices/calls.ts`: `deviceObject(controller: Controller, id: string): Found<Device>`
  - `device.add` in `src/controller/devices/calls.ts`: `device.add({ path: string }): Device`
  - `Controller.deviceList` in `src/controller/components/start-controller.ts`: `deviceList: DeviceList // a member of Controller`
  - `serialDevices` in `src/shared/api/types.ts`: `serialDevices: { known: boolean; cause?: string } // a field of the object server of the state, an addition to the specification`
- Uses:
  - `DeviceList` in `src/controller/devices/device-list.ts`: `interface DeviceList { entries(): DeviceEntry[]; known(): ListKnown; deviceAt(port: number): Outcome<Found<DevicePlace>>; add(path: string): Promise<Outcome<{ id: string }, AddDeviceRefusal>>; findNow(): Promise<Outcome<FoundDevice[]>>; onChange(run: () => void): () => void; stop(): void }` (M6-S2-T05)
  - `createDeviceList` in `src/controller/devices/device-list.ts`: `createDeviceList(deps: { store: Store; devRoot: string; sysRoot: string; clock: Clock }): DeviceList` (M6-S2-T05)
  - `DeviceEntry` in `src/controller/devices/device-list.ts`: `type DeviceEntry = { id: string; name: string; port: number; identities: string[]; path?: string; present: boolean; ownUsb: boolean }` (M6-S2-T05)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `Controller.deviceSessions` in `src/controller/components/start-controller.ts`: `deviceSessions: DeviceSessions // a member of Controller` (M6-S2-T03)
  - `Device` in `src/shared/api/types.ts`: `type Device = z.infer<typeof deviceSchema>` (M4-S1-T06b)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** Each client sees the devices in the state, or sees that the list is not known, and a person adds a device by its path.

**Steps**
1. In `start-controller.ts`, make the member `Controller.deviceList` with `createDeviceList`, `/dev` and `/sys`. If the option `env` has `MINDHEAD_TEST_DEVICE_ROOT`, use its two paths, separated by a colon, in their place: only tests set it. `controller.stop()` calls `stop`.
2. Give its `deviceAt` to `createDeviceSessions` in the place of the function that always gives `found: false`.
3. In `calls.ts`, export `deviceObject`. It makes a `Device` of table 16 from the entry, with the `user` of `controller.deviceSessions.user(id)` and with empty lists `workspaces` and `projects` until T06.
4. In `state.ts`, let `STATE_READERS.device` give `deviceObject` for each entry, and add the field `serialDevices` to the object `server`: `known()` of the list in the form of `Gives`. Add the field to the schema of that object in `types.ts` (addition to the specification: the state has no place for a device list that is not known).
5. Export `deviceHandlers` with the handler `device.add`, and add it to `productHandlers` in `state.ts`. `absent`, `no_access`, `in_use`, `open_failed` and `not_a_device` give the code `device-not-available`, and `not_saved` gives `store-not-writable`. The message for `not_a_device` is `<path> is not a serial device.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-3 DEV-5: device.add gives the device and the state has it` | `src/controller/devices/calls.test.ts` | The controller of `startTestController` has the `env` `MINDHEAD_TEST_DEVICE_ROOT` with two empty directories. `device.add` with the `path` of `makeSerialPair()` gives a `Device` with `port` 2217, `present: true` and `workspaces` `[]`. `STATE_READERS.device(controller)` has one object with the same `id`. |
| `DEV-3: a normal file is refused` | same | `device.add` with the path of a text file gives `failure` with `device-not-available` and a cause that contains `is not a serial device`. |
| `DEV-4: the state tells that the list is not known` | same | With a device root that does not exist, the object `server` has `serialDevices` with `known: false` and a `cause` that contains `ENOENT`. |

**Acceptance**

```sh
bun test src/controller/devices/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each client reads a device only from the state object `device`.
- [ ] An empty list and a list that is not known are different in the state.

### M6-S2-T06 Store device permissions

- Size: medium
- Depends on: M6-S2-T05b
- Implements: DEV-14, DEV-17, DEV-42
- Secondary: DEV-12
- Read: docs/specs/workspaces/devices.md section 4.6; docs/specs/interfaces/data-model.md table 3 row "Device permission"
- Files: create `src/controller/devices/device-permissions.ts`; create `src/controller/devices/device-permissions.test.ts`; change `src/controller/devices/calls.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `PermissionChange` in `src/controller/devices/device-permissions.ts`: `type PermissionChange = { deviceId: string; scope: "workspace" | "project"; scopeId: string; on: boolean; confirmed: boolean }`
  - `PermissionResult` in `src/controller/devices/device-permissions.ts`: `type PermissionResult = Promise<Outcome<true, "confirmation_necessary" | "not_known" | "target_not_valid" | "not_saved">>`
  - `PermissionScopes` in `src/controller/devices/device-permissions.ts`: `type PermissionScopes = { workspaces: string[]; projects: string[]; suspended: boolean }`
  - `DevicePermissions` in `src/controller/devices/device-permissions.ts`: `interface DevicePermissions { mayUse(workspaceId: string, id: string): Outcome<true, "no_permission">; put(change: PermissionChange): PermissionResult; of(id: string): PermissionScopes; suspend(id: string): PermissionResult; onChange(run: (id: string) => void): () => void }`
  - `createDevicePermissions` in `src/controller/devices/device-permissions.ts`: `createDevicePermissions(deps: { store: Store; ownUsb(deviceId: string): boolean }): DevicePermissions`
  - `Controller.devicePermissions` in `src/controller/components/start-controller.ts`: `devicePermissions: DevicePermissions // a member of Controller`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `devicePermissionKind` in `src/shared/records/connections.ts`: `const devicePermissionKind: RecordKind<DevicePermissionRecord>` (M0-S3-T05b)
  - `deviceKind` in `src/shared/records/connections.ts`: `const deviceKind: RecordKind<DeviceRecord>` (M0-S3-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09)
  - `Controller.deviceList` in `src/controller/components/start-controller.ts`: `deviceList: DeviceList // a member of Controller` (M6-S2-T05b)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `deviceObject` in `src/controller/devices/calls.ts`: `deviceObject(controller: Controller, id: string): Found<Device>` (M6-S2-T05b)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)

**Goal.** A stored decision of a person says which workspace or project can use a device.

**Steps**
1. Export the types and `createDevicePermissions`. The records are of `devicePermissionKind` with the key `[device, scope, scopeId]`: `device` is the identity of the device record, `decision` is `"allow"`, and `suspended` is a Boolean.
2. `mayUse` reads the `projectId` of the workspace record at each call, so that a later workspace of the project has the permission (DEV-17). It gives `success` if a record that is not suspended has the scope of the workspace or of its project. An absent workspace record gives `failure("no_permission", ...)`, and an error of the store gives `unknown`.
3. `put` gives `not_known` if the device record is absent, and `target_not_valid` if the workspace or project record is absent. With `on: true`, `ownUsb(deviceId)` and `confirmed: false`, it gives `confirmation_necessary` with the message `The program on this board can act as a keyboard or a network card of this machine.` and stores nothing (DEV-14).
4. Else `put` writes the record with `suspended: false`, or deletes it for `on: false`, in one `transact`, and then calls the listeners of `onChange`.
5. `of` gives the scopes of a device. `suspend` sets `suspended: true` on each record of the device in one `transact` and calls the listeners.
6. In `start-controller.ts`, make the member `devicePermissions` of `Controller`, with `ownUsb` from the entry of `Controller.deviceList`. Give its `mayUse` to `createDeviceSessions`. In `calls.ts`, fill `workspaces` and `projects` of `deviceObject` from `of`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-17: a project permission includes a later workspace` | `src/controller/devices/device-permissions.test.ts` | After `put` for the project `p1`, a workspace record that is written later with `projectId` `p1` gives `success` of `mayUse`. A workspace of `p2` gives `no_permission`. |
| `DEV-14: a board with its own USB needs a confirmation` | same | With `ownUsb` `true` and `confirmed: false`, `put` gives `confirmation_necessary`, and `store.list(devicePermissionKind)` is empty. With `confirmed: true` it has 1 record. With `ownUsb` `false`, `confirmed: false` gives `success`. |
| `DEV-42: the removal of a workspace deletes its permissions` | same | After `removeWorkspaceRecords(store, removal)` with `id: "w1"` in the removal record, no record has the scope `workspace` with `w1`. The record of the project `p1` stays. |
| `DEV-12: a permission that cannot be read refuses` | same | With a store whose `get` throws, `mayUse` gives `unknown`, and with a suspended record it gives `no_permission`. |

**Acceptance**

```sh
bun test src/controller/devices/device-permissions.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mayUse` is the function that `createDeviceSessions` uses.
- [ ] The kind `devicePermission` is written in `device-permissions.ts` only, except for the removal functions of M0-S3.

### M6-S2-T06b Give a device to a workspace with device.share

- Size: medium
- Depends on: M6-S2-T02, M6-S2-T06
- Implements: DEV-13
- Secondary: DEV-12, DEV-19, LNK-11
- Read: docs/specs/workspaces/devices.md section 4.6; docs/specs/interfaces/server-interface.md table 23 row `device.share`; docs/specs/interfaces/link-messages.md requirement LNK-11 and its row in section 6
- Files: create `src/controller/devices/port-sync.ts`; create `src/controller/devices/port-sync.test.ts`; change `src/controller/devices/calls.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/transport/workspace-link.ts`; change `src/testing/e2e-target.ts`; create `tests/e2e/devices.test.ts`
- Gives:
  - `DeviceNotes` in `src/controller/devices/port-sync.ts`: `interface DeviceNotes { set(deviceId: string, key: string, text: string | undefined): void; of(deviceId: string, workspaceId?: string): string[] }`
  - `createDeviceNotes` in `src/controller/devices/port-sync.ts`: `createDeviceNotes(): DeviceNotes // the key is "open", "suspended" or "workspace:<workspace identifier>"`
  - `startPortSync` in `src/controller/devices/port-sync.ts`: `startPortSync(controller: Controller): () => void`
  - `Controller.deviceNotes` in `src/controller/components/start-controller.ts`: `deviceNotes: DeviceNotes // a member of Controller`
  - `device.share` in `src/controller/devices/calls.ts`: `device.share({ id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Device`
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[]; env?: Record<string, string> }): Promise<Controller>`
- Uses:
  - `Controller.devicePermissions` in `src/controller/components/start-controller.ts`: `devicePermissions: DevicePermissions // a member of Controller` (M6-S2-T06)
  - `Controller.deviceList` in `src/controller/components/start-controller.ts`: `deviceList: DeviceList // a member of Controller` (M6-S2-T05b)
  - `onLinkStatus` in `src/controller/lifecycle/control.ts`: `onLinkStatus(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, status: LinkStatus) => void): () => void` (M2-S8-T10)
  - `deviceHandlers` in `src/controller/devices/calls.ts`: `deviceHandlers(controller: Controller): Map<string, Handler>` (M6-S2-T05b)
  - `deviceObject` in `src/controller/devices/calls.ts`: `deviceObject(controller: Controller, id: string): Found<Device>` (M6-S2-T05b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `makeUsbTree` in `src/testing/usb-tree.ts`: `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>` (M6-S2-T04)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** A person gives a device to a workspace or a project, and the supervisor of each such workspace opens the device port.

**Steps**
1. In `port-sync.ts`, export `DeviceNotes` with `createDeviceNotes`, and `startPortSync`. The texts of a device are its present problems. `of` with a `workspaceId` gives only the texts of `open`, `suspended` and of this workspace. The field `problem` of `deviceObject` is all texts, joined with one space.
2. `startPortSync` runs after each call of `onChange` of the permissions, `onChange` of the list with a new record, and `onLinkStatus` with the state `open`. For each workspace with a link of `openLink` it sends `devices.put` with `requestChange` and `{ ports }`: the sorted ports of all devices for which `mayUse` gives `success`. An equal list on the same link is not sent again.
3. If the result is `failure` with `function_absent`, set the note `workspace:<id>` of each permitted device: `The supervisor of <workspace> cannot use devices. Next step: mindhead restart <workspace>.` (LNK-11). A `success` removes the note. After `unknown`, send again when the link is open again.
4. In `calls.ts`, add the handler `device.share`. Exactly one of `workspaceId` and `projectId` must be there, else `parameter-not-valid`. Map `confirmation_necessary` to `loss-not-confirmed`, `not_known` and `target_not_valid` to `object-not-known`, and `not_saved` to `store-not-writable`. The message stays the cause (the use of `loss-not-confirmed` is an addition to the specification).
5. In `start-controller.ts`, make the member `deviceNotes` and start `startPortSync`. In `workspace-link.ts`, add `devices` to the list `supports` that the controller sends in `hello`. Add no request of a supervisor for `device.share` (DEV-13). In `e2e-target.ts`, add the option `env` to `targetController`: its values go into the option `env` of the controller.
6. Create `tests/e2e/devices.test.ts` with `forEachTarget("devices", ...)`. `beforeAll` calls `targetController(target, { env: { MINDHEAD_TEST_DEVICE_ROOT } })` with the two roots of `makeUsbTree`, adds the `path` of `makeSerialPair()` with `device.add`, and starts the workspaces `dev-a` and `dev-b`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-11: a supervisor without the function gets no devices.put` | `src/controller/devices/port-sync.test.ts` | The test link has a `hello` without `devices`. After `put` of a permission, the link received no request `devices.put`, and `problem` of the device object contains `cannot use devices`. |
| `DEV-19: a changed permission sends the sorted full list one time` | same | Two permitted devices give one `devices.put` with `{ ports: [2217, 2218] }`. A second change to the same list sends nothing. `on: false` for the first one sends `{ ports: [2218] }`. |
| `DEV-13 DEV-12: an agent gets no permission by itself` | `tests/e2e/devices.test.ts` | `runPrompt` of `mindhead device share <device> dev-a; echo "code $?"` has a last line that is not `code 0`. A `python3 -c` program that connects to `127.0.0.1:2217` prints `refused`. `STATE_READERS.device(controller)` has `workspaces` `[]`. |
| `DEV-19: a permitted workspace reaches the device` | same | After `device.share` with `confirmed: true` for `dev-a`, a `python3 -c` program in `dev-a` sends `hello` to `127.0.0.1:2217`. `received()` of the pair contains `hello` in less than 10 seconds. |

**Acceptance**

```sh
bun test src/controller/devices/port-sync.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `device.share` is reachable only from a client with the server token.
- [ ] `devices.put` is sent in `port-sync.ts` only.

### M6-S2-T07 Add the device commands

- Size: medium
- Depends on: M6-S2-T06b
- Implements: CLI-31, DEV-5, DEV-6, DEV-16, DEV-44
- Secondary: DEV-14
- Read: docs/specs/interfaces/command-line.md table 5 rows `devices` and `device share`, table 10 row `device add`
- Files: create `src/shared/device-facts.ts`; create `src/cli/commands/devices.ts`; create `src/cli/commands/devices.test.ts`; change `src/cli/command.ts`; change `tests/e2e/devices.test.ts`
- Gives:
  - `permissionFacts` in `src/shared/device-facts.ts`: `permissionFacts(device: Device, remoteHosts: string[]): string[]`
  - `deviceTargetHosts` in `src/shared/device-facts.ts`: `deviceTargetHosts(objects: StateObjects, target: { workspaceId?: string; projectId?: string }): string[]`
  - `DEVICE_COMMANDS` in `src/cli/commands/devices.ts`: `const DEVICE_COMMANDS: CommandSpec[]`
  - `selectDevice` in `src/cli/commands/devices.ts`: `selectDevice(text: string, devices: Device[]): Outcome<Device, "absent" | "ambiguous">`
  - `mindhead devices` in `src/cli/commands/devices.ts`: `mindhead devices`
  - `mindhead device` in `src/cli/commands/devices.ts`: `mindhead device share <device> (<workspace> | --project <project>) [--off]; mindhead device add <path>`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `Device` in `src/shared/api/types.ts`: `type Device = z.infer<typeof deviceSchema>` (M4-S1-T06b)
  - `serialDevices` in `src/shared/api/types.ts`: `serialDevices: { known: boolean; cause?: string } // a field of the object server of the state, an addition to the specification` (M6-S2-T05b)
  - `readIdentity` in `src/shared/devices.ts`: `readIdentity(text: string): Outcome<DeviceIdentity, "bad_identity">` (M6-S2-T04)
  - `device.share` in `src/controller/devices/calls.ts`: `device.share({ id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Device` (M6-S2-T06b)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `selectProject` in `src/cli/select.ts`: `selectProject(name: string, projects: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** A person lists the devices and gives or ends a permission from the command line, with the risks in view.

**Steps**
1. In `device-facts.ts`, export `permissionFacts`. For an identity of the kind `socket`: `This device has no serial number. The permission includes each device of the type <maker>:<product> in the USB socket <socket>.` For the kind `path`: `The permission includes each device that has the path <path>.` (DEV-44).
2. For `ownUsb`, add `The program on this board can act as a keyboard or a network card of this machine.` For each name of `remoteHosts`, add `The administrator of the host <name> can use this device during a session.` (DEV-16).
3. `deviceTargetHosts` gives the name of the host of the workspace if this `host` object has `ssh`. For a project it gives each host with `ssh`, because a later workspace can start on it (addition to the specification).
4. In `devices.ts`, export `DEVICE_COMMANDS` and add it to `COMMANDS`. `mindhead devices` prints `table(["DEVICE", "PATH", "STATE", "PORT", "PERMISSIONS", "USER"], rows)`. `STATE` is `connected` or `not connected` until T13b. `PERMISSIONS` has the workspace names and `project <name>`. `USER` is the workspace name.
5. After the row, print a line `  <problem>` and a line `  also <identity>` for each additional identity. Print each name with `inlineOutside` (DEV-6). For `serialDevices.known: false`, print `The list of devices is not known. Cause: <cause>` and give the exit code 2.
6. `selectDevice` accepts the identity, the path, or the start of a name. Two hits give `ambiguous` with the two identities in the message, and the command makes no call (CLI-2).
7. `device share` prints each text of `permissionFacts` on standard error, then asks `Give <device> to <target>? [y/N]`. Only `y` or `yes` calls `device.share` with `confirmed: true`. Without a terminal, call `confirmation.add` with the method, these parameters and `effect: ""`, and give the exit code 3 (CLI-53). Without a fact, and for `--off`, ask nothing.
8. `device add <path>` calls `device.add` with `{ path }`, which gives a `Device`, and prints `Added <name> with the device port <port>.` In the end-to-end test, each command gets `MINDHEAD_HOME` as `target.home`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-5: the table has the name, the path, the permissions and the user` | `src/cli/commands/devices.test.ts` | A device `CP2102` with the workspace `shop`, the project `fw` and a session of `shop` gives a row with `CP2102`, `/dev/ttyUSB0`, `2217`, `shop, project fw` and `shop`. |
| `DEV-6: control characters of a name are not in the output` | same | The name `A\u001b[2JB\r` gives an output without U+001B and U+000D. |
| `DEV-44: a device without a serial number shows what the permission includes` | same | With the identity `socket:1a86:7523:1-2:00` and the answer `n`, the output has the text of step 1 with `1a86:7523` and `1-2` before `[y/N]`, and `RecordingTarget.calls` has no `device.share`. |
| `DEV-16: a remote host shows the text about its administrator` | same | A workspace on the host `lab` with `ssh` gives `The administrator of the host lab can use this device during a session.` A workspace on a host without `ssh` gives no text and no question. |
| `DEV-14: a board with its own USB shows the risk before the question` | same | With `ownUsb: true` and the answer `y`, the text `can act as a keyboard` is before `[y/N]`, and the call has `confirmed: true`. Without a terminal, the calls have `confirmation.add` and no `device.share`, and the exit code is 3. |
| `CLI-31: device share gives and ends a permission of a project` | `tests/e2e/devices.test.ts` | `runWithAnswer(["bun", "src/cli/main.ts", "device", "share", <path>, "--project", <project of dev-a>], ["y"], { env: { MINDHEAD_HOME: target.home } })` has the exit code 0. The program of T06b in `dev-a` reaches the pair, and in `dev-b` of a different project it prints `refused`. After `runCli` with the same words and `--off`, it prints `refused` in `dev-a`, and `runCli(["devices", "--json"], { home: target.home })` has `projects` `[]`. |

**Acceptance**

```sh
bun test src/cli/commands/devices.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `--json` of `devices` gives the list of `Device` objects.
- [ ] The question has the name of the device and of the target.
- [ ] The texts of the facts are in `device-facts.ts` only.

**Out of scope.** The commands `device end` and `device forget` (T11b, T12b).

### M6-S2-T08 Read and write the protocol of RFC 2217

- Size: small
- Depends on: M6-S2-T03
- Implements: DEV-23
- Read: docs/specs/workspaces/devices.md section 4.3
- Files: create `src/controller/devices/rfc2217.ts`; create `src/controller/devices/rfc2217.test.ts`
- Gives:
  - `TelnetItem` in `src/controller/devices/rfc2217.ts`: `type TelnetItem = { kind: "data"; bytes: Uint8Array } | { kind: "option"; verb: "do" | "dont" | "will" | "wont"; option: number } | { kind: "command"; code: number; value: Uint8Array }`
  - `TelnetReader` in `src/controller/devices/rfc2217.ts`: `class TelnetReader { push(bytes: Uint8Array): TelnetItem[] }`
  - `encodeData` in `src/controller/devices/rfc2217.ts`: `encodeData(bytes: Uint8Array): Uint8Array`
  - `encodeAnswer` in `src/controller/devices/rfc2217.ts`: `encodeAnswer(code: number, value: Uint8Array): Uint8Array`
  - `OptionAnswers` in `src/controller/devices/rfc2217.ts`: `class OptionAnswers { answer(verb: "do" | "dont" | "will" | "wont", option: number): Uint8Array }`
- Uses: none

**Goal.** Pure functions change the bytes of a Telnet connection into data, options and serial commands, and back.

**Steps**
1. Export the names of `Gives`. The values are `IAC` 255, `SB` 250, `SE` 240, `WILL` 251, `WONT` 252, `DO` 253 and `DONT` 254.
2. `TelnetReader.push` keeps an incomplete sequence for the next call. A doubled 255 is one data byte, also in the value of a command. Consecutive data bytes of one `push` give one item. `IAC` with each other byte is dropped.
3. `IAC SB 44 <code> <value> IAC SE` gives the item `command`. Drop a sequence with a different option than 44, and one with a value of more than `COMMAND_LIMIT_BYTES = 64` bytes, and continue after its `IAC SE`.
4. `encodeData` doubles 255. `encodeAnswer` gives `IAC SB 44 <code + 100> <value with doubled 255> IAC SE`.
5. `OptionAnswers.answer` accepts the options 0 (binary), 3 (no go-ahead) and 44 (serial control): `will` gives `IAC DO <option>`, `do` gives `IAC WILL <option>`. Each other option gives `DONT` or `WONT`. `wont` and `dont` give an empty array. Each pair of verb and option gets one answer; a repeat gives an empty array.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-23: cuts at each position give the same items` | `src/controller/devices/rfc2217.test.ts` | The stream `61 FF FF 62 FF FB 2C FF FA 2C 01 00 01 C2 00 FF F0 63` gives, joined over the calls: the data `61 FF 62`, the option `will` 44, the command 1 with `00 01 C2 00`, and the data `63`. The result is equal for one part, for single bytes and for one cut at each position. |
| `DEV-23: the options that a client of pyserial sends are accepted` | same | `FF FB 2C`, `FF FD 00` and `FF FD 03` get `FF FD 2C`, `FF FB 00` and `FF FB 03`. The same three again get nothing. `FF FD 01` gets `FF FC 01`. |
| `DEV-23: the byte 255 goes through in both directions` | same | `encodeData` of 1000 bytes of 255 has 2000 bytes, and `push` of them gives 1000. `encodeAnswer(1, FF)` is `FF FA 2C 65 FF FF FF F0`. |

**Acceptance**

```sh
bun test src/controller/devices/rfc2217.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `rfc2217.ts` has no access to a device and no clock.
- [ ] Nothing is sent before the client sends its first option.

**Out of scope.** The effect of a command (T08b, T09).

**Common mistakes.** A value can contain the byte 255 two times. A reader that searches only for `FF F0` cuts such a value.

### M6-S2-T08b Set the speed and the format through the connection

- Size: medium
- Depends on: M6-S2-T08
- Implements: DEV-24, DEV-25
- Read: docs/specs/workspaces/devices.md section 4.3 and requirements DEV-23 to DEV-26
- Files: create `src/controller/devices/line-settings.ts`; create `src/controller/devices/line-settings.test.ts`; change `src/controller/devices/device-sessions.ts`; change `src/controller/devices/device-sessions.test.ts`
- Gives:
  - `answerCommand` in `src/controller/devices/line-settings.ts`: `answerCommand(code: number, value: Uint8Array, port: SerialPort): Outcome<Uint8Array, "gone">`
- Uses:
  - `TelnetReader` in `src/controller/devices/rfc2217.ts`: `class TelnetReader { push(bytes: Uint8Array): TelnetItem[] }` (M6-S2-T08)
  - `encodeData` in `src/controller/devices/rfc2217.ts`: `encodeData(bytes: Uint8Array): Uint8Array` (M6-S2-T08)
  - `encodeAnswer` in `src/controller/devices/rfc2217.ts`: `encodeAnswer(code: number, value: Uint8Array): Uint8Array` (M6-S2-T08)
  - `OptionAnswers` in `src/controller/devices/rfc2217.ts`: `class OptionAnswers { answer(verb: "do" | "dont" | "will" | "wont", option: number): Uint8Array }` (M6-S2-T08)
  - `SerialPort` in `src/controller/devices/serial-port.ts`: `interface SerialPort { settings(): Line<SerialSettings>; apply(s: SerialSettings): Line<SerialSettings>; setLines(lines: Lines): Line<true>; inputs(): Line<Inputs>; read(max: number): Promise<Line<Uint8Array>>; write(bytes: Uint8Array): Promise<Line<true>>; close(): void }` (M6-S2-T01b)
  - `SerialSettings` in `src/controller/devices/serial-calls.ts`: `type SerialSettings = { baud: number; dataBits: 5 | 6 | 7 | 8; parity: "none" | "odd" | "even" | "mark" | "space"; stopBits: 1 | 1.5 | 2 }` (M6-S2-T01)
  - `RecordingSerialPort` in `src/testing/serial-pair.ts`: `class RecordingSerialPort implements SerialPort { constructor(port: SerialPort, clock: Clock); records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[] }` (M6-S2-T01b)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `ForwardSocket` in `src/shared/forward-channel.ts`: `interface ForwardSocket { write(data: Uint8Array): boolean; waiting?(): number; onDrain?(run: () => void): void; end(): void; reset(): void; pause(): void; resume(): void }` (M2-S6-T03)

**Goal.** A program sets the speed and the format of the line through the connection, and learns the value that is in effect.

**Steps**
1. Export `answerCommand`. It does one command and returns the full bytes of its answer, or an empty array for a code without an answer. `gone` of the port is its only failure.
2. The codes with a setting are: 1 speed (4 bytes, highest first), 2 data bits (5 to 8), 3 parity (1 none, 2 odd, 3 even, 4 mark, 5 space), 4 stop bits (1 is 1, 2 is 2, 3 is 1.5). Change one field of `settings()` and call `apply`. The value 0 asks for the present value and calls no `apply`.
3. Accept speeds from `MIN_BAUD = 50` to `MAX_BAUD = 12000000 // DEV-24`. For a value outside the limits or a value with an incorrect length, do not call `apply`. The answer always has the value of `settings()` after the command (DEV-25).
4. Answer code 0 (signature) with the text `Mindhead`, and the codes 10, 11 (masks) and 12 (purge) with their value. Answer code 7 (input lines) with one byte from `inputs()`: CTS 16, DSR 32, RI 64, CD 128, and 0 for `no_lines`. Code 5 is that of T09. Each other code has no answer.
5. In `device-sessions.ts`, put a `TelnetReader` and `OptionAnswers` between the `ForwardSocket` and the queue of the serial port. Do data and commands in the sequence in which they came, and send each answer with `channel.fromSocket`. Send the data of the device with `encodeData`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-24: speeds from 50 to 12000000 are set` | `src/controller/devices/line-settings.test.ts` | On a pair, the command 1 with 50, 115200 and 12000000 gives `settings().baud` with this value and the same value in the answer. 49 and 12000001 change nothing, and the answer has 12000000. |
| `DEV-25: a refused format is answered with the value in effect` | same | On a pair, the command 2 with 7 gets the answer `FF FA 2C 66 08 FF F0`. |
| `DEV-24: each format goes to the device` | same | With `RecordingSerialPort`, the data bits 5 to 8, the five parities and the three stop bits give 12 `records` with `apply` and the requested field in each. |
| `DEV-24: a session obeys commands and passes data in sequence` | `src/controller/devices/device-sessions.test.ts` | A client sends the speed command 9600, then `ab`. `records` has `apply` with 9600 before `received()` has `ab`, and the channel got the answer with 9600. The byte `FF` of the device arrives as `FF FF`. |

**Acceptance**

```sh
bun test src/controller/devices/line-settings.test.ts
bun test src/controller/devices/device-sessions.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each command with an answer gets exactly one answer.
- [ ] The tests of T03 in `device-sessions.test.ts` still pass; a raw text in them has no byte 255.

**Out of scope.** Code 5, the control lines (T09).

**Common mistakes.** Do not answer with the requested value. A tool then believes a speed that the device does not have.

### M6-S2-T09 Set the control lines together

- Size: medium
- Depends on: M6-S2-T08b
- Implements: DEV-27
- Read: docs/specs/workspaces/devices.md section 4.4
- Files: create `src/controller/devices/control-lines.ts`; create `src/controller/devices/control-lines.test.ts`; change `src/controller/devices/device-sessions.ts`; change `src/controller/devices/device-sessions.test.ts`
- Gives:
  - `ControlLines` in `src/controller/devices/control-lines.ts`: `interface ControlLines { request(change: { dtr?: boolean; rts?: boolean }): void; flush(): void; present(): Lines; close(): void }`
  - `createControlLines` in `src/controller/devices/control-lines.ts`: `createControlLines(port: Pick<SerialPort, "setLines">, clock: Clock): ControlLines`
- Uses:
  - `SerialPort` in `src/controller/devices/serial-port.ts`: `interface SerialPort { settings(): Line<SerialSettings>; apply(s: SerialSettings): Line<SerialSettings>; setLines(lines: Lines): Line<true>; inputs(): Line<Inputs>; read(max: number): Promise<Line<Uint8Array>>; write(bytes: Uint8Array): Promise<Line<true>>; close(): void }` (M6-S2-T01b)
  - `Lines` in `src/controller/devices/serial-port.ts`: `type Lines = { dtr: boolean; rts: boolean }` (M6-S2-T01b)
  - `RecordingSerialPort` in `src/testing/serial-pair.ts`: `class RecordingSerialPort implements SerialPort { constructor(port: SerialPort, clock: Clock); records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[] }` (M6-S2-T01b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `encodeAnswer` in `src/controller/devices/rfc2217.ts`: `encodeAnswer(code: number, value: Uint8Array): Uint8Array` (M6-S2-T08)
  - `answerCommand` in `src/controller/devices/line-settings.ts`: `answerCommand(code: number, value: Uint8Array, port: SerialPort): Outcome<Uint8Array, "gone">` (M6-S2-T08b)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Two changes of the control lines that come one after the other reach the board at one moment.

**Steps**
1. Export `ControlLines` and `createControlLines`. At the start, the two lines are off, and `setLines` is called one time with this state.
2. A `request` for one line starts a wait of `PAIR_WAIT_MS = 400 // DEV-27` with `clock.after`, also if the line has this value already: a flash tool sends DTR off first when DTR is off.
3. A `request` for the other line in this time ends the wait and sets the two values with one call of `setLines`. The end of the wait sets the one change. A second `request` for the same line first sets the waiting change and then starts a new wait.
4. Call `setLines` only if a value differs from `present()`. The result `no_lines` is not an error. `flush` and `close` set a waiting change immediately.
5. In the session, handle code 5 of RFC 2217: 8 is DTR on, 9 DTR off, 11 RTS on, 12 RTS off, each with the answer of the same value. Send the answer immediately, before the wait ends: a client sends the second change only after the first answer.
6. Code 5 with 7 asks for DTR (answer 8 or 9) and 10 for RTS (answer 11 or 12), from `present()` with the waiting change. The values 0 to 3 (flow control) get the answer 1, and 4 to 6 (break) get 6: no flow control and no break.
7. Call `flush` before each write of data to the device, and `close` at the end of the session before the serial port closes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-27: two changes in 400 ms are one change` | `src/controller/devices/control-lines.test.ts` | RTS is on. `request({ dtr: true })`, `advance(100)`, `request({ rts: false })` give exactly one new record: `{ dtr: true, rts: false }` at 100. |
| `DEV-27: one change is set after 400 ms` | same | After `request({ dtr: true })` and `advance(399)`, there is no new record. After `advance(1)` more, there is one with `dtr: true`. |
| `DEV-27: data does not pass a waiting change` | same | `request({ rts: true })` and `flush()` give the record at the same time, and a later `advance(400)` gives no second one. |
| `DEV-27: the answer to a line command comes before the wait ends` | `src/controller/devices/device-sessions.test.ts` | A session gets code 5 with 8. The channel has `FF FA 2C 69 08 FF F0`, and no new record of `setLines` is there with 0 ms on the `TestClock`. |

**Acceptance**

```sh
bun test src/controller/devices/control-lines.test.ts
bun test src/controller/devices/device-sessions.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No line change is lost, also when a session ends during a wait.
- [ ] Code 5 is handled in one place.

**Common mistakes.** If the answer waits for the second change, a client never sends it, and each change comes alone.

### M6-S2-T09b Start the loader of an Espressif chip through its USB port

- Size: medium
- Depends on: M6-S2-T04, M6-S2-T09
- Implements: DEV-28
- Secondary: DEV-27
- Read: docs/specs/workspaces/devices.md section 4.4, the last paragraph
- Files: create `src/controller/devices/reset-sequences.ts`; change `src/controller/devices/control-lines.ts`; change `src/controller/devices/control-lines.test.ts`; change `src/controller/devices/device-sessions.ts`
- Gives:
  - `ResetStep` in `src/controller/devices/reset-sequences.ts`: `type ResetStep = { line: "dtr" | "rts"; on: boolean; delayMs: number }`
  - `CLASSIC_RESET` in `src/controller/devices/reset-sequences.ts`: `const CLASSIC_RESET: ResetStep[]`
  - `USB_JTAG_RESET` in `src/controller/devices/reset-sequences.ts`: `const USB_JTAG_RESET: ResetStep[]`
  - `createControlLines` in `src/controller/devices/control-lines.ts`: `createControlLines(port: Pick<SerialPort, "setLines">, clock: Clock, jtagUsb: boolean): ControlLines // jtagUsb: the chip has its own USB serial unit`
- Uses:
  - `ControlLines` in `src/controller/devices/control-lines.ts`: `interface ControlLines { request(change: { dtr?: boolean; rts?: boolean }): void; flush(): void; present(): Lines; close(): void }` (M6-S2-T09)
  - `createControlLines` in `src/controller/devices/control-lines.ts`: `createControlLines(port: Pick<SerialPort, "setLines">, clock: Clock): ControlLines` (M6-S2-T09)
  - `readIdentity` in `src/shared/devices.ts`: `readIdentity(text: string): Outcome<DeviceIdentity, "bad_identity">` (M6-S2-T04)
  - `RecordingSerialPort` in `src/testing/serial-pair.ts`: `class RecordingSerialPort implements SerialPort { constructor(port: SerialPort, clock: Clock); records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[] }` (M6-S2-T01b)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)

**Goal.** A load tool starts the loader of a chip whose USB port has no reset circuit, although the tool cannot see the type of the port.

**Steps**
1. In `reset-sequences.ts`, export the names of `Gives`. `delayMs` comes after the step. `CLASSIC_RESET` is: DTR off 0, RTS on 100, DTR on 0, RTS off 50, DTR off 0.
2. `USB_JTAG_RESET` is: RTS off 0, DTR off 100, DTR on 0, RTS off 100, RTS on 0, DTR off 0, RTS on 100, DTR off 0, RTS off 0.
3. Put this source into the comment of the two tables: `esp_pylib/serial_reset.py` of the repository `espressif/esp-pylib`, version 1.2.1, functions `classic_bootloader_reset` and `usb_jtag_bootloader_reset`, read on 2026-12-28. The loader tool `esptool` 5 uses these functions.
4. Give `createControlLines` the parameter `jtagUsb`. The session sets it to `true` if `readIdentity(<device id>)` has the maker `303a` and the product `1001`.
5. With `jtagUsb`, a change from `{ dtr: false, rts: true }` to `{ dtr: true, rts: false }` starts the steps of `USB_JTAG_RESET` in its place, with the delays of `clock.after` and one `setLines` for each step that changes a value (DEV-28). For a bridge, the controller starts no sequence of its own.
6. Hold data and further line changes of the session until the sequence ends. If `setLines` gives `gone`, stop the sequence and let the session handle the lost device. A `close` stops the sequence.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-28: the built-in USB unit gets the steps of its table` | `src/controller/devices/control-lines.test.ts` | With `jtagUsb: true` and RTS on, `request({ dtr: true })` and `request({ rts: false })` give these records after the start time t: `(off, off)` at t, `(on, off)` at t + 100, `(on, on)` and `(off, on)` at t + 200, `(off, off)` at t + 300. The first value is DTR. |
| `DEV-28: a bridge gets one change and no sequence` | same | With `jtagUsb: false`, the same requests give one record `(on, off)`, and `advance(1000)` gives no more. |
| `DEV-27: the classic sequence of a tool reaches a bridge as pairs` | same | The steps of `CLASSIC_RESET` as requests with their delays give the records `(off, on)`, `(on, off)` and `(off, off)`. No record is `(on, on)`. |

**Acceptance**

```sh
bun test src/controller/devices/control-lines.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each table has its source, version and date in a comment.
- [ ] No delay of a reset sequence is outside the two tables.

**Common mistakes.** Do not change a delay because a test is faster without it: the board needs the time.

### M6-S2-T10 Keep a session when the device goes away

- Size: medium
- Depends on: M6-S2-T05b, M6-S2-T09b
- Implements: DEV-31, DEV-32, DEV-33
- Read: docs/specs/workspaces/devices.md section 4.8 "The device"
- Files: create `src/controller/devices/device-return.ts`; create `src/controller/devices/device-return.test.ts`; change `src/controller/devices/device-sessions.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/devices/device-sessions.test.ts`
- Gives:
  - `waitForReturn` in `src/controller/devices/device-return.ts`: `waitForReturn(deps: { lookFor(): Promise<Outcome<Found<{ path: string }>>>; open: typeof openSerialPort; clock: Clock }, last: { settings: SerialSettings; lines: Lines }, stopped: () => boolean): Promise<Outcome<SerialPort, "did_not_come_back" | "stopped">>`
  - `SessionDeps` in `src/controller/devices/device-sessions.ts`: `type SessionDeps = { deviceAt(port: number): Outcome<Found<{ id: string; path: string }>>; mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">; findNow(): Promise<Outcome<FoundDevice[]>>; open: typeof openSerialPort; clock: Clock }`
- Uses:
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `SerialPort` in `src/controller/devices/serial-port.ts`: `interface SerialPort { settings(): Line<SerialSettings>; apply(s: SerialSettings): Line<SerialSettings>; setLines(lines: Lines): Line<true>; inputs(): Line<Inputs>; read(max: number): Promise<Line<Uint8Array>>; write(bytes: Uint8Array): Promise<Line<true>>; close(): void }` (M6-S2-T01b)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `SerialSettings` in `src/controller/devices/serial-calls.ts`: `type SerialSettings = { baud: number; dataBits: 5 | 6 | 7 | 8; parity: "none" | "odd" | "even" | "mark" | "space"; stopBits: 1 | 1.5 | 2 }` (M6-S2-T01)
  - `Lines` in `src/controller/devices/serial-port.ts`: `type Lines = { dtr: boolean; rts: boolean }` (M6-S2-T01b)
  - `FoundDevice` in `src/controller/devices/find-devices.ts`: `type FoundDevice = { path: string; name: string; identity: string; socket?: string; ownUsb: boolean }` (M6-S2-T04)
  - `DeviceList` in `src/controller/devices/device-list.ts`: `interface DeviceList { entries(): DeviceEntry[]; known(): ListKnown; deviceAt(port: number): Outcome<Found<DevicePlace>>; add(path: string): Promise<Outcome<{ id: string }, AddDeviceRefusal>>; findNow(): Promise<Outcome<FoundDevice[]>>; onChange(run: () => void): () => void; stop(): void }` (M6-S2-T05)
  - `Controller.deviceList` in `src/controller/components/start-controller.ts`: `deviceList: DeviceList // a member of Controller` (M6-S2-T05b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `RecordingSerialPort` in `src/testing/serial-pair.ts`: `class RecordingSerialPort implements SerialPort { constructor(port: SerialPort, clock: Clock); records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[] }` (M6-S2-T01b)
  - `answerCommand` in `src/controller/devices/line-settings.ts`: `answerCommand(code: number, value: Uint8Array, port: SerialPort): Outcome<Uint8Array, "gone">` (M6-S2-T08b)

**Goal.** A board disappears at its reset and comes back, and the program in the workspace sees only a pause.

**Steps**
1. Export `waitForReturn`. It calls `lookFor` each `RETURN_READ_INTERVAL_MS = 100` for a maximum of `RETURN_WAIT_MS = 20000 // DEV-31`, and then gives `did_not_come_back`. A result `unknown` or `found: false` continues the wait. If `stopped()` is `true`, it gives `stopped`.
2. An open that gives `absent`, `no_access`, `in_use` or `open_failed` continues the wait also, because the system sets the access rights a moment after the device appears.
3. After the open, call `apply` with the last settings and `setLines` with the last lines, then return the port (DEV-32). `gone` of one of them closes the port and continues the wait. `no_lines` is not an error.
4. In the session, start `waitForReturn` when `read`, `write`, `apply` or `setLines` gives `gone`. Close the old port first. `last` is the live object of the session, so that a change during the wait is in effect after it.
5. During the wait, keep the channel open and hold its data up to `SESSION_BUFFER_BYTES`. Answer commands of RFC 2217 from `last` and change `last`.
6. After `did_not_come_back`, call `socketBroke()`, free the device and keep the permission (DEV-33). `stopped` is `true` after the end of the channel or of the session.
7. `lookFor` calls the new function `findNow` of `SessionDeps`, which `start-controller.ts` gives from `Controller.deviceList`, and looks for the identity of the device in its result. Do not wait for the next read of the device list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-31 DEV-32: a device that is away for 10 seconds comes back with its settings` | `src/controller/devices/device-return.test.ts` | The speed is 460800 and DTR is on. After `remove()`, `advance(10000)`, `comeBack()` and `advance(100)`, the new `RecordingSerialPort` has the records `apply` with 460800 and `lines` with `dtr: true`. `send("x")` arrives at the same channel, which got no reset. |
| `DEV-33: a device that does not come back breaks the connection` | same | After `remove()` and `advance(19999)`, the channel got no reset. After `advance(101)`, `socketBroke` was called one time, `user(id)` is `undefined`, and `mayUse` still gives `success`. |
| `DEV-31: a list that is not known does not end the session` | same | `findNow` gives `unknown` for 5000 ms and then the device. The channel got no reset, and `send("x")` arrives. |
| `DEV-32: a change during the pause is in effect after it` | same | The speed command 9600 during the wait gets the answer 9600, and after `comeBack()` `settings().baud` is 9600. |

**Acceptance**

```sh
bun test src/controller/devices/device-return.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The program in the workspace gets no error during the wait.
- [ ] `RETURN_READ_INTERVAL_MS` and `RETURN_WAIT_MS` are named constants, the wait with its requirement.

**Out of scope.** A device that comes back with a different identity (T11).

### M6-S2-T11 Handle identities that can change

- Size: medium
- Depends on: M6-S2-T06b, M6-S2-T10
- Implements: DEV-8, DEV-9, DEV-10, DEV-43
- Read: docs/specs/workspaces/devices.md section 4.5, the paragraphs after table 1
- Files: create `src/controller/devices/identities.ts`; create `src/controller/devices/identities.test.ts`; change `src/controller/devices/device-list.ts`; change `src/controller/devices/device-sessions.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `returnedAs` in `src/controller/devices/identities.ts`: `returnedAs(device: { identities: string[]; socket?: string }, before: FoundDevice[], now: FoundDevice[]): { kind: "same" | "additional"; device: FoundDevice } | { kind: "none" }`
  - `DeviceList.addIdentity` in `src/controller/devices/device-list.ts`: `addIdentity(id: string, identity: string): Promise<Outcome<true, "not_saved">> // a member of DeviceList`
  - `DeviceList.forgetIdentity` in `src/controller/devices/device-list.ts`: `forgetIdentity(id: string, identity: string): Promise<Outcome<string[], "not_known" | "not_saved">> // a member of DeviceList, gives the other identities`
  - `DeviceSessions.onLost` in `src/controller/devices/device-sessions.ts`: `onLost(run: (deviceId: string) => void): () => void // a member of DeviceSessions, called when a device did not come back`
- Uses:
  - `FoundDevice` in `src/controller/devices/find-devices.ts`: `type FoundDevice = { path: string; name: string; identity: string; socket?: string; ownUsb: boolean }` (M6-S2-T04)
  - `DeviceList` in `src/controller/devices/device-list.ts`: `interface DeviceList { entries(): DeviceEntry[]; known(): ListKnown; deviceAt(port: number): Outcome<Found<DevicePlace>>; add(path: string): Promise<Outcome<{ id: string }, AddDeviceRefusal>>; findNow(): Promise<Outcome<FoundDevice[]>>; onChange(run: () => void): () => void; stop(): void }` (M6-S2-T05)
  - `deviceKind` in `src/shared/records/connections.ts`: `const deviceKind: RecordKind<DeviceRecord>` (M0-S3-T05b)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `SessionDeps` in `src/controller/devices/device-sessions.ts`: `type SessionDeps = { deviceAt(port: number): Outcome<Found<{ id: string; path: string }>>; mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">; findNow(): Promise<Outcome<FoundDevice[]>>; open: typeof openSerialPort; clock: Clock }` (M6-S2-T10)
  - `Controller.devicePermissions` in `src/controller/components/start-controller.ts`: `devicePermissions: DevicePermissions // a member of Controller` (M6-S2-T06)
  - `Controller.deviceNotes` in `src/controller/components/start-controller.ts`: `deviceNotes: DeviceNotes // a member of Controller` (M6-S2-T06b)
  - `readIdentity` in `src/shared/devices.ts`: `readIdentity(text: string): Outcome<DeviceIdentity, "bad_identity">` (M6-S2-T04)
  - `makeUsbTree` in `src/testing/usb-tree.ts`: `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>` (M6-S2-T04)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)

**Goal.** A board that shows a second identity in its loader keeps its session, and a device with only a path loses its permission when it goes away.

**Steps**
1. Export the pure function `returnedAs`. A device of `now` with one of the known identities is `same`. If there is none, the new devices are those of `now` whose path or identity is not in `before`.
2. Exactly one new device with the same `socket` is `additional`. Two or more new devices on the machine, a new one in a different socket, or a device without a socket give `none` (DEV-9, DEV-10).
3. In `device-list.ts`, add `addIdentity` and `forgetIdentity`, which change `additionalIdentities` of the record in one `transact`. The main identity is not in this list, thus `forgetIdentity` gives `not_known` for it.
4. Find a present device by the key of a record first and by `additionalIdentities` second. If two present devices belong to one record, the one with the main identity is the device.
5. In `lookFor` of the session, use `returnedAs`. `before` is the list at the moment when the device went away, without the device. For `additional`, call `addIdentity` through `SessionDeps.addIdentity` and wait for its `success` before the port opens (DEV-43). A failure continues the wait. No other code calls it.
6. Add `onLost` to `DeviceSessions`. In `start-controller.ts`, call `devicePermissions.suspend(id)` for a device with an identity of the kind `path` when `onLost` calls, and when the entry changes to `present: false` while the device has no session (DEV-8).
7. With a suspended record, set the note `suspended` of `controller.deviceNotes`: `The permission waits for a confirmation. Next step: mindhead device share.` `put` with `on: true` and `confirmed: true` removes the mark, and the note goes away.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-9: one new identity in the same socket continues the session` | `src/controller/devices/identities.test.ts` | The session has the board `303a:4001` in the socket `1-2`. It goes away, and `303a:1001` appears in `1-2`. The channel got no reset, and the entry has `identities` with `usb:303a:1001:<serial>:00`. |
| `DEV-9: a device after the session gets no access` | same | The session ended. A different board in the same socket gets its own record, and `mayUse` for it gives `no_permission`. The first record is equal to its earlier value. |
| `DEV-10: two new devices are not accepted` | same | Two boards appear during the wait, one of them in the same socket. After `advance(20100)`, the channel got a reset, and `identities` is `[]`. |
| `DEV-43: an additional identity stays after a restart` | same | A new `createDeviceList` on the same store finds the board by its loader identity: `entries()` has 1 entry with `present: true`, and `deviceAt(2217)` has its path. |
| `DEV-8: a path device that goes away needs a new confirmation` | same | A device with an identity `path:` goes away without a session. After a second pair is at the path, `mayUse` gives `no_permission`. After `put` with `confirmed: true`, it gives `success`. A return after 10 seconds of a session does not suspend. |

**Acceptance**

```sh
bun test src/controller/devices/identities.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `returnedAs` has no access to the store.
- [ ] The store has the additional identity before the first byte goes to the device.
- [ ] `SessionDeps` has the new member `addIdentity(id: string, identity: string): Promise<Outcome<true, "not_saved">>`.

### M6-S2-T11b Delete an additional identity

- Size: medium
- Depends on: M6-S2-T07, M6-S2-T11
- Implements: DEV-11
- Read: docs/specs/workspaces/devices.md requirement DEV-11; docs/specs/interfaces/server-interface.md table 23 row `device.forget`; docs/specs/interfaces/command-line.md table 10 row `device forget`
- Files: change `src/controller/devices/calls.ts`; change `src/controller/devices/calls.test.ts`; change `src/cli/commands/devices.ts`; change `src/cli/commands/devices.test.ts`
- Gives:
  - `device.forget` in `src/controller/devices/calls.ts`: `device.forget({ id: string; identity: string }): { identities: string[] }`
- Uses:
  - `DeviceList.forgetIdentity` in `src/controller/devices/device-list.ts`: `forgetIdentity(id: string, identity: string): Promise<Outcome<string[], "not_known" | "not_saved">> // a member of DeviceList, gives the other identities` (M6-S2-T11)
  - `deviceHandlers` in `src/controller/devices/calls.ts`: `deviceHandlers(controller: Controller): Map<string, Handler>` (M6-S2-T05b)
  - `DEVICE_COMMANDS` in `src/cli/commands/devices.ts`: `const DEVICE_COMMANDS: CommandSpec[]` (M6-S2-T07)
  - `selectDevice` in `src/cli/commands/devices.ts`: `selectDevice(text: string, devices: Device[]): Outcome<Device, "absent" | "ambiguous">` (M6-S2-T07)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)

**Goal.** A person sees each additional identity of a device and deletes one with a command.

**Steps**
1. In `calls.ts`, add the handler `device.forget`. It calls `forgetIdentity`. `not_known` gives `object-not-known` with the message `<identity> is not an additional identity of the device.`, and `not_saved` gives `store-not-writable`.
2. In `devices.ts`, add `device forget <device> <identity>` to `DEVICE_COMMANDS`. It finds the device with `selectDevice`, calls the method, and prints `Deleted <identity>. The device has <n> other additional identities.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-11: a person deletes an additional identity` | `src/controller/devices/calls.test.ts` | The device has the additional identities `usb:303a:1001:A:00` and `usb:303a:1002:A:00`. `device.forget` of the first gives `{ identities: ["usb:303a:1002:A:00"] }`, and a board that shows only the first gets a record of its own. `device.forget` of the main identity gives `object-not-known`. |
| `DEV-11: the command shows and deletes the identity` | `src/cli/commands/devices.test.ts` | `mindhead devices` has the line `  also usb:303a:1001:A:00`. `mindhead device forget` with this text sends one `device.forget` and prints `Deleted usb:303a:1001:A:00. The device has 0 other additional identities.` |

**Acceptance**

```sh
bun test src/controller/devices/calls.test.ts
bun test src/cli/commands/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The main identity cannot be deleted.
- [ ] The deletion of an identity ends no permission of the device.

### M6-S2-T12 End a permission and a session

- Size: medium
- Depends on: M6-S2-T06b, M6-S2-T11
- Implements: DEV-39, DEV-41, DEV-45, DEV-46, DEV-48
- Read: docs/specs/workspaces/devices.md sections 4.7 and 4.8 "The link"
- Files: change `src/controller/devices/device-sessions.ts`; change `src/controller/devices/port-sync.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/devices/device-end.test.ts`
- Gives:
  - `DeviceSessions.endByPerson` in `src/controller/devices/device-sessions.ts`: `endByPerson(deviceId: string): { ended?: { workspaceId: string } } // a member of DeviceSessions`
- Uses:
  - `DeviceSessions` in `src/controller/devices/device-sessions.ts`: `interface DeviceSessions { openerFor(workspaceId: string): DeviceOpener; user(deviceId: string): { workspaceId: string; since: number } | undefined; end(deviceId: string): void; onChange(run: () => void): () => void }` (M6-S2-T03)
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `Controller.devicePermissions` in `src/controller/components/start-controller.ts`: `devicePermissions: DevicePermissions // a member of Controller` (M6-S2-T06)
  - `DevicePermissions` in `src/controller/devices/device-permissions.ts`: `interface DevicePermissions { mayUse(workspaceId: string, id: string): Outcome<true, "no_permission">; put(change: PermissionChange): PermissionResult; of(id: string): PermissionScopes; suspend(id: string): PermissionResult; onChange(run: (id: string) => void): () => void }` (M6-S2-T06)
  - `Controller.deviceNotes` in `src/controller/components/start-controller.ts`: `deviceNotes: DeviceNotes // a member of Controller` (M6-S2-T06b)
  - `startPortSync` in `src/controller/devices/port-sync.ts`: `startPortSync(controller: Controller): () => void` (M6-S2-T06b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A person ends a permission or only the present session, and the effect is there in less than 1 second.

**Steps**
1. In `start-controller.ts`, call `mayUse` for the present user of the device after each `onChange` of the permissions. If it does not give `success`, call `deviceSessions.end(id)` (DEV-39). The record is already deleted then. `end` resets the channel and closes the port without a wait for data.
2. In `port-sync.ts`, send the new `devices.put` after the end of the session. If the link is down, the deleted record is sufficient: each `device.open` calls `mayUse` (DEV-41), and the sync sends the list when the link is open again.
3. Add `endByPerson` to `DeviceSessions`. It ends the session with `end`, keeps the permission record (DEV-48), and keeps in memory that this workspace must wait until `clock.now() + SESSION_WAIT_MS`, with `SESSION_WAIT_MS = 30000 // DEV-46`. A device without a session gives `{}` and starts no wait.
4. The opener refuses that workspace for that device during the wait with `wait_after_end: A person ended the session. Connect again in <n> seconds.` Each other workspace with a permission can connect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-39: the end of a permission ends the session` | `src/controller/devices/device-end.test.ts` | After `put` with `on: false`, `socketBroke` was called with 0 ms on the `TestClock`, and `user(id)` is `undefined`. With a permission of the project that stays, the session continues. |
| `DEV-41: a permission that ended during a link loss stays ended` | same | The link is down at the change. After the new link, the opener gives a message that starts with `no_permission:`, and the first `devices.put` has `{ ports: [] }`. |
| `DEV-45 DEV-48: a person ends a session and the permission stays` | same | After `endByPerson(id)`, `socketBroke` was called with 0 ms on the `TestClock`. The result has `ended.workspaceId` `w1`, and `mayUse("w1", id)` gives `success`. |
| `DEV-46: the same workspace waits 30 seconds` | same | After `advance(29999)`, `w1` gets a message that starts with `wait_after_end:` and `w2` gets `success`. After the end of `w2` and `advance(1)`, `w1` gets `success`. |

**Acceptance**

```sh
bun test src/controller/devices/device-end.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each end goes through the one function `end`.
- [ ] The wait does not change the store.

**Out of scope.** The method `device.end` and its command (T12b).

### M6-S2-T12b End a device session with a command

- Size: medium
- Depends on: M6-S2-T11b, M6-S2-T12
- Implements: DEV-40, DEV-47
- Secondary: DEV-13, DEV-45
- Read: docs/specs/workspaces/devices.md section 4.7; docs/specs/interfaces/server-interface.md table 23 row `device.end`; docs/specs/interfaces/command-line.md table 5 row `device end`
- Files: change `src/controller/devices/calls.ts`; change `src/cli/commands/devices.ts`; change `src/cli/commands/devices.test.ts`; change `tests/e2e/devices.test.ts`
- Gives:
  - `device.end` in `src/controller/devices/calls.ts`: `device.end({ id: string }): Device`
- Uses:
  - `DeviceSessions.endByPerson` in `src/controller/devices/device-sessions.ts`: `endByPerson(deviceId: string): { ended?: { workspaceId: string } } // a member of DeviceSessions` (M6-S2-T12)
  - `deviceHandlers` in `src/controller/devices/calls.ts`: `deviceHandlers(controller: Controller): Map<string, Handler>` (M6-S2-T05b)
  - `deviceObject` in `src/controller/devices/calls.ts`: `deviceObject(controller: Controller, id: string): Found<Device>` (M6-S2-T05b)
  - `DEVICE_COMMANDS` in `src/cli/commands/devices.ts`: `const DEVICE_COMMANDS: CommandSpec[]` (M6-S2-T07)
  - `selectDevice` in `src/cli/commands/devices.ts`: `selectDevice(text: string, devices: Device[]): Outcome<Device, "absent" | "ambiguous">` (M6-S2-T07)
  - `device.share` in `src/controller/devices/calls.ts`: `device.share({ id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Device` (M6-S2-T06b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)

**Goal.** `mindhead device end <device>` ends the session of a program, and an agent cannot do this.

**Steps**
1. In `calls.ts`, add the handler `device.end`. An absent device gives `object-not-known`. Else it calls `endByPerson` and gives `deviceObject`. A device without a session gives `success` too.
2. Add no request of a supervisor for it: the link refuses it as an unknown request (DEV-47).
3. In `devices.ts`, add `device end <device>`. It reads the `user` of the device from the state before the call. It prints `The session of <workspace> on <device> ended. The permission stays.`, or `<device> has no session.` without a user.
4. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-45: the command tells whose session ended` | `src/cli/commands/devices.test.ts` | With the user `shop`, `mindhead device end CP2102` sends one `device.end` and prints `The session of shop on CP2102 ended. The permission stays.` Without a user it prints `CP2102 has no session.` |
| `DEV-47 DEV-13: an agent cannot end a session` | `tests/e2e/devices.test.ts` | A program in `dev-a` has the session. `runPrompt` in `dev-b` of `mindhead device end <path>; echo "code $?"` has a last line that is not `code 0`. `user` of the device object still has `dev-a`. |
| `DEV-40: the device port closes with the permission` | same | After `runCli(["device", "share", <path>, "dev-a", "--off"], { home: target.home })`, the text of `/proc/net/tcp` in `dev-a` has no row with `0100007F:08A9` in less than 5 seconds. |

**Acceptance**

```sh
bun test src/cli/commands/devices.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `5 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `device.end` is reachable only from a client with the server token.
- [ ] The command changes no permission.

### M6-S2-T13 Tell the cause of a failed open

- Size: medium
- Depends on: M6-S2-T12
- Implements: DEV-35, DEV-36, DEV-37
- Read: docs/specs/workspaces/devices.md section 4.7 table 2 and requirements DEV-35 to DEV-37
- Files: create `src/controller/devices/open-problem.ts`; create `src/controller/devices/open-problem.test.ts`; change `src/controller/devices/device-sessions.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `explainOpenFailure` in `src/controller/devices/open-problem.ts`: `explainOpenFailure(path: string, reason: string, roots: { proc: string; groupFile: string }): Promise<string>`
  - `findHolder` in `src/controller/devices/open-problem.ts`: `findHolder(path: string, procRoot: string): Promise<{ pid: number; name: string } | undefined>`
- Uses:
  - `createDeviceSessions` in `src/controller/devices/device-sessions.ts`: `createDeviceSessions(deps: SessionDeps): DeviceSessions` (M6-S2-T03)
  - `SessionDeps` in `src/controller/devices/device-sessions.ts`: `type SessionDeps = { deviceAt(port: number): Outcome<Found<{ id: string; path: string }>>; mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">; findNow(): Promise<Outcome<FoundDevice[]>>; open: typeof openSerialPort; clock: Clock }` (M6-S2-T10)
  - `openSerialPort` in `src/controller/devices/serial-port.ts`: `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>` (M6-S2-T01b)
  - `Controller.deviceNotes` in `src/controller/components/start-controller.ts`: `deviceNotes: DeviceNotes // a member of Controller` (M6-S2-T06b)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)

**Goal.** Each failed open of a device has a cause that tells the person what to do.

**Steps**
1. Export `findHolder`. It looks for a process other than its own with an open file `<procRoot>/<pid>/fd/*` that has the same real path, and reads `<procRoot>/<pid>/comm` without control characters. A process whose files are not readable is skipped.
2. Export `explainOpenFailure`. For `no_access`, read the group number of the file with `stat` and its name from `groupFile`: `Your account cannot open <path>. Next step: add your account to the group "<group>" and sign in again.` (DEV-36). A number without a name is written as the number.
3. For `in_use`: `The program "<name>" (process <pid>) uses <path>.` Without a holder: `A different program uses <path>.` (DEV-37). For `not_a_device`: `<path> is not a serial device.` For each other reason: `<path> did not open: <reason>.`
4. In the session, call `findHolder` before the open, because a program can hold a serial line without exclusive access. A holder gives `in_use`. Do not search for a path below `/dev/pts/`: the other end of a pseudo terminal always has a holder.
5. After a failed open, set the note `open` of `controller.deviceNotes` to the text, through a new member `onOpenResult(id: string, cause?: string): void` of `SessionDeps`. Remove it after the next successful open and when the device goes away (DEV-35).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-36: a device without access names the group` | `src/controller/devices/open-problem.test.ts` | A file has the group 4242, and `groupFile` has the row `dialout:x:4242:`. The text for `no_access` is that of step 2 with `dialout`. |
| `DEV-37: a different program is named` | same | A child process `sleep` holds an open temporary file. The text for `in_use` is `The program "sleep" (process <pid>) uses <path>.` With an empty `proc` directory, it is `A different program uses <path>.` |
| `DEV-35: a failed open is in the device object until the next open` | same | After an open that gives `no_access`, `problem` of `deviceObject` contains `Your account cannot open`. After a successful open, `problem` is absent. |

**Acceptance**

```sh
bun test src/controller/devices/open-problem.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No cause contains a control character of a process name.
- [ ] No search reads the memory or the arguments of a process.

### M6-S2-T13b Show the state of each device with one word list

- Size: medium
- Depends on: M6-S2-T12b, M6-S2-T13
- Implements: DEV-38
- Secondary: DEV-35
- Read: docs/specs/workspaces/devices.md section 4.7 table 2
- Files: change `src/shared/devices.ts`; create `src/shared/devices.test.ts`; change `src/cli/commands/devices.ts`; change `src/cli/commands/devices.test.ts`
- Gives:
  - `DeviceState` in `src/shared/devices.ts`: `type DeviceState = "free" | "in use by this workspace" | "in use by a different workspace" | "not connected" | "failed" | "not known"`
  - `deviceState` in `src/shared/devices.ts`: `deviceState(device: Device, list: { known: boolean }, viewer?: string): DeviceState`
  - `deviceStateText` in `src/shared/devices.ts`: `deviceStateText(state: DeviceState, userName?: string): string`
- Uses:
  - `Device` in `src/shared/api/types.ts`: `type Device = z.infer<typeof deviceSchema>` (M4-S1-T06b)
  - `serialDevices` in `src/shared/api/types.ts`: `serialDevices: { known: boolean; cause?: string } // a field of the object server of the state, an addition to the specification` (M6-S2-T05b)
  - `DEVICE_COMMANDS` in `src/cli/commands/devices.ts`: `const DEVICE_COMMANDS: CommandSpec[]` (M6-S2-T07)

**Goal.** The person, the window and the agent see the state of a device in the words of table 2.

**Steps**
1. In `src/shared/devices.ts`, export `DeviceState` and the pure function `deviceState`. Use the first row that applies: `list.known` is `false`: `not known`; `present` is `false`: `not connected`; a `user` that is the `viewer`: `in use by this workspace`; a different `user`: `in use by a different workspace`; a `problem`: `failed`; else `free`.
2. Export `deviceStateText`. It gives the state text, and `in use by <userName>` for each state with a user if `userName` is there.
3. In `devices.ts`, print `deviceStateText(deviceState(device, server.serialDevices), <name of the user>)` in the column `STATE`, in the place of the two words of T07.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-38: each state of table 2 has its word` | `src/shared/devices.test.ts` | Six devices give the six texts of `DeviceState` in the sequence of the type. A user with the name `shop` and no `viewer` gives `in use by shop`. |
| `DEV-38 DEV-35: the command prints the state and the cause` | `src/cli/commands/devices.test.ts` | A present device with `problem` `A different program uses /dev/ttyUSB0.` has `failed` in the column `STATE`, and the next line is `  A different program uses /dev/ttyUSB0.` |

**Acceptance**

```sh
bun test src/shared/devices.test.ts
bun test src/cli/commands/devices.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The six words are in `src/shared/devices.ts` only.
- [ ] A list that is not known gives `not known` for each device.

### M6-S2-T13c Show the devices and a port conflict to the agent

- Size: medium
- Depends on: M6-S2-T13b
- Implements: DEV-18, DEV-21
- Secondary: AGC-39, DEV-22
- Read: docs/specs/workspaces/devices.md section 4.7; docs/specs/interfaces/agent-command.md requirement AGC-39 and its row in section 7
- Files: change `src/controller/agent-command/resources.ts`; change `src/controller/agent-command/resources.test.ts`; change `src/agentcmd/commands/status.ts`; change `src/controller/devices/port-sync.ts`; change `tests/e2e/devices.test.ts`
- Gives:
  - `listDevices` in `src/controller/agent-command/resources.ts`: `listDevices(ctx: AgentCommandContext, caller: AgentCaller): Promise<Outcome<{ devices: { name: string; address: string; state: string; user?: string; cause?: string }[] }>>`
- Uses:
  - `listDevices` in `src/controller/agent-command/resources.ts`: `listDevices(ctx: AgentCommandContext, caller: AgentCaller): Promise<Outcome<{ devices: { name: string; port: number; user?: string }[] }>> // no user: the device is free` (M5-S1-T12)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `deviceState` in `src/shared/devices.ts`: `deviceState(device: Device, list: { known: boolean }, viewer?: string): DeviceState` (M6-S2-T13b)
  - `deviceStateText` in `src/shared/devices.ts`: `deviceStateText(state: DeviceState, userName?: string): string` (M6-S2-T13b)
  - `Controller.deviceNotes` in `src/controller/components/start-controller.ts`: `deviceNotes: DeviceNotes // a member of Controller` (M6-S2-T06b)
  - `startPortSync` in `src/controller/devices/port-sync.ts`: `startPortSync(controller: Controller): () => void` (M6-S2-T06b)
  - `personNotices` in `src/controller/supervision/person-notices.ts`: `personNotices(controller: Controller): PersonNotices` (M5-S2-T05b)
  - `device.share` in `src/controller/devices/calls.ts`: `device.share({ id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Device` (M6-S2-T06b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `deviceUsers` in `src/controller/agent-command/resources.ts`: `deviceUsers: { read(controller: Controller): Map<string, string> } // device identity to the workspace that uses it; empty until M6-S2` (M5-S1-T12)

**Goal.** The agent sees its own devices with their live state, and learns that a program holds the device port.

**Steps**
1. In `resources.ts`, let `listDevices` give only the devices for which `mayUse` of `ctx.controller.devicePermissions` gives `success` (DEV-18). Each item is `{ name, address, state, user?, cause? }`: the address `rfc2217://localhost:<port>`, the state of `deviceState` with the workspace as the viewer, the name of the user workspace, and the texts of `deviceNotes.of(id, workspaceId)`.
2. Let `deviceUsers.read(controller)` give one entry for each device with a session: its identity, and the `workspaceId` of `controller.deviceSessions.user(id)`. `listDevices` takes the user from it.
3. In `resources.test.ts`, change the earlier test `AGC-39: devices shows the address and the user of a shared device` to the new line of the next step. Its device is a serial pair that `controller.deviceList.add` put into the list of the bench.
4. In `status.ts`, let `mindhead devices` print for each item `<name>  <address>  <state text>`, and the cause in the next line with two spaces before it. Without an item, it prints `No device is shared with this workspace.`
5. In `port-sync.ts`, read the result of `devices.put`. For `listening: false`, set the note `workspace:<id>` of the device: `The port <n> is in use by a program in the workspace.` Call `person.tell` one time with the key `device-port:<id>:<n>`, this text as `what`, the cause of the supervisor as `cause`, and `nextStep` `Stop the program that uses port <n> in <workspace>.` (DEV-21).
6. While a conflict stays, send `devices.put` again each `PORT_CONFLICT_RETRY_MS = 30000 // addition to the specification`. With `listening: true`, remove the note and call `person.end`.
7. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-39: the user of a device comes from a real session` | `src/controller/agent-command/resources.test.ts` | `api-1` and `posts-1` of `startAgentBench` have a permission for one device that is a serial pair, and `api-1` has a session of `controller.deviceSessions.openerFor`. `mindhead devices` in `posts-1` prints exactly one line, with `rfc2217://localhost:2217` and `in use by api-1`. |
| `DEV-18: an agent sees only its own devices` | `tests/e2e/devices.test.ts` | Two devices are in the state and one is given to `dev-a`. `runPrompt` of `mindhead devices` in `dev-a` prints one line that contains `rfc2217://`, and in `dev-b` it prints `No device is shared with this workspace.` |
| `DEV-21 DEV-22: a used device port is told to the person and the agent` | same | `python3 -m http.server 2217 --bind 127.0.0.1` runs in `dev-b` before two devices are given. A program in `dev-b` reaches the second device at 2218. `runPrompt` of `mindhead devices` and `runCli(["devices"], { home: target.home })` contain `The port 2217 is in use by a program in the workspace.` |

**Acceptance**

```sh
bun test src/controller/agent-command/resources.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `7 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The agent gets no name of a device without a permission.
- [ ] `status.ts` and `devices.ts` use the same `deviceStateText`.

### M6-S2-T14 Show devices in the window

- Size: medium
- Depends on: M6-S2-T13b
- Implements: none
- Secondary: DEV-4, DEV-5, DEV-6, DEV-11, DEV-14, DEV-16, DEV-44
- Read: docs/specs/workspaces/devices.md sections 4.5 and 4.6; docs/specs/window/navigation.md section 4.10
- Files: create `src/window/devices/devices-panel.tsx`; create `src/window/devices/devices-panel.css`; create `src/window/devices/devices-panel.test.tsx`; change `src/window/navigation/setting-places.ts`; change `src/window/navigation/settings-page.tsx`; create `tests/browser/devices.test.ts`
- Gives:
  - `DevicesPanel` in `src/window/devices/devices-panel.tsx`: `DevicesPanel(props: { workspaceId?: string }): ReactNode`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]` (M4-S3-T11)
  - `serialDevices` in `src/shared/api/types.ts`: `serialDevices: { known: boolean; cause?: string } // a field of the object server of the state, an addition to the specification` (M6-S2-T05b)
  - `deviceState` in `src/shared/devices.ts`: `deviceState(device: Device, list: { known: boolean }, viewer?: string): DeviceState` (M6-S2-T13b)
  - `deviceStateText` in `src/shared/devices.ts`: `deviceStateText(state: DeviceState, userName?: string): string` (M6-S2-T13b)
  - `permissionFacts` in `src/shared/device-facts.ts`: `permissionFacts(device: Device, remoteHosts: string[]): string[]` (M6-S2-T07)
  - `deviceTargetHosts` in `src/shared/device-facts.ts`: `deviceTargetHosts(objects: StateObjects, target: { workspaceId?: string; projectId?: string }): string[]` (M6-S2-T07)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)

**Goal.** The settings have a page with the devices, and a person gives and ends a permission there after the facts are shown.

**Steps**
1. Export `DevicesPanel`. It reads `device`, `host`, `workspace` and `project` with `useObjects`. For each device it shows the name, the path, the text of `deviceStateText`, its permissions, its present user, its `problem` and its additional identities. `workspaceId` is the viewer of `deviceState`.
2. Remove the characters U+0000 to U+001F and U+007F to U+009F from a device name before React gets it, and show it as text (DEV-6). For `serialDevices.known: false`, show `The list of devices is not known.` with the cause and no empty list.
3. Each device has a `<select>` with the label `Give <device> to`, with one entry for each workspace and each project (`project <name>`), and the button `Give`. `workspaceId` is the first selection if it is there. A give with a text of `permissionFacts` opens a `<dialog>` with these texts and the buttons `Give permission` and `Cancel`.
4. Only `Give permission`, or `Give` without a text, runs `device.share` with `confirmed: true`. Each permission that is there has the button `End permission of <name>`, which runs `device.share` with `on: false`.
5. A device with a session has the button `End session` (`device.end`), and each additional identity has the button `Delete <identity>` (`device.forget`). Each button uses `useAction` and shows its error with `ActionResult`.
6. Add `{ part: "devices", name: "Devices" }` to `SETTINGS_PARTS` in `setting-places.ts`. In `settings-page.tsx`, call `registerSettingsPart("devices", () => <DevicesPanel />)`. M6-S8b puts the same panel into the Environment view with a `workspaceId`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-5 DEV-6: the panel shows the four items without control characters` | `src/window/devices/devices-panel.test.tsx` | The device `CP\u001b2102` with the path `/dev/ttyUSB0`, the permission of `shop` and the user `shop`, with `workspaceId` of `shop`, shows the texts `CP2102`, `/dev/ttyUSB0`, `End permission of shop` and `in use by this workspace`. |
| `DEV-14 DEV-16 DEV-44: the dialog shows the facts before the permission` | same | A device `socket:303a:1001:1-2:00` with `ownUsb: true`, for a workspace on the host `lab` with `ssh`, gives the three texts of `permissionFacts` in the dialog. After `Cancel`, the `StandInServer` got 0 calls. After `Give permission`, it got one `device.share` with `confirmed: true`. |
| `DEV-11: an additional identity can be deleted` | same | A click on `Delete usb:303a:1001:A:00` sends one `device.forget` with this `identity`. |
| `DEV-4: a list that is not known is not empty` | same | `serialDevices` `{ known: false, cause: "EACCES" }` shows `The list of devices is not known.` and `EACCES`. |
| `DEV-5: a person gives and ends a permission in the browser` | `tests/browser/devices.test.ts` | In `describeBrowser("devices", ...)`, on the page of the settings part `devices`, `Give` and `Give permission` give one call `device.share` with `on: true`. After the new state, a click on `End permission of <name>` gives one call with `on: false`. |

**Acceptance**

```sh
bun test src/window/devices/devices-panel.test.tsx
bun test tests/browser/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The panel has no text of a fact of its own: they are in `src/shared/device-facts.ts`.
- [ ] The dialog works with the keyboard only and gives the focus back to its button.

### M6-S2-T15 Test a tool sequence and add the demonstration

- Size: medium
- Depends on: M6-S2-T13c, M6-S2-T14
- Implements: none
- Secondary: DEV-23, DEV-27, DEV-28
- Read: docs/specs/workspaces/devices.md sections 4.3 and 4.4; docs/build/conventions.md section 8
- Files: create `src/testing/rfc2217-client.ts`; create `tests/e2e/device-tool.test.ts`; create `scripts/dev/demo-m6-s2.ts`; change `src/controller/devices/device-sessions.ts`
- Gives: none
- Uses:
  - `CLASSIC_RESET` in `src/controller/devices/reset-sequences.ts`: `const CLASSIC_RESET: ResetStep[]` (M6-S2-T09b)
  - `ResetStep` in `src/controller/devices/reset-sequences.ts`: `type ResetStep = { line: "dtr" | "rts"; on: boolean; delayMs: number }` (M6-S2-T09b)
  - `runPrompt` in `src/testing/scripted-workspace.ts`: `runPrompt(target: E2eTarget, workspace: ScriptedWorkspace, command: string): Promise<Outcome<string, "not_run">>` (M6-S1-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `makeUsbTree` in `src/testing/usb-tree.ts`: `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>` (M6-S2-T04)
  - `device.share` in `src/controller/devices/calls.ts`: `device.share({ id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Device` (M6-S2-T06b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[]; env?: Record<string, string> }): Promise<Controller>` (M6-S2-T06b)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)

**Goal.** A client that acts as a real load tool uses the device in a workspace, and one script shows the deliveries of the sprint.

**Steps**
1. In `rfc2217-client.ts`, write a program for `bun` without an import. It reads the port and the reset steps as JSON from its two arguments, connects to `127.0.0.1:<port>`, sends the options of pyserial (`WILL 44`, `DO 0`, `WILL 0`, `DO 3`, `WILL 3`) and waits for `DO 44`.
2. It then sets 115200, 8, none, 1 and does the reset steps with their delays. It waits for the answer after each command, sends the 4 bytes `C0 00 08 C0`, reads 4 bytes and prints them as hexadecimal. An answer that does not come in 3 seconds ends the program with the exit code 1 and `no answer to code <n>`.
3. In the test, start the controller with `targetController(target, { env: { MINDHEAD_TEST_DEVICE_ROOT } })`, call `controller.logger.setLevel("debug")`, and give the permission with `runCli`. Build the client with `Bun.build` to one text and write it with `workspace.exec(["sh", "-c", "echo <base64> | base64 -d > /tmp/client.js"])`.
4. Start the client with `runPrompt` and `bun /tmp/client.js 2217 '<CLASSIC_RESET as JSON>'`. The test reads `received()` of the pair and answers `C0 01 08 C0` with `send`. In `device-sessions.ts`, log each call of `setLines` with the level `debug` and the message `device lines dtr=<on|off> rts=<on|off>`, and no data of the device (DGN-7). The second test reads the messages with `readLogEntries`.
5. Create `scripts/dev/demo-m6-s2.ts` with `dist/mindhead`, a temporary `MINDHEAD_HOME`, a serial pair, and the workspaces `demo-a` and `demo-b` of the scripted harness. STEP 1 adds the device and prints `mindhead devices`. STEP 2 connects from `demo-a` without a permission and prints `refused`.
6. STEP 3 gives the permission to `demo-a` and prints the text that the pair received. STEP 4 removes the pair for 2 seconds during a session and prints a text after its return. STEP 5 runs `mindhead device end`, gives the permission to `demo-b` and prints that `demo-b` has the session.
7. The script prints `STEP <n> OK: <text>` after each step and `M6-S2 DEMO PASSED` as its last line, removes its workspaces with `mindhead rm <name> --discard`, and exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-23: a client with the sequence of a load tool gets its answers` | `tests/e2e/device-tool.test.ts` | The output of `runPrompt` ends with `c00108c0`. `runCli(["devices"], { home: target.home })` during the run contains `in use by <workspace>`. |
| `DEV-28 DEV-27: the line changes of the tool reach the controller as pairs` | same | The debug log of the controller has, in this sequence, `dtr=off rts=on`, `dtr=on rts=off` and `dtr=off rts=off`, and no line with `dtr=on rts=on`. |

**Acceptance**

```sh
bun test tests/e2e/device-tool.test.ts
bun scripts/dev/demo-m6-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail` for each test target; five lines `STEP 1 OK` to `STEP 5 OK` and `M6-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The client program waits for each answer before the next command.
- [ ] The log entries have the line states and the sizes, and no data of the device (DGN-7).

## Carried

None.

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DEV-23 | A person loads a program on a real board with a USB converter with `esptool --port rfc2217://localhost:2217` in a workspace. The tests use a client with the same sequence. |
| DEV-28 | A person loads a program through the USB port of an ESP32-S3 on a workspace of a remote host, without a button. The unit test compares only the sequence of the lines with the table `USB_JTAG_RESET`. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/devices.test.ts
bun run trace M6-S2
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows a refusal. Step 3 shows a text that the stand-in device got. Step 4 shows a text after the return of the device. The last line is `M6-S2 DEMO PASSED`.
